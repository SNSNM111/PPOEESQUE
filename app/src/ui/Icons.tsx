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
  return <Text style={[s.glyph, { color, fontSize: size, lineHeight: size + 2 }]}>{on ? '♥' : '♡'}</Text>;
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
