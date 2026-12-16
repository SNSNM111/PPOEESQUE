import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, em } from '../../ui/theme';
import { useSession } from '../../lib/session';

const TITLES: Record<string, string> = { index: 'Find', saved: 'Saved', about: 'About', account: 'Account' };

/** The tab bar: words, not icons, in small spaced capitals, like the website's menu. */
function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { saved } = useSession();
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((r, i) => {
        const on = state.index === i;
        const title = TITLES[r.name] || r.name;
        return (
          <Pressable
            key={r.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => { if (!on) navigateToTab(r.key); }}
            style={s.item}
          >
            <Text style={[s.text, on && s.on]}>
              {title}{r.name === 'saved' && saved.size ? ` ${saved.size}` : ''}
            </Text>
            <View style={[s.line, on && { backgroundColor: C.ink }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={p => <Bar {...p} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Find' }} />
      <Tabs.Screen name="saved" options={{ title: 'Saved' }} />
      <Tabs.Screen name="about" options={{ title: 'About' }} />
      <Tabs.Screen name="account" options={{ title: 'Account' }} />
    </Tabs>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 4 },
  item: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: F.medium, fontSize: 10.5, letterSpacing: em(10.5, 0.16), textTransform: 'uppercase', color: C.mut },
  on: { color: C.ink },
  line: { marginTop: 6, width: 18, height: 1, backgroundColor: 'transparent' }
});
