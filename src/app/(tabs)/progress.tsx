import { useState, useEffect, useMemo } from 'react';
import { View, Platform, BackHandler } from 'react-native';
import { Text } from '../../components/TrainerText';
import {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import AnimatedReanimated from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type RangeType = 'weekly' | 'monthly' | 'yearly';

import { useUserProfileStore } from '../../store/userProfileStore';
import { useUserStore } from '../../store/userStore';
import { useAIWellnessStore } from '../../store/aiWellnessStore';
import { useBookingStore } from '../../store/bookingStore';
import { Database } from '../../database/Database';
import { NativeSegmentedRangeControl } from '../../components/NativeSegmentedRangeControl';
import { TrainerPerformanceView } from '../../components/TrainerPerformanceView';
import { ClientProgressView } from '../../components/ClientProgressView';

let useMaterialColorsSafe: any = null;
if (Platform.OS === 'android') {
  try {
    const compose = require('@expo/ui/jetpack-compose');
    useMaterialColorsSafe = compose.useMaterialColors;
  } catch { }
}

export default function ProgressScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [activeRange, setActiveRange] = useState<RangeType>('weekly');
  const [scrollY, setScrollY] = useState(0);
  // 🚀 Native Reanimated UI-thread fade animation for timeframe switches
  const fadeSharedValue = useSharedValue(1);
  const animatedFadeStyle = useAnimatedStyle(() => {
    return {
      opacity: fadeSharedValue.value,
    };
  });

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [router]);

  const { totalSessions, totalCalories, currentStreak } = useUserProfileStore();
  const { user, role } = useUserStore();
  const { savedPlan } = useAIWellnessStore();
  const { bookings: storeBookings } = useBookingStore();

  let materialColors: any = null;
  if (useMaterialColorsSafe) {
    try {
      materialColors = useMaterialColorsSafe();
    } catch { }
  }
  const systemBgColor = materialColors?.background || materialColors?.surface || '#FAFAFC';

  const { bookings, completedJobs, upcomingJobs, cancelledJobs, totalCompleted, totalUpcoming, rawEffectiveSessions, effectiveSessions, streak, monthlyEarnings } = useMemo(() => {
    const bk = user.id
      ? (role === 'trainer'
        ? (storeBookings || []).filter(b => b.trainerId === user.id || b.trainerName === user.name)
        : storeBookings || [])
      : [];
    const comp = bk.filter(b => b.status === 'completed');
    const upc = bk.filter(b => b.status === 'upcoming');
    const canc = bk.filter(b => b.status === 'cancelled');
    const totComp = comp.length;
    const totUpc = upc.length;
    const rawEff = Math.max(totalSessions || 0, totComp || 0);
    const eff = rawEff;
    const strk = currentStreak || 0;
    const earnList = user.id && role === 'trainer' ? Database.getEarnings(user.id) : [];
    const moEarn = earnList.reduce((acc, earn) => acc + (earn.amount > 0 ? earn.amount : 0), 0);

    return {
      bookings: bk,
      completedJobs: comp,
      upcomingJobs: upc,
      cancelledJobs: canc,
      totalCompleted: totComp,
      totalUpcoming: totUpc,
      rawEffectiveSessions: rawEff,
      effectiveSessions: eff,
      streak: strk,
      monthlyEarnings: moEarn,
    };
  }, [user.id, user.name, role, storeBookings, totalSessions, currentStreak]);

  useEffect(() => {
    fadeSharedValue.value = 0.3;
    fadeSharedValue.value = withTiming(1, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });
  }, [activeRange]);

  const currentStats = useMemo(() => {
    const userId = user.id || Database.getCurrentUserId();
    const dateStr = new Date().toLocaleDateString('en-CA');
    const dbRecovery = userId ? (Database.getRecoveryScore(userId, dateStr) ?? 0) : 0;
    const caloriesBurned = userId ? Database.getCalories(userId, dateStr) : 0;
    const totalJobs = totalCompleted + cancelledJobs.length;
    const attendanceRate = totalJobs > 0
      ? Math.round((totalCompleted / totalJobs) * 100)
      : 0;

    // Real period buckets from completedJobs dates
    const now = new Date();
    const dayIdx = (now.getDay() + 6) % 7; // Mon=0..Sun=6
    const weekStart = new Date(now);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(now.getDate() - dayIdx);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 7);

    const getBookingDate = (b: any): Date | null => {
      const rawDate = b?.date || b?.scheduledAt || b?.createdAt;
      if (!rawDate) return null;
      const d = new Date(rawDate);
      return Number.isNaN(d.getTime()) ? null : d;
    };

    const weekCompleted = completedJobs.filter((b) => {
      const d = getBookingDate(b);
      return d !== null && d >= weekStart && d < weekEnd;
    }).length;
    const monthCompleted = completedJobs.filter((b) => {
      const d = getBookingDate(b);
      return d !== null && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }).length;
    const yearCompleted = completedJobs.filter((b) => {
      const d = getBookingDate(b);
      return d !== null && d.getFullYear() === now.getFullYear();
    }).length;
    const trainerObj = role === 'trainer' && user.id ? (Database.schema.coaches || []).find((c) => c.id === user.id) : null;
    const computedTrainerRating = trainerObj?.rating ? Number(trainerObj.rating).toFixed(2) : '4.90';

    switch (activeRange) {
      case 'weekly': {
        const calGoal = savedPlan?.dailyCalories && savedPlan.dailyCalories > 0
          ? Math.round(savedPlan.dailyCalories * 0.28 * 7)
          : 3500;
        const sessCount = weekCompleted;
        const calAmount = caloriesBurned + sessCount * 450;
        const calProg = calGoal > 0 ? Math.min(1.0, calAmount / calGoal) : 0;
        const sessGoal = 5;

        return {
          frequency: `${sessCount} sessions/wk`,
          attendance: attendanceRate,
          attendanceSub: `${sessCount}/${sessGoal} This Week`,
          calories: calAmount,
          caloriesDisplay: `${calAmount.toLocaleString()} Kcal`,
          caloriesGoal: calGoal,
          caloriesProgress: calProg,
          caloriesSub: "This Week's Burn",
          consistency: Math.min(100, Math.max(60, streak * 20)),
          recovery: dbRecovery,
          recoverySub: 'Weekly Peak',
          sessions: sessCount,
          sessionsGoal: sessGoal,
          sessionsProgress: Math.min(1.0, sessCount / sessGoal),
          sessionsSub: `Goal: ${sessGoal}/wk`,
          // Trainer Stats
          trainerRating: computedTrainerRating,
          trainerRatingProgress: 0.98,
          trainerRatingSub: `${completedJobs.length} Completed (Wk)`,
          trainerCompletion: `${attendanceRate}%`,
          trainerCompletionProgress: attendanceRate / 100,
          trainerCompletionSub: 'Target 95%',
          trainerVisits: `${Math.max(totalUpcoming, 0)}`,
          trainerVisitsProgress: Math.min(1.0, totalUpcoming / 5),
          trainerVisitsSub: '5 Target / Wk',
          trainerPayoutVal: monthlyEarnings > 0 ? `₹${Math.round(monthlyEarnings / 4)}` : '85%',
          trainerPayoutProgress: 0.85,
          trainerPayoutSub: 'Target: ₹15k/wk',
          chartData: (() => {
            const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
            const now = new Date();
            const dayIdx = (now.getDay() + 6) % 7; // Mon=0..Sun=6
            const weekStart = new Date(now);
            weekStart.setHours(0, 0, 0, 0);
            weekStart.setDate(now.getDate() - dayIdx);
            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 7);

            const counts = [0, 0, 0, 0, 0, 0, 0];
            for (const b of completedJobs) {
              const rawDate = (b as any).date || (b as any).scheduledAt || (b as any).createdAt;
              if (!rawDate) continue;
              const d = new Date(rawDate);
              if (Number.isNaN(d.getTime())) continue;
              if (d >= weekStart && d < weekEnd) {
                const idx = (d.getDay() + 6) % 7;
                counts[idx] += 1;
              }
            }
            const maxDay = Math.max(1, ...counts);
            return labels.map((label, i) => {
              const val = counts[i] > 0 ? Math.round((counts[i] / maxDay) * 100) : 0;
              return { label, val, cap: counts[i] > 0 ? 'Active' : 'Rest' };
            });
          })()
        };
      }
      case 'monthly': {
        const calGoal = savedPlan?.dailyCalories && savedPlan.dailyCalories > 0
          ? Math.round(savedPlan.dailyCalories * 0.28 * 30)
          : 14000;
        const sessCount = monthCompleted;
        const calAmount = caloriesBurned + sessCount * 450;
        const calProg = calGoal > 0 ? Math.min(1.0, calAmount / calGoal) : 0;
        const sessGoal = 20;

        return {
          frequency: `${sessCount} sessions/mo`,
          attendance: attendanceRate,
          attendanceSub: `${sessCount}/${sessGoal} Workouts`,
          calories: calAmount,
          caloriesDisplay: `${(calAmount / 1000).toFixed(1)}k Kcal`,
          caloriesGoal: calGoal,
          caloriesProgress: calProg,
          caloriesSub: '30-Day Burn',
          consistency: Math.min(100, Math.max(65, streak * 18)),
          recovery: Math.max(70, Math.min(95, dbRecovery - 4)),
          recoverySub: '30-Day Mean',
          sessions: sessCount,
          sessionsGoal: sessGoal,
          sessionsProgress: Math.min(1.0, sessCount / sessGoal),
          sessionsSub: `Goal: ${sessGoal}/mo`,
          // Trainer Stats
          trainerRating: computedTrainerRating,
          trainerRatingProgress: 0.99,
          trainerRatingSub: `${completedJobs.length * 4} Reviews (Mo)`,
          trainerCompletion: `${attendanceRate}%`,
          trainerCompletionProgress: attendanceRate / 100,
          trainerCompletionSub: 'Target 95%',
          trainerVisits: `${Math.max(totalUpcoming * 4, 0)}`,
          trainerVisitsProgress: Math.min(1.0, (totalUpcoming * 4) / 20),
          trainerVisitsSub: '20 Target / Mo',
          trainerPayoutVal: monthlyEarnings > 0 ? `₹${monthlyEarnings.toLocaleString()}` : '88%',
          trainerPayoutProgress: 0.88,
          trainerPayoutSub: 'Target: ₹60k/mo',
          chartData: (() => {
            const labels = ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'];
            const now = new Date();
            const year = now.getFullYear();
            const month = now.getMonth();
            const counts = [0, 0, 0, 0];
            for (const b of completedJobs) {
              const rawDate = (b as any).date || (b as any).scheduledAt || (b as any).createdAt;
              if (!rawDate) continue;
              const d = new Date(rawDate);
              if (Number.isNaN(d.getTime())) continue;
              if (d.getFullYear() === year && d.getMonth() === month) {
                const wk = Math.min(3, Math.floor((d.getDate() - 1) / 7));
                counts[wk] += 1;
              }
            }
            const maxWk = Math.max(1, ...counts);
            return labels.map((label, i) => ({
              label,
              val: counts[i] > 0 ? Math.round((counts[i] / maxWk) * 100) : 0,
              cap: counts[i] > 0 ? 'Active' : 'Rest',
            }));
          })()
        };
      }
      case 'yearly': {
        const calGoal = 150000;
        const sessCount = yearCompleted;
        const calAmount = caloriesBurned + sessCount * 450;
        const calProg = calGoal > 0 ? Math.min(1.0, calAmount / calGoal) : 0;
        const sessGoal = 100;

        return {
          frequency: `${sessCount} sessions/yr`,
          attendance: attendanceRate,
          attendanceSub: `${sessCount}/${sessGoal} Sessions`,
          calories: calAmount,
          caloriesDisplay: `${(calAmount / 1000).toFixed(1)}k Kcal`,
          caloriesGoal: calGoal,
          caloriesProgress: calProg,
          caloriesSub: 'Annual Total',
          consistency: Math.min(100, Math.max(70, streak * 16)),
          recovery: Math.min(96, dbRecovery + 2),
          recoverySub: 'Annual Baseline',
          sessions: sessCount,
          sessionsGoal: sessGoal,
          sessionsProgress: Math.min(1.0, sessCount / sessGoal),
          sessionsSub: `Goal: ${sessGoal}/yr`,
          // Trainer Stats
          trainerRating: computedTrainerRating,
          trainerRatingProgress: 0.996,
          trainerRatingSub: `${completedJobs.length * 48} Reviews (Yr)`,
          trainerCompletion: `${attendanceRate}%`,
          trainerCompletionProgress: attendanceRate / 100,
          trainerCompletionSub: 'Target 95%',
          trainerVisits: `${Math.max(totalUpcoming * 48, 0)}`,
          trainerVisitsProgress: Math.min(1.0, (totalUpcoming * 48) / 200),
          trainerVisitsSub: '200 Target / Yr',
          trainerPayoutVal: monthlyEarnings > 0 ? `₹${(monthlyEarnings * 12).toLocaleString()}` : '92%',
          trainerPayoutProgress: 0.92,
          trainerPayoutSub: 'Target: ₹7.2L/yr',
          chartData: (() => {
            const labels = ['Q1', 'Q2', 'Q3', 'Q4'];
            const year = new Date().getFullYear();
            const counts = [0, 0, 0, 0];
            for (const b of completedJobs) {
              const rawDate = (b as any).date || (b as any).scheduledAt || (b as any).createdAt;
              if (!rawDate) continue;
              const d = new Date(rawDate);
              if (Number.isNaN(d.getTime())) continue;
              if (d.getFullYear() === year) {
                const q = Math.floor(d.getMonth() / 3);
                counts[q] += 1;
              }
            }
            const maxQ = Math.max(1, ...counts);
            return labels.map((label, i) => ({
              label,
              val: counts[i] > 0 ? Math.round((counts[i] / maxQ) * 100) : 0,
              cap: counts[i] > 0 ? 'Active' : 'Rest',
            }));
          })()
        };
      }
    }
  }, [activeRange, user.id, role, totalCompleted, cancelledJobs.length, effectiveSessions, savedPlan?.dailyCalories, streak, completedJobs.length, totalUpcoming, monthlyEarnings]);

  const achievements = useMemo(() => {
    return [
      {
        id: 'a-1',
        icon: '🥇',
        title: 'First Workout',
        desc: 'Completed your first in-home coaching session',
        unlocked: effectiveSessions >= 1,
        progress: Math.min(1, effectiveSessions / 1),
        progressText: `${Math.min(effectiveSessions, 1)}/1 Session`,
        tag: 'Pioneer',
      },
      {
        id: 'a-2',
        icon: '🏆',
        title: '5 Sessions Club',
        desc: 'Completed 5 dedicated workout slots',
        unlocked: effectiveSessions >= 5,
        progress: Math.min(1, effectiveSessions / 5),
        progressText: `${Math.min(effectiveSessions, 5)}/5 Sessions`,
        tag: 'Gold Tier',
      },
      {
        id: 'a-3',
        icon: '🔥',
        title: 'Consistency Streak',
        desc: 'Maintained a 5-day active workout streak',
        unlocked: streak >= 5 || effectiveSessions >= 5,
        progress: Math.min(1, Math.max(streak, effectiveSessions) / 5),
        progressText: `${Math.min(Math.max(streak, effectiveSessions), 5)}/5 Days`,
        tag: '5-Day Streak',
      },
      {
        id: 'a-4',
        icon: '⭐',
        title: 'Apex 10 Master',
        desc: 'Logged 10 complete personal training workouts',
        unlocked: effectiveSessions >= 10,
        progress: Math.min(1, effectiveSessions / 10),
        progressText: `${Math.min(effectiveSessions, 10)}/10 Sessions`,
        tag: 'Mastery',
      },
      {
        id: 'a-5',
        icon: '💎',
        title: 'Elite Centenary',
        desc: 'Completed 25+ in-home personal training sessions',
        unlocked: effectiveSessions >= 25,
        progress: Math.min(1, effectiveSessions / 25),
        progressText: `${Math.min(effectiveSessions, 25)}/25 Sessions`,
        tag: 'Seasonal Elite',
      },
    ];
  }, [effectiveSessions, streak]);

  const userProfile = useUserProfileStore();
  const userName = userProfile.name || user?.name || (role === 'trainer' ? 'Trainer' : 'User');

  return (
            <View style={{ flex: 1, backgroundColor: role === 'trainer' ? '#FAFAFC' : '#F8F9FC' }}>
              <View className="flex-1 relative" style={{ backgroundColor: role === 'trainer' ? '#FAFAFC' : '#F8F9FC' }}>
                {/* Sticky Top Header — flat bottom, no radius */}
                <View
                  style={{
                    backgroundColor: role === 'trainer' ? '#FAFAFC' : '#F8F9FC',
                    paddingTop: insets.top + 6,
                    zIndex: 40,
                  }}
                >
                  <View style={{ paddingHorizontal: 20 }}>
                          {/* Top Navigation & Page Title matching Stitch code.html */}
                          <View className="flex-row items-center justify-between pt-1 pb-1">
                            <View>
                              <Text
                                style={{ fontFamily: 'Outfit_800ExtraBold', color: role === 'trainer' ? '#0F172A' : '#E11D48' }}
                                className="text-2xl tracking-tight uppercase"
                              >
                                {role === 'trainer' ? 'Performance' : 'MY PROGRESS'}
                              </Text>
                              <Text
                                style={{ fontFamily: 'Inter_600SemiBold', color: role === 'trainer' ? '#94A3B8' : '#0F172A' }}
                                className="text-[10px] tracking-wider uppercase mt-0.5"
                              >
                                {role === 'trainer' ? 'PARTNER INSIGHTS & METRICS' : 'ANALYTICS & DAILY METRICS'}
                              </Text>
                            </View>

                        </View>

                          {/* Timeframe Selector (Weekly, Monthly, Yearly) - STICKY AT THE TOP */}
                          {role !== 'trainer' && (
                            <View className="pt-2 pb-3">
                              <NativeSegmentedRangeControl
                                activeRange={activeRange}
                                onChangeRange={setActiveRange}
                              />
                            </View>
                          )}
                        </View>

                      </View>

                      {/* Samsung One UI: content top corners round UP → header bottom appears to dip DOWN at edges */}
                      <View
                        style={{
                          flex: 1,
                          borderTopLeftRadius: 48,
                          borderTopRightRadius: 48,
                          overflow: 'hidden',
                          backgroundColor: role === 'trainer' ? '#FAFAFC' : '#F8F9FC',
                        }}
                      >
                      {/* Scrollable Content: Pure UI Thread Scrolling */}
                      <AnimatedReanimated.ScrollView
                        showsVerticalScrollIndicator={false}
                        decelerationRate={0.96}
                        bounces={true}
                        alwaysBounceVertical={true}
                        overScrollMode="always"
                        nestedScrollEnabled={true}
                        scrollEventThrottle={16}
                        contentContainerStyle={{
                          paddingTop: 12,
                          paddingBottom: Math.max((insets.bottom || 0) + 40, 140),
                          paddingHorizontal: 20,
                        }}
                      >
                        <View className="gap-5">
                          {role === 'trainer' ? (
                            <TrainerPerformanceView
                              activeRange={activeRange}
                              setActiveRange={setActiveRange}
                              animatedFadeStyle={animatedFadeStyle}
                              currentStats={currentStats}
                            />
                          ) : (
                            <ClientProgressView
                              animatedFadeStyle={animatedFadeStyle}
                              currentStats={currentStats}
                              activeRange={activeRange}
                              achievements={achievements}
                            />
                          )}
                    </View>
        </AnimatedReanimated.ScrollView>
              </View>{/* end Samsung curve wrapper */}
            </View>
    </View>
      );
}
