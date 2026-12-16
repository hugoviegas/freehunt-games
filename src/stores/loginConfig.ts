import type { StoreId } from './types';

export interface StoreLoginConfig {
  /** Official login page opened in the WebView. */
  loginUrl: string;
  /** URLs that belong to the store's sign-in flow. */
  loginPagePatterns: RegExp[];
  /** URLs the store lands on once the user is signed in. */
  successPatterns: RegExp[];
}

// NOTE: URLs and patterns are best-effort and should be verified on a device;
// stores change their flows. Detection is deliberately simple (URL only).
export const LOGIN_CONFIG: Record<StoreId, StoreLoginConfig> = {
  epic: {
    loginUrl: 'https://www.epicgames.com/id/login',
    loginPagePatterns: [/^https:\/\/[^/]*epicgames\.com\/id\/(login|register)/i],
    successPatterns: [/^https:\/\/(www|store)\.epicgames\.com\/(?!id\/)/i],
  },
  steam: {
    loginUrl: 'https://store.steampowered.com/login/',
    loginPagePatterns: [/^https:\/\/[^/]*steam(powered|community)\.com\/login/i],
    successPatterns: [/^https:\/\/(store\.steampowered\.com|steamcommunity\.com)\/(?!login)/i],
  },
  gog: {
    loginUrl: 'https://login.gog.com/login',
    loginPagePatterns: [/^https:\/\/(login|auth)\.gog\.com\//i],
    successPatterns: [/^https:\/\/www\.gog\.com\//i],
  },
  prime: {
    loginUrl: 'https://gaming.amazon.com/',
    loginPagePatterns: [/^https:\/\/[^/]*amazon\.[a-z.]+\/ap\/(signin|mfa|cvf|challenge)/i],
    successPatterns: [/^https:\/\/gaming\.amazon\.com\//i],
  },
};

/**
 * Decides whether the user finished signing in.
 * Login counts as complete when the WebView lands on a store "success" URL
 * after having visited a sign-in page.
 */
export function detectLoginComplete(storeId: StoreId, url: string, sawLoginPage: boolean): boolean {
  const config = LOGIN_CONFIG[storeId];
  if (config.loginPagePatterns.some((p) => p.test(url))) return false;
  return sawLoginPage && config.successPatterns.some((p) => p.test(url));
}

export function isLoginPage(storeId: StoreId, url: string): boolean {
  return LOGIN_CONFIG[storeId].loginPagePatterns.some((p) => p.test(url));
}
