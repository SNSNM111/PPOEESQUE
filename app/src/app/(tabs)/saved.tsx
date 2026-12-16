import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Page } from '../../ui/Chrome';
import { Body, Label, Small, Title } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { C, F, GUTTER, em } from '../../ui/theme';
import { useSession } from '../../lib/session';
import { money } from '../../lib/money';
import { openPage } from '../../lib/open';

export default function Saved() {
  const { session, saved, toggleSave, signIn } = useSession();
  const rows = [...saved.values()];
  return (
    <Page>
      <View style={s.wrap}>
        <Label muted style={{ marginTop: 28 }}>Saved</Label>
        <Title size={40} style={{ marginTop: 12 }}>Your finds.</Title>
        {!session.loggedIn ? (
          <View style={{ marginTop: 20 }}>
            <Body>Sign in to keep the pieces you love. Tap the heart on any listing to save it here, on the website and in the app.</Body>
            <Button title="Create a free account or sign in" onPress={signIn} style={{ marginTop: 20 }} />
          </View>
        ) : !rows.length ? (
          <Body muted style={{ marginTop: 20 }}>Nothing saved yet. Tap the heart on any listing to keep it here.</Body>
        ) : (
          <View style={{ marginTop: 24, borderTopWidth: 1, borderTopColor: C.ink }}>
            {rows.map(d => (
              <View key={d.id} style={s.row}>
                <Pressable onPress={() => openPage(d.url)} style={s.pic} accessibilityRole="link" accessibilityLabel={d.title}>
                  {d.image ? <Image source={{ uri: d.image }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                </Pressable>
                <View style={{ flex: 1 }}>
                  {d.source ? <Text style={s.meta}>{[d.condition, d.source].filter(Boolean).join(' · ')}</Text> : null}
                  <Pressable onPress={() => openPage(d.url)}>
                    <Text style={s.title} numberOfLines={3}>{d.title}</Text>
                  </Pressable>
                  <Text style={s.price}>
                    {money(d.price, d.currency)}
                    {d.was ? <Text style={s.was}>  {money(d.was, d.currency)}</Text> : null}
                  </Text>
                  <Pressable onPress={() => toggleSave(d)} hitSlop={8} style={{ marginTop: 10, alignSelf: 'flex-start' }}>
                    <Small style={{ textDecorationLine: 'underline' }}>Remove</Small>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: GUTTER },
  row: { flexDirection: 'row', gap: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: C.line },
  pic: { width: 88, height: 110, backgroundColor: C.soft, overflow: 'hidden' },
  meta: { fontFamily: F.medium, fontSize: 9, letterSpacing: em(9, 0.14), textTransform: 'uppercase', color: C.mut, marginBottom: 4 },
  title: { fontFamily: F.regular, fontSize: 15, lineHeight: 20, color: C.ink },
  price: { marginTop: 6, fontFamily: F.medium, fontSize: 14, color: C.ink },
  was: { fontFamily: F.regular, color: C.mut, textDecorationLine: 'line-through' }
});
