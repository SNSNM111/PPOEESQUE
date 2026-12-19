import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TopBar, Toast } from '../../ui/Chrome';
import { Body, Label, Small, Title } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { router } from 'expo-router';
import { DealCard, ListingCard } from '../../ui/Cards';
import { useCardWidth } from '../../ui/Results';
import { C, F, GUTTER, MAX, em } from '../../ui/theme';
import { useSession } from '../../lib/session';
import { open } from '../../lib/api';
import { browse, useMarket, type Page as ListPage } from '../../lib/market';
import type { Deal, Listing } from '../../lib/types';

type Trend = { key: string; title: string; text: string; sources?: string[]; cats: string[] };
type List = { season: string; categories: { key: string; title: string }[]; trends: Trend[] };
type Row = { status: 'loading' | 'done' | 'error'; pieces: Deal[] };

const CARD = 150;

/** Items: two shelves under one switch. Trending items from the season, and pre-loved pieces our members sell. */
export default function Items() {
  const [mode, setMode] = useState<'trending' | 'preloved'>('trending');
  return (
    <View style={s.page}>
      <TopBar title="Items" />
      <View style={s.switchWrap}>
        <View style={s.switch} accessibilityRole="tablist">
          {([['trending', 'Trending'], ['preloved', 'Pre-loved']] as const).map(([k, t]) => (
            <Pressable key={k} onPress={() => setMode(k)} style={[s.sw, mode === k && s.swOn]} accessibilityRole="tab" accessibilityState={{ selected: mode === k }}>
              <Text style={[s.swT, mode === k && { color: C.white }]}>{t}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {mode === 'trending' ? <Trending /> : <PreLoved />}
      <Toast />
    </View>
  );
}

/**
 * The season's trending items, the same as "Trending items" on the website, sorted by
 * category. Each trend is a row of real pieces for sale now, new and pre-owned.
 */
function Trending() {
  const { session, saved, toggleSave, noteOpen } = useSession();
  const [list, setList] = useState<List | null>(null);
  const [failed, setFailed] = useState(false);
  const [cat, setCat] = useState('all');
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [refreshing, setRefreshing] = useState(false);
  const country = session.country || '';
  const show = session.currency || 'EUR';

  const loadList = useCallback(async () => {
    setFailed(false);
    try { setList(await open<List>('/api/trends')); } catch { setFailed(true); }
  }, []);
  useEffect(() => { loadList(); }, [loadList]);

  // "All" starts with a different trend each day, so the first screen changes.
  const trends = useMemo(() => {
    if (!list) return [];
    if (cat !== 'all') return list.trends.filter(t => t.cats.includes(cat));
    const day = Math.floor(Date.now() / 86400000) % Math.max(1, list.trends.length);
    return [...list.trends.slice(day), ...list.trends.slice(0, day)];
  }, [list, cat]);

  const loadRow = useCallback(async (key: string, again = false) => {
    setRows(r => (r[key] && !again && r[key].status !== 'error' ? r : { ...r, [key]: { status: 'loading', pieces: r[key]?.pieces || [] } }));
    try {
      const d = await open<{ pieces: Deal[]; error?: string }>(`/api/trends/${encodeURIComponent(key)}?country=${encodeURIComponent(country)}`);
      setRows(r => ({ ...r, [key]: { status: d.error && !d.pieces?.length ? 'error' : 'done', pieces: d.pieces || [] } }));
    } catch {
      setRows(r => ({ ...r, [key]: { status: 'error', pieces: [] } }));
    }
  }, [country]);

  // Load the rows on screen, a few at a time, so the shops aren't asked for everything at once.
  const [shown, setShown] = useState(4);
  useEffect(() => { setShown(4); }, [cat]);
  useEffect(() => {
    trends.slice(0, shown).forEach(t => { if (!rows[t.key]) loadRow(t.key); });
  }, [trends, shown, rows, loadRow]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all(trends.slice(0, shown).map(t => loadRow(t.key, true)));
    setRefreshing(false);
  };

  const visible = trends.slice(0, shown).filter(t => rows[t.key]?.status !== 'done' || rows[t.key].pieces.length);

  return (
    <View style={{ flex: 1 }}>
      {list?.categories.length ? (
        <View style={s.tabsWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
            {[{ key: 'all', title: 'All' }, ...list.categories].map(c => (
              <Pressable key={c.key} onPress={() => setCat(c.key)} style={[s.tab, cat === c.key && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: cat === c.key }}>
                <Text style={[s.tabT, cat === c.key && { color: C.white }]}>{c.title}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.ink} />}
        onScroll={e => {
          const { layoutMeasurement: l, contentOffset: o, contentSize: c } = e.nativeEvent;
          if (l.height + o.y > c.height - 600 && shown < trends.length) setShown(n => Math.min(trends.length, n + 3));
        }}
        scrollEventThrottle={200}
      >
        <View style={s.wrap}>
          <Label muted style={{ marginTop: 22 }}>Recommended{list?.season ? ` · ${list.season}` : ''}</Label>
          <Title size={34} style={{ marginTop: 10 }}>Trending items.</Title>
          <Body muted style={{ marginTop: 10 }}>What fashion editors picked from the season's shows, and the pieces you can buy now, new and pre-owned.</Body>
        </View>

        {failed ? (
          <View style={s.wrap}>
            <Body style={{ marginTop: 28 }}>We couldn't load the trending items. Check your connection and try again.</Body>
            <Button title="Try again" kind="ghost" onPress={loadList} style={{ marginTop: 16 }} />
          </View>
        ) : !list ? (
          <ActivityIndicator color={C.ink} style={{ marginTop: 40 }} />
        ) : !trends.length ? (
          <View style={s.wrap}><Body muted style={{ marginTop: 28 }}>Trending items are coming soon.</Body></View>
        ) : null}

        {visible.map(t => {
          const r = rows[t.key];
          return (
            <View key={t.key} style={s.row}>
              <View style={s.wrap}>
                <Text style={s.rowT}>{t.title}</Text>
                <Small muted style={{ marginTop: 6 }}>{t.text}</Small>
                {t.sources?.length ? <Text style={s.src}>As seen in {t.sources.join(', ')}</Text> : null}
              </View>
              {!r || r.status === 'loading' && !r.pieces.length ? (
                <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.strip}>
                  {[0, 1, 2].map(i => <View key={i} style={s.ghost} />)}
                </ScrollView>
              ) : r.status === 'error' ? (
                <View style={s.wrap}>
                  <Pressable onPress={() => loadRow(t.key, true)} style={{ marginTop: 14 }} accessibilityRole="button">
                    <Small style={{ textDecorationLine: 'underline' }}>Couldn't load these pieces. Tap to try again.</Small>
                  </Pressable>
                </View>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.strip}>
                  {r.pieces.map(d => (
                    <DealCard key={d.id} d={d} width={CARD} show={show} saved={saved.has(d.id)} onSave={() => toggleSave(d)} onOpen={() => noteOpen(d)} />
                  ))}
                </ScrollView>
              )}
            </View>
          );
        })}
        {list && shown < trends.length ? <ActivityIndicator color={C.mut} style={{ marginTop: 10 }} /> : null}
      </ScrollView>
    </View>
  );
}

/** Pre-loved: pieces our members sell, each checked by us before it shows. */
function PreLoved() {
  const { wantedIds } = useMarket();
  const w = useCardWidth();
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

  return (
    <View style={{ flex: 1 }}>
      {cats.length ? (
        <View style={s.tabsWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
            {[{ key: 'all', title: 'All' }, ...cats].map(c => (
              <Pressable key={c.key} onPress={() => setCat(c.key)} style={[s.tab, cat === c.key && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: cat === c.key }}>
                <Text style={[s.tabT, cat === c.key && { color: C.white }]}>{c.title}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.ink} />}
        onScroll={e => {
          const { layoutMeasurement: l, contentOffset: o, contentSize: c } = e.nativeEvent;
          if (l.height + o.y > c.height - 600 && page?.more && !busy) load(items.length);
        }}
        scrollEventThrottle={200}
      >
        <View style={s.wrap}>
          <Label muted style={{ marginTop: 22 }}>From our members</Label>
          <Title size={34} style={{ marginTop: 10 }}>Pre-loved.</Title>
          <Body muted style={{ marginTop: 10 }}>Designer and vintage pieces people sell from their own wardrobe. We check every item before it shows.</Body>

          <Pressable onPress={() => router.push('/sell-item')} style={s.sellCard} accessibilityRole="button" accessibilityLabel="Sell a piece">
            <View style={{ flex: 1 }}>
              <Text style={s.sellT}>Sell a piece</Text>
              <Small muted style={{ marginTop: 4 }}>Free to list. Add photos, a price, and we do the rest.</Small>
            </View>
            <Text style={s.sellPlus}>＋</Text>
          </Pressable>

          {failed && !items.length ? (
            <>
              <Body style={{ marginTop: 28 }}>We couldn't load the pieces. Check your connection and try again.</Body>
              <Button title="Try again" kind="ghost" onPress={() => load(0)} style={{ marginTop: 16 }} />
            </>
          ) : !page ? (
            <ActivityIndicator color={C.ink} style={{ marginTop: 40 }} />
          ) : !items.length ? (
            <View style={{ marginTop: 28 }}>
              <Body>{cat === 'all' ? 'The first pieces are on their way.' : 'Nothing in this category yet.'}</Body>
              <Small muted style={{ marginTop: 6 }}>Have something you no longer wear? Be one of the first to sell it here.</Small>
            </View>
          ) : (
            <>
              <Small muted style={{ marginTop: 22, marginBottom: 16 }}>{page.total === 1 ? '1 piece' : `${page.total} pieces`}</Small>
              <View style={s.grid}>
                {items.map(l => <ListingCard key={l.id} l={l} width={w} wanted={wantedIds.has(l.id)} />)}
              </View>
              {busy ? <ActivityIndicator color={C.mut} style={{ marginTop: 10 }} /> : null}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  switchWrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER, paddingTop: 4, paddingBottom: 10 },
  switch: { flexDirection: 'row', borderWidth: 1, borderColor: C.ink },
  sw: { flex: 1, paddingVertical: 10, alignItems: 'center' },
  swOn: { backgroundColor: C.ink },
  swT: { fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.14), textTransform: 'uppercase', color: C.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  sellCard: { marginTop: 22, flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderColor: C.ink, padding: 16 },
  sellT: { fontFamily: F.medium, fontSize: 15, color: C.ink },
  sellPlus: { fontFamily: F.regular, fontSize: 24, color: C.ink },
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER },
  tabsWrap: { borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.white },
  tabs: { paddingHorizontal: GUTTER, paddingVertical: 10, gap: 8 },
  tab: { paddingVertical: 8, paddingHorizontal: 14, borderWidth: 1, borderColor: C.line },
  tabOn: { backgroundColor: C.ink, borderColor: C.ink },
  tabT: { fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.12), textTransform: 'uppercase', color: C.ink },
  row: { marginTop: 34 },
  rowT: { fontFamily: F.regular, fontSize: 21, letterSpacing: em(21, -0.02), color: C.ink },
  src: { marginTop: 6, fontFamily: F.medium, fontSize: 9.5, letterSpacing: em(9.5, 0.12), textTransform: 'uppercase', color: C.mut },
  strip: { paddingHorizontal: GUTTER, gap: 12, paddingTop: 16 },
  ghost: { width: CARD, height: CARD * 1.25, backgroundColor: C.soft, marginBottom: 60 }
});
