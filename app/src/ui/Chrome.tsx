import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, GUTTER, MAX, em } from './theme';
import { Appear, NATIVE, Press, web } from './Motion';
import { useSession } from '../lib/session';

/** The PPOEESQUE logo: Geist Regular, letter-spaced 0.3em, the same as the website's logo. */
export function Logo({ size = 15, color = C.ink, style }: { size?: number; color?: string; style?: object }) {
  return (
    <Text accessibilityRole="header" accessibilityLabel="PPOEESQUE"
      style={[s.logoText, { fontSize: size, letterSpacing: em(size, 0.3), paddingLeft: em(size, 0.3), color }, style]}>PPOEESQUE</Text>
  );
}

/**
 * The top bar: the spaced PPOEESQUE wordmark, or a screen's title. Given the page's scroll position,
 * the title and the hairline under the bar fade in once the big title on the page scrolls away.
 */
export function TopBar({ left, right, title, modal, scrollY }: { left?: React.ReactNode; right?: React.ReactNode; title?: string; modal?: boolean; scrollY?: Animated.Value }) {
  const insets = useSafeAreaInsets();
  const fade = scrollY ? scrollY.interpolate({ inputRange: [28, 64], outputRange: [0, 1], extrapolate: 'clamp' }) : 1;
  return (
    <View style={[s.bar, { paddingTop: modal ? 0 : insets.top }]}>
      <View style={s.barIn}>
        <View style={s.side}>{left}</View>
        {title ? (
          <Animated.Text style={[s.title, { opacity: fade }]} numberOfLines={1} accessibilityRole="header">{title}</Animated.Text>
        ) : <Logo style={s.logo} />}
        <View style={[s.side, { alignItems: 'flex-end' }]}>{right}</View>
      </View>
      <Animated.View style={[s.hair, { opacity: fade }]} />
    </View>
  );
}

/** A small word in the top bar: Back, Close, Done. */
export function BarButton({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={12} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center' }, pressed && { opacity: 0.5 }, web({ cursor: 'pointer' })]}>
      <Text style={s.barBtn}>{title}</Text>
    </Pressable>
  );
}

/** The big title at the top of a page, with an optional small label above it. */
export function LargeTitle({ title, kicker, children }: { title: string; kicker?: string; children?: React.ReactNode }) {
  return (
    <View style={s.large}>
      {kicker ? <Text style={s.kicker}>{kicker}</Text> : null}
      <Text style={s.largeT} accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}

/**
 * A numbered part of a page, as on the Items screen: "01", a thin line, then the part's name.
 * The same everywhere, so every screen reads the same way.
 */
export function NumTitle({ n, title, style }: { n: number; title: string; style?: object }) {
  return (
    <View style={style}>
      <View style={s.numRow}>
        <Text style={s.num}>{String(n).padStart(2, '0')}</Text>
        <View style={s.numLine} />
      </View>
      <Text style={s.numT} accessibilityRole="header">{title}</Text>
    </View>
  );
}

/** Tracks how far a page has scrolled, for the top bar's fading title. */
export function useScrollY() {
  const y = useRef(new Animated.Value(0)).current;
  const onScroll = (listener?: ScrollViewProps['onScroll']) =>
    Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: NATIVE, listener: listener as never });
  return { y, onScroll };
}

type PageProps = ScrollViewProps & {
  children: React.ReactNode;
  contentStyle?: object;
  bar?: React.ReactNode;
  /** A big title at the top of the page; it moves into the top bar on scroll. */
  large?: string;
  kicker?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
};

/** A page: top bar, then scrolling content kept to a readable width, easing in when it opens. */
export function Page({ children, contentStyle, bar, large, kicker, left, right, onScroll, ...p }: PageProps) {
  const { y, onScroll: track } = useScrollY();
  return (
    <View style={s.page}>
      {bar ?? <TopBar title={large} left={left} right={right} scrollY={large ? y : undefined} />}
      <Animated.ScrollView {...p} onScroll={track(onScroll)} scrollEventThrottle={16}
        contentContainerStyle={[s.content, contentStyle]} keyboardShouldPersistTaps="handled">
        <Appear rise={8} duration={320} style={s.inner}>
          {large ? <LargeTitle title={large} kicker={kicker} /> : null}
          {children}
        </Appear>
      </Animated.ScrollView>
      <Toast />
    </View>
  );
}

/** The short black message at the bottom: it rises in, then slips away. */
export function Toast({ bottom }: { bottom?: number }) {
  const { toast } = useSession();
  const [text, setText] = useState(toast);
  const v = useRef(new Animated.Value(toast ? 1 : 0)).current;
  useEffect(() => {
    if (toast) setText(toast);
    Animated.spring(v, { toValue: toast ? 1 : 0, useNativeDriver: NATIVE, speed: 16, bounciness: toast ? 5 : 0 }).start();
  }, [toast, v]);
  if (!text) return null;
  return (
    <Animated.View pointerEvents="none" style={[s.toastWrap, bottom != null && { bottom }, {
      opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }]
    }]}>
      <Text style={s.toast}>{text}</Text>
    </Animated.View>
  );
}

export function Rule({ strong }: { strong?: boolean }) {
  return <View style={{ height: strong ? 1 : StyleSheet.hairlineWidth, backgroundColor: strong ? C.ink : C.line }} />;
}

export function Chip({ title, on, onPress }: { title: string; on?: boolean; onPress: () => void }) {
  return (
    <Press accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress} scale={0.95} style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipText, on && { color: C.white }]}>{title}</Text>
    </Press>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  bar: { backgroundColor: C.white, zIndex: 2 },
  barIn: { height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: GUTTER },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: '#d6d6d6' },
  side: { width: 64 },
  logoText: { fontFamily: F.regular, textTransform: 'uppercase' },
  logo: { flex: 1, textAlign: 'center' },
  title: { flex: 1, textAlign: 'center', fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.2), textTransform: 'uppercase', color: C.ink },
  barBtn: { fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.14), textTransform: 'uppercase', color: C.ink },
  content: { paddingBottom: 56 },
  inner: { width: '100%', maxWidth: MAX, alignSelf: 'center' },
  large: { paddingHorizontal: GUTTER, paddingTop: 6, paddingBottom: 4 },
  kicker: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.18), textTransform: 'uppercase', color: C.mut, marginBottom: 8 },
  largeT: { fontFamily: F.regular, fontSize: 40, lineHeight: 42, letterSpacing: em(40, -0.05), color: C.ink },
  numRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  num: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.16), color: C.ink },
  numLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: '#cfcfcf' },
  numT: { marginTop: 12, fontFamily: F.regular, fontSize: 24, lineHeight: 27, letterSpacing: em(24, -0.035), color: C.ink },
  toastWrap: { position: 'absolute', left: GUTTER, right: GUTTER, bottom: 24, alignItems: 'center' },
  toast: { maxWidth: 360, backgroundColor: C.ink, color: C.white, fontFamily: F.regular, fontSize: 13, lineHeight: 18, textAlign: 'center', paddingHorizontal: 18, paddingVertical: 13, overflow: 'hidden' },
  chip: { minHeight: 36, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1, borderColor: C.line, marginRight: 8, marginBottom: 8 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.ink }
});
