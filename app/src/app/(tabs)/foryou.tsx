import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Page, TopBar, BarButton } from '../../ui/Chrome';
import { Body, Label, Small, Title } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { DealCard } from '../../ui/Cards';
import { ForYouIcon } from '../../ui/Icons';
import { useCardWidth } from '../../ui/Results';
import { C, F, GUTTER, MAX, em } from '../../ui/theme';
import { useSession } from '../../lib/session';
import { cap, useTaste } from '../../lib/taste';

const PROMISES = [
  'We learn from the pieces you search, save and open.',
  'We keep words, like “black blazer” and the designers you like. Never your photos.',
  'Switch it off any time and we delete what we learnt.'
];

/** For you: pieces picked from the shopper's taste, once they switch taste learning on. */
export default function ForYou() {
  const { session, saved, toggleSave, noteOpen, signIn, ready } = useSession();
  const { card, options, pieces, status, busy, load, picks, send, setMine } = useTaste();
  const w = useCardWidth();
  const show = session.currency || 'EUR';
  const [refreshing, setRefreshing] = useState(false);

  // Fresh picks each time the tab opens: what the shopper did elsewhere may have taught us more.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const refresh = async () => { setRefreshing(true); await picks(true); setRefreshing(false); };
  const edit = card?.on ? <BarButton title="Edit" onPress={() => router.push('/taste')} /> : undefined;

  let body: React.ReactNode;
  if (!session.loggedIn) {
    body = (
      <View style={s.empty}>
        <ForYouIcon size={30} on />
        <Title size={30} style={s.center}>Your own stylist.</Title>
        <Body muted style={s.center}>Sign in, switch on taste learning, and we pick pieces for you from shops around the world.</Body>
        <Button title="Sign in" onPress={signIn} disabled={!ready} style={{ marginTop: 8, alignSelf: 'stretch' }} />
      </View>
    );
  } else if (!card) {
    body = <ActivityIndicator color={C.ink} style={{ marginTop: 80 }} />;
  } else if (!card.on) {
    body = (
      <View style={{ paddingTop: 28 }}>
        <Label muted>Taste learning</Label>
        <Title size={32} style={{ marginTop: 12 }}>Pieces picked for you.</Title>
        <Body style={{ marginTop: 14 }}>Let us learn what you like, and we pick pieces for you, new and pre-owned.</Body>
        <View style={s.promises}>
          {PROMISES.map((t, i) => (
            <View key={t} style={s.promise}>
              <Text style={s.promiseN}>{String(i + 1).padStart(2, '0')}</Text>
              <Body style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>{t}</Body>
            </View>
          ))}
        </View>
        <Button title="Switch on taste learning" busy={busy} onPress={() => send('on', 'Taste learning is on')} style={{ marginTop: 24 }} />
      </View>
    );
  } else if (!card.ready) {
    const mine = card.mine;
    const pts = card.points || 0, need = card.need || 5;
    body = (
      <View style={{ paddingTop: 28 }}>
        <Label muted>Learning your taste</Label>
        <Title size={32} style={{ marginTop: 12 }}>{pts} of {need}.</Title>
        <View style={s.meter}>{Array.from({ length: need }, (_, i) => <View key={i} style={[s.meterBit, i < pts && { backgroundColor: C.ink }]} />)}</View>
        <Body style={{ marginTop: 16 }}>Search, save or open a few more pieces, or tap the styles you like. Your picks appear here.</Body>
        {options?.styles.length ? (
          <>
            <Label muted style={{ marginTop: 26 }}>Styles you like</Label>
            <View style={s.pills}>
              {options.styles.map(x => {
                const on = !!mine?.styles.includes(x);
                return (
                  <Pressable key={x} onPress={() => setMine(m => ({ styles: on ? m.styles.filter(y => y !== x) : [...m.styles, x] }))}
                    style={[s.pill, on && s.pillOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                    <Text style={[s.pillT, on && { color: C.white }]}>{cap(x)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
        <Button title="More about your taste" kind="ghost" onPress={() => router.push('/taste')} style={{ marginTop: 26 }} />
      </View>
    );
  } else {
    body = (
      <View style={{ paddingTop: 22 }}>
        <Title size={32}>For you.</Title>
        <Small muted style={{ marginTop: 8, marginBottom: 18 }}>Picked from what you search, save and open. Pull down for new picks.</Small>
        {status === 'loading' && !pieces.length ? (
          <ActivityIndicator color={C.ink} style={{ marginTop: 40 }} />
        ) : status === 'error' && !pieces.length ? (
          <>
            <Body>We couldn't load your picks right now.</Body>
            <Button title="Try again" kind="ghost" onPress={() => picks(true)} style={{ marginTop: 16 }} />
          </>
        ) : !pieces.length ? (
          <Body muted>Nothing new for you right now. Try again later, or add designers and styles under Edit.</Body>
        ) : (
          <View style={s.grid}>
            {pieces.map(d => <DealCard key={d.id} d={d} width={w} show={show} saved={saved.has(d.id)} onSave={() => toggleSave(d)} onOpen={() => noteOpen(d)} />)}
          </View>
        )}
        {pieces.length ? <Button title="New picks" kind="ghost" busy={status === 'loading'} onPress={() => picks(true)} style={{ marginTop: 8 }} /> : null}
      </View>
    );
  }

  return (
    <Page bar={<TopBar title="For you" right={edit} />}
      refreshControl={card?.ready ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.ink} /> : undefined}>
      <View style={s.wrap}>{body}</View>
    </Page>
  );
}

const s = StyleSheet.create({
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  empty: { alignItems: 'center', gap: 14, paddingTop: 80, paddingHorizontal: 10 },
  center: { textAlign: 'center', color: C.ink },
  promises: { marginTop: 20, borderTopWidth: 1, borderTopColor: C.ink },
  promise: { flexDirection: 'row', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  promiseN: { width: 24, fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.16), color: C.ink, paddingTop: 3 },
  meter: { flexDirection: 'row', gap: 6, marginTop: 16 },
  meterBit: { flex: 1, height: 4, backgroundColor: C.line },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  pill: { paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: C.line },
  pillOn: { backgroundColor: C.ink, borderColor: C.ink },
  pillT: { fontFamily: F.regular, fontSize: 14, color: C.ink }
});
