import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TopBar, Toast } from '../../ui/Chrome';
import { Body, Label, Small, Title } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { DealCard } from '../../ui/Cards';
import { C, F, GUTTER, MAX, em } from '../../ui/theme';
import { useSession } from '../../lib/session';
import { open } from '../../lib/api';
import type { Deal } from '../../lib/types';

type Trend = { key: string; title: string; text: string; sources?: string[]; cats: string[] };
type List = { season: string; categories: { key: string; title: string }[]; trends: Trend[] };
type Row = { status: 'loading' | 'done' | 'error'; pieces: Deal[] };

const CARD = 150;

/**
 * Items: the season's trending items, the same as "Trending items" on the website, sorted by
 * category. Each trend is a row of real pieces for sale now, new and pre-owned.
 */
export default function Items() {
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
    <View style={s.page}>
      <TopBar title="Items" />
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
      <Toast />
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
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
