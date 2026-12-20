import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { BarButton, Page, TopBar } from '../ui/Chrome';
import { Body, Small, Title } from '../ui/Text';
import { Button } from '../ui/Button';
import { C, F, GUTTER, MAX, em } from '../ui/theme';
import { useSession } from '../lib/session';
import { STATUS, useMarket } from '../lib/market';
import { money } from '../lib/money';
import type { Listing } from '../lib/types';
import { MyProfile } from '../ui/Seller';

/** Your items: the seller's own profile (only they see it), what they are selling, its status, and how
 *  many people want each piece. */
export default function MyItems() {
  const { session, signIn, ready } = useSession();
  const { mine, loadMine, change, profile, soldEver } = useMarket();
  useFocusEffect(useCallback(() => { loadMine(); }, [loadMine]));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  let body: React.ReactNode;
  if (!session.loggedIn) {
    body = (
      <View style={{ paddingTop: 28 }}>
        <Title size={30}>Sign in to see your items.</Title>
        <Button title="Sign in" onPress={signIn} disabled={!ready} style={{ marginTop: 20 }} />
      </View>
    );
  } else if (!mine) {
    body = <ActivityIndicator color={C.ink} style={{ marginTop: 60 }} />;
  } else if (!mine.length) {
    body = (
      <View style={{ paddingTop: profile ? 0 : 28 }}>
        {profile ? <MyProfile profile={profile} /> : null}
        <Title size={30} style={{ marginTop: profile ? 28 : 0 }}>Nothing for sale yet.</Title>
        <Button title="Sell a piece" onPress={() => router.push('/sell-item')} style={{ marginTop: 20 }} />
      </View>
    );
  } else {
    const wants = mine.reduce((n, l) => n + (l.status === 'live' ? l.wants : 0), 0);
    body = (
      <>
        {profile ? <MyProfile profile={profile} /> : null}
        <View style={s.sum}>
          <Sum n={mine.filter(l => l.status === 'live').length} t="For sale" />
          <Sum n={mine.filter(l => l.status === 'pending').length} t="Waiting" />
          <Sum n={Math.max(soldEver, mine.filter(l => l.status === 'sold').length)} t="Sold" />
          <Sum n={wants} t="Want them" />
        </View>
        <Button title="Sell another piece" onPress={() => router.push('/sell-item')} style={{ marginTop: 18 }} />
        <View style={{ marginTop: 22, borderTopWidth: 1, borderTopColor: C.ink }}>
          {mine.map(l => <Row key={l.id} l={l} change={change} />)}
        </View>
        <Small muted style={{ marginTop: 16 }}>Buying through PPOEESQUE opens soon. You keep your pieces until they sell.</Small>
      </>
    );
  }

  return (
    <Page bar={<TopBar title="Your items" left={<BarButton title="‹ Back" onPress={back} />} />}>
      <View style={s.wrap}>{body}</View>
    </Page>
  );
}

function Sum({ n, t }: { n: number; t: string }) {
  return (
    <View style={s.sumCell}>
      <Text style={s.sumN}>{n}</Text>
      <Text style={s.sumT}>{t}</Text>
    </View>
  );
}

function Row({ l, change }: { l: Listing; change: (id: string, action: 'price' | 'sold' | 'remove', price?: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState(String(l.price));
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (action: 'price' | 'sold' | 'remove', p?: string) => { setBusy(true); const ok = await change(l.id, action, p); setBusy(false); if (ok) { setOpen(false); setAsking(false); } };
  return (
    <View style={s.row}>
      <Pressable onPress={() => router.push(`/item?id=${l.id}`)} style={s.pic} accessibilityRole="link" accessibilityLabel={l.title}>
        {l.photos[0] ? <Image source={{ uri: l.photos[0] }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={[s.status, l.status === 'live' && { color: C.ink }]}>{STATUS[l.status]}{l.status === 'live' && l.wants ? ` · ${l.wants} want it` : ''}</Text>
        <Text style={s.designer} numberOfLines={1}>{l.designer}</Text>
        <Text style={s.title} numberOfLines={2}>{l.title}</Text>
        <Text style={s.price}>{money(l.price, l.currency)}</Text>
        {l.status === 'hidden' ? <Small muted style={{ marginTop: 6 }}>We didn't approve this piece. Write to us if you think it's a mistake.</Small> : null}
        {l.status === 'pending' || l.status === 'live' ? (
          <Pressable onPress={() => setOpen(o => !o)} style={{ marginTop: 8 }} accessibilityRole="button"><Small style={{ textDecorationLine: 'underline' }}>{open ? 'Close' : 'Change'}</Small></Pressable>
        ) : (
          <Pressable onPress={() => run('remove')} style={{ marginTop: 8 }} accessibilityRole="button"><Small style={{ textDecorationLine: 'underline' }}>Delete</Small></Pressable>
        )}
        {open ? (
          <View style={{ marginTop: 12, gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={price} onChangeText={t => setPrice(t.replace(/[^\d.,]/g, ''))} keyboardType="decimal-pad" style={s.input} accessibilityLabel="New price in euros" />
              <Button title="Save price" kind="ghost" busy={busy} onPress={() => run('price', price)} style={{ flex: 1 }} />
            </View>
            {l.status === 'live' ? <Button title="Mark as sold" kind="ghost" busy={busy} onPress={() => run('sold')} /> : null}
            {asking ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Yes, delete" busy={busy} onPress={() => run('remove')} style={{ flex: 1 }} />
                <Button title="Keep it" kind="ghost" onPress={() => setAsking(false)} style={{ flex: 1 }} />
              </View>
            ) : <Button title="Delete" kind="link" onPress={() => setAsking(true)} />}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER, paddingTop: 18 },
  sum: { flexDirection: 'row', marginTop: 16, borderWidth: 1, borderColor: C.line },
  sumCell: { flex: 1, alignItems: 'center', paddingVertical: 14, borderRightWidth: 1, borderRightColor: C.line },
  sumN: { fontFamily: F.regular, fontSize: 26, color: C.ink },
  sumT: { marginTop: 2, fontFamily: F.medium, fontSize: 9, letterSpacing: em(9, 0.08), textTransform: 'uppercase', color: C.mut },
  row: { flexDirection: 'row', gap: 14, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: C.line },
  pic: { width: 92, height: 115, backgroundColor: C.soft, overflow: 'hidden' },
  status: { fontFamily: F.medium, fontSize: 9.5, letterSpacing: em(9.5, 0.14), textTransform: 'uppercase', color: C.mut },
  designer: { marginTop: 6, fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.12), textTransform: 'uppercase', color: C.ink },
  title: { marginTop: 2, fontFamily: F.regular, fontSize: 15, lineHeight: 20, color: C.ink },
  price: { marginTop: 4, fontFamily: F.medium, fontSize: 14, color: C.ink },
  input: { width: 110, borderWidth: 1, borderColor: C.ink, paddingHorizontal: 12, paddingVertical: 10, fontFamily: F.regular, fontSize: 16, color: C.ink }
});
