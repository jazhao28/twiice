// iOS Simulator can use localhost since it shares the host's network
// For physical devices, you would need the local IP address
const API_BASE_URL = 'http://localhost:8765';

export interface UploadResponse {
  image_id: string;
  user_id: string;
  s3_key: string;
}

export interface ErrorResponse {
  error: string;
}

export interface CompareResponse {
  similarity: number;
  message: string;
}

export interface ClosetItem {
  s3_key: string;
  filename: string;
  uploaded_at: string;
  url: string;
  category?: string;
  name?: string;
}

export interface ClosetResponse {
  items: ClosetItem[];
  count: number;
}

export const uploadImage = async (uri: string, accessToken: string, saveToCloset: boolean = true, category: string = 'Clothing', name?: string): Promise<UploadResponse> => {
  console.log('Uploading image to:', `${API_BASE_URL}/upload`);
  console.log('Image URI:', uri);

  const formData = new FormData();

  // Extract filename from URI
  const filename = uri.split('/').pop() || 'image.jpg';

  // Determine MIME type from extension
  const extension = filename.split('.').pop()?.toLowerCase();
  const mimeType = extension === 'png' ? 'image/png' : 'image/jpeg';

  // Create file object for React Native FormData
  // @ts-ignore - React Native's FormData accepts this format
  formData.append('file', {
    uri,
    type: mimeType,
    name: filename,
  });
  formData.append('save_to_closet', saveToCloset ? 'true' : 'false');
  formData.append('category', category);
  if (name) formData.append('name', name);

  try {
    const response = await fetch(`${API_BASE_URL}/upload`, {
      method: 'POST',
      body: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
        'Authorization': `Bearer ${accessToken}`,
      },
    });

    console.log('Response status:', response.status);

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

    const result = await response.json();
    console.log('Upload successful:', result);
    return result;
  } catch (error: any) {
    console.error('Upload error:', error);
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
}

export const updateClosetItem = async (
  s3Key: string,
  payload: UpdateClosetItemPayload,
  accessToken: string,
): Promise<void> => {
  const response = await fetch(`${API_BASE_URL}/closet/${encodeURIComponent(s3Key)}`, {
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
  const response = await fetch(`${API_BASE_URL}/closet/${encodeURIComponent(s3Key)}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const error: ErrorResponse = await response.json();
    throw new Error(error.error || 'Failed to delete item');
  }
};

export const compareImages = async (s3Key1: string, s3Key2: string, accessToken: string): Promise<CompareResponse> => {
  const response = await fetch(`${API_BASE_URL}/compare`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      s3_key_1: s3Key1,
      s3_key_2: s3Key2,
    }),
  });

  if (!response.ok) {
    const error: ErrorResponse = await response.json();
    throw new Error(error.error || 'Comparison failed');
  }

  return response.json();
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
export const verifyGoogleToken = async (idToken: string): Promise<AuthResponse> => {
  console.log('Verifying Google token with backend...');

  const response = await fetch(`${API_BASE_URL}/auth/google`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ id_token: idToken }),
  });

  if (!response.ok) {
    const error: ErrorResponse = await response.json();
    console.error('Token verification failed:', error);
    throw new Error(error.error || 'Authentication failed');
  }

  const result = await response.json();
  console.log('Authentication successful:', result.user.email);
  return result;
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
export const verifyAppleToken = async (
  identityToken: string,
  userInfo?: { email?: string | null; fullName?: any } | null
): Promise<AuthResponse> => {
  console.log('Verifying Apple token with backend...');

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
    console.error('Apple token verification failed:', error);
    throw new Error(error.error || 'Authentication failed');
  }

  const result = await response.json();
  console.log('Apple authentication successful:', result.user.email);
  return result;
};
