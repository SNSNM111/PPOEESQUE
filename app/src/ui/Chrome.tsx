import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, GUTTER, MAX, em } from './theme';
import { useSession } from '../lib/session';

/** The top bar: the spaced PPOEESQUE wordmark, like the website's header. */
export function TopBar({ right }: { right?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingTop: insets.top }]}>
      <View style={s.barIn}>
        <View style={s.side} />
        <Text style={s.logo} accessibilityRole="header">PPOEESQUE</Text>
        <View style={[s.side, { alignItems: 'flex-end' }]}>{right}</View>
      </View>
    </View>
  );
}

/** A page: top bar, then scrolling content kept to a readable width. */
export function Page({ children, contentStyle, ...p }: ScrollViewProps & { children: React.ReactNode; contentStyle?: object }) {
  return (
    <View style={s.page}>
      <TopBar />
      <ScrollView {...p} contentContainerStyle={[s.content, contentStyle]} keyboardShouldPersistTaps="handled">
        <View style={s.inner}>{children}</View>
      </ScrollView>
      <Toast />
    </View>
  );
}

export function Toast() {
  const { toast } = useSession();
  if (!toast) return null;
  return (
    <View pointerEvents="none" style={s.toastWrap}>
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
  logo: { flex: 1, textAlign: 'center', fontFamily: F.regular, fontSize: 15, letterSpacing: em(15, 0.3), color: C.ink, paddingLeft: em(15, 0.3) },
  content: { paddingBottom: 48 },
  inner: { width: '100%', maxWidth: MAX, alignSelf: 'center' },
  toastWrap: { position: 'absolute', left: 0, right: 0, bottom: 24, alignItems: 'center' },
  toast: { backgroundColor: C.ink, color: C.white, fontFamily: F.regular, fontSize: 13, paddingHorizontal: 16, paddingVertical: 11, overflow: 'hidden' },
  chip: { minHeight: 36, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1, borderColor: C.line, marginRight: 8, marginBottom: 8 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.ink }
});
