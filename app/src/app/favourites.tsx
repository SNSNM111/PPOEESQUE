import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { BarButton, Page } from '../ui/Chrome';
import { Body } from '../ui/Text';
import { Button } from '../ui/Button';
import { DealCard, ListingCard } from '../ui/Cards';
import { useCardWidth } from '../ui/Results';
import { Appear, Press, web } from '../ui/Motion';
import { HeartIcon } from '../ui/Icons';
import { C, F, GUTTER, em } from '../ui/theme';
import { readMail, useSession, type MailProof } from '../lib/session';
import { ApiError } from '../lib/api';
import { useMarket } from '../lib/market';
import { money } from '../lib/money';
import { openPage } from '../lib/open';
import type { Alert } from '../lib/types';

const KIND: Record<Alert['kind'], string> = { drop: 'Price drop', cheaper: 'Cheaper elsewhere', preloved: 'Now pre-loved' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const when = (at: number) => {
  // at: milliseconds, as the server stores it. Today and Yesterday go by the calendar, not by 24 hours.
  const d = new Date(at), start = new Date(); start.setHours(0, 0, 0, 0);
  const days = Math.ceil((start.getTime() - d.getTime()) / 86400000);
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

type AlertList = { on: boolean; watching: number; fresh: number; alerts: Alert[]; email?: { ready: boolean; on: boolean; address: string } };

/** One alert: what changed, the price now with the old one struck, where and when. Tapping opens the listing. */
function AlertRow({ a }: { a: Alert }) {
  const item = /[#&]item=([\w-]+)/.exec(a.url)?.[1];
  const open = () => (item ? router.push(`/item?id=${item}`) : openPage(a.url));
  const where = a.kind === 'preloved' ? 'On PPOEESQUE' : a.source ? `At ${a.source}` : '';
  return (
    <Press onPress={open} scale={0.985} style={s.arow} accessibilityRole="link" accessibilityLabel={`${KIND[a.kind]}: ${a.title}`}>
      <View style={s.athumb}>{a.image ? <Image source={{ uri: a.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}</View>
      <View style={{ flex: 1 }}>
        <View style={s.akRow}>
          <Text style={s.ak}>{KIND[a.kind] || 'Price alert'}</Text>
          {a.fresh ? <Text style={s.anew}>New</Text> : null}
        </View>
        <Text style={s.atitle} numberOfLines={2}>{a.title}</Text>
        <Text style={s.aprice}>
          <Text style={s.anow}>{money(a.price, a.currency)}</Text>
          {a.was ? <>{'  '}<Text style={s.awas}>{money(a.was, a.savedCurrency || a.currency)}</Text></> : null}
        </Text>
        <Text style={s.ameta} numberOfLines={1}>{[where, when(a.at)].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text style={s.aarrow}>›</Text>
    </Press>
  );
}

/** Favourites: every piece the shopper hearted, on the website or in the app, and pre-loved pieces they want. */
export default function Favourites() {
  const { session, saved, toggleSave, noteOpen, signIn, ready, api, setAlerts, showToast } = useSession();
  const [alerts, setList] = useState<AlertList | null>(null);
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<MailProof | null>(null);
  const loadAlerts = useCallback(async (body: object = {}) => {
    try {
      const d = await api<AlertList>('/api/alerts', { action: 'list', ...body });
      setList(d);
      setAlerts({ on: d.on, fresh: 0 });
    } catch { /* the saved pieces still show */ }
  }, [api, setAlerts]);
  const w = useCardWidth();
  const show = session.currency || 'EUR';
  const rows = [...saved.values()];
  const { wanted, loadWanted } = useMarket();
  useFocusEffect(useCallback(() => { if (session.loggedIn) { loadWanted(); loadAlerts(); readMail().then(setProof); } }, [session.loggedIn, loadWanted, loadAlerts]));
  // Price alert emails: offered once the email service is set up, to the shop account's own address.
  const mail = alerts?.email;
  const emailFlip = async () => {
    if (!mail || busy) return;
    const turnOn = !mail.on;
    if (turnOn && !mail.address && !proof) { showToast('Sign in once more to confirm your email.'); setTimeout(() => { signIn(); }, 1200); return; }
    setBusy(true);
    try {
      const d = await api<AlertList>('/api/alerts', { action: 'email', on: turnOn, ...(turnOn && proof ? { email: proof.email, emailSig: proof.sig } : {}) });
      setList(d);
      showToast(turnOn ? `We'll email ${d.email?.address || 'you'} when a saved piece gets cheaper.` : 'Emails stopped. Your alerts still show here.');
    } catch (e) {
      showToast(e instanceof ApiError && ['email_needed', 'email_check'].includes(e.message) ? 'Sign in once more to confirm your email.' : "Couldn't change that. Try again.");
    }
    setBusy(false);
  };
  const flip = async () => {
    if (!alerts || busy) return;
    setBusy(true);
    await loadAlerts({ action: 'switch', on: !alerts.on });
    setBusy(false);
  };
  const on = alerts ? alerts.on : session.alerts?.on !== false;
  const list = on && alerts ? alerts.alerts : [];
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
            {rows.length || list.length ? (
              <>
                <Text style={s.label}>Price alerts</Text>
                {list.map((a, i) => <Appear key={a.n} delay={i < 4 ? i * 60 : 0}><AlertRow a={a} /></Appear>)}
                {on && alerts && !list.length ? <Text style={s.none}>No price drops yet.</Text> : null}
                <View style={s.switchRow}>
                  <Text style={s.switchT}>{on ? 'We check your saved pieces every day.' : 'Price alerts are off.'}</Text>
                  <Pressable onPress={flip} disabled={!alerts || busy} hitSlop={8} style={web({ cursor: 'pointer' })} accessibilityRole="button">
                    <Text style={[s.switchB, (!alerts || busy) && { opacity: 0.4 }]}>{on ? 'Turn off' : 'Turn on'}</Text>
                  </Pressable>
                </View>
                {on && mail?.ready ? (
                  <View style={[s.switchRow, { marginTop: 10 }]}>
                    <Text style={s.switchT}>
                      {mail.on ? <>Emails go to <Text style={s.mailTo}>{mail.address}</Text>, at most once a day.</> : 'Get them by email too, at most once a day.'}
                    </Text>
                    <Pressable onPress={emailFlip} disabled={busy} hitSlop={8} style={web({ cursor: 'pointer' })} accessibilityRole="button">
                      <Text style={[s.switchB, busy && { opacity: 0.4 }]}>{mail.on ? 'Stop emails' : 'Email me'}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </>
            ) : null}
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
                <Text style={[s.label, s.labelGap]}>{rows.length === 1 ? 'Saved · 1 piece' : `Saved · ${rows.length} pieces`}</Text>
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
  labelGap: { marginBottom: 16 },
  arow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  athumb: { width: 64, height: 80, backgroundColor: C.soft, overflow: 'hidden' },
  akRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ak: { fontFamily: F.medium, fontSize: 9.5, letterSpacing: em(9.5, 0.14), textTransform: 'uppercase', color: C.ink },
  anew: { backgroundColor: C.ink, color: C.white, fontFamily: F.medium, fontSize: 8.5, letterSpacing: em(8.5, 0.1), textTransform: 'uppercase', paddingHorizontal: 5, paddingVertical: 2, overflow: 'hidden' },
  atitle: { marginTop: 5, fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: '#3d3d3d' },
  aprice: { marginTop: 4, fontFamily: F.regular, fontSize: 13, color: C.ink },
  anow: { fontFamily: F.medium },
  awas: { color: C.mut, textDecorationLine: 'line-through' },
  ameta: { marginTop: 5, fontFamily: F.regular, fontSize: 11.5, color: C.mut },
  aarrow: { fontSize: 20, color: C.mut },
  none: { marginTop: 10, fontFamily: F.regular, fontSize: 13, color: C.mut },
  switchRow: { marginTop: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  switchT: { flex: 1, fontFamily: F.regular, fontSize: 12, lineHeight: 17, color: C.mut },
  mailTo: { fontFamily: F.medium, color: C.ink },
  switchB: { fontFamily: F.medium, fontSize: 12, color: C.ink, textDecorationLine: 'underline' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  empty: { alignItems: 'center', gap: 14, paddingTop: 56, paddingHorizontal: 10 },
  emptyT: { fontFamily: F.regular, fontSize: 26, lineHeight: 30, letterSpacing: em(26, -0.035), color: C.ink, textAlign: 'center' },
  center: { textAlign: 'center' }
});
