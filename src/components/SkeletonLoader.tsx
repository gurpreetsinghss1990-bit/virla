import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

const shimmerColor = '#E2E8F0';

interface SkeletonLoaderProps {
  layout?: 'home' | 'bookings' | 'workout-detail' | 'session-detail';
}

export function SkeletonLoader({ layout = 'home' }: SkeletonLoaderProps) {
  const insets = useSafeAreaInsets();
  // UI-thread shimmer: the skeleton stays smooth while the JS thread is busy
  // loading the session data.
  const shimmer = useSharedValue(0.3);

  useEffect(() => {
    shimmer.value = withRepeat(
      withTiming(0.7, { duration: 800, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    return () => cancelAnimation(shimmer);
  }, [shimmer]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: shimmer.value }));

  const renderHomeSkeleton = () => (
    <View className="flex-1 bg-[#F8F9FB] px-6 pt-6 gap-6">
      {/* Greeter Section */}
      <View className="gap-2">
        <Animated.View style={animatedStyle} className="h-6 w-[55%] bg-zinc-200 rounded-lg" />
        <Animated.View style={animatedStyle} className="h-4 w-[75%] bg-zinc-200 rounded-md" />
      </View>

      {/* Hero Card */}
      <Animated.View style={animatedStyle} className="h-40 w-full bg-zinc-200 rounded-[28px]" />

      {/* Row of Horizontal Items Title */}
      <Animated.View style={animatedStyle} className="h-5 w-[35%] bg-zinc-200 rounded-md mt-4" />

      {/* Horizontal Scroll items placeholders */}
      <View className="flex-row gap-4">
        <Animated.View style={animatedStyle} className="h-48 w-60 bg-zinc-200 rounded-[20px]" />
        <Animated.View style={animatedStyle} className="h-48 w-40 bg-zinc-200 rounded-[20px]" />
      </View>
    </View>
  );

  const renderBookingsSkeleton = () => (
    <View className="flex-1 bg-[#F8F9FB] px-6 pt-6 gap-6">
      {/* Header */}
      <View className="gap-2">
        <Animated.View style={animatedStyle} className="h-4 w-[25%] bg-zinc-200 rounded-md" />
        <Animated.View style={animatedStyle} className="h-8 w-[60%] bg-zinc-200 rounded-lg" />
      </View>

      {/* Tab Capsule Filter Bar */}
      <Animated.View style={animatedStyle} className="h-14 w-full bg-zinc-200 rounded-2xl" />

      {/* Sessions list */}
      <View className="gap-4">
        {[1, 2, 3].map((key) => (
          <Animated.View
            key={key}
            style={animatedStyle}
            className="h-32 w-full bg-zinc-200 rounded-[24px]"
          />
        ))}
      </View>
    </View>
  );

  const renderWorkoutDetailSkeleton = () => (
    <View className="flex-1 bg-white">
      {/* Top Hero Image Placeholder */}
      <Animated.View style={animatedStyle} className="h-80 w-full bg-zinc-200" />

      {/* Content wrapper */}
      <View className="p-6 gap-6">
        <View className="gap-2.5">
          <Animated.View style={animatedStyle} className="h-8 w-[45%] bg-zinc-200 rounded-lg" />
          <Animated.View style={animatedStyle} className="h-4 w-[30%] bg-zinc-200 rounded-md" />
        </View>

        <Animated.View style={animatedStyle} className="h-5 w-[90%] bg-zinc-200 rounded-md" />
        <Animated.View style={animatedStyle} className="h-5 w-[80%] bg-zinc-200 rounded-md" />

        {/* Benefits bullets */}
        <View className="gap-3 mt-4">
          <Animated.View style={animatedStyle} className="h-12 w-full bg-zinc-150 rounded-2xl" />
          <Animated.View style={animatedStyle} className="h-12 w-full bg-zinc-150 rounded-2xl" />
          <Animated.View style={animatedStyle} className="h-12 w-full bg-zinc-150 rounded-2xl" />
        </View>
      </View>
    </View>
  );

  const renderSessionDetailSkeleton = () => (
    <View style={{ flex: 1, backgroundColor: '#FAFAFC' }}>
      {/* White Stitch Header */}
      <View
        style={{
          paddingTop: insets.top,
          backgroundColor: '#FFFFFF',
          borderBottomWidth: 1,
          borderBottomColor: '#E2E8F0',
        }}
      >
        <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 }}>
          <Animated.View style={[animatedStyle, { width: 28, height: 28, borderRadius: 14, backgroundColor: shimmerColor }]} />
          <Animated.View style={[animatedStyle, { width: 120, height: 18, borderRadius: 6, backgroundColor: shimmerColor }]} />
          <Animated.View style={[animatedStyle, { width: 68, height: 30, borderRadius: 999, backgroundColor: shimmerColor }]} />
        </View>
      </View>

      {/* Body matching exact Stitch session-detail layout */}
      <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 20 }}>
        {/* Top 2 equal-height pills: About Trainer & Session Timeline */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[1, 2].map((key) => (
            <View
              key={key}
              style={{
                flex: 1,
                height: 46,
                borderRadius: 999,
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#E2E8F0',
                paddingHorizontal: 14,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Animated.View style={[animatedStyle, { width: 20, height: 20, borderRadius: 10, backgroundColor: shimmerColor }]} />
              <Animated.View style={[animatedStyle, { flex: 1, height: 12, borderRadius: 6, backgroundColor: shimmerColor }]} />
            </View>
          ))}
        </View>

        {/* Live Concierge Status block */}
        <View style={{ gap: 8, paddingVertical: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Animated.View style={[animatedStyle, { width: 140, height: 12, borderRadius: 6, backgroundColor: shimmerColor }]} />
            <Animated.View style={[animatedStyle, { width: 82, height: 22, borderRadius: 999, backgroundColor: shimmerColor }]} />
          </View>
          <Animated.View style={[animatedStyle, { width: '65%', height: 24, borderRadius: 8, backgroundColor: shimmerColor }]} />
        </View>

        {/* Session Overview header + white card */}
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Animated.View style={[animatedStyle, { width: 125, height: 13, borderRadius: 6, backgroundColor: shimmerColor }]} />
            <Animated.View style={[animatedStyle, { width: 105, height: 22, borderRadius: 999, backgroundColor: shimmerColor }]} />
          </View>

          <View
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: 20,
              borderWidth: 1,
              borderColor: '#E2E8F0',
              paddingHorizontal: 18,
              paddingVertical: 6,
            }}
          >
            {[0, 1, 2, 3, 4].map((row, idx, arr) => (
              <View
                key={row}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingVertical: 14,
                  borderBottomWidth: idx === arr.length - 1 ? 0 : 1,
                  borderBottomColor: '#F1F5F9',
                }}
              >
                <Animated.View style={[animatedStyle, { width: 84, height: 11, borderRadius: 5, backgroundColor: shimmerColor }]} />
                <Animated.View style={[animatedStyle, { width: idx % 2 === 0 ? 130 : 95, height: 13, borderRadius: 6, backgroundColor: shimmerColor }]} />
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );

  switch (layout) {
    case 'bookings':
      return renderBookingsSkeleton();
    case 'workout-detail':
      return renderWorkoutDetailSkeleton();
    case 'session-detail':
      return renderSessionDetailSkeleton();
    case 'home':
    default:
      return renderHomeSkeleton();
  }
}
