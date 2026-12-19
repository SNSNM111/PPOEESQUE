import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Page } from '../../ui/Chrome';
import { Body, Label, Small, Title } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { C, GUTTER, F, em } from '../../ui/theme';
import { useSession } from '../../lib/session';
import { openPage } from '../../lib/open';
import { LINKS } from '../../lib/config';
import { TasteBlock } from '../../ui/Taste';

export default function Account() {
  const { session, saved, signIn, signOut, ready } = useSession();
  return (
    <Page>
      <View style={s.wrap}>
        <Label muted style={{ marginTop: 28 }}>Account</Label>
        {session.loggedIn ? (
          <>
            <Title size={40} style={{ marginTop: 12 }}>You're signed in.</Title>
            <View style={s.plan}>
              <Row k="Plan" v={session.member ? 'Member' : 'Free'} />
              <Row k="Photo searches left this month" v={`${session.left} of ${session.limit}`} />
              <Row k="Saved finds" v={String(saved.size)} />
            </View>
            <Small muted style={{ marginTop: 10 }}>Searches reset on the 1st of every month. They're shared with the website.</Small>
            <Button title="Manage account" kind="ghost" onPress={() => openPage(LINKS.account)} style={{ marginTop: 28 }} />
            <Button title="Sign out" kind="link" onPress={signOut} style={{ marginTop: 8 }} />
            <TasteBlock />
          </>
        ) : (
          <>
            <Title size={40} style={{ marginTop: 12 }}>Sign in.</Title>
            <Body style={{ marginTop: 16 }}>Use your PPOEESQUE account, the same as on the website. A free account gives you {session.limit} photo searches a month. Signing up and signing in are the same: we email you a code.</Body>
            <Button title="Create a free account or sign in" onPress={signIn} disabled={!ready} style={{ marginTop: 24 }} />
          </>
        )}

        <View style={{ marginTop: 48, borderTopWidth: 1, borderTopColor: C.ink }}>
          {[
            ['Contact us', LINKS.contact],
            ['Privacy policy', LINKS.privacy],
            ['For sellers', LINKS.shops]
          ].map(([t, u]) => (
            <Pressable key={t} onPress={() => (u.startsWith('mailto:') ? Linking.openURL(u) : openPage(u))} style={s.link} accessibilityRole="link">
              <Text style={s.linkT}>{t}</Text>
              <Text style={s.linkT}>→</Text>
            </Pressable>
          ))}
        </View>
        <Small muted style={{ marginTop: 24 }}>PPOEESQUE {Constants.expoConfig?.version || ''}</Small>
      </View>
    </Page>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.row}>
      <Text style={s.rowK}>{k}</Text>
      <Text style={s.rowV}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: GUTTER },
  plan: { marginTop: 24, borderTopWidth: 1, borderTopColor: C.ink },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 52, borderBottomWidth: 1, borderBottomColor: C.line, gap: 12 },
  rowK: { flex: 1, fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.mut },
  rowV: { fontFamily: F.regular, fontSize: 16, color: C.ink },
  link: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 60, borderBottomWidth: 1, borderBottomColor: C.line },
  linkT: { fontFamily: F.regular, fontSize: 18, letterSpacing: em(18, -0.01), color: C.ink }
});
