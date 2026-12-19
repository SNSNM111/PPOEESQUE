import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSession } from './session';
import { ApiError, message, open } from './api';
import type { Listing } from './types';

// Members' own items for sale: the ones the shopper is selling, and the ones they want. Buying
// isn't open yet: "I want this" keeps an item in Favourites and shows the seller there's interest.

export type NewItem = {
  designer: string; title: string; type: string; color: string; who: string; size: string; cond: string;
  price: string; from: string; note: string; name: string; confirm: boolean; photos: string[];
};
export type Page = { items: Listing[]; total: number; more: boolean; categories: { key: string; title: string }[] };

type Ctx = {
  mine: Listing[] | null;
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
  full: 'We have a lot of items to check right now. Please try again tomorrow.'
};
export const addError = (e: unknown) => (e instanceof ApiError && ADD_ERR[e.message]) || message(e);

const MarketContext = createContext<Ctx | null>(null);

export function MarketProvider({ children }: { children: ReactNode }) {
  const { session, api, showToast, signIn } = useSession();
  const [mine, setMine] = useState<Listing[] | null>(null);
  const [wanted, setWanted] = useState<Listing[]>([]);

  const loadMine = useCallback(async () => {
    if (!session.loggedIn) return;
    try { setMine((await api<{ items: Listing[] }>('/api/listings', { action: 'mine' })).items); } catch (e) { showToast(message(e)); }
  }, [session.loggedIn, api, showToast]);

  const loadWanted = useCallback(async () => {
    if (!session.loggedIn) return;
    try { setWanted((await api<{ items: Listing[] }>('/api/listings', { action: 'wanted' })).items); } catch { /* shown next time */ }
  }, [session.loggedIn, api]);

  useEffect(() => {
    if (session.loggedIn) loadWanted();
    else { setMine(null); setWanted([]); }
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
    const d = await api<{ id: string; items: Listing[] }>('/api/listings', { action: 'add', ...item });
    setMine(d.items);
    return d.id;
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

  const value = useMemo(() => ({ mine, wanted, wantedIds, loadMine, loadWanted, toggleWant, add, change }),
    [mine, wanted, wantedIds, loadMine, loadWanted, toggleWant, add, change]);
  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
}

export function useMarket() {
  const c = useContext(MarketContext);
  if (!c) throw new Error('useMarket outside MarketProvider');
  return c;
}

/** Live items for the Pre-loved list, newest first. */
export const browse = (cat: string, offset = 0) => open<Page>(`/api/listings?cat=${encodeURIComponent(cat)}&offset=${offset}`);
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
