import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from '../lib/session';
import { TasteProvider } from '../lib/taste';
import { MarketProvider } from '../lib/market';
import { ScreenIn } from '../ui/Motion';
import { Logo } from '../ui/Chrome';

// On the web build, screens other than the tabs ease in; sheets rise from the bottom.
const SHEETS = new Set(['sell-item', 'sell-shop', 'taste']);
const webLayout = Platform.OS === 'web'
  ? ({ route, children }: { route: { name: string }; children: React.ReactElement }) =>
    route.name === '(tabs)' ? children : <ScreenIn sheet={SHEETS.has(route.name)}>{children}</ScreenIn>
  : undefined;

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Root() {
  const [loaded, error] = useFonts({ Geist_400Regular, Geist_500Medium });
  if (!loaded && !error) return null;
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <TasteProvider>
          <MarketProvider>
            <StatusBar style="dark" />
            <Screens />
          </MarketProvider>
        </TasteProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

/**
 * Sign in first: until someone is signed in, the app shows only the welcome screen (and About, and
 * the page that finishes signing in). Signing out brings the welcome screen back.
 */
function Screens() {
  const { ready, session } = useSession();
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  // While the saved sign-in is being checked: the splash screen on a phone, the logo on the web.
  if (!ready) return Platform.OS === 'web' ? <View style={s.wait}><Logo size={13} /></View> : null;
  const inside = session.loggedIn;
  return (
    <Stack screenLayout={webLayout} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#fff' } }}>
      <Stack.Protected guard={inside} redirectTo={{ name: 'welcome' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="sell-item" options={{ presentation: 'modal' }} />
        <Stack.Screen name="sell-shop" options={{ presentation: 'modal' }} />
        <Stack.Screen name="item" />
        <Stack.Screen name="seller" />
        <Stack.Screen name="following" />
        <Stack.Screen name="seller-profile" options={{ presentation: 'modal' }} />
        <Stack.Screen name="my-items" />
        <Stack.Screen name="favourites" />
        <Stack.Screen name="taste" options={{ presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={!inside} redirectTo={{ name: '(tabs)' }}>
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Screen name="login" options={{ animation: 'fade' }} />
      <Stack.Screen name="about" />
    </Stack>
  );
}

const s = StyleSheet.create({ wait: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' } });
