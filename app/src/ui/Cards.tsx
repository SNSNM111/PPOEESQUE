import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { C, F, em } from './theme';
import { money, money0 } from '../lib/money';
import { openPage } from '../lib/open';
import type { Deal, Own } from '../lib/types';

function Heart({ on }: { on: boolean }) {
  // A simple heart drawn from two rotated squares and a circle-free shape keeps it dependency-free.
  return <Text style={[s.heart, on && { color: C.ink }]}>{on ? '♥' : '♡'}</Text>;
}

export function DealCard({ d, width, saved, onSave, show, onOpen }: { d: Deal; width: number; saved: boolean; onSave: () => void; show: string; onOpen?: () => void }) {
  const open = () => { onOpen?.(); openPage(d.url); };
  // Trending pieces and picks carry the designer apart from the title.
  const title = d.designer && !d.title.toLowerCase().includes(d.designer.toLowerCase()) ? `${d.designer} ${d.title}` : d.title;
  const meta = [d.sponsored ? 'Sponsored' : '', d.highStreet ? 'High street' : '', d.group === 'independent' && !d.partner ? 'Independent designer' : d.condition, d.source].filter(Boolean).join(' · ');
  return (
    <View style={{ width, marginBottom: 24 }}>
      <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={title}>
        <View style={[s.pic, { height: width * 1.25 }]}>
          {d.image ? <Image source={{ uri: d.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}
          {d.off && d.off > 0 ? <Text style={s.off}>-{d.off}%</Text> : null}
        </View>
      </Pressable>
      <Pressable onPress={onSave} style={s.save} accessibilityRole="button" accessibilityLabel={saved ? 'Remove from saved' : 'Save'} hitSlop={8}>
        <Heart on={saved} />
      </Pressable>
      {meta ? <Text style={s.meta} numberOfLines={1}>{meta}</Text> : null}
      <Pressable onPress={open}>
        <Text style={s.title} numberOfLines={2}>{title}</Text>
      </Pressable>
      <Text style={s.price}>
        <Text style={s.priceNow}>{money(d.price, d.currency)}</Text>
        {d.was ? <Text style={s.was}>  {money(d.was, d.currency)}</Text> : null}
        {d.currency && d.currency !== show && d.approx ? <Text style={s.approx}>  ≈ {money0(d.approx, show)}</Text> : null}
      </Text>
      {d.why ? <Text style={s.why} numberOfLines={2}>{d.why}</Text> : null}
    </View>
  );
}

export function OwnCard({ p, width }: { p: Own; width: number }) {
  return (
    <Pressable style={{ width, marginBottom: 24 }} onPress={() => openPage(p.url)} accessibilityRole="link" accessibilityLabel={p.title}>
      <View style={[s.pic, { height: width * 1.25 }]}>
        {p.image ? <Image source={{ uri: p.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}
      </View>
      {p.vendor ? <Text style={s.meta} numberOfLines={1}>{p.vendor}</Text> : null}
      <Text style={s.title} numberOfLines={2}>{p.title}</Text>
      {p.price != null ? <Text style={[s.price, s.priceNow]}>{money(p.price, p.currency || 'EUR')}</Text> : null}
    </Pressable>
  );
}

export function MoreCard({ n, width }: { n: number; width: number }) {
  return (
    <View style={[s.pic, s.more, { width, height: width * 1.25, marginBottom: 24 }]}>
      <Text style={s.moreN}>+{n} more</Text>
      <Text style={s.meta}>listings for members</Text>
    </View>
  );
}

const s = StyleSheet.create({
  pic: { backgroundColor: C.soft, overflow: 'hidden' },
  off: { position: 'absolute', top: 8, left: 8, backgroundColor: C.ink, color: C.white, fontFamily: F.medium, fontSize: 10, paddingHorizontal: 6, paddingVertical: 3 },
  save: { position: 'absolute', top: 8, right: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  heart: { fontSize: 18, lineHeight: 20, color: C.ink },
  meta: { marginTop: 10, fontFamily: F.medium, fontSize: 9, letterSpacing: em(9, 0.14), textTransform: 'uppercase', color: C.mut },
  title: { marginTop: 4, fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: C.ink },
  price: { marginTop: 4, fontFamily: F.regular, fontSize: 13, color: C.ink },
  priceNow: { fontFamily: F.medium },
  was: { color: C.mut, textDecorationLine: 'line-through' },
  approx: { color: C.mut },
  why: { marginTop: 4, fontFamily: F.regular, fontSize: 12, lineHeight: 16, color: C.mut },
  more: { alignItems: 'center', justifyContent: 'center' },
  moreN: { fontFamily: F.regular, fontSize: 22, letterSpacing: em(22, -0.02), color: C.ink }
});
