import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '../lib/session';
import { TasteProvider } from '../lib/taste';
import { MarketProvider } from '../lib/market';
import { ScreenIn } from '../ui/Motion';

// On the web build, screens other than the tabs ease in; sheets rise from the bottom.
const SHEETS = new Set(['sell-item', 'sell-shop', 'taste']);
const webLayout = Platform.OS === 'web'
  ? ({ route, children }: { route: { name: string }; children: React.ReactElement }) =>
    route.name === '(tabs)' ? children : <ScreenIn sheet={SHEETS.has(route.name)}>{children}</ScreenIn>
  : undefined;

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Root() {
  const [loaded, error] = useFonts({ Geist_400Regular, Geist_500Medium });
  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => {});
  }, [loaded, error]);
  if (!loaded && !error) return null;
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <TasteProvider>
          <MarketProvider>
          <StatusBar style="dark" />
          <Stack screenLayout={webLayout} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#fff' } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="login" options={{ animation: 'fade' }} />
            <Stack.Screen name="sell-item" options={{ presentation: 'modal' }} />
            <Stack.Screen name="sell-shop" options={{ presentation: 'modal' }} />
            <Stack.Screen name="item" />
            <Stack.Screen name="my-items" />
            <Stack.Screen name="favourites" />
            <Stack.Screen name="taste" options={{ presentation: 'modal' }} />
            <Stack.Screen name="about" />
          </Stack>
          </MarketProvider>
        </TasteProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
