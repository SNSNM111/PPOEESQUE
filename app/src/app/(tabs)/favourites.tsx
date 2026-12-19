import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Page, TopBar } from '../../ui/Chrome';
import { Body, Label, Small, Title } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { DealCard, ListingCard } from '../../ui/Cards';
import { useCardWidth } from '../../ui/Results';
import { HeartIcon } from '../../ui/Icons';
import { C, GUTTER, MAX } from '../../ui/theme';
import { useSession } from '../../lib/session';
import { useMarket } from '../../lib/market';

/** Favourites: every piece the shopper hearted, on the website or in the app. */
export default function Favourites() {
  const { session, saved, toggleSave, noteOpen, signIn, ready } = useSession();
  const w = useCardWidth();
  const show = session.currency || 'EUR';
  const rows = [...saved.values()];
  const { wanted, loadWanted } = useMarket();
  useFocusEffect(useCallback(() => { if (session.loggedIn) loadWanted(); }, [session.loggedIn, loadWanted]));
  return (
    <Page bar={<TopBar title="Favourites" />}>
      <View style={s.wrap}>
        {!session.loggedIn ? (
          <View style={s.empty}>
            <HeartIcon size={30} />
            <Title size={30} style={s.center}>Keep what you love.</Title>
            <Body muted style={s.center}>Tap the heart on any piece to keep it here, in the app and on the website.</Body>
            <Button title="Sign in" onPress={signIn} disabled={!ready} style={{ marginTop: 8, alignSelf: 'stretch' }} />
          </View>
        ) : !rows.length && !wanted.length ? (
          <View style={s.empty}>
            <HeartIcon size={30} />
            <Title size={30} style={s.center}>Nothing here yet.</Title>
            <Body muted style={s.center}>Tap the heart on any piece, or "I want this" on a pre-loved piece, to keep it here.</Body>
            <Button title="Browse items" kind="ghost" onPress={() => router.navigate('/items')} style={{ marginTop: 8, alignSelf: 'stretch' }} />
          </View>
        ) : (
          <>
            {wanted.length ? (
              <>
                <Label muted style={{ marginTop: 22 }}>Pre-loved pieces you want</Label>
                <Small muted style={{ marginTop: 6, marginBottom: 16 }}>We'll let you know when buying opens.</Small>
                <View style={s.grid}>
                  {wanted.map(l => <ListingCard key={l.id} l={l} width={w} />)}
                </View>
              </>
            ) : null}
            {rows.length ? (
              <>
                {wanted.length ? <Label muted style={{ marginTop: 10 }}>Saved pieces</Label> : null}
                <Small muted style={{ marginTop: wanted.length ? 6 : 16, marginBottom: 16 }}>{rows.length === 1 ? '1 piece' : `${rows.length} pieces`} · prices may have changed since you saved them</Small>
                <View style={s.grid}>
                  {rows.map(d => (
                    <DealCard key={d.id} d={d} width={w} show={show} saved onSave={() => toggleSave(d)} onOpen={() => noteOpen(d)} />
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
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  empty: { alignItems: 'center', gap: 14, paddingTop: 80, paddingHorizontal: 10 },
  center: { textAlign: 'center', color: C.ink }
});
