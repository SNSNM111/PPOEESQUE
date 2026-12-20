import { useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Title } from '../ui/Text';
import { Logo } from '../ui/Chrome';
import { GUTTER } from '../ui/theme';
import { mailIn, tokenIn, useSession } from '../lib/session';

/** Where the shop's sign-in sends the shopper back to, with the token after "#token=". */
export default function Login() {
  const { finishSignIn } = useSession();
  const url = Linking.useLinkingURL();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    const href = Platform.OS === 'web' ? window.location.href : url;
    const t = tokenIn(href), mail = mailIn(href);
    if (!t && Platform.OS !== 'web' && !url) return; // the address isn't known yet
    done.current = true;
    if (Platform.OS === 'web') window.history.replaceState(null, '', window.location.pathname);
    (async () => {
      if (t) await finishSignIn(t, mail);
      router.replace('/');
    })();
  }, [url, finishSignIn]);
  return (
    <View style={s.page}>
      <Logo size={13} />
      <Title size={36} style={{ marginTop: 12 }}>Signing you in…</Title>
    </View>
  );
}

const s = StyleSheet.create({ page: { flex: 1, backgroundColor: '#fff', justifyContent: 'center', paddingHorizontal: GUTTER } });
