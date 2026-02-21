import { useEffect, useState, useCallback } from 'react';
import * as AppleAuthentication from 'expo-apple-authentication';

export type AuthState = 'idle' | 'loading' | 'success' | 'cancelled' | 'error';

export interface AppleAuthResult {
  /** Triggers the Apple Sign-In prompt */
  promptAsync: () => Promise<void>;
  /** The identity token returned by Apple (for backend verification) */
  identityToken: string | null;
  /** User info from Apple (only provided on first sign-in) */
  userInfo: {
    email?: string | null;
    fullName?: {
      givenName?: string | null;
      familyName?: string | null;
    } | null;
  } | null;
  /** Current authentication state */
  state: AuthState;
  /** Error message if authentication failed */
  error: string | null;
  /** Reset the auth state */
  reset: () => void;
  /** Whether a request is currently in progress */
  loading: boolean;
  /** Whether Apple Sign In is available on this device */
  isAvailable: boolean;
}

export function useAppleAuth(): AppleAuthResult {
  const [identityToken, setIdentityToken] = useState<string | null>(null);
  const [userInfo, setUserInfo] = useState<AppleAuthResult['userInfo']>(null);
  const [state, setState] = useState<AuthState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [isAvailable, setIsAvailable] = useState(false);

  // Check if Apple Sign In is available
  useEffect(() => {
    (async () => {
      const available = await AppleAuthentication.isAvailableAsync();
      setIsAvailable(available);
      if (!available) {
        console.log('[AppleAuth] Not available on this device');
      }
    })();
  }, []);

  const promptAsync = useCallback(async () => {
    if (!isAvailable) {
      setError('Apple Sign In is not available on this device');
      setState('error');
      console.error('[AppleAuth] Not available');
      return;
    }

    setState('loading');
    setError(null);
    setIdentityToken(null);
    setUserInfo(null);

    try {
      console.log('[AppleAuth] Starting Apple sign-in flow...');
      
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      // Extract the identity token
      if (credential.identityToken) {
        setIdentityToken(credential.identityToken);
        
        // Store user info (only provided on first sign-in)
        setUserInfo({
          email: credential.email,
          fullName: credential.fullName,
        });
        
        setState('success');
        setError(null);
        console.log('[AppleAuth] Success - Identity token received');
        console.log('[AppleAuth] Email:', credential.email || 'Not provided');
      } else {
        setState('error');
        setError('No identity token in response');
        console.error('[AppleAuth] Error: No identity token in response');
      }
    } catch (e: any) {
      if (e.code === 'ERR_CANCELED') {
        setState('cancelled');
        setError('Sign-in was cancelled');
        console.log('[AppleAuth] Cancelled by user');
      } else {
        setState('error');
        const errorMessage = e.message || 'Authentication failed';
        setError(errorMessage);
        console.error('[AppleAuth] Error:', e);
      }
    }
  }, [isAvailable]);

  const reset = useCallback(() => {
    setIdentityToken(null);
    setUserInfo(null);
    setState('idle');
    setError(null);
  }, []);

  return {
    promptAsync,
    identityToken,
    userInfo,
    state,
    error,
    reset,
    loading: state === 'loading',
    isAvailable,
  };
}

export default useAppleAuth;
