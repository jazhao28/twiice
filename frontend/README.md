# Run The App (Team Steps)

Follow these steps exactly from the repo root.

## 1) Backend one-time setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Fill in `backend/.env`:

```env
AWS_ACCESS_KEY_ID=your_aws_access_key_id
AWS_SECRET_ACCESS_KEY=your_aws_secret_access_key
AWS_BUCKET_NAME=your_s3_bucket_name
AWS_REGION=us-west-1
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_KEY=your_supabase_service_role_key
JWT_SECRET_KEY=replace_with_a_long_random_secret
GOOGLE_IOS_CLIENT_ID=your_google_ios_oauth_client_id.apps.googleusercontent.com
APPLE_BUNDLE_ID=com.closetlens.app
```

## 2) Frontend one-time setup

```bash
cd frontend
npm install
cp .env.example .env
```

Set `frontend/.env`:

```env
EXPO_PUBLIC_API_URL=http://localhost:8765
```

If testing on a physical phone, use your computer LAN IP instead:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.25:8765
```

## 3) Start backend (every time)

```bash
cd backend
source .venv/bin/activate
python -m app.main
```

## 4) Start iOS app (every time, for login testing)

In a new terminal:

```bash
cd frontend
npx expo run:ios
```

When build finishes, start Metro for dev client:

```bash
cd frontend
npm run start:dev
```

You should see `Using development build` in the terminal.

## 5) Quick health check (optional)

```bash
curl http://localhost:8765/health
```

## Notes

- Use `npm run start` only for basic UI checks in Expo Go.
- For Google/Apple login, use the dev build flow above.
- Do not commit real `.env` files.
