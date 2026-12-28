import React, { useCallback, useEffect, useRef } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { getChristmasEveWishCopy } from '../hooks/useSeasonalNotifications';
import { softShadow } from '../utils/shadows';

const VIRLA_ICON = require('../../assets/images/splash-icon.png');

interface ChristmasEveEntryModalProps {
  visible: boolean;
  userName?: string | null;
  role?: string | null;
  isPreview?: boolean;
  onDismiss: () => void;
}

interface ParticleConfig {
  id: number;
  xRatio: number;
  size: number;
  duration: number;
  delay: number;
  sway: number;
  opacity: number;
  kind: 'snow' | 'star' | 'crimson';
}

const PARTICLES: ParticleConfig[] = [
  { id: 1, xRatio: 0.08, size: 7, duration: 5200, delay: 0, sway: 14, opacity: 0.85, kind: 'snow' },
  { id: 2, xRatio: 0.16, size: 11, duration: 6400, delay: 450, sway: -16, opacity: 0.9, kind: 'star' },
  { id: 3, xRatio: 0.25, size: 6, duration: 4900, delay: 900, sway: 12, opacity: 0.75, kind: 'snow' },
  { id: 4, xRatio: 0.34, size: 9, duration: 5800, delay: 200, sway: -14, opacity: 0.85, kind: 'crimson' },
  { id: 5, xRatio: 0.43, size: 8, duration: 5400, delay: 1100, sway: 16, opacity: 0.8, kind: 'snow' },
  { id: 6, xRatio: 0.52, size: 12, duration: 6100, delay: 650, sway: -12, opacity: 0.92, kind: 'star' },
  { id: 7, xRatio: 0.61, size: 6, duration: 4800, delay: 1400, sway: 14, opacity: 0.78, kind: 'snow' },
  { id: 8, xRatio: 0.70, size: 10, duration: 5900, delay: 300, sway: -15, opacity: 0.88, kind: 'star' },
  { id: 9, xRatio: 0.79, size: 7, duration: 5300, delay: 800, sway: 11, opacity: 0.82, kind: 'crimson' },
  { id: 10, xRatio: 0.88, size: 8, duration: 6200, delay: 150, sway: -14, opacity: 0.85, kind: 'snow' },
  { id: 11, xRatio: 0.94, size: 10, duration: 5600, delay: 1000, sway: 10, opacity: 0.85, kind: 'star' },
  { id: 12, xRatio: 0.20, size: 6, duration: 5700, delay: 1700, sway: -10, opacity: 0.72, kind: 'snow' },
  { id: 13, xRatio: 0.48, size: 7, duration: 5100, delay: 1950, sway: 12, opacity: 0.8, kind: 'snow' },
  { id: 14, xRatio: 0.76, size: 9, duration: 6300, delay: 1550, sway: -13, opacity: 0.86, kind: 'star' },
];

const AUTO_DISMISS_MS = 5200;

const FallingParticle: React.FC<{ config: ParticleConfig; screenWidth: number; screenHeight: number }> = ({
  config,
  screenWidth,
  screenHeight,
}) => {
  const translateY = useSharedValue(-40);
  const swayX = useSharedValue(0);

  useEffect(() => {
    translateY.value = -40;
    swayX.value = 0;

    translateY.value = withDelay(
      config.delay,
      withRepeat(
        withTiming(screenHeight + 40, {
          duration: config.duration,
          easing: Easing.linear,
        }),
        -1,
        false
      )
    );

    swayX.value = withDelay(
      config.delay,
      withRepeat(
        withSequence(
          withTiming(config.sway, { duration: config.duration / 2, easing: Easing.inOut(Easing.sin) }),
          withTiming(-config.sway, { duration: config.duration / 2, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      )
    );

    return () => {
      cancelAnimation(translateY);
      cancelAnimation(swayX);
    };
  }, [config.delay, config.duration, config.sway, screenHeight, swayX, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }, { translateX: swayX.value }],
  }));

  const leftPos = Math.max(12, Math.min(screenWidth - 24, config.xRatio * screenWidth));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: 0,
          left: leftPos,
          opacity: config.opacity,
        },
        animatedStyle,
      ]}
    >
      {config.kind === 'star' ? (
        <Svg width={config.size} height={config.size} viewBox="0 0 24 24">
          <Path
            d="M 12 0 C 12 6.627 17.373 12 24 12 C 17.373 12 12 17.373 12 24 C 12 17.373 6.627 12 0 12 C 6.627 12 12 6.627 12 0 Z"
            fill="#FBBF24"
          />
        </Svg>
      ) : config.kind === 'crimson' ? (
        <Svg width={config.size} height={config.size} viewBox="0 0 24 24">
          <Path
            d="M 12 0 C 12 6.627 17.373 12 24 12 C 17.373 12 12 17.373 12 24 C 12 17.373 6.627 12 0 12 C 6.627 12 12 6.627 12 0 Z"
            fill="#FB7185"
          />
        </Svg>
      ) : (
        <View
          style={{
            width: config.size,
            height: config.size,
            borderRadius: config.size / 2,
            backgroundColor: '#FFFFFF',
          }}
        />
      )}
    </Animated.View>
  );
};

/**
 * Festive full-screen Christmas Eve entry animation overlay shown when entering Home.
 */
export const ChristmasEveEntryModal: React.FC<ChristmasEveEntryModalProps> = ({
  visible,
  userName,
  role,
  isPreview = false,
  onDismiss,
}) => {
  const { width, height } = useWindowDimensions();
  const isClosingRef = useRef(false);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const backdropOpacity = useSharedValue(0);
  const cardScale = useSharedValue(0.88);
  const cardOpacity = useSharedValue(0);
  const cardTranslateY = useSharedValue(22);
  const emblemScale = useSharedValue(0.5);
  const emblemHaloScale = useSharedValue(0.95);
  const textOpacity = useSharedValue(0);
  const textTranslateY = useSharedValue(12);
  const progressRatio = useSharedValue(1);

  const copy = getChristmasEveWishCopy(userName, role);
  const cardWidth = Math.min(width - 40, 360);

  const handleDismiss = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;

    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }

    backdropOpacity.value = withTiming(0, { duration: 260, easing: Easing.in(Easing.cubic) });
    cardOpacity.value = withTiming(0, { duration: 240, easing: Easing.in(Easing.cubic) });
    cardScale.value = withTiming(0.94, { duration: 240, easing: Easing.in(Easing.cubic) });
    cardTranslateY.value = withTiming(12, { duration: 240, easing: Easing.in(Easing.cubic) });

    closeTimerRef.current = setTimeout(() => {
      onDismiss();
    }, 260);
  }, [backdropOpacity, cardOpacity, cardScale, cardTranslateY, onDismiss]);

  useEffect(() => {
    if (!visible) return;

    isClosingRef.current = false;

    backdropOpacity.value = 0;
    cardScale.value = 0.88;
    cardOpacity.value = 0;
    cardTranslateY.value = 22;
    emblemScale.value = 0.55;
    emblemHaloScale.value = 0.95;
    textOpacity.value = 0;
    textTranslateY.value = 12;
    progressRatio.value = 1;

    backdropOpacity.value = withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) });
    cardOpacity.value = withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) });
    cardScale.value = withSpring(1, { damping: 14, stiffness: 150 });
    cardTranslateY.value = withSpring(0, { damping: 16, stiffness: 140 });

    emblemScale.value = withDelay(120, withSpring(1, { damping: 11, stiffness: 160 }));
    emblemHaloScale.value = withDelay(
      250,
      withRepeat(
        withSequence(
          withTiming(1.12, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.96, { duration: 1500, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      )
    );

    textOpacity.value = withDelay(200, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
    textTranslateY.value = withDelay(200, withSpring(0, { damping: 16, stiffness: 150 }));

    progressRatio.value = withTiming(0, { duration: AUTO_DISMISS_MS, easing: Easing.linear });
    autoTimerRef.current = setTimeout(() => {
      handleDismiss();
    }, AUTO_DISMISS_MS);

    return () => {
      if (autoTimerRef.current) {
        clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      cancelAnimation(emblemHaloScale);
      cancelAnimation(progressRatio);
    };
  }, [
    backdropOpacity,
    cardOpacity,
    cardScale,
    cardTranslateY,
    emblemHaloScale,
    emblemScale,
    handleDismiss,
    progressRatio,
    textOpacity,
    textTranslateY,
    visible,
  ]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ scale: cardScale.value }, { translateY: cardTranslateY.value }],
  }));

  const emblemStyle = useAnimatedStyle(() => ({
    transform: [{ scale: emblemScale.value }],
  }));

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ scale: emblemHaloScale.value }],
  }));

  const textBlockStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [{ translateY: textTranslateY.value }],
  }));

  const progressStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: progressRatio.value }],
  }));

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={handleDismiss}>
      <View style={styles.root}>
        {/* Frosted Midnight Scrim */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleDismiss} />
        </Animated.View>

        {/* Falling Snowflakes & Golden Virla Sparkles */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {PARTICLES.map((particle) => (
            <FallingParticle key={particle.id} config={particle} screenWidth={width} screenHeight={height} />
          ))}
        </View>

        {/* Centered Festive Wish Card */}
        <Animated.View
          style={[
            styles.card,
            { width: cardWidth },
            softShadow({ color: '#0F172A', opacity: 0.25, radius: 28, offsetY: 12 }),
            cardStyle,
          ]}
        >
          {/* Warm Festive Radial Glow Header */}
          <View style={styles.cardGlowLayer} pointerEvents="none">
            <Svg width="100%" height="100%">
              <Defs>
                <RadialGradient id="eveCardHalo" cx="50%" cy="18%" r="72%">
                  <Stop offset="0%" stopColor="#FDE68A" stopOpacity="0.48" />
                  <Stop offset="45%" stopColor="#FECDD3" stopOpacity="0.28" />
                  <Stop offset="100%" stopColor="#FFFDFB" stopOpacity="0" />
                </RadialGradient>
                <LinearGradient id="eveRibbonGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor="#E11D48" />
                  <Stop offset="100%" stopColor="#F59E0B" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#eveCardHalo)" />
            </Svg>
          </View>

          {/* Subtle Close Button */}
          <Pressable
            onPress={handleDismiss}
            hitSlop={12}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Close Christmas Eve greeting"
          >
            <Feather name="x" size={16} color="#64748B" />
          </Pressable>

          {/* Animated Festive Virla Icon + Santa Cap Emblem */}
          <View style={styles.emblemArea}>
            <Animated.View style={[styles.haloCircle, haloStyle]}>
              <Svg width={120} height={120} viewBox="0 0 120 120">
                <Defs>
                  <RadialGradient id="emblemHaloGrad" cx="50%" cy="50%" r="50%">
                    <Stop offset="0%" stopColor="#F59E0B" stopOpacity="0.34" />
                    <Stop offset="55%" stopColor="#FB7185" stopOpacity="0.2" />
                    <Stop offset="100%" stopColor="#FFFDFB" stopOpacity="0" />
                  </RadialGradient>
                </Defs>
                <Circle cx="60" cy="60" r="58" fill="url(#emblemHaloGrad)" />
              </Svg>
            </Animated.View>

            <Animated.View style={[styles.medallionWrapper, emblemStyle]}>
              {/* White Gold-Rimmed Medallion */}
              <View style={styles.virlaMedallion}>
                <Image
                  source={VIRLA_ICON}
                  style={{ width: 38, height: 38, resizeMode: 'contain' }}
                />
              </View>

              {/* Tilted Santa Cap & Golden Twinkle Overlay */}
              <View pointerEvents="none" style={styles.santaOverlay}>
                <Svg width={96} height={96} viewBox="0 0 96 96">
                  <Defs>
                    <LinearGradient id="eveSantaCapGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <Stop offset="0%" stopColor="#FB7185" />
                      <Stop offset="50%" stopColor="#DC2626" />
                      <Stop offset="100%" stopColor="#991B1B" />
                    </LinearGradient>
                  </Defs>

                  {/* Tilted Santa Claus Cap perched on top-right of the Virla Medallion */}
                  <Path
                    d="M 32 30 C 33 14, 45 5, 58 6 C 69 7, 76 14, 77 24 C 71 20.5, 66 23, 62 30 Z"
                    fill="url(#eveSantaCapGrad)"
                    stroke="#991B1B"
                    strokeWidth={1.1}
                    strokeLinejoin="round"
                  />
                  <Path
                    d="M 38 23 C 40 14, 46 10, 54 10"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeOpacity={0.45}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                  {/* Fluffy White Fur Brim */}
                  <Path
                    d="M 30 28 C 34 26, 39 27.5, 43 26.5 C 47 25.5, 51 27.5, 55 26.5 C 59 25.5, 63 27, 64 30.5 C 64.5 34, 60 36, 55 35.5 C 50 35, 46 36.5, 41 35.5 C 36 35, 31 36, 28.5 34 C 26.5 32.2, 27 29.2, 30 28 Z"
                    fill="#FFFFFF"
                    stroke="#E2E8F0"
                    strokeWidth={1.2}
                  />
                  {/* Pom-Pom */}
                  <Circle cx="77.5" cy="25.5" r="5.6" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth={1.2} />

                  {/* Accent Golden Twinkle Stars */}
                  <Path
                    d="M 15 26 C 15 29.3 17.7 32 21 32 C 17.7 32 15 34.7 15 38 C 15 34.7 12.3 32 9 32 C 12.3 32 15 29.3 15 26 Z"
                    fill="#F59E0B"
                  />
                  <Path
                    d="M 83 56 C 83 58.5 85 60.5 87.5 60.5 C 85 60.5 83 62.5 83 65 C 83 62.5 81 60.5 78.5 60.5 C 81 60.5 83 58.5 83 56 Z"
                    fill="#FBBF24"
                  />
                </Svg>
              </View>
            </Animated.View>
          </View>

          {/* Personalized Christmas Eve Wish Copy */}
          <Animated.View style={[styles.textContainer, textBlockStyle]}>
            <View style={styles.badgeRow}>
              <View style={styles.badgePill}>
                <Text style={styles.badgeText}>
                  {isPreview ? `${copy.badge} • Preview` : copy.badge}
                </Text>
              </View>
            </View>

            <Text style={styles.title}>{copy.title}</Text>
            <Text style={styles.wishMessage}>{copy.message}</Text>
            <Text style={styles.subtext}>{copy.subtext}</Text>
          </Animated.View>

          {/* Continue CTA */}
          <Pressable
            onPress={handleDismiss}
            style={({ pressed }) => [styles.ctaButton, pressed && { opacity: 0.88, transform: [{ scale: 0.98 }] }]}
          >
            <Text style={styles.ctaText}>{copy.ctaLabel}</Text>
            <Feather name="arrow-right" size={15} color="#FFFFFF" />
          </Pressable>

          {/* Subtle Auto-Dismiss Progress Hairline */}
          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, progressStyle]} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  scrim: {
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
  },
  card: {
    backgroundColor: '#FFFDFB',
    borderRadius: 32,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.28)',
    paddingTop: 28,
    paddingBottom: 24,
    paddingHorizontal: 24,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  cardGlowLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 190,
  },
  closeButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(241, 245, 249, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  emblemArea: {
    width: 120,
    height: 108,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  haloCircle: {
    position: 'absolute',
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medallionWrapper: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  virlaMedallion: {
    marginTop: 14,
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: '#FFFFFF',
    borderWidth: 2.2,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#E11D48',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  santaOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 96,
    height: 96,
  },
  textContainer: {
    alignItems: 'center',
    width: '100%',
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  badgePill: {
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: '#BE123C',
  },
  title: {
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.4,
    color: '#0F172A',
    textAlign: 'center',
  },
  wishMessage: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 16,
    lineHeight: 22,
    color: '#E11D48',
    textAlign: 'center',
  },
  subtext: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  ctaButton: {
    marginTop: 22,
    width: '100%',
    backgroundColor: '#E11D48',
    borderRadius: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: '#FCE7F3',
  },
  progressFill: {
    width: '100%',
    height: '100%',
    backgroundColor: '#E11D48',
  },
});
