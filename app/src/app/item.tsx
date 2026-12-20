import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { BarButton, TopBar, Toast } from '../ui/Chrome';
import { Body, Label, Small, Title } from '../ui/Text';
import { Button } from '../ui/Button';
import { HeartIcon } from '../ui/Icons';
import { C, F, GUTTER, MAX, em, useWidth } from '../ui/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { countryName, oneItem, sellerPlace, useMarket } from '../lib/market';
import { Mono } from '../ui/Seller';
import { money } from '../lib/money';
import { openPage } from '../lib/open';
import { LINKS } from '../lib/config';
import type { Listing } from '../lib/types';

/** One member's item: photos, details, and "I want this" while buying isn't open yet. */
export default function Item() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { wantedIds, toggleWant, mine } = useMarket();
  const width = Math.min(useWidth(), MAX);
  const [item, setItem] = useState<Listing | null | undefined>(undefined);
  const [page, setPage] = useState(0);
  const [wants, setWants] = useState(0);

  useEffect(() => {
    let live = true;
    // The seller's own items are already here, with their photos' keys, even before they're approved.
    const own = mine?.find(l => l.id === id);
    if (own) { setItem(own); setWants(own.wants); return; }
    oneItem(String(id)).then(l => { if (live) { setItem(l); setWants(l?.wants || 0); } });
    return () => { live = false; };
  }, [id, mine]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/items'));
  const share = () => item && Share.share({ message: `${item.designer} ${item.title} on PPOEESQUE: ${item.url}`, url: item.url }).catch(() => {});

  if (item === undefined) {
    return <View style={s.page}><TopBar left={<BarButton title="‹ Back" onPress={back} />} /><ActivityIndicator color={C.ink} style={{ marginTop: 80 }} /></View>;
  }
  if (!item) {
    return (
      <View style={s.page}>
        <TopBar left={<BarButton title="‹ Back" onPress={back} />} />
        <View style={[s.wrap, { paddingTop: 40 }]}>
          <Title size={28}>This item is no longer for sale.</Title>
          <Button title="See more pre-loved pieces" kind="ghost" onPress={() => router.replace('/items')} style={{ marginTop: 20 }} />
        </View>
      </View>
    );
  }

  const isMine = !!mine?.some(l => l.id === item.id);
  const wanted = wantedIds.has(item.id);
  const h = Math.min(width * 1.25, 640);
  const want = async () => {
    const n = await toggleWant(item);
    if (n != null) setWants(n);
  };
  const rows: [string, string][] = ([
    ['Condition', item.condLabel],
    ['Size', item.size],
    ['Colour', item.color.charAt(0).toUpperCase() + item.color.slice(1)],
    ['Kind', item.typeLabel],
    ['For', item.who === 'unisex' ? 'Everyone' : item.who === 'men' ? 'Men' : 'Women'],
    ['Ships from', item.from ? countryName(item.from) : ''],
    ['Seller', item.seller ? '' : item.name]
  ] as [string, string][]).filter(([, v]) => v);
  const seller = item.seller;

  return (
    <View style={s.page}>
      <TopBar left={<BarButton title="‹ Back" onPress={back} />} right={item.status === 'live' ? <BarButton title="Share" onPress={share} /> : undefined} />
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <View style={{ width, alignSelf: 'center' }}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={e => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
            onScroll={e => setPage(Math.round(e.nativeEvent.contentOffset.x / width))} scrollEventThrottle={100}>
            {item.photos.map(u => (
              <View key={u} style={{ width, height: h, backgroundColor: C.soft }}>
                <Image source={{ uri: u }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
              </View>
            ))}
          </ScrollView>
          {item.photos.length > 1 ? (
            <View style={s.dots}>{item.photos.map((u, i) => <View key={u} style={[s.dot, i === page && s.dotOn]} />)}</View>
          ) : null}
          {item.status === 'sold' ? <Text style={s.sold}>Sold</Text> : null}
        </View>

        <View style={s.wrap}>
          <Text style={s.meta}>{['Pre-loved', seller ? `@${seller.handle}` : 'From a PPOEESQUE member'].join(' · ')}</Text>
          <Text style={s.designer}>{item.designer}</Text>
          <Text style={s.title}>{item.title}</Text>
          <Text style={s.price}>{money(item.price, item.currency)}</Text>

          {isMine ? (
            <View style={s.ownNote}>
              <Small>This is your item. {item.status === 'pending' ? 'It is waiting for our check and not shown yet.' : item.status === 'hidden' ? 'We did not approve it, so it is not shown.' : `${wants} ${wants === 1 ? 'person wants' : 'people want'} it.`}</Small>
              <Pressable onPress={() => router.push('/my-items')} style={{ marginTop: 8 }}><Small style={{ textDecorationLine: 'underline' }}>Manage your items</Small></Pressable>
            </View>
          ) : null}

          <View style={s.rows}>
            {rows.map(([k, v]) => (
              <View key={k} style={s.row}><Text style={s.rowK}>{k}</Text><Text style={s.rowV}>{v}</Text></View>
            ))}
          </View>
          {seller ? (
            <Pressable onPress={() => router.push(`/seller?handle=${encodeURIComponent(seller.handle)}`)} style={s.seller} accessibilityRole="link" accessibilityLabel={`Seller @${seller.handle}`}>
              <Mono handle={seller.handle} name={seller.name} photo={seller.photo} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={s.sellerK}>Seller</Text>
                <Text style={s.sellerV} numberOfLines={1}>{seller.name || `@${seller.handle}`}</Text>
                {[seller.name ? `@${seller.handle}` : '', sellerPlace(seller)].filter(Boolean).length ? <Text style={s.sellerP} numberOfLines={1}>{[seller.name ? `@${seller.handle}` : '', sellerPlace(seller)].filter(Boolean).join(' · ')}</Text> : null}
              </View>
              <Text style={s.sellerA}>›</Text>
            </Pressable>
          ) : null}
          {item.note ? (
            <>
              <Label muted style={{ marginTop: 24 }}>From the seller</Label>
              <Body style={{ marginTop: 10 }}>{item.note}</Body>
            </>
          ) : null}

          <View style={s.how}>
            <Label>How buying works</Label>
            <Small style={{ marginTop: 8 }}>Opens soon, with payment held until the piece arrives. Until then, tap I want this. We never share your name or email.</Small>
          </View>
          <Pressable onPress={() => openPage(LINKS.contact)} style={{ marginTop: 18, alignSelf: 'flex-start' }} accessibilityRole="link">
            <Small muted style={{ textDecorationLine: 'underline' }}>Report this item</Small>
          </Pressable>
        </View>
      </ScrollView>

      {item.status === 'live' && !isMine ? (
        <View style={[s.bar, { paddingBottom: 12 + insets.bottom }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.barPrice}>{money(item.price, item.currency)}</Text>
            <Small muted>{wants ? `${wants} ${wants === 1 ? 'person wants' : 'people want'} this` : 'Be the first to want this'}</Small>
          </View>
          <Pressable onPress={want} style={[s.want, wanted && s.wantOn]} accessibilityRole="button" accessibilityState={{ selected: wanted }}>
            <HeartIcon size={18} on={wanted} color={wanted ? C.white : C.ink} />
            <Text style={[s.wantT, wanted && { color: C.white }]}>{wanted ? 'You want this' : 'I want this'}</Text>
          </Pressable>
        </View>
      ) : null}
      <Toast bottom={110} />
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER },
  dots: { position: 'absolute', bottom: 12, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.6)', borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.25)' },
  dotOn: { backgroundColor: C.ink, borderColor: C.ink },
  sold: { position: 'absolute', top: 14, left: 14, backgroundColor: C.ink, color: C.white, fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.16), textTransform: 'uppercase', paddingHorizontal: 10, paddingVertical: 6 },
  meta: { marginTop: 20, fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.mut },
  designer: { marginTop: 10, fontFamily: F.medium, fontSize: 13, letterSpacing: em(13, 0.14), textTransform: 'uppercase', color: C.ink },
  title: { marginTop: 4, fontFamily: F.regular, fontSize: 26, lineHeight: 31, letterSpacing: em(26, -0.02), color: C.ink },
  price: { marginTop: 10, fontFamily: F.medium, fontSize: 20, color: C.ink },
  ownNote: { marginTop: 16, backgroundColor: C.soft, padding: 14 },
  rows: { marginTop: 22, borderTopWidth: 1, borderTopColor: C.ink },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  rowK: { width: 100, paddingTop: 2, fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.mut },
  rowV: { flex: 1, fontFamily: F.regular, fontSize: 15, lineHeight: 20, color: C.ink },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  sellerK: { fontFamily: F.medium, fontSize: 10, letterSpacing: em(10, 0.14), textTransform: 'uppercase', color: C.mut },
  sellerV: { marginTop: 2, fontFamily: F.regular, fontSize: 16, color: C.ink },
  sellerP: { marginTop: 1, fontFamily: F.regular, fontSize: 13, color: C.mut },
  sellerA: { fontFamily: F.regular, fontSize: 22, color: C.ink },
  how: { marginTop: 28, borderWidth: 1, borderColor: C.line, padding: 14 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: GUTTER, paddingVertical: 12, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line },
  barPrice: { fontFamily: F.medium, fontSize: 18, color: C.ink },
  want: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: C.ink, paddingHorizontal: 18, height: 48 },
  wantOn: { backgroundColor: C.ink },
  wantT: { fontFamily: F.medium, fontSize: 12, letterSpacing: em(12, 0.14), textTransform: 'uppercase', color: C.ink }
});
