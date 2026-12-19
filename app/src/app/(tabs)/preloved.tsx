import { useCallback, useEffect, useState } from 'react';
import { Animated, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { LargeTitle, TopBar, Toast, useScrollY } from '../../ui/Chrome';
import { Body } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { ListingCard } from '../../ui/Cards';
import { useCardWidth } from '../../ui/Results';
import { Appear, CardGhost, Press, UnderlineTabs } from '../../ui/Motion';
import { HangerIcon, PlusIcon } from '../../ui/Icons';
import { C, F, GUTTER, MAX, em } from '../../ui/theme';
import { browse, useMarket, type Page as ListPage } from '../../lib/market';
import type { Listing } from '../../lib/types';

/** Pre-loved: pieces our members sell from their own wardrobe, each checked by us before it shows. */
export default function PreLoved() {
  const { wantedIds } = useMarket();
  const w = useCardWidth();
  const { y, onScroll } = useScrollY();
  const [cat, setCat] = useState('all');
  const [page, setPage] = useState<ListPage | null>(null);
  const [items, setItems] = useState<Listing[]>([]);
  const [cats, setCats] = useState<{ key: string; title: string }[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (offset: number) => {
    setBusy(true); setFailed(false);
    try {
      const d = await browse(cat, offset);
      setPage(d);
      if (d.categories?.length) setCats(d.categories);
      setItems(old => (offset ? [...old, ...d.items.filter(x => !old.some(o => o.id === x.id))] : d.items));
    } catch { setFailed(true); }
    setBusy(false);
  }, [cat]);
  useEffect(() => { setItems([]); setPage(null); load(0); }, [load]);

  const refresh = async () => { setRefreshing(true); await load(0); setRefreshing(false); };
  const sell = () => router.push('/sell-item');

  return (
    <View style={s.page}>
      <TopBar title="Pre-loved" scrollY={y} />
      <Animated.ScrollView
        stickyHeaderIndices={[1]}
        contentContainerStyle={{ paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.ink} />}
        onScroll={onScroll(e => {
          const { layoutMeasurement: l, contentOffset: o, contentSize: c } = e.nativeEvent;
          if (l.height + o.y > c.height - 700 && page?.more && !busy) load(items.length);
        })}
        scrollEventThrottle={16}
      >
        <View style={s.head}>
          <LargeTitle title="Pre-loved" kicker="From members' wardrobes">
            <Text style={s.lede}>Designer and vintage pieces. We check every one before it shows.</Text>
          </LargeTitle>
          <View style={s.wrap}>
            <Press onPress={sell} scale={0.98} style={s.sell} accessibilityRole="button" accessibilityLabel="Sell a piece">
              <View style={{ flex: 1 }}>
                <Text style={s.sellT}>Sell a piece</Text>
                <Text style={s.sellX}>Free to list. Add photos and a price, we do the rest.</Text>
              </View>
              <View style={s.sellPlus}><PlusIcon size={14} color={C.ink} /></View>
            </Press>
          </View>
        </View>

        <View style={s.sticky}>
          {cats.length ? <View style={s.tabsIn}><UnderlineTabs tabs={[{ key: 'all', title: 'All' }, ...cats]} value={cat} onChange={setCat} /></View> : null}
        </View>

        <View style={s.wrap}>
          {failed && !items.length ? (
            <>
              <Body style={{ marginTop: 28 }}>We couldn't load the pieces. Check your connection and try again.</Body>
              <Button title="Try again" kind="ghost" onPress={() => load(0)} style={{ marginTop: 16 }} />
            </>
          ) : !page ? (
            <View style={[s.grid, { marginTop: 22 }]}>
              {[0, 1, 2, 3].map(i => <CardGhost key={i} width={w} />)}
            </View>
          ) : !items.length ? (
            <Appear style={s.empty}>
              <HangerIcon size={34} />
              <Text style={s.emptyT}>{cat === 'all' ? 'The first pieces are on their way.' : 'Nothing in this category yet.'}</Text>
              <Body muted style={{ textAlign: 'center' }}>Have something you no longer wear? Be one of the first to sell it here.</Body>
              <Button title="Sell a piece" kind="ghost" onPress={sell} style={{ marginTop: 6, alignSelf: 'stretch' }} />
            </Appear>
          ) : (
            <>
              <Text style={s.count}>{page.total === 1 ? '1 piece' : `${page.total} pieces`}</Text>
              <View style={s.grid}>
                {items.map((l, i) => (
                  <Appear key={l.id} delay={i < 6 ? i * 60 : 0}>
                    <ListingCard l={l} width={w} wanted={wantedIds.has(l.id)} />
                  </Appear>
                ))}
              </View>
              {busy ? <View style={s.grid}>{[0, 1].map(i => <CardGhost key={i} width={w} />)}</View> : null}
            </>
          )}
        </View>
      </Animated.ScrollView>
      <Toast />
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  head: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingBottom: 18 },
  lede: { marginTop: 10, fontFamily: F.regular, fontSize: 15, lineHeight: 21, color: C.mut, maxWidth: 320 },
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER },
  sticky: { backgroundColor: C.white },
  tabsIn: { width: '100%', maxWidth: MAX, alignSelf: 'center' },
  sell: { marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.ink, paddingVertical: 16, paddingHorizontal: 18 },
  sellT: { fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.18), textTransform: 'uppercase', color: C.white },
  sellX: { marginTop: 5, fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.72)' },
  sellPlus: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  count: { marginTop: 18, marginBottom: 14, fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.16), textTransform: 'uppercase', color: C.mut },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  empty: { alignItems: 'center', gap: 14, paddingTop: 44, paddingHorizontal: 8 },
  emptyT: { fontFamily: F.regular, fontSize: 24, lineHeight: 28, letterSpacing: em(24, -0.035), color: C.ink, textAlign: 'center' }
});
