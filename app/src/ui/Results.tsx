import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { C, F, GUTTER, MAX, em, useWidth } from './theme';
import { Body, Label, Small, Title } from './Text';
import { Button } from './Button';
import { Chip } from './Chrome';
import { DealCard, MoreCard, OwnCard } from './Cards';
import { money0 } from '../lib/money';
import { openEmail, openPage } from '../lib/open';
import { useSession } from '../lib/session';
import { SHOP_CURRENCY, SOURCE_EMAIL } from '../lib/config';
import type { Deal, Item, Results } from '../lib/types';

export type Result = { status: 'loading' | 'done' | 'error'; data?: Results; msg?: string };

// New and pre-owned are kept apart, like on the website: new first, starting with independent designers.
const SECTIONS: { k: 'pre' | 'new' | 'more'; title: string; groups: string[] }[] = [
  { k: 'new', title: 'New', groups: ['independent', 'new'] },
  { k: 'pre', title: 'Pre-owned', groups: ['original'] },
  { k: 'more', title: 'Other shops', groups: ['more'] }
];

export const likely = (it: Item) => [it.designer, it.collection, it.era].filter(Boolean).join(' · ');

/** Cards two to a row, kept to the page width. */
export function useCardWidth() {
  const width = useWidth();
  const inner = Math.min(width, MAX) - GUTTER * 2;
  return Math.floor((inner - 12) / 2);
}

function Grid({ children }: { children: React.ReactNode }) {
  return <View style={s.grid}>{children}</View>;
}

function Story({ it, r, show, rate }: { it: Item; r?: Result; show: string; rate: number }) {
  const [open, setOpen] = useState(false);
  const line = likely(it);
  const local = (e: number) => (show === SHOP_CURRENCY ? e : e * rate);
  const span = (a: number, b: number) => (Math.round(a) === Math.round(b) ? money0(a, show) : `${money0(a, show)}–${money0(b, show)}`);
  const pre = (r?.data?.deals || []).filter(d => d.preloved === true && Number.isFinite(d.approx ?? d.price)).map(d => d.approx ?? d.price).sort((a, b) => a - b);
  const at = (q: number) => pre[Math.min(pre.length - 1, Math.max(0, Math.round(q * (pre.length - 1))))];
  const range = r?.status === 'done' && pre.length >= 3 ? { low: at(0.25), high: at(0.75), n: pre.length } : null;
  const guide = it.price && it.price.low > 0 ? it.price : null;
  const checks = Array.isArray(it.checks) ? it.checks : [];
  if (!line && !range) return null;
  return (
    <View style={s.story}>
      {line ? <Body><Text style={s.likely}>LIKELY  </Text>{line}</Body> : null}
      {it.about ? <Body muted style={{ marginTop: 8 }}>{it.about}</Body> : null}
      {guide ? <View style={s.fact}><Label muted>Rough guide, pre-loved</Label><Body>{span(local(guide.low), local(guide.high))}</Body></View> : null}
      {range ? <View style={s.fact}><Label muted>Pre-loved listings we found</Label><Body>{span(range.low, range.high)}  <Text style={{ color: C.mut }}>{range.n} listings</Text></Body></View> : null}
      {checks.length ? (
        <View style={{ marginTop: 12 }}>
          <Pressable onPress={() => setOpen(!open)} style={s.fold} accessibilityRole="button" accessibilityState={{ expanded: open }}>
            <Body>What to check before you buy</Body>
            <Text style={s.plus}>{open ? '–' : '+'}</Text>
          </Pressable>
          {open ? (
            <View style={{ paddingBottom: 12 }}>
              {checks.map((c, i) => <Body key={i} muted>·  {c}</Body>)}
              <Small muted style={{ marginTop: 8 }}>Tips to help you spot a fake, not a guarantee. For an expensive piece, ask the seller for photos of the labels, or use an authentication service.</Small>
            </View>
          ) : null}
        </View>
      ) : null}
      {line ? <Small muted style={{ marginTop: 10 }}>Our best guess from your photo. It can be wrong.</Small> : null}
    </View>
  );
}

function Rate({ onRate }: { onRate: (stars: number, note: string) => Promise<boolean> }) {
  const [stars, setStars] = useState(0);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <View style={s.block}>
      <Label>How was this search?</Label>
      <View style={s.rateRow}>
        {[1, 2, 3, 4, 5].map(n => (
          <Pressable key={n} onPress={() => { setStars(n); onRate(n, ''); }} style={[s.rateN, stars === n && s.rateOn]} accessibilityRole="button" accessibilityLabel={`${n} out of 5`} accessibilityState={{ selected: stars === n }}>
            <Text style={[s.rateText, stars === n && { color: C.white }]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.rateEnds}><Small muted>Not useful</Small><Small muted>Spot on</Small></View>
      {stars && sent ? <Small muted style={{ marginTop: 10 }}>Thanks, that helps us get better.</Small> : null}
      {stars && !sent ? (
        <View style={{ marginTop: 12 }}>
          <Small muted>Thanks for rating this search {stars} out of 5. {stars <= 3 ? 'What could be better?' : 'Anything to add?'} (optional)</Small>
          <TextInput value={note} onChangeText={setNote} multiline maxLength={500} style={s.input} placeholder="Your note" placeholderTextColor={C.mut} />
          <Button kind="ghost" title="Send" onPress={async () => { if (await onRate(stars, note.trim())) setSent(true); }} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : null}
    </View>
  );
}

export function PieceResults({ it, r, searchId, onRetry }: { it: Item; r?: Result; searchId: string; onRetry: () => void }) {
  const { session, saved, toggleSave, noteOpen, api, showToast } = useSession();
  const [cond, setCond] = useState<'all' | 'pre' | 'new'>('all');
  const [sort, setSort] = useState<'match' | 'off' | 'low'>('match');
  const [hideHigh, setHideHigh] = useState(false);
  const w = useCardWidth();
  const show = session.currency || SHOP_CURRENCY;
  const data = r?.data;

  const list = useMemo(() => {
    let l: Deal[] = (data?.deals || []).filter(d => !hideHigh || !d.highStreet);
    if (sort === 'off') l = [...l].sort((a, b) => (b.off || 0) - (a.off || 0));
    if (sort === 'low') l = [...l].sort((a, b) => (a.approx ?? a.price) - (b.approx ?? b.price));
    // Whatever the sort, high-street brands stay after the designers.
    return [...l.filter(d => !d.highStreet), ...l.filter(d => d.highStreet)];
  }, [data, sort, hideHigh]);
  const parts = SECTIONS.map(p => ({ ...p, ds: list.filter(d => p.groups.includes(d.group || 'more')) }));
  const shown = parts.filter(p => (cond === 'all' ? p.k !== 'more' || p.ds.length : p.k === cond));

  async function rate(stars: number, note: string) {
    const found = !!(data && (data.own.length || data.deals.length));
    try { await api('/api/rate', { search: searchId, stars, note, found }); return true; }
    catch { showToast("Couldn't save your rating. Try again."); return false; }
  }

  function source() {
    const lines = ['Source it for me', '', `Piece: ${it.label}`];
    if (likely(it)) lines.push(`Likely: ${likely(it)} (the finder's guess, it can be wrong)`);
    if (it.price && it.price.low > 0) lines.push(`Rough pre-loved price guide: ${money0(it.price.low, SHOP_CURRENCY)}–${money0(it.price.high, SHOP_CURRENCY)}`);
    lines.push(`Details: ${[it.category, it.color, it.pattern, (it.styles || []).join(', '), it.gender].filter(Boolean).join(' · ')}`);
    const finds = [...(data?.own || []).map(p => `${p.title} (at PPOEESQUE) ${p.url}`), ...(data?.deals || []).slice(0, 3).map(d => `${d.title} (${d.source}) ${d.url}`)];
    if (finds.length) lines.push('', 'Closest finds so far:', ...finds.map(f => '- ' + f));
    lines.push('', 'My size, budget or anything else that helps:', '', '', 'Sent from the PPOEESQUE app.');
    openEmail(SOURCE_EMAIL, `Source it for me: ${it.label}`, lines.join('\n')).catch(() => showToast(`Email us at ${SOURCE_EMAIL}`));
  }

  return (
    <View>
      <Title size={32} style={{ marginTop: 8 }}>{it.label}</Title>
      <Story it={it} r={r} show={show} rate={session.rate || 1} />

      {!r || r.status === 'loading' ? (
        <View style={{ marginTop: 24 }}>
          <Body muted>Searching the shop and the web…</Body>
          <Grid>{[0, 1, 2, 3].map(i => <View key={i} style={{ width: w, height: w * 1.25, backgroundColor: C.soft, marginBottom: 24 }} />)}</Grid>
        </View>
      ) : r.status === 'error' ? (
        <View style={s.block}>
          <Body>{r.msg}</Body>
          <Button title="Try again" onPress={onRetry} style={{ marginTop: 16, alignSelf: 'flex-start' }} />
        </View>
      ) : data ? (
        <View>
          <View style={s.block}>
            <Label>At PPOEESQUE</Label>
            {data.own.length ? <Grid>{data.own.map((p, i) => <OwnCard key={i} p={p} width={w} />)}</Grid> : <Body muted style={{ marginTop: 10 }}>Nothing like this in the shop right now.</Body>}
          </View>

          <View style={s.block}>
            <Label>Across the web</Label>
            <Body muted style={{ marginTop: 10 }}>
              {data.fastFashion === 'hide'
                ? `Originals only. Never fast-fashion copies${data.blocked > 0 ? `: we left out ${data.blocked} listing${data.blocked === 1 ? '' : 's'} from fast-fashion brands` : ''}.`
                : `Designers first. High-street brands come last${(data.highStreet || 0) > 0 ? ', marked High street' : ''}.`}
            </Body>
            {session.affiliate ? <Small muted>We may earn a commission when you buy through some of these links.</Small> : null}
            {data.dealsError ? (
              <Body style={{ marginTop: 12 }}>We couldn't reach the other shops just now. Try again in a minute.</Body>
            ) : (
              <View>
                <View style={s.seg}>
                  {[{ k: 'all' as const, title: 'All', n: list.length }, ...parts.filter(p => p.k !== 'more').map(p => ({ k: p.k as 'pre' | 'new', title: p.title, n: p.ds.length }))].map((p, i) => (
                    <Pressable key={p.k} onPress={() => setCond(p.k)} style={[s.segB, i > 0 && s.segSep, cond === p.k && s.segOn]} accessibilityRole="button" accessibilityState={{ selected: cond === p.k }}>
                      <Text style={[s.segT, cond === p.k && { color: C.white }]}>{p.title} {p.n}</Text>
                    </Pressable>
                  ))}
                </View>
                <View style={s.chips}>
                  <Chip title="Best match" on={sort === 'match'} onPress={() => setSort('match')} />
                  <Chip title="Biggest discount" on={sort === 'off'} onPress={() => setSort('off')} />
                  <Chip title="Lowest price" on={sort === 'low'} onPress={() => setSort('low')} />
                  {(data.highStreet || 0) > 0 && data.fastFashion !== 'hide' ? <Chip title="Hide high street" on={hideHigh} onPress={() => setHideHigh(v => !v)} /> : null}
                </View>
                {shown.map((p, n) => (
                  <View key={p.k} style={{ marginTop: 20 }}>
                    <Text style={s.group}>{p.title} <Text style={{ color: C.mut }}>{p.ds.length}</Text></Text>
                    {!p.ds.length ? <Body muted style={{ marginBottom: 12 }}>{p.k === 'pre' ? 'No pre-owned listings found for this piece. Try the resale shops below.' : 'No new listings found for this piece.'}</Body> : null}
                    <Grid>
                      {p.ds.map(d => <DealCard key={d.id} d={d} width={w} show={show} saved={saved.has(d.id)} onSave={() => toggleSave(d, it)} onOpen={() => noteOpen(d, it)} />)}
                      {n === shown.length - 1 && data.more > 0 ? <MoreCard n={data.more} width={w} /> : null}
                    </Grid>
                  </View>
                ))}
              </View>
            )}
          </View>

          {data.links?.length ? (
            <View style={s.block}>
              <Label>Search resale shops</Label>
              <View style={[s.chips, { marginTop: 12 }]}>
                {data.links.filter(l => /^https:\/\//.test(l.url)).map(l => <Chip key={l.name} title={l.name} onPress={() => openPage(l.url)} />)}
              </View>
            </View>
          ) : null}

          {searchId ? <Rate onRate={rate} /> : null}
        </View>
      ) : null}

      <View style={s.block}>
        <Label>Can't find it?</Label>
        <Body style={{ marginTop: 10 }}>We'll source it for you. We search resellers and archives by hand, not with a bot, check that it's genuine and email you what we find.</Body>
        <Button title="Source it for me" kind="ghost" onPress={source} style={{ marginTop: 16, alignSelf: 'flex-start' }} />
        <Small muted style={{ marginTop: 8 }}>Opens an email to us with the piece described. Your photo isn't sent.</Small>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 14 },
  story: { marginTop: 16 },
  likely: { fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.16), color: C.mut },
  fact: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line, gap: 4 },
  fold: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line },
  plus: { fontFamily: F.regular, fontSize: 20, color: C.ink },
  block: { marginTop: 36, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.ink },
  seg: { flexDirection: 'row', marginTop: 18, borderWidth: 1, borderColor: C.ink },
  segB: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  segSep: { borderLeftWidth: 1, borderLeftColor: C.ink },
  segOn: { backgroundColor: C.ink },
  segT: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.1), textTransform: 'uppercase', color: C.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  group: { fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.16), textTransform: 'uppercase', color: C.ink, marginBottom: 2 },
  rateRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  rateN: { flex: 1, height: 48, borderWidth: 1, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  rateOn: { backgroundColor: C.ink },
  rateText: { fontFamily: F.regular, fontSize: 18, color: C.ink },
  rateEnds: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  input: { marginTop: 8, marginBottom: 10, minHeight: 72, borderWidth: 1, borderColor: C.line, padding: 12, fontFamily: F.regular, fontSize: 15, color: C.ink, textAlignVertical: 'top' }
});
