import React, { useCallback } from 'react';
import { View, Text, Pressable } from 'react-native';
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withSequence,
  Easing,
  ReduceMotion,
} from 'react-native-reanimated';
import { Feather, Ionicons } from '@expo/vector-icons';
import Svg, { Path, Polygon, Polyline, Defs, LinearGradient, Stop, Rect, Circle } from 'react-native-svg';
import { softShadow } from '../../utils/shadows';

export interface ClientVirlaPassCardProps {
  effectiveCredits: number;
  membershipStatus: string;
  validTillText: string;
  onOpenWallet: () => void;
}

export const ClientVirlaPassCard = React.memo(function ClientVirlaPassCard({
  effectiveCredits,
  membershipStatus,
  validTillText,
  onOpenWallet,
}: ClientVirlaPassCardProps) {
  // Shared values live 100% on native UI thread
  const layer1Y = useSharedValue(0);
  const layer2Y = useSharedValue(0);
  const layer3Y = useSharedValue(0);
  const creditsScale = useSharedValue(1);

  const sparkleProgress = useSharedValue(0);
  const sparkleAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: 1 + sparkleProgress.value * 0.35 },
      { rotate: `${sparkleProgress.value * 25}deg` },
    ],
  }));

  const handleSparklePress = useCallback(() => {
    sparkleProgress.value = withSequence(
      withTiming(1, { duration: 250, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.Never }),
      withTiming(0, { duration: 200, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.Never }),
      withTiming(1, { duration: 250, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.Never }),
      withSpring(0, { damping: 10, stiffness: 180, reduceMotion: ReduceMotion.Never })
    );
  }, [sparkleProgress]);

  const layer1Style = useAnimatedStyle(() => ({
    transform: [{ translateY: layer1Y.value }],
  }));

  const layer2Style = useAnimatedStyle(() => ({
    transform: [{ translateY: layer2Y.value }],
  }));

  const layer3Style = useAnimatedStyle(() => ({
    transform: [{ translateY: layer3Y.value }],
  }));

  const creditsContainerAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: creditsScale.value }],
  }));

  // Pure UI-thread bounce on tap with ReduceMotion.Never so iOS never drops/snaps frames
  const playCreditsLayerBounce = useCallback(() => {
    layer1Y.value = withSequence(
      withTiming(4, { duration: 110, easing: Easing.bezier(0.25, 0.1, 0.25, 1), reduceMotion: ReduceMotion.Never }),
      withTiming(5.5, { duration: 80, reduceMotion: ReduceMotion.Never }),
      withSpring(0, { damping: 9, stiffness: 180, mass: 0.7, reduceMotion: ReduceMotion.Never })
    );

    layer2Y.value = withSequence(
      withTiming(0, { duration: 70, reduceMotion: ReduceMotion.Never }),
      withTiming(3, { duration: 110, easing: Easing.bezier(0.25, 0.1, 0.25, 1), reduceMotion: ReduceMotion.Never }),
      withSpring(0, { damping: 10, stiffness: 170, mass: 0.7, reduceMotion: ReduceMotion.Never })
    );

    layer3Y.value = withSequence(
      withTiming(0, { duration: 120, reduceMotion: ReduceMotion.Never }),
      withTiming(1.5, { duration: 80, reduceMotion: ReduceMotion.Never }),
      withSpring(0, { damping: 11, stiffness: 160, mass: 0.7, reduceMotion: ReduceMotion.Never })
    );

    creditsScale.value = withSequence(
      withTiming(0.95, { duration: 90, reduceMotion: ReduceMotion.Never }),
      withSpring(1.04, { damping: 10, stiffness: 220, reduceMotion: ReduceMotion.Never }),
      withSpring(1, { damping: 12, stiffness: 180, reduceMotion: ReduceMotion.Never })
    );
  }, [layer1Y, layer2Y, layer3Y, creditsScale]);

  let passTier = 'STANDARD';
  let passColor = '#F59E0B';
  if (effectiveCredits <= 0) {
    passTier = 'STANDARD';
    passColor = '#94A3B8';
  } else if (effectiveCredits >= 15) {
    passTier = 'ELITE';
    passColor = '#F59E0B';
  } else if (effectiveCredits >= 12) {
    passTier = 'ACTIVE PASS';
    passColor = '#D97706';
  } else if (effectiveCredits >= 8) {
    passTier = 'STARTER PASS';
    passColor = '#D97706';
  } else {
    const status = (membershipStatus || '').trim().toUpperCase();
    passTier = status && status !== 'STANDARD' && status !== 'NONE' ? status : 'PREMIUM';
    passColor = '#F59E0B';
  }

  return (
    <Pressable onPress={onOpenWallet} style={{ marginBottom: 16 }}>
      {({ pressed }) => (
        <View style={{ opacity: pressed ? 0.96 : 1 }}>
          <View
            style={{
              borderRadius: 24,
              padding: 20,
              backgroundColor: '#FFFFFF',
              borderWidth: 2,
              borderColor: 'rgba(15, 23, 42, 0.7)',
              position: 'relative',
              overflow: 'hidden',
              zIndex: 2,
              ...softShadow({ color: '#0F172A', opacity: 0.1, radius: 14, offsetY: 4 }),
            }}
          >
      <Svg width="100%" height="100%" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
        <Defs>
          <LinearGradient id="passCardBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FEF3C7" stopOpacity={0.55} />
            <Stop offset="45%" stopColor="#FFFFFF" stopOpacity={0.4} />
            <Stop offset="100%" stopColor="#F8FAFC" stopOpacity={0.48} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#passCardBg)" />
      </Svg>

      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
        <Svg width="100%" height="100%" viewBox="0 0 320 160" fill="none">
          {[30, 54, 78, 102, 126, 150, 174, 198, 222, 246, 270, 294, 318, 342].map((r, i) => (
            <Circle
              key={i}
              cx={0}
              cy={160}
              r={r}
              stroke="rgba(56, 189, 248, 0.16)"
              strokeWidth={1}
              fill="none"
            />
          ))}
          <Path d="M 0 160 C 80 140 160 80 320 20" stroke="rgba(13, 148, 136, 0.22)" strokeWidth="1" strokeDasharray="2.5,3" />
          <Path d="M 0 130 C 100 115 190 60 320 40" stroke="rgba(13, 148, 136, 0.18)" strokeWidth="1" strokeDasharray="2.5,3" />
          <Path d="M 0 100 C 120 90 220 40 320 60" stroke="rgba(13, 148, 136, 0.14)" strokeWidth="1" strokeDasharray="2.5,3" />
        </Svg>
      </View>

      <View pointerEvents="none" style={{ position: 'absolute', top: -35, right: -35, width: 175, height: 175 }}>
        <Svg width="100%" height="100%" viewBox="0 0 175 175">
          <Defs>
            <LinearGradient id="passCardRoseGlow" x1="100%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#E11D48" stopOpacity={0.22} />
              <Stop offset="45%" stopColor="#F43F5E" stopOpacity={0.1} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="175" height="175" fill="url(#passCardRoseGlow)" />
        </Svg>
      </View>

      <View className="flex-row justify-between items-start z-10">
        <Pressable onPress={handleSparklePress}>
          <View className="flex-row items-center gap-1.5">
            <Reanimated.View style={sparkleAnimatedStyle}>
              <Ionicons name="star" size={13} color="#F59E0B" />
            </Reanimated.View>
            <Text
              style={{ fontFamily: 'Outfit_700Bold' }}
              className="text-[#F59E0B] text-[11px] font-bold uppercase tracking-wider"
            >
              VIRLA PASS
            </Text>
          </View>
          <Text
            style={{ fontFamily: 'Outfit_800ExtraBold', color: passColor }}
            className="text-2xl mt-0.5 tracking-wider font-extrabold"
          >
            {passTier}
          </Text>
        </Pressable>

        <Pressable onPress={playCreditsLayerBounce} className="flex-row items-center">
          <Reanimated.View
            style={[
              { flexDirection: 'row', alignItems: 'center' },
              creditsContainerAnimatedStyle,
            ]}
          >
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                backgroundColor: 'rgba(255, 255, 255, 0.85)',
                borderWidth: 1,
                borderColor: 'rgba(15, 23, 42, 0.08)',
                justifyContent: 'center',
                alignItems: 'center',
                overflow: 'hidden',
              }}
            >
              <Reanimated.View style={[{ position: 'absolute', top: 5, left: 5 }, layer1Style]}>
                <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                  <Polygon
                    points="12 2 2 7 12 12 22 7 12 2"
                    stroke="#0F172A"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </Reanimated.View>

              <Reanimated.View style={[{ position: 'absolute', top: 5, left: 5 }, layer2Style]}>
                <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                  <Polyline
                    points="2 12 12 17 22 12"
                    stroke="#0F172A"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </Reanimated.View>

              <Reanimated.View style={[{ position: 'absolute', top: 5, left: 5 }, layer3Style]}>
                <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                  <Polyline
                    points="2 17 12 22 22 17"
                    stroke="#0F172A"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </Reanimated.View>
            </View>

            <View className="ml-2.5 flex-row items-baseline gap-1">
              <Text
                style={{ fontFamily: 'Outfit_800ExtraBold', color: '#0F172A', fontSize: 26, lineHeight: 30 }}
                className="font-extrabold tracking-tight"
              >
                {effectiveCredits}
              </Text>
              <Text
                style={{ fontFamily: 'Outfit_600SemiBold', color: '#334155', fontSize: 14, lineHeight: 18 }}
              >
                Credits
              </Text>
            </View>
          </Reanimated.View>
        </Pressable>
      </View>

      <View
        style={{
          height: 1,
          width: '100%',
          backgroundColor: 'rgba(15, 23, 42, 0.12)',
          marginVertical: 14,
        }}
      />

      <View className="flex-row justify-between items-end z-10 pt-0.5">
        <Pressable
          onPress={onOpenWallet}
          style={{
            width: 48,
            height: 48,
            borderRadius: 16,
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: 'rgba(226, 232, 240, 0.9)',
            alignItems: 'center',
            justifyContent: 'center',
            ...softShadow({ color: '#0F172A', opacity: 0.08, radius: 8, offsetY: 2 }),
          }}
        >
          <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
            <Rect x={3} y={3} width={7} height={7} rx={1.8} stroke="#0F172A" strokeWidth={2.4} />
            <Rect x={14} y={3} width={7} height={7} rx={1.8} stroke="#0F172A" strokeWidth={2.4} />
            <Rect x={14} y={14} width={7} height={7} rx={1.8} stroke="#0F172A" strokeWidth={2.4} />
            <Path d="M3 14h3v3H3zM7 17h3v3H7zM3 18h1v3H3zM10 14h1v1h-1zM18 10v1h1v-1z" stroke="#0F172A" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Pressable>

        <View className="items-end shrink-0 justify-end">
          <Pressable
            onPress={onOpenWallet}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={{ alignSelf: 'flex-end' }}
          >
            {({ pressed }) => (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'nowrap',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 6,
                  opacity: pressed ? 0.6 : 1,
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: 'Outfit_700Bold',
                    color: '#E11D48',
                    fontSize: 20,
                    lineHeight: 24,
                    letterSpacing: 0.3,
                    includeFontPadding: false,
                    flexShrink: 0,
                  }}
                >
                  View Wallet
                </Text>
                <Feather name="arrow-right" size={21} color="#E11D48" style={{ flexShrink: 0 }} />
              </View>
            )}
          </Pressable>
        </View>
      </View>
          </View>

          {/* Subtle extended dark tab flowing full-width with the Virla Pass card curve */}
          <View
            style={{
              marginTop: -24,
              paddingTop: 24,
              paddingBottom: 4,
              paddingHorizontal: 18,
              marginHorizontal: 0,
              backgroundColor: '#05070B',
              borderBottomLeftRadius: 24,
              borderBottomRightRadius: 24,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              zIndex: 1,
            }}
          >
            <View
              style={{
                width: 3.5,
                height: 3.5,
                borderRadius: 2,
                backgroundColor: '#FFFFFF',
              }}
            />
            <Text
              style={{
                fontFamily: 'Outfit_500Medium',
                fontSize: 10.5,
                letterSpacing: 0.6,
                color: '#FFFFFF',
              }}
            >
              Valid till :  {validTillText}
            </Text>
          </View>
        </View>
      )}
    </Pressable>
  );
});
