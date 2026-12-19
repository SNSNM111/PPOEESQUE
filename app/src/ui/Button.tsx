import { StyleSheet, Text, type PressableProps, type StyleProp, type ViewStyle, ActivityIndicator } from 'react-native';
import { C, F, em } from './theme';
import { Press } from './Motion';

type Props = Omit<PressableProps, 'style'> & {
  title: string;
  kind?: 'solid' | 'ghost' | 'light' | 'link';
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** The website's square black button with spaced capitals; "ghost" is outlined, "light" is white. */
export function Button({ title, kind = 'solid', busy, style, disabled, ...p }: Props) {
  const solid = kind === 'solid', light = kind === 'light', link = kind === 'link';
  return (
    <Press
      accessibilityRole="button"
      disabled={disabled || busy}
      scale={link ? 0.96 : 0.98}
      {...p}
      style={[
        link ? s.link : s.btn,
        solid && s.solid,
        light && s.light,
        kind === 'ghost' && s.ghost,
        disabled && { opacity: 0.4 },
        style
      ]}
    >
      {busy ? (
        <ActivityIndicator color={solid ? C.white : C.ink} />
      ) : (
        <Text style={[link ? s.linkText : s.text, solid && { color: C.white }]}>{title}</Text>
      )}
    </Press>
  );
}

const s = StyleSheet.create({
  btn: { minHeight: 52, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.ink },
  solid: { backgroundColor: C.ink },
  ghost: { backgroundColor: 'transparent' },
  light: { backgroundColor: C.white, borderColor: C.white },
  text: { fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.2), textTransform: 'uppercase', color: C.ink },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontFamily: F.medium, fontSize: 11, letterSpacing: em(11, 0.16), textTransform: 'uppercase', color: C.ink, textDecorationLine: 'underline' }
});
