import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { BarButton, Page, TopBar } from '../ui/Chrome';
import { Body } from '../ui/Text';
import { Button } from '../ui/Button';
import { ListingCard } from '../ui/Cards';
import { Appear, UnderlineTabs } from '../ui/Motion';
import { useCardWidth } from '../ui/Results';
import { Mono } from '../ui/Seller';
import { PinIcon } from '../ui/Icons';
import { C, F, em } from '../ui/theme';
import { ACTIVE, sellerPage, sellerPlace, sellerUrl, useMarket } from '../lib/market';
import type { SellerPage } from '../lib/types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A seller's own page: photo, name, where they are, when they were last here, how fast they ship,
 *  their numbers, Follow and Share, and their pieces for sale and sold. */
export default function Seller() {
  const { handle = '' } = useLocalSearchParams<{ handle: string }>();
  const name = String(handle).toLowerCase();
  const { profile, wantedIds, follow, isFollowing } = useMarket();
  const w = useCardWidth();
  const [page, setPage] = useState<SellerPage | null | undefined>(undefined);
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mineToo, setMineToo] = useState(false);
  const [tab, setTab] = useState('live');
  useEffect(() => {
    setPage(undefined); setTab('live');
    sellerPage(name).then(p => { setPage(p); setFollowers(p?.seller.followers || 0); });
    isFollowing(name).then(r => { setFollowing(r.following); setMineToo(r.own); });
  }, [name, isFollowing]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/preloved'));
  // Their own page: the server says so, or the profile we already have.
  const own = mineToo || (!!profile && profile.handle === name);

  const toggle = async () => {
    if (!page) return;
    setBusy(true);
    const n = await follow(page.seller.handle, !following);
    if (n != null) { setFollowing(!following); setFollowers(n); }
    setBusy(false);
  };
  const share = () => {
    if (!page) return;
    const p = page.seller;
    Share.share({ message: `${p.name || '@' + p.handle} on PPOEESQUE ${sellerUrl(p.handle)}`, url: sellerUrl(p.handle) }).catch(() => {});
  };

  let body: React.ReactNode;
  if (page === undefined) body = <ActivityIndicator color={C.ink} style={{ marginTop: 60 }} />;
  else if (!page) {
    body = (
      <View style={{ paddingTop: 28 }}>
        <Text style={s.name}>We can't find this seller.</Text>
        <Button title="See pre-loved pieces" kind="ghost" onPress={() => router.replace('/preloved')} style={{ marginTop: 20 }} />
      </View>
    );
  } else {
    const p = page.seller;
    const since = new Date(p.since);
    const facts = [
      ACTIVE[p.active] || '',
      p.shipsLabel ? `Usually ships in ${p.shipsLabel}` : '',
      `On PPOEESQUE since ${MONTHS[since.getMonth()]} ${since.getFullYear()}`
    ].filter(Boolean);
    const list = page.items.filter(l => l.status === (tab === 'live' ? 'live' : 'sold'));
    body = (
      <>
        <Appear style={s.head}>
          <Mono handle={p.handle} name={p.name} photo={p.photo} size={84} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.name} numberOfLines={2}>{p.name || `@${p.handle}`}</Text>
            {p.name ? <Text style={s.handle} numberOfLines={1}>@{p.handle}</Text> : null}
          </View>
        </Appear>
        {p.about ? <Body style={{ marginTop: 18 }}>{p.about}</Body> : null}
        <View style={{ marginTop: 16, gap: 6 }}>
          {sellerPlace(p) ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <PinIcon size={14} />
              <Text style={s.fact}>{sellerPlace(p)}</Text>
            </View>
          ) : null}
          {facts.map(f => <Text key={f} style={s.fact}>{f}</Text>)}
        </View>
        <View style={s.stats}>
          <Stat n={p.live} t="For sale" />
          <Stat n={p.sold} t="Sold" />
          <Stat n={followers} t="Followers" />
          <Stat n={p.following} t="Following" />
        </View>
        {own
          ? <Button title="Edit profile" kind="ghost" onPress={() => router.push('/seller-profile')} style={{ marginTop: 20 }} />
          : <Button title={following ? 'Following' : 'Follow'} kind={following ? 'ghost' : 'solid'} busy={busy} onPress={toggle} style={{ marginTop: 20 }} />}
        <View style={{ marginTop: 30, marginHorizontal: -20 }}>
          <UnderlineTabs tabs={[{ key: 'live', title: 'For sale' }, { key: 'sold', title: 'Sold' }]} value={tab} onChange={setTab} />
        </View>
        {list.length ? (
          <View style={s.grid}>
            {list.map((l, i) => (
              <Appear key={l.id} delay={i < 6 ? i * 60 : 0}>
                <ListingCard l={l} width={w} wanted={wantedIds.has(l.id)} />
              </Appear>
            ))}
          </View>
        ) : (
          <View style={{ marginTop: 24 }}>
            <Body muted>{tab === 'sold' ? 'Nothing sold recently.' : own ? 'Nothing for sale yet.' : 'No pieces for sale right now.'}</Body>
            {own && tab === 'live' ? <Button title="Sell a piece" onPress={() => router.push('/sell-item')} style={{ marginTop: 16 }} /> : null}
          </View>
        )}
      </>
    );
  }

  return (
    <Page bar={<TopBar title={page ? `@${page.seller.handle}` : 'Seller'} left={<BarButton title="‹ Back" onPress={back} />} right={page ? <BarButton title="Share" onPress={share} /> : undefined} />}>
      <View style={s.wrap}>{body}</View>
    </Page>
  );
}

function Stat({ n, t }: { n: number; t: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statN}>{n}</Text>
      <Text style={s.statT} numberOfLines={1}>{t}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  name: { fontFamily: F.regular, fontSize: 30, lineHeight: 34, letterSpacing: em(30, -0.03), color: C.ink },
  handle: { marginTop: 4, fontFamily: F.regular, fontSize: 15, color: C.mut },
  fact: { fontFamily: F.regular, fontSize: 15, lineHeight: 20, color: C.ink },
  stats: { flexDirection: 'row', marginTop: 22, borderTopWidth: 1, borderTopColor: C.ink },
  stat: { flex: 1, paddingTop: 14, paddingRight: 6 },
  statN: { fontFamily: F.regular, fontSize: 24, letterSpacing: em(24, -0.03), color: C.ink },
  statT: { marginTop: 2, fontFamily: F.medium, fontSize: 9, letterSpacing: em(9, 0.08), textTransform: 'uppercase', color: C.mut },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 22 }
});
