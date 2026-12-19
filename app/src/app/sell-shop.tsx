import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { BarButton, TopBar, Toast } from '../ui/Chrome';
import { Body, Label, Small, Title } from '../ui/Text';
import { Button } from '../ui/Button';
import { C, F, GUTTER, MAX, em } from '../ui/theme';
import { ApiError, open } from '../lib/api';
import { readValue, writeValue } from '../lib/storage';
import { openPage } from '../lib/open';
import { money } from '../lib/money';
import { LINKS, SHOP } from '../lib/config';

type Kind = 'preowned' | 'new';
type Check = { found: boolean; name?: string; domain?: string; products?: number; currency?: string; pieces?: { title: string; price: number; image: string; url: string }[] };
type Joined = { id: string; key: string; name: string; domain: string; products: number };

// The same words as the sign-up on ppoeesque.com/?view=shops.
const ERR: Record<string, string> = {
  name: 'Add your shop’s name.',
  email: 'Check the email address.',
  url: 'Add your shop’s web address, like yourshop.com.',
  not_shopify: 'We couldn’t read a product list at that address. The pilot works with shops on Shopify that are open to visitors. Check the address, or write to us.',
  exists: 'This shop has already asked to join. Open the dashboard link you saved, or write to us and we’ll send it again.',
  slow_down: 'That’s a lot of tries. Please wait an hour and try again.',
  full: 'The pilot is full right now. Write to us and we’ll put you on the list.',
  network: 'No connection. Check your internet and try again.'
};
const errText = (e: unknown) => ERR[e instanceof ApiError ? e.message : ''] || 'That didn’t work. Please try again in a moment.';

const KINDS: { k: Kind; t: string; x: string }[] = [
  { k: 'preowned', t: 'Pre-owned shop', x: 'Vintage, archive and pre-owned designer pieces.' },
  { k: 'new', t: 'Boutique', x: 'Designer pieces, new, in a shop or online.' }
];

const FACTS: [string, string][] = [
  ['Free during the pilot', 'No fee, no card, no contract.'],
  ['The sale is yours', 'Shoppers buy on your own website, at your price. We send them to you and never hold your money.'],
  ['We look at every shop', 'Every shop is checked by us before it goes live.']
];

const KEY = 'ppq_seller';

/**
 * Sell: the ＋ in the tab bar. PPOEESQUE is a marketplace of shops: a seller's pieces are shown
 * to shoppers who search for them, linked to the seller's own shop. During the pilot it's for
 * shops with their own Shopify online shop.
 */
export default function SellShop() {
  const [kind, setKind] = useState<Kind>('preowned');
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [check, setCheck] = useState<Check | null>(null);
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const [joined, setJoined] = useState<Joined | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    readValue(KEY).then(v => { try { if (v) setJoined(JSON.parse(v)); } catch { /* ignore */ } });
  }, []);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const dashboard = (j: Joined) => openPage(`${SHOP}/?view=shops#shop=${j.id}.${j.key}`);

  async function runCheck() {
    if (!url.trim()) { setErr(ERR.url); return; }
    setErr(''); setChecking(true); setCheck(null);
    try {
      const c = await open<Check>('/api/shops/check', { url: url.trim() });
      setCheck(c);
      if (c.found && c.name && !name) setName(c.name);
      if (!c.found) setErr(ERR.not_shopify);
    } catch (e) { setErr(errText(e)); }
    setChecking(false);
  }

  async function apply() {
    setErr(''); setSending(true);
    try {
      const j = await open<Joined>('/api/shops/apply', { name: name.trim(), url: url.trim(), email: email.trim(), kind, listed: true });
      setJoined(j);
      await writeValue(KEY, JSON.stringify(j));
      scroll.current?.scrollTo({ y: 0, animated: false });
    } catch (e) { setErr(errText(e)); }
    setSending(false);
  }

  const forget = async () => { await writeValue(KEY, ''); setJoined(null); };

  return (
    <View style={s.page}>
      <TopBar modal={Platform.OS === 'ios'} title="Join as a shop" right={<BarButton title="Close" onPress={close} />} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <View style={s.wrap}>
            {joined ? (
              <View style={{ paddingTop: 28 }}>
                <Label muted>Thank you</Label>
                <Title size={34} style={{ marginTop: 12 }}>{joined.name} asked to join.</Title>
                <Body style={{ marginTop: 14 }}>We look at every shop ourselves before it goes live, and we will email you once it is ready. {joined.products ? `We found ${joined.products} products at ${joined.domain}.` : ''}</Body>
                <Body style={{ marginTop: 12 }}>Your seller page shows your status, the shoppers we send you and the pieces people ask for. Keep its link: it is your key.</Body>
                <Button title="Open your seller page" onPress={() => dashboard(joined)} style={{ marginTop: 24 }} />
                <Button title="Forget it on this phone" kind="link" onPress={forget} style={{ marginTop: 8 }} />
              </View>
            ) : (
              <>
                <View style={{ paddingTop: 28 }}>
                  <Label muted>For shops · pilot</Label>
                  <Title size={34} style={{ marginTop: 12 }}>Your shop on PPOEESQUE.</Title>
                  <Body style={{ marginTop: 14 }}>On PPOEESQUE, shopping starts with what the shopper wants: a photo of a look, or one piece they can't find. If you sell it, your piece is shown to them, linked to your own shop.</Body>
                </View>

                <View style={s.facts}>
                  {FACTS.map(([t, x]) => (
                    <View key={t} style={s.fact}>
                      <Text style={s.factT}>{t}</Text>
                      <Small muted style={{ marginTop: 3 }}>{x}</Small>
                    </View>
                  ))}
                </View>

                <Label style={{ marginTop: 30 }}>What do you sell?</Label>
                <View style={s.kinds}>
                  {KINDS.map(o => (
                    <Pressable key={o.k} onPress={() => setKind(o.k)} style={[s.kind, kind === o.k && s.kindOn]} accessibilityRole="radio" accessibilityState={{ checked: kind === o.k }}>
                      <Text style={[s.kindT, kind === o.k && { color: C.white }]}>{o.t}</Text>
                      <Text style={[s.kindX, kind === o.k && { color: 'rgba(255,255,255,0.75)' }]}>{o.x}</Text>
                    </Pressable>
                  ))}
                </View>

                <View style={s.note}>
                  <Small>This is for shops with their own Shopify online shop. Selling pieces from your own wardrobe? </Small>
                  <Pressable onPress={() => router.replace('/sell-item')} style={{ marginTop: 6 }} accessibilityRole="link"><Small style={{ textDecorationLine: 'underline' }}>Sell a piece instead</Small></Pressable>
                </View>

                <Label style={{ marginTop: 28 }}>Your shop's web address</Label>
                <View style={s.urlRow}>
                  <TextInput value={url} onChangeText={t => { setUrl(t); setCheck(null); }} placeholder="yourshop.com" placeholderTextColor={C.mut}
                    autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="go" onSubmitEditing={runCheck}
                    style={[s.input, { flex: 1, minWidth: 0, marginTop: 0 }]} accessibilityLabel="Your shop's web address" />
                  <Button title="Check" kind="ghost" busy={checking} onPress={runCheck} style={{ minWidth: 92 }} />
                </View>

                {check?.found ? (
                  <View style={s.found}>
                    <Small muted>Found on Shopify</Small>
                    <Text style={s.foundT}>{check.name || check.domain}</Text>
                    <Small muted>{check.products ? `${check.products} products · ` : ''}{check.domain}</Small>
                    {check.pieces?.length ? (
                      <>
                        <Small style={{ marginTop: 14 }}>How shoppers would see your pieces:</Small>
                        <View style={s.pieces}>
                          {check.pieces.map(p => (
                            <View key={p.url} style={s.piece}>
                              <View style={s.pic}><Image source={{ uri: p.image }} style={StyleSheet.absoluteFill} contentFit="cover" /></View>
                              <Text style={s.meta} numberOfLines={1}>{check.name || check.domain}</Text>
                              <Text style={s.pt} numberOfLines={2}>{p.title}</Text>
                              <Text style={s.pp}>{money(p.price, check.currency || 'EUR')}</Text>
                            </View>
                          ))}
                        </View>
                      </>
                    ) : null}
                  </View>
                ) : null}

                <Label style={{ marginTop: 26 }}>Shop name</Label>
                <TextInput value={name} onChangeText={setName} placeholder="Your shop" placeholderTextColor={C.mut} style={s.input} accessibilityLabel="Shop name" />
                <Label style={{ marginTop: 20 }}>Email</Label>
                <TextInput value={email} onChangeText={setEmail} placeholder="you@yourshop.com" placeholderTextColor={C.mut} autoCapitalize="none" autoCorrect={false}
                  keyboardType="email-address" style={s.input} accessibilityLabel="Email" />

                {err ? <Body style={s.err}>{err}</Body> : null}
                <Button title="Ask to join" busy={sending} onPress={apply} style={{ marginTop: 24 }} />
                <Small muted style={{ marginTop: 12 }}>We email you once your shop is ready. Nothing to pay.</Small>
                <Button title="More for sellers on ppoeesque.com" kind="link" onPress={() => openPage(LINKS.shops)} style={{ marginTop: 18 }} />
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <Toast />
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER },
  facts: { marginTop: 24, borderTopWidth: 1, borderTopColor: C.ink },
  fact: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: C.line },
  factT: { fontFamily: F.medium, fontSize: 15, color: C.ink },
  kinds: { flexDirection: 'row', gap: 10, marginTop: 12 },
  kind: { flex: 1, borderWidth: 1, borderColor: C.line, padding: 14, minHeight: 104 },
  kindOn: { backgroundColor: C.ink, borderColor: C.ink },
  kindT: { fontFamily: F.medium, fontSize: 15, color: C.ink },
  kindX: { fontFamily: F.regular, fontSize: 12.5, lineHeight: 17, color: C.mut, marginTop: 6 },
  note: { marginTop: 14, backgroundColor: C.soft, padding: 14 },
  urlRow: { flexDirection: 'row', gap: 10, marginTop: 10, alignItems: 'stretch' },
  input: { borderWidth: 1, borderColor: C.ink, paddingHorizontal: 14, paddingVertical: 13, fontFamily: F.regular, fontSize: 16, color: C.ink, marginTop: 10 },
  found: { marginTop: 16, borderWidth: 1, borderColor: C.line, padding: 14 },
  foundT: { fontFamily: F.regular, fontSize: 20, color: C.ink, marginTop: 4, marginBottom: 2 },
  pieces: { flexDirection: 'row', gap: 10, marginTop: 10 },
  piece: { flex: 1 },
  pic: { width: '100%', aspectRatio: 0.8, backgroundColor: C.soft, overflow: 'hidden' },
  meta: { fontFamily: F.medium, fontSize: 8.5, letterSpacing: em(8.5, 0.12), textTransform: 'uppercase', color: C.mut, marginTop: 6 },
  pt: { fontFamily: F.regular, fontSize: 12, lineHeight: 16, color: C.ink, marginTop: 2 },
  pp: { fontFamily: F.medium, fontSize: 12, color: C.ink, marginTop: 3 },
  err: { marginTop: 18, color: C.ink, backgroundColor: C.soft, padding: 12, fontSize: 14, lineHeight: 20 }
});
