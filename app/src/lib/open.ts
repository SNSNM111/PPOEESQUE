import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

/** Opens a shop or listing page inside the app (Safari on iPhone, a browser tab on the web). */
export async function openPage(url: string) {
  if (!/^https:\/\//.test(url)) return;
  if (Platform.OS === 'web') { window.open(url, '_blank', 'noopener'); return; }
  try {
    await WebBrowser.openBrowserAsync(url, { controlsColor: '#000000', toolbarColor: '#ffffff', dismissButtonStyle: 'close' });
  } catch {
    await Linking.openURL(url);
  }
}

export function openEmail(to: string, subject: string, body: string) {
  return Linking.openURL(`mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
}
