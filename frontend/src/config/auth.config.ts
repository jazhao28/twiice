/**
 * Google OAuth Client IDs
 * 
 * Replace with your actual iOS client ID from Google Cloud Console:
 * https://console.cloud.google.com/apis/credentials
 * 
 * IMPORTANT:
 * - iOS Client ID must match bundleIdentifier "com.closetlens.app" exactly
 */
export const GOOGLE_CLIENT_IDS = {
  // iOS OAuth Client ID (create in Google Cloud Console → Credentials → OAuth 2.0 Client IDs → iOS)
  ios: '301135676819-ps70s016h6lrun5full1bch1ccrqdfhm.apps.googleusercontent.com',
} as const;

/**
 * iOS Client ID requirements:
 * 
 * 1. Go to Google Cloud Console → APIs & Services → Credentials
 * 2. Create OAuth 2.0 Client ID → iOS
 * 3. Bundle ID must be exactly: com.closetlens.app
 * 4. Copy the client ID and paste above
 */
