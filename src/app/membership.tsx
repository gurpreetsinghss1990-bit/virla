import { Feather, Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Platform, ScrollView, Text, Pressable, View } from 'react-native';
import AnimatedReanimated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withRepeat,
  FadeIn,
  FadeOut,
  ReduceMotion,
  Easing,
} from 'react-native-reanimated';
import { InteractionManager } from '../utils/interactionManager';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { PayPhiService } from '../services/payphiService';
import { useUserStore } from '../store/userStore';
import { useWalletStore } from '../store/walletStore';
import { PlanCard, type Plan } from '../components/PlanCard';
import { supabase } from '../database/supabaseClient';
import { Database } from '../database/Database';
import { refreshSessionToken } from '../services/DeviceSession';

import { softShadow } from '../utils/shadows';

const FIRST_SESSION_OFFER: Partial<Plan> = {
  price: '₹749',
  originalPrice: '₹1,499',
  savings: '50% off for the 1st order',
  gstText: '₹749 + 5% GST',
  gstVal: '₹37',
  amountVal: '₹749',
  finalPrice: '₹786',
  badge: '1ST BOOKING 50% OFF',
};

const withFirstSessionOffer = (plans: Plan[], eligible: boolean): Plan[] =>
  plans.map((plan) => (plan.id === 'plan-ind-1' && eligible ? { ...plan, ...FIRST_SESSION_OFFER } : plan));
const PLANS: Plan[] = [
  // Individual Plans (1 Person) - Image 1000080404.jpg
  // 8-Session Pack placed at the TOP as requested
  {
    id: 'plan-ind-2',
    name: '8-SESSION PACK',
    credits: 8,
    price: '₹9,800',
    originalPrice: '₹11,992',
    savings: 'Save ₹2,192 · 18% off',
    gstText: '₹9,800 + 5% GST',
    gstVal: '₹490',
    amountVal: '₹9,800',
    finalPrice: '₹10,290',
    perSessionText: '₹1,225 / session',
    idealFor: 'For consistent weekly workout routines',
    bulletPoints: [
      'Founding 100 exclusive offer (₹9,800)',
      'Save ₹2,192 vs single sessions',
      'Dedicated weekly coach tracking',
      'Priority slot reservation'
    ],
    badge: 'LAUNCH OFFER',
    ribbon: 'FOUNDING 100',
    category: 'individual',
    isHighlighted: true,
  },
  {
    id: 'plan-ind-1',
    name: 'SINGLE SESSION',
    credits: 1,
    price: '₹1,499',
    savings: 'Standard rate',
    gstText: '₹1,499 + 5% GST',
    gstVal: '₹75',
    amountVal: '₹1,499',
    finalPrice: '₹1,574',
    perSessionText: '1 session / 60 min',
    idealFor: 'For exploring private fitness at your doorstep',
    bulletPoints: [
      '1-on-1 private training (60 min)',
      'Certified doorstep trainer',
      'Full equipment included',
      'Flexible time slots'
    ],
    category: 'individual'
  },
  {
    id: 'plan-ind-3',
    name: '16-SESSION PACK',
    credits: 16,
    price: '₹18,000',
    originalPrice: '₹23,984',
    savings: 'Save ₹5,984 · 25% off',
    gstText: '₹18,000 + 5% GST',
    gstVal: '₹900',
    amountVal: '₹18,000',
    finalPrice: '₹18,900',
    perSessionText: '₹1,125 / session',
    idealFor: 'For serious fitness and progressive body goals',
    bulletPoints: [
      'Save ₹5,984 vs single bookings',
      'Structured progressive programming',
      'Dedicated trainer continuity',
      'Free session rescheduling'
    ],
    popular: true,
    badge: 'MOST POPULAR',
    ribbon: 'BEST RESULTS',
    category: 'individual'
  },
  {
    id: 'plan-ind-4',
    name: '32-SESSION PACK',
    credits: 32,
    price: '₹34,400',
    originalPrice: '₹47,968',
    savings: 'Save ₹13,568 · 28% off',
    gstText: '₹34,400 + 5% GST',
    gstVal: '₹1,720',
    amountVal: '₹34,400',
    finalPrice: '₹36,120',
    perSessionText: '₹1,075 / session',
    idealFor: 'For complete lifestyle transformation',
    bulletPoints: [
      'Lowest per-session rate (₹1,075)',
      'Save ₹13,568 across 32 sessions',
      'VIP coach dedicated matching',
      'Pause anytime within pack validity'
    ],
    badge: 'BEST VALUE',
    category: 'individual'
  },
  {
    id: 'plan-ind-addon-buddy',
    name: 'WORKOUT BUDDY',
    credits: 1,
    price: '₹499',
    savings: 'Bring a friend',
    gstText: '₹499 + 5% GST',
    gstVal: '₹25',
    amountVal: '₹499',
    finalPrice: '₹524',
    perSessionText: 'per session add-on',
    idealFor: 'Bring a partner or friend to your solo session',
    bulletPoints: [
      'Shared 60-min workout at same venue',
      'Train together with 1 private coach',
      'Valid as an add-on per session'
    ],
    badge: 'OPTIONAL ADD-ON',
    category: 'individual'
  },
  // Couple Plans (Train Together) - Image 1000080407.jpg
  {
    id: 'plan-cpl-1',
    name: 'COUPLE SINGLE',
    credits: 1,
    price: '₹1,899',
    savings: 'Train together',
    gstText: '₹1,899 + 5% GST',
    gstVal: '₹95',
    amountVal: '₹1,899',
    finalPrice: '₹1,994',
    perSessionText: 'for two participants',
    idealFor: 'Single trial workout session for two partners',
    bulletPoints: [
      '1 coach for two people (60 min)',
      'Same location doorstep session',
      'Tailored dual workout routine'
    ],
    category: 'couple'
  },
  {
    id: 'plan-cpl-2',
    name: '8-SESSION COUPLE',
    credits: 8,
    price: '₹13,000',
    originalPrice: '₹15,192',
    savings: 'Save ₹2,192 · 14% off',
    gstText: '₹13,000 + 5% GST',
    gstVal: '₹650',
    amountVal: '₹13,000',
    finalPrice: '₹13,650',
    perSessionText: '₹1,625 / session for two',
    idealFor: 'Couple entry package for regular joint workouts',
    bulletPoints: [
      '8 shared workouts for 2 people',
      'Save ₹2,192 vs single couple sessions',
      'Punctual doorstep trainer delivery'
    ],
    category: 'couple'
  },
  {
    id: 'plan-cpl-3',
    name: '16-SESSION COUPLE',
    credits: 16,
    price: '₹24,400',
    originalPrice: '₹30,384',
    savings: 'Save ₹5,984 · 20% off',
    gstText: '₹24,400 + 5% GST',
    gstVal: '₹1,220',
    amountVal: '₹24,400',
    finalPrice: '₹25,620',
    perSessionText: '₹1,525 / session for two',
    idealFor: 'Consistent shared training with maximum value',
    bulletPoints: [
      'Save ₹5,984 vs single couple sessions',
      '16 shared personal training workouts',
      'Progressive couples training program',
      'Priority slot matching'
    ],
    popular: true,
    badge: 'MOST POPULAR',
    ribbon: 'BEST VALUE',
    category: 'couple'
  },
  {
    id: 'plan-cpl-4',
    name: '32-SESSION COUPLE',
    credits: 32,
    price: '₹47,200',
    originalPrice: '₹60,768',
    savings: 'Save ₹13,568 · 22% off',
    gstText: '₹47,200 + 5% GST',
    gstVal: '₹2,360',
    amountVal: '₹47,200',
    finalPrice: '₹49,560',
    perSessionText: '₹1,475 / session for two',
    idealFor: 'Long-term joint transformation routine',
    bulletPoints: [
      'Lowest couple rate (₹1,475 / session)',
      'Save ₹13,568 across 32 workouts',
      'Dedicated premier couple trainer',
      'Full lifestyle consistency'
    ],
    badge: 'BEST VALUE',
    category: 'couple'
  }
];

export default function MembershipScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const footerInset = Math.max((insets.bottom || 0) + (Platform.OS === 'android' ? 24 : 8), Platform.OS === 'android' ? 36 : 14);
  const { creditBalance } = useWalletStore();
  const { user } = useUserStore();

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [activeCategory, setActiveCategory] = useState<'individual' | 'couple'>('individual');
  const [plans, setPlans] = useState<Plan[]>(() =>
    withFirstSessionOffer(
      PLANS,
      Boolean(user?.id) && Database.getProfile(user.id)?.firstSessionDiscountUsed !== true
    )
  );

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      const fetchPlans = async () => {
        const profile = user?.id ? Database.getProfile(user.id) : null;
        const eligible = Boolean(user?.id) && profile?.firstSessionDiscountUsed !== true;
        const requestPlans = () =>
          supabase.rpc('get_pricing_plans_for_user', { p_user_id: user?.id || null });

        try {
          let { data, error } = await requestPlans();

          const shownSinglePrice = Array.isArray(data)
            ? data.find((row: any) => row.id === 'plan-ind-1')?.price
            : null;
          if (user?.id && eligible && (error || shownSinglePrice === '₹1,499')) {
            if (await refreshSessionToken(user.id)) {
              ({ data, error } = await requestPlans());
            }
          }

          if (!error && data && data.length > 0 && mounted) {
            const mapped: Plan[] = data.map((row: any) => ({
              id: row.id,
              name: row.name,
              credits: row.credits,
              price: row.price,
              originalPrice: row.original_price ?? undefined,
              savings: row.savings ?? undefined,
              gstText: row.gst_text,
              gstVal: row.gst_val,
              amountVal: row.amount_val,
              finalPrice: row.final_price,
              perSessionText: row.per_session_text,
              idealFor: row.ideal_for,
              bulletPoints: Array.isArray(row.bullet_points) ? row.bullet_points : [],
              badge: row.badge ?? undefined,
              ribbon: row.ribbon ?? undefined,
              category: row.category,
              isHighlighted: Boolean(row.is_highlighted),
            }));
            setPlans(mapped);
          } else if (mounted) {
            setPlans(withFirstSessionOffer(PLANS, eligible));
          }
        } catch (err) {
          console.warn('[Membership] Failed to fetch pricing_plans from backend:', err);
          if (mounted) setPlans(withFirstSessionOffer(PLANS, eligible));
        }
      };
      fetchPlans();
      return () => {
        mounted = false;
      };
    }, [user?.id])
  );

  const activePlans = useMemo(() => {
    return plans.filter((p) => p.category === activeCategory);
  }, [activeCategory, plans]);

  // Selection states - null initially, user selects manually
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [checkoutActive, setCheckoutActive] = useState(false);
  const [isBenefitsExpanded, setIsBenefitsExpanded] = useState(false);

  const toggleBenefits = () => {
    setIsBenefitsExpanded((prev) => !prev);
  };

  // Physical spring for sliding pill
  const tabWidthShared = useSharedValue(0);
  const translateX = useSharedValue(0);

  useEffect(() => {
    if (tabWidthShared.value > 0) {
      const targetIdx = activeCategory === 'couple' ? 1 : 0;
      translateX.value = withSpring(targetIdx * tabWidthShared.value, {
        damping: 22,
        stiffness: 240,
        mass: 0.6,
        reduceMotion: ReduceMotion.Never,
      });
    }
  }, [activeCategory, tabWidthShared, translateX]);

  const animatedIndicatorStyle = useAnimatedStyle(() => ({
    width: tabWidthShared.value,
    transform: [{ translateX: translateX.value }],
  }));

  const handleSelectCategory = (cat: 'individual' | 'couple') => {
    if (tabWidthShared.value > 0) {
      const targetIdx = cat === 'couple' ? 1 : 0;
      translateX.value = withSpring(targetIdx * tabWidthShared.value, {
        damping: 22,
        stiffness: 240,
        mass: 0.6,
        reduceMotion: ReduceMotion.Never,
      });
    }
    setActiveCategory(cat);
    setSelectedPlan(null); // Keep unselected on tab change
    setBuddyNotice(false);
    // The other category has a different number of cards; without this the list can
    // stay scrolled past the new content and render a blank area.
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const [buddyNotice, setBuddyNotice] = useState(false);

  const handlePlanCardPress = (plan: Plan) => {
    setBuddyNotice(false);
    setSelectedPlan((prev) => (prev?.id === plan.id ? null : plan));
  };

  const handleBuddyBlocked = () => {
    setBuddyNotice(true);
  };

  // Reanimated UI-thread values
  const slideUpAnim = useSharedValue(600);
  const overlayOpacity = useSharedValue(0);
  const spinAnim = useSharedValue(0);
  const footerBarAnim = useSharedValue(0);

  useEffect(() => {
    footerBarAnim.value = withSpring(selectedPlan ? 1 : 0, {
      damping: 18,
      stiffness: 160,
      mass: 0.8,
      reduceMotion: ReduceMotion.Never,
    });
  }, [selectedPlan, footerBarAnim]);

  const animatedFooterBarStyle = useAnimatedStyle(() => {
    return {
      opacity: footerBarAnim.value,
      transform: [
        {
          translateY: (1 - footerBarAnim.value) * 50,
        },
      ],
    };
  });

  const animatedOverlayStyle = useAnimatedStyle(() => {
    return {
      opacity: overlayOpacity.value,
    };
  });

  const animatedSheetStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateY: slideUpAnim.value }],
    };
  });

  const animatedSpinStyle = useAnimatedStyle(() => {
    return {
      transform: [{ rotate: `${spinAnim.value * 360}deg` }],
    };
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  // Revolving spinning animation for the loader ring on UI thread
  useEffect(() => {
    if (isProcessing) {
      spinAnim.value = 0;
      spinAnim.value = withRepeat(
        withTiming(1, { duration: 900, easing: Easing.linear, reduceMotion: ReduceMotion.Never }),
        -1,
        false
      );
    } else {
      spinAnim.value = 0;
    }
  }, [isProcessing, spinAnim]);

  // Hardware back button: close payment modal instead of navigating away
  useEffect(() => {
    const onBackPress = () => {
      if (isModalOpen) {
        closeDetails();
        return true; // consumed
      }
      return false; // let default back happen
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [isModalOpen]);

  const openPlanDetails = (plan: Plan) => {
    setSelectedPlan(plan);
    setIsModalOpen(true);
    setCheckoutActive(false);
    setIsProcessing(false);
    setIsSuccess(false);

    overlayOpacity.value = withTiming(1, { duration: 250 });
    slideUpAnim.value = withSpring(0, {
      damping: 24,
      stiffness: 220,
      mass: 0.8,
      reduceMotion: ReduceMotion.Never,
    });
  };

  const closeDetails = () => {
    overlayOpacity.value = withTiming(0, { duration: 200 });
    slideUpAnim.value = withTiming(600, { duration: 200 });
    setTimeout(() => {
      setIsModalOpen(false);
      if (isSuccess) setSelectedPlan(null);
    }, 200);
  };

  const startCheckout = () => {
    setCheckoutActive(true);
  };

  const userEmail = useUserStore((state) => state.user?.email);

  // Asynchronous background hydration & non-blocking DB sync
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(async () => {
      try {
        // Sync wallet & user state in background asynchronously without stalling transition
        await useWalletStore.getState().syncFromDB();
      } catch (err) {
        console.warn('[Membership] Non-blocking background sync warning:', err);
      }
    });

    return () => {
      task.cancel();
    };
  }, []);

  // PayPhi Gateway Integration
  useEffect(() => {
    const unsubscribe = PayPhiService.registerResponseListener(
      () => {
        setIsProcessing(false);
        setIsSuccess(true);
      },
      (errorMsg) => {
        setIsProcessing(false);
        Alert.alert('Payment Failed', errorMsg || 'Transaction was not completed.');
      }
    );
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const handlePayPhiPayment = async () => {
    if (!selectedPlan) return;

    setIsProcessing(true);

    const res = await PayPhiService.startPayment(
      selectedPlan.id,
      userEmail
    );

    if (!res.success) {
      setIsProcessing(false);
      Alert.alert('Payment Error', res.error || 'Failed to initialize payment gateway.');
    }
  };



  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <StatusBar style="dark" />

      {/* Semi-transparent white status bar strip for smooth frosted glass / translucent edge-to-edge feel */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: insets.top,
          backgroundColor: 'rgba(255, 255, 255, 0.75)',
          borderBottomWidth: 0.5,
          borderBottomColor: 'rgba(0, 0, 0, 0.05)',
          zIndex: 35,
        }}
      />

      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"
        bounces={true}
        alwaysBounceVertical={true}
        overScrollMode="always"
        nestedScrollEnabled={true}
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: insets.top + 60,
          // Sticky checkout bar floats over the list, so reserve room for it
          paddingBottom: selectedPlan ? 96 + footerInset : 24 + insets.bottom
        }}
      >
        {/* Hero Title - matching design system typography */}
        <View className="mb-6 items-center">
          <Text style={{ fontFamily: 'Outfit_800ExtraBold' }} className="text-zinc-950 text-[30px] tracking-tight text-center">Pricing plans</Text>
          <Text style={{ fontFamily: 'Inter_500Medium' }} className="text-zinc-500 text-[14px] leading-[20px] mt-1 text-center">
            Choose a plan that fits your needs
          </Text>
        </View>

        {/* Minimal Pill Segmented Switcher Category Selector with Physical Sliding Indicator */}
        <View className="flex-row items-center justify-center mb-3">
          <View
            collapsable={false}
            onLayout={(e) => {
              const width = Math.round(e.nativeEvent.layout.width);
              if (width > 0) {
                const computedTabWidth = (width - 8) / 2;
                tabWidthShared.value = computedTabWidth;
                translateX.value = (activeCategory === 'couple' ? 1 : 0) * computedTabWidth;
              }
            }}
            style={{
              backgroundColor: '#F4F4F6',
              padding: 4,
              borderRadius: 24,
              flexDirection: 'row',
              position: 'relative',
              alignItems: 'center',
            }}
          >
            {/* 🚀 Physical Gliding Active Obsidian Pill */}
            <AnimatedReanimated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  top: 4,
                  left: 4,
                  bottom: 4,
                  backgroundColor: '#18181B',
                  borderRadius: 20,
                  elevation: 2,
                },
                animatedIndicatorStyle,
              ]}
            />

            <Pressable
              onPress={() => handleSelectCategory('individual')}
              style={{
                paddingVertical: 8,
                paddingHorizontal: 20,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 2,
              }}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontFamily: 'Outfit_700Bold',
                  color: activeCategory === 'individual' ? '#FFFFFF' : '#71717A',
                }}
              >
                Solo Training
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleSelectCategory('couple')}
              style={{
                paddingVertical: 8,
                paddingHorizontal: 20,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 2,
              }}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontFamily: 'Outfit_700Bold',
                  color: activeCategory === 'couple' ? '#FFFFFF' : '#71717A',
                }}
              >
                Train Together
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Validity Notice right below Solo Training & Train Together */}
        <View className="items-center mb-6 px-2">
          <Text style={{ fontFamily: 'Inter_600SemiBold' }} className="text-zinc-950 text-[13.5px] tracking-tight text-center">
            * All Session Packs are subject to 6 Months Validity.
          </Text>
        </View>

        {/* Plan Cards - Animated switch transition on category toggle */}
        <AnimatedReanimated.View
          key={activeCategory}
          entering={FadeIn.duration(220)}
          exiting={FadeOut.duration(120)}
          style={{ marginBottom: 28 }}
        >
          {activePlans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              isExpanded={selectedPlan?.id === plan.id}
              buddyNotice={buddyNotice}
              hasCredits={(creditBalance || 0) > 0}
              onPress={handlePlanCardPress}
              onBlocked={handleBuddyBlocked}
            />
          ))}
        </AnimatedReanimated.View>

        {/* HOW WORKOUTS WORK — Lightweight Clean Editorial Section */}
        <View className="mt-6 mb-4 px-1 py-1">
          <View className="flex-row items-center gap-2 mb-2">
            <Feather name="info" size={13} color="#18181B" />
            <Text style={{ fontFamily: 'Outfit_700Bold' }} className="text-zinc-950 text-[12px] uppercase tracking-wider">
              {activeCategory === 'individual' ? 'How 1-on-1 Workouts Work' : 'How Couple Workouts Work'}
            </Text>
          </View>
          <Text style={{ fontFamily: 'Inter_400Regular' }} className="text-zinc-600 text-[13px] leading-[20px]">
            {activeCategory === 'individual'
              ? 'Individual packages cover 1 participant training 1-on-1 with a private certified coach for a personalized 60-minute session at your home or doorstep. Need a friend along occasionally? Use the ₹499 Workout Buddy add-on.'
              : 'Couple packages cover two partners training together with one private coach, at the same location, for a simultaneous 60-minute workout.'}
          </Text>
        </View>

        {/* GOOD TO KNOW — Clean Minimal List */}
        <View className="mt-3 mb-4 px-1 py-1">
          <View className="flex-row items-center gap-2 mb-3">
            <Feather name="shield" size={13} color="#18181B" />
            <Text style={{ fontFamily: 'Outfit_700Bold' }} className="text-zinc-950 text-[12px] uppercase tracking-wider">Membership Perks & Terms</Text>
          </View>

          <View className="gap-2.5">
            {[
              'Each session equals one full 60-minute private workout at your doorstep.',
              'All workouts are flexible across the workouts shown in the app.',
              'Prices shown are base rates · 5% GST added cleanly at checkout.',
              'Unused credits carry over smoothly under the standard VIRLA policy.'
            ].map((text, idx) => (
              <View key={idx} className="flex-row items-start gap-2.5">
                <View className="w-1.5 h-1.5 rounded-full bg-zinc-400 mt-2" />
                <Text style={{ fontFamily: 'Inter_400Regular' }} className="text-zinc-600 text-[13px] leading-[19px] flex-1">
                  {text}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* PREMIUM BENEFITS — Seamless Collapsible Dropdown */}
        <View className="mt-4 mb-4 px-0.5">
          <Pressable
            onPress={toggleBenefits}
            className="flex-row items-center justify-between mb-3"
          >
            <View>
              <View className="flex-row items-center gap-2">
                <Text style={{ fontFamily: 'Outfit_700Bold' }} className="text-zinc-950 text-[12px] uppercase tracking-wider">PREMIUM BENEFITS</Text>
                <View className="bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full">
                  <Text style={{ fontFamily: 'Outfit_700Bold' }} className="text-[#4F46E5] text-[10px]">7 Perks</Text>
                </View>
              </View>
              <Text style={{ fontFamily: 'Inter_400Regular' }} className="text-zinc-500 text-[12px] mt-0.5">
                {isBenefitsExpanded ? 'Tap to collapse perks' : 'Tap to view all VIP perks included'}
              </Text>
            </View>

            <View className="w-7 h-7 rounded-full bg-zinc-100 items-center justify-center">
              <Feather name={isBenefitsExpanded ? "chevron-up" : "chevron-down"} size={14} color="#18181B" />
            </View>
          </Pressable>

          {isBenefitsExpanded && (
            <View className="gap-3 pt-1">
              {[
                { title: 'KYC Verified Trainers', desc: 'Secure, professional background checks.' },
                { title: 'Live Trainer Tracking', desc: 'Real-time GPS routing to your doorstep.' },
                { title: 'Flexible Scheduling', desc: 'Reschedule or cancel instantly anytime.' },
                { title: 'AI Wellness Support', desc: 'Custom AI recovery recommendations.' },
                { title: 'Easy Credit Sharing', desc: 'Share credits with family at zero fees.' },
                { title: 'Premium Support', desc: 'Dedicated 24/7 VIP concierge.' },
                { title: 'Secure Cashless Pay', desc: 'Encrypted Apple Pay and card checkouts.' }
              ].map((item, idx) => (
                <View key={idx} className="flex-row items-start gap-2.5">
                  <View className="w-1.5 h-1.5 rounded-full bg-zinc-400 mt-2" />
                  <View className="flex-1">
                    <Text style={{ fontFamily: 'Inter_600SemiBold' }} className="text-zinc-900 text-[13px] leading-[18px]">{item.title}</Text>
                    <Text style={{ fontFamily: 'Inter_400Regular' }} className="text-zinc-500 text-[12px] mt-0.5 leading-[17px]">{item.desc}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Pricing Disclaimers */}
        <View className="mt-6 mb-8 gap-1">
          <Text style={{ fontFamily: 'Inter_400Regular' }} className="text-zinc-400 text-[10.5px] leading-[15px]">
            * All prices are subject to 5% GST as displayed at checkout.
          </Text>
          
          <Text style={{ fontFamily: 'Inter_400Regular' }} className="text-zinc-400 text-[10.5px] leading-[15px]">
            * Founding 100 promotional pricing applies exclusively to the 8-session packages.
          </Text>
        </View>
      </ScrollView>

      {/* Sticky Bottom Bar with compact height and curved top corners */}
      {selectedPlan && (
        <AnimatedReanimated.View
          style={[
            {
              paddingBottom: footerInset,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              backgroundColor: '#FFFFFF',
              ...softShadow({ color: '#000000', opacity: 0.1, radius: 12, offsetY: -6 }),
            },
            animatedFooterBarStyle,
          ]}
          className="border-t border-zinc-100 px-5 pt-3 pb-2.5 flex-row items-center justify-between"
        >
          <View className="flex-1 pr-3">
            <Text className="text-zinc-950 text-[15px] font-black tracking-tight leading-tight">
              {selectedPlan.name}
            </Text>
            <View className="flex-row items-center gap-1.5 mt-0.5">
              <Text className="text-zinc-400 text-[11px] font-medium">
                {selectedPlan.credits} {selectedPlan.credits === 1 ? 'Session' : 'Sessions'}
              </Text>
              <Text className="text-zinc-300 text-[10px]">•</Text>
              <Text className="text-zinc-400 text-[11px] font-normal">Price:</Text>
              <Text style={{ color: '#E11D48' }} className="text-[13.5px] font-black tracking-tight">
                {selectedPlan.gstText || `${selectedPlan.price} + 5% GST`}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => openPlanDetails(selectedPlan)}
            style={{
              backgroundColor: '#E11D48', // Virla signature primary red
              borderRadius: 24, // Fully rounded pill shape
              paddingHorizontal: 16,
              height: 38,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              ...softShadow({ color: '#E11D48', opacity: 0.25, radius: 6, offsetY: 3 }),
            }}
          >
            <Text className="text-white text-[12px] font-black tracking-wider uppercase">
              Pay {selectedPlan.price}
            </Text>
            <Feather name="arrow-right" size={13} color="#FFFFFF" />
          </Pressable>
        </AnimatedReanimated.View>
      )}

      {/* Details & Checkout Overlay Modal (Feature 2) */}
      {isModalOpen && selectedPlan && (
        <AnimatedReanimated.View
          style={[
            {
              paddingBottom: Math.max((insets.bottom || 0) + (Platform.OS === 'android' ? 24 : 12), Platform.OS === 'android' ? 36 : 16),
            },
            animatedOverlayStyle,
          ]}
          className="absolute top-0 left-0 right-0 bottom-0 bg-black/60 z-50 justify-end px-3.5"
        >
          {/* Transparent dismiss header */}
          <Pressable onPress={closeDetails} className="flex-1" />

          <AnimatedReanimated.View
            style={[
              {
                ...softShadow({ color: '#000', opacity: 0.18, radius: 20, offsetY: 10 }),
              },
              animatedSheetStyle,
            ]}
            className="bg-white rounded-[28px] p-5 pt-3.5 pb-5"
          >
            {/* Modal Drag handle indicator */}
            <View className="w-9 h-1 bg-zinc-200 rounded-full align-self-center mx-auto mb-2" />

            {!isProcessing && !isSuccess && (
              <>
                {!checkoutActive ? (
                  // Plan details list (Feature 2)
                  <View className="gap-3.5">
                    <View className="flex-row justify-between items-center border-b border-zinc-100 pb-2.5">
                      <View className="flex-1 pr-3">
                        <Text className="text-zinc-400 text-[10px] font-black uppercase tracking-wider">Plan Selected</Text>
                        <Text className="text-zinc-950 text-xl font-black tracking-tight mt-0.5">{selectedPlan.name}</Text>
                        <View className="flex-row items-center gap-1.5 mt-1">
                          <Text style={{ color: '#E11D48' }} className="text-sm font-black tracking-tight">
                            {selectedPlan.price}
                          </Text>
                          <Text className="text-zinc-400 text-[11px] font-medium">
                            • {selectedPlan.credits} {selectedPlan.credits === 1 ? 'Session' : 'Sessions'}
                          </Text>
                        </View>
                      </View>
                      <Pressable
                        onPress={closeDetails}
                        className="w-10 h-10 rounded-full bg-zinc-100 items-center justify-center"
                      >
                        <Feather name="x" size={19} color="#18181B" />
                      </Pressable>
                    </View>

                    <View className="gap-0.5">
                      <Text className="text-zinc-400 text-[10px] font-black uppercase tracking-wider">Plan overview</Text>
                      <Text className="text-zinc-600 text-xs font-normal leading-snug">
                        {selectedPlan.idealFor}
                      </Text>
                    </View>

                    <View className="gap-2">
                      <Text className="text-zinc-400 text-[10px] font-black uppercase tracking-wider">Package Highlights</Text>
                      {(selectedPlan.bulletPoints && selectedPlan.bulletPoints.length > 0
                        ? selectedPlan.bulletPoints
                        : [
                          'One trainer, private personalized 60-minute session.',
                          'Book any workout category (Strength, Flow, Cardio, Reset, Combat)',
                          'Premium verified VIRLA trainers automatically assigned',
                          'Unused credits follow the VIRLA renewal policy.'
                        ]
                      ).map((item, idx) => (
                        <View key={idx} className="flex-row gap-2 items-center">
                          <Feather name="check" size={13} color="#E11D48" />
                          <Text className="text-zinc-700 text-xs font-medium flex-1">{item}</Text>
                        </View>
                      ))}
                    </View>

                    <Pressable
                      onPress={startCheckout}
                      style={{
                        backgroundColor: '#E11D48', // Virla signature primary red
                        height: 42,
                        borderRadius: 21,
                        ...softShadow({ color: '#E11D48', opacity: 0.25, radius: 6, offsetY: 3 }),
                      }}
                      className="items-center justify-center mt-2"
                    >
                      <Text className="text-white text-xs font-black uppercase tracking-wider">Continue →</Text>
                    </Pressable>
                  </View>
                ) : (
                  // Slide To Purchase Checkout (Feature 5)
                  <View className="gap-3.5">
                    <View className="flex-row justify-between items-center border-b border-zinc-100 pb-2.5">
                      <Text className="text-zinc-950 text-base font-black uppercase tracking-tight">Checkout</Text>
                      <View className="flex-row items-center gap-2">
                        <Pressable
                          onPress={() => setCheckoutActive(false)}
                          className="w-9 h-9 rounded-full bg-zinc-100 items-center justify-center"
                        >
                          <Feather name="arrow-left" size={16} color="#18181B" />
                        </Pressable>
                        <Pressable
                          onPress={closeDetails}
                          className="w-9 h-9 rounded-full bg-zinc-100 items-center justify-center"
                        >
                          <Feather name="x" size={16} color="#18181B" />
                        </Pressable>
                      </View>
                    </View>

                    <View className="bg-zinc-50 p-3.5 rounded-2xl gap-2">
                      {/* Base Pack Price */}
                      <View className="flex-row justify-between items-center">
                        <Text className="text-zinc-600 text-xs font-semibold">{selectedPlan.name}</Text>
                        <Text className="text-zinc-950 text-xs font-black">{selectedPlan.amountVal}</Text>
                      </View>

                      {/* Plus Separator with Black accent line */}
                      <View className="flex-row items-center justify-center my-0.5">
                        <View className="h-[1px] bg-zinc-900 flex-1" />
                        <View className="w-5 h-5 rounded-full bg-zinc-900 items-center justify-center mx-2">
                          <Feather name="plus" size={12} color="#FFFFFF" />
                        </View>
                        <View className="h-[1px] bg-zinc-900 flex-1" />
                      </View>

                      {/* GST (5%) */}
                      <View className="flex-row justify-between items-center">
                        <View className="flex-row items-center gap-1.5">
                          <Text className="text-zinc-900 text-xs font-bold">GST (5%)</Text>
                          <View className="bg-zinc-900 px-1.5 py-0.5 rounded-md">
                            <Text className="text-white text-[9px] font-black uppercase">5% Govt GST</Text>
                          </View>
                        </View>
                        <Text className="text-zinc-900 text-xs font-black">{selectedPlan.gstVal}</Text>
                      </View>

                      {/* Solid Black Separator Line */}
                      <View className="h-[1.5px] bg-zinc-900 my-1" />

                      {/* Total Amount with Bold = icon */}
                      <View className="flex-row justify-between items-center">
                        <Text className="text-zinc-900 text-xs font-black uppercase tracking-wider">Total Amount</Text>
                        <View className="flex-row items-center gap-1.5">
                          <Text style={{ color: '#E11D48' }} className="text-base font-black">
                            =
                          </Text>
                          <Text style={{ color: '#E11D48' }} className="text-[19px] font-black tracking-tight">
                            {selectedPlan.finalPrice || selectedPlan.price}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Compact Natural-Width Payment Gateway Button - App Primary Red Style */}
                    <View className="items-center gap-2 mt-2">
                      <Pressable
                        disabled={isProcessing}
                        onPress={handlePayPhiPayment}
                        style={{
                          backgroundColor: '#E11D48', // Virla signature primary red
                          height: 40,
                          borderRadius: 20, // Curvy pill shape
                          paddingHorizontal: 28, // Content-hugging natural width
                          ...softShadow({ color: '#E11D48', opacity: 0.28, radius: 8, offsetY: 4 }),
                        }}
                        className="items-center justify-center flex-row gap-2"
                      >
                        <Text className="text-white text-xs font-black uppercase tracking-wider">
                          Pay {selectedPlan.finalPrice || selectedPlan.price}
                        </Text>
                        <Feather name="arrow-right" size={13} color="#FFFFFF" />
                      </Pressable>

                      {/* Clean Safety Guidance Note in Red */}
                      <View className="flex-row items-center justify-center gap-1.5 pt-0.5 px-2">
                        <Feather name="shield" size={12} color="#EF4444" />
                        <Text className="text-red-500 text-[11px] font-semibold text-center">
                          Please don't close the app or press back during checkout
                        </Text>
                      </View>
                    </View>
                  </View>
                )}
              </>
            )}

            {/* Spinner loader processing ring screen (Feature 5) */}
            {isProcessing && (
              <View className="items-center justify-center py-16 gap-6 min-h-[400px]">
                <View className="relative w-16 h-16 items-center justify-center">
                  <AnimatedReanimated.View
                    style={[
                      {
                        position: 'absolute',
                        width: 64,
                        height: 64,
                      },
                      animatedSpinStyle,
                    ]}
                  >
                    <Svg width={64} height={64} viewBox="0 0 64 64">
                      <Circle cx={32} cy={32} r={28} stroke="#E5E7EB" strokeWidth={4} fill="none" />
                      <Circle cx={32} cy={32} r={28} stroke="#4F46E5" strokeWidth={4} fill="none" strokeDasharray="176" strokeDashoffset="44" strokeLinecap="round" />
                    </Svg>
                  </AnimatedReanimated.View>
                  <Feather name="lock" size={20} color="#4F46E5" />
                </View>
                <View className="items-center gap-1.5 px-6">
                  <Text className="text-zinc-900 text-sm font-extrabold uppercase">Securing Checkout Payout</Text>
                  <Text className="text-zinc-500 text-[10px] font-bold uppercase mb-2">Connecting to payment hub</Text>

                  {/* Highlighted Warning on Loader */}
                  <View className="bg-amber-50 border border-amber-200 px-3.5 py-2 rounded-xl flex-row items-center gap-2">
                    <Feather name="alert-triangle" size={13} color="#D97706" />
                    <Text className="text-amber-900 text-[11px] font-black text-center">
                      Please don't close the App or press back in payment operations
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* Success flight celebration details card (Feature 9) */}
            {isSuccess && (
              <View className="items-center justify-center py-10 gap-6 min-h-[400px]">
                <View className="w-16 h-16 rounded-full bg-emerald-500 items-center justify-center shadow-lg">
                  <Feather name="check" size={32} color="white" />
                </View>

                <View className="items-center gap-1.5 px-3">
                  <Text className="text-[#10B981] text-[10px] font-extrabold uppercase">Payment Successful</Text>
                  <Text className="text-zinc-950 text-xl font-extrabold mt-1 text-center">
                    +{selectedPlan.credits} {selectedPlan.credits === 1 ? 'Credit' : 'Credits'} Added
                  </Text>
                  <Text className="text-zinc-500 text-xs font-semibold text-center leading-relaxed max-w-[85%] mt-1">
                    Your wallet now contains: <Text className="font-extrabold text-[#4F46E5]">{creditBalance} Credits</Text>
                  </Text>
                </View>

                <View className="w-full gap-3 mt-4">
                  <Pressable
                    onPress={() => {
                      closeDetails();
                      router.replace('/wallet');
                    }}
                    className="w-full bg-[#101828] h-14 rounded-2xl items-center justify-center shadow-md"
                    style={{ height: 54 }}
                  >
                    <Text className="text-white text-sm font-extrabold uppercase">View Wallet</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      closeDetails();
                    }}
                    className="w-full bg-zinc-100 h-14 rounded-2xl items-center justify-center"
                    style={{ height: 54 }}
                  >
                    <Text className="text-zinc-700 text-sm font-extrabold uppercase">Done</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </AnimatedReanimated.View>
        </AnimatedReanimated.View>
      )}

      {/* Floating Pill Back Button & Help Button with Pill Scrim */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: insets.top + 10,
          left: 18,
          right: 18,
          zIndex: 40,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {/* Localized Pill-shaped Scrim Fade for Back Button */}
        <View pointerEvents="box-none" className="relative flex-row items-center">
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -6,
              left: -8,
              right: -32,
              bottom: -6,
            }}
          >
            <Svg width="100%" height="100%" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="pricingBackBtnScrim" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                  <Stop offset="65%" stopColor="#FFFFFF" stopOpacity="0.85" />
                  <Stop offset="85%" stopColor="#FFFFFF" stopOpacity="0.4" />
                  <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" rx={25} ry={25} fill="url(#pricingBackBtnScrim)" />
            </Svg>
          </View>

          {/* Back Pill Button */}
          <Pressable
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/(tabs)/profile');
              }
            }}
            className="w-10 h-10 rounded-full bg-white/90 shadow-xs items-center justify-center"
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="chevron-back" size={22} color="#18181B" style={{ marginLeft: -1 }} />
          </Pressable>
        </View>

        {/* Localized Pill-shaped Scrim Fade for Help Button */}
        <View pointerEvents="box-none" className="relative flex-row items-center">
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -6,
              left: -32,
              right: -8,
              bottom: -6,
            }}
          >
            <Svg width="100%" height="100%" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="pricingHelpBtnScrim" x1="100%" y1="0%" x2="0%" y2="0%">
                  <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                  <Stop offset="65%" stopColor="#FFFFFF" stopOpacity="0.85" />
                  <Stop offset="85%" stopColor="#FFFFFF" stopOpacity="0.4" />
                  <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" rx={25} ry={25} fill="url(#pricingHelpBtnScrim)" />
            </Svg>
          </View>

          <Pressable
            onPress={() => router.push('/help-support' as any)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="w-10 h-10 rounded-full bg-white/90 shadow-xs items-center justify-center"
            accessibilityRole="button"
            accessibilityLabel="Help"
          >
            <Feather name="help-circle" size={18} color="#18181B" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
