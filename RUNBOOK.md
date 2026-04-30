# Backend Runbook

## Setup

### Verify environment variables are loaded

From the repository root:

```bash
printenv AWS_BUCKET_NAME
printenv AWS_REGION
printenv SUPABASE_URL
printenv SUPABASE_KEY
printenv JWT_SECRET_KEY
```

If you rely on `.env`, confirm the backend picks it up:

```bash
venv/bin/python -c "from dotenv import load_dotenv; load_dotenv('backend/.env'); import os; print(bool(os.getenv('AWS_BUCKET_NAME')), bool(os.getenv('SUPABASE_URL')), bool(os.getenv('JWT_SECRET_KEY')))"
```

Expected result: `True True True`

### View live logs

Use your deployment platform's log stream or the process manager that starts the Flask app.

## Verification

Set the production base URL once before running the checks:

```bash
PROD_URL="https://your-app-name.render.com"
```

### Confirm zero storage drift

Dry run:

```bash
venv/bin/python scripts/audit_storage.py --dry-run
```

If the output is empty and the summary reports both `Orphaned S3 keys: 0` and `Supabase rows with missing S3 objects: 0`, storage is in sync.

To remove orphaned files and dangling Supabase rows:

```bash
venv/bin/python scripts/audit_storage.py --fix
```

### Verify backend dependencies

Check the health endpoint:

```bash
curl -s "$PROD_URL/health" | jq
```

Expected result: JSON with `status: "healthy"`, a UTC `timestamp`, and healthy `database` and `s3` checks.

## Incident Response

| Symptom | Likely Cause | What To Check | Immediate Action |
| --- | --- | --- | --- |
| `403 Forbidden` on S3 | Invalid IAM policy, wrong credentials, wrong bucket policy | Confirm `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_BUCKET_NAME`, and IAM permissions for `s3:ListBucket`, `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` on the demo bucket | Run `curl /health`, then `venv/bin/python scripts/audit_storage.py --dry-run` to verify access path; fix IAM or bucket policy before retrying uploads |
| `504 Gateway Timeout` or stalled Supabase requests | Supabase project paused or slow to resume | Open the Supabase dashboard and confirm the project is active; verify `SUPABASE_URL` and `SUPABASE_KEY` | Wake the project in Supabase, wait for it to resume, then re-run `/health` |
| `JWT Expired` errors | Demo token expired or system time skew | Inspect token `exp`, confirm local/server clock is correct, verify `JWT_SECRET_KEY` matches the signer | Generate a fresh token or re-authenticate before retrying |

## Reset Procedure

### Safely clear one user's closet for a fresh demo

Use the API delete path so ANN, S3, and Supabase stay in sync.

1. List the target user's items from the API or Supabase.
2. Delete each item through the backend `DELETE /delete` endpoint using its `image_id`.
3. Re-run the audit script in dry-run mode.
4. Confirm `/health` returns healthy.

Example flow:

```bash
curl -s "$PROD_URL/closet" -H "Authorization: Bearer <token>"
curl -X DELETE "$PROD_URL/delete" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"image_id":"<image-id>"}'
venv/bin/python scripts/audit_storage.py --dry-run
```

Tip: To clear an entire closet quickly, use a small bash loop against `DELETE /delete`, or if a full reset is required, clear the user's rows in Supabase and then run `venv/bin/python scripts/audit_storage.py --fix` to remove orphaned S3 files.

Avoid deleting rows directly in Supabase or objects directly in S3 for demo resets unless you are intentionally cleaning up drift afterward.
