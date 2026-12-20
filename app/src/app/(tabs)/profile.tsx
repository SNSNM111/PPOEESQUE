import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { Page } from '../../ui/Chrome';
import { Button } from '../../ui/Button';
import { Press } from '../../ui/Motion';
import { ProfileIcon } from '../../ui/Icons';
import { C, F, GUTTER, em } from '../../ui/theme';
import { useSession } from '../../lib/session';
import { useMarket } from '../../lib/market';
import { openPage } from '../../lib/open';
import { LINKS } from '../../lib/config';
import { Mono } from '../../ui/Seller';

/** Profile: the shopper's plan, favourites, taste and selling, and the links that used to be the website's footer. */
export default function Profile() {
  const { session, saved, signIn, signOut, ready } = useSession();
  const { mine, loadMine, wanted, profile } = useMarket();
  useEffect(() => { loadMine(); }, [loadMine]);
  const taste = session.taste;
  const tasteV = !taste?.on ? 'Off' : taste.ready ? 'On' : `Learning · ${taste.points || 0} of ${taste.need || 5}`;
  const left = Math.max(0, session.left);
  return (
    <Page large="Profile">
      <View style={s.wrap}>
        <View style={s.card}>
          <View style={s.cardTop}>
            {profile ? <Mono handle={profile.handle} name={profile.name} photo={profile.photo} size={52} /> : <View style={s.avatar}><ProfileIcon size={24} on color={C.white} /></View>}
            <View style={{ flex: 1 }}>
              <Text style={s.who} numberOfLines={1}>{!session.loggedIn ? 'Welcome' : profile?.name || (session.member ? 'Member' : 'Free account')}</Text>
              <Text style={s.whoX}>{!session.loggedIn ? 'Sign in to search, save and sell.' : profile ? `@${profile.handle}` : 'Signed in to PPOEESQUE'}</Text>
            </View>
          </View>
          {session.loggedIn && !session.member ? (
            <View style={{ marginTop: 20 }}>
              <View style={s.meterRow}>
                <Text style={s.meterK}>Photo searches</Text>
                <Text style={s.meterV}>{left} of {session.limit} left</Text>
              </View>
              <Meter part={session.limit ? left / session.limit : 0} />
              <Text style={s.meterX}>They come back on the 1st of every month, shared with the website.</Text>
            </View>
          ) : null}
          {!session.loggedIn ? (
            <>
              <Button title="Sign in or sign up" onPress={signIn} disabled={!ready} style={{ marginTop: 20 }} />
              <Text style={s.meterX}>A free account gives you {session.limit} photo searches a month, favourites and selling. We email you a code, no password.</Text>
            </>
          ) : null}
        </View>

        {session.loggedIn ? (
          <Group title="Yours">
            <Row k="Favourites" v={session.alerts?.fresh ? (session.alerts.fresh === 1 ? '1 price drop' : `${session.alerts.fresh} price drops`) : String(saved.size + wanted.length)} dot={!!session.alerts?.fresh} onPress={() => router.push('/favourites')} />
            <Row k="Your items" v={mine?.length ? String(mine.length) : ''} onPress={() => router.push('/my-items')} />
            <Row k="Your taste" v={tasteV} onPress={() => router.push('/taste')} />
          </Group>
        ) : (
          <Group title="Yours">
            <Row k="Favourites" onPress={() => router.push('/favourites')} />
          </Group>
        )}

        <Group title="Sell">
          <Row k="Sell a piece" onPress={() => router.push('/sell-item')} />
          {session.loggedIn ? (
            <Row k="Seller profile" v={profile ? `@${profile.handle}` : 'Not made yet'}
              onPress={() => router.push('/seller-profile')} />
          ) : null}
          <Row k="Join as a shop" onPress={() => router.push('/sell-shop')} />
        </Group>

        <Group title="PPOEESQUE">
          <Row k="About" onPress={() => router.push('/about')} />
          <Row k="Contact us" link onPress={() => openPage(LINKS.contact)} />
          <Row k="Privacy policy" link onPress={() => openPage(LINKS.privacy)} />
          {session.loggedIn ? <Row k="Manage account" link onPress={() => openPage(LINKS.account)} /> : null}
        </Group>

        {session.loggedIn ? <Button title="Sign out" kind="ghost" onPress={signOut} style={{ marginTop: 32 }} /> : null}
        <Text style={s.version}>PPOEESQUE {Constants.expoConfig?.version || ''}</Text>
      </View>
    </Page>
  );
}

/** A thin bar that fills to how many searches are left. */
function Meter({ part }: { part: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: Math.max(0, Math.min(1, part)), duration: 700, delay: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [part, v]);
  return (
    <View style={s.meter}>
      <Animated.View style={[s.fill, { width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
    </View>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 34 }}>
      <Text style={s.groupT}>{title}</Text>
      <View style={s.group}>{children}</View>
    </View>
  );
}

function Row({ k, v, onPress, link, dot }: { k: string; v?: string; onPress?: () => void; link?: boolean; dot?: boolean }) {
  return (
    <Press onPress={onPress} scale={0.985} style={s.row} accessibilityRole={link ? 'link' : 'button'}>
      <Text style={s.rowK}>{k}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {dot ? <View style={s.dot} /> : null}
        {v ? <Text style={[s.rowV, dot && { color: C.ink }]}>{v}</Text> : null}
        <Text style={s.arrow}>{link ? '↗' : '›'}</Text>
      </View>
    </Press>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: GUTTER, paddingTop: 18 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.ink },
  card: { backgroundColor: C.soft, padding: 20 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  who: { fontFamily: F.regular, fontSize: 22, lineHeight: 26, letterSpacing: em(22, -0.03), color: C.ink },
  whoX: { marginTop: 3, fontFamily: F.regular, fontSize: 13, color: C.mut },
  meterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  meterK: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.16), textTransform: 'uppercase', color: C.ink },
  meterV: { fontFamily: F.regular, fontSize: 13, color: C.ink },
  meter: { marginTop: 10, height: 3, backgroundColor: '#dcdcd8', overflow: 'hidden' },
  fill: { height: 3, backgroundColor: C.ink },
  meterX: { marginTop: 12, fontFamily: F.regular, fontSize: 12, lineHeight: 17, color: C.mut },
  groupT: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.16), textTransform: 'uppercase', color: C.mut, marginBottom: 6 },
  group: { borderTopWidth: 1, borderTopColor: C.ink },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#d6d6d6', gap: 12, backgroundColor: C.white },
  rowK: { flex: 1, fontFamily: F.regular, fontSize: 16, letterSpacing: em(16, -0.01), color: C.ink },
  rowV: { fontFamily: F.regular, fontSize: 14, color: C.mut },
  arrow: { fontFamily: F.regular, fontSize: 19, color: '#a3a3a3', width: 14, textAlign: 'right' },
  version: { marginTop: 28, fontFamily: F.regular, fontSize: 11, color: '#a3a3a3', textAlign: 'center' }
});
