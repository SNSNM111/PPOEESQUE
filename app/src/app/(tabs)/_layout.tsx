import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, em } from '../../ui/theme';
import { NATIVE, Press } from '../../ui/Motion';
import { HangerIcon, ItemsIcon, PlusIcon, ProfileIcon, SnapIcon } from '../../ui/Icons';

const TABS: Record<string, { title: string; icon: (color: string, on: boolean) => React.ReactNode }> = {
  index: { title: 'Snapshot', icon: c => <SnapIcon color={c} /> },
  items: { title: 'Items', icon: c => <ItemsIcon color={c} /> },
  preloved: { title: 'Pre-loved', icon: c => <HangerIcon color={c} /> },
  profile: { title: 'Profile', icon: (c, on) => <ProfileIcon color={c} on={on} /> }
};

// Where each tab sits in the bar: the Sell button takes the middle place.
const SLOT: Record<string, number> = { index: 0, items: 1, preloved: 3, profile: 4 };
const SLOTS = 5;
const MARK = 18;

/** The tab bar: four tabs around a black Sell button, and a short line that slides to the open tab. */
function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const active = state.routes[state.index]?.name;
  const slot = SLOT[active] ?? 0;
  const first = useRef(true);
  useEffect(() => {
    if (!w) return;
    const to = (w / SLOTS) * slot + (w / SLOTS - MARK) / 2;
    if (first.current) { x.setValue(to); first.current = false; return; }
    Animated.spring(x, { toValue: to, useNativeDriver: NATIVE, speed: 18, bounciness: 6 }).start();
  }, [w, slot, x]);

  const tabs = state.routes.map((r, i) => {
    const on = state.index === i;
    const t = TABS[r.name] || { title: r.name, icon: () => null };
    const color = on ? C.ink : '#a3a3a3';
    return (
      <Press key={r.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.title} scale={0.88}
        onPress={() => { if (!on) navigateToTab(r.key); }} style={s.item}>
        <View style={s.icon}>{t.icon(color, on)}</View>
        <Text style={[s.text, { color }]} numberOfLines={1}>{t.title}</Text>
      </Press>
    );
  });
  const sell = (
    <Press key="sell" accessibilityRole="button" accessibilityLabel="Sell a piece" scale={0.88} onPress={() => router.push('/sell-item')} style={s.item}>
      <View style={s.plus}><PlusIcon size={14} /></View>
      <Text style={[s.text, { color: C.ink }]}>Sell</Text>
    </Press>
  );
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} onLayout={e => setW(e.nativeEvent.layout.width)}>
      {w ? <Animated.View pointerEvents="none" style={[s.mark, { transform: [{ translateX: x }] }]} /> : null}
      <View style={s.row}>{[...tabs.slice(0, 2), sell, ...tabs.slice(2)]}</View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={p => <Bar {...p} />} screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Tabs.Screen name="index" options={{ title: 'Snapshot' }} />
      <Tabs.Screen name="items" options={{ title: 'Items' }} />
      <Tabs.Screen name="preloved" options={{ title: 'Pre-loved' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: C.white, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#d6d6d6' },
  row: { flexDirection: 'row', paddingTop: 9 },
  mark: { position: 'absolute', top: -StyleSheet.hairlineWidth, left: 0, width: MARK, height: 2, backgroundColor: C.ink },
  item: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'flex-start', gap: 5 },
  icon: { width: 30, height: 24, alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: F.medium, fontSize: 9.5, letterSpacing: em(9.5, 0.06), color: C.mut },
  plus: { width: 40, height: 24, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }
});
