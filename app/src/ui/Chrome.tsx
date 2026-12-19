import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, GUTTER, MAX, em } from './theme';
import { useSession } from '../lib/session';

/** The PPOEESQUE logo: Geist Regular, letter-spaced 0.3em, the same as the website's logo. */
export function Logo({ size = 15, color = C.ink, style }: { size?: number; color?: string; style?: object }) {
  return (
    <Text accessibilityRole="header" accessibilityLabel="PPOEESQUE"
      style={[s.logoText, { fontSize: size, letterSpacing: em(size, 0.3), paddingLeft: em(size, 0.3), color }, style]}>PPOEESQUE</Text>
  );
}

/** The top bar: the spaced PPOEESQUE wordmark, like the website's header, or a screen's title. */
export function TopBar({ left, right, title, modal }: { left?: React.ReactNode; right?: React.ReactNode; title?: string; modal?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingTop: modal ? 0 : insets.top }]}>
      <View style={s.barIn}>
        <View style={s.side}>{left}</View>
        {title ? <Text style={s.title} numberOfLines={1} accessibilityRole="header">{title}</Text> : <Logo style={s.logo} />}
        <View style={[s.side, { alignItems: 'flex-end' }]}>{right}</View>
      </View>
    </View>
  );
}

/** A small word in the top bar: Back, Close, Done. */
export function BarButton({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={12} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={s.barBtn}>{title}</Text>
    </Pressable>
  );
}

/** A page: top bar, then scrolling content kept to a readable width. */
export function Page({ children, contentStyle, bar, ...p }: ScrollViewProps & { children: React.ReactNode; contentStyle?: object; bar?: React.ReactNode }) {
  return (
    <View style={s.page}>
      {bar ?? <TopBar />}
      <ScrollView {...p} contentContainerStyle={[s.content, contentStyle]} keyboardShouldPersistTaps="handled">
        <View style={s.inner}>{children}</View>
      </ScrollView>
      <Toast />
    </View>
  );
}

export function Toast({ bottom }: { bottom?: number }) {
  const { toast } = useSession();
  if (!toast) return null;
  return (
    <View pointerEvents="none" style={[s.toastWrap, bottom != null && { bottom }]}>
      <Text style={s.toast}>{toast}</Text>
    </View>
  );
}

export function Rule({ strong }: { strong?: boolean }) {
  return <View style={{ height: 1, backgroundColor: strong ? C.ink : C.line }} />;
}

export function Chip({ title, on, onPress }: { title: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress} style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipText, on && { color: C.white }]}>{title}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  bar: { backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.line },
  barIn: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: GUTTER },
  side: { width: 64 },
  logoText: { fontFamily: F.regular, textTransform: 'uppercase' },
  logo: { flex: 1, textAlign: 'center' },
  title: { flex: 1, textAlign: 'center', fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.2), textTransform: 'uppercase', color: C.ink },
  barBtn: { fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.14), textTransform: 'uppercase', color: C.ink },
  content: { paddingBottom: 48 },
  inner: { width: '100%', maxWidth: MAX, alignSelf: 'center' },
  toastWrap: { position: 'absolute', left: 0, right: 0, bottom: 24, alignItems: 'center' },
  toast: { backgroundColor: C.ink, color: C.white, fontFamily: F.regular, fontSize: 13, paddingHorizontal: 16, paddingVertical: 11, overflow: 'hidden' },
  chip: { minHeight: 36, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1, borderColor: C.line, marginRight: 8, marginBottom: 8 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.ink }
});
