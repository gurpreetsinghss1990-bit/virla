import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { softShadow } from '../../utils/shadows';

interface ClientLiveUpdateBannerProps {
  activeBooking: any;
  navigateSafely: (target: any) => void;
}

export const ClientLiveUpdateBanner: React.FC<ClientLiveUpdateBannerProps> = ({
  activeBooking,
  navigateSafely,
}) => {
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  if (!activeBooking || dismissedId === activeBooking.id) return null;

  return (
    <Pressable
      onPress={() => navigateSafely({ pathname: '/session-detail', params: { id: activeBooking.id } })}
      style={{
        marginHorizontal: 28,
        marginTop: 8,
        marginBottom: 4,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 16,
        paddingHorizontal: 12,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'relative',
        ...softShadow({ color: '#0F172A', opacity: 0.06, radius: 8, offsetY: 2 }),
      }}
    >
      {/* Small dismiss X button at top-right */}
      <Pressable
        onPress={(e) => {
          e.stopPropagation?.();
          setDismissedId(activeBooking.id);
        }}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={{
          position: 'absolute',
          top: 5,
          right: 6,
          width: 18,
          height: 18,
          borderRadius: 9,
          backgroundColor: '#F1F5F9',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10,
        }}
      >
        <Feather name="x" size={11} color="#64748B" />
      </Pressable>

      <View className="flex-row items-center gap-2.5 flex-1 pr-5">
        {/* Compact Live Radar Dot */}
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(225, 29, 72, 0.12)', alignItems: 'center', justifyContent: 'center' }}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: '#E11D48',
            }}
          />
        </View>

        <View className="flex-1">
          <View className="flex-row items-center gap-1.5">
            <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 9, letterSpacing: 0.8, color: '#64748B', textTransform: 'uppercase' }}>
              Live Update
            </Text>
            <View
              style={{ backgroundColor: 'rgba(16, 185, 129, 0.14)', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 999 }}
            >
              <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 8, color: '#059669', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                Active
              </Text>
            </View>
          </View>

          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, lineHeight: 15, color: '#0F172A', marginTop: 2 }} numberOfLines={1}>
            {activeBooking.timelineStatus === 'booked' && 'Your session is booked & confirmed. Coach details soon.'}
            {activeBooking.timelineStatus === 'trainer_assigned' && 'Your session is booked & confirmed. Coach details soon.'}
            {activeBooking.timelineStatus === 'trainer_accepted' && `Coach ${activeBooking.trainerName} accepted your booking`}
            {activeBooking.timelineStatus === 'trainer_preparing' && `Coach ${activeBooking.trainerName} is preparing gear`}
            {activeBooking.timelineStatus === 'trainer_travelling' && `Coach ${activeBooking.trainerName} is on the way`}
            {activeBooking.timelineStatus === 'trainer_arrived' && `Coach ${activeBooking.trainerName} arrived at your gate!`}
            {activeBooking.timelineStatus === 'otp_verified' && 'Check-in Verified. Starting workout.'}
            {activeBooking.timelineStatus === 'workout_started' && 'Workout in progress'}
            {activeBooking.timelineStatus === 'workout_completed' && 'Workout complete! Tap to submit feedback.'}
            {activeBooking.timelineStatus === 'trainer_report_submitted' && 'Session report submitted. Rate your workout.'}
            {activeBooking.timelineStatus === 'customer_review_pending' && 'Rating review pending. Share your experience.'}
          </Text>
        </View>
      </View>

      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: '#F8FAFC',
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: 10,
        }}
      >
        <Feather name="chevron-right" size={13} color="#475569" />
      </View>
    </Pressable>
  );
};
