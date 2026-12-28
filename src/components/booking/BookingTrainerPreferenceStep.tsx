import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Booking, Coach } from '../../types';
import { AvatarImage } from '../AvatarImage';
import { EmptyState } from '../EmptyState';
import { Loading } from '../Loading';
import { softShadow } from '../../utils/shadows';

export const TRAINER_PREFERENCES = [
  { id: 'any', label: 'No Preference', icon: 'shuffle', desc: 'Any expert match' },
  { id: 'female', label: 'Female Trainer', icon: 'smile', desc: 'Match female coach' },
  { id: 'male', label: 'Male Trainer', icon: 'user', desc: 'Match male coach' },
  { id: 'favourite', label: 'Favourite Trainer', icon: 'heart', desc: 'Choose saved favorites' },
] as const;

interface BookingTrainerPreferenceStepProps {
  trainerPref: 'any' | 'female' | 'male' | 'favourite';
  onSelectTrainerPref: (pref: 'any' | 'female' | 'male' | 'favourite') => void;
  selectedTrainerId: string;
  onSelectTrainerId: (id: string) => void;
  bookings: Booking[];
  coaches: Coach[];
  userId?: string;
}

export const BookingTrainerPreferenceStep = React.memo(function BookingTrainerPreferenceStep({
  trainerPref,
  onSelectTrainerPref,
  selectedTrainerId,
  onSelectTrainerId,
  bookings,
  coaches,
  userId,
}: BookingTrainerPreferenceStepProps) {
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(false);

  useEffect(() => {
    if (trainerPref !== 'favourite') {
      setIsLoadingFavorites(false);
      return;
    }
    setIsLoadingFavorites(true);
    const timer = setTimeout(() => {
      setIsLoadingFavorites(false);
    }, 180);
    return () => clearTimeout(timer);
  }, [trainerPref]);

  const favoriteCoaches = useMemo(() => {
    const pastTrainerIds = Array.from(
      new Set(
        bookings
          .filter((b) => (!userId || b.clientId === userId) && (b.trainerId || b.coachId))
          .map((b) => b.trainerId || b.coachId)
          .filter(Boolean)
      )
    );

    return coaches.filter(
      (c) =>
        pastTrainerIds.includes(c.id) &&
        !c.id.toLowerCase().includes('test') &&
        !c.name.toLowerCase().includes('test') &&
        !c.id.startsWith('c-')
    );
  }, [bookings, coaches, userId]);

  return (
    <View className="gap-6">
      <View>
        <Text
          className="text-[#E11D48] text-[11px] uppercase tracking-[1.5px] mb-1.5"
          style={{ fontFamily: 'Outfit_700Bold' }}
        >
          CONCIERGE MATCH
        </Text>
        <Text
          className="text-[#0F172A] text-[26px] tracking-tight leading-tight mb-2"
          style={{ fontFamily: 'Outfit_700Bold' }}
        >
          Trainer Preference
        </Text>
        <Text
          className="text-[#64748B] text-[14px] leading-relaxed"
          style={{ fontFamily: 'Outfit_400Regular' }}
        >
          Choose coach assignment preferences for your scheduled slot.
        </Text>
      </View>

      <View className="flex-row flex-wrap justify-between gap-y-3.5">
        {TRAINER_PREFERENCES.map((pref) => {
          const isSelected = trainerPref === pref.id;
          return (
            <Pressable
              key={pref.id}
              android_ripple={{ color: 'rgba(15, 23, 42, 0.08)' }}
              onPress={() => {
                onSelectTrainerPref(pref.id);
                if (pref.id !== 'favourite') {
                  onSelectTrainerId('');
                }
              }}
              className="w-[48%] rounded-[22px] border items-center justify-center gap-2"
              style={[
                {
                  paddingVertical: 18,
                  paddingHorizontal: 12,
                  minHeight: 116,
                },
                isSelected ? prefCardStyles.cardSelected : prefCardStyles.cardUnselected,
              ]}
            >
              <Feather name={pref.icon as any} size={20} color={isSelected ? '#F59E0B' : '#71717A'} />
              <View className="items-center">
                <Text
                  className="text-[13px] tracking-tight text-center"
                  style={isSelected ? prefCardStyles.labelSelected : prefCardStyles.labelUnselected}
                >
                  {pref.label}
                </Text>
                <Text
                  className="text-[11px] text-center mt-0.5"
                  style={isSelected ? prefCardStyles.descSelected : prefCardStyles.descUnselected}
                >
                  {pref.desc}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Favourites Section */}
      {trainerPref === 'favourite' && (
        <View className="mt-4 gap-3">
          <Text
            className="text-[#101828] text-xs uppercase tracking-wider pl-1"
            style={{ fontFamily: 'Outfit_700Bold' }}
          >
            Select Favorite Coach
          </Text>
          {isLoadingFavorites ? (
            <View className="py-6 items-center justify-center">
              <Loading size="small" color="#E11D48" />
            </View>
          ) : favoriteCoaches.length === 0 ? (
            <EmptyState type="no-favourite-trainer" />
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 16, paddingHorizontal: 4, paddingVertical: 8 }}
            >
              {favoriteCoaches.map((coach) => {
                const isSelected = selectedTrainerId === coach.id;
                return (
                  <Pressable
                    key={coach.id}
                    onPress={() => {
                      onSelectTrainerId(isSelected ? '' : coach.id);
                    }}
                    className="items-center gap-2"
                    style={{ minWidth: 80, maxWidth: 96 }}
                  >
                    <View
                      className={`w-16 h-16 rounded-full items-center justify-center border-2 ${
                        isSelected ? 'border-[#E11D48] bg-rose-50' : 'border-zinc-200 bg-zinc-100'
                      }`}
                      style={softShadow({
                        color: isSelected ? '#E11D48' : '#101828',
                        opacity: isSelected ? 0.25 : 0.04,
                        radius: 4,
                        offsetY: 2,
                      })}
                    >
                      <AvatarImage
                        uri={coach.photo}
                        gender={coach.gender}
                        className="w-14 h-14 rounded-full"
                        contentFit="cover"
                        cachePolicy="memory-disk"
                      />
                      {isSelected && (
                        <View className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-[#E11D48] items-center justify-center border-2 border-white">
                          <Feather name="check" size={10} color="white" />
                        </View>
                      )}
                    </View>
                    <Text
                      numberOfLines={2}
                      className={`text-[11px] text-center ${
                        isSelected ? 'text-[#E11D48]' : 'text-zinc-900'
                      }`}
                      style={{ fontFamily: 'Outfit_700Bold' }}
                    >
                      {coach.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}
    </View>
  );
});

const prefCardStyles = StyleSheet.create({
  cardSelected: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  cardUnselected: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  labelSelected: {
    color: '#FFFFFF',
    fontFamily: 'Outfit_600SemiBold',
  },
  labelUnselected: {
    color: '#0F172A',
    fontFamily: 'Outfit_600SemiBold',
  },
  descSelected: {
    color: '#94A3B8',
    fontFamily: 'Outfit_400Regular',
  },
  descUnselected: {
    color: '#64748B',
    fontFamily: 'Outfit_400Regular',
  },
});
