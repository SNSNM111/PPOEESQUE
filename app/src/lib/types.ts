export type Plan = { loggedIn: boolean; member: boolean; used: number; limit: number; left: number; memberLimit?: number };

/** Taste learning in short: whether the shopper switched it on, and whether there is enough to pick from. */
export type TasteBrief = { on: boolean; ready: boolean; points?: number; need?: number };

export type TasteMine = { designers: string[]; styles: string[]; colors: string[]; cond: '' | 'new' | 'preloved'; who: '' | 'women' | 'men'; budget: number };

/** What we learnt about a shopper's taste, in words. */
export type Taste = TasteBrief & {
  designers?: string[];
  cats?: { key: string; label: string }[];
  colors?: string[];
  styles?: string[];
  cond?: string;
  who?: string;
  price?: number;
  mine?: TasteMine;
};

export type Session = Plan & { country?: string; currency?: string; rate?: number; affiliate?: boolean; taste?: TasteBrief };

export type Box = { x: number; y: number; w: number; h: number };

export type Item = {
  label: string;
  category: string;
  color?: string;
  hex?: string;
  pattern?: string;
  styles?: string[];
  gender?: string;
  box?: Box | null;
  designer?: string;
  collection?: string;
  era?: string;
  about?: string;
  checks?: string[];
  price?: { low: number; high: number } | null;
};

export type Deal = {
  id: string;
  source: string;
  title: string;
  price: number;
  currency: string;
  was?: number | null;
  off?: number;
  condition?: string;
  image?: string | null;
  url: string;
  group?: 'original' | 'independent' | 'new' | 'more';
  preloved?: boolean;
  approx?: number;
  /** A fast-fashion brand: shown after everything else in its section. */
  highStreet?: boolean;
  partner?: boolean;
  /** A paid placement from Shopify's catalog. */
  sponsored?: boolean;
  designer?: string;
  /** On a piece picked for the shopper: why it was picked. */
  why?: string;
  /** A PPOEESQUE member's own item: opens its page in the app. */
  member?: boolean;
  listing?: string;
};

export type Own = { title: string; vendor?: string; url: string; image?: string | null; price?: number | null; currency?: string };

export type Results = {
  own: Own[];
  deals: Deal[];
  more: number;
  blocked: number;
  highStreet?: number;
  fastFashion?: 'last' | 'hide';
  dealsError?: boolean;
  links: { name: string; url: string }[];
  shipsTo?: string;
  country?: string;
  currency?: string;
};

/** A member's own item for sale (the website's Pre-loved page). */
export type Listing = {
  id: string;
  designer: string;
  title: string;
  type: string;
  typeLabel: string;
  color: string;
  who: 'women' | 'men' | 'unisex';
  size: string;
  cond: string;
  condLabel: string;
  price: number;
  currency: string;
  from: string;
  note: string;
  /** The seller's name on PPOEESQUE, like sara.archive. */
  name: string;
  /** The seller's public profile, or null for items from before profiles. */
  seller: { handle: string; name: string; photo: string | null; city: string; country: string } | null;
  /** pending: waits for PPOEESQUE's check; live: shown; hidden: not approved; sold. */
  status: 'pending' | 'live' | 'hidden' | 'sold';
  wants: number;
  created: number;
  photos: string[];
  url: string;
};

/** A seller's public profile: the handle and shown name, photo, where they are, a line about them, how fast they ship. */
export type SellerProfile = {
  handle: string; name: string; photo: string | null; city: string; country: string; about: string;
  ships: '' | '1-2' | '3-5' | '6-10'; shipsLabel: string; since: number;
};
/** A seller's page: the profile, their numbers, roughly when they were last here, and their pieces. */
export type SellerPage = {
  seller: SellerProfile & { live: number; sold: number; followers: number; following: number; active: '' | 'today' | 'week' | 'month' };
  items: Listing[];
};
/** A seller someone follows, with how many pieces they have for sale. */
export type Followed = SellerProfile & { live: number };
