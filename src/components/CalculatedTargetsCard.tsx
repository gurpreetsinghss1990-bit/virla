import React, { useMemo } from 'react';
import { View, Text, Pressable, Vibration } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { useAIWellnessStore, AIWellnessPlan } from '../store/aiWellnessStore';
import { useUserProfileStore } from '../store/userProfileStore';
import { NativeProgressBar } from './NativeProgressBar';

import { softShadow } from '../utils/shadows';
function parseWeightToKg(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const raw = String(input).trim().toLowerCase();
  if (!raw) return null;
  const value = parseFloat(raw.replace(/,/g, ''));
  if (!Number.isFinite(value) || value <= 0) return null;
  if (raw.includes('lb') || raw.includes('pound')) return value * 0.45359237;
  return value;
}

function parseHeightToCm(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const raw = String(input).trim().toLowerCase();
  if (!raw) return null;

  const ftIn = raw.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)\s*(\d+(?:\.\d+)?)\s*(?:"|''|in|inch|inches)?$/);
  if (ftIn) {
    const feet = parseFloat(ftIn[1]);
    const inches = parseFloat(ftIn[2]);
    if (feet >= 3 && feet <= 8 && inches >= 0 && inches < 12) return (feet * 12 + inches) * 2.54;
  }

  const value = parseFloat(raw.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(value) || value <= 0) return null;
  if (raw.includes('cm')) return value >= 90 && value <= 250 ? value : null;
  if (raw.includes('"') || raw.includes("''") || /\b(in|inch|inches)\b/.test(raw)) return value * 2.54;
  if (raw.includes("'") || /\b(ft|feet)\b/.test(raw)) return value * 30.48;
  if (value >= 90 && value <= 250) return value;
  if (value >= 3 && value <= 8) return value * 30.48;
  if (value >= 36 && value <= 98) return value * 2.54;
  return null;
}

interface CalculatedTargetsCardProps {
  plan?: AIWellnessPlan | null;
  onPress?: () => void;
  showNavigation?: boolean;
}

export const CalculatedTargetsCard: React.FC<CalculatedTargetsCardProps> = ({
  plan: propPlan,
  onPress,
  showNavigation = true,
}) => {
  const router = useRouter();
  const { savedPlan } = useAIWellnessStore();
  const profile = useUserProfileStore();

  const plan = propPlan !== undefined ? propPlan : savedPlan;

  const targets = useMemo(() => {
    if (plan) {
      return {
        goal: plan.fitnessGoal || profile.targetGoal || 'Fitness Protocol',
        calories: Number(plan.dailyCalories) || 0,
        protein: Number(plan.proteinTarget) || 0,
        carbs: Number(plan.carbTarget) || 0,
        fats: Number(plan.fatTarget) || 0,
        water: plan.hydrationGoal || '--',
        steps: Number(plan.dailyStepGoal) || 0,
        frequency: plan.workoutFrequency || '--',
        isAiGenerated: true,
        needsProfile: false,
      };
    }

    // Scientific Mifflin-St Jeor BMR/TDEE calculated from real user profile metrics (no fake defaults)
    const weightVal = parseWeightToKg(profile.weight);
    const heightVal = parseHeightToCm(profile.height);
    const genderVal = (profile.gender || '').trim().toLowerCase();

    let ageVal: number | null = null;
    if (profile.dob) {
      const birth = new Date(profile.dob);
      if (!Number.isNaN(birth.getTime())) {
        const now = new Date();
        let years = now.getFullYear() - birth.getFullYear();
        const m = now.getMonth() - birth.getMonth();
        if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
          years--;
        }
        if (years > 5 && years < 120) ageVal = years;
      }
    }
    if (ageVal === null) {
      const profileAge = Number(profile.age);
      if (Number.isFinite(profileAge) && profileAge > 5 && profileAge < 120) {
        ageVal = Math.round(profileAge);
      }
    }

    const hasRealMetrics =
      weightVal !== null &&
      heightVal !== null &&
      ageVal !== null &&
      genderVal.length > 0;

    if (!hasRealMetrics) {
      return {
        goal: 'Complete Profile',
        calories: 0,
        protein: 0,
        carbs: 0,
        fats: 0,
        water: '--',
        steps: 0,
        frequency: '--',
        isAiGenerated: false,
        needsProfile: true,
      };
    }

    const age = ageVal as number;
    const isFemale = genderVal.startsWith('f');
    const bmr = 10 * weightVal + 6.25 * heightVal - 5 * age + (isFemale ? -161 : 5);

    const fitnessLevel = (profile.fitnessLevel || '').trim().toLowerCase();
    const activityMultiplier =
      fitnessLevel.includes('sedentary')
        ? 1.2
        : fitnessLevel.includes('light') || fitnessLevel.includes('beginner')
          ? 1.375
          : fitnessLevel.includes('active') || fitnessLevel.includes('advanced') || fitnessLevel.includes('athlete')
            ? 1.725
            : 1.55; // Moderate default

    const tdee = bmr * activityMultiplier;
    const isDeficit = profile.targetGoal === 'Fat Loss' || profile.targetGoal === 'Weight Loss';
    const isSurplus = profile.targetGoal === 'Muscle Gain' || profile.targetGoal === 'Strength';
    const calcCalories = Math.round(isDeficit ? tdee - 400 : isSurplus ? tdee + 300 : tdee);
    const calcProtein = Math.round(weightVal * 1.8);
    const calcFats = Math.round((calcCalories * 0.25) / 9);
    const calcCarbs = Math.max(50, Math.round((calcCalories - (calcProtein * 4 + calcFats * 9)) / 4));

    return {
      goal: profile.targetGoal || 'Personal Target',
      calories: calcCalories,
      protein: calcProtein,
      carbs: calcCarbs,
      fats: calcFats,
      water: `${(weightVal * 0.035).toFixed(1)} L`,
      steps: 10000,
      frequency: '4-5 Days/Wk',
      isAiGenerated: false,
      needsProfile: false,
    };
  }, [plan, profile.targetGoal, profile.weight, profile.height, profile.dob, profile.gender, profile.age, profile.fitnessLevel]);

  const handleCardPress = () => {
    try {
      Vibration.vibrate(10);
    } catch {}

    if (onPress) {
      onPress();
    } else if (showNavigation) {
      router.push('/virla-ai' as any);
    }
  };

  // Safe percentage calculations for macro bars
  const totalMacroCalories = targets.protein * 4 + targets.carbs * 4 + targets.fats * 9;
  const baseCalories = totalMacroCalories > 0 ? totalMacroCalories : targets.calories;
  const macroPercent = (calories: number, minimum: number) => {
    if (!Number.isFinite(baseCalories) || baseCalories <= 0 || calories <= 0) return 0;
    return Math.min(100, Math.max(minimum, Math.round((calories / baseCalories) * 100)));
  };
  const proteinPercent = macroPercent(targets.protein * 4, 15);
  const carbsPercent = macroPercent(targets.carbs * 4, 20);
  const fatsPercent = macroPercent(targets.fats * 9, 15);
  const stepsLabel = targets.steps > 0 ? targets.steps.toLocaleString() : '--';

  return (
    <View
      style={{
        backgroundColor: '#0D0F17',
        borderColor: 'rgba(255, 255, 255, 0.08)',
        borderWidth: 1,
        borderRadius: 24,
        padding: 20,
        ...softShadow({ color: '#0F172A', opacity: 0.35, radius: 20, offsetY: 10 }),
      }}
    >
      {/* Top Tag & Goal Header */}
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          {/* Sparkle 4-point star icon exact SVG match from Stitch code.html */}
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="#D8B4FE">
            <Path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" />
          </Svg>
          <Text
            style={{
              fontFamily: 'Outfit_700Bold',
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: 1.2,
              color: '#CBD5E1',
            }}
          >
            CALCULATED TARGETS
          </Text>
        </View>

        <View className="flex-row items-center gap-2">
          <View 
            style={{
              backgroundColor: 'rgba(30, 41, 59, 0.8)',
              borderWidth: 1,
              borderColor: '#334155',
              paddingHorizontal: 10,
              paddingVertical: 3,
              borderRadius: 9999,
            }}
          >
            <Text
              style={{
                fontFamily: 'Outfit_600SemiBold',
                fontSize: 10,
                color: '#CBD5E1',
                textTransform: 'uppercase',
                letterSpacing: 0.8,
              }}
            >
              {targets.goal}
            </Text>
          </View>

          {showNavigation && (
            <Pressable
              onPress={handleCardPress}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                backgroundColor: '#1E293B',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Feather name="arrow-up-right" size={13} color="#CBD5E1" />
            </Pressable>
          )}
        </View>
      </View>

      {/* Headline Calorie Target */}
      <View className="flex-row justify-between items-baseline mt-3.5">
        <Text 
          style={{ fontFamily: 'Outfit_700Bold' }} 
          className="text-white text-[32px] tracking-tight font-bold"
        >
          {targets.calories.toLocaleString()} <Text style={{ fontSize: 22, fontWeight: '700' }}>kcal</Text>
        </Text>
        <Text style={{ fontFamily: 'Outfit_500Medium' }} className="text-slate-400 text-xs font-medium">
          Daily Calorie Target
        </Text>
      </View>

      {/* Hairline divider directly separating headline from macro bars */}
      <View
        style={{
          height: 1,
          backgroundColor: 'rgba(255, 255, 255, 0.09)',
          marginVertical: 14,
        }}
      />

      {/* Macro Progress Sliders */}
      <View style={{ gap: 12 }}>
        {/* Protein */}
        <View style={{ gap: 6 }}>
          <View className="flex-row justify-between items-center">
            <Text
              style={{
                fontSize: 11,
                fontWeight: '600',
                textTransform: 'uppercase',
                letterSpacing: 0.88,
                color: 'rgba(255, 255, 255, 0.55)',
              }}
            >
              Protein
            </Text>
            <Text className="text-white text-xs font-bold">
              {targets.protein}g
            </Text>
          </View>
          <NativeProgressBar progress={proteinPercent / 100} color="#E11D48" trackColor="#1E293B" height={6} />
        </View>

        {/* Carbohydrates */}
        <View style={{ gap: 6 }}>
          <View className="flex-row justify-between items-center">
            <Text
              style={{
                fontSize: 11,
                fontWeight: '600',
                textTransform: 'uppercase',
                letterSpacing: 0.88,
                color: 'rgba(255, 255, 255, 0.55)',
              }}
            >
              Carbohydrates
            </Text>
            <Text className="text-white text-xs font-bold">
              {targets.carbs}g
            </Text>
          </View>
          <NativeProgressBar progress={carbsPercent / 100} color="#6366F1" trackColor="#1E293B" height={6} />
        </View>

        {/* Fats */}
        <View style={{ gap: 6 }}>
          <View className="flex-row justify-between items-center">
            <Text
              style={{
                fontSize: 11,
                fontWeight: '600',
                textTransform: 'uppercase',
                letterSpacing: 0.88,
                color: 'rgba(255, 255, 255, 0.55)',
              }}
            >
              Fats
            </Text>
            <Text className="text-white text-xs font-bold">
              {targets.fats}g
            </Text>
          </View>
          <NativeProgressBar progress={fatsPercent / 100} color="#F59E0B" trackColor="#1E293B" height={6} />
        </View>
      </View>

      {/* Hairline divider before bottom chips */}
      <View
        style={{
          height: 1,
          backgroundColor: 'rgba(255, 255, 255, 0.09)',
          marginVertical: 14,
        }}
      />

      {/* Micro-Metrics Row */}
      <View className="flex-row justify-between items-center">
        <View className="items-center flex-1">
          <Text className="text-zinc-400 text-[10px] font-semibold uppercase tracking-wider">Water</Text>
          <Text className="text-white text-sm font-bold mt-1">{targets.water}</Text>
        </View>
        <View className="h-6 w-[1px] bg-white/10" />
        <View className="items-center flex-1">
          <Text className="text-zinc-400 text-[10px] font-semibold uppercase tracking-wider">Steps</Text>
          <Text className="text-white text-sm font-bold mt-1">{stepsLabel}</Text>
        </View>
        <View className="h-6 w-[1px] bg-white/10" />
        <View className="items-center flex-1">
          <Text className="text-zinc-400 text-[10px] font-semibold uppercase tracking-wider">Frequency</Text>
          <Text className="text-white text-sm font-bold mt-1" numberOfLines={1}>{targets.frequency}</Text>
        </View>
      </View>

      {/* Interactive Footer Navigation Bar */}
      {showNavigation && (
        <Pressable
          onPress={handleCardPress}
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: 'rgba(255, 255, 255, 0.07)',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View className="flex-row items-center gap-1.5">
            <View className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <Text className="text-zinc-400 text-[11px] font-medium">
              {targets.needsProfile
                ? 'Complete Profile'
                : targets.isAiGenerated
                ? 'Active AI Protocol'
                : 'Scientific Profile Estimate'}
            </Text>
          </View>
          <View className="flex-row items-center gap-1">
            <Text style={{ fontFamily: 'Outfit_700Bold' }} className="text-[#E11D48] text-[11px] font-bold">
              {targets.needsProfile
                ? 'Complete Profile'
                : targets.isAiGenerated
                ? 'View Protocol'
                : 'Customize Plan'}
            </Text>
            <Feather name="chevron-right" size={13} color="#E11D48" />
          </View>
        </Pressable>
      )}
    </View>
  );
};
