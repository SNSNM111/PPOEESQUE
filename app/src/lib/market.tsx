import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSession } from './session';
import { ApiError, message, open } from './api';
import type { Followed, Listing, SellerPage, SellerProfile } from './types';

// Members' own items for sale: the ones the shopper is selling, and the ones they want. Buying
// isn't open yet: "I want this" keeps an item in Favourites and shows the seller there's interest.
// Selling goes account, then seller profile, then the piece: the server refuses a piece without a profile.

export type NewItem = {
  designer: string; title: string; type: string; color: string; who: string; size: string; cond: string;
  price: string; from: string; note: string; confirm: boolean; photos: string[];
};
export type Page = { items: Listing[]; total: number; more: boolean; categories: { key: string; title: string }[] };

export type ProfileInput = { handle: string; name: string; country: string; city: string; about: string; ships: string };

type Ctx = {
  mine: Listing[] | null;
  /** The member's seller profile: undefined while loading, null when they have none yet. */
  profile: SellerProfile | null | undefined;
  loadProfile: () => Promise<void>;
  saveProfile: (p: ProfileInput) => Promise<SellerProfile>;
  /** Sets the profile photo (base64 JPEG) or removes it (null). */
  savePhoto: (photo: string | null) => Promise<SellerProfile>;
  /** Follows a seller (on) or stops. Returns their new number of followers, or null when it failed. */
  follow: (handle: string, on: boolean) => Promise<number | null>;
  isFollowing: (handle: string) => Promise<{ following: boolean; own: boolean }>;
  following: () => Promise<{ sellers: Followed[]; items: Listing[] } | null>;
  wanted: Listing[];
  wantedIds: Set<string>;
  loadMine: () => Promise<void>;
  loadWanted: () => Promise<void>;
  toggleWant: (l: Listing) => Promise<number | null>;
  add: (item: NewItem) => Promise<string>;
  change: (id: string, action: 'price' | 'sold' | 'remove', price?: string) => Promise<boolean>;
};

// What to tell the seller when the upload is refused, in plain words.
const ADD_ERR: Record<string, string> = {
  designer: 'Add the designer or brand.',
  title: 'Say what the piece is, like "Black leather tote".',
  type: 'Choose what kind of piece it is.',
  color: 'Choose its main colour.',
  who: 'Choose who it is for.',
  cond: 'Choose its condition.',
  price: 'Add a price between €5 and €100,000.',
  confirm: 'Tick the box to confirm the piece is yours and authentic.',
  photos: 'Add between 1 and 5 photos.',
  photo: 'One of the photos could not be read. Try another one.',
  too_many: 'You have 20 items waiting or for sale. Mark one as sold or delete one first.',
  slow_down: 'That is a lot of items at once. Please try again in an hour.',
  full: 'We have a lot of items to check right now. Please try again tomorrow.',
  profile: 'Make your seller profile first.',
  handle: 'Choose a seller name of 3 to 24 letters, numbers, dots or underscores.',
  reserved: 'That name is kept for PPOEESQUE. Choose another one.',
  taken: 'That name is taken. Try another one.',
  country: 'Choose your country.'
};
export const addError = (e: unknown) => (e instanceof ApiError && ADD_ERR[e.message]) || message(e);
/** The same check as the server: 3 to 24 lowercase letters, numbers, dots or underscores, not at either end, never two in a row. */
export const cleanHandle = (h: string) => h.trim().toLowerCase().replace(/^@+/, '');
export const handleOk = (h: string) => /^[a-z0-9][a-z0-9._]{1,22}[a-z0-9]$/.test(h) && !/[._]{2}/.test(h);

const MarketContext = createContext<Ctx | null>(null);

export function MarketProvider({ children }: { children: ReactNode }) {
  const { session, api, showToast, signIn } = useSession();
  const [mine, setMine] = useState<Listing[] | null>(null);
  const [wanted, setWanted] = useState<Listing[]>([]);
  const [profile, setProfile] = useState<SellerProfile | null | undefined>(undefined);

  const loadMine = useCallback(async () => {
    if (!session.loggedIn) return;
    try {
      const d = await api<{ items: Listing[]; profile: SellerProfile | null }>('/api/listings', { action: 'mine' });
      setMine(d.items);
      setProfile(d.profile || null);
    } catch (e) { showToast(message(e)); }
  }, [session.loggedIn, api, showToast]);

  const loadProfile = useCallback(async () => {
    if (!session.loggedIn) return;
    try { setProfile((await api<{ profile: SellerProfile | null }>('/api/listings', { action: 'profile' })).profile || null); } catch (e) { showToast(message(e)); }
  }, [session.loggedIn, api, showToast]);

  const saveProfile = useCallback(async (p: ProfileInput) => {
    const d = await api<{ profile: SellerProfile }>('/api/listings', { action: 'save_profile', ...p });
    setProfile(d.profile);
    return d.profile;
  }, [api]);

  const savePhoto = useCallback(async (photo: string | null) => {
    const d = await api<{ profile: SellerProfile }>('/api/listings', { action: 'save_photo', photo });
    setProfile(d.profile);
    return d.profile;
  }, [api]);

  const follow = useCallback(async (handle: string, on: boolean) => {
    try {
      const d = await api<{ followers: number }>('/api/listings', { action: 'follow', handle, on });
      if (on) showToast('Following');
      return d.followers;
    } catch (e) {
      showToast(e instanceof ApiError && e.message === 'slow_down' ? 'Please try again in a while.' : message(e));
      return null;
    }
  }, [api, showToast]);

  const isFollowing = useCallback(async (handle: string) => {
    const no = { following: false, own: false };
    if (!session.loggedIn) return no;
    try { const r = await api<{ following: boolean; own: boolean }>('/api/listings', { action: 'is_following', handle }); return { following: !!r.following, own: !!r.own }; } catch { return no; }
  }, [session.loggedIn, api]);

  const following = useCallback(async () => {
    try { return await api<{ sellers: Followed[]; items: Listing[] }>('/api/listings', { action: 'following' }); } catch { return null; }
  }, [api]);

  const loadWanted = useCallback(async () => {
    if (!session.loggedIn) return;
    try { setWanted((await api<{ items: Listing[] }>('/api/listings', { action: 'wanted' })).items); } catch { /* shown next time */ }
  }, [session.loggedIn, api]);

  useEffect(() => {
    if (session.loggedIn) loadWanted();
    else { setMine(null); setWanted([]); setProfile(undefined); }
  }, [session.loggedIn, loadWanted]);

  const wantedIds = useMemo(() => new Set(wanted.map(l => l.id)), [wanted]);

  const toggleWant = useCallback(async (l: Listing) => {
    if (!session.loggedIn) { await signIn(); return null; }
    const on = !wantedIds.has(l.id);
    // Show it at once; put it back if the server says no.
    setWanted(w => (on ? [{ ...l, wants: l.wants + 1 }, ...w] : w.filter(x => x.id !== l.id)));
    try {
      const d = await api<{ wants: number }>('/api/listings', { action: 'want', id: l.id, on });
      if (on) showToast('Added to Favourites');
      return d.wants;
    } catch (e) {
      setWanted(w => (on ? w.filter(x => x.id !== l.id) : [l, ...w]));
      showToast(e instanceof ApiError && e.message === 'own' ? 'This is your own item.' : message(e));
      return null;
    }
  }, [session.loggedIn, signIn, wantedIds, api, showToast]);

  const add = useCallback(async (item: NewItem) => {
    try {
      const d = await api<{ id: string; items: Listing[] }>('/api/listings', { action: 'add', ...item });
      setMine(d.items);
      return d.id;
    } catch (e) {
      // The profile is gone or was never made: show the profile step again.
      if (e instanceof ApiError && e.message === 'profile') setProfile(null);
      throw e;
    }
  }, [api]);

  const change = useCallback(async (id: string, action: 'price' | 'sold' | 'remove', price?: string) => {
    try {
      setMine((await api<{ items: Listing[] }>('/api/listings', { action, id, price })).items);
      return true;
    } catch (e) {
      showToast(e instanceof ApiError && e.message === 'price' ? 'Add a price between €5 and €100,000.' : message(e));
      return false;
    }
  }, [api, showToast]);

  const value = useMemo(() => ({ mine, profile, loadProfile, saveProfile, savePhoto, follow, isFollowing, following, wanted, wantedIds, loadMine, loadWanted, toggleWant, add, change }),
    [mine, profile, loadProfile, saveProfile, savePhoto, follow, isFollowing, following, wanted, wantedIds, loadMine, loadWanted, toggleWant, add, change]);
  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
}

export function useMarket() {
  const c = useContext(MarketContext);
  if (!c) throw new Error('useMarket outside MarketProvider');
  return c;
}

/** Live items for the Pre-loved list, newest first. */
export const browse = (cat: string, offset = 0) => open<Page>(`/api/listings?cat=${encodeURIComponent(cat)}&offset=${offset}`);
/** A seller's page, or null when there is no seller by that name. */
export async function sellerPage(handle: string): Promise<SellerPage | null> {
  try { return await open<SellerPage>(`/api/sellers/${encodeURIComponent(handle)}`); } catch { return null; }
}
export const SHIPS: [string, string][] = [['1-2', '1–2 days'], ['3-5', '3–5 days'], ['6-10', '1–2 weeks']];
export const ACTIVE: Record<string, string> = { today: 'Active today', week: 'Active this week', month: 'Active this month' };
/** The seller's page on the website, to share. */
export const sellerUrl = (handle: string) => `https://ppoeesque.com/?view=preloved#seller=${encodeURIComponent(handle)}`;
/** "Amsterdam, Netherlands" */
export const sellerPlace = (p: { city?: string; country?: string } | null | undefined) =>
  p ? [p.city, p.country ? countryName(p.country) : ''].filter(Boolean).join(', ') : '';
/** One item, or null when it is gone. */
export async function oneItem(id: string): Promise<Listing | null> {
  try { return (await open<{ item: Listing }>(`/api/listings/${encodeURIComponent(id)}`)).item; } catch { return null; }
}

// The choices on the upload form. Keys are the server's (match.js and listings.js).
export const TYPES: [string, string][] = [
  ['bag', 'Bag'], ['heels', 'Heels or sandals'], ['boots', 'Boots'], ['sneakers', 'Sneakers'], ['flats', 'Flat shoes'],
  ['dress', 'Dress'], ['skirt', 'Skirt'], ['coat', 'Coat'], ['jacket', 'Jacket'], ['blazer', 'Blazer'], ['shirt', 'Shirt or blouse'],
  ['tee', 'Top or T-shirt'], ['sweater', 'Knitwear'], ['hoodie', 'Hoodie'], ['trousers', 'Trousers'], ['jeans', 'Jeans'], ['shorts', 'Shorts'],
  ['jewellery', 'Jewellery'], ['accessory', 'Other accessory']
];
export const COLORS: [string, string][] = [
  ['black', '#1d1d1f'], ['white', '#f4f4f1'], ['cream', '#efe4cc'], ['beige', '#d6bf9b'], ['camel', '#b8834f'], ['brown', '#6b4630'],
  ['grey', '#8d8d92'], ['silver', '#c0c0c4'], ['gold', '#c9a64b'], ['navy', '#1f2a48'], ['blue', '#3a6fd8'], ['denim', '#4b6c92'],
  ['light blue', '#a8c6e8'], ['red', '#c8202f'], ['burgundy', '#6e1f2e'], ['pink', '#f2a7bd'], ['green', '#2f7d4f'], ['olive', '#6f6c3a'],
  ['yellow', '#f0c419'], ['orange', '#e8742a'], ['purple', '#6c4a9e'], ['multicolour', '#8a7f8f']
];
export const CONDITIONS: [string, string, string][] = [
  ['new_tags', 'New with tags', 'Never worn, original tags on.'],
  ['new', 'Never worn', 'Never worn, no tags.'],
  ['very_good', 'Very good', 'Worn a few times, no visible flaws.'],
  ['good', 'Good', 'Worn, small signs of wear. Show them in the photos.'],
  ['fair', 'Fair', 'Clearly worn. Describe the flaws.']
];
export const WHO: [string, string][] = [['women', 'Women'], ['men', 'Men'], ['unisex', 'Everyone']];
export const COUNTRIES: [string, string][] = [
  ['NL', 'Netherlands'], ['BE', 'Belgium'], ['DE', 'Germany'], ['FR', 'France'], ['IT', 'Italy'], ['ES', 'Spain'], ['GB', 'United Kingdom'],
  ['DK', 'Denmark'], ['SE', 'Sweden'], ['AT', 'Austria'], ['CH', 'Switzerland'], ['US', 'United States']
];
export const countryName = (c: string) => COUNTRIES.find(x => x[0] === c)?.[1] || c;
export const STATUS: Record<Listing['status'], string> = {
  pending: 'Waiting for our check',
  live: 'For sale',
  hidden: 'Not approved',
  sold: 'Sold'
};
