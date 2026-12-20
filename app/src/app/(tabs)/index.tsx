import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, GUTTER, MAX, em, useWidth } from '../../ui/theme';
import { Body, Label, Small, Title } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { BarButton, Logo, TopBar, Toast } from '../../ui/Chrome';
import { NATIVE, Press } from '../../ui/Motion';
import { LinkIcon, PhotosIcon } from '../../ui/Icons';
import { PieceResults, type Result } from '../../ui/Results';
import { useSession } from '../../lib/session';
import { ApiError, message } from '../../lib/api';
import { cropPiece, pickPhoto, preparePhoto, type Photo } from '../../lib/photo';
import type { Item, Plan, Results } from '../../lib/types';

type Piece = Item & { thumb?: string };
type View_ = 'start' | 'reading' | 'results';

const STEPS: [string, string][] = [
  ['Snap or choose a photo', 'A runway image, a screenshot or your own outfit.'],
  ['We pick out every piece', 'With the likely designer and era when we recognise it.'],
  ['Shop every piece', 'New and pre-owned, from shops around the world, side by side. Designers first.']
];

export default function Find() {
  const { session, api, setPlan, signIn, ready, showToast, saved } = useSession();
  const out = ready && session.loggedIn && session.left <= 0;
  const width = useWidth();
  const inner = Math.min(width, MAX) - GUTTER * 2;
  const [view, setView] = useState<View_>('start');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [items, setItems] = useState<Piece[]>([]);
  const [active, setActive] = useState(0);
  const [results, setResults] = useState<Record<number, Result>>({});
  // Kept in a ref as well, so a second tap on a piece doesn't start the same search twice.
  const resRef = useRef<Record<number, Result>>({});
  const put = (i: number, r: Result | null) => {
    resRef.current = r ? { ...resRef.current, [i]: r } : {};
    setResults(resRef.current);
  };
  const [err, setErr] = useState('');
  const [searchId, setSearchId] = useState('');
  const [secs, setSecs] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);

  const insets = useSafeAreaInsets();
  const [how, setHow] = useState(false);
  // The viewfinder's corners breathe slowly, like a camera looking for focus.
  const breathe = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (view !== 'start') return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      Animated.timing(breathe, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE })
    ]));
    loop.start();
    return () => loop.stop();
  }, [view, breathe]);
  // The snapshot screen is black: light status bar there, dark everywhere else.
  useFocusEffect(useCallback(() => {
    setStatusBarStyle(view === 'start' ? 'light' : 'dark');
    return () => setStatusBarStyle('dark');
  }, [view]));

  const canSearch = async () => {
    if (!session.loggedIn) { await signIn(); return false; }
    if (session.left <= 0) { showToast(`No searches left this month. You can search again on ${resetDay()}.`); if (view !== 'results') setView('start'); return false; }
    return true;
  };
  async function start(camera: boolean) {
    if (!await canSearch()) return;
    let uri: string | null;
    try { uri = await pickPhoto(camera); } catch { showToast('Allow camera access in Settings to take a photo.'); return; }
    if (!uri) return;
    await read(uri);
  }
  // Paste a link: the server gets the picture behind an Instagram, TikTok or Pinterest post or a
  // shop page, and it is searched like a photo. Returns what to tell the shopper when it fails.
  const [linkOpen, setLinkOpen] = useState(false);
  async function openLink() {
    if (await canSearch()) setLinkOpen(true);
  }
  async function fromLink(url: string): Promise<string> {
    try {
      const d = await api<{ image: string }>('/api/from-link', { url });
      setLinkOpen(false);
      await read(d.image);
      return '';
    } catch (e) {
      return linkError(e);
    }
  }

  async function read(uri: string) {
    let p: Photo;
    try { p = await preparePhoto(uri); } catch { showToast("This photo can't be opened. Try another one."); return; }
    setPhoto(p); setItems([]); put(0, null); setActive(0); setErr(''); setSearchId(''); setView('reading');
    scroll.current?.scrollTo({ y: 0, animated: false });
    const t0 = Date.now();
    const tick = setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 1000);
    try {
      const data = await api<Plan & { items: Item[]; note?: string }>('/api/detect', { image: p.base64, width: p.width, height: p.height });
      setPlan(data);
      const found: Piece[] = await Promise.all(data.items.map(async it => {
        try { return { ...it, thumb: (await cropPiece(p, it.box, 160, false)).uri }; } catch { return it; }
      }));
      setItems(found);
      if (found.length) {
        setSearchId(Math.random().toString(36).slice(2, 12) + Date.now().toString(36));
        search(p, found, 0);
      } else {
        setErr((data.note ? data.note + ' ' : '') + "We couldn't pick out any clothing, shoes or bags in this photo. Try a clearer photo of the outfit.");
      }
      setView('results');
    } catch (e) {
      if (e instanceof ApiError && e.status === 402) { setPlan(e.data as Partial<Plan>); setView('start'); }
      else { setErr(message(e)); setView('results'); }
    } finally {
      clearInterval(tick);
    }
  }

  async function search(p: Photo, list: Piece[], i: number, again = false) {
    const it = list[i];
    if (!it) return;
    const cur = resRef.current[i];
    if (cur && (cur.status === 'loading' || (cur.status === 'done' && !again))) return;
    put(i, { status: 'loading' });
    try {
      const crop = await cropPiece(p, it.box, 800, true);
      const data = await api<Results>('/api/search', {
        item: { category: it.category, color: it.color, hex: it.hex, pattern: it.pattern, styles: it.styles, gender: it.gender },
        label: it.label, designer: it.designer || '', image: crop.base64
      });
      put(i, { status: 'done', data });
    } catch (e) {
      put(i, { status: 'error', msg: message(e) });
    }
  }

  function choose(i: number) {
    setActive(i);
    if (photo) search(photo, items, i);
  }

  const reset = () => { setView('start'); setPhoto(null); setItems([]); put(0, null); setErr(''); };
  const plan = !ready ? '' : !session.loggedIn ? `Free · ${session.limit} photo searches a month` : out ? `${session.member ? 'Member' : 'Free plan'} · no searches left this month` : session.member ? 'Member' : `Free plan · ${session.left} of ${session.limit} photo searches left this month`;

  const left = !ready ? '' : !session.loggedIn ? `Free · ${session.limit} photo searches a month` : session.member ? 'Member' : `${Math.max(0, session.left)} of ${session.limit} photo searches left`;

  if (view === 'start') {
    return (
      <View style={[s.snap, { paddingTop: insets.top + 10 }]}>
        <Logo size={13} color={C.white} style={{ textAlign: 'center' }} />
        {left ? <View style={s.pill}><Text style={s.pillT}>{left}</Text></View> : <View style={{ height: 30 }} />}

        <View style={s.finder}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 0.965] }) }] }]}>
            <View style={[s.corner, { top: 0, left: 0, borderTopWidth: 1.5, borderLeftWidth: 1.5 }]} />
            <View style={[s.corner, { top: 0, right: 0, borderTopWidth: 1.5, borderRightWidth: 1.5 }]} />
            <View style={[s.corner, { bottom: 0, left: 0, borderBottomWidth: 1.5, borderLeftWidth: 1.5 }]} />
            <View style={[s.corner, { bottom: 0, right: 0, borderBottomWidth: 1.5, borderRightWidth: 1.5 }]} />
          </Animated.View>
          {out ? (
            <>
              <Title light size={34} style={s.center}>No searches left this month.</Title>
              <Body light style={[s.center, s.soft, { marginTop: 12 }]}>You can search again on {resetDay()}.{saved.size ? ' Your favourites are still here.' : ''}</Body>
              {saved.size ? <Button title="See your favourites" kind="light" onPress={() => router.push('/favourites')} style={{ marginTop: 22 }} /> : null}
              {session.member ? null : <Small style={[s.center, { marginTop: 14, color: 'rgba(255,255,255,0.55)' }]}>Membership opens soon, with {session.memberLimit || 100} searches a month.</Small>}
            </>
          ) : (
            <>
              <Title light size={Math.min(46, width * 0.11)} style={s.center}>Snap a look.</Title>
              <Body light style={[s.center, s.soft, { marginTop: 12, maxWidth: 300 }]}>We find every piece in it, new and pre-owned, in one place.</Body>
            </>
          )}
        </View>

        {ready && !session.loggedIn ? (
          <Small style={[s.center, s.soft, { marginBottom: 14, paddingHorizontal: GUTTER }]}>Sign in to search. A free account gives you {session.limit} photo searches a month.</Small>
        ) : null}

        <View style={s.controls}>
          <Press onPress={() => start(false)} disabled={!ready || out} scale={0.9} style={[s.side, (!ready || out) && s.dim]} accessibilityRole="button" accessibilityLabel="Choose a photo">
            <PhotosIcon />
            <Text style={s.sideT}>Photos</Text>
          </Press>
          <Press onPress={() => start(true)} disabled={!ready || out} scale={0.9} style={[s.shutter, (!ready || out) && s.dim]}
            accessibilityRole="button" accessibilityLabel={session.loggedIn ? 'Take a photo' : 'Sign in to take a photo'}>
            <View style={s.shutterIn} />
          </Press>
          <Press onPress={() => setHow(true)} scale={0.9} style={s.side} accessibilityRole="button" accessibilityLabel="How it works">
            <View style={s.q}><Text style={s.qT}>?</Text></View>
            <Text style={s.sideT}>How</Text>
          </Press>
        </View>
        <Press onPress={openLink} disabled={!ready || out} scale={0.97} style={[s.linkBtn, (!ready || out) && s.dim]} accessibilityRole="button" accessibilityLabel="Paste a link from Instagram, TikTok or a shop">
          <LinkIcon />
          <Text style={s.linkBtnT}>Paste a link</Text>
        </Press>
        <Small style={[s.center, { color: 'rgba(255,255,255,0.45)', marginTop: 12, marginBottom: 12, paddingHorizontal: GUTTER }]}>We use your photo only for this search and don't keep it.</Small>

        {how ? <HowSheet onClose={() => setHow(false)} /> : null}
        {linkOpen ? <LinkSheet onClose={() => setLinkOpen(false)} onSearch={fromLink} /> : null}
        <Toast />
      </View>
    );
  }

  return (
    <View style={s.page}>
      <TopBar left={<BarButton title="‹ New" onPress={reset} />} />
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 56 }}>
        {(view === 'reading' || view === 'results') && photo ? (
          <View style={s.wrap}>
            <View style={s.resHead}>
              <Label muted>{view === 'reading' ? `Reading your photo · ${secs}s` : plan}</Label>
            </View>
            {view === 'results' && out ? (
              <View style={s.outNote}><Body light style={{ fontSize: 14, lineHeight: 20 }}>No searches left this month. You can search again on {resetDay()}.</Body></View>
            ) : null}
            <PhotoWithBoxes photo={photo} width={inner} items={view === 'results' ? items : []} active={active} onPick={choose} scanning={view === 'reading'} />

            {view === 'reading' ? <Body muted style={{ marginTop: 16 }}>Picking out every piece. This takes about 10 to 20 seconds.</Body> : null}
            {err ? <Body style={{ marginTop: 20 }}>{err}</Body> : null}

            {items.length ? (
              <>
                <Label style={{ marginTop: 28 }}>In this photo</Label>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginHorizontal: -GUTTER }} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 10 }}>
                  {items.map((it, i) => (
                    <Pressable key={i} onPress={() => choose(i)} style={[s.piece, i === active && s.pieceOn]} accessibilityRole="button" accessibilityState={{ selected: i === active }}>
                      {it.thumb ? <Image source={{ uri: it.thumb }} style={s.thumb} contentFit="cover" /> : <View style={s.thumb} />}
                      <View style={{ flexShrink: 1 }}>
                        <Text style={s.pieceN}>{String(i + 1).padStart(2, '0')}</Text>
                        <Text style={s.pieceT} numberOfLines={2}>{it.label}</Text>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
                <View style={{ marginTop: 20 }}>
                  <PieceResults key={active} it={items[active]} r={results[active]} searchId={searchId} onRetry={() => photo && search(photo, items, active, true)} />
                </View>
              </>
            ) : null}

            {view === 'results' ? <Button title="Try another photo" kind="ghost" onPress={() => start(false)} style={{ marginTop: 36 }} /> : null}
          </View>
        ) : null}
      </ScrollView>
      <Toast />
    </View>
  );
}

/** How it works: a white sheet that slides up over the camera, and slides away when closed. */
function linkError(e: unknown): string {
  const code = e instanceof Error ? e.message : '';
  const site = e instanceof ApiError ? String((e.data as { site?: string } | undefined)?.site || '') : '';
  if (code === 'blocked') return `${site || 'This site'} didn't share the picture with us. Take a screenshot and choose it from Photos instead.`;
  if (code === 'no_image') return "We couldn't find a picture at that link. Take a screenshot and choose it from Photos instead.";
  if (code === 'not_found') return "That link doesn't open. Check it and try again.";
  if (code === 'link') return "That doesn't look like a link. Tap Share on the post, then Copy link, and paste it here.";
  if (code === 'too_big') return 'That picture is too large. Take a screenshot and choose it from Photos instead.';
  if (code === 'fetch') return "We couldn't open that link right now. Try again, or use a screenshot.";
  return message(e);
}

/** Paste a link: a sheet with one box, where the shopper pastes the link from a post's Share button. */
function LinkSheet({ onClose, onSearch }: { onClose: () => void; onSearch: (url: string) => Promise<string> }) {
  const v = useRef(new Animated.Value(0)).current;
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    Animated.spring(v, { toValue: 1, useNativeDriver: NATIVE, speed: 14, bounciness: 3 }).start();
  }, [v]);
  const close = () => Animated.timing(v, { toValue: 0, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: NATIVE }).start(onClose);
  async function go(text = url) {
    const u = text.trim();
    if (!u) { setMsg('Paste a link to a post or a shop page first.'); return; }
    setBusy(true); setMsg('');
    const err = await onSearch(u);
    setBusy(false);
    if (err) setMsg(err);
  }
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)', opacity: v }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.sheetBack} pointerEvents="box-none">
        <Animated.View style={[s.sheet, { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }) }] }]}>
          <View style={s.grab} />
          <View style={s.sheetHead}>
            <Label>Paste a link</Label>
            <BarButton title="Close" onPress={close} />
          </View>
          <Small muted style={{ marginTop: 14 }}>From Instagram, TikTok, Pinterest or any shop. On the post, tap Share, then Copy link.</Small>
          <TextInput value={url} onChangeText={t => { setUrl(t); setMsg(''); }} placeholder="https://" placeholderTextColor={C.mut} autoFocus
            autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="search" inputMode="url" onSubmitEditing={() => go()}
            style={s.linkIn} accessibilityLabel="Link to a post or a shop page" />
          {msg ? <Small style={{ marginTop: 10, color: C.ink }} accessibilityLiveRegion="polite">{msg}</Small> : null}
          <Button title={busy ? 'Getting the picture…' : 'Search this look'} busy={busy} onPress={() => go()} style={{ marginTop: 16 }} />
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

function HowSheet({ onClose }: { onClose: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, useNativeDriver: NATIVE, speed: 14, bounciness: 3 }).start();
  }, [v]);
  const close = () => Animated.timing(v, { toValue: 0, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: NATIVE }).start(onClose);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)', opacity: v }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
      </Animated.View>
      <View style={s.sheetBack} pointerEvents="box-none">
        <Animated.View style={[s.sheet, { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }) }] }]}>
          <View style={s.grab} />
          <View style={s.sheetHead}>
            <Label>How it works</Label>
            <BarButton title="Close" onPress={close} />
          </View>
          {STEPS.map(([t, x], i) => (
            <View key={t} style={s.step}>
              <Text style={s.stepN}>{String(i + 1).padStart(2, '0')}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.stepT}>{t}</Text>
                <Small muted style={{ marginTop: 4 }}>{x}</Small>
              </View>
            </View>
          ))}
        </Animated.View>
      </View>
    </View>
  );
}

function PhotoWithBoxes({ photo, width, items, active, onPick, scanning }: { photo: Photo; width: number; items: Piece[]; active: number; onPick: (i: number) => void; scanning: boolean }) {
  const h = Math.min(width * (photo.height / photo.width), 520);
  const w = h * (photo.width / photo.height);
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!scanning) return;
    const loop = Animated.loop(Animated.timing(y, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [scanning, y]);
  return (
    <View style={{ width, alignItems: 'center', backgroundColor: C.soft, marginTop: 12 }}>
      <View style={{ width: w, height: h }}>
        <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        {scanning ? <Animated.View style={[s.scan, { top: y.interpolate({ inputRange: [0, 1], outputRange: [-h * 0.25, h] }), height: h * 0.25 }]} /> : null}
        {items.map((it, i) => it.box ? (
          <Pressable key={i} onPress={() => onPick(i)} accessibilityLabel={it.label}
            style={[s.box, { left: it.box.x * w, top: it.box.y * h, width: it.box.w * w, height: it.box.h * h }, i === active && s.boxOn]}>
            <Text style={[s.boxN, i === active && { backgroundColor: C.ink, color: C.white }]}>{String(i + 1).padStart(2, '0')}</Text>
          </Pressable>
        ) : null)}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER },
  // The black snapshot screen
  snap: { flex: 1, backgroundColor: C.ink, alignItems: 'center' },
  pill: { marginTop: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', paddingVertical: 6, paddingHorizontal: 12 },
  pillT: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), color: 'rgba(255,255,255,0.8)', textTransform: 'uppercase' },
  finder: { flex: 1, width: '86%', maxWidth: 460, marginVertical: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  corner: { position: 'absolute', width: 34, height: 34, borderColor: C.white },
  center: { textAlign: 'center' },
  soft: { color: 'rgba(255,255,255,0.7)' },
  controls: { width: '100%', maxWidth: 460, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 34 },
  side: { width: 64, alignItems: 'center', gap: 7, paddingVertical: 6 },
  sideT: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.12), color: C.white, textTransform: 'uppercase' },
  dim: { opacity: 0.35 },
  shutter: { width: 78, height: 78, borderRadius: 39, borderWidth: 3, borderColor: C.white, alignItems: 'center', justifyContent: 'center' },
  shutterIn: { width: 62, height: 62, borderRadius: 31, backgroundColor: C.white },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22, paddingVertical: 10, paddingHorizontal: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  linkBtnT: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), color: C.white, textTransform: 'uppercase' },
  linkIn: { marginTop: 14, borderWidth: 1, borderColor: C.ink, paddingHorizontal: 14, paddingVertical: 13, fontFamily: F.regular, fontSize: 16, color: C.ink },
  q: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: C.white, alignItems: 'center', justifyContent: 'center' },
  qT: { fontFamily: F.medium, fontSize: 13, color: C.white, marginTop: -1 },
  sheetBack: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.white, paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 30, width: '100%', maxWidth: MAX, alignSelf: 'center' },
  grab: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: '#d6d6d6', marginBottom: 6 },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.ink },
  step: { flexDirection: 'row', gap: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: C.line },
  stepN: { width: 28, fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.16), color: C.ink, paddingTop: 4 },
  stepT: { fontFamily: F.regular, fontSize: 19, letterSpacing: em(19, -0.02), color: C.ink },
  // Reading and results
  outNote: { backgroundColor: C.ink, paddingVertical: 12, paddingHorizontal: 14, marginTop: 12 },
  resHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 16 },
  scan: { position: 'absolute', left: 0, right: 0, backgroundColor: 'rgba(255,255,255,0.35)', borderBottomWidth: 1, borderBottomColor: C.white },
  box: { position: 'absolute', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.9)' },
  boxOn: { borderColor: C.white, borderWidth: 2 },
  boxN: { position: 'absolute', top: -1, left: -1, backgroundColor: C.white, color: C.ink, fontFamily: F.medium, fontSize: 10, paddingHorizontal: 5, paddingVertical: 2 },
  piece: { width: 200, flexDirection: 'row', gap: 10, padding: 8, borderWidth: 1, borderColor: C.line, alignItems: 'center' },
  pieceOn: { borderColor: C.ink },
  thumb: { width: 44, height: 56, backgroundColor: C.soft },
  pieceN: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), color: C.mut },
  pieceT: { fontFamily: F.regular, fontSize: 13, lineHeight: 17, color: C.ink, marginTop: 2 }
});

/** The day searches come back: the 1st of next month, e.g. "1 January". */
function resetDay() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + 1, 1).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
}
