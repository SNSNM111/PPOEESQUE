import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { BarButton, Page, TopBar } from '../ui/Chrome';
import { Body, Label } from '../ui/Text';
import { Button } from '../ui/Button';
import { ListingCard } from '../ui/Cards';
import { Appear, Press } from '../ui/Motion';
import { useCardWidth } from '../ui/Results';
import { Mono } from '../ui/Seller';
import { C, F } from '../ui/theme';
import { useMarket } from '../lib/market';
import type { Followed, Listing } from '../lib/types';

/** The sellers the member follows, and the newest pieces from them. */
export default function Following() {
  const { following, wantedIds } = useMarket();
  const w = useCardWidth();
  const [d, setD] = useState<{ sellers: Followed[]; items: Listing[] } | null | undefined>(undefined);
  useFocusEffect(useCallback(() => { following().then(setD); }, [following]));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  let body: React.ReactNode;
  if (d === undefined) body = <ActivityIndicator color={C.ink} style={{ marginTop: 60 }} />;
  else if (!d) {
    body = (
      <>
        <Body style={{ marginTop: 28 }}>We couldn't load this. Check your connection and try again.</Body>
        <Button title="Try again" kind="ghost" onPress={() => { setD(undefined); following().then(setD); }} style={{ marginTop: 16 }} />
      </>
    );
  } else if (!d.sellers.length) {
    body = (
      <View style={{ paddingTop: 28 }}>
        <Body muted>You don't follow anyone yet. Tap Follow on a seller's page to see their new pieces here.</Body>
        <Button title="See pre-loved pieces" kind="ghost" onPress={() => router.push('/preloved')} style={{ marginTop: 20 }} />
      </View>
    );
  } else {
    body = (
      <>
        <View style={s.list}>
          {d.sellers.map(p => (
            <Press key={p.handle} onPress={() => router.push(`/seller?handle=${encodeURIComponent(p.handle)}`)} scale={0.985} style={s.row} accessibilityRole="link">
              <Mono handle={p.handle} name={p.name} photo={p.photo} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.rowT} numberOfLines={1}>{p.name || `@${p.handle}`}</Text>
                <Text style={s.rowX} numberOfLines={1}>{[p.name ? `@${p.handle}` : '', p.live === 1 ? '1 piece for sale' : `${p.live} pieces for sale`].filter(Boolean).join('  ·  ')}</Text>
              </View>
              <Text style={s.arrow}>›</Text>
            </Press>
          ))}
        </View>
        {d.items.length ? (
          <>
            <Label muted style={{ marginTop: 34 }}>New from sellers you follow</Label>
            <View style={s.grid}>
              {d.items.map((l, i) => (
                <Appear key={l.id} delay={i < 6 ? i * 60 : 0}><ListingCard l={l} width={w} wanted={wantedIds.has(l.id)} /></Appear>
              ))}
            </View>
          </>
        ) : null}
      </>
    );
  }

  return (
    <Page bar={<TopBar title="Following" left={<BarButton title="‹ Back" onPress={back} />} />}>
      <View style={s.wrap}>{body}</View>
    </Page>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' },
  list: { marginTop: 16, borderTopWidth: 1, borderTopColor: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#d6d6d6', backgroundColor: C.white },
  rowT: { fontFamily: F.regular, fontSize: 16, color: C.ink },
  rowX: { marginTop: 2, fontFamily: F.regular, fontSize: 13, color: C.mut },
  arrow: { fontFamily: F.regular, fontSize: 19, color: '#a3a3a3' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 16 }
});
