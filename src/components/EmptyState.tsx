import React from 'react';
import { View, Text, Pressable } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { softShadow } from '../utils/shadows';

export type EmptyStateType =
  | 'no-sessions'
  | 'no-notifications'
  | 'no-progress'
  | 'no-bookings'
  | 'no-favourite-trainer'
  | 'no-messages'
  | 'no-activities';

interface EmptyStateProps {
  type: EmptyStateType;
  onAction?: () => void;
  actionText?: string;
  message?: string;
  title?: string;
  showCard?: boolean;
}

function renderMinimalIcon(type: EmptyStateType) {
  const common = {
    width: 40,
    height: 40,
    viewBox: '0 0 24 24',
    fill: 'none' as const,
    stroke: '#E11D48',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (type) {
    case 'no-sessions':
      // Calendar schedule icon
      return (
        <Svg {...common}>
          <Rect x={3} y={4} width={18} height={18} rx={2} />
          <Path d="M16 2v4" />
          <Path d="M8 2v4" />
          <Path d="M3 10h18" />
          <Path d="M8 14h.01" />
          <Path d="M12 14h.01" />
          <Path d="M16 14h.01" />
          <Path d="M8 18h.01" />
          <Path d="M12 18h.01" />
        </Svg>
      );
    case 'no-notifications':
      return (
        <Svg {...common} stroke="#0F172A">
          <Path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <Path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </Svg>
      );
    case 'no-progress':
      return (
        <Svg {...common}>
          <Path d="M3 3v18h18" />
          <Path d="M18 17V9" />
          <Path d="M13 17V5" />
          <Path d="M8 17v-3" />
        </Svg>
      );
    case 'no-bookings':
      return (
        <Svg {...common}>
          <Path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
        </Svg>
      );
    case 'no-favourite-trainer':
      return (
        <Svg {...common}>
          <Path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </Svg>
      );
    case 'no-messages':
      return (
        <Svg {...common} stroke="#0F172A">
          <Path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </Svg>
      );
    case 'no-activities':
    default:
      return (
        <Svg {...common} stroke="#0F172A">
          <Circle cx={12} cy={12} r={9} />
          <Path d="M12 7v5l3 3" />
        </Svg>
      );
  }
}

export function EmptyState({
  type,
  onAction,
  actionText,
  message,
  title,
  showCard = true,
}: EmptyStateProps) {
  const getContent = () => {
    switch (type) {
      case 'no-sessions':
        return {
          title: 'No Active Sessions',
          description:
            message ||
            'You do not have any training sessions scheduled. Let’s get you matched with a coach.',
          icon: renderMinimalIcon('no-sessions'),
          defaultActionText: 'Schedule Session',
        };
      case 'no-notifications':
        return {
          title: 'All Caught Up',
          description:
            message ||
            'Your notification center is clear. We’ll notify you when your coach begins travel.',
          icon: renderMinimalIcon('no-notifications'),
          defaultActionText: 'Check Updates',
        };
      case 'no-progress':
        return {
          title: 'Ready to Begin?',
          description:
            message ||
            'Complete your first wellness session to generate recovery, consistency, and calorie analytics.',
          icon: renderMinimalIcon('no-progress'),
          defaultActionText: 'Start Tracking',
        };
      case 'no-bookings':
        return {
          title: 'No Bookings Yet',
          description:
            message ||
            'Book your first private home training session to get started on your wellness journey.',
          icon: renderMinimalIcon('no-bookings'),
          defaultActionText: 'Book Now',
        };
      case 'no-favourite-trainer':
        return {
          title: 'No Favorite Trainers',
          description:
            message ||
            'You have not trained with any coaches yet. Book a session to unlock favorite trainer selection.',
          icon: renderMinimalIcon('no-favourite-trainer'),
          defaultActionText: 'Explore Coaches',
        };
      case 'no-messages':
        return {
          title: 'No Active Messages',
          description:
            message ||
            'When you book a session, you can directly message or call your assigned trainer here.',
          icon: renderMinimalIcon('no-messages'),
          defaultActionText: 'Find a Coach',
        };
      case 'no-activities':
      default:
        return {
          title: 'No Activities Found',
          description:
            message || 'Check back later for new workouts, sessions, or community milestones.',
          icon: renderMinimalIcon('no-activities'),
          defaultActionText: 'Explore',
        };
    }
  };

  const content = getContent();

  return (
    <View
      style={[
        { width: '100%', marginTop: 48, marginBottom: 24 },
        showCard
          ? softShadow({ color: '#101828', opacity: 0.05, radius: 8, offsetY: 2 })
          : undefined,
      ]}
      className={`${
        showCard ? 'bg-white border border-[#E2E8F0] p-8 rounded-2xl' : 'py-10 px-4'
      } items-center justify-center w-full`}
    >
      <View className="mb-4 items-center justify-center">{content.icon}</View>
      <Text
        style={{
          fontFamily: 'Outfit_700Bold',
          fontSize: 18,
          color: '#0F172A',
          textAlign: 'center',
          alignSelf: 'center',
        }}
        className="tracking-tight text-center w-full"
      >
        {title || content.title}
      </Text>
      <Text
        style={{
          fontFamily: 'Outfit_400Regular',
          fontSize: 13,
          lineHeight: 20,
          color: '#64748B',
          textAlign: 'center',
          alignSelf: 'center',
          maxWidth: 300,
        }}
        className="text-center mt-2 px-2"
      >
        {message || content.description}
      </Text>
      {onAction && (
        <Pressable
          onPress={onAction}
          android_ripple={{ color: 'rgba(255, 255, 255, 0.2)' }}
          className="mt-6 bg-[#0F172A] px-6 py-3.5 rounded-full"
          style={softShadow({ color: '#0F172A', opacity: 0.1, radius: 4, offsetY: 2 })}
        >
          <Text
            style={{ fontFamily: 'Outfit_700Bold', fontSize: 12, letterSpacing: 1 }}
            className="text-white uppercase"
          >
            {actionText || content.defaultActionText}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
