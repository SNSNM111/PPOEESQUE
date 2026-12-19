import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// The app sign-in is kept in the phone's secure storage (the keychain on iPhone).
// The web preview keeps it in the browser instead.
const KEY = 'ppq_app_token';
const web = Platform.OS === 'web';

export async function readToken(): Promise<string | null> {
  if (web) return typeof window === 'undefined' ? null : window.localStorage.getItem(KEY);
  return SecureStore.getItemAsync(KEY);
}

export async function writeToken(token: string | null): Promise<void> {
  if (web) {
    if (typeof window === 'undefined') return;
    if (token) window.localStorage.setItem(KEY, token);
    else window.localStorage.removeItem(KEY);
    return;
  }
  if (token) await SecureStore.setItemAsync(KEY, token);
  else await SecureStore.deleteItemAsync(KEY);
}

/** A small value kept on this phone (in the browser on the web), like the seller's private link. */
export async function readValue(key: string): Promise<string | null> {
  if (web) return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
  return SecureStore.getItemAsync(key);
}

export async function writeValue(key: string, value: string | null): Promise<void> {
  if (web) {
    if (typeof window === 'undefined') return;
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
    return;
  }
  if (value) await SecureStore.setItemAsync(key, value);
  else await SecureStore.deleteItemAsync(key);
}
