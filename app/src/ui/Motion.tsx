import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { C, F, GUTTER, em } from './theme';

// Small pieces of motion that make the app feel finished: a soft press, content that eases in,
// grey placeholders that breathe while pieces load, and tabs with a sliding underline.

/** The native driver runs animations off the main thread on phones; the web build animates in the browser. */
export const NATIVE = Platform.OS !== 'web';

/** Web-only style properties, such as scroll snapping. Ignored on phones. */
export const web = (style: Record<string, unknown>): ViewStyle => (Platform.OS === 'web' ? (style as ViewStyle) : {});

const APress = Animated.createAnimatedComponent(Pressable);

/** A Pressable that sinks a little under the finger and springs back. */
export function Press({ style, scale = 0.97, onPressIn, onPressOut, children, ...p }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; scale?: number; children?: React.ReactNode }) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (x: number) => Animated.spring(v, { toValue: x, useNativeDriver: NATIVE, speed: 50, bounciness: x === 1 ? 6 : 0 }).start();
  return (
    <APress
      {...p}
      onPressIn={e => { to(scale); onPressIn?.(e); }}
      onPressOut={e => { to(1); onPressOut?.(e); }}
      style={[style, { transform: [{ scale: v }] }, web({ cursor: p.disabled ? 'default' : 'pointer', userSelect: 'none' })]}
    >
      {children}
    </APress>
  );
}

/** Content that fades and rises into place, optionally a moment after the content above it. */
export function Appear({ delay = 0, rise = 14, duration = 460, style, children }: { delay?: number; rise?: number; duration?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration, delay: Math.min(delay, 600), easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  }, [v, delay, duration]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** One breathing value shared by every placeholder on a screen, so they pulse together. */
function usePulse() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE })
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] });
}

/** A grey card-shaped placeholder: the picture, then two short lines for the name and price. */
export function CardGhost({ width }: { width: number }) {
  const o = usePulse();
  return (
    <Animated.View style={{ width, marginBottom: 24, opacity: o }}>
      <View style={{ width, height: width * 1.25, backgroundColor: C.soft }} />
      <View style={{ width: width * 0.4, height: 9, marginTop: 12, backgroundColor: C.soft }} />
      <View style={{ width: width * 0.8, height: 11, marginTop: 8, backgroundColor: C.soft }} />
      <View style={{ width: width * 0.3, height: 11, marginTop: 8, backgroundColor: C.soft }} />
    </Animated.View>
  );
}

type Tab = { key: string; title: string };

/** Text tabs with a thin black underline that slides to the one you pick. Scrolls sideways when there are many. */
export function UnderlineTabs({ tabs, value, onChange }: { tabs: Tab[]; value: string; onChange: (k: string) => void }) {
  const spots = useRef<Record<string, { x: number; w: number }>>({});
  const x = useRef(new Animated.Value(0)).current;
  const w = useRef(new Animated.Value(0)).current;
  const [ready, setReady] = useState(false);
  const move = (k: string, animate: boolean) => {
    const s = spots.current[k];
    if (!s) return;
    if (!animate) { x.setValue(s.x); w.setValue(s.w); setReady(true); return; }
    Animated.parallel([
      Animated.spring(x, { toValue: s.x, useNativeDriver: false, speed: 22, bounciness: 4 }),
      Animated.spring(w, { toValue: s.w, useNativeDriver: false, speed: 22, bounciness: 4 })
    ]).start();
  };
  useEffect(() => { move(value, ready); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const onLayout = (k: string) => (e: LayoutChangeEvent) => {
    spots.current[k] = { x: e.nativeEvent.layout.x + 10, w: Math.max(0, e.nativeEvent.layout.width - 20) };
    if (k === value) move(k, false);
  };
  return (
    <View style={t.wrap}>
      <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={t.row} accessibilityRole="tablist">
        {tabs.map(tab => {
          const on = tab.key === value;
          return (
            <Pressable key={tab.key} onLayout={onLayout(tab.key)} onPress={() => onChange(tab.key)} style={[t.tab, web({ cursor: 'pointer', userSelect: 'none' })]}
              accessibilityRole="tab" accessibilityState={{ selected: on }} hitSlop={{ top: 6, bottom: 6 }}>
              <Text style={[t.text, on && { color: C.ink }]}>{tab.title}</Text>
            </Pressable>
          );
        })}
        <Animated.View pointerEvents="none" style={[t.line, { left: x, width: w, opacity: ready ? 1 : 0 }]} />
      </Animated.ScrollView>
    </View>
  );
}

const t = StyleSheet.create({
  wrap: { backgroundColor: C.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  row: { paddingHorizontal: GUTTER - 10, alignItems: 'stretch' },
  tab: { paddingHorizontal: 10, paddingTop: 14, paddingBottom: 13 },
  text: { fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.14), textTransform: 'uppercase', color: '#9b9b9b' },
  line: { position: 'absolute', bottom: 0, height: 1.5, backgroundColor: C.ink }
});

/**
 * A screen opening on the web build, where the browser has no screen transitions of its own: pages slide
 * in from the right, and sheets (sell, taste) rise from the bottom. Phones use their own native transitions.
 */
export function ScreenIn({ sheet, children }: { sheet?: boolean; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: sheet ? 320 : 260, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  }, [v, sheet]);
  const move = v.interpolate({ inputRange: [0, 1], outputRange: [sheet ? 48 : 28, 0] });
  const fade = v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  return (
    <Animated.View style={{ flex: 1, opacity: fade, transform: [sheet ? { translateY: move } : { translateX: move }] }}>
      {children}
    </Animated.View>
  );
}
