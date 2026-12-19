import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { BarButton, TopBar, Toast } from '../ui/Chrome';
import { Body, Label, Small, Title } from '../ui/Text';
import { Button } from '../ui/Button';
import { C, F, GUTTER, MAX, em } from '../ui/theme';
import { useSession } from '../lib/session';
import { cap, useTaste } from '../lib/taste';
import { money0 } from '../lib/money';
import type { TasteMine } from '../lib/types';

const BUDGETS = [0, 100, 250, 500, 1000, 2500];
const MAXES = { designers: 12, styles: 6, colors: 8 } as const;

/** Your taste: what we learnt, and what the shopper sets by hand. The same card as on the website. */
export default function TasteScreen() {
  const { session, signIn } = useSession();
  const { card, options, busy, load, send, setMine } = useTaste();
  const [asking, setAsking] = useState(false);
  const [find, setFind] = useState('');

  useEffect(() => { load(); }, [load]);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  const mine: TasteMine = card?.mine || { designers: [], styles: [], colors: [], cond: '', who: '', budget: 0 };
  const toggle = (k: 'designers' | 'styles' | 'colors', x: string) =>
    setMine(m => ({ [k]: m[k].includes(x) ? m[k].filter(y => y !== x) : [...m[k], x].slice(-MAXES[k]) }));

  const houses = useMemo(() => {
    const q = find.trim().toLowerCase();
    const all = options?.designers || [];
    const list = q ? all.filter(d => d.toLowerCase().includes(q)) : all;
    return list.filter(d => !mine.designers.includes(d)).slice(0, q ? 30 : 18);
  }, [options, find, mine.designers]);

  const learnt: [string, string][] = card ? ([
    ['Designers', (card.designers || []).join(', ')],
    ['Pieces', (card.cats || []).map(c => c.label).join(', ')],
    ['Colours', (card.colors || []).map(cap).join(', ')],
    ['Styles', (card.styles || []).map(cap).join(', ')],
    ['Mostly', card.cond === 'preloved' ? 'Pre-owned' : card.cond === 'new' ? 'New' : ''],
    [mine.budget ? 'Up to' : 'Around', card.price ? money0(card.price, 'EUR') : '']
  ] as [string, string][]).filter(([, v]) => v) : [];

  let body: React.ReactNode;
  if (!session.loggedIn) {
    body = (
      <View style={{ paddingTop: 28 }}>
        <Title size={30}>Sign in first.</Title>
        <Body style={{ marginTop: 12 }}>Your taste is kept with your PPOEESQUE account.</Body>
        <Button title="Sign in" onPress={signIn} style={{ marginTop: 20 }} />
      </View>
    );
  } else if (!card) {
    body = <ActivityIndicator color={C.ink} style={{ marginTop: 60 }} />;
  } else if (!card.on) {
    body = (
      <View style={{ paddingTop: 28 }}>
        <Title size={30}>Taste learning is off.</Title>
        <Body style={{ marginTop: 12 }}>Switch it on and we learn from the pieces you search, save and open, then show the pieces you'll like first. We keep words, never your photos.</Body>
        <Button title="Switch on taste learning" busy={busy} onPress={() => send('on', 'Taste learning is on')} style={{ marginTop: 20 }} />
      </View>
    );
  } else {
    body = (
      <>
        <View style={{ paddingTop: 24 }}>
          <Label muted>What we learnt</Label>
          {learnt.length ? (
            <View style={s.rows}>
              {learnt.map(([k, v]) => (
                <View key={k} style={s.row}>
                  <Text style={s.rowK}>{k}</Text>
                  <Text style={s.rowV}>{v}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Small muted style={{ marginTop: 8 }}>Nothing yet. Search, save or open a few pieces, or set what you like below.</Small>
          )}
          {!card.ready ? <Small muted style={{ marginTop: 10 }}>Learning: {card.points || 0} of {card.need || 5}. Once we know you, your searches show what you like first.</Small> : null}
        </View>

        <Section title="Shop for">
          {([['', 'Everyone'], ['women', 'Women'], ['men', 'Men']] as const).map(([v, t]) => (
            <Pill key={t} title={t} on={(mine.who || '') === v} onPress={() => setMine(() => ({ who: v }))} />
          ))}
        </Section>

        <Section title="New or pre-owned">
          {([['', 'Both'], ['new', 'New'], ['preloved', 'Pre-owned']] as const).map(([v, t]) => (
            <Pill key={t} title={t} on={(mine.cond || '') === v} onPress={() => setMine(() => ({ cond: v }))} />
          ))}
        </Section>

        <Section title="Budget for one piece">
          {BUDGETS.map(b => (
            <Pill key={b} title={b ? `Up to ${money0(b, 'EUR')}` : 'Any'} on={(mine.budget || 0) === b} onPress={() => setMine(() => ({ budget: b }))} />
          ))}
        </Section>

        {options?.styles.length ? (
          <Section title="Styles you like" note={`Up to ${MAXES.styles}`}>
            {options.styles.map(x => <Pill key={x} title={cap(x)} on={mine.styles.includes(x)} onPress={() => toggle('styles', x)} />)}
          </Section>
        ) : null}

        {options?.colors.length ? (
          <Section title="Colours you wear" note={`Up to ${MAXES.colors}`}>
            {options.colors.map(x => <Pill key={x} title={cap(x)} on={mine.colors.includes(x)} onPress={() => toggle('colors', x)} />)}
          </Section>
        ) : null}

        {options?.designers.length ? (
          <View style={{ marginTop: 28 }}>
            <View style={s.secHead}><Label>Designers you like</Label><Small muted>Up to {MAXES.designers}</Small></View>
            {mine.designers.length ? (
              <View style={s.pills}>{mine.designers.map(d => <Pill key={d} title={`${d}  ×`} on onPress={() => toggle('designers', d)} />)}</View>
            ) : null}
            <TextInput value={find} onChangeText={setFind} placeholder="Find a designer" placeholderTextColor={C.mut} autoCorrect={false}
              style={s.input} accessibilityLabel="Find a designer" />
            <View style={s.pills}>
              {houses.map(d => <Pill key={d} title={d} on={false} onPress={() => { toggle('designers', d); setFind(''); }} />)}
              {find && !houses.length ? <Small muted>No designer called “{find}” in our list yet.</Small> : null}
            </View>
          </View>
        ) : null}

        <View style={s.danger}>
          {asking ? (
            <>
              <Body>Switch off and delete what we learnt?</Body>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                <Button title="Yes, delete" busy={busy} onPress={async () => { setAsking(false); await send('off', 'Switched off and deleted'); }} style={{ flex: 1 }} />
                <Button title="Keep it" kind="ghost" onPress={() => setAsking(false)} style={{ flex: 1 }} />
              </View>
            </>
          ) : (
            <>
              <Button title="Start again" kind="ghost" busy={busy} onPress={() => send('reset', 'Your taste starts fresh')} />
              <Button title="Switch off and delete" kind="link" onPress={() => setAsking(true)} style={{ marginTop: 8 }} />
            </>
          )}
          <Small muted style={{ marginTop: 10 }}>We keep words, never your photos. We learn your fashion taste only. Switching off deletes what we learnt.</Small>
        </View>
      </>
    );
  }

  return (
    <View style={s.page}>
      <TopBar modal={Platform.OS === 'ios'} title="Your taste" right={<BarButton title="Done" onPress={close} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={s.wrap}>{body}</View>
      </ScrollView>
      <Toast />
    </View>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 28 }}>
      <View style={s.secHead}><Label>{title}</Label>{note ? <Small muted>{note}</Small> : null}</View>
      <View style={s.pills}>{children}</View>
    </View>
  );
}

function Pill({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.pill, on && s.pillOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[s.pillT, on && { color: C.white }]}>{title}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER },
  rows: { marginTop: 10, borderTopWidth: 1, borderTopColor: C.ink },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  rowK: { width: 88, paddingTop: 3, fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.mut },
  rowV: { flex: 1, fontFamily: F.regular, fontSize: 15, lineHeight: 20, color: C.ink },
  secHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: C.ink },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  pill: { minHeight: 38, paddingHorizontal: 13, justifyContent: 'center', borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  pillOn: { backgroundColor: C.ink, borderColor: C.ink },
  pillT: { fontFamily: F.regular, fontSize: 13, color: C.ink },
  input: { borderWidth: 1, borderColor: C.ink, paddingHorizontal: 14, paddingVertical: 12, fontFamily: F.regular, fontSize: 16, color: C.ink, marginTop: 12 },
  danger: { marginTop: 40, paddingTop: 20, borderTopWidth: 1, borderTopColor: C.line }
});
