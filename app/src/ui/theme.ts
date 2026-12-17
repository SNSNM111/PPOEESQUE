import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

// The website's look: black on white, one typeface (Geist), small spaced capitals for labels.
export const C = {
  ink: '#000000',
  mut: '#6f6f6f',
  line: '#e4e4e4',
  soft: '#f3f3f1',
  white: '#ffffff',
  sale: '#b3261e'
};

export const F = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium'
};

export const GUTTER = 20;
export const MAX = 720;

// Letter spacing in React Native is in points, not em.
export const em = (size: number, e: number) => size * e;

export const shadow = Platform.select({
  ios: { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 12 } },
  android: { elevation: 6 },
  default: {}
});

/**
 * Screen width. The web build is pre-rendered at a phone width with no screen, and the browser keeps
 * that first layout unless something changes after it loads. So on the web the first pass repeats the
 * phone width, and the real width follows straight after; phones and tablets get the real width at once.
 */
export function useWidth() {
  const { width } = useWindowDimensions();
  const [loaded, setLoaded] = useState(Platform.OS !== 'web');
  useEffect(() => setLoaded(true), []);
  return (loaded && width) || 390;
}
