const API_BASE_URL = 'http://11.22.54.39:8765';

export interface UploadResponse {
  message: string;
  s3_key: string;
}

export interface ErrorResponse {
  error: string;
}

export const uploadImage = async (uri: string): Promise<UploadResponse> => {
  const formData = new FormData();
  
  // Extract filename from URI
  const filename = uri.split('/').pop() || 'image.jpg';
  
  // Create file object for upload
  const file = {
    uri,
    type: 'image/jpeg',
    name: filename,
  } as any;
  
  formData.append('file', file);

  const response = await fetch(`${API_BASE_URL}/upload`, {
    method: 'POST',
    body: formData,
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });

  if (!response.ok) {
    const error: ErrorResponse = await response.json();
    throw new Error(error.error || 'Upload failed');
  }

  return response.json();
};

export const listUserImages = async (userId: string = 'test_id') => {
  const response = await fetch(`${API_BASE_URL}/list-files?user_id=${userId}`);
  
  if (!response.ok) {
    const error: ErrorResponse = await response.json();
    throw new Error(error.error || 'Failed to fetch images');
  }
  
  return response.json();
};

export interface CompareResponse {
  file1: string;
  file2: string;
  similarity: number;
  message: string;
}

export const compareImages = async (file1: string, file2: string): Promise<CompareResponse> => {
  const response = await fetch(`${API_BASE_URL}/compare`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ file1, file2 }),
  });

  if (!response.ok) {
    const error: ErrorResponse = await response.json();
    throw new Error(error.error || 'Comparison failed');
  }

  return response.json();
};

