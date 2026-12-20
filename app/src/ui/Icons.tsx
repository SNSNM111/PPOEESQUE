import { StyleSheet, Text, View } from 'react-native';
import { C } from './theme';

// The tab bar's icons, drawn with plain lines so they match the website's thin black lines.

type P = { color?: string; size?: number };

/** A viewfinder, like the corners around the website's upload box. */
export function SnapIcon({ color = C.ink, size = 22 }: P) {
  const c = { position: 'absolute' as const, width: size * 0.34, height: size * 0.34, borderColor: color };
  return (
    <View style={{ width: size, height: size }}>
      <View style={[c, { top: 0, left: 0, borderTopWidth: 1.5, borderLeftWidth: 1.5 }]} />
      <View style={[c, { top: 0, right: 0, borderTopWidth: 1.5, borderRightWidth: 1.5 }]} />
      <View style={[c, { bottom: 0, left: 0, borderBottomWidth: 1.5, borderLeftWidth: 1.5 }]} />
      <View style={[c, { bottom: 0, right: 0, borderBottomWidth: 1.5, borderRightWidth: 1.5 }]} />
      <View style={{ position: 'absolute', top: size / 2 - 3.5, left: size / 2 - 3.5, width: 7, height: 7, borderRadius: 3.5, borderWidth: 1.5, borderColor: color }} />
    </View>
  );
}

/** Four squares: items. */
export function ItemsIcon({ color = C.ink, size = 22 }: P) {
  const sq = { width: size * 0.4, height: size * 0.4, borderWidth: 1.5, borderColor: color };
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignContent: 'space-between', padding: 1 }}>
      <View style={sq} /><View style={sq} /><View style={sq} /><View style={sq} />
    </View>
  );
}

export function ForYouIcon({ color = C.ink, size = 22, on }: P & { on?: boolean }) {
  return <Text style={[s.glyph, { color, fontSize: size * 0.92, lineHeight: size }]}>{on ? '✦' : '✧'}</Text>;
}

export function HeartIcon({ color = C.ink, size = 22, on }: P & { on?: boolean }) {
  return <Text style={[s.glyph, { color, fontSize: size, lineHeight: size + 2 }]}>{on ? '\u2665\uFE0E' : '\u2661\uFE0E'}</Text>;
}

/** A head and shoulders. */
export function ProfileIcon({ color = C.ink, size = 22, on }: P & { on?: boolean }) {
  const head = size * 0.42;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ width: head, height: head, borderRadius: head / 2, borderWidth: 1.5, borderColor: color, backgroundColor: on ? color : 'transparent' }} />
      <View style={{ width: size * 0.82, height: size * 0.4, borderTopLeftRadius: size * 0.41, borderTopRightRadius: size * 0.41, borderWidth: 1.5, borderBottomWidth: 0, borderColor: color, backgroundColor: on ? color : 'transparent' }} />
    </View>
  );
}

/** A coat hanger: pre-loved pieces from members' wardrobes. */
export function HangerIcon({ color = C.ink, size = 22 }: P) {
  const sw = 1.5;
  const hook = size * 0.3;
  const hookTop = size * 0.02;
  const apexY = size * 0.42, baseY = size * 0.86;
  const half = size / 2 - sw / 2;
  const L = Math.hypot(half, baseY - apexY);
  const ang = (Math.atan2(baseY - apexY, half) * 180) / Math.PI;
  const line = { position: 'absolute' as const, height: sw, width: L, backgroundColor: color, top: (apexY + baseY) / 2 - sw / 2 };
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', top: hookTop, left: size / 2 - hook / 2, width: hook, height: hook, borderRadius: hook, borderWidth: sw, borderColor: color, borderLeftColor: 'transparent', transform: [{ rotate: '-45deg' }] }} />
      <View style={{ position: 'absolute', top: hookTop + hook - sw, left: size / 2 - sw / 2, width: sw, height: apexY - (hookTop + hook - sw) + sw / 2, backgroundColor: color }} />
      <View style={[line, { left: size / 4 + sw / 4 - L / 2, transform: [{ rotate: `-${ang}deg` }] }]} />
      <View style={[line, { left: (size * 3) / 4 - sw / 4 - L / 2, transform: [{ rotate: `${ang}deg` }] }]} />
      <View style={{ position: 'absolute', top: baseY - sw / 2, left: 0, width: size, height: sw, backgroundColor: color }} />
    </View>
  );
}

/** The plus on the Sell button. */
export function PlusIcon({ color = C.white, size = 16 }: P) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: size, height: 1.5, backgroundColor: color }} />
      <View style={{ position: 'absolute', width: 1.5, height: size, backgroundColor: color }} />
    </View>
  );
}

/** A picture: a frame with a sun and a hill. */
export function PhotosIcon({ color = C.white, size = 24 }: P) {
  return (
    <View style={{ width: size, height: size * 0.82, borderWidth: 1.5, borderColor: color, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', top: size * 0.14, right: size * 0.16, width: size * 0.18, height: size * 0.18, borderRadius: size, borderWidth: 1.5, borderColor: color }} />
      <View style={{ position: 'absolute', bottom: -size * 0.28, left: -size * 0.05, width: size * 0.7, height: size * 0.6, borderWidth: 1.5, borderColor: color, transform: [{ rotate: '45deg' }] }} />
    </View>
  );
}

const s = StyleSheet.create({ glyph: { textAlign: 'center', includeFontPadding: false } });

/** A chain link: paste a link. */
export function LinkIcon({ color = C.white, size = 16 }: P) {
  const w = size * 0.62, h = size * 0.36;
  const link = { position: 'absolute' as const, top: (size - h) / 2, width: w, height: h, borderRadius: h / 2, borderWidth: 1.5, borderColor: color };
  return (
    <View style={{ width: size, height: size, transform: [{ rotate: '-45deg' }] }}>
      <View style={[link, { left: 0 }]} />
      <View style={[link, { right: 0 }]} />
    </View>
  );
}

/** A small padlock: something only you see. */
export function LockIcon({ color = C.ink, size = 14 }: P) {
  const w = size * 0.72, arc = size * 0.46;
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }}>
      <View style={{ width: arc, height: size * 0.42, borderWidth: 1.2, borderBottomWidth: 0, borderColor: color, borderTopLeftRadius: arc / 2, borderTopRightRadius: arc / 2 }} />
      <View style={{ width: w, height: size * 0.5, borderWidth: 1.2, borderColor: color, borderRadius: 1.5 }} />
    </View>
  );
}
