import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { BarButton, NumTitle, Page } from '../ui/Chrome';
import { Small, Title } from '../ui/Text';
import { Press } from '../ui/Motion';
import { C, F, GUTTER, em, useWidth } from '../ui/theme';
import { openPage } from '../lib/open';
import { LINKS } from '../lib/config';

// About, in the same clean style as the Items screen: one title, then numbered parts with a
// name each and no paragraphs. The runway photos, what we believe, the journey, the numbers,
// and links to the rest.

const RUNWAY = [
  { src: require('../../assets/images/runway-1.jpg'), cap: 'Alexander McQueen, Fall/Winter 2018' },
  { src: require('../../assets/images/runway-2.jpg'), cap: 'Alexander McQueen, Fall/Winter 2018' },
  { src: require('../../assets/images/runway-3.jpg'), cap: 'Givenchy Couture by Alexander McQueen, Fall/Winter 1998' },
  { src: require('../../assets/images/runway-4.jpg'), cap: 'Alexander McQueen, Fall/Winter 2018' },
  { src: require('../../assets/images/runway-5.jpg'), cap: 'Alexander McQueen, Fall/Winter 2018' }
];

const STEPS = ['You see a look', 'Upload the photo', 'We read every piece', 'New and pre-owned, side by side', 'Save it, buy it, or ask us'];

const FACTS = [['1st', 'place for designers, in every search'], ['11', 'resale shops, worldwide'], ['30+', 'currencies, wherever you are'], ['3', 'free photo searches, every month']];

export default function About() {
  const width = useWidth();
  const [credits, setCredits] = useState(false);
  const card = Math.min(260, Math.round(width * 0.62));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <Page large="About" kicker="PPOEESQUE" left={<BarButton title="‹ Back" onPress={back} />}>
      <NumTitle n={1} title="It starts with a look" style={s.part} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={card + 12} decelerationRate="fast" contentContainerStyle={s.strip}>
        {RUNWAY.map((r, i) => (
          <View key={i} style={{ width: card }}>
            <Image source={r.src} style={{ width: card, height: card * 1.25, backgroundColor: C.soft }} resizeMode="cover" accessibilityLabel={r.cap} />
            <Text style={s.cap} numberOfLines={2}>{r.cap}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={s.wrap}>
        <Pressable onPress={() => setCredits(!credits)} style={s.creditsBtn} accessibilityRole="button" accessibilityState={{ expanded: credits }}>
          <Text style={s.creditsT}>Photo credits {credits ? '–' : '+'}</Text>
        </Pressable>
        {credits ? (
          <Small muted>
            Photos 01, 02, 04 and 05: Alexander McQueen, Fall/Winter 2018. Photos by Christopher Macsurak, CC BY 2.0. Photo 03: Givenchy Couture by Alexander McQueen, Fall/Winter 1998, Adnan Ege Kutay Collection. Photo by Titit, CC BY-SA 4.0. All via Wikimedia Commons, cropped by PPOEESQUE.
          </Small>
        ) : null}
      </View>

      <NumTitle n={2} title="What we believe" style={s.part} />
      <View style={[s.wrap, { marginTop: 14 }]}>
        {['See it.', 'Upload it.', 'Find every piece.', 'Designers first.'].map((l, i) => (
          <Title key={l} size={Math.min(44, Math.round(width * 0.1))} style={{ paddingLeft: i % 2 ? 28 : 0 }}>{l}</Title>
        ))}
      </View>

      <NumTitle n={3} title="How it works" style={s.part} />
      <View style={[s.wrap, { marginTop: 10 }]}>
        {STEPS.map((t, i) => (
          <View key={t} style={s.step}>
            <Text style={s.stepN}>{String(i + 1).padStart(2, '0')}</Text>
            <Text style={s.stepT}>{t}</Text>
          </View>
        ))}
      </View>

      <View style={s.facts}>
        <View style={[s.wrap, s.factsIn]}>
          {FACTS.map(([n, l]) => (
            <View key={l} style={s.fact}>
              <Text style={s.factN}>{n}</Text>
              <Text style={s.factL}>{l}</Text>
            </View>
          ))}
        </View>
      </View>

      <NumTitle n={4} title="Good to know" style={s.part} />
      <View style={[s.wrap, { marginTop: 8 }]}>
        {[
          ['The full About page', LINKS.about],
          ['For sellers', LINKS.shops],
          ['Privacy policy', LINKS.privacy]
        ].map(([t, u]) => (
          <Press key={t} onPress={() => openPage(u)} style={s.link} accessibilityRole="link" scale={0.99}>
            <Text style={s.linkT}>{t}</Text>
            <Text style={s.linkT}>→</Text>
          </Press>
        ))}
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: GUTTER },
  part: { marginTop: 40, paddingHorizontal: GUTTER },
  strip: { paddingHorizontal: GUTTER, gap: 12, paddingTop: 14 },
  cap: { marginTop: 10, fontFamily: F.medium, fontSize: 9, lineHeight: 13, letterSpacing: em(9, 0.12), textTransform: 'uppercase', color: '#959595' },
  creditsBtn: { minHeight: 40, justifyContent: 'center', marginTop: 4 },
  creditsT: { fontFamily: F.medium, fontSize: 9, letterSpacing: em(9, 0.12), textTransform: 'uppercase', color: '#959595' },
  step: { flexDirection: 'row', alignItems: 'baseline', gap: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#cfcfcf' },
  stepN: { width: 24, fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.16), color: C.mut },
  stepT: { flex: 1, fontFamily: F.regular, fontSize: 18, lineHeight: 24, letterSpacing: em(18, -0.02), color: C.ink },
  facts: { marginTop: 40, backgroundColor: C.ink, paddingVertical: 36 },
  factsIn: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 24 },
  fact: { width: '47%', paddingTop: 14, borderTopWidth: 1, borderTopColor: '#444' },
  factN: { fontFamily: F.regular, fontSize: 48, lineHeight: 50, letterSpacing: em(48, -0.05), color: C.white },
  factL: { marginTop: 8, fontFamily: F.medium, fontSize: 9, lineHeight: 14, letterSpacing: em(9, 0.14), textTransform: 'uppercase', color: '#a6a6a6' },
  link: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#cfcfcf' },
  linkT: { fontFamily: F.regular, fontSize: 17, letterSpacing: em(17, -0.01), color: C.ink }
});
