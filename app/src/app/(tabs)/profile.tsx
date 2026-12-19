import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { Page, TopBar } from '../../ui/Chrome';
import { Body, Label, Small, Title } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { ProfileIcon } from '../../ui/Icons';
import { C, F, GUTTER, MAX, em } from '../../ui/theme';
import { useSession } from '../../lib/session';
import { useMarket } from '../../lib/market';
import { openPage } from '../../lib/open';
import { LINKS } from '../../lib/config';

/** Profile: the shopper's plan, their taste, selling, and the links that used to be the website's footer. */
export default function Profile() {
  const { session, saved, signIn, signOut, ready } = useSession();
  const { mine, loadMine, wanted } = useMarket();
  const wantedN = wanted.length;
  useEffect(() => { loadMine(); }, [loadMine]);
  const taste = session.taste;
  const tasteV = !session.loggedIn ? '' : !taste?.on ? 'Off' : taste.ready ? 'On' : `Learning · ${taste.points || 0} of ${taste.need || 5}`;
  return (
    <Page bar={<TopBar title="Profile" />}>
      <View style={s.wrap}>
        <View style={s.head}>
          <View style={s.avatar}><ProfileIcon size={30} on color={C.white} /></View>
          <View style={{ flex: 1 }}>
            <Title size={26}>{session.loggedIn ? 'Your profile' : 'Welcome'}</Title>
            <Small muted style={{ marginTop: 4 }}>{session.loggedIn ? (session.member ? 'Member' : 'Free account') : 'Sign in with your PPOEESQUE account.'}</Small>
          </View>
        </View>

        {session.loggedIn ? (
          <View style={s.group}>
            <Row k="Photo searches left" v={session.member ? 'Member' : `${Math.max(0, session.left)} of ${session.limit}`} />
            <Row k="Favourites" v={String(saved.size + wantedN)} onPress={() => router.navigate('/favourites')} />
            <Row k="Your taste" v={tasteV} onPress={() => router.push('/taste')} />
          </View>
        ) : (
          <View style={{ marginTop: 22 }}>
            <Body>A free account gives you {session.limit} photo searches a month, favourites and picks for you. Signing up and signing in are the same: we email you a code.</Body>
            <Button title="Sign in or sign up" onPress={signIn} disabled={!ready} style={{ marginTop: 18 }} />
          </View>
        )}
        {session.loggedIn ? <Small muted style={{ marginTop: 10 }}>Searches come back on the 1st of every month, shared with the website.</Small> : null}

        <Label muted style={s.groupLabel}>Sell</Label>
        <View style={[s.group, { marginTop: 0 }]}>
          <Row k="Sell a piece" onPress={() => router.push('/sell-item')} />
          {session.loggedIn ? <Row k="Your items" v={mine?.length ? String(mine.length) : ''} onPress={() => router.push('/my-items')} /> : null}
          <Row k="Join as a shop" onPress={() => router.push('/sell-shop')} />
        </View>

        <Label muted style={s.groupLabel}>PPOEESQUE</Label>
        <View style={[s.group, { marginTop: 0 }]}>
          <Row k="About" onPress={() => router.push('/about')} />
          <Row k="Contact us" link onPress={() => openPage(LINKS.contact)} />
          <Row k="Privacy policy" link onPress={() => openPage(LINKS.privacy)} />
          {session.loggedIn ? <Row k="Manage account" link onPress={() => openPage(LINKS.account)} /> : null}
        </View>

        {session.loggedIn ? <Button title="Sign out" kind="ghost" onPress={signOut} style={{ marginTop: 28 }} /> : null}
        <Small muted style={{ marginTop: 24, textAlign: 'center' }}>PPOEESQUE {Constants.expoConfig?.version || ''}</Small>
      </View>
    </Page>
  );
}

function Row({ k, v, onPress, link }: { k: string; v?: string; onPress?: () => void; link?: boolean }) {
  const inner = (
    <>
      <Text style={s.rowK}>{k}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {v ? <Text style={s.rowV}>{v}</Text> : null}
        {onPress ? <Text style={s.arrow}>{link ? '↗' : '›'}</Text> : null}
      </View>
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: C.soft }]} accessibilityRole={link ? 'link' : 'button'}>{inner}</Pressable>
  ) : (
    <View style={s.row}>{inner}</View>
  );
}

const s = StyleSheet.create({
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER, paddingTop: 22 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  groupLabel: { marginTop: 32, marginBottom: 8 },
  group: { marginTop: 22, borderTopWidth: 1, borderTopColor: C.ink },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 56, borderBottomWidth: 1, borderBottomColor: C.line, gap: 12 },
  rowK: { flex: 1, fontFamily: F.regular, fontSize: 17, letterSpacing: em(17, -0.01), color: C.ink },
  rowV: { fontFamily: F.regular, fontSize: 15, color: C.mut },
  arrow: { fontFamily: F.regular, fontSize: 20, color: C.mut, width: 14, textAlign: 'right' }
});
