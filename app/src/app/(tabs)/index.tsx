import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { C, F, GUTTER, MAX, em, useWidth } from '../../ui/theme';
import { Body, Label, Small, Title } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { TopBar, Toast } from '../../ui/Chrome';
import { PieceResults, type Result } from '../../ui/Results';
import { useSession } from '../../lib/session';
import { ApiError, message } from '../../lib/api';
import { cropPiece, pickPhoto, preparePhoto, type Photo } from '../../lib/photo';
import type { Item, Plan, Results } from '../../lib/types';

type Piece = Item & { thumb?: string };
type View_ = 'start' | 'reading' | 'results';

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

  async function start(camera: boolean) {
    if (!session.loggedIn) { await signIn(); return; }
    if (session.left <= 0) { showToast(`No searches left this month. You can search again on ${resetDay()}.`); if (view !== 'results') setView('start'); return; }
    let uri: string | null;
    try { uri = await pickPhoto(camera); } catch { showToast('Allow camera access in Settings to take a photo.'); return; }
    if (!uri) return;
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

  return (
    <View style={s.page}>
      <TopBar />
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 56 }}>
        {view === 'start' ? (
          <>
            {/* Two runway photos that are free to use, then the words on paper: the same as the top of the website. */}
            <View style={s.hero}>
              <View style={[s.heroPhotos, { height: Math.min(Math.round(width * 0.62), 380) }]}>
                <Image source={require('../../../assets/images/hero-1.jpg')} style={s.heroPhoto} contentFit="cover" contentPosition={{ left: '30%', top: '50%' }} accessibilityLabel="A black leather jacket over an ivory coat, with a chain-strap bag in the hand" />
                <Image source={require('../../../assets/images/hero-2.jpg')} style={s.heroPhoto} contentFit="cover" contentPosition={{ left: '44%', top: '56%' }} accessibilityLabel="A deep green belted dress, with a green leather bag and silver bangles" />
              </View>
              <View style={s.wrap}>
                <View style={s.heroCard}>
                  <Label muted>Find the look</Label>
                  <Title size={Math.min(60, width * 0.115)} style={{ marginTop: 14 }}>Find the look.</Title>
                  <Title size={Math.min(60, width * 0.115)} style={{ color: '#6e6a62' }}>In one search.</Title>
                  <Body style={{ marginTop: 16, maxWidth: 420 }}>You see a look you love, then hunt for it piece by piece, website by website. Not here. Upload the photo and we find every piece, new and pre-owned, in one place.</Body>
                  <Small style={{ marginTop: 18, color: '#7a756b', fontSize: 10.5, lineHeight: 15 }}>Alexander McQueen, Fall/Winter 2018. Photos: Christopher Macsurak, CC BY 2.0, resized.</Small>
                </View>
              </View>
            </View>

            <View style={s.wrap}>
              <View style={s.planRow}>
                <Label muted={!out}>{plan}</Label>
              </View>
              {out ? (
                <View style={s.out} accessibilityRole="summary">
                  <View style={s.outCount}><Label light>0 of {session.limit} searches left</Label></View>
                  <Title light size={30} style={{ marginTop: 22, textAlign: 'center', lineHeight: 33 }}>You've used all your {session.member ? '' : 'free '}searches this month.</Title>
                  <Body light style={{ marginTop: 12, textAlign: 'center', opacity: 0.75 }}>You can search again on {resetDay()}.{saved.size ? ' Your saved finds are still here.' : ''}</Body>
                  {saved.size ? <Button title="See your saved finds" kind="light" onPress={() => router.navigate('/saved')} style={{ marginTop: 22, alignSelf: 'stretch' }} /> : null}
                  {session.member ? null : <Small style={{ marginTop: 16, textAlign: 'center', color: 'rgba(255,255,255,0.6)' }}>Membership opens soon, with {session.memberLimit || 100} searches a month.</Small>}
                </View>
              ) : (<>
              <View style={s.drop}>
                <View style={[s.corner, { top: 10, left: 10, borderTopWidth: 1, borderLeftWidth: 1 }]} />
                <View style={[s.corner, { top: 10, right: 10, borderTopWidth: 1, borderRightWidth: 1 }]} />
                <View style={[s.corner, { bottom: 10, left: 10, borderBottomWidth: 1, borderLeftWidth: 1 }]} />
                <View style={[s.corner, { bottom: 10, right: 10, borderBottomWidth: 1, borderRightWidth: 1 }]} />
                <Label style={{ textAlign: 'center' }}>Add a photo of a look</Label>
                <Small muted style={{ textAlign: 'center', marginTop: 8 }}>A runway image, a screenshot or your own outfit.</Small>
              </View>
              {session.loggedIn || !ready ? (
                <View style={{ gap: 10, marginTop: 12 }}>
                  <Button title="Choose a photo" onPress={() => start(false)} disabled={!ready} />
                  <Button title="Take a photo" kind="ghost" onPress={() => start(true)} disabled={!ready} />
                </View>
              ) : (
                <View style={{ marginTop: 12 }}>
                  <Button title="Create a free account or sign in" onPress={signIn} />
                  <Small muted style={{ marginTop: 10 }}>A free account gives you {session.limit} photo searches a month. Signing up and signing in are the same: we email you a code.</Small>
                </View>
              )}
              <Small muted style={{ marginTop: 14 }}>We use your photo only for this search and don't keep it.</Small>
              </>)}

              <View style={s.how}>
                <Label>How it works</Label>
                {[
                  ['01', 'Upload a photo', 'Any look: a runway image, a screenshot or your own outfit.'],
                  ['02', 'We pick out every piece', 'With the likely designer and era when we recognise it.'],
                  ['03', 'New and pre-owned, side by side', 'Listings for every piece from shops around the world, in one place. Designers come first, high-street brands last.']
                ].map(([n, t, x]) => (
                  <View key={n} style={s.step}>
                    <Text style={s.stepN}>{n}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={s.stepT}>{t}</Text>
                      <Small muted style={{ marginTop: 4 }}>{x}</Small>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : null}


        {(view === 'reading' || view === 'results') && photo ? (
          <View style={s.wrap}>
            <View style={s.resHead}>
              <Label muted>{view === 'reading' ? `Reading your photo · ${secs}s` : plan}</Label>
              {view === 'results' && !out ? <Pressable onPress={reset} hitSlop={10}><Label style={{ textDecorationLine: 'underline' }}>New photo</Label></Pressable> : null}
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
  hero: { width: '100%', backgroundColor: '#f6f1e7' },
  heroPhotos: { flexDirection: 'row', gap: 3, width: '100%', overflow: 'hidden', backgroundColor: '#fff' },
  heroPhoto: { flex: 1, height: '100%', backgroundColor: '#d9d2c3' },
  heroCard: { paddingTop: 28, paddingBottom: 30 },
  out: { backgroundColor: C.ink, alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24 },
  outCount: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)', paddingVertical: 7, paddingHorizontal: 12 },
  outNote: { backgroundColor: C.ink, paddingVertical: 12, paddingHorizontal: 14, marginTop: 12 },
  planRow: { paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: C.line, marginBottom: 16 },
  drop: { minHeight: 180, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', padding: 24 },
  corner: { position: 'absolute', width: 16, height: 16, borderColor: C.ink },
  how: { marginTop: 40, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.ink },
  step: { flexDirection: 'row', gap: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: C.line },
  stepN: { width: 28, fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.16), color: C.ink, paddingTop: 4 },
  stepT: { fontFamily: F.regular, fontSize: 19, letterSpacing: em(19, -0.02), color: C.ink },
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
