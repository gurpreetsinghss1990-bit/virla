import { Text as RNText, StyleSheet, TextProps, TextStyle } from 'react-native';
import { useUserStore } from '../store/userStore';

const OUTFIT_FONT_MAP: Record<string, string> = {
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

// Cache of weight-to-font mapping for Inter (user side)
const INTER_FONT_MAP: Record<string, string> = {
  '100': 'Inter_100Thin',
  '200': 'Inter_200ExtraLight',
  '300': 'Inter_300Light',
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
  '800': 'Inter_800ExtraBold',
  '900': 'Inter_900Black',
  normal: 'Inter_400Regular',
  bold: 'Inter_700Bold',
};

let isGlobalTextConfigured = false;

export function configureGlobalInterFont() {
  if (isGlobalTextConfigured) return;
  isGlobalTextConfigured = true;

  const originalRender = (RNText as any).render;
  if (!originalRender) return;

  (RNText as any).render = function (props: TextProps, ref: any) {
    const flatStyle: TextStyle = StyleSheet.flatten(props?.style) || {};

    // Preserve custom font if explicitly set (e.g. PlaywriteCAGuides, monospace, or brand font)
    if (flatStyle.fontFamily && flatStyle.fontFamily !== 'System' && flatStyle.fontFamily !== 'normal') {
      return originalRender.call(this, props, ref);
    }

    const isTrainerMode = useUserStore.getState().role === 'trainer';
    const weightKey = String(flatStyle.fontWeight || '400');
    const fontFamily = isTrainerMode
      ? OUTFIT_FONT_MAP[weightKey] || 'Outfit_400Regular'
      : INTER_FONT_MAP[weightKey] || 'Inter_400Regular';

    // Font files already carry their weight; remove synthetic weight simulation.
    const enhancedStyle: TextStyle = {
      ...flatStyle,
      fontFamily,
      fontWeight: undefined,
    };

    const newProps = {
      ...props,
      style: enhancedStyle,
    };

    return originalRender.call(this, newProps, ref);
  };
}
