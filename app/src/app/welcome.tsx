import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo, Toast } from '../ui/Chrome';
import { Label, Small, Title } from '../ui/Text';
import { Button } from '../ui/Button';
import { Appear } from '../ui/Motion';
import { C, GUTTER, MAX, useWidth } from '../ui/theme';
import { useSession } from '../lib/session';

// Photo: Pete Bellis on Unsplash, via Wikimedia Commons, public domain (CC0 1.0). The same photo as on ppoeesque.com.
const PHOTO = require('../../assets/images/welcome.jpg');

/**
 * The first screen. Nobody goes further without signing in or signing up: the same account as on
 * ppoeesque.com, with a code sent to their email (see lib/session). The guard is in app/_layout.
 */
export default function Welcome() {
  const { signIn, ready } = useSession();
  const insets = useSafeAreaInsets();
  // Tablets and computers: the photo on the left, signing in on the right.
  const wide = useWidth() >= 760;
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await signIn(); } finally { setBusy(false); }
  };
  return (
    <View style={s.page}>
      <View style={[s.bar, { paddingTop: insets.top }]}>
        <View style={s.barIn}><Logo size={13} /></View>
      </View>
      <View style={wide ? s.row : s.col}>
      <View style={[s.photo, wide && s.photoWide]}>
        <Image source={PHOTO} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={400} accessible={false} />
      </View>
      <View style={[s.panel, wide && s.panelWide, { paddingBottom: Math.max(insets.bottom + 8, 24) }]}>
        <View style={s.wrap}>
          <Appear>
            <Label muted>Welcome</Label>
            <Title size={40} style={{ marginTop: 10 }}>Find the look.</Title>
          </Appear>
          <Appear delay={120}>
            <Button title="Sign in or sign up" onPress={go} busy={busy} disabled={!ready} style={{ marginTop: 22 }} />
            <Small muted style={{ marginTop: 12 }}>One account for the app and ppoeesque.com. We email you a code.</Small>
            <Pressable onPress={() => router.push('/about')} style={s.link} accessibilityRole="link" hitSlop={8}>
              <Small style={s.linkT}>What is PPOEESQUE?</Small>
            </Pressable>
          </Appear>
        </View>
      </View>
      </View>
      <Toast />
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  bar: { backgroundColor: C.white },
  barIn: { height: 52, justifyContent: 'center', paddingHorizontal: GUTTER },
  col: { flex: 1 },
  row: { flex: 1, flexDirection: 'row' },
  photo: { flex: 1, minHeight: 200, backgroundColor: C.soft, overflow: 'hidden' },
  photoWide: { maxWidth: 640 },
  panelWide: { flex: 1, justifyContent: 'center', paddingTop: 0, paddingHorizontal: 24 },
  panel: { backgroundColor: C.white, paddingTop: 26 },
  wrap: { width: '100%', maxWidth: Math.min(MAX, 460), alignSelf: 'center', paddingHorizontal: GUTTER },
  link: { alignSelf: 'flex-start', marginTop: 14, minHeight: 32, justifyContent: 'center' },
  linkT: { textDecorationLine: 'underline' }
});
