import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { BarButton, Page, TopBar } from '../ui/Chrome';
import { Body, Label, Small, Title } from '../ui/Text';
import { C, F, GUTTER, em, useWidth } from '../ui/theme';
import { openPage } from '../lib/open';
import { LINKS } from '../lib/config';

// The website's About page, made for a phone: runway photos, the manifesto, the journey,
// the numbers, and links to the rest.

const RUNWAY = [
  { src: require('../../assets/images/runway-1.jpg'), cap: 'Alexander McQueen, Fall/Winter 2018' },
  { src: require('../../assets/images/runway-2.jpg'), cap: 'Alexander McQueen, Fall/Winter 2018' },
  { src: require('../../assets/images/runway-3.jpg'), cap: 'Givenchy Couture by Alexander McQueen, Fall/Winter 1998' },
  { src: require('../../assets/images/runway-4.jpg'), cap: 'Alexander McQueen, Fall/Winter 2018' },
  { src: require('../../assets/images/runway-5.jpg'), cap: 'Alexander McQueen, Fall/Winter 2018' }
];

const STEPS = [
  ['You see a look', 'On Instagram, on the runway, on the street. Screenshot it.'],
  ['Upload the photo', 'Any photo works: a runway image, a screenshot or your own outfit.'],
  ['We read every piece', 'Each piece is picked out, with the likely designer and era when we recognise it.'],
  ['New and pre-owned, side by side', 'Listings for every piece from shops around the world, in one place. Designers come first, high-street brands last.'],
  ['Save it, buy it, or ask us', 'Keep your finds, buy from the shop, or ask us to source it for you.']
];

const FACTS = [['1st', 'place for designers, in every search'], ['11', 'resale shops, worldwide'], ['30+', 'currencies, wherever you are'], ['3', 'free photo searches, every month']];

export default function About() {
  const width = useWidth();
  const [credits, setCredits] = useState(false);
  const [step, setStep] = useState(0);
  const card = Math.min(260, width * 0.62);
  return (
    <Page bar={<TopBar left={<BarButton title="‹ Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} />} title="About" />}>
      <View style={s.wrap}>
        <Label muted style={{ marginTop: 28 }}>About</Label>
        <Title size={44} style={{ marginTop: 12 }}>About PPOEESQUE</Title>
        <Body style={{ marginTop: 18, fontSize: 18, lineHeight: 26 }}>
          You see a look you love, and then the hunt starts: what is it, who makes it, where do you buy it? PPOEESQUE does the hunting. Upload the photo and we find every piece, new and pre-owned, from shops around the world, in one place.
        </Body>
      </View>

      <View style={s.section}>
        <View style={s.wrap}>
          <Label muted>From the runway</Label>
          <Title size={32} style={{ marginTop: 10 }}>It starts with a look.</Title>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={card + 12} decelerationRate="fast" contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 12, marginTop: 22 }}>
          {RUNWAY.map((r, i) => (
            <View key={i} style={{ width: card }}>
              <Image source={r.src} style={{ width: card, height: card * 1.25, backgroundColor: C.soft }} resizeMode="cover" accessibilityLabel={r.cap} />
              <Text style={s.cap}><Text style={{ color: C.ink }}>0{i + 1}</Text>  {r.cap}</Text>
            </View>
          ))}
        </ScrollView>
        <View style={s.wrap}>
          <Pressable onPress={() => setCredits(!credits)} style={s.creditsBtn} accessibilityRole="button" accessibilityState={{ expanded: credits }}>
            <Text style={s.creditsT}>Photos via Wikimedia Commons  <Text style={{ color: C.ink, textDecorationLine: 'underline' }}>Credits {credits ? '–' : '+'}</Text></Text>
          </Pressable>
          {credits ? (
            <Small muted>
              Photos 01, 02, 04 and 05: Alexander McQueen, Fall/Winter 2018. Photos by Christopher Macsurak, CC BY 2.0. Photo 03: Givenchy Couture by Alexander McQueen, Fall/Winter 1998, Adnan Ege Kutay Collection. Photo by Titit, CC BY-SA 4.0. All via Wikimedia Commons, cropped by PPOEESQUE.
            </Small>
          ) : null}
        </View>
      </View>

      <View style={[s.section, s.wrap]}>
        <Label muted>What we believe</Label>
        {['See it.', 'Upload it.', 'Find every piece.', 'Designers first.'].map((l, i) => (
          <Title key={l} size={Math.min(46, width * 0.105)} style={{ marginTop: i ? 0 : 16, paddingLeft: i % 2 ? 28 : 0 }}>{l}</Title>
        ))}
        <Body style={{ marginTop: 22 }}>Finding a piece shouldn't take longer than falling for it. But shopping still works one item and one shop at a time, so finding a whole look means doing the same search again and again.</Body>
        <Body style={{ marginTop: 12 }}>We do that search for you. And we put designers first while we're at it: high-street brands only show up after them, clearly marked.</Body>
      </View>

      <View style={[s.section, { backgroundColor: C.soft, paddingBottom: 40 }]}>
        <View style={s.wrap}>
          <Label muted>The journey</Label>
          <Title size={32} style={{ marginTop: 10 }}>From a look you love to every piece.</Title>
          <View style={{ marginTop: 22, borderTopWidth: 1, borderTopColor: C.ink }}>
            {STEPS.map(([t, x], i) => (
              <Pressable key={t} onPress={() => setStep(i)} style={[s.step, step === i && s.stepOn]} accessibilityRole="button" accessibilityState={{ expanded: step === i }}>
                <Text style={[s.stepN, step === i && { color: C.ink }]}>0{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[s.stepT, step === i && { color: C.ink }]}>{t}</Text>
                  {step === i ? <Body muted style={{ marginTop: 6 }}>{x}</Body> : null}
                </View>
              </Pressable>
            ))}
          </View>
        </View>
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

      <View style={[s.section, s.wrap]}>
        <Label muted>Good to know</Label>
        <View style={{ marginTop: 16, borderTopWidth: 1, borderTopColor: C.ink }}>
          {[
            ['The full About page', LINKS.about],
            ['For sellers', LINKS.shops],
            ['Privacy policy', LINKS.privacy]
          ].map(([t, u]) => (
            <Pressable key={t} onPress={() => openPage(u)} style={s.link} accessibilityRole="link">
              <Text style={s.linkT}>{t}</Text>
              <Text style={s.linkT}>→</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: GUTTER },
  section: { marginTop: 48, paddingTop: 28, borderTopWidth: 1, borderTopColor: C.line },
  cap: { marginTop: 10, fontFamily: F.medium, fontSize: 9, lineHeight: 13, letterSpacing: em(9, 0.12), textTransform: 'uppercase', color: C.mut },
  creditsBtn: { minHeight: 40, justifyContent: 'center', marginTop: 8 },
  creditsT: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.12), textTransform: 'uppercase', color: C.mut },
  step: { flexDirection: 'row', gap: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#d8d8d4' },
  stepOn: { borderBottomColor: C.ink, borderBottomWidth: 2 },
  stepN: { width: 28, paddingTop: 5, fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.16), color: C.mut },
  stepT: { fontFamily: F.regular, fontSize: 20, lineHeight: 25, letterSpacing: em(20, -0.02), color: C.mut },
  facts: { backgroundColor: C.ink, paddingVertical: 44 },
  factsIn: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 28 },
  fact: { width: '47%', paddingTop: 14, borderTopWidth: 1, borderTopColor: '#444' },
  factN: { fontFamily: F.regular, fontSize: 56, lineHeight: 56, letterSpacing: em(56, -0.05), color: C.white },
  factL: { marginTop: 10, fontFamily: F.medium, fontSize: 10, lineHeight: 15, letterSpacing: em(10, 0.16), textTransform: 'uppercase', color: '#a6a6a6' },
  link: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 60, borderBottomWidth: 1, borderBottomColor: C.line },
  linkT: { fontFamily: F.regular, fontSize: 18, letterSpacing: em(18, -0.01), color: C.ink }
});
