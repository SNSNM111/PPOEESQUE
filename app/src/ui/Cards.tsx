import { useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { C, F, em } from './theme';
import { NATIVE, Press, web } from './Motion';
import { money, money0 } from '../lib/money';
import { openPage } from '../lib/open';
import type { Deal, Listing, Own } from '../lib/types';

// U+FE0E asks for the plain text heart, never a red emoji one.
const HEART_ON = '\u2665\uFE0E';
const HEART_OFF = '\u2661\uFE0E';

/** The heart on a card: it pops when you tap it. */
function SaveButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  const v = useRef(new Animated.Value(1)).current;
  const tap = () => {
    v.setValue(on ? 0.85 : 1.3);
    Animated.spring(v, { toValue: 1, useNativeDriver: NATIVE, speed: 14, bounciness: 14 }).start();
    onPress();
  };
  return (
    <Pressable onPress={tap} style={[s.save, web({ cursor: 'pointer' })]} accessibilityRole="button" accessibilityLabel={on ? 'Remove from favourites' : 'Save to favourites'} hitSlop={8}>
      <Animated.Text style={[s.heart, { transform: [{ scale: v }] }]}>{on ? HEART_ON : HEART_OFF}</Animated.Text>
    </Pressable>
  );
}

/** The designer's name leads, the way luxury shops list pieces; the title loses it if it starts with it. */
function split(designer: string | undefined, title: string) {
  const d = (designer || '').trim();
  if (!d) return { brand: '', name: title };
  const name = title.toLowerCase().startsWith(d.toLowerCase()) ? title.slice(d.length).replace(/^[\s\-–·|]+/, '') : title;
  return { brand: d, name: name || title };
}

export function DealCard({ d, width, saved, onSave, show, onOpen }: { d: Deal; width: number; saved: boolean; onSave: () => void; show: string; onOpen?: () => void }) {
  const open = () => { onOpen?.(); if (d.listing) router.push(`/item?id=${d.listing}`); else openPage(d.url); };
  const { brand, name } = split(d.designer, d.title);
  const meta = [d.sponsored ? 'Sponsored' : '', d.highStreet ? 'High street' : '', d.group === 'independent' && !d.partner ? 'Independent designer' : d.condition, d.source].filter(Boolean).join(' · ');
  return (
    <View style={{ width, marginBottom: 28 }}>
      <Press onPress={open} scale={0.975} accessibilityRole="link" accessibilityLabel={brand ? `${brand} ${name}` : name}>
        <View style={[s.pic, { height: width * 1.25 }]}>
          {d.image ? <Image source={{ uri: d.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={260} /> : null}
          {d.off && d.off > 0 ? <Text style={s.off}>-{d.off}%</Text> : null}
        </View>
      </Press>
      <SaveButton on={saved} onPress={onSave} />
      <Pressable onPress={open} style={web({ cursor: 'pointer' })}>
        {brand ? <Text style={s.brand} numberOfLines={1}>{brand}</Text> : null}
        <Text style={[s.title, !brand && { marginTop: 12 }]} numberOfLines={2}>{name}</Text>
      </Pressable>
      <Text style={s.price}>
        {d.sold ? <Text style={s.priceNow}>Sold out</Text> : d.now != null && d.now < d.price ? (
          <>
            <Text style={s.priceNow}>{money(d.now, d.currency)}</Text>
            {'  '}<Text style={s.was}>{money(d.price, d.currency)}</Text>
          </>
        ) : <Text style={s.priceNow}>{money(d.price, d.currency)}</Text>}
        {!d.sold && d.now == null && d.was ? <>{'  '}<Text style={s.was}>{money(d.was, d.currency)}</Text></> : null}
        {d.currency && d.currency !== show && d.approx ? <Text style={s.approx}>  ≈ {money0(d.approx, show)}</Text> : null}
      </Text>
      {meta ? <Text style={s.meta} numberOfLines={1}>{meta}</Text> : null}
      {d.why ? <Text style={s.why} numberOfLines={2}>{d.why}</Text> : null}
    </View>
  );
}

/** A piece a member is selling on PPOEESQUE. Opens its page in the app. */
export function ListingCard({ l, width, wanted }: { l: Listing; width: number; wanted?: boolean }) {
  const { brand, name } = split(l.designer, l.title);
  return (
    <Press style={{ width, marginBottom: 28 }} scale={0.975} onPress={() => router.push(`/item?id=${l.id}`)} accessibilityRole="link" accessibilityLabel={`${brand} ${name}`}>
      <View style={[s.pic, { height: width * 1.25 }]}>
        {l.photos[0] ? <Image source={{ uri: l.photos[0] }} style={StyleSheet.absoluteFill} contentFit="cover" transition={260} /> : null}
        {l.status === 'sold' ? <Text style={s.off}>Sold</Text> : wanted ? <Text style={[s.off, s.flag]}>You want this</Text> : null}
      </View>
      {brand ? <Text style={s.brand} numberOfLines={1}>{brand}</Text> : null}
      <Text style={[s.title, !brand && { marginTop: 12 }]} numberOfLines={2}>{name}</Text>
      <Text style={[s.price, s.priceNow]}>{money(l.price, l.currency || 'EUR')}</Text>
      {l.condLabel || l.size ? <Text style={s.meta} numberOfLines={1}>{[l.condLabel, l.size].filter(Boolean).join(' · ')}</Text> : null}
    </Press>
  );
}

export function OwnCard({ p, width }: { p: Own; width: number }) {
  return (
    <Press style={{ width, marginBottom: 28 }} scale={0.975} onPress={() => openPage(p.url)} accessibilityRole="link" accessibilityLabel={p.title}>
      <View style={[s.pic, { height: width * 1.25 }]}>
        {p.image ? <Image source={{ uri: p.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={260} /> : null}
      </View>
      {p.vendor ? <Text style={s.brand} numberOfLines={1}>{p.vendor}</Text> : null}
      <Text style={[s.title, !p.vendor && { marginTop: 12 }]} numberOfLines={2}>{p.title}</Text>
      {p.price != null ? <Text style={[s.price, s.priceNow]}>{money(p.price, p.currency || 'EUR')}</Text> : null}
    </Press>
  );
}

export function MoreCard({ n, width }: { n: number; width: number }) {
  return (
    <View style={[s.pic, s.more, { width, height: width * 1.25, marginBottom: 28 }]}>
      <Text style={s.moreN}>+{n} more</Text>
      <Text style={s.meta}>listings for members</Text>
    </View>
  );
}

const s = StyleSheet.create({
  pic: { backgroundColor: C.soft, overflow: 'hidden' },
  off: { position: 'absolute', top: 10, left: 10, backgroundColor: C.ink, color: C.white, fontFamily: F.medium, fontSize: 9.5, letterSpacing: em(9.5, 0.08), paddingHorizontal: 7, paddingVertical: 4, overflow: 'hidden' },
  flag: { backgroundColor: C.white, color: C.ink },
  save: { position: 'absolute', top: 8, right: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center' },
  heart: { fontSize: 17, lineHeight: 20, color: C.ink, textAlign: 'center' },
  brand: { marginTop: 12, fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.ink },
  title: { marginTop: 4, fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: '#3d3d3d' },
  price: { marginTop: 6, fontFamily: F.regular, fontSize: 13, color: C.ink },
  priceNow: { fontFamily: F.medium },
  was: { color: C.mut, textDecorationLine: 'line-through' },
  approx: { color: C.mut },
  meta: { marginTop: 7, fontFamily: F.medium, fontSize: 9, letterSpacing: em(9, 0.12), textTransform: 'uppercase', color: '#959595' },
  why: { marginTop: 5, fontFamily: F.regular, fontSize: 12, lineHeight: 16, color: C.mut },
  more: { alignItems: 'center', justifyContent: 'center' },
  moreN: { fontFamily: F.regular, fontSize: 22, letterSpacing: em(22, -0.02), color: C.ink }
});
