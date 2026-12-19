import { useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LargeTitle, TopBar, Toast, useScrollY } from '../../ui/Chrome';
import { Body } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { DealCard } from '../../ui/Cards';
import { Appear, CardGhost, UnderlineTabs, web } from '../../ui/Motion';
import { C, F, GUTTER, MAX, em, useWidth } from '../../ui/theme';
import { useSession } from '../../lib/session';
import { open } from '../../lib/api';
import type { Deal } from '../../lib/types';

type Trend = { key: string; title: string; text: string; sources?: string[]; cats: string[] };
type List = { season: string; categories: { key: string; title: string }[]; trends: Trend[] };
type Row = { status: 'loading' | 'done' | 'error'; pieces: Deal[] };

const GAP = 12;

/**
 * Items: the season's trending items, the same as "Trending items" on the website, sorted by
 * category. Each trend is a numbered row of real pieces for sale now, new and pre-owned.
 */
export default function Items() {
  const { session, saved, toggleSave, noteOpen } = useSession();
  const width = useWidth();
  // On a phone a card is just over half the screen; on a laptop it stays a card, lined up with the text.
  const card = Math.min(Math.round(Math.min(width, MAX) * 0.56), 250);
  const side = Math.max(GUTTER, (width - MAX) / 2 + GUTTER);
  const { y, onScroll } = useScrollY();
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
  const tabs = list?.categories.length ? [{ key: 'all', title: 'All' }, ...list.categories] : [];

  return (
    <View style={s.page}>
      <TopBar title="Trending items" scrollY={y} />
      <Animated.ScrollView
        stickyHeaderIndices={[1]}
        contentContainerStyle={{ paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.ink} />}
        onScroll={onScroll(e => {
          const { layoutMeasurement: l, contentOffset: o, contentSize: c } = e.nativeEvent;
          if (l.height + o.y > c.height - 700 && shown < trends.length) setShown(n => Math.min(trends.length, n + 3));
        })}
        scrollEventThrottle={16}
      >
        <View style={s.head}>
          <LargeTitle title="Trending items" kicker={list?.season ? `${list.season} · from the shows` : 'From the shows'}>
            <Text style={s.lede}>The pieces editors are talking about, to buy now.</Text>
          </LargeTitle>
        </View>

        <View style={s.sticky}>
          {tabs.length ? <View style={s.tabsIn}><UnderlineTabs tabs={tabs} value={cat} onChange={setCat} /></View> : null}
        </View>

        <View>
          {failed ? (
            <View style={s.wrap}>
              <Body style={{ marginTop: 28 }}>We couldn't load the trending items. Check your connection and try again.</Body>
              <Button title="Try again" kind="ghost" onPress={loadList} style={{ marginTop: 16 }} />
            </View>
          ) : !list ? (
            [0, 1].map(i => <GhostRow key={i} card={card} side={side} />)
          ) : !trends.length ? (
            <View style={s.wrap}><Body muted style={{ marginTop: 28 }}>Trending items are coming soon.</Body></View>
          ) : null}

          {visible.map((t, i) => {
            const r = rows[t.key];
            return (
              <Appear key={`${cat}-${t.key}`} delay={i < 3 ? i * 80 : 0} style={s.row}>
                <View style={s.wrap}>
                  <View style={s.numRow}>
                    <Text style={s.num}>{String(i + 1).padStart(2, '0')}</Text>
                    <View style={s.numLine} />
                  </View>
                  <Text style={s.rowT}>{t.title}</Text>
                  <Text style={s.rowX} numberOfLines={2}>{t.text}</Text>
                  {t.sources?.length ? <Text style={s.src}>As seen in {t.sources.join(', ')}</Text> : null}
                </View>
                {!r || (r.status === 'loading' && !r.pieces.length) ? (
                  <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} contentContainerStyle={[s.strip, { paddingHorizontal: side }]}>
                    {[0, 1, 2].map(j => <CardGhost key={j} width={card} />)}
                  </ScrollView>
                ) : r.status === 'error' ? (
                  <View style={s.wrap}>
                    <Pressable onPress={() => loadRow(t.key, true)} style={{ marginTop: 16 }} accessibilityRole="button">
                      <Text style={s.retry}>Couldn't load these pieces. Tap to try again.</Text>
                    </Pressable>
                  </View>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast"
                    snapToInterval={card + GAP} snapToAlignment="start" disableIntervalMomentum
                    contentContainerStyle={[s.strip, { paddingHorizontal: side }]} style={web({ scrollSnapType: 'x mandatory' })}>
                    {r.pieces.map(d => (
                      <View key={d.id} style={web({ scrollSnapAlign: 'start', scrollMarginLeft: side })}>
                        <DealCard d={d} width={card} show={show} saved={saved.has(d.id)} onSave={() => toggleSave(d)} onOpen={() => noteOpen(d)} />
                      </View>
                    ))}
                  </ScrollView>
                )}
              </Appear>
            );
          })}
          {list && shown < trends.length ? <GhostRow card={card} side={side} /> : null}
        </View>
      </Animated.ScrollView>
      <Toast />
    </View>
  );
}

/** A trend row's placeholder while the list loads. */
function GhostRow({ card, side }: { card: number; side: number }) {
  return (
    <View style={s.row}>
      <View style={s.wrap}>
        <View style={[s.ghostLine, { width: 28 }]} />
        <View style={[s.ghostLine, { width: '60%', height: 20, marginTop: 14 }]} />
        <View style={[s.ghostLine, { width: '85%', marginTop: 10 }]} />
      </View>
      <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} contentContainerStyle={[s.strip, { paddingHorizontal: side }]}>
        {[0, 1].map(j => <CardGhost key={j} width={card} />)}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  head: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingBottom: 14 },
  lede: { marginTop: 10, fontFamily: F.regular, fontSize: 15, lineHeight: 21, color: C.mut, maxWidth: 320 },
  sticky: { backgroundColor: C.white },
  tabsIn: { width: '100%', maxWidth: MAX, alignSelf: 'center' },
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER },
  row: { marginTop: 34 },
  numRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  num: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.16), color: C.ink },
  numLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: '#cfcfcf' },
  rowT: { marginTop: 12, fontFamily: F.regular, fontSize: 24, lineHeight: 27, letterSpacing: em(24, -0.035), color: C.ink },
  rowX: { marginTop: 8, fontFamily: F.regular, fontSize: 13, lineHeight: 19, color: C.mut },
  src: { marginTop: 8, fontFamily: F.medium, fontSize: 9, letterSpacing: em(9, 0.14), textTransform: 'uppercase', color: '#9b9b9b' },
  retry: { fontFamily: F.regular, fontSize: 13, color: C.ink, textDecorationLine: 'underline' },
  strip: { paddingHorizontal: GUTTER, gap: GAP, paddingTop: 18 },
  ghostLine: { height: 10, backgroundColor: C.soft }
});
