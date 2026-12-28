import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, Rect, Path } from 'react-native-svg';
import { softShadow } from '../../utils/shadows';

export interface Experience {
  id: string;
  title: string;
  description: string;
  icon: string;
  gradientColors: string[];
  emoji: string;
  duration: number;
}

export const EXPERIENCES: Experience[] = [
  {
    id: 'exp-pilates',
    title: 'Pilates',
    description: 'Core strength, posture and sculpting',
    icon: 'activity',
    gradientColors: ['#F43F5E', '#E11D48'],
    emoji: '🤸‍♀️',
    duration: 60,
  },
  {
    id: 'exp-strength',
    title: 'Strength Training',
    description: 'Build strength and muscle',
    icon: 'dumbbell',
    gradientColors: ['#FF5A5F', '#FF385C'],
    emoji: '🏋️‍♂️',
    duration: 60,
  },
  {
    id: 'exp-flow',
    title: 'Yoga & Mobility',
    description: 'Improve flexibility and balance',
    icon: 'compass',
    gradientColors: ['#10B981', '#047857'],
    emoji: '🧘‍♀️',
    duration: 60,
  },
  {
    id: 'exp-rhythm',
    title: 'Dance Fitness',
    description: 'Cardio through dance',
    icon: 'music',
    gradientColors: ['#EC4899', '#BE185D'],
    emoji: '💃',
    duration: 60,
  },
  {
    id: 'exp-reset',
    title: 'Stretch & Recovery',
    description: 'Relax and restore your body',
    icon: 'coffee',
    gradientColors: ['#64748B', '#475569'],
    emoji: '🧘‍♂️',
    duration: 60,
  },
  {
    id: 'exp-combat',
    title: 'Boxing Fitness',
    description: 'Boxing drills and conditioning',
    icon: 'activity',
    gradientColors: ['#F59E0B', '#D97706'],
    emoji: '🥊',
    duration: 60,
  },
  {
    id: 'exp-aerial',
    title: 'Aerial Yoga',
    description: 'Yoga using aerial hammocks',
    icon: 'wind',
    gradientColors: ['#8B5CF6', '#6D28D9'],
    emoji: '🧘‍♀️',
    duration: 60,
  },
];

function renderExperienceIcon(id: string, color: string) {
  const common = {
    width: 24,
    height: 24,
    viewBox: '0 0 24 24',
    fill: 'none' as const,
    stroke: color,
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (id) {
    case 'exp-pilates':
      return (
        <Svg {...common}>
          <Circle cx={12} cy={5} r={2} />
          <Path d="M5 17c2-4 5-6 7-6s5 2 7 6" />
          <Path d="M8 20h8" />
        </Svg>
      );
    case 'exp-strength':
      return (
        <Svg {...common}>
          <Path d="M6.5 6.5h11" />
          <Path d="M6.5 17.5h11" />
          <Path d="M6 12h12" />
          <Rect x={3} y={8} width={3} height={8} rx={1} />
          <Rect x={18} y={8} width={3} height={8} rx={1} />
        </Svg>
      );
    case 'exp-flow':
      return (
        <Svg {...common}>
          <Circle cx={12} cy={5} r={2} />
          <Path d="M12 9v5" />
          <Path d="M7 12l5-2 5 2" />
          <Path d="M6 19c2-2 4-3 6-3s4 1 6 3" />
        </Svg>
      );
    case 'exp-rhythm':
      return (
        <Svg {...common}>
          <Path d="M9 18V5l12-2v13" />
          <Circle cx={6} cy={18} r={3} />
          <Circle cx={18} cy={16} r={3} />
        </Svg>
      );
    case 'exp-reset':
      return (
        <Svg {...common}>
          <Path d="M12 3a9 9 0 1 0 9 9" />
          <Path d="M12 7v5l3 3" />
          <Path d="M16 3l5 5" />
        </Svg>
      );
    case 'exp-combat':
      return (
        <Svg {...common}>
          <Path d="M18 11V7a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v5a4 4 0 0 0 4 4h2v3h6v-3a3 3 0 0 0 1-5z" />
          <Path d="M11 11h7" />
        </Svg>
      );
    case 'exp-aerial':
      return (
        <Svg {...common}>
          <Path d="M5 3v6a7 7 0 0 0 14 0V3" />
          <Circle cx={12} cy={11} r={2} />
          <Path d="M12 13v5" />
        </Svg>
      );
    default:
      return (
        <Svg {...common}>
          <Circle cx={12} cy={12} r={8} />
        </Svg>
      );
  }
}

interface BookingExperienceStepProps {
  selectedExperience: Experience | null;
  onSelectExperience: (exp: Experience | null) => void;
}

export const BookingExperienceStep = React.memo(function BookingExperienceStep({
  selectedExperience,
  onSelectExperience,
}: BookingExperienceStepProps) {
  return (
    <View className="gap-6">
      <View>
        <Text
          className="text-[#E11D48] text-[11px] uppercase tracking-[1.5px] mb-1.5"
          style={{ fontFamily: 'Outfit_700Bold' }}
        >
          TRAINING EXPERIENCE
        </Text>
        <Text
          className="text-[#0F172A] text-[26px] tracking-tight leading-tight mb-2"
          style={{ fontFamily: 'Outfit_700Bold' }}
        >
          Choose Workout Experience
        </Text>
        <Text
          className="text-[#64748B] text-[14px] leading-relaxed"
          style={{ fontFamily: 'Outfit_400Regular' }}
        >
          Select a specialized discipline for your certified coach to lead at your residence.
        </Text>
      </View>

      <View className="gap-3">
        {EXPERIENCES.map((exp) => {
          const isSelected = selectedExperience?.id === exp.id;
          return (
            <Pressable
              key={exp.id}
              android_ripple={{ color: 'rgba(225, 29, 72, 0.1)' }}
              onPress={() => {
                if (isSelected) {
                  onSelectExperience(null);
                } else {
                  onSelectExperience(exp);
                }
              }}
              className="rounded-2xl flex-row items-center gap-3.5"
              style={[
                expCardStyles.card,
                isSelected ? expCardStyles.cardSelected : expCardStyles.cardUnselected,
                softShadow({
                  color: isSelected ? '#E11D48' : '#0F172A',
                  opacity: isSelected ? 0.12 : 0.04,
                  radius: isSelected ? 14 : 3,
                  offsetY: isSelected ? 4 : 1,
                }),
              ]}
            >
              <View
                className="w-12 h-12 rounded-[14px] items-center justify-center border"
                style={isSelected ? expCardStyles.iconBoxSelected : expCardStyles.iconBoxUnselected}
              >
                {renderExperienceIcon(exp.id, isSelected ? '#E11D48' : '#0F172A')}
              </View>

              <View className="flex-1 min-w-0">
                <View className="flex-row items-center gap-2 mb-0.5">
                  <Text
                    className="text-[16px] font-semibold"
                    style={isSelected ? expCardStyles.titleSelected : expCardStyles.titleUnselected}
                    numberOfLines={1}
                  >
                    {exp.title}
                  </Text>
                  <View
                    className="px-2 py-0.5 rounded-full"
                    style={isSelected ? expCardStyles.badgeSelected : expCardStyles.badgeUnselected}
                  >
                    <Text
                      className="text-[10px] font-semibold uppercase tracking-wider"
                      style={isSelected ? expCardStyles.badgeTextSelected : expCardStyles.badgeTextUnselected}
                    >
                      {exp.duration} MIN
                    </Text>
                  </View>
                </View>
                <Text
                  className="text-[13px] font-normal"
                  style={isSelected ? expCardStyles.descSelected : expCardStyles.descUnselected}
                  numberOfLines={1}
                >
                  {exp.description}
                </Text>
              </View>

              <View
                className="w-5 h-5 rounded-full items-center justify-center"
                style={isSelected ? expCardStyles.radioSelected : expCardStyles.radioUnselected}
              >
                {isSelected && <Feather name="check" size={12} color="#FFFFFF" />}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

const expCardStyles = StyleSheet.create({
  card: {
    padding: 16,
    backgroundColor: '#FFFFFF',
  },
  cardSelected: {
    borderWidth: 1.5,
    borderColor: '#E11D48',
  },
  cardUnselected: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iconBoxSelected: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FFE4E6',
  },
  iconBoxUnselected: {
    backgroundColor: '#F8FAFC',
    borderColor: '#F1F5F9',
  },
  titleSelected: {
    color: '#0F172A',
    fontFamily: 'Outfit_600SemiBold',
  },
  titleUnselected: {
    color: '#0F172A',
    fontFamily: 'Outfit_600SemiBold',
  },
  badgeSelected: {
    backgroundColor: '#FFF1F2',
  },
  badgeUnselected: {
    backgroundColor: '#F1F5F9',
  },
  badgeTextSelected: {
    color: '#E11D48',
    fontFamily: 'Outfit_600SemiBold',
  },
  badgeTextUnselected: {
    color: '#64748B',
    fontFamily: 'Outfit_600SemiBold',
  },
  descSelected: {
    color: '#64748B',
    fontFamily: 'Outfit_400Regular',
  },
  descUnselected: {
    color: '#64748B',
    fontFamily: 'Outfit_400Regular',
  },
  radioSelected: {
    backgroundColor: '#E11D48',
    borderWidth: 1.5,
    borderColor: '#E11D48',
  },
  radioUnselected: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
  },
});
