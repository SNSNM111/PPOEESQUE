import { Text, type TextProps, StyleSheet } from 'react-native';
import { C, F, em } from './theme';

type P = TextProps & { muted?: boolean; light?: boolean };

/** Small spaced capitals, like the website's labels. */
export function Label({ style, muted, light, ...p }: P) {
  return <Text {...p} style={[s.label, muted && { color: C.mut }, light && { color: C.white }, style]} />;
}

/** The big headline type. */
export function Title({ style, light, size = 44, ...p }: P & { size?: number }) {
  return <Text {...p} style={[s.title, { fontSize: size, lineHeight: size * 0.98, letterSpacing: em(size, -0.045) }, light && { color: C.white }, style]} />;
}

/** Medium-size heading, like a card title or a step. */
export function Heading({ style, light, ...p }: P) {
  return <Text {...p} style={[s.heading, light && { color: C.white }, style]} />;
}

export function Body({ style, muted, light, ...p }: P) {
  return <Text {...p} style={[s.body, muted && { color: C.mut }, light && { color: C.white }, style]} />;
}

export function Small({ style, muted, ...p }: P) {
  return <Text {...p} style={[s.small, muted && { color: C.mut }, style]} />;
}

const s = StyleSheet.create({
  label: { fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.16), textTransform: 'uppercase', color: C.ink },
  title: { fontFamily: F.regular, color: C.ink },
  heading: { fontFamily: F.regular, fontSize: 21, lineHeight: 26, letterSpacing: em(21, -0.02), color: C.ink },
  body: { fontFamily: F.regular, fontSize: 15, lineHeight: 23, color: C.ink },
  small: { fontFamily: F.regular, fontSize: 12, lineHeight: 17, color: C.ink }
});
