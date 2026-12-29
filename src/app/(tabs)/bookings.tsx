import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { View, Pressable, Platform } from 'react-native';
import { Text } from '../../components/TrainerText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBookingStore } from '../../store/bookingStore';
import { BookingCard } from '../../components/BookingCard';
import { useUserStore } from '../../store/userStore';
import { Database, getCurrentServerTime, getISTDateInfo, SupportTicket } from '../../database/Database';
import { syncAllDomainStores } from '../../store/syncAllStores';
import { useCoachStore, generateMonthlySlots } from '../../store/coachStore';
import { normalizeDate, canonicalizeTimeRange, formatToDDMMYYYY, getBookingISTDateRange } from '../../utils/date';
import { Feather, Ionicons } from '@expo/vector-icons';
import AnimatedReanimated, {
  Easing,
  Extrapolation,
  interpolate,
  ReduceMotion,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Booking } from '../../types';
import { RaiseSupportTicketModal } from '../../components/RaiseSupportTicketModal';
import { SupportChatModal } from '../../components/SupportChatModal';
import { UserTicketsModal } from '../../components/UserTicketsModal';
import { NativeSegmentedControl } from '../../components/NativeSegmentedControl';
import { NativeDivider } from '../../components/NativeDivider';
import { NativeAlertDialog } from '../../components/NativeAlertDialog';
import { NativeSingleChoiceDialog } from '../../components/NativeSingleChoiceDialog';
import { ClientSessionsView } from '../../components/ClientSessionsView';

import { softShadow } from '../../utils/shadows';
type FilterType = 'upcoming' | 'completed' | 'cancelled' | 'today' | 'past';
type TrainerTabType = 'today' | 'tomorrow' | 'weekly' | 'history';

const monthsNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const getEndLimit = (baseDate: Date) => {
  const endLimit = new Date(baseDate);
  endLimit.setMonth(baseDate.getMonth() + 1);
  if (endLimit.getMonth() !== (baseDate.getMonth() + 1) % 12) {
    endLimit.setDate(0);
  }
  endLimit.setHours(23, 59, 59, 999);
  return endLimit;
};

const isDateInAllowedRange = (y: number, m: number, d: number, today: Date) => {
  const dateObj = new Date(y, m, d);
  const todayStart = new Date(today);
  todayStart.setHours(0, 0, 0, 0);
  const endLimit = getEndLimit(today);
  return dateObj >= todayStart && dateObj <= endLimit;
};

const isMonthInAllowedRange = (y: number, m: number, today: Date) => {
  const monthStart = new Date(y, m, 1);
  const monthEnd = new Date(y, m + 1, 0, 23, 59, 59, 999);
  const todayStart = new Date(today);
  todayStart.setHours(0, 0, 0, 0);
  const endLimit = getEndLimit(today);
  return monthStart <= endLimit && monthEnd >= todayStart;
};

const getPrevMonthYear = (m: number, y: number) => {
  if (m === 0) return { month: 11, year: y - 1 };
  return { month: m - 1, year: y };
};

const getNextMonthYear = (m: number, y: number) => {
  if (m === 11) return { month: 0, year: y + 1 };
  return { month: m + 1, year: y };
};

const getBookingDateObj = (dateStr: string) => {
  if (!dateStr) return new Date();
  if (dateStr.includes('Today')) return new Date();
  if (dateStr.includes('Tomorrow')) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
  }
  const normalized = normalizeDate(dateStr);
  if (normalized) {
    return new Date(normalized);
  }
  return new Date(dateStr);
};

const isSlotVisibleForTrainer = (
  year: number,
  month: number,
  day: number,
  timeRange: string,
  now: Date
): boolean => {
  const slotDate = new Date(year, month, day);
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);

  if (slotDate > todayStart) {
    return true;
  }
  if (slotDate < todayStart) {
    return false;
  }

  const startPart = timeRange.split(' - ')[0].trim();
  const match = startPart.match(/^(\d+):(\d+)\s*(AM|PM)$/i);
  if (!match) return true;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const ampm = match[3].toUpperCase();

  if (ampm === 'PM' && hours < 12) {
    hours += 12;
  } else if (ampm === 'AM' && hours === 12) {
    hours = 0;
  }

  const slotStart = new Date(year, month, day, hours, minutes, 0, 0);
  const cutoffTime = new Date(now.getTime() + 30 * 60 * 1000);

  return slotStart.getTime() > cutoffTime.getTime();
};

const TRAINER_FEED_PAGE_SIZE = 5;
const TRAINER_HISTORY_PAGE_SIZE = 4;
const MONTH_NAV_SPRING = {
  damping: 13,
  stiffness: 340,
  mass: 0.55,
  reduceMotion: ReduceMotion.Never,
};

function MonthNavButton({
  direction,
  onPress,
  disabled,
}: {
  direction: 'left' | 'right';
  onPress: () => void;
  disabled?: boolean;
}) {
  const scale = useSharedValue(1);
  const nudge = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateX: nudge.value }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        if (disabled) return;
        scale.value = withSpring(0.82, MONTH_NAV_SPRING);
        nudge.value = withTiming(direction === 'left' ? -2 : 2, {
          duration: 90,
          easing: Easing.out(Easing.quad),
          reduceMotion: ReduceMotion.Never,
        });
      }}
      onPressOut={() => {
        if (disabled) return;
        scale.value = withSequence(withSpring(1.12, MONTH_NAV_SPRING), withSpring(1, MONTH_NAV_SPRING));
        nudge.value = withSpring(0, MONTH_NAV_SPRING);
      }}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={direction === 'left' ? 'Previous month' : 'Next month'}
      style={{
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.3 : 1,
      }}
    >
      <AnimatedReanimated.View
        style={[
          {
            width: 28,
            height: 28,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#27272A',
          },
          animatedStyle,
        ]}
      >
        <Feather name={direction === 'left' ? 'chevron-left' : 'chevron-right'} size={16} color="#FFFFFF" />
      </AnimatedReanimated.View>
    </Pressable>
  );
}

export default function BookingsScreen() {
  const router = useRouter();
  const searchParams = useLocalSearchParams<{ filter?: string }>();
  const insets = useSafeAreaInsets();
  const { bookings } = useBookingStore();
  const { role, user } = useUserStore();
  const [prevRole, setPrevRole] = useState(role);
  const initialFilter: FilterType = (searchParams.filter as FilterType) || (role === 'trainer' ? 'today' : 'completed');
  const [activeFilter, setActiveFilter] = useState<FilterType>(initialFilter);
  const [renderedFilter, setRenderedFilter] = useState<FilterType>(initialFilter);
  const [clientDateFilter, setClientDateFilter] = useState<'all' | 'today' | 'this_week' | 'this_month'>('all');
  // Cursor-based pagination state for Completed & Cancelled sections
  // Cursor format: "<startMs>|<bookingId>" (null = first page)
  const CURSOR_PAGE_SIZE = 5;
  const [currentCursor, setCurrentCursor] = useState<string | null>(null);
  const [cursorHistory, setCursorHistory] = useState<(string | null)[]>([]);
  const [loading, setLoading] = useState(false);
  // Only the "collapsed" threshold matters, so we keep a boolean instead of the raw
  // offset: the raw value re-rendered this whole screen on every scroll frame.
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false);

  // Native AlertDialog state for Trainer Mode actions
  const [nativeAlertState, setNativeAlertState] = useState<{
    visible: boolean;
    title: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
  }>({
    visible: false,
    title: '',
    message: '',
    confirmText: 'OK',
    onConfirm: () => {},
  });

  const [categoryDialogState, setCategoryDialogState] = useState<{
    visible: boolean;
    time: string;
    currentCategory?: string;
  }>({
    visible: false,
    time: '',
    currentCategory: '',
  });

  const handleOpenSupport = React.useCallback(async (b: Booking) => {
    setSupportBooking(b);
    try {
      // If a ticket already exists for this booking, open support chatbox directly
      const existingTicket = await Database.getRecentTicketForBooking(b.id);
      if (existingTicket) {
        setActiveChatTicket(existingTicket);
        setShowSupportChatModal(true);
        return;
      }
    } catch {
      // Fall through to raise-ticket modal when no existing ticket can be loaded.
    }
    // Otherwise open the raise support ticket modal
    setShowRaiseTicketModal(true);
  }, []);

  // Client Support States
  const [supportBooking, setSupportBooking] = useState<Booking | null>(null);
  const [showRaiseTicketModal, setShowRaiseTicketModal] = useState<boolean>(false);
  const [showUserTicketsModal, setShowUserTicketsModal] = useState<boolean>(false);
  const [activeChatTicket, setActiveChatTicket] = useState<SupportTicket | null>(null);
  const [showSupportChatModal, setShowSupportChatModal] = useState<boolean>(false);

  // Trainer States
  const [today, setToday] = useState(() => getCurrentServerTime());
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const t = getCurrentServerTime();
    return getISTDateInfo(t).month - 1;
  });
  const [selectedYear, setSelectedYear] = useState(() => {
    const t = getCurrentServerTime();
    return getISTDateInfo(t).year;
  });
  const [selectedDay, setSelectedDay] = useState(() => {
    const t = getCurrentServerTime();
    return getISTDateInfo(t).day;
  });
  const [trainerTab, setTrainerTab] = useState<TrainerTabType>('today');
  const [trainerPage, setTrainerPage] = useState(1);
  const [isSlotsExpanded, setIsSlotsExpanded] = useState(false);

  const handleTrainerTabChange = (tab: TrainerTabType) => {
    setTrainerTab(tab);
    setTrainerPage(1);
  };

  const trainerScrollY = useSharedValue(0);
  const trainerScrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      trainerScrollY.value = event.contentOffset.y;
    },
  });
  const trainerHeaderBgStyle = useAnimatedStyle(() => ({
    opacity: interpolate(trainerScrollY.value, [0, 32], [0, 1], Extrapolation.CLAMP),
  }));

  const { 
    coaches,
    availabilityOverrides,
    toggleMonthlySlotAvailability,
    updateMonthlySlotCategory,
    disableAllSlotsForDay,
    enableAllSlotsForDay
  } = useCoachStore();

  const coach = useMemo(
    () => coaches.find(
      c => c.id === user.id || c.name === user.name || (user.name && c.name?.toLowerCase().startsWith(user.name.toLowerCase()))
    ),
    [coaches, user.id, user.name]
  );

  const monthlySlots = useMemo(
    () => (role === 'trainer' ? generateMonthlySlots(selectedMonth, selectedYear) : []),
    [role, selectedMonth, selectedYear]
  );

  // Sync today timer
  useEffect(() => {
    const interval = setInterval(() => {
      const now = getCurrentServerTime();
      const infoNow = getISTDateInfo(now);
      const infoToday = getISTDateInfo(today);
      if (
        infoNow.day !== infoToday.day ||
        infoNow.month !== infoToday.month ||
        infoNow.year !== infoToday.year
      ) {
        setToday(now);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [today]);

  useEffect(() => {
    const initData = async () => {
      // 1. Wait for Zustand store hydration
      if (!useUserStore.persist.hasHydrated()) {
        const unsub = useUserStore.persist.onHydrate(() => {
          unsub();
          initData();
        });
        return;
      }

      // 2. Set currentUserId context on Database
      const userId = useUserStore.getState().user?.id;
      if (userId) {
        Database.setCurrentUserId(userId);
      }

      const isAlreadyLoaded = Database.getIsLoaded();
      if (isAlreadyLoaded) {
        useBookingStore.getState().syncFromDB();
        useCoachStore.getState().syncFromDB();
        setLoading(false);
        return;
      }

      setLoading(true);
      const safetyTimer = setTimeout(() => setLoading(false), 5000);
      try {
        await Database.load();
        syncAllDomainStores();
      } catch {
        // Keep the tab interactive even if the initial database load fails.
      } finally {
        clearTimeout(safetyTimer);
        setLoading(false);
      }
    };
    initData();
  }, []);

  useEffect(() => {
    if (searchParams.filter && ['upcoming', 'completed', 'cancelled', 'today', 'past'].includes(searchParams.filter)) {
      const target = searchParams.filter as FilterType;
      setActiveFilter(target);
      setRenderedFilter(target);
      setCurrentCursor(null);
      setCursorHistory([]);
    }
  }, [searchParams.filter]);

  if (role !== prevRole) {
    setPrevRole(role);
    const nextFilter = role === 'trainer' ? 'today' : 'upcoming';
    setActiveFilter(nextFilter);
    setRenderedFilter(nextFilter);
    setCurrentCursor(null);
    setCursorHistory([]);
  }

  // Date formatted strings
  const dateStr = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}`;
  
  const getSelectedDateLongString = () => {
    const dObj = new Date(selectedYear, selectedMonth, selectedDay);
    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const weekday = weekdays[dObj.getDay()];
    return `${weekday}, ${formatToDDMMYYYY(dObj)}`;
  };

  const handlePrevMonth = () => {
    const prev = getPrevMonthYear(selectedMonth, selectedYear);
    if (isMonthInAllowedRange(prev.year, prev.month, today)) {
      setSelectedMonth(prev.month);
      setSelectedYear(prev.year);
      setIsSlotsExpanded(false);
      // Select first allowed day in the new month
      const daysCount = new Date(prev.year, prev.month + 1, 0).getDate();
      for (let d = 1; d <= daysCount; d++) {
        if (isDateInAllowedRange(prev.year, prev.month, d, today)) {
          setSelectedDay(d);
          break;
        }
      }
    }
  };

  const handleNextMonth = () => {
    const next = getNextMonthYear(selectedMonth, selectedYear);
    if (isMonthInAllowedRange(next.year, next.month, today)) {
      setSelectedMonth(next.month);
      setSelectedYear(next.year);
      setIsSlotsExpanded(false);
      // Select first allowed day in the new month
      const daysCount = new Date(next.year, next.month + 1, 0).getDate();
      for (let d = 1; d <= daysCount; d++) {
        if (isDateInAllowedRange(next.year, next.month, d, today)) {
          setSelectedDay(d);
          break;
        }
      }
    }
  };

  // Day states for dots (only computed in trainer mode)
  const dayStates = useMemo(() => {
    const states: { [day: number]: { hasBookings: boolean; hasAvailability: boolean; isFullyBooked: boolean } } = {};
    if (role !== 'trainer' || !coach) return states;

    const daysCount = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const bkList = bookings || [];
    const reservations = Database.schema.slot_reservations || [];
    const overrides = coach.preferences?.availabilityOverrides || [];
    const nowMs = getCurrentServerTime().getTime();

    const bookedByDate = new Map<string, Set<string>>();
    for (const b of bkList) {
      if (b.trainerId !== coach.id || b.status !== 'upcoming') continue;
      const dateKey = normalizeDate(b.date);
      let times = bookedByDate.get(dateKey);
      if (!times) {
        times = new Set<string>();
        bookedByDate.set(dateKey, times);
      }
      times.add(canonicalizeTimeRange(b.time));
    }

    const reservedByDate = new Map<string, Set<string>>();
    for (const r of reservations) {
      if (r.trainer_id !== coach.id || r.expires_at <= nowMs) continue;
      const dateKey = normalizeDate(r.slot_date);
      let times = reservedByDate.get(dateKey);
      if (!times) {
        times = new Set<string>();
        reservedByDate.set(dateKey, times);
      }
      times.add(canonicalizeTimeRange(r.slot_time));
    }

    const overridesByDate = new Map<string, Map<string, (typeof availabilityOverrides)[number]>>();
    for (const o of overrides) {
      const dateKey = normalizeDate(o.date);
      let times = overridesByDate.get(dateKey);
      if (!times) {
        times = new Map<string, (typeof availabilityOverrides)[number]>();
        overridesByDate.set(dateKey, times);
      }
      times.set(canonicalizeTimeRange(o.time), o);
    }

    for (let d = 1; d <= daysCount; d++) {
      const dStr = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const slotsData = monthlySlots[d - 1]?.slots || [];
      const bookedTimes = bookedByDate.get(dStr);
      const reservedTimes = reservedByDate.get(dStr);
      const overrideTimes = overridesByDate.get(dStr);

      let totalAvailable = 0;
      let totalBooked = 0;

      for (const slot of slotsData) {
        const timeKey = canonicalizeTimeRange(slot.time);
        const isBooked = bookedTimes?.has(timeKey) || reservedTimes?.has(timeKey) || false;
        const override = overrideTimes?.get(timeKey);
        const isAvailable = override ? override.isAvailable : true;
        if (isAvailable) totalAvailable++;
        if (isBooked) totalBooked++;
      }

      states[d] = {
        hasBookings: totalBooked > 0,
        hasAvailability: totalAvailable > 0,
        isFullyBooked: totalAvailable > 0 && totalBooked >= totalAvailable
      };
    }
    return states;
  }, [role, coach, monthlySlots, selectedYear, selectedMonth, bookings, availabilityOverrides]);

  const prevMonthYearVal = getPrevMonthYear(selectedMonth, selectedYear);
  const prevMonthAvailable = isMonthInAllowedRange(prevMonthYearVal.year, prevMonthYearVal.month, today);
  const nextMonthYearVal = getNextMonthYear(selectedMonth, selectedYear);
  const nextMonthAvailable = isMonthInAllowedRange(nextMonthYearVal.year, nextMonthYearVal.month, today);

  const handleEditTimeSlot = (time: string, currentCategory?: string) => {
    if (!coach) return;
    setCategoryDialogState({
      visible: true,
      time,
      currentCategory: currentCategory || '',
    });
  };

  // Generate slots for selected day (only in trainer mode)
  const dailySlots = useMemo(() => {
    if (role !== 'trainer') return [];
    const daySlotsData = monthlySlots.find(d => d.date === dateStr)?.slots || [];
    const targetDate = normalizeDate(dateStr);
    const nowMs = getCurrentServerTime().getTime();

    const bookedTimes = new Set<string>();
    for (const b of bookings) {
      if (b.trainerId === coach?.id && b.status === 'upcoming' && normalizeDate(b.date) === targetDate) {
        bookedTimes.add(canonicalizeTimeRange(b.time));
      }
    }

    const reservedTimes = new Set<string>();
    for (const r of Database.schema.slot_reservations || []) {
      if (r.trainer_id === coach?.id && normalizeDate(r.slot_date) === targetDate && r.expires_at > nowMs) {
        reservedTimes.add(canonicalizeTimeRange(r.slot_time));
      }
    }

    const overridesByTime = new Map<string, (typeof availabilityOverrides)[number]>();
    for (const o of availabilityOverrides) {
      if (normalizeDate(o.date) === targetDate) {
        overridesByTime.set(canonicalizeTimeRange(o.time), o);
      }
    }

    return daySlotsData.map(slot => {
      const timeKey = canonicalizeTimeRange(slot.time);
      const isBooked = bookedTimes.has(timeKey) || reservedTimes.has(timeKey);
      const override = overridesByTime.get(timeKey);
      const isAvailable = override ? override.isAvailable : true;
      const category = override?.category || '';

      return {
        id: slot.id,
        time: slot.time,
        isAvailable,
        isBooked,
        category
      };
    });
  }, [role, monthlySlots, dateStr, bookings, coach?.id, availabilityOverrides]);

  const calendarRows = useMemo(() => {
    const firstDayOfWeek = new Date(selectedYear, selectedMonth, 1).getDay();
    const daysCount = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const gridCells: (number | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) gridCells.push(null);
    for (let d = 1; d <= daysCount; d++) gridCells.push(d);
    const rows: (number | null)[][] = [];
    for (let i = 0; i < gridCells.length; i += 7) {
      rows.push(gridCells.slice(i, i + 7));
    }
    return rows;
  }, [selectedYear, selectedMonth]);

  const selectedDayStats = useMemo(() => {
    const activeCount = dailySlots.filter(s => s.isAvailable && !s.isBooked).length;
    const bookedCount = dailySlots.filter(s => s.isBooked).length;
    return {
      activeCount,
      bookedCount,
      isAvailable: activeCount > 0 || bookedCount > 0,
    };
  }, [dailySlots]);

  const isSelectedDateOutOfRange = !isDateInAllowedRange(selectedYear, selectedMonth, selectedDay, today);

  const visibleDailySlots = useMemo(() => {
    if (!isSlotsExpanded || isSelectedDateOutOfRange) return [];
    return dailySlots.filter(slot =>
      isSlotVisibleForTrainer(selectedYear, selectedMonth, selectedDay, slot.time, today)
    );
  }, [isSlotsExpanded, isSelectedDateOutOfRange, dailySlots, selectedYear, selectedMonth, selectedDay, today]);

  const tomorrowScheduleDisabled = useMemo(() => {
    if (role !== 'trainer') return false;
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const tomorrowStr = normalizeDate(tomorrow);
    const tomorrowSlotsData = generateMonthlySlots(tomorrow.getMonth(), tomorrow.getFullYear())
      .find(d => d.date === tomorrowStr)?.slots || [];
    const overrides = coach?.preferences?.availabilityOverrides || [];
    const overridesByTime = new Map<string, (typeof availabilityOverrides)[number]>();
    for (const o of overrides) {
      if (normalizeDate(o.date) === tomorrowStr) {
        overridesByTime.set(canonicalizeTimeRange(o.time), o);
      }
    }
    const hasActiveSlot = tomorrowSlotsData.some(slot => {
      const override = overridesByTime.get(canonicalizeTimeRange(slot.time));
      return override ? override.isAvailable : true;
    });
    return !hasActiveSlot;
  }, [role, today, coach]);

  // Trainer list filters
  const trainerBookings = useMemo(() => {
    if (role !== 'trainer') return [];
    const isWildcardTrainer =
      user.isWildcardUser ||
      user.id === 'u-testadmin' ||
      user.id === 'u-testclient' ||
      user.id?.startsWith('u-test') ||
      user.phone?.includes('1234567891');

    const matched = bookings.filter(b =>
      b.trainerId === user.id ||
      b.trainerName === user.name ||
      (user.name && b.trainerName?.toLowerCase().startsWith(user.name.toLowerCase())) ||
      (coach && (b.trainerId === coach.id || b.trainerName === coach.name))
    );

    // If a wildcard/admin account is viewing Trainer Mode and has no direct trainer bookings under their own ID,
    // show all trainer-assigned sessions so they can inspect trainer schedule & history seamlessly.
    if (matched.length === 0 && isWildcardTrainer) {
      return bookings.filter(b => Boolean(b.trainerId && b.trainerId !== 'searching'));
    }
    return matched;
  }, [role, bookings, user.id, user.name, user.isWildcardUser, user.phone, coach]);

  // Precompute trainer feeds once per bookings update so tab switches are instant.
  const trainerFeedCache = useMemo(() => {
    if (role !== 'trainer') {
      return {
        today: [] as Booking[],
        tomorrow: [] as Booking[],
        weeklySummary: [] as { dayLabel: string; dateLabel: string; count: number }[],
        historyGroups: [] as { dateKey: string; daySessions: Booking[] }[],
      };
    }

    const todayStr = normalizeDate(today);
    const tomorrowDate = new Date(today);
    tomorrowDate.setDate(today.getDate() + 1);
    const tomorrowStr = normalizeDate(tomorrowDate);
    const historyStatuses = new Set(['completed', 'cancelled', 'client_no_show', 'trainer_no_show', 'missed_session_not_started']);
    const weekdays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

    const withMeta = trainerBookings.map(booking => ({
      booking,
      dateStr: normalizeDate(getBookingDateObj(booking.date)),
      startMs: getBookingISTDateRange(booking).start.getTime(),
    }));

    const todayItems: typeof withMeta = [];
    const tomorrowItems: typeof withMeta = [];
    const historyItems: typeof withMeta = [];
    const upcomingByDate = new Map<string, number>();

    for (const item of withMeta) {
      if (item.booking.status === 'upcoming') {
        upcomingByDate.set(item.dateStr, (upcomingByDate.get(item.dateStr) || 0) + 1);
        if (item.dateStr === todayStr) todayItems.push(item);
        else if (item.dateStr === tomorrowStr) tomorrowItems.push(item);
      } else if (item.dateStr === todayStr && item.booking.status === 'completed') {
        // Keep today's completed sessions in Today's list instead of moving them to History immediately
        todayItems.push(item);
      } else if (historyStatuses.has(item.booking.status)) {
        historyItems.push(item);
      }
    }

    todayItems.sort((a, b) => a.startMs - b.startMs);
    tomorrowItems.sort((a, b) => a.startMs - b.startMs);
    historyItems.sort((a, b) => b.startMs - a.startMs);

    const historyGroupsMap = new Map<string, Booking[]>();
    for (const item of historyItems) {
      let daySessions = historyGroupsMap.get(item.dateStr);
      if (!daySessions) {
        daySessions = [];
        historyGroupsMap.set(item.dateStr, daySessions);
      }
      daySessions.push(item.booking);
    }
    const historyGroups = [...historyGroupsMap.keys()]
      .sort((a, b) => b.localeCompare(a))
      .map(dateKey => ({ dateKey, daySessions: historyGroupsMap.get(dateKey) || [] }));

    const weeklySummary: { dayLabel: string; dateLabel: string; count: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const dStr = normalizeDate(d);
      weeklySummary.push({
        dayLabel: weekdays[d.getDay()],
        dateLabel: formatToDDMMYYYY(d),
        count: upcomingByDate.get(dStr) || 0,
      });
    }

    return {
      today: todayItems.map(x => x.booking),
      tomorrow: tomorrowItems.map(x => x.booking),
      weeklySummary,
      historyGroups,
    };
  }, [role, trainerBookings, today]);

  const trainerPagedFeed = useMemo(() => {
    const feedLimit = trainerPage * TRAINER_FEED_PAGE_SIZE;
    const historyLimit = trainerPage * TRAINER_HISTORY_PAGE_SIZE;
    const today = trainerFeedCache.today.slice(0, feedLimit);
    const tomorrow = trainerFeedCache.tomorrow.slice(0, feedLimit);

    let remaining = historyLimit;
    const historyGroups: {
      dateKey: string;
      allSessions: Booking[];
      sessions: Booking[];
    }[] = [];
    for (const group of trainerFeedCache.historyGroups) {
      if (remaining <= 0) break;
      const sessions = group.daySessions.slice(0, remaining);
      if (sessions.length === 0) continue;
      remaining -= sessions.length;
      historyGroups.push({
        dateKey: group.dateKey,
        allSessions: group.daySessions,
        sessions,
      });
    }

    const historyTotal = trainerFeedCache.historyGroups.reduce((sum, group) => sum + group.daySessions.length, 0);
    const historyVisible = historyGroups.reduce((sum, group) => sum + group.sessions.length, 0);

    return {
      today,
      tomorrow,
      weeklySummary: trainerFeedCache.weeklySummary,
      historyGroups,
      todayTotal: trainerFeedCache.today.length,
      tomorrowTotal: trainerFeedCache.tomorrow.length,
      historyTotal,
      historyVisible,
      hasMoreToday: trainerFeedCache.today.length > today.length,
      hasMoreTomorrow: trainerFeedCache.tomorrow.length > tomorrow.length,
      hasMoreHistory: historyTotal > historyVisible,
    };
  }, [trainerFeedCache, trainerPage]);

  // Pre-group and sort customer bookings once when `bookings` changes — makes tab switching O(1) instant!
  const groupedCustomerBookings = useMemo(() => {
    const serverNow = getCurrentServerTime().getTime();
    const activeTimelineStatuses = new Set([
      'trainer_travelling',
      'trainer_arrived',
      'otp_verified',
      'workout_started',
      'workout_completed',
      'trainer_report_submitted',
      'customer_review_pending',
    ]);

    const withMeta = bookings.map((b) => {
      const startMs = b.scheduledStartAt
        ? new Date(b.scheduledStartAt).getTime()
        : getBookingISTDateRange(b).start.getTime();
      return { booking: b, startMs };
    });

    const upcoming: typeof withMeta = [];
    const completed: typeof withMeta = [];
    const cancelled: typeof withMeta = [];

    for (const item of withMeta) {
      const b = item.booking;
      if (b.status === 'upcoming') {
        const isOngoing = activeTimelineStatuses.has(b.timelineStatus || '');
        if (isOngoing || item.startMs > serverNow) {
          upcoming.push(item);
        }
      } else if (
        b.status === 'cancelled' ||
        b.status === 'client_no_show' ||
        b.status === 'trainer_no_show' ||
        b.status === 'missed_session_not_started'
      ) {
        cancelled.push(item);
      } else if (b.status === 'completed') {
        completed.push(item);
      }
    }

    upcoming.sort((a, b) => a.startMs - b.startMs || a.booking.id.localeCompare(b.booking.id));
    completed.sort((a, b) => b.startMs - a.startMs || b.booking.id.localeCompare(a.booking.id));
    cancelled.sort((a, b) => b.startMs - a.startMs || b.booking.id.localeCompare(a.booking.id));

    const cursorMap = new Map<string, string>();
    for (const item of withMeta) {
      cursorMap.set(item.booking.id, `${item.startMs}|${item.booking.id}`);
    }

    return {
      upcoming: upcoming.map((x) => x.booking),
      completed: completed.map((x) => x.booking),
      cancelled: cancelled.map((x) => x.booking),
      cursorMap,
    };
  }, [bookings]);

  // Regular Customer Bookings list filter (O(1) lookup when clientDateFilter === 'all')
  const filteredBookings = useMemo(() => {
    const baseList =
      renderedFilter === 'upcoming'
        ? groupedCustomerBookings.upcoming
        : renderedFilter === 'cancelled'
          ? groupedCustomerBookings.cancelled
          : groupedCustomerBookings.completed;

    if (clientDateFilter === 'all') {
      return baseList;
    }

    const now = getCurrentServerTime();
    const todayStr = normalizeDate(now);

    return baseList.filter((b) => {
      const bookingDate = getBookingDateObj(b.date);
      if (clientDateFilter === 'today') {
        return normalizeDate(bookingDate) === todayStr;
      }
      if (clientDateFilter === 'this_week') {
        const startOfWeek = new Date(now);
        startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
        startOfWeek.setHours(0, 0, 0, 0);
        const endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        endOfWeek.setHours(23, 59, 59, 999);
        return bookingDate >= startOfWeek && bookingDate <= endOfWeek;
      }
      if (clientDateFilter === 'this_month') {
        return (
          bookingDate.getMonth() === now.getMonth() &&
          bookingDate.getFullYear() === now.getFullYear()
        );
      }
      return true;
    });
  }, [groupedCustomerBookings, renderedFilter, clientDateFilter]);

  // Cursor-based pagination for Completed & Cancelled sections
  const cursorPage = useMemo(() => {
    const isCursorPaginated = renderedFilter === 'completed' || renderedFilter === 'cancelled';
    if (!isCursorPaginated) {
      return {
        items: filteredBookings,
        nextCursor: null as string | null,
        hasNextPage: false,
        hasPrevPage: false,
        pageIndex: 1,
        totalItems: filteredBookings.length,
      };
    }

    let startIndex = 0;
    if (currentCursor) {
      const [cursorMsStr, cursorId] = currentCursor.split('|');
      const cursorMs = Number(cursorMsStr);
      // Seek first item strictly after the cursor in descending order (startMs < cursorMs, or equal & id < cursorId)
      const foundIdx = filteredBookings.findIndex((b) => {
        const itemCursor = groupedCustomerBookings.cursorMap.get(b.id) || '0|';
        const [itemMsStr, itemId] = itemCursor.split('|');
        const itemMs = Number(itemMsStr);
        if (itemMs < cursorMs) return true;
        if (itemMs === cursorMs && itemId.localeCompare(cursorId) < 0) return true;
        return false;
      });
      startIndex = foundIdx === -1 ? filteredBookings.length : foundIdx;
    }

    const items = filteredBookings.slice(startIndex, startIndex + CURSOR_PAGE_SIZE);
    const hasNextPage = startIndex + CURSOR_PAGE_SIZE < filteredBookings.length;
    const lastItem = items[items.length - 1];
    const nextCursor =
      hasNextPage && lastItem
        ? groupedCustomerBookings.cursorMap.get(lastItem.id) || null
        : null;

    return {
      items,
      nextCursor,
      hasNextPage,
      hasPrevPage: cursorHistory.length > 0,
      pageIndex: cursorHistory.length + 1,
      totalItems: filteredBookings.length,
    };
  }, [filteredBookings, renderedFilter, currentCursor, cursorHistory.length, groupedCustomerBookings.cursorMap]);

  // Count bookings in the active tab ignoring the date filter — hides date pills when the tab is empty
  const activeTabCount = useMemo(() => {
    if (renderedFilter === 'upcoming') return groupedCustomerBookings.upcoming.length;
    if (renderedFilter === 'cancelled') return groupedCustomerBookings.cancelled.length;
    return groupedCustomerBookings.completed.length;
  }, [groupedCustomerBookings, renderedFilter]);

  const getFilterLabel = (type: FilterType) => {    switch (type) {
      case 'upcoming': return 'Upcoming';
      case 'completed': return 'Completed';
      case 'cancelled': return 'Cancelled';
      default: return '';
    }
  };

  const filterOptions: FilterType[] = ['upcoming', 'completed', 'cancelled'];

  if (role === 'trainer') {
    return (
      <View style={{ flex: 1, backgroundColor: '#FAFAFC' }}>
        <View style={{ flex: 1, backgroundColor: '#FAFAFC' }}>
            {/* Scrollable Content flowing underneath floating compact header */}
            <AnimatedReanimated.ScrollView 
              showsVerticalScrollIndicator={false}
              decelerationRate={0.96}
              bounces={true}
              alwaysBounceVertical={true}
              overScrollMode="always"
              nestedScrollEnabled={true}
              onScroll={trainerScrollHandler}
              scrollEventThrottle={16}
              className="flex-1 bg-[#FAFAFC]"
              contentContainerStyle={{
                paddingHorizontal: 24,
                paddingTop: insets.top + 70,
                paddingBottom: 180,
              }}
            >
              {/* Calendar Card Visual Grid with native styles */}
              <View style={{
                backgroundColor: "#FFFFFF",
                borderWidth: 1,
                borderColor: "#E5E7EB",
                padding: 20,
                borderRadius: 28,
                gap: 16,
                marginBottom: 24,
              }}>
              <View style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 6,
                borderBottomWidth: 1,
                borderBottomColor: "#F4F4F5",
                paddingBottom: 12,
              }}>
                <Text numberOfLines={1} style={{
                  flex: 1,
                  color: "#18181B",
                  fontSize: 11,
                  fontWeight: "900",
                  textTransform: "uppercase",
                  letterSpacing: 0.4,
                }}>
                  Availability Calendar
                </Text>

                {/* Month Navigation Control */}
                <View style={{
                  flexDirection: "row",
                  alignItems: "center",
                  flexShrink: 0,
                  gap: 2,
                  backgroundColor: "#09090B",
                  paddingHorizontal: 4,
                  paddingVertical: 2,
                  borderRadius: 9999,
                }}>
                  <MonthNavButton direction="left" onPress={handlePrevMonth} disabled={!prevMonthAvailable} />
                  <Text numberOfLines={1} style={{
                    minWidth: 72,
                    textAlign: "center",
                    color: "#FFFFFF",
                    fontSize: 9.5,
                    fontWeight: "900",
                    textTransform: "uppercase",
                    letterSpacing: 0.2,
                  }}>
                    {monthsNames[selectedMonth]} {selectedYear}
                  </Text>
                  <MonthNavButton direction="right" onPress={handleNextMonth} disabled={!nextMonthAvailable} />
                </View>
              </View>

              {/* Weekday Names Header */}
              <View style={{
                flexDirection: "row",
                justifyContent: "space-between",
                borderBottomWidth: 1,
                borderBottomColor: "#F4F4F5",
                paddingBottom: 8,
              }}>
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((dayInitial, i) => (
                  <View key={i} style={{ flex: 1, alignItems: "center" }}>
                    <Text style={{ color: "#A1A1AA", fontSize: 9, fontWeight: "900" }}>{dayInitial}</Text>
                  </View>
                ))}
              </View>

              {/* Grid rows */}
              <View className="gap-2">
                {calendarRows.map((row, rowIdx) => (
                  <View key={rowIdx} className="flex-row justify-between">
                    {row.map((dayNum, colIdx) => {
                      if (dayNum === null) {
                        return <View key={colIdx} className="flex-1 items-center justify-center py-2" style={{ aspectRatio: 1 }} />;
                      }

                      const isDisabled = !isDateInAllowedRange(selectedYear, selectedMonth, dayNum, today);
                      const isSelected = selectedDay === dayNum;
                      const isToday = today.getDate() === dayNum && today.getMonth() === selectedMonth && today.getFullYear() === selectedYear;
                      const states = dayStates[dayNum] || { hasBookings: false, hasAvailability: false, isFullyBooked: false };

                      return (
                        <Pressable
                          key={colIdx}
                          disabled={isDisabled}
                          onPress={() => {
                            setSelectedDay(dayNum);
                            setIsSlotsExpanded(false);
                          }}
                          className="flex-1 items-center justify-center py-1.5"
                          style={{ aspectRatio: 1 }}
                        >
                          <View
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 16,
                              overflow: 'hidden',
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: isSelected ? '#09090B' : isToday ? '#FAFAFA' : 'transparent',
                              borderWidth: isToday && !isSelected ? 1 : 0,
                              borderColor: isToday && !isSelected ? '#18181B' : 'transparent',
                            }}
                          >
                            <Text className={`text-[10px] font-black ${
                              isSelected
                                ? 'text-white'
                                : isDisabled
                                ? 'text-zinc-200'
                                : isToday
                                ? 'text-zinc-950'
                                : 'text-zinc-700'
                            }`}>
                              {dayNum}
                            </Text>
                          </View>
                          {/* Simple Availability indicator dot */}
                          <View className="flex-row justify-center items-center h-2 mt-1">
                            {!isDisabled ? (
                              <View className={`w-1.5 h-1.5 rounded-full ${
                                states.hasAvailability && !states.isFullyBooked
                                  ? 'bg-[#16C784]'
                                  : 'bg-red-500'
                              }`} />
                            ) : null}
                          </View>
                        </Pressable>
                      );
                    })}
                    {row.length < 7 && Array.from({ length: 7 - row.length }).map((_, padIdx) => (
                      <View key={`pad-${padIdx}`} className="flex-1 items-center justify-center py-2" style={{ aspectRatio: 1 }} />
                    ))}
                  </View>
                ))}
              </View>
            </View>

            {/* Redesigned Day Availability Summary & Collapsible Slot Manager */}
            <View style={{
              backgroundColor: "#FFFFFF",
              borderWidth: 1,
              borderColor: "#E5E7EB",
              padding: 20,
              borderRadius: 28,
              gap: 16,
              marginBottom: 24,
            }}>
              {/* Day info and status */}
              <View style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "flex-start",
                borderBottomWidth: 1,
                borderBottomColor: "#F4F4F5",
                paddingBottom: 12,
              }}>
                <View style={{ gap: 4, flex: 1 }}>
                  <Text style={{
                    color: "#09090B",
                    fontSize: 18,
                    fontWeight: "900",
                    textTransform: "uppercase",
                    letterSpacing: -0.5,
                  }}>
                    {getSelectedDateLongString()}
                  </Text>
                  
                  {isSelectedDateOutOfRange ? (
                    <Text className="text-zinc-400 text-[10px] font-black uppercase tracking-wider">
                      Outside Range
                    </Text>
                  ) : (
                    <View style={{ gap: 4, marginTop: 4 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <View style={{
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: selectedDayStats.isAvailable ? "#16C784" : "#EF4444",
                        }} />
                        <Text style={{
                          fontSize: 12,
                          fontWeight: "900",
                          textTransform: "uppercase",
                          letterSpacing: 0.5,
                          color: selectedDayStats.isAvailable ? "#16C784" : "#EF4444",
                        }}>
                          {selectedDayStats.isAvailable ? "AVAILABLE" : "NOT AVAILABLE"}
                        </Text>
                      </View>
                      {selectedDayStats.isAvailable && (
                        <Text style={{
                          color: "#71717A",
                          fontSize: 11,
                          fontWeight: "600",
                        }}>
                          {selectedDayStats.activeCount} hours available · {selectedDayStats.bookedCount} {selectedDayStats.bookedCount === 1 ? "session" : "sessions"} booked
                        </Text>
                      )}
                    </View>
                  )}
                </View>

                {/* Day-level enable/disable button */}
                {!isSelectedDateOutOfRange && coach && (() => {
                  const activeCount = selectedDayStats.activeCount;
                  const bookedCount = selectedDayStats.bookedCount;
                  const isAvailable = selectedDayStats.isAvailable;

                  return (
                    <Pressable
                      onPress={() => {
                        if (Platform.OS === 'web') {
                          const confirmMsg = isAvailable 
                            ? `Disable Schedule for ${dateStr}?

This will make all eligible availability slots unavailable.`
                            : `Enable Schedule for ${dateStr}?`;
                          if (window.confirm(confirmMsg)) {
                            if (isAvailable) {
                              disableAllSlotsForDay(coach.id, dateStr);
                            } else {
                              enableAllSlotsForDay(coach.id, dateStr);
                            }
                          }
                          return;
                        }

                        if (isAvailable) {
                          const proceedToDisable = () => {
                            const dayName = getSelectedDateLongString().split(',')[0];
                            setNativeAlertState({
                              visible: true,
                              title: `Disable ${dayName}'s Schedule?`,
                              message: `This will make all eligible availability slots on:

${getSelectedDateLongString()}

unavailable for new bookings.

Any existing confirmed bookings will NOT be cancelled automatically.`,
                              cancelText: 'Cancel',
                              confirmText: 'Disable Day',
                              onConfirm: () => {
                                disableAllSlotsForDay(coach.id, dateStr);
                                setNativeAlertState({
                                  visible: true,
                                  title: 'Day Disabled',
                                  message: 'All slots for this day have been disabled.',
                                  confirmText: 'OK',
                                  onConfirm: () => setNativeAlertState(prev => ({ ...prev, visible: false })),
                                });
                              },
                            });
                          };

                          if (bookedCount > 0) {
                            setNativeAlertState({
                              visible: true,
                              title: 'Existing Sessions on This Day',
                              message: `You already have ${bookedCount} confirmed ${bookedCount === 1 ? 'session' : 'sessions'}.

Disabling availability will only affect future/unbooked slots. Your confirmed sessions remain scheduled.`,
                              cancelText: 'Cancel',
                              confirmText: 'Continue',
                              onConfirm: proceedToDisable,
                            });
                          } else {
                            proceedToDisable();
                          }
                        } else {
                          enableAllSlotsForDay(coach.id, dateStr);
                          setNativeAlertState({
                            visible: true,
                            title: 'Day Enabled',
                            message: 'All slots for this day have been re-enabled.',
                            confirmText: 'OK',
                            onConfirm: () => setNativeAlertState(prev => ({ ...prev, visible: false })),
                          });
                        }
                      }}
                      style={{
                        paddingHorizontal: 16,
                        paddingVertical: 8,
                        borderRadius: 12,
                        borderWidth: 1,
                        backgroundColor: isAvailable ? "#FAFAFA" : "#4F46E5",
                        borderColor: isAvailable ? "#E5E7EB" : "#4F46E5",
                      }}
                    >
                      <Text style={{
                        fontSize: 10,
                        fontWeight: "900",
                        textTransform: "uppercase",
                        letterSpacing: 0.5,
                        color: isAvailable ? "#52525B" : "#FFFFFF",
                      }}>
                        {isAvailable ? "Disable Day" : "Enable Day"}
                      </Text>
                    </Pressable>
                  );
                })()}
              </View>

              {/* Manage slots collapsible toggle */}
              {!isSelectedDateOutOfRange && coach && (
                <View style={{ gap: 12 }}>
                  <Pressable
                    onPress={() => {
                      setIsSlotsExpanded(!isSlotsExpanded);
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingVertical: 8,
                      borderBottomWidth: 1,
                      borderBottomColor: "#FAFAFA",
                    }}
                  >
                    <Text style={{
                      color: "#4F46E5",
                      fontSize: 12,
                      fontWeight: "900",
                      textTransform: "uppercase",
                      letterSpacing: 0.5,
                    }}>
                      {isSlotsExpanded ? "Manage Slots ▴" : "Manage Slots ▾"}
                    </Text>
                  </Pressable>

                   {isSlotsExpanded && (
                     <View style={{ gap: 10, marginTop: 4 }}>
                       {visibleDailySlots.map((slot) => (
                           <View 
                             key={slot.id}
                             style={{
                               padding: 12,
                               borderRadius: 16,
                               borderWidth: 1,
                               flexDirection: "row",
                               justifyContent: "space-between",
                               alignItems: "center",
                               backgroundColor: slot.isAvailable ? "#FFFFFF" : "#FAFAFA",
                               borderColor: slot.isAvailable ? "#E4E4E7" : "#F4F4F5",
                             }}
                           >
                             <Pressable
                               disabled={slot.isBooked || isSelectedDateOutOfRange}
                               onPress={() => {
                                 if (Platform.OS === "web") {
                                   if (slot.isAvailable) {
                                     if (window.confirm(`Disable availability slot: ${slot.time}?`)) {
                                       toggleMonthlySlotAvailability(coach.id, dateStr, slot.time);
                                     }
                                   } else {
                                     toggleMonthlySlotAvailability(coach.id, dateStr, slot.time);
                                   }
                                   return;
                                 }

                                 if (slot.isAvailable) {
                                   setNativeAlertState({
                                     visible: true,
                                     title: "Disable slot?",
                                     message: "Are you sure you want to disable this availability slot?",
                                     cancelText: "Cancel",
                                     confirmText: "Disable Slot",
                                     onConfirm: () => {
                                       toggleMonthlySlotAvailability(coach.id, dateStr, slot.time);
                                       setNativeAlertState(prev => ({ ...prev, visible: false }));
                                     },
                                   });
                                 } else {
                                   toggleMonthlySlotAvailability(coach.id, dateStr, slot.time);
                                 }
                               }}
                               style={{
                                 flexDirection: "row",
                                 alignItems: "center",
                                 gap: 12,
                                 flex: 1,
                                 paddingRight: 16,
                               }}
                             >
                            {/* Checkbox / Booked indicator with exact native styles */}
                            <View style={{
                              width: 16,
                              height: 16,
                              borderRadius: 4,
                              borderWidth: 1,
                              justifyContent: "center",
                              alignItems: "center",
                              backgroundColor: slot.isBooked 
                                ? "#E4E4E7" 
                                : slot.isAvailable 
                                ? "#4F46E5" 
                                : "#FFFFFF",
                              borderColor: slot.isBooked
                                ? "#D4D4D8"
                                : slot.isAvailable
                                ? "#4F46E5"
                                : "#D4D4D8",
                            }}>
                              {slot.isBooked ? (
                                <Feather name="lock" size={9} color="#6B7280" />
                              ) : slot.isAvailable ? (
                                <Feather name="check" size={9} color="#FFFFFF" />
                              ) : null}
                            </View>

                            <View style={{ flex: 1, gap: 2 }}>
                              <Text style={{
                                fontSize: 12,
                                fontWeight: "900",
                                color: slot.isBooked
                                  ? "#A1A1AA"
                                  : slot.isAvailable
                                  ? "#09090B"
                                  : "#71717A",
                                textDecorationLine: !slot.isAvailable && !slot.isBooked ? "line-through" : "none",
                              }}>
                                {slot.time}
                              </Text>
                              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                                <Text style={{
                                  fontSize: 8,
                                  fontWeight: "900",
                                  textTransform: "uppercase",
                                  color: slot.isAvailable ? "#4F46E5" : "#A1A1AA",
                                }}>
                                  {slot.isAvailable ? "Available" : "Unavailable"}
                                </Text>
                                {!!slot.category && (
                                  <>
                                    <Text style={{ color: "#D4D4D8", fontSize: 8 }}>•</Text>
                                    <Text style={{
                                      color: "#71717A",
                                      fontSize: 8,
                                      fontWeight: "900",
                                      textTransform: "uppercase",
                                    }}>
                                      {slot.category}
                                    </Text>
                                  </>
                                )}
                                {slot.isBooked && (
                                  <>
                                    <Text style={{ color: "#D4D4D8", fontSize: 8 }}>•</Text>
                                    <Text style={{
                                      color: "#EF4444",
                                      fontSize: 8,
                                      fontWeight: "900",
                                      textTransform: "uppercase",
                                    }}>
                                      Booked Session
                                    </Text>
                                  </>
                                )}
                              </View>
                            </View>
                          </Pressable>

                          {/* Configure category trigger with exact native styles */}
                          {!slot.isBooked && slot.isAvailable && !isSelectedDateOutOfRange && (
                            <Pressable
                              onPress={() => handleEditTimeSlot(slot.time, slot.category)}
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 16,
                                backgroundColor: "#FAFAFA",
                                borderWidth: 1,
                                borderColor: "#F4F4F5",
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              <Feather name="edit-2" size={11} color="#6B7280" />
                            </Pressable>
                          )}
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </View>

            {/* divider line */}
            <NativeDivider color="#E4E4E7" className="my-4" />

            {/* VISITS OVERVIEW TAB LIST */}
            <View className="mb-4">
              <Text className="text-zinc-900 text-xs font-black uppercase tracking-wider pl-1 mb-3">
                Visits Feed Overview
              </Text>
              
              <NativeSegmentedControl
                items={[
                  { key: 'today', label: 'Today' },
                  { key: 'tomorrow', label: 'Tomorrow' },
                  { key: 'weekly', label: 'Weekly' },
                  { key: 'history', label: 'History' },
                ]}
                activeKey={trainerTab}
                onChangeKey={handleTrainerTabChange}
                marginVertical={0}
              />
            </View>

            {/* Trainer tab content (no deferred value/fade so header never flashes blur -> white) */}
            <View>
              {trainerTab === 'today' && (
                <>
                  {trainerPagedFeed.today.length > 0 ? (
                    <>
                      {trainerPagedFeed.today.map(b => <BookingCard key={b.id} booking={b} />)}
                      {trainerPagedFeed.hasMoreToday && (
                        <Pressable
                          onPress={() => setTrainerPage(prev => prev + 1)}
                          style={{
                            marginTop: 12,
                            paddingVertical: 12,
                            borderRadius: 16,
                            backgroundColor: '#FFFFFF',
                            borderWidth: 1,
                            borderColor: '#E4E4E7',
                            alignItems: 'center',
                          }}
                        >
                          <Text className="text-zinc-700 text-[11px] font-black uppercase tracking-wider">
                            Load more sessions ({trainerPagedFeed.todayTotal - trainerPagedFeed.today.length} left)
                          </Text>
                        </Pressable>
                      )}
                    </>
                  ) : (
                    <View className="bg-white p-8 rounded-[28px] items-center justify-center">
                      <Text className="text-zinc-500 text-xs font-black uppercase text-center">No sessions today</Text>
                    </View>
                  )}
                </>
              )}

              {trainerTab === 'tomorrow' && (
                <>
                  {tomorrowScheduleDisabled ? (
                    <View className="bg-zinc-50 border border-dashed border-zinc-300 p-6 rounded-[28px] items-center justify-center">
                      <Text className="text-zinc-450 text-xs font-black uppercase text-center">Schedule disabled for tomorrow</Text>
                    </View>
                  ) : trainerPagedFeed.tomorrow.length > 0 ? (
                    <>
                      {trainerPagedFeed.tomorrow.map(b => <BookingCard key={b.id} booking={b} />)}
                      {trainerPagedFeed.hasMoreTomorrow && (
                        <Pressable
                          onPress={() => setTrainerPage(prev => prev + 1)}
                          style={{
                            marginTop: 12,
                            paddingVertical: 12,
                            borderRadius: 16,
                            backgroundColor: '#FFFFFF',
                            borderWidth: 1,
                            borderColor: '#E4E4E7',
                            alignItems: 'center',
                          }}
                        >
                          <Text className="text-zinc-700 text-[11px] font-black uppercase tracking-wider">
                            Load more sessions ({trainerPagedFeed.tomorrowTotal - trainerPagedFeed.tomorrow.length} left)
                          </Text>
                        </Pressable>
                      )}
                    </>
                  ) : (
                    <View className="bg-white p-8 rounded-[28px] items-center justify-center">
                      <Text className="text-zinc-500 text-xs font-black uppercase text-center">No sessions booked</Text>
                    </View>
                  )}
                </>
              )}

              {trainerTab === 'weekly' && (
                <View className="bg-white p-5 rounded-[28px] gap-1">
                  {trainerPagedFeed.weeklySummary.map((item, idx) => (
                    <View key={idx} className="flex-row justify-between items-center py-2.5 border-b border-zinc-50 last:border-b-0">
                      <Text className="text-zinc-950 text-xs font-semibold uppercase tracking-wider">
                        {item.dayLabel} • {item.dateLabel}
                      </Text>
                      <Text className="text-zinc-500 text-xs font-bold uppercase">
                        {item.count} {item.count === 1 ? 'session' : 'sessions'}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {trainerTab === 'history' && (
                <View className="gap-4">
                  {trainerPagedFeed.historyGroups.length > 0 ? (
                    <>
                      {trainerPagedFeed.historyGroups.map(group => {
                        const daySessions = group.sessions;
                        const completedCount = group.allSessions.filter(s => s.status === 'completed').length;
                        const cancelledCount = group.allSessions.filter(s => s.status === 'cancelled').length;
                        const missedCount = group.allSessions.filter(s => s.status === 'client_no_show' || s.status === 'trainer_no_show' || s.status === 'missed_session_not_started').length;
                        const formattedDate = formatToDDMMYYYY(new Date(group.dateKey));

                        return (
                          <View key={group.dateKey} className="bg-white p-5 rounded-[28px] gap-2">
                            <View className="flex-row justify-between items-center border-b border-zinc-100 pb-2">
                              <Text className="text-zinc-950 text-xs font-black uppercase tracking-wider">{formattedDate}</Text>
                              <Text className="text-zinc-500 text-[10px] font-bold uppercase">
                                {completedCount} completed {completedCount === 1 ? 'session' : 'sessions'}
                                {cancelledCount > 0 && ` · ${cancelledCount} cancelled`}
                                {missedCount > 0 && ` · ${missedCount} missed`}
                              </Text>
                            </View>
                            <View className="gap-2.5 mt-1">
                              {daySessions.map(b => {
                                const isMissedSession = b.status === 'client_no_show' || b.status === 'trainer_no_show' || b.status === 'missed_session_not_started';
                                return (
                                  <Pressable
                                    key={b.id}
                                    onPress={() => router.push({ pathname: '/session-detail', params: { id: b.id } })}
                                    className="flex-row justify-between items-center py-1"
                                  >
                                    <View>
                                      <Text className="text-zinc-900 text-xs font-semibold">{b.workoutTitle}</Text>
                                      <Text className="text-zinc-450 text-[9px] font-bold mt-0.5">{b.time} · {b.clientName || 'Client'}</Text>
                                    </View>
                                    <View className={`px-2 py-0.5 rounded-full ${
                                      b.status === 'completed'
                                        ? 'bg-[#ECFDF5] border border-[#A7F3D0]'
                                        : isMissedSession
                                        ? 'bg-amber-50 border border-amber-200'
                                        : 'bg-[#FEF2F2] border border-[#FEE2E2]'
                                    }`}>
                                      <Text className={`text-[8px] font-black uppercase ${
                                        b.status === 'completed'
                                          ? 'text-emerald-600'
                                          : isMissedSession
                                          ? 'text-amber-600'
                                          : 'text-rose-600'
                                      }`}>
                                        {b.status === 'completed' ? 'Completed' : isMissedSession ? 'Missed' : 'Cancelled'}
                                      </Text>
                                    </View>
                                  </Pressable>
                                );
                              })}
                            </View>
                          </View>
                        );
                      })}
                      {trainerPagedFeed.hasMoreHistory && (
                        <Pressable
                          onPress={() => setTrainerPage(prev => prev + 1)}
                          style={{
                            paddingVertical: 12,
                            borderRadius: 16,
                            backgroundColor: '#FFFFFF',
                            borderWidth: 1,
                            borderColor: '#E4E4E7',
                            alignItems: 'center',
                          }}
                        >
                          <Text className="text-zinc-700 text-[11px] font-black uppercase tracking-wider">
                            Load more history ({trainerPagedFeed.historyTotal - trainerPagedFeed.historyVisible} left)
                          </Text>
                        </Pressable>
                      )}
                    </>
                  ) : (
                    <View className="bg-white p-8 rounded-[32px] items-center justify-center">
                      <Text className="text-zinc-500 text-xs font-semibold text-center">No historical sessions</Text>
                    </View>
                  )}
                </View>
              )}
            </View>

          </AnimatedReanimated.ScrollView>

          {/* Floating Compact Header with integrated Back, Title & Trainer Console Tag */}
          <View
            className="px-5 pb-3"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              zIndex: 30,
              paddingTop: insets.top + 6,
            }}
          >
            <AnimatedReanimated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: '#FFFFFF',
                  borderBottomWidth: 1,
                  borderBottomColor: '#E4E4E7',
                  ...softShadow({ color: '#101828', opacity: 0.05, radius: 6, offsetY: 2 }),
                },
                trainerHeaderBgStyle,
              ]}
            />
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                <Pressable
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  onPress={() => {
                    if (router.canGoBack()) {
                      router.back();
                    } else {
                      router.replace('/(tabs)');
                    }
                  }}
                  className="w-9 h-9 items-center justify-center rounded-full bg-white/80"
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                >
                  <Ionicons name="chevron-back" size={22} color="#101828" />
                </Pressable>

                <View className="flex-1">
                  <Text className="text-[#101828] text-xl font-black tracking-tight" numberOfLines={1}>
                    My Schedule
                  </Text>
                  <Text className="text-[#6B7280] text-[10.5px] font-semibold tracking-tight" numberOfLines={1}>
                    Manage slots & availability limits
                  </Text>
                </View>
              </View>

              <View className="px-2.5 py-1 rounded-full bg-zinc-900/5 border border-zinc-900/10">
                <Text className="text-[#6B7280] text-[9.5px] font-black uppercase tracking-widest">
                  TRAINER CONSOLE
                </Text>
              </View>
            </View>
          </View>
          </View>

        {/* Native Alert Dialog for Trainer Actions */}
        <NativeAlertDialog
          visible={nativeAlertState.visible}
          title={nativeAlertState.title}
          message={nativeAlertState.message}
          confirmText={nativeAlertState.confirmText || 'OK'}
          cancelText={nativeAlertState.cancelText}
          onConfirm={nativeAlertState.onConfirm}
          onDismiss={() => setNativeAlertState(prev => ({ ...prev, visible: false }))}
        />

        {/* Native Single Choice Dialog for Category Restriction */}
        <NativeSingleChoiceDialog
          visible={categoryDialogState.visible}
          title="Select Category Restriction"
          message="Set the allowed workout category for this slot:"
          options={['Strength', 'Mind & Body', 'Cardio', 'Conditioning', 'Boxing', 'Aerial Yoga', 'Pilates', 'Any Workout']}
          selectedOption={categoryDialogState.currentCategory || 'Any Workout'}
          onSelect={(cat) => {
            if (coach) {
              updateMonthlySlotCategory(coach.id, dateStr, categoryDialogState.time, cat === 'Any Workout' ? '' : cat);
              setNativeAlertState({
                visible: true,
                title: 'Category Updated',
                message: `Slot category preference set to ${cat}.`,
                confirmText: 'OK',
                onConfirm: () => setNativeAlertState(prev => ({ ...prev, visible: false })),
              });
            }
          }}
          onDismiss={() => setCategoryDialogState(prev => ({ ...prev, visible: false }))}
        />
      </View>
    );
  }

  // Client view
  return (
    <View style={{ flex: 1, backgroundColor: "#F8F9FC" }}>
      <ClientSessionsView
        loading={loading}
        insetsTop={insets.top}
        insetsBottom={insets.bottom}
        activeFilter={activeFilter}
        filterOptions={filterOptions}
        getFilterLabel={getFilterLabel}
        onFilterChange={(opt) => {
          if (activeFilter === opt) return;
          setActiveFilter(opt);
          setClientDateFilter("all");
          setCurrentCursor(null);
          setCursorHistory([]);
          setRenderedFilter(opt);
        }}
        clientDateFilter={clientDateFilter}
        onDateFilterChange={(filterKey) => {
          setClientDateFilter(filterKey);
          setCurrentCursor(null);
          setCursorHistory([]);
        }}
        activeTabCount={activeTabCount}
        onOpenTickets={() => setShowUserTicketsModal(true)}
        renderedFilter={renderedFilter}
        cursorPage={cursorPage}
        cursorHistory={cursorHistory}
        currentCursor={currentCursor}
        onPrevPage={() => {
          if (!cursorPage.hasPrevPage) return;
          const prevCursor = cursorHistory[cursorHistory.length - 1] ?? null;
          setCursorHistory((prev) => prev.slice(0, -1));
          setCurrentCursor(prevCursor);
        }}
        onNextPage={() => {
          if (!cursorPage.hasNextPage || !cursorPage.nextCursor) return;
          setCursorHistory((prev) => [...prev, currentCursor]);
          setCurrentCursor(cursorPage.nextCursor);
        }}
        onOpenSupport={handleOpenSupport}
        onResetDateFilter={() => setClientDateFilter("all")}
      />

      {/* 1. Raise Support Ticket Question Flow Modal */}
      <RaiseSupportTicketModal
        visible={showRaiseTicketModal}
        booking={supportBooking}
        userId={user.id}
        onClose={() => {
          setShowRaiseTicketModal(false);
          setSupportBooking(null);
        }}
        onTicketCreated={(newTicket) => {
          setActiveChatTicket(newTicket);
          setShowSupportChatModal(true);
        }}
      />

      {/* 2. User Ticket History Modal */}
      <UserTicketsModal
        visible={showUserTicketsModal}
        userId={user.id}
        onClose={() => setShowUserTicketsModal(false)}
        onSelectTicket={(ticket) => {
          setActiveChatTicket(ticket);
          setShowSupportChatModal(true);
        }}
      />

      {/* 3. Realtime User ↔ Admin Support Chat Modal */}
      <SupportChatModal
        visible={showSupportChatModal}
        ticket={activeChatTicket}
        currentRole="customer"
        onClose={() => {
          setShowSupportChatModal(false);
          setActiveChatTicket(null);
        }}
      />

      {/* Native Alert Dialog for Trainer Actions */}
      <NativeAlertDialog
        visible={nativeAlertState.visible}
        title={nativeAlertState.title}
        message={nativeAlertState.message}
        confirmText={nativeAlertState.confirmText || 'OK'}
        cancelText={nativeAlertState.cancelText}
        onConfirm={nativeAlertState.onConfirm}
        onDismiss={() => setNativeAlertState(prev => ({ ...prev, visible: false }))}
      />
    </View>
  );
}

function SafeAreaViewWrapper({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: '#FAFAFC', paddingTop: insets.top }}>
      {children}
    </View>
  );
}
