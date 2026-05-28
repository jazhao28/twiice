import Constants from 'expo-constants';

/**
 * Resolve the backend base URL. Priority:
 *  1. EXPO_PUBLIC_API_URL (inlined by Expo at build time). Set this for
 *     production/preview builds and when targeting a deployed backend.
 *  2. In dev, derive `http://<metro-lan-ip>:8765` from Expo's host URI so
 *     physical devices on the same network reach the backend automatically.
 *  3. Last-resort fallback of `http://localhost:8765` (simulator only).
 */
const DEV_BACKEND_PORT = 8765;

function resolveApiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv;

  if (__DEV__) {
    const hostUri =
      Constants.expoConfig?.hostUri ??
      (Constants as any).manifest2?.extra?.expoClient?.hostUri ??
      (Constants as any).manifest?.debuggerHost;
    const host = typeof hostUri === 'string' ? hostUri.split(':')[0] : undefined;
    if (host) return `http://${host}:${DEV_BACKEND_PORT}`;

    console.warn(
      `[api] EXPO_PUBLIC_API_URL is not set and the Metro host could not be detected; falling back to http://localhost:${DEV_BACKEND_PORT}. Physical devices will not be able to reach the backend.`,
    );
  } else {
    console.error(
      '[api] EXPO_PUBLIC_API_URL is not set in a production build. Network requests will fail.',
    );
  }

  return `http://localhost:${DEV_BACKEND_PORT}`;
}

const API_BASE_URL = resolveApiBaseUrl();

export interface UploadResponse {
  image_id: string;
  user_id: string;
  s3_key: string;
  indexed?: boolean;
}

export interface ErrorResponse {
  error: string;
}

export interface CompareResult {
  id: string;    // image_id of the matching closet item
  score: number; // cosine similarity 0–1
}

export interface CompareResponse {
  results: CompareResult[];
}

export interface ClosetItem {
  image_id?: string;
  s3_key: string;
  created_at?: string;
  url: string;
  thumbnail_url?: string;
  category?: string;
  name?: string;
  description?: string;
}

export interface ClosetResponse {
  items: ClosetItem[];
  page?: number;
  page_size?: number;
}

export const uploadImage = async (uri: string, accessToken: string, saveToCloset: boolean = true, category: string = 'Clothing', name?: string, description?: string): Promise<UploadResponse> => {
  const formData = new FormData();

  const filename = uri.split('/').pop() || 'image.jpg';
  const extension = filename.split('.').pop()?.toLowerCase();
  const mimeType = extension === 'png' ? 'image/png' : 'image/jpeg';

  // @ts-ignore - React Native's FormData accepts this format
  formData.append('file', {
    uri,
    type: mimeType,
    name: filename,
  });
  formData.append('save_to_closet', saveToCloset ? 'true' : 'false');
  formData.append('category', category);
  if (name) formData.append('name', name);
  if (description) formData.append('description', description);

  try {
    const response = await fetch(`${API_BASE_URL}/upload`, {
      method: 'POST',
      body: formData,
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      let error: ErrorResponse;
      try {
        error = JSON.parse(errorText);
      } catch {
        error = { error: errorText || 'Upload failed' };
      }
      throw new Error(error.error || 'Upload failed');
    }

    return await response.json();
  } catch (error: any) {
    throw error;
  }
};

export const getCloset = async (accessToken: string): Promise<ClosetResponse> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(`${API_BASE_URL}/closet`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const error: ErrorResponse = await response.json();
      throw new Error(error.error || 'Failed to get closet');
    }

    return await response.json();
  } catch (error: any) {
    if (error.name === 'AbortError') {
      throw new Error('Request timed out. Check your connection.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

export interface UpdateClosetItemPayload {
  name?: string | null;
  category?: string;
  description?: string | null;
}

export const updateClosetItem = async (
  imageId: string,
  payload: UpdateClosetItemPayload,
  accessToken: string,
): Promise<void> => {
  const response = await fetch(`${API_BASE_URL}/item/${encodeURIComponent(imageId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const text = await response.text();
    let error: ErrorResponse;
    try { error = JSON.parse(text); } catch { error = { error: text || 'Update failed' }; }
    throw new Error(error.error || 'Update failed');
  }
};

export const deleteClosetItem = async (s3Key: string, accessToken: string): Promise<void> => {
  const response = await fetch(`${API_BASE_URL}/delete`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ s3_key: s3Key }),
  });

  if (!response.ok) {
    const error: ErrorResponse = await response.json();
    throw new Error(error.error || 'Failed to delete item');
  }
};

/**
 * Convert a Blob to a bare base64 string (no data-URI prefix).
 * FileReader is available in React Native's JS runtime.
 */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      resolve(dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Compare an image against the user's closet via ANN search.
 *
 * Two code paths:
 *  - https:// URL (presigned S3): fetch → blob → base64 → JSON body.
 *    React Native FormData's { uri } pattern does NOT work for remote URLs,
 *    so we download the bytes ourselves and send as base64 JSON.
 *  - Local file URI (camera/library): multipart FormData.
 *    React Native's native layer can read local file:// URIs in FormData.
 */
export const compareImages = async (imageUri: string, accessToken: string, k: number = 10): Promise<CompareResponse> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
  let body: string | FormData;

  try {
    if (imageUri.startsWith('http://') || imageUri.startsWith('https://')) {
      // Remote URL — download bytes and send as base64 JSON
      const imgRes = await fetch(imageUri, { signal: controller.signal });
      if (!imgRes.ok) throw new Error('Failed to download image for comparison');
      const blob = await imgRes.blob();
      const base64 = await blobToBase64(blob);
      body = JSON.stringify({ image_base64: base64, filename: 'query.jpg' });
      headers['Content-Type'] = 'application/json';
    } else {
      // Local URI — React Native can stream local files via FormData
      const formData = new FormData();
      const filename = imageUri.split('/').pop() || 'image.jpg';
      const ext = filename.split('.').pop()?.toLowerCase();
      // @ts-ignore — React Native FormData accepts { uri, type, name }
      formData.append('file', { uri: imageUri, type: ext === 'png' ? 'image/png' : 'image/jpeg', name: filename });
      body = formData;
    }

    const response = await fetch(`${API_BASE_URL}/compare?k=${k}`, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });

    if (!response.ok) {
      const error: ErrorResponse = await response.json();
      throw new Error(error.error || 'Comparison failed');
    }

    return response.json();
  } catch (error: any) {
    if (error.name === 'AbortError') {
      throw new Error('Request timed out. Check your connection.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

// ============================================================================
// Google Auth
// ============================================================================

export interface AuthResponse {
  user: {
    id: string;
    email: string;
    name: string;
    picture?: string;
  };
  accessToken: string;
}

/**
 * Verify Google ID token with backend and create/login user
 * 
 * @param idToken - The ID token from Google Sign-In
 * @returns User data and session token
 * 
 * @example
 * ```ts
 * const { idToken } = useGoogleAuth();
 * 
 * if (idToken) {
 *   const { user, accessToken } = await verifyGoogleToken(idToken);
 *   // Store accessToken for authenticated requests
 *   // Navigate to home screen
 * }
 * ```
 */
export const guestLogin = async (): Promise<string> => {
  const response = await fetch(`${API_BASE_URL}/auth/guest`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error('Failed to start guest session');
  }
  const { accessToken } = await response.json();
  return accessToken;
};

export const verifyGoogleToken = async (idToken: string): Promise<AuthResponse> => {
  const response = await fetch(`${API_BASE_URL}/auth/google`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ id_token: idToken }),
  });

  if (!response.ok) {
    const error: ErrorResponse = await response.json();
    throw new Error(error.error || 'Authentication failed');
  }

  return await response.json();
};

/**
 * Verify Apple identity token with backend and create/login user
 * 
 * @param identityToken - The identity token from Apple Sign-In
 * @param userInfo - Optional user info from Apple (only on first sign-in)
 * @returns User data and session token
 * 
 * @example
 * ```ts
 * const { identityToken, userInfo } = useAppleAuth();
 * 
 * if (identityToken) {
 *   const { user, accessToken } = await verifyAppleToken(identityToken, userInfo);
 *   // Store accessToken for authenticated requests
 *   // Navigate to home screen
 * }
 * ```
 */
export const deleteAccount = async (accessToken: string): Promise<void> => {
  const response = await fetch(`${API_BASE_URL}/auth/account`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const text = await response.text();
    let error: ErrorResponse;
    try { error = JSON.parse(text); } catch { error = { error: text || 'Delete failed' }; }
    throw new Error(error.error || 'Failed to delete account');
  }
};

export const verifyAppleToken = async (
  identityToken: string,
  userInfo?: { email?: string | null; fullName?: any } | null
): Promise<AuthResponse> => {
  const response = await fetch(`${API_BASE_URL}/auth/apple`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      identity_token: identityToken,
      email: userInfo?.email,
      full_name: userInfo?.fullName,
    }),
  });

  if (!response.ok) {
    const error: ErrorResponse = await response.json();
    throw new Error(error.error || 'Authentication failed');
  }

  return await response.json();
};
