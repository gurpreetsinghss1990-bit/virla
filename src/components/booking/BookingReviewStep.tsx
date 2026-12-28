import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Image as ExpoImage } from 'expo-image';
import { Loading } from '../Loading';
import { NativeSheet } from '../NativeSheet';
import { softShadow } from '../../utils/shadows';
import { Experience } from './BookingExperienceStep';

function getCustomerDisplayTime(timeRangeStr: string): string {
  const normalized = timeRangeStr.replace(/–/g, '-').replace(/\s+/g, ' ').trim();
  const parts = normalized.split('-');
  if (parts.length === 2) {
    return `${parts[0].trim()} — ${parts[1].trim()}`;
  }
  return normalized;
}

export interface BookingReviewStepProps {
  reservationTimeLeft: number;
  triggerTransition: (nextStep: number) => void;
  getWorkoutImage: (id: string) => string;
  selectedExperience: Experience | null;
  getFormattedDateLabel: () => string;
  selectedTime: string;
  trainerPref: 'any' | 'female' | 'male' | 'favourite';
  addresses: any[];
  selectedAddressId: string;
  workoutFrequency: string;
  injuriesOrPain: string[];
  healthConditions: string[];
  doctorAdvice: string;
  safetyNotes: string;
  showHealthDetailsModal: boolean;
  setShowHealthDetailsModal: (val: boolean) => void;
  trainerNote: string;
  setTrainerNote: (val: string) => void;
  handleChipPress: (label: string) => void;
  noteInputRef: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
  onOpenLegalCenter: () => void;
  handleConfirmBooking: () => Promise<void> | void;
  isConfirming: boolean;
}

export const BookingReviewStep = React.memo(function BookingReviewStep({
  reservationTimeLeft,
  triggerTransition,
  getWorkoutImage,
  selectedExperience,
  getFormattedDateLabel,
  selectedTime,
  trainerPref,
  addresses,
  selectedAddressId,
  workoutFrequency,
  injuriesOrPain,
  healthConditions,
  doctorAdvice,
  safetyNotes,
  showHealthDetailsModal,
  setShowHealthDetailsModal,
  trainerNote,
  setTrainerNote,
  handleChipPress,
  noteInputRef,
  onOpenLegalCenter,
  handleConfirmBooking,
  isConfirming,
}: BookingReviewStepProps) {
  const [isLocalConfirming, setIsLocalConfirming] = useState(false);

  const onConfirmPress = async () => {
    if (isConfirming || isLocalConfirming) return;
    setIsLocalConfirming(true);
    try {
      await handleConfirmBooking();
    } finally {
      setIsLocalConfirming(false);
    }
  };

  const isBusy = isConfirming || isLocalConfirming;

  return (
    <>
      <View className="gap-6 pb-6">
        {reservationTimeLeft > 0 && (
          <View className="bg-amber-50 border border-amber-200 p-3.5 rounded-2xl flex-row items-center justify-between shadow-sm">
            <View className="flex-row items-center gap-2">
              <Feather name="clock" size={15} color="#D97706" />
              <Text className="text-amber-800 text-xs font-medium">
                Slot reserved. Complete checkout in:
              </Text>
            </View>
            <Text className="text-amber-900 text-sm font-bold tracking-wide">
              {Math.floor(reservationTimeLeft / 60)}:
              {(reservationTimeLeft % 60).toString().padStart(2, '0')}
            </Text>
          </View>
        )}

        {/* Section 1 — Booking Summary Card */}
        <View
          className="bg-white p-5 rounded-[28px] shadow-sm gap-4"
          style={softShadow({ color: '#101828', opacity: 0.02, radius: 6, offsetY: 2 })}
        >
          <View className="flex-row justify-between items-center">
            <View className="flex-row items-center gap-2.5">
              <View className="w-8 h-8 rounded-full bg-rose-50 items-center justify-center">
                <Feather name="calendar" size={14} color="#E11D48" />
              </View>
              <Text className="text-zinc-900 text-sm font-bold tracking-tight">
                Booking Summary
              </Text>
            </View>
            <Pressable
              onPress={() => triggerTransition(1)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              className="bg-rose-50 border border-rose-100 rounded-xl px-3 py-1.5 flex-row items-center gap-1.5"
            >
              <Feather name="edit-2" size={12} color="#E11D48" />
              <Text className="text-[#E11D48] text-xs font-semibold">Edit</Text>
            </Pressable>
          </View>

          <View className="flex-row gap-4 items-center mt-1">
            <ExpoImage
              source={{ uri: getWorkoutImage(selectedExperience?.id || 'exp-strength') }}
              className="w-20 h-20 rounded-[20px] bg-zinc-50"
              contentFit="cover"
              cachePolicy="memory-disk"
            />
            <View className="flex-1 gap-1.5">
              <Text className="text-[#101828] text-base font-bold tracking-tight">
                {selectedExperience?.title || 'Workout Session'}
              </Text>
              <View className="flex-row">
                <View className="bg-rose-50 border border-rose-100 px-2.5 py-1 rounded-full flex-row items-center gap-1.5">
                  <Feather name="user" size={10} color="#E11D48" />
                  <Text className="text-[#E11D48] text-[11px] font-semibold">Solo Session</Text>
                </View>
              </View>
            </View>
          </View>

          <View className="mt-2">
            <View className="border-t border-dashed border-[#E5E7EB] py-3.5 flex-row justify-between items-center">
              <View className="flex-row items-center gap-2">
                <Feather name="calendar" size={15} color="#6B7280" />
                <Text className="text-[#6B7280] text-[13px] font-medium">Date</Text>
              </View>
              <Text className="text-[#101828] text-[13px] font-bold">
                {getFormattedDateLabel()}
              </Text>
            </View>

            <View className="border-t border-dashed border-[#E5E7EB] py-3.5 flex-row justify-between items-center">
              <View className="flex-row items-center gap-2">
                <Feather name="clock" size={15} color="#6B7280" />
                <Text className="text-[#6B7280] text-[13px] font-medium">Time</Text>
              </View>
              <Text className="text-[#101828] text-[13px] font-bold">
                {getCustomerDisplayTime(selectedTime)}{' '}
                <Text className="text-[#6B7280] font-normal">
                  ({selectedExperience?.duration || 60} min)
                </Text>
              </Text>
            </View>

            <View className="border-t border-dashed border-[#E5E7EB] py-3.5 flex-row justify-between items-center">
              <View className="flex-row items-center gap-2">
                <Feather name="user" size={15} color="#6B7280" />
                <Text className="text-[#6B7280] text-[13px] font-medium">Trainer Preference</Text>
              </View>
              <Text className="text-[#101828] text-[13px] font-bold">
                {trainerPref === 'any'
                  ? 'No Preference'
                  : trainerPref === 'female'
                  ? 'Female Trainer'
                  : trainerPref === 'male'
                  ? 'Male Trainer'
                  : 'Favorite Trainer'}
              </Text>
            </View>

            <View className="border-t border-dashed border-[#E5E7EB] py-3.5 flex-row justify-between items-start">
              <View className="flex-row items-center gap-2 mt-0.5">
                <Feather name="map-pin" size={15} color="#6B7280" />
                <Text className="text-[#6B7280] text-[13px] font-medium">Location</Text>
              </View>
              <Text className="text-[#101828] text-[13px] font-bold max-w-[60%] text-right leading-relaxed">
                {addresses.find((a) => a.id === selectedAddressId)?.addressLine ||
                  'Selected Location'}
              </Text>
            </View>

            <View className="border-t border-dashed border-[#E5E7EB] pt-3.5 flex-row justify-between items-center">
              <View className="flex-row items-center gap-2">
                <Feather name="credit-card" size={15} color="#6B7280" />
                <Text className="text-[#6B7280] text-[13px] font-medium">Credits</Text>
              </View>
              <Text className="text-[#101828] text-[13px] font-bold">1 Credit will be used</Text>
            </View>
          </View>
        </View>

        {/* About Your Health Summary Card */}
        <View
          className="bg-white p-4.5 rounded-[24px] shadow-2xs gap-3"
          style={softShadow({ color: '#101828', opacity: 0.02, radius: 6, offsetY: 2 })}
        >
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <View className="w-7 h-7 rounded-full bg-rose-50 items-center justify-center">
                <Feather name="heart" size={13} color="#E11D48" />
              </View>
              <Text className="text-zinc-900 text-[13px] font-bold tracking-tight">
                About your health
              </Text>
            </View>
            <Pressable
              onPress={() => setShowHealthDetailsModal(true)}
              className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-100"
            >
              <Text className="text-[#E11D48] text-[11px] font-black uppercase tracking-wider">
                View All
              </Text>
            </Pressable>
          </View>
          <Text className="text-zinc-500 text-xs font-normal leading-relaxed">
            Workout: {workoutFrequency} • Pain: {injuriesOrPain.join(', ')}
          </Text>
        </View>

        {/* Section 2 — Note to Your Trainer */}
        <View className="gap-3 mt-1">
          <View className="flex-row gap-3 items-center">
            <View className="w-9 h-9 rounded-full bg-rose-50 items-center justify-center">
              <Feather name="edit-3" size={16} color="#E11D48" />
            </View>
            <View className="flex-1">
              <View className="flex-row items-center gap-1.5">
                <Text className="text-[#101828] text-sm font-bold tracking-tight">
                  Note to Your Trainer
                </Text>
                <Text className="text-[#6B7280] text-xs font-medium">(Optional)</Text>
              </View>
              <Text className="text-[#6B7280] text-xs font-normal mt-0.5">
                Share anything that will help your trainer prepare better.
              </Text>
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="flex-row gap-2 mt-1 py-1"
            contentContainerStyle={{ gap: 8 }}
          >
            {[
              { label: 'I have yoga mat', icon: 'award' },
              { label: 'I have injury', icon: 'activity' },
              { label: 'Security gate access', icon: 'shield' },
              { label: 'Bring resistance bands', icon: 'gift' },
              { label: 'Other', icon: 'chevron-down' },
            ].map((chip) => {
              const isSelected = trainerNote.includes(chip.label);
              return (
                <Pressable
                  key={chip.label}
                  onPress={() => handleChipPress(chip.label)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  className={`px-3.5 py-2 rounded-full border flex-row items-center gap-1.5 ${
                    isSelected ? 'bg-rose-100/80 border-rose-300' : 'bg-rose-50/50 border-rose-100'
                  }`}
                >
                  <Feather name={chip.icon as any} size={12} color="#E11D48" />
                  <Text className="text-[#E11D48] text-xs font-semibold">{chip.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View className="relative bg-white rounded-2xl p-4 mt-0.5">
            <TextInput
              ref={noteInputRef}
              multiline
              numberOfLines={4}
              value={trainerNote}
              onChangeText={(text) => {
                if (text.length <= 250) {
                  setTrainerNote(text);
                }
              }}
              placeholder="Anything else your trainer should know..."
              placeholderTextColor="#9CA3AF"
              className="text-[#101828] text-sm font-medium h-20 text-start"
              style={{ minHeight: 80, padding: 0, textAlignVertical: 'top' }}
              maxLength={250}
            />
            <Text className="text-right text-[#9CA3AF] text-xs font-medium mt-1">
              {trainerNote.length}/250
            </Text>
          </View>
        </View>

        {/* Section 3 — Session Policies Card */}
        <View
          className="bg-white p-5 rounded-[28px] shadow-sm gap-4 mt-1"
          style={softShadow({ color: '#101828', opacity: 0.02, radius: 6, offsetY: 2 })}
        >
          <View className="flex-row justify-between items-center">
            <View className="flex-row items-center gap-2.5 flex-1 pr-2">
              <View className="w-8 h-8 rounded-full bg-amber-50 items-center justify-center">
                <Feather name="shield" size={15} color="#D97706" />
              </View>
              <View className="flex-1">
                <Text className="text-zinc-900 text-sm font-bold tracking-tight">
                  Session Policies
                </Text>
                <Text className="text-zinc-500 text-xs font-normal mt-0.5">
                  Cancellation, safety & session rules
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onOpenLegalCenter}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              className="bg-zinc-50 rounded-xl px-3 py-1.5 flex-row items-center gap-1"
            >
              <Text className="text-zinc-700 text-xs font-semibold">View Details</Text>
              <Feather name="chevron-right" size={12} color="#6B7280" />
            </Pressable>
          </View>

          <View className="bg-zinc-50/80 rounded-2xl p-3 gap-2.5">
            <View className="flex-row gap-2.5">
              <View className="flex-1 bg-white p-2.5 rounded-xl flex-row items-center gap-2.5">
                <View className="w-7 h-7 rounded-lg bg-indigo-50 items-center justify-center">
                  <Feather name="clock" size={13} color="#4F46E5" />
                </View>
                <View className="flex-1">
                  <Text className="text-zinc-900 text-xs font-bold leading-tight">15 Min Grace</Text>
                  <Text className="text-zinc-500 text-[10px] font-normal leading-tight mt-0.5">
                    Preparation window
                  </Text>
                </View>
              </View>

              <View className="flex-1 bg-white p-2.5 rounded-xl flex-row items-center gap-2.5">
                <View className="w-7 h-7 rounded-lg bg-emerald-50 items-center justify-center">
                  <Feather name="activity" size={13} color="#059669" />
                </View>
                <View className="flex-1">
                  <Text className="text-zinc-900 text-xs font-bold leading-tight">
                    60 Min Workout
                  </Text>
                  <Text className="text-zinc-500 text-[10px] font-normal leading-tight mt-0.5">
                    Starts after OTP
                  </Text>
                </View>
              </View>
            </View>

            <View className="flex-row gap-2.5">
              <View className="flex-1 bg-white p-2.5 rounded-xl flex-row items-center gap-2.5">
                <View className="w-7 h-7 rounded-lg bg-rose-50 items-center justify-center">
                  <Feather name="shield" size={13} color="#E11D48" />
                </View>
                <View className="flex-1">
                  <Text className="text-zinc-900 text-xs font-bold leading-tight">Fair & Clear</Text>
                  <Text className="text-zinc-500 text-[10px] font-normal leading-tight mt-0.5">
                    Transparent policy
                  </Text>
                </View>
              </View>

              <View className="flex-1 bg-white p-2.5 rounded-xl flex-row items-center gap-2.5">
                <View className="w-7 h-7 rounded-lg bg-purple-50 items-center justify-center">
                  <Feather name="lock" size={13} color="#7C3AED" />
                </View>
                <View className="flex-1">
                  <Text className="text-zinc-900 text-xs font-bold leading-tight">
                    Secure & Private
                  </Text>
                  <Text className="text-zinc-500 text-[10px] font-normal leading-tight mt-0.5">
                    Safety guaranteed
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Confirm Booking Primary Action */}
        <Pressable
          onPress={onConfirmPress}
          disabled={isBusy}
          android_ripple={{ color: 'rgba(255, 255, 255, 0.2)' }}
          className="w-full bg-[#E11D48] items-center justify-center flex-row gap-2 mt-4"
          style={{
            height: 56,
            borderRadius: 16,
            ...softShadow({ color: '#E11D48', opacity: 0.15, radius: 8, offsetY: 4 }),
          }}
        >
          {isBusy ? (
            <Loading size="small" color="white" />
          ) : (
            <>
              <Text className="text-white text-base font-bold">Confirm Booking</Text>
              <Feather name="chevron-right" size={18} color="white" />
            </>
          )}
        </Pressable>

        <View className="flex-row items-center justify-center gap-1.5 mt-1.5">
          <Feather name="lock" size={13} color="#9CA3AF" />
          <Text className="text-[#9CA3AF] text-xs font-medium">Your booking is 100% secure</Text>
        </View>
      </View>

      {/* Health & Safety Details Modal */}
      <NativeSheet
        visible={showHealthDetailsModal}
        onClose={() => setShowHealthDetailsModal(false)}
        fullHeight
      >
        <View className="w-full p-6 pb-6">
          <View className="flex-row items-center justify-between pb-4 border-b border-zinc-100">
            <View className="flex-row items-center gap-2">
              <View className="w-8 h-8 rounded-full bg-rose-50 items-center justify-center">
                <Feather name="heart" size={15} color="#E11D48" />
              </View>
              <Text className="text-zinc-950 text-base font-black tracking-tight">
                Health & Safety Details
              </Text>
            </View>
            <Pressable
              onPress={() => setShowHealthDetailsModal(false)}
              className="w-8 h-8 rounded-full bg-zinc-100 items-center justify-center"
            >
              <Feather name="x" size={16} color="#71717A" />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="mt-4 gap-4">
            <View className="bg-zinc-50 p-4 rounded-2xl gap-1">
              <Text className="text-zinc-400 text-[10px] font-bold uppercase tracking-wider">
                1. Workout Frequency
              </Text>
              <Text className="text-zinc-900 text-xs font-semibold">{workoutFrequency}</Text>
            </View>

            <View className="bg-zinc-50 p-4 rounded-2xl gap-1">
              <Text className="text-zinc-400 text-[10px] font-bold uppercase tracking-wider">
                2. Current Injuries or Pain
              </Text>
              <Text className="text-zinc-900 text-xs font-semibold">
                {injuriesOrPain.join(', ')}
              </Text>
            </View>

            <View className="bg-zinc-50 p-4 rounded-2xl gap-1">
              <Text className="text-zinc-400 text-[10px] font-bold uppercase tracking-wider">
                3. Health Conditions
              </Text>
              <Text className="text-zinc-900 text-xs font-semibold">
                {healthConditions.join(', ')}
              </Text>
            </View>

            <View className="bg-zinc-50 p-4 rounded-2xl gap-1">
              <Text className="text-zinc-400 text-[10px] font-bold uppercase tracking-wider">
                4. Doctor Advised Restrictions
              </Text>
              <Text className="text-zinc-900 text-xs font-semibold">{doctorAdvice}</Text>
            </View>

            {safetyNotes.trim() ? (
              <View className="bg-zinc-50 p-4 rounded-2xl gap-1">
                <Text className="text-zinc-400 text-[10px] font-bold uppercase tracking-wider">
                  5. Additional Safety Note
                </Text>
                <Text className="text-zinc-900 text-xs font-semibold">{safetyNotes}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={() => {
                setShowHealthDetailsModal(false);
                triggerTransition(5);
              }}
              className="py-3 rounded-2xl bg-zinc-100 items-center justify-center mt-2"
            >
              <Text className="text-zinc-800 text-xs font-bold">Edit Safety Details</Text>
            </Pressable>
          </ScrollView>
        </View>
      </NativeSheet>
    </>
  );
});
