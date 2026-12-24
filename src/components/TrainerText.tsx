import React from 'react';
import { Text as RNText, StyleSheet, type TextStyle } from 'react-native';
import { isLoaded as isFontLoaded } from 'expo-font';
import { useUserStore } from '../store/userStore';

const OUTFIT_BY_WEIGHT: Record<string, string> = {
  '100': 'Outfit_400Regular',
  '200': 'Outfit_400Regular',
  '300': 'Outfit_400Regular',
  '400': 'Outfit_400Regular',
  normal: 'Outfit_400Regular',
  '500': 'Outfit_500Medium',
  '600': 'Outfit_600SemiBold',
  '700': 'Outfit_700Bold',
  bold: 'Outfit_700Bold',
  '800': 'Outfit_800ExtraBold',
  '900': 'Outfit_800ExtraBold',
  black: 'Outfit_800ExtraBold',
};

const CLASS_WEIGHT: Record<string, string> = {
  thin: '300',
  light: '300',
  normal: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  black: '900',
};

function weightFromClassName(className?: string) {
  if (!className) return undefined;
  let weight: string | undefined;
  for (const token of className.split(/\s+/)) {
    const base = token.includes(':') ? token.slice(token.lastIndexOf(':') + 1) : token;
    if (!base.startsWith('font-')) continue;
    const mapped = CLASS_WEIGHT[base.slice(5)];
    if (mapped) weight = mapped;
  }
  return weight;
}

type Props = React.ComponentProps<typeof RNText> & { className?: string };

export const Text = React.forwardRef<any, Props>(function TrainerAwareText(
  { style, className, ...rest },
  ref
) {
  const role = useUserStore.getState().role;
  if (role !== 'trainer') {
    return <RNText ref={ref} {...rest} className={className} style={style} />;
  }

  const flat = (StyleSheet.flatten(style) || {}) as TextStyle;
  const hasExplicitFont =
    !!flat.fontFamily && flat.fontFamily !== 'System' && flat.fontFamily !== 'normal';
  if (hasExplicitFont) {
    return <RNText ref={ref} {...rest} className={className} style={style} />;
  }

  const weight =
    flat.fontWeight !== undefined
      ? String(flat.fontWeight)
      : weightFromClassName(className) || '400';
  const fontFamily = OUTFIT_BY_WEIGHT[weight] || OUTFIT_BY_WEIGHT['400'];

  let fontReady = false;
  try {
    fontReady = isFontLoaded(fontFamily);
  } catch {
    fontReady = false;
  }

  // If the weight-specific font is not registered yet, keep the original fontWeight so bold text never falls back to regular.
  if (!fontReady) {
    return <RNText ref={ref} {...rest} className={className} style={style} />;
  }

  return (
    <RNText
      ref={ref}
      {...rest}
      className={className}
      style={[style, { fontFamily, fontWeight: undefined }]}
    />
  );
});
