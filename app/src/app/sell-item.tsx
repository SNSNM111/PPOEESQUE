import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { BarButton, TopBar, Toast } from '../ui/Chrome';
import { Body, Label, Small, Title } from '../ui/Text';
import { Button } from '../ui/Button';
import { C, F, GUTTER, MAX, em } from '../ui/theme';
import { useSession } from '../lib/session';
import { listingPhoto, type Photo } from '../lib/photo';
import { addError, COLORS, CONDITIONS, COUNTRIES, TYPES, useMarket, WHO } from '../lib/market';
import { ProfileForm, SellingAs, Stepper } from '../ui/Seller';

const MAX_PHOTOS = 5;

/** Sell an item in three steps: account (done before any screen opens), seller profile, then the piece.
 *  The piece waits for PPOEESQUE's check before it shows. */
export default function SellItem() {
  const { session, showToast } = useSession();
  const { add, profile, loadProfile } = useMarket();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [adding, setAdding] = useState(false);
  const [designer, setDesigner] = useState('');
  const [title, setTitle] = useState('');
  const [type, setType] = useState('');
  const [color, setColor] = useState('');
  const [who, setWho] = useState('');
  const [size, setSize] = useState('');
  const [cond, setCond] = useState('');
  const [price, setPrice] = useState('');
  const [from, setFrom] = useState(COUNTRIES.some(c => c[0] === session.country) ? session.country! : 'NL');
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const fromSet = useRef(false);

  useEffect(() => { if (profile === undefined) loadProfile(); }, [profile, loadProfile]);
  // Ships from starts as the seller's own country, once.
  useEffect(() => {
    if (profile && !fromSet.current && COUNTRIES.some(c => c[0] === profile.country)) { setFrom(profile.country); fromSet.current = true; }
  }, [profile]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  async function addPhotos(camera: boolean) {
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return;
    try {
      if (camera) {
        const p = await ImagePicker.requestCameraPermissionsAsync();
        if (!p.granted) { showToast('Allow camera access in Settings to take a photo.'); return; }
      }
      const r = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: true, selectionLimit: room });
      if (r.canceled || !r.assets?.length) return;
      setAdding(true);
      const got: Photo[] = [];
      for (const a of r.assets.slice(0, room)) {
        try { got.push(await listingPhoto(a.uri)); } catch { showToast("One photo couldn't be opened. Try another one."); }
      }
      setPhotos(p => [...p, ...got].slice(0, MAX_PHOTOS));
    } finally {
      setAdding(false);
    }
  }

  const move = (i: number) => setPhotos(p => (i === 0 ? p : [p[i], ...p.filter((_, j) => j !== i)]));
  const drop = (i: number) => setPhotos(p => p.filter((_, j) => j !== i));

  async function send() {
    setErr('');
    // The same checks as the server, so the seller hears at once what is missing.
    const missing = !photos.length ? 'Add at least one photo.' : designer.trim().length < 2 ? 'Add the designer or brand.' : title.trim().length < 2 ? 'Say what the piece is, like "Black leather tote".'
      : !type ? 'Choose what kind of piece it is.' : !color ? 'Choose its main colour.' : !who ? 'Choose who it is for.' : !cond ? 'Choose its condition.'
      : !price.trim() ? 'Add a price.' : !confirm ? 'Tick the box to confirm the piece is yours and authentic.' : '';
    if (missing) { setErr(missing); return; }
    setSending(true);
    try {
      await add({ designer: designer.trim(), title: title.trim(), type, color, who, size: size.trim(), cond, price, from, note: note.trim(), confirm, photos: photos.map(p => p.base64) });
      setDone(true);
      scroll.current?.scrollTo({ y: 0, animated: false });
    } catch (e) {
      setErr(addError(e));
    }
    setSending(false);
  }

  const again = () => {
    setPhotos([]); setDesigner(''); setTitle(''); setType(''); setColor(''); setWho(''); setSize(''); setCond(''); setPrice(''); setNote(''); setConfirm(false); setDone(false);
  };

  const head = (at: 2 | 3) => (
    <View style={{ paddingTop: 24 }}>
      <Label muted>Free to list</Label>
      <Title size={36} style={{ marginTop: 8 }}>{at === 2 ? 'Make your profile' : 'Sell a piece'}</Title>
      <Stepper at={at} />
    </View>
  );

  let body: React.ReactNode;
  if (profile === undefined) {
    body = <ActivityIndicator color={C.ink} style={{ marginTop: 60 }} />;
  } else if (!profile) {
    body = (
      <>
        {head(2)}
        <ProfileForm country={session.country} submit="Save and continue" onSaved={() => scroll.current?.scrollTo({ y: 0, animated: false })} />
      </>
    );
  } else if (done) {
    body = (
      <View style={{ paddingTop: 28 }}>
        <Label muted>Sent</Label>
        <Title size={32} style={{ marginTop: 12 }}>Thank you. We'll check it.</Title>
        <Body muted style={{ marginTop: 10 }}>Follow it under Your items.</Body>
        <Button title="See your items" onPress={() => router.replace('/my-items')} style={{ marginTop: 24 }} />
        <Button title="Sell another piece" kind="ghost" onPress={again} style={{ marginTop: 10 }} />
      </View>
    );
  } else {
    body = (
      <>
        {head(3)}
        <SellingAs profile={profile} />
        <Pressable onPress={() => router.push('/sell-shop')} style={{ marginTop: 12, alignSelf: 'flex-start' }} accessibilityRole="link">
          <Small style={{ textDecorationLine: 'underline' }}>Have a shop? Join as a shop</Small>
        </Pressable>

        <Field label={`Photos · ${photos.length} of ${MAX_PHOTOS}`}>
          <Small muted>The whole piece on a plain background, the label, and any flaws. Your own photos only, without faces.</Small>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginHorizontal: -GUTTER }} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 8 }}>
            {photos.map((p, i) => (
              <Pressable key={p.uri + i} onPress={() => move(i)} style={s.thumb} accessibilityLabel={i === 0 ? 'Cover photo' : 'Make this the cover photo'}>
                <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                {i === 0 ? <Text style={s.cover}>Cover</Text> : null}
                <Pressable onPress={() => drop(i)} style={s.x} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove photo"><Text style={s.xT}>×</Text></Pressable>
              </Pressable>
            ))}
            {photos.length < MAX_PHOTOS ? (
              <Pressable onPress={() => addPhotos(false)} style={[s.thumb, s.addTile]} accessibilityRole="button" accessibilityLabel="Choose photos">
                <Text style={s.plus}>+</Text>
                <Text style={s.addT}>{adding ? 'Adding…' : 'Add'}</Text>
              </Pressable>
            ) : null}
          </ScrollView>
          {photos.length < MAX_PHOTOS ? (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <Button title="Choose photos" kind="ghost" busy={adding} onPress={() => addPhotos(false)} style={{ flex: 1 }} />
              {Platform.OS !== 'web' ? <Button title="Take a photo" kind="ghost" onPress={() => addPhotos(true)} style={{ flex: 1 }} /> : null}
            </View>
          ) : null}
          {photos.length > 1 ? <Small muted style={{ marginTop: 8 }}>Tap a photo to make it the cover.</Small> : null}
        </Field>

        <Field label="Designer or brand">
          <Input value={designer} onChangeText={setDesigner} placeholder="Prada" autoCapitalize="words" />
        </Field>
        <Field label="What is it?">
          <Input value={title} onChangeText={setTitle} placeholder="Black nylon shoulder bag" />
        </Field>
        <Field label="Kind of piece">
          <Pills>{TYPES.map(([k, t]) => <Pill key={k} title={t} on={type === k} onPress={() => setType(k)} />)}</Pills>
        </Field>
        <Field label="Main colour">
          <Pills>
            {COLORS.map(([k, hex]) => (
              <Pressable key={k} onPress={() => setColor(k)} style={[s.pill, s.swatchPill, color === k && s.pillOn]} accessibilityRole="button" accessibilityState={{ selected: color === k }}>
                <View style={[s.swatch, { backgroundColor: hex }]} />
                <Text style={[s.pillT, color === k && { color: C.white }]}>{k.charAt(0).toUpperCase() + k.slice(1)}</Text>
              </Pressable>
            ))}
          </Pills>
        </Field>
        <Field label="For">
          <Pills>{WHO.map(([k, t]) => <Pill key={k} title={t} on={who === k} onPress={() => setWho(k)} />)}</Pills>
        </Field>
        <Field label="Size (optional)">
          <Input value={size} onChangeText={setSize} placeholder="38, M, or One size" />
        </Field>
        <Field label="Condition">
          <View style={{ borderTopWidth: 1, borderTopColor: C.line }}>
            {CONDITIONS.map(([k, t, x]) => (
              <Pressable key={k} onPress={() => setCond(k)} style={s.cond} accessibilityRole="radio" accessibilityState={{ checked: cond === k }}>
                <View style={[s.radio, cond === k && s.radioOn]}>{cond === k ? <View style={s.radioDot} /> : null}</View>
                <View style={{ flex: 1 }}>
                  <Text style={s.condT}>{t}</Text>
                  <Small muted style={{ marginTop: 2 }}>{x}</Small>
                </View>
              </Pressable>
            ))}
          </View>
        </Field>
        <Field label="Price in euros">
          <View style={s.priceRow}>
            <Text style={s.euro}>€</Text>
            <TextInput value={price} onChangeText={t => setPrice(t.replace(/[^\d.,]/g, ''))} placeholder="450" placeholderTextColor={C.mut} keyboardType="decimal-pad"
              style={[s.input, s.priceInput]} accessibilityLabel="Price in euros" />
          </View>
          <Small muted style={{ marginTop: 8 }}>Listing is free. When buying opens, we'll tell you our fee before anything is sold.</Small>
        </Field>
        <Field label="Ships from">
          <Pills>{COUNTRIES.map(([k, t]) => <Pill key={k} title={t} on={from === k} onPress={() => setFrom(k)} />)}</Pills>
        </Field>
        <Field label="Description (optional)">
          <Input value={note} onChangeText={setNote} placeholder="Where you bought it, how often it was worn, measurements, what comes with it." multiline />
        </Field>

        <Pressable onPress={() => setConfirm(c => !c)} style={s.confirm} accessibilityRole="checkbox" accessibilityState={{ checked: confirm }}>
          <View style={[s.box, confirm && s.boxOn]}>{confirm ? <Text style={s.tick}>✓</Text> : null}</View>
          <Text style={s.confirmT}>This piece is mine, it is authentic, and I took these photos.</Text>
        </Pressable>

        <View style={s.note}>
          <Small>Buying opens soon. Until then, shoppers tap I want this and you see how many want it.</Small>
        </View>
        {err ? <Body style={s.err}>{err}</Body> : null}
        <Button title="Send for our check" busy={sending} onPress={send} style={{ marginTop: 18 }} />
      </>
    );
  }

  return (
    <View style={s.page}>
      <TopBar modal={Platform.OS === 'ios'} title="Sell an item" right={<BarButton title="Close" onPress={close} />} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <View style={s.wrap}>{body}</View>
        </ScrollView>
      </KeyboardAvoidingView>
      <Toast />
    </View>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 28 }}>
      <Label style={{ marginBottom: 10 }}>{label}</Label>
      {children}
    </View>
  );
}
function Input(p: React.ComponentProps<typeof TextInput>) {
  return <TextInput placeholderTextColor={C.mut} {...p} style={[s.input, p.multiline && { minHeight: 110, textAlignVertical: 'top' }]} accessibilityLabel={String(p.placeholder || '')} />;
}
function Pills({ children }: { children: React.ReactNode }) {
  return <View style={s.pills}>{children}</View>;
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
  thumb: { width: 96, height: 120, backgroundColor: C.soft, overflow: 'hidden' },
  addTile: { borderWidth: 1, borderColor: C.ink, borderStyle: 'dashed', backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', gap: 2 },
  plus: { fontFamily: F.regular, fontSize: 30, color: C.ink, lineHeight: 32 },
  addT: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.12), textTransform: 'uppercase', color: C.ink },
  cover: { position: 'absolute', left: 0, bottom: 0, backgroundColor: C.ink, color: C.white, fontFamily: F.medium, fontSize: 9, letterSpacing: em(9, 0.12), textTransform: 'uppercase', paddingHorizontal: 6, paddingVertical: 3 },
  x: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  xT: { fontFamily: F.medium, fontSize: 15, color: C.ink, marginTop: -2 },
  input: { borderWidth: 1, borderColor: C.ink, paddingHorizontal: 14, paddingVertical: 13, fontFamily: F.regular, fontSize: 16, color: C.ink },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { minHeight: 38, paddingHorizontal: 13, justifyContent: 'center', borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  pillOn: { backgroundColor: C.ink, borderColor: C.ink },
  pillT: { fontFamily: F.regular, fontSize: 13, color: C.ink },
  swatchPill: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingLeft: 9 },
  swatch: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: 'rgba(0,0,0,0.15)' },
  cond: { flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line, alignItems: 'flex-start' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: C.ink, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  radioOn: { borderColor: C.ink },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.ink },
  condT: { fontFamily: F.regular, fontSize: 16, color: C.ink },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  euro: { fontFamily: F.regular, fontSize: 22, color: C.ink },
  priceInput: { flex: 1, minWidth: 0, fontSize: 20 },
  confirm: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 30 },
  box: { width: 22, height: 22, borderWidth: 1.5, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.ink },
  tick: { color: C.white, fontSize: 14, fontFamily: F.medium },
  confirmT: { flex: 1, fontFamily: F.regular, fontSize: 15, lineHeight: 21, color: C.ink },
  note: { marginTop: 20, backgroundColor: C.soft, padding: 14 },
  err: { marginTop: 16, color: C.ink, backgroundColor: C.soft, padding: 12, fontSize: 14, lineHeight: 20 }
});
