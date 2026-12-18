export type Plan = { loggedIn: boolean; member: boolean; used: number; limit: number; left: number; memberLimit?: number };

export type Session = Plan & { country?: string; currency?: string; rate?: number; affiliate?: boolean };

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
