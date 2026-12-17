// Where the app finds the finder server and the shop. The server is the same one the website's
// finder uses, so searches, saved finds and the free monthly limit are shared with the website.
import { Platform } from 'react-native';

// The web preview is served by the finder server itself, so on the web it calls its own address.
const SERVER = 'https://ppoeesque.nullarchive111.workers.dev';
export const API = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : SERVER;
export const SHOP = 'https://ppoeesque.com';
// "Source it for me" opens an email to this address with the piece described.
export const SOURCE_EMAIL = 'business@ppoeesque.com';
// The shop's own currency: price guides from the photo reader are in it.
export const SHOP_CURRENCY = 'EUR';

export const LINKS = {
  about: `${SHOP}/pages/about-us`,
  // One page for designers and shops: how to sell through PPOEESQUE, and the sign-up.
  designers: `${SHOP}/?view=shops`,
  privacy: `${SHOP}/policies/privacy-policy`,
  account: `${SHOP}/account`,
  // The contact form at the bottom of the About page.
  contact: `${SHOP}/pages/about-us#contact`
};
