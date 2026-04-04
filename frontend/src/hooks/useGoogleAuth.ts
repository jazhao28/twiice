import { useEffect, useState, useCallback } from 'react';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { GOOGLE_CLIENT_IDS } from '../config/auth.config';

// Required for web browser redirect completion
WebBrowser.maybeCompleteAuthSession();

export type AuthState = 'idle' | 'loading' | 'success' | 'cancelled' | 'error';

export interface GoogleAuthResult {
  /** Triggers the Google Sign-In prompt */
  promptAsync: () => Promise<void>;
  /** The ID token returned by Google (for backend verification) */
  idToken: string | null;
  /** Current authentication state */
  state: AuthState;
  /** Error message if authentication failed */
  error: string | null;
  /** Reset the auth state */
  reset: () => void;
  /** Whether a request is currently in progress */
  loading: boolean;
}

interface UseGoogleAuthOptions {
  /** Override iOS client ID */
  iosClientId?: string;
}

/**
 * Custom hook for Google Sign-In using native iOS OAuth
 * 
 * @example
 * ```tsx
 * const { promptAsync, idToken, loading, error } = useGoogleAuth();
 * 
 * const handleSignIn = async () => {
 *   await promptAsync();
 * };
 * 
 * useEffect(() => {
 *   if (idToken) {
 *     api.verifyGoogleToken(idToken);
 *   }
 * }, [idToken]);
 * ```
 */
export function useGoogleAuth(options?: UseGoogleAuthOptions): GoogleAuthResult {
  const [idToken, setIdToken] = useState<string | null>(null);
  const [state, setState] = useState<AuthState>('idle');
  const [error, setError] = useState<string | null>(null);

  const iosClientId = options?.iosClientId ?? GOOGLE_CLIENT_IDS.ios;

  const [request, response, promptAsyncBase] = Google.useIdTokenAuthRequest({
    iosClientId,
    scopes: ['openid', 'profile', 'email'],
  });

  useEffect(() => {
    if (!response) return;

    switch (response.type) {
      case 'success':
        const token = response.params?.id_token;
        if (token) {
          setIdToken(token);
          setState('success');
          setError(null);
        } else {
          setState('error');
          setError('No ID token in response');
        }
        break;

      case 'cancel':
        setState('cancelled');
        setError('Sign-in was cancelled');
        break;

      case 'error':
        setState('error');
        const errorMessage = response.error?.message || 'Authentication failed';
        setError(errorMessage);
        break;

      case 'dismiss':
        if (state === 'loading') {
          setState('cancelled');
          setError('Sign-in was dismissed');
        }
        break;
    }
  }, [response, state]);

  const promptAsync = useCallback(async () => {
    if (!request) {
      setError('Auth request not ready. Check your iOS client ID.');
      setState('error');
      return;
    }

    setState('loading');
    setError(null);
    setIdToken(null);

    try {
      await promptAsyncBase();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      setState('error');
      setError(errorMessage);
    }
  }, [request, promptAsyncBase, iosClientId]);

  const reset = useCallback(() => {
    setIdToken(null);
    setState('idle');
    setError(null);
  }, []);

  return {
    promptAsync,
    idToken,
    state,
    error,
    reset,
    loading: state === 'loading',
  };
}

export default useGoogleAuth;
