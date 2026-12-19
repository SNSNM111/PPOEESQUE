import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Body, Label, Small } from './Text';
import { Button } from './Button';
import { DealCard } from './Cards';
import { C, F, em } from './theme';
import { useSession } from '../lib/session';
import { message } from '../lib/api';
import { money0 } from '../lib/money';
import type { Deal, Taste, TasteMine } from '../lib/types';

type Reply = { taste?: Taste; options?: { designers: string[]; styles: string[]; colors: string[] }; pieces?: Deal[] };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Taste learning, the same as "Your taste" on the website. With the shopper's yes, we learn what
 * they like from the pieces they search, save and open, and pick pieces for them. Words only: no
 * photo is kept. Switching it off deletes what was learnt.
 */
export function TasteBlock() {
  const { session, saved, toggleSave, noteOpen, api, setTaste, showToast } = useSession();
  const [taste, setCard] = useState<Taste | null>(null);
  const [styles, setStyles] = useState<string[]>([]);
  const [pieces, setPieces] = useState<Deal[]>([]);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const country = session.country;
  const show = session.currency || 'EUR';

  const take = useCallback((d: Reply) => {
    if (d.taste) {
      // The picks' reply carries the short form only: keep the card that is on screen.
      if (d.taste.mine || !d.taste.on) setCard(d.taste);
      setTaste(d.taste);
    }
    if (d.options) setStyles(d.options.styles);
  }, [setTaste]);

  const picks = useCallback(async () => {
    try {
      const d = await api<Reply>('/api/taste', { action: 'foryou', country });
      setPieces(d.pieces || []);
    } catch { setPieces([]); }
  }, [api, country]);

  const send = useCallback(async (body: object, done?: string) => {
    setBusy(true);
    try {
      const d = await api<Reply>('/api/taste', { country, ...body });
      take(d);
      if (done) showToast(done);
      if (d.taste?.on && d.taste.ready) await picks(); else setPieces([]);
    } catch (e) { showToast(message(e)); }
    setBusy(false);
  }, [api, country, take, picks, showToast]);

  useEffect(() => { send({ action: 'get' }); }, [send]);

  if (!taste) return null;

  if (!taste.on) {
    return (
      <View style={s.wrap}>
        <Label muted>Your taste</Label>
        <Body style={{ marginTop: 12 }}>Let us learn what you like, and we pick pieces for you.</Body>
        {[
          'We learn from the pieces you search, save and open.',
          'We keep words, like “black blazer” and the designers you like. Never your photos.',
          'Switch it off any time and we delete what we learnt.'
        ].map(t => <Small key={t} muted style={{ marginTop: 8 }}>· {t}</Small>)}
        <Button title="Switch on taste learning" busy={busy} onPress={() => send({ action: 'on' }, 'Taste learning is on')} style={{ marginTop: 20 }} />
      </View>
    );
  }

  const mine: TasteMine = taste.mine || { designers: [], styles: [], colors: [], cond: '', who: '', budget: 0 };
  const set = (change: Partial<TasteMine>) => send({ action: 'set', mine: { ...mine, ...change } });
  const rows: [string, string][] = [
    ['Designers', (taste.designers || []).join(', ')],
    ['Pieces', (taste.cats || []).map(c => c.label).join(', ')],
    ['Colours', (taste.colors || []).map(cap).join(', ')],
    ['Styles', (taste.styles || []).map(cap).join(', ')],
    ['Mostly', taste.cond === 'preloved' ? 'Pre-owned' : taste.cond === 'new' ? 'New' : ''],
    [mine.budget ? 'Up to' : 'Around', taste.price ? money0(taste.price, 'EUR') : '']
  ];
  const learnt = rows.filter(([, v]) => v);

  return (
    <View style={s.wrap}>
      <Label muted>Your taste</Label>
      {taste.ready ? null : (
        <>
          <Body style={{ marginTop: 12 }}>Learning your taste: {taste.points || 0} of {taste.need || 5}.</Body>
          <Small muted style={{ marginTop: 6 }}>Search, save or open a few more pieces, or pick the styles you like below.</Small>
        </>
      )}
      {learnt.length ? (
        <View style={s.rows}>
          {learnt.map(([k, v]) => (
            <View key={k} style={s.row}>
              <Text style={s.rowK}>{k}</Text>
              <Text style={s.rowV}>{v}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {pieces.length ? (
        <>
          <Label muted style={{ marginTop: 28 }}>For you</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14 }} contentContainerStyle={{ gap: 12 }}>
            {pieces.map(d => <DealCard key={d.id} d={d} width={156} show={show} saved={saved.has(d.id)} onSave={() => toggleSave(d)} onOpen={() => noteOpen(d)} />)}
          </ScrollView>
        </>
      ) : null}

      <Label muted style={{ marginTop: 20 }}>Styles you like</Label>
      <View style={s.pills}>
        {styles.map(x => {
          const on = mine.styles.includes(x);
          return (
            <Pressable key={x} disabled={busy} onPress={() => set({ styles: on ? mine.styles.filter(y => y !== x) : [...mine.styles, x] })}
              style={[s.pill, on && s.pillOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <Text style={[s.pillT, on && { color: C.white }]}>{cap(x)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Label muted style={{ marginTop: 20 }}>New or pre-owned</Label>
      <View style={s.pills}>
        {([['', 'Both'], ['new', 'New'], ['preloved', 'Pre-owned']] as const).map(([v, t]) => {
          const on = (mine.cond || '') === v;
          return (
            <Pressable key={t} disabled={busy} onPress={() => set({ cond: v })} style={[s.pill, on && s.pillOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <Text style={[s.pillT, on && { color: C.white }]}>{t}</Text>
            </Pressable>
          );
        })}
      </View>
      <Small muted style={{ marginTop: 14 }}>Add designers, colours and a budget on the website, under Your taste.</Small>

      {asking ? (
        <View style={{ marginTop: 20 }}>
          <Body>Switch off and delete what we learnt?</Body>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Button title="Yes, delete" busy={busy} onPress={() => { setAsking(false); send({ action: 'off' }, 'Switched off and deleted'); }} style={{ flex: 1 }} />
            <Button title="Keep it" kind="ghost" onPress={() => setAsking(false)} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <Button title="Switch off and delete" kind="link" onPress={() => setAsking(true)} style={{ marginTop: 12 }} />
      )}
      <Small muted style={{ marginTop: 8 }}>We keep words, never your photos. Switching off deletes what we learnt.</Small>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { marginTop: 40, paddingTop: 20, borderTopWidth: 1, borderTopColor: C.ink },
  rows: { marginTop: 14 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  rowK: { width: 88, paddingTop: 3, fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.mut },
  rowV: { flex: 1, fontFamily: F.regular, fontSize: 15, lineHeight: 20, color: C.ink },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  pill: { minHeight: 38, paddingHorizontal: 13, justifyContent: 'center', borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  pillOn: { backgroundColor: C.ink, borderColor: C.ink },
  pillT: { fontFamily: F.regular, fontSize: 13, color: C.ink }
});
