// iOS Simulator can use localhost since it shares the host's network
// For physical devices, you would need the local IP address
const API_BASE_URL = 'http://localhost:8765';

export interface UploadResponse {
  message: string;
  s3_key: string;
}

export interface ErrorResponse {
  error: string;
}

export interface CompareResponse {
  similarity: number;
  message: string;
}

export const uploadImage = async (uri: string): Promise<UploadResponse> => {
  console.log('📤 Uploading image to:', `${API_BASE_URL}/upload`);
  console.log('📷 Image URI:', uri);
  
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

  try {
    const response = await fetch(`${API_BASE_URL}/upload`, {
      method: 'POST',
      body: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    console.log('📨 Response status:', response.status);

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
    console.log('✅ Upload successful:', result);
    return result;
  } catch (error: any) {
    console.error('❌ Upload error:', error);
    throw error;
  }
};

export const listUserImages = async (userId: string = 'test_id') => {
  const response = await fetch(`${API_BASE_URL}/list-files?user_id=${userId}`);
  
  if (!response.ok) {
    const error: ErrorResponse = await response.json();
    throw new Error(error.error || 'Failed to fetch images');
  }
  
  return response.json();
};

export const compareImages = async (s3Key1: string, s3Key2: string): Promise<CompareResponse> => {
  const response = await fetch(`${API_BASE_URL}/compare`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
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
  console.log('🔐 Verifying Google token with backend...');
  
  const response = await fetch(`${API_BASE_URL}/auth/google`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ id_token: idToken }),
  });

  if (!response.ok) {
    const error: ErrorResponse = await response.json();
    console.error('❌ Token verification failed:', error);
    throw new Error(error.error || 'Authentication failed');
  }

  const result = await response.json();
  console.log('✅ Authentication successful:', result.user.email);
  return result;
};

