import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Body, Label, Small } from './Text';
import { Button } from './Button';
import { C, F, em } from './theme';
import { addError, cleanHandle, COUNTRIES, handleOk, sellerPlace, useMarket } from '../lib/market';
import { ApiError } from '../lib/api';
import type { SellerProfile } from '../lib/types';

// Seller profiles in the app: the three-step bar on Sell, the profile form, and the small
// "Selling as" row. Shoppers see the seller name, the place and the line about them, never the email.

/** A black circle with the seller name's first letter. */
export function Mono({ handle, size = 32 }: { handle: string; size?: number }) {
  return (
    <View style={[s.mono, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[s.monoT, { fontSize: size * 0.42 }]}>{(handle || '?').charAt(0).toUpperCase()}</Text>
    </View>
  );
}

/** 01 Account · 02 Profile · 03 Your piece, with the steps done in black. */
export function Stepper({ at }: { at: 2 | 3 }) {
  const steps = ['Account', 'Profile', 'Your piece'];
  return (
    <View style={s.steps} accessibilityRole="progressbar" accessibilityLabel={`Step ${at} of 3: ${steps[at - 1]}`}>
      {steps.map((t, i) => {
        const on = i + 1 <= at;
        return (
          <View key={t} style={[s.step, on && s.stepOn]}>
            <Text style={[s.stepN, on && s.stepTOn]}>{`0${i + 1}`}</Text>
            <Text style={[s.stepT, on && s.stepTOn, i + 1 === at && { fontFamily: F.medium }]} numberOfLines={1}>{t}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** "Selling as @sara.archive · Amsterdam, Netherlands", with Edit. */
export function SellingAs({ profile }: { profile: SellerProfile }) {
  const place = sellerPlace(profile);
  return (
    <View style={s.as}>
      <Mono handle={profile.handle} />
      <Pressable style={{ flex: 1 }} onPress={() => router.push(`/seller?handle=${encodeURIComponent(profile.handle)}`)} accessibilityRole="link">
        <Text style={s.asK}>Selling as</Text>
        <Text style={s.asV} numberOfLines={1}>@{profile.handle}{place ? <Text style={s.asP}>{`  ·  ${place}`}</Text> : null}</Text>
      </Pressable>
      <Pressable onPress={() => router.push('/seller-profile')} hitSlop={10} accessibilityRole="button">
        <Text style={s.edit}>Edit</Text>
      </Pressable>
    </View>
  );
}

/** Seller name, country, city and a line about you. Saves to the server, which checks the name is free. */
export function ProfileForm({ initial, country, submit, onSaved }: { initial?: SellerProfile | null; country?: string; submit: string; onSaved: (p: SellerProfile) => void }) {
  const { saveProfile } = useMarket();
  const [handle, setHandle] = useState(initial?.handle || '');
  const [where, setWhere] = useState(initial?.country || (COUNTRIES.some(c => c[0] === country) ? country! : ''));
  const [city, setCity] = useState(initial?.city || '');
  const [about, setAbout] = useState(initial?.about || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ field?: 'handle' | 'country'; text: string } | null>(null);

  async function save() {
    const h = cleanHandle(handle);
    if (!handleOk(h)) { setErr({ field: 'handle', text: 'Choose a seller name of 3 to 24 letters, numbers, dots or underscores.' }); return; }
    if (!where) { setErr({ field: 'country', text: 'Choose your country.' }); return; }
    setErr(null);
    setBusy(true);
    try {
      onSaved(await saveProfile({ handle: h, country: where, city: city.trim(), about: about.trim() }));
    } catch (e) {
      const text = addError(e);
      const code = e instanceof ApiError ? e.message : '';
      setErr({ field: code === 'country' ? 'country' : ['handle', 'reserved', 'taken'].includes(code) ? 'handle' : undefined, text });
    }
    setBusy(false);
  }

  return (
    <View>
      <Field label="Seller name" error={err?.field === 'handle' ? err.text : ''}>
        <View style={[s.atRow, err?.field === 'handle' && s.bad]}>
          <Text style={s.at}>@</Text>
          <TextInput value={handle} onChangeText={t => setHandle(t.replace(/\s/g, '').toLowerCase())} placeholder="sofia.archive" placeholderTextColor={C.mut}
            autoCapitalize="none" autoCorrect={false} maxLength={25} style={s.atInput} accessibilityLabel="Seller name" />
        </View>
        <Small muted style={{ marginTop: 8 }}>Shoppers see it on your pieces. Letters, numbers, dots and underscores.</Small>
      </Field>
      <Field label="Country" error={err?.field === 'country' ? err.text : ''}>
        <View style={s.pills}>
          {COUNTRIES.map(([k, t]) => (
            <Pressable key={k} onPress={() => setWhere(k)} style={[s.pill, where === k && s.pillOn]} accessibilityRole="button" accessibilityState={{ selected: where === k }}>
              <Text style={[s.pillT, where === k && { color: C.white }]}>{t}</Text>
            </Pressable>
          ))}
        </View>
      </Field>
      <Field label="City (optional)">
        <TextInput value={city} onChangeText={setCity} placeholder="Amsterdam" placeholderTextColor={C.mut} maxLength={40} style={s.input} accessibilityLabel="City" />
      </Field>
      <Field label="About you (optional)">
        <TextInput value={about} onChangeText={setAbout} placeholder="What you collect, or why you're selling." placeholderTextColor={C.mut} maxLength={160} multiline
          style={[s.input, { minHeight: 90, textAlignVertical: 'top' }]} accessibilityLabel="About you" />
      </Field>
      <View style={s.note}><Small>Shoppers never see your email or full name.</Small></View>
      {err && !err.field ? <Body style={s.err}>{err.text}</Body> : null}
      <Button title={submit} busy={busy} onPress={save} style={{ marginTop: 18 }} />
    </View>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 26 }}>
      <Label style={{ marginBottom: 10 }}>{label}</Label>
      {children}
      {error ? (
        <View style={s.ferr}>
          <View style={s.ferrI}><Text style={s.ferrIT}>!</Text></View>
          <Text style={s.ferrT}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  mono: { backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  monoT: { fontFamily: F.medium, color: C.white, letterSpacing: -0.2 },
  steps: { flexDirection: 'row', gap: 8, marginTop: 18 },
  step: { flex: 1, borderTopWidth: 2, borderTopColor: C.line, paddingTop: 8 },
  stepOn: { borderTopColor: C.ink },
  stepN: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.12), color: C.mut },
  stepT: { marginTop: 2, fontFamily: F.regular, fontSize: 13, color: C.mut },
  stepTOn: { color: C.ink },
  as: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line },
  asK: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.mut },
  asV: { marginTop: 2, fontFamily: F.regular, fontSize: 15, color: C.ink },
  asP: { color: C.mut, fontSize: 13 },
  edit: { fontFamily: F.regular, fontSize: 14, color: C.ink, textDecorationLine: 'underline' },
  atRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.ink, paddingLeft: 14 },
  at: { fontFamily: F.regular, fontSize: 16, color: C.mut },
  atInput: { flex: 1, minWidth: 0, paddingHorizontal: 4, paddingVertical: 13, fontFamily: F.regular, fontSize: 16, color: C.ink },
  bad: { borderWidth: 2 },
  input: { borderWidth: 1, borderColor: C.ink, paddingHorizontal: 14, paddingVertical: 13, fontFamily: F.regular, fontSize: 16, color: C.ink },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { minHeight: 38, paddingHorizontal: 13, justifyContent: 'center', borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  pillOn: { backgroundColor: C.ink, borderColor: C.ink },
  pillT: { fontFamily: F.regular, fontSize: 13, color: C.ink },
  ferr: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  ferrI: { width: 18, height: 18, borderRadius: 9, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  ferrIT: { fontFamily: F.medium, fontSize: 11, color: C.white },
  ferrT: { flex: 1, fontFamily: F.regular, fontSize: 14, color: C.ink },
  note: { marginTop: 22, backgroundColor: C.soft, padding: 14 },
  err: { marginTop: 16, color: C.ink, backgroundColor: C.soft, padding: 12, fontSize: 14, lineHeight: 20 }
});
