import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from '../../ui/theme';
import { useSession } from '../../lib/session';
import { ForYouIcon, HeartIcon, ItemsIcon, PlusIcon, ProfileIcon, SnapIcon } from '../../ui/Icons';

const TABS: Record<string, { title: string; icon: (color: string, on: boolean) => React.ReactNode }> = {
  index: { title: 'Snapshot', icon: c => <SnapIcon color={c} /> },
  items: { title: 'Items', icon: c => <ItemsIcon color={c} /> },
  foryou: { title: 'For you', icon: (c, on) => <ForYouIcon color={c} on={on} /> },
  favourites: { title: 'Favourites', icon: (c, on) => <HeartIcon color={c} on={on} /> },
  profile: { title: 'Profile', icon: (c, on) => <ProfileIcon color={c} on={on} /> }
};

/** The tab bar, with the Sell button after Items: PPOEESQUE is a marketplace. */
function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { saved } = useSession();
  const tabs = state.routes.map((r, i) => {
    const on = state.index === i;
    const t = TABS[r.name] || { title: r.name, icon: () => null };
    const color = on ? C.ink : C.mut;
    return (
      <Pressable key={r.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.title}
        onPress={() => { if (!on) navigateToTab(r.key); }} style={s.item}>
        <View style={s.icon}>
          {t.icon(color, on)}
          {r.name === 'favourites' && saved.size ? <Text style={s.badge}>{saved.size > 99 ? '99' : saved.size}</Text> : null}
        </View>
        <Text style={[s.text, { color }]} numberOfLines={1}>{t.title}</Text>
      </Pressable>
    );
  });
  const sell = (
    <Pressable key="sell" accessibilityRole="button" accessibilityLabel="Sell a piece" onPress={() => router.push('/sell-item')} style={s.item}>
      <View style={s.plus}><PlusIcon /></View>
      <Text style={[s.text, { color: C.ink }]}>Sell</Text>
    </Pressable>
  );
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      {[...tabs.slice(0, 2), sell, ...tabs.slice(2)]}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={p => <Bar {...p} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Snapshot' }} />
      <Tabs.Screen name="items" options={{ title: 'Items' }} />
      <Tabs.Screen name="foryou" options={{ title: 'For you' }} />
      <Tabs.Screen name="favourites" options={{ title: 'Favourites' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 },
  item: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'flex-start', gap: 5 },
  icon: { width: 30, height: 26, alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: F.medium, fontSize: 10, letterSpacing: 0.1, color: C.mut },
  plus: { width: 30, height: 26, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, right: -4, minWidth: 15, height: 15, paddingHorizontal: 3, borderRadius: 8, overflow: 'hidden', backgroundColor: C.ink, color: C.white, fontFamily: F.medium, fontSize: 9, lineHeight: 15, textAlign: 'center' }
});
