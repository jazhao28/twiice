import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'accessToken';
const USER_KEY = 'user';

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

/**
 * Save authentication data securely
 */
export async function saveAuth(accessToken: string, user: StoredUser): Promise<void> {
  try {
    await SecureStore.setItemAsync(TOKEN_KEY, accessToken);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
    console.log('✅ Auth saved securely');
  } catch (error) {
    console.error('❌ Failed to save auth:', error);
    throw error;
  }
}

/**
 * Get stored access token
 */
export async function getAccessToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch (error) {
    console.error('❌ Failed to get token:', error);
    return null;
  }
}

/**
 * Get stored user data
 */
export async function getStoredUser(): Promise<StoredUser | null> {
  try {
    const userJson = await SecureStore.getItemAsync(USER_KEY);
    return userJson ? JSON.parse(userJson) : null;
  } catch (error) {
    console.error('❌ Failed to get user:', error);
    return null;
  }
}

/**
 * Clear all auth data (logout)
 */
export async function clearAuth(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(USER_KEY);
    console.log('✅ Auth cleared');
  } catch (error) {
    console.error('❌ Failed to clear auth:', error);
  }
}

/**
 * Check if user is authenticated
 */
export async function isAuthenticated(): Promise<boolean> {
  const token = await getAccessToken();
  return token !== null;
}







