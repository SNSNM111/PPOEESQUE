import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { BarButton, Page } from '../ui/Chrome';
import { Body } from '../ui/Text';
import { Button } from '../ui/Button';
import { DealCard, ListingCard } from '../ui/Cards';
import { useCardWidth } from '../ui/Results';
import { Appear } from '../ui/Motion';
import { HeartIcon } from '../ui/Icons';
import { C, F, GUTTER, em } from '../ui/theme';
import { useSession } from '../lib/session';
import { useMarket } from '../lib/market';

/** Favourites: every piece the shopper hearted, on the website or in the app, and pre-loved pieces they want. */
export default function Favourites() {
  const { session, saved, toggleSave, noteOpen, signIn, ready } = useSession();
  const w = useCardWidth();
  const show = session.currency || 'EUR';
  const rows = [...saved.values()];
  const { wanted, loadWanted } = useMarket();
  useFocusEffect(useCallback(() => { if (session.loggedIn) loadWanted(); }, [session.loggedIn, loadWanted]));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <Page large="Favourites" left={<BarButton title="‹ Back" onPress={back} />}>
      <View style={s.wrap}>
        {!session.loggedIn ? (
          <View style={s.empty}>
            <HeartIcon size={30} />
            <Text style={s.emptyT}>Keep what you love.</Text>
            <Body muted style={s.center}>Tap the heart on any piece to keep it here, in the app and on the website.</Body>
            <Button title="Sign in" onPress={signIn} disabled={!ready} style={{ marginTop: 8, alignSelf: 'stretch' }} />
          </View>
        ) : !rows.length && !wanted.length ? (
          <View style={s.empty}>
            <HeartIcon size={30} />
            <Text style={s.emptyT}>Nothing here yet.</Text>
            <Body muted style={s.center}>Tap the heart on any piece, or "I want this" on a pre-loved piece, to keep it here.</Body>
            <Button title="Browse items" kind="ghost" onPress={() => router.navigate('/items')} style={{ marginTop: 8, alignSelf: 'stretch' }} />
          </View>
        ) : (
          <>
            {wanted.length ? (
              <>
                <Text style={s.label}>Pre-loved pieces you want</Text>
                <Text style={s.note}>We'll let you know when buying opens.</Text>
                <View style={s.grid}>
                  {wanted.map((l, i) => <Appear key={l.id} delay={i < 6 ? i * 60 : 0}><ListingCard l={l} width={w} /></Appear>)}
                </View>
              </>
            ) : null}
            {rows.length ? (
              <>
                <Text style={s.label}>{wanted.length ? 'Saved pieces' : rows.length === 1 ? '1 piece' : `${rows.length} pieces`}</Text>
                <Text style={s.note}>Prices may have changed since you saved them.</Text>
                <View style={s.grid}>
                  {rows.map((d, i) => (
                    <Appear key={d.id} delay={i < 6 ? i * 60 : 0}>
                      <DealCard d={d} width={w} show={show} saved onSave={() => toggleSave(d)} onOpen={() => noteOpen(d)} />
                    </Appear>
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: GUTTER },
  label: { marginTop: 22, fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.16), textTransform: 'uppercase', color: C.ink },
  note: { marginTop: 6, marginBottom: 16, fontFamily: F.regular, fontSize: 12, lineHeight: 17, color: C.mut },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  empty: { alignItems: 'center', gap: 14, paddingTop: 56, paddingHorizontal: 10 },
  emptyT: { fontFamily: F.regular, fontSize: 26, lineHeight: 30, letterSpacing: em(26, -0.035), color: C.ink, textAlign: 'center' },
  center: { textAlign: 'center' }
});
