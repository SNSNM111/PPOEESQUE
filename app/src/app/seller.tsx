import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { BarButton, Page, TopBar } from '../ui/Chrome';
import { Body, Label, Title } from '../ui/Text';
import { Button } from '../ui/Button';
import { ListingCard } from '../ui/Cards';
import { Appear } from '../ui/Motion';
import { useCardWidth } from '../ui/Results';
import { Mono } from '../ui/Seller';
import { C, F, em } from '../ui/theme';
import { sellerPage, sellerPlace, useMarket } from '../lib/market';
import type { SellerPage } from '../lib/types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A seller's page: who they are, where they ship from, and the pieces they have for sale. */
export default function Seller() {
  const { handle = '' } = useLocalSearchParams<{ handle: string }>();
  const name = String(handle).toLowerCase();
  const { profile, wantedIds } = useMarket();
  const w = useCardWidth();
  const [page, setPage] = useState<SellerPage | null | undefined>(undefined);
  useEffect(() => { setPage(undefined); sellerPage(name).then(setPage); }, [name]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/preloved'));
  const own = !!profile && profile.handle === name;

  let body: React.ReactNode;
  if (page === undefined) body = <ActivityIndicator color={C.ink} style={{ marginTop: 60 }} />;
  else if (!page) {
    body = (
      <View style={{ paddingTop: 28 }}>
        <Title size={30}>We can't find this seller.</Title>
        <Button title="See pre-loved pieces" kind="ghost" onPress={() => router.replace('/preloved')} style={{ marginTop: 20 }} />
      </View>
    );
  } else {
    const p = page.seller;
    const since = new Date(p.since);
    const meta = [sellerPlace(p), `Since ${MONTHS[since.getMonth()]} ${since.getFullYear()}`].filter(Boolean).join('  ·  ');
    body = (
      <>
        <Appear style={s.head}>
          <Mono handle={p.handle} size={68} />
          <View style={{ flex: 1 }}>
            <Label muted>Seller</Label>
            <Text style={s.name} numberOfLines={1}>@{p.handle}</Text>
            <Text style={s.meta}>{meta}</Text>
          </View>
        </Appear>
        {p.about ? <Body style={{ marginTop: 18 }}>{p.about}</Body> : null}
        <View style={s.stats}>
          <Stat n={p.live} t="For sale" />
          <Stat n={p.sold} t="Sold" />
        </View>
        {own ? <Button title="Edit your profile" kind="ghost" onPress={() => router.push('/seller-profile')} style={{ marginTop: 16 }} /> : null}
        {page.items.length ? (
          <View style={s.grid}>
            {page.items.map((l, i) => (
              <Appear key={l.id} delay={i < 6 ? i * 60 : 0}>
                <ListingCard l={l} width={w} wanted={wantedIds.has(l.id)} />
              </Appear>
            ))}
          </View>
        ) : <Body muted style={{ marginTop: 26 }}>{own ? 'Nothing for sale yet.' : 'No pieces for sale right now.'}</Body>}
        {own && !page.items.length ? <Button title="Sell a piece" onPress={() => router.push('/sell-item')} style={{ marginTop: 16 }} /> : null}
      </>
    );
  }

  return (
    <Page bar={<TopBar title={page ? `@${page.seller.handle}` : 'Seller'} left={<BarButton title="‹ Back" onPress={back} />} />}>
      <View style={s.wrap}>{body}</View>
    </Page>
  );
}

function Stat({ n, t }: { n: number; t: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statN}>{n}</Text>
      <Text style={s.statT}>{t}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  name: { marginTop: 4, fontFamily: F.regular, fontSize: 28, lineHeight: 32, letterSpacing: em(28, -0.03), color: C.ink },
  meta: { marginTop: 4, fontFamily: F.regular, fontSize: 13, color: C.mut },
  stats: { flexDirection: 'row', marginTop: 22, borderTopWidth: 1, borderTopColor: C.ink },
  stat: { flex: 1, paddingVertical: 14 },
  statN: { fontFamily: F.regular, fontSize: 26, letterSpacing: em(26, -0.03), color: C.ink },
  statT: { marginTop: 2, fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.mut },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 24 }
});
