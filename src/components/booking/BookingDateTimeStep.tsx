import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, Alert, Dimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { EdgeInsets } from 'react-native-safe-area-context';
import { Loading } from '../Loading';
import { softShadow } from '../../utils/shadows';
import { getCurrentServerTime, getISTDateInfo } from '../../database/Database';
import { formatToDDMMYYYY, normalizeDate } from '../../utils/date';
import { Experience } from './BookingExperienceStep';

function getStartHour24(timeRangeStr: string): number {
  const firstPart = timeRangeStr.split('-')[0]?.trim() || '';
  const match = firstPart.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!match) return 12;
  let hour = parseInt(match[1], 10);
  const ampm = (match[3] || '').toUpperCase();
  if (ampm === 'PM' && hour < 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;
  return hour;
}

function getStartTimeLabel(timeRangeStr: string): string {
  const firstPart = timeRangeStr.split('-')[0]?.trim() || timeRangeStr;
  return firstPart;
}

export interface BookingDateTimeStepProps {
  insets: EdgeInsets;
  dateSelectionType: 'today' | 'tomorrow' | 'dayafter' | 'calendar';
  setDateSelectionType: (val: 'today' | 'tomorrow' | 'dayafter' | 'calendar') => void;
  showCalendarPicker: boolean;
  setShowCalendarPicker: (val: boolean) => void;
  selectedDate: string;
  setSelectedDate: (val: string) => void;
  selectedTime: string;
  setSelectedTime: (val: string) => void;
  loadAvailabilityForSelectedDate: (dateStr: string) => Promise<void> | void;
  calendarItems: any[];
  calendarAvailability: Record<string, boolean>;
  isLoadingAvailability: boolean;
  addresses: any[];
  selectedAddressId: string;
  triggerTransition: (nextStep: number) => void;
  displaySlots: any[];
  selectedExperience: Experience | null;
  trainerPref: 'any' | 'female' | 'male' | 'favourite';
  handleSelectSlot: (time: string, trainers: any[]) => Promise<void> | void;
}

export const BookingDateTimeStep = React.memo(function BookingDateTimeStep({
  insets,
  showCalendarPicker,
  setShowCalendarPicker,
  selectedDate,
  setSelectedDate,
  selectedTime,
  setSelectedTime,
  loadAvailabilityForSelectedDate,
  calendarItems,
  isLoadingAvailability,
  addresses,
  selectedAddressId,
  triggerTransition,
  displaySlots,
  selectedExperience,
  trainerPref,
  handleSelectSlot,
}: BookingDateTimeStepProps) {
  const [isSelectingSlotTime, setIsSelectingSlotTime] = useState<string | null>(null);
  const [isSwitchingDate, setIsSwitchingDate] = useState(false);

  const onDateLoad = async (targetDate: string) => {
    setIsSwitchingDate(true);
    try {
      await loadAvailabilityForSelectedDate(targetDate);
    } finally {
      setIsSwitchingDate(false);
    }
  };

  const onSlotPress = async (slotObj: any, isPicked: boolean) => {
    if (isPicked) {
      setSelectedTime('');
      return;
    }
    setIsSelectingSlotTime(slotObj.time);
    try {
      await handleSelectSlot(slotObj.time, slotObj.trainers || []);
    } finally {
      setIsSelectingSlotTime(null);
    }
  };

  const fiveDayCards = useMemo(() => {
    const istNow = getCurrentServerTime();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const cards = [];
    for (let offset = 0; offset < 5; offset++) {
      const d = new Date(istNow.getTime() + offset * 24 * 60 * 60 * 1000);
      const info = getISTDateInfo(d);
      const dateObj = new Date(info.year, info.month - 1, info.day);
      const dateString = `${months[info.month - 1]} ${info.day}, ${info.year}`;
      cards.push({
        key: `five-day-${offset}`,
        dateString,
        weekday: weekdays[dateObj.getDay()],
        dayNum: String(info.day),
        isToday: offset === 0,
      });
    }
    return cards;
  }, []);

  const customCalendarCards = useMemo(() => {
    return (calendarItems || []).filter((item) => item.type !== 'month-badge');
  }, [calendarItems]);

  const activeMonthTitle = useMemo(() => {
    if (selectedDate) {
      const parts = selectedDate.split(' ');
      if (parts.length >= 3) {
        return `${parts[0]} ${parts[2]}`;
      }
    }
    const now = getCurrentServerTime();
    const info = getISTDateInfo(now);
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    return `${months[info.month - 1]} ${info.year}`;
  }, [selectedDate]);

  const groupedSlots = useMemo(() => {
    const morning: any[] = [];
    const afternoon: any[] = [];
    const evening: any[] = [];
    for (const slot of displaySlots || []) {
      const hr = getStartHour24(slot.time || '');
      if (hr < 12) morning.push(slot);
      else if (hr < 17) afternoon.push(slot);
      else evening.push(slot);
    }
    return [
      { key: 'morning', title: 'Morning', icon: 'sunrise' as const, slots: morning },
      { key: 'afternoon', title: 'Afternoon', icon: 'sun' as const, slots: afternoon },
      { key: 'evening', title: 'Evening', icon: 'moon' as const, slots: evening },
    ].filter((g) => g.slots.length > 0);
  }, [displaySlots]);

  const customerAddress = addresses.find((a) => a.id === selectedAddressId);
  const customerHasNoCoords = selectedAddressId
    ? !customerAddress ||
      customerAddress.lat === undefined ||
      customerAddress.lng === undefined ||
      customerAddress.lat === null ||
      customerAddress.lng === null
    : false;

  const showLoader = isLoadingAvailability || isSwitchingDate;

  return (
    <View style={{ height: Dimensions.get('window').height - insets.top - 80 }} className="gap-5">
      {/* Header */}
      <View>
        <Text
          className="text-[#E11D48] text-[11px] uppercase tracking-[1.5px] mb-1.5"
          style={{ fontFamily: 'Outfit_700Bold' }}
        >
          SESSION SCHEDULE
        </Text>
        <Text
          className="text-[#0F172A] text-[26px] tracking-tight leading-tight mb-1.5"
          style={{ fontFamily: 'Outfit_700Bold' }}
        >
          Select Date & Time
        </Text>
        <Text
          className="text-[#64748B] text-[14px] leading-relaxed"
          style={{ fontFamily: 'Outfit_400Regular' }}
        >
          Choose your preferred day and 60-minute training slot.
        </Text>
      </View>

      {/* Month & Horizontal Date Cards */}
      <View className="gap-2.5">
        <View className="flex-row items-center justify-between">
          <Text
            className="text-[#0F172A] text-[15px]"
            style={{ fontFamily: 'Outfit_700Bold' }}
          >
            {activeMonthTitle}
          </Text>
          <Pressable
            onPress={() => setShowCalendarPicker(!showCalendarPicker)}
            className={`px-3 py-1.5 rounded-full border flex-row items-center gap-1.5 ${
              showCalendarPicker
                ? 'bg-[#0F172A] border-[#0F172A]'
                : 'bg-white border-[#E2E8F0]'
            }`}
          >
            <Feather
              name="calendar"
              size={12}
              color={showCalendarPicker ? '#FFFFFF' : '#0F172A'}
            />
            <Text
              className={`text-[11px] ${
                showCalendarPicker ? 'text-white' : 'text-[#0F172A]'
              }`}
              style={{ fontFamily: 'Outfit_600SemiBold' }}
            >
              {showCalendarPicker ? 'Hide Calendar' : 'Custom Date'}
            </Text>
          </Pressable>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingVertical: 2 }}
        >
          {fiveDayCards.map((item) => {
            const isPicked = selectedDate === item.dateString;
            return (
              <Pressable
                key={item.key}
                android_ripple={{
                  color: isPicked ? 'rgba(255, 255, 255, 0.2)' : 'rgba(15, 23, 42, 0.08)',
                }}
                onPress={() => {
                  setSelectedDate(item.dateString);
                  setSelectedTime('');
                  onDateLoad(item.dateString);
                }}
                className={`w-[64px] py-3 rounded-2xl border items-center justify-center ${
                  isPicked
                    ? 'bg-[#0F172A] border-[#0F172A]'
                    : 'bg-white border-[#E2E8F0]'
                }`}
                style={softShadow({
                  color: '#0F172A',
                  opacity: isPicked ? 0.14 : 0.03,
                  radius: isPicked ? 8 : 3,
                  offsetY: 2,
                })}
              >
                {item.isToday ? (
                  <Text
                    className={`text-[9px] mb-0.5 ${
                      isPicked ? 'text-slate-300' : 'text-[#94A3B8]'
                    }`}
                    style={{ fontFamily: 'Outfit_500Medium' }}
                  >
                    Today
                  </Text>
                ) : (
                  <View className="h-[13px]" />
                )}
                <Text
                  className={`text-[11px] ${
                    isPicked ? 'text-slate-200' : 'text-[#64748B]'
                  }`}
                  style={{ fontFamily: 'Outfit_500Medium' }}
                >
                  {item.weekday}
                </Text>
                <Text
                  className={`text-[18px] mt-0.5 ${
                    isPicked ? 'text-white' : 'text-[#0F172A]'
                  }`}
                  style={{ fontFamily: 'Outfit_700Bold' }}
                >
                  {item.dayNum}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {showCalendarPicker && customCalendarCards.length > 0 && (
          <View className="bg-white border border-[#E2E8F0] p-3 rounded-2xl mt-1">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
            >
              {customCalendarCards.map((item) => {
                const isPicked = selectedDate === item.dateString;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => {
                      setSelectedDate(item.dateString);
                      setSelectedTime('');
                      onDateLoad(item.dateString);
                    }}
                    className={`w-14 h-14 rounded-full border items-center justify-center ${
                      isPicked
                        ? 'bg-[#E11D48] border-[#E11D48]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0]'
                    }`}
                  >
                    <Text
                      className={`text-[9px] uppercase ${
                        isPicked ? 'text-white/80' : 'text-[#64748B]'
                      }`}
                      style={{ fontFamily: 'Outfit_600SemiBold' }}
                    >
                      {item.weekday}
                    </Text>
                    <Text
                      className={`text-sm ${
                        isPicked ? 'text-white' : 'text-[#0F172A]'
                      }`}
                      style={{ fontFamily: 'Outfit_700Bold' }}
                    >
                      {item.dayNum}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}
      </View>

      {/* Time Slots List */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 160, gap: 18 }}
      >
        {!selectedDate ? (
          <View
            className="bg-white border border-[#E2E8F0] p-8 rounded-2xl items-center justify-center mt-2 gap-2"
            style={{ minHeight: 160 }}
          >
            <Feather name="calendar" size={28} color="#94A3B8" />
            <Text
              className="text-[#0F172A] text-sm text-center"
              style={{ fontFamily: 'Outfit_700Bold' }}
            >
              Select a date above
            </Text>
            <Text
              className="text-[#64748B] text-xs text-center"
              style={{ fontFamily: 'Outfit_400Regular' }}
            >
              Choose any date to view available 60-minute training slots.
            </Text>
          </View>
        ) : showLoader ? (
          <View
            className="bg-white border border-[#E2E8F0] p-8 rounded-2xl items-center justify-center mt-2"
            style={{ minHeight: 180 }}
          >
            <Loading size="large" color="#E11D48" />
            <Text
              className="text-[#64748B] text-xs uppercase tracking-widest text-center mt-4"
              style={{ fontFamily: 'Outfit_700Bold' }}
            >
              Checking availability for {formatToDDMMYYYY(selectedDate)}...
            </Text>
          </View>
        ) : customerHasNoCoords ? (
          <View className="bg-white border border-[#E2E8F0] p-8 rounded-2xl items-center gap-6 mt-2">
            <View className="w-16 h-16 rounded-full bg-[#FFF1F2] items-center justify-center">
              <Feather name="map-pin" size={32} color="#E11D48" />
            </View>
            <View className="items-center gap-2">
              <Text
                className="text-[#0F172A] text-base text-center"
                style={{ fontFamily: 'Outfit_700Bold' }}
              >
                Location Coordinates Missing
              </Text>
              <Text
                className="text-[#64748B] text-xs leading-relaxed text-center max-w-[85%]"
                style={{ fontFamily: 'Outfit_400Regular' }}
              >
                The selected address does not have valid GPS coordinates. Please select or edit your address.
              </Text>
            </View>
            <Pressable
              onPress={() => triggerTransition(3)}
              className="bg-[#0F172A] py-4 px-8 rounded-full items-center justify-center w-full"
            >
              <Text
                className="text-white text-xs uppercase tracking-wider"
                style={{ fontFamily: 'Outfit_700Bold' }}
              >
                Select Location
              </Text>
            </Pressable>
          </View>
        ) : displaySlots.length === 0 ? (
          (() => {
            const selectedNormalized = normalizeDate(selectedDate);
            const todayNormalized = normalizeDate(getCurrentServerTime());
            const tomorrowTime = new Date(getCurrentServerTime().getTime() + 24 * 60 * 60 * 1000);
            const tomorrowNormalized = normalizeDate(tomorrowTime);

            const isTodayVal = selectedNormalized === todayNormalized;
            const isTomorrowVal = selectedNormalized === tomorrowNormalized;

            let dateLabel = '';
            if (isTodayVal) {
              dateLabel = 'today';
            } else if (isTomorrowVal) {
              dateLabel = 'tomorrow';
            } else {
              const parts = selectedNormalized.split('-');
              const y = parseInt(parts[0], 10);
              const m = parseInt(parts[1], 10) - 1;
              const d = parseInt(parts[2], 10);
              const dateObj = new Date(y, m, d);
              const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
              dateLabel = weekdays[dateObj.getDay()];
            }

            return (
              <View className="bg-white border border-[#E2E8F0] p-8 rounded-2xl items-center gap-5 mt-2">
                <View className="w-16 h-16 rounded-full bg-amber-50 items-center justify-center">
                  <Feather name="flame" size={30} color="#F59E0B" />
                </View>
                <View className="items-center gap-1.5">
                  <Text
                    className="text-[#0F172A] text-base text-center"
                    style={{ fontFamily: 'Outfit_700Bold' }}
                  >
                    Fully Booked for {dateLabel}
                  </Text>
                  <Text
                    className="text-[#64748B] text-xs leading-relaxed text-center max-w-[90%]"
                    style={{ fontFamily: 'Outfit_400Regular' }}
                  >
                    Try another date or workout to find an available session.
                  </Text>
                </View>
                <View className="w-full gap-2.5">
                  <Pressable
                    onPress={() => {
                      Alert.alert(
                        'Notification Set 🔔',
                        `We will alert you as soon as a coach for ${
                          selectedExperience?.title || 'this workout'
                        } becomes available on this date.`
                      );
                    }}
                    className="bg-[#0F172A] py-3.5 rounded-full items-center justify-center"
                  >
                    <Text
                      className="text-white text-xs uppercase tracking-wider"
                      style={{ fontFamily: 'Outfit_700Bold' }}
                    >
                      Notify Me
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => triggerTransition(1)}
                    className="bg-[#F1F5F9] py-3.5 rounded-full items-center justify-center"
                  >
                    <Text
                      className="text-[#0F172A] text-xs uppercase tracking-wider"
                      style={{ fontFamily: 'Outfit_700Bold' }}
                    >
                      Try Another Workout
                    </Text>
                  </Pressable>
                  {trainerPref === 'favourite' && (
                    <Pressable
                      onPress={() => triggerTransition(2)}
                      className="bg-[#F1F5F9] py-3.5 rounded-full items-center justify-center"
                    >
                      <Text
                        className="text-[#0F172A] text-xs uppercase tracking-wider"
                        style={{ fontFamily: 'Outfit_700Bold' }}
                      >
                        Change Trainer Preference
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })()
        ) : (
          groupedSlots.map((group) => (
            <View key={group.key} className="gap-3">
              <View className="flex-row items-center gap-2">
                <Feather name={group.icon} size={16} color="#475569" />
                <Text
                  className="text-[#0F172A] text-[15px]"
                  style={{ fontFamily: 'Outfit_700Bold' }}
                >
                  {group.title}
                </Text>
              </View>

              <View className="flex-row flex-wrap justify-between gap-y-2.5">
                {group.slots.map((slotObj, idx) => {
                  const isPicked = selectedTime === slotObj.time;
                  const isDisabled = !!slotObj.isBooked;
                  const isSlotLoading = isSelectingSlotTime === slotObj.time;
                  const label = getStartTimeLabel(slotObj.time);

                  return (
                    <Pressable
                      key={`${group.key}-${idx}`}
                      android_ripple={{
                        color: isPicked ? 'rgba(225, 29, 72, 0.12)' : 'rgba(15, 23, 42, 0.06)',
                      }}
                      disabled={isDisabled || isSlotLoading}
                      onPress={() => onSlotPress(slotObj, isPicked)}
                      className={`w-[48.5%] px-4 py-3.5 rounded-2xl border flex-row items-center justify-between ${
                        isDisabled
                          ? 'bg-[#F8FAFC] border-[#E2E8F0] opacity-50'
                          : isPicked
                          ? 'bg-[#FFF1F2] border-[#E11D48]'
                          : 'bg-white border-[#E2E8F0]'
                      }`}
                    >
                      <Text
                        className={`text-[14px] ${
                          isDisabled
                            ? 'text-[#94A3B8] line-through'
                            : isPicked
                            ? 'text-[#E11D48]'
                            : 'text-[#0F172A]'
                        }`}
                        style={{
                          fontFamily: isPicked ? 'Outfit_700Bold' : 'Outfit_600SemiBold',
                        }}
                      >
                        {label}
                      </Text>

                      {isSlotLoading ? (
                        <Loading size="small" color={isPicked ? '#E11D48' : '#0F172A'} />
                      ) : isPicked ? (
                        <Feather name="check-circle" size={16} color="#E11D48" />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
});
