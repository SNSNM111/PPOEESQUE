import { Redirect } from 'expo-router';

/** Seller pages are gone: shoppers buy from PPOEESQUE and never see who sells a piece. An old link
 *  to /seller opens the member's own items, where their profile is. */
export default function Seller() {
  return <Redirect href="/my-items" />;
}
