import { useEffect } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useUserStore } from '../store/userStore';
import { useNotificationStore } from '../store/notificationStore';
import { PushNotificationService } from '../services/PushNotificationService';

export interface SeasonalCampaign {
  id: string;
  occasion:
    | 'pre_christmas'
    | 'christmas_eve'
    | 'christmas_day'
    | 'new_year_eve'
    | 'new_year_day'
    | 'new_year_resolution'
    | 'new_year_resolution_week';
  title: string;
  body: string;
  icon: 'gift' | 'star' | 'award' | 'zap';
  type: 'Promotions';
  priority: 'medium' | 'high';
  actionLabel: string;
  deepLink: string;
  windowStartMs: number;
  windowEndMs: number;
  triggerDate: Date;
}

const SEASONAL_PUSH_FLAG_VERSION = 'v3';

export const CHRISTMAS_HOME_MESSAGE = 'Make time for yourself this Christmas.';

/**
 * Set to true to preview the Christmas Eve entry animation immediately on any date.
 * Flip to false before release so the entry animation triggers only on Dec 24.
 */
export const PREVIEW_CHRISTMAS_EVE_ENTRY = true;

/**
 * Active from 3 days prior to Christmas (Dec 22) through Christmas Day (Dec 25).
 */
export function isChristmasHomeWindow(now: Date = new Date()): boolean {
  return now.getMonth() === 11 && now.getDate() >= 22 && now.getDate() <= 25;
}

export function getChristmasHomeSubtitle(now: Date = new Date()): string | undefined {
  return isChristmasHomeWindow(now) ? CHRISTMAS_HOME_MESSAGE : undefined;
}

export function isChristmasEve(now: Date = new Date()): boolean {
  return now.getMonth() === 11 && now.getDate() === 24;
}

export function isChristmasEveEntryActive(now: Date = new Date()): boolean {
  return PREVIEW_CHRISTMAS_EVE_ENTRY || isChristmasEve(now);
}

export function getChristmasEveWishCopy(name?: string | null, role?: string | null) {
  const trimmed = name ? String(name).trim() : '';
  const firstName = trimmed ? trimmed.split(/\s+/)[0] : '';
  const isTrainer = role === 'trainer';
  const displayName = firstName || (isTrainer ? 'Coach' : 'Friend');

  return {
    badge: 'Merry Christmas Eve',
    title: `Merry Christmas Eve, ${displayName}!`,
    message: CHRISTMAS_HOME_MESSAGE,
    subtext: isTrainer
      ? 'Keep going and stay motivated — thank you for inspiring strength and consistency in every VIRLA client all year long!'
      : 'Keep going and stay motivated! Every workout counts — finish the year proud and strong.',
    ctaLabel: 'Keep Going',
  };
}

/**
 * Pure builder for Virla's Christmas & New Year notification campaigns.
 * Handles the Dec -> Jan year rollover cleanly.
 */
export function getSeasonalCampaigns(
  now: Date = new Date(),
  role: string = 'customer'
): SeasonalCampaign[] {
  const isTrainer = role === 'trainer';
  const currentYear = now.getFullYear();
  const isEarlyJanuary = now.getMonth() === 0 && now.getDate() <= 7;

  const holidayYear = currentYear;
  const nyYear = isEarlyJanuary ? currentYear : currentYear + 1;

  const customerDeepLink = '/booking';
  const targetDeepLink = isTrainer ? '/(tabs)' : customerDeepLink;

  return [
    {
      id: `virla_seasonal_pre_christmas_${holidayYear}`,
      occasion: 'pre_christmas',
      title: isTrainer
        ? 'Christmas Week Is Almost Here 🎄'
        : CHRISTMAS_HOME_MESSAGE,
      body: isTrainer
        ? 'Clients are staying active before Christmas. Keep your Dec 22–25 doorstep slots open!'
        : `${CHRISTMAS_HOME_MESSAGE} Book a quick doorstep workout or recovery session with a VIRLA coach today.`,
      icon: 'gift',
      type: 'Promotions',
      priority: 'medium',
      actionLabel: isTrainer ? 'Open Dashboard' : 'Book Session',
      deepLink: targetDeepLink,
      windowStartMs: new Date(holidayYear, 11, 22, 0, 0, 0, 0).getTime(),
      windowEndMs: new Date(holidayYear, 11, 23, 23, 59, 59, 999).getTime(),
      triggerDate: new Date(holidayYear, 11, 22, 9, 0, 0, 0),
    },
    {
      id: `virla_seasonal_christmas_eve_${holidayYear}`,
      occasion: 'christmas_eve',
      title: isTrainer
        ? 'Merry Christmas Eve from VIRLA 🎄'
        : 'Burn Before the Feast! 🎄🔥',
      body: isTrainer
        ? 'Wishing you a joyful Christmas Eve! Check your upcoming sessions and holiday availability.'
        : 'Beat holiday sluggishness before Christmas dinner. Book a quick 45-min doorstep session with a VIRLA coach today!',
      icon: 'gift',
      type: 'Promotions',
      priority: 'medium',
      actionLabel: isTrainer ? 'Open Dashboard' : 'Book Session',
      deepLink: targetDeepLink,
      windowStartMs: new Date(holidayYear, 11, 24, 0, 0, 0, 0).getTime(),
      windowEndMs: new Date(holidayYear, 11, 24, 23, 59, 59, 999).getTime(),
      triggerDate: new Date(holidayYear, 11, 24, 18, 0, 0, 0),
    },
    {
      id: `virla_seasonal_christmas_day_${holidayYear}`,
      occasion: 'christmas_day',
      title: isTrainer
        ? 'Merry Christmas! 🎄✨'
        : 'Gift Yourself Strength This Christmas 🎄💪',
      body: isTrainer
        ? 'Merry Christmas! Thank you for bringing health and strength to VIRLA clients all year long.'
        : 'The best gift is how you feel. Squeeze in an energizing doorstep workout or mobility session — book your slot now!',
      icon: 'gift',
      type: 'Promotions',
      priority: 'high',
      actionLabel: isTrainer ? 'Open Dashboard' : 'Book Session',
      deepLink: targetDeepLink,
      windowStartMs: new Date(holidayYear, 11, 25, 0, 0, 0, 0).getTime(),
      windowEndMs: new Date(holidayYear, 11, 25, 23, 59, 59, 999).getTime(),
      triggerDate: new Date(holidayYear, 11, 25, 9, 0, 0, 0),
    },
    {
      id: `virla_seasonal_new_year_eve_${holidayYear}`,
      occasion: 'new_year_eve',
      title: isTrainer
        ? 'New Year’s Eve Countdown 🎆'
        : 'End the Year Strong — Don’t Wait for Jan 1! 🎆🔥',
      body: isTrainer
        ? 'Finish the year strong! Update your January slots so clients can book with you.'
        : 'Why wait till Monday? Lock in your New Year kickoff session today and grab your favourite VIRLA coach slot before they fill up.',
      icon: 'star',
      type: 'Promotions',
      priority: 'medium',
      actionLabel: isTrainer ? 'Open Dashboard' : 'Book Now',
      deepLink: targetDeepLink,
      windowStartMs: new Date(holidayYear, 11, 31, 0, 0, 0, 0).getTime(),
      windowEndMs: new Date(holidayYear, 11, 31, 23, 59, 59, 999).getTime(),
      triggerDate: new Date(holidayYear, 11, 31, 18, 0, 0, 0),
    },
    {
      id: `virla_seasonal_new_year_day_${nyYear}`,
      occasion: 'new_year_day',
      title: isTrainer
        ? `Happy New Year ${nyYear}! 🎉💪`
        : `Make ${nyYear} Your Strongest Year Yet! 🎉💪`,
      body: isTrainer
        ? `Happy New Year ${nyYear}! Here is to another year of transforming lives with VIRLA.`
        : `Turn resolutions into action on Day 1. Your certified coach comes to your doorstep — book your first ${nyYear} session right now!`,
      icon: 'award',
      type: 'Promotions',
      priority: 'high',
      actionLabel: isTrainer ? 'Open Dashboard' : 'Book First Session',
      deepLink: targetDeepLink,
      windowStartMs: new Date(nyYear, 0, 1, 0, 0, 0, 0).getTime(),
      windowEndMs: new Date(nyYear, 0, 1, 23, 59, 59, 999).getTime(),
      triggerDate: new Date(nyYear, 0, 1, 9, 0, 0, 0),
    },
    {
      id: `virla_seasonal_new_year_resolution_${nyYear}`,
      occasion: 'new_year_resolution',
      title: isTrainer
        ? `${nyYear} Resolution Rush Is Here! 🎯💪`
        : `${nyYear} Fitness Resolution Check-In 🎯🔥`,
      body: isTrainer
        ? 'Clients are locking in their New Year fitness goals. Open your morning & evening slots to get booked!'
        : 'Real resolutions happen on the mat, not on paper. Book your next VIRLA home workout and build momentum this week!',
      icon: 'star',
      type: 'Promotions',
      priority: 'high',
      actionLabel: isTrainer ? 'Open Dashboard' : 'Book Session',
      deepLink: targetDeepLink,
      windowStartMs: new Date(nyYear, 0, 2, 0, 0, 0, 0).getTime(),
      windowEndMs: new Date(nyYear, 0, 2, 23, 59, 59, 999).getTime(),
      triggerDate: new Date(nyYear, 0, 2, 9, 0, 0, 0),
    },
    {
      id: `virla_seasonal_new_year_resolution_week_${nyYear}`,
      occasion: 'new_year_resolution_week',
      title: isTrainer
        ? 'Help Clients Stick to Their Goals! ⚡'
        : 'Keep Your New Year Resolution Alive! ⚡🏋️',
      body: isTrainer
        ? `Keep your Week 1 slots updated so clients staying on their ${nyYear} resolution can book right away.`
        : `Week 1 is where habits stick. Don’t let your ${nyYear} goal fade — schedule a certified coach to your doorstep today!`,
      icon: 'zap',
      type: 'Promotions',
      priority: 'high',
      actionLabel: isTrainer ? 'Open Dashboard' : 'Book Session',
      deepLink: targetDeepLink,
      windowStartMs: new Date(nyYear, 0, 5, 0, 0, 0, 0).getTime(),
      windowEndMs: new Date(nyYear, 0, 7, 23, 59, 59, 999).getTime(),
      triggerDate: new Date(nyYear, 0, 5, 18, 0, 0, 0),
    },
  ];
}

export function selectActiveSeasonalCampaign(
  now: Date = new Date(),
  role: string = 'customer'
): SeasonalCampaign | null {
  const nowMs = now.getTime();
  const campaigns = getSeasonalCampaigns(now, role);
  return campaigns.find((c) => nowMs >= c.windowStartMs && nowMs <= c.windowEndMs) ?? null;
}

/**
 * Schedules Christmas & New Year local push notifications and delivers
 * once-per-occasion in-app festive notifications for authenticated users.
 */
export function useSeasonalNotifications() {
  const isLoggedIn = useUserStore((s) => s.isLoggedIn);
  const userId = useUserStore((s) => s.user?.id);
  const role = useUserStore((s) => s.role);

  useEffect(() => {
    if (!isLoggedIn || !userId) return;
    let cancelled = false;

    const runSeasonalCheck = async () => {
      try {
        const now = new Date();
        const campaigns = getSeasonalCampaigns(now, role);

        // 1. Schedule upcoming Christmas & New Year local push notifications
        const toSchedule = [];
        for (const campaign of campaigns) {
          if (campaign.triggerDate.getTime() <= now.getTime()) continue;
          const pushFlag = `virla_seasonal_push_${SEASONAL_PUSH_FLAG_VERSION}_${campaign.id}_${role}`;
          const alreadyScheduled = await AsyncStorage.getItem(pushFlag);
          if (!alreadyScheduled) {
            toSchedule.push(campaign);
          }
        }

        if (toSchedule.length > 0 && !cancelled) {
          const scheduledIds = await PushNotificationService.scheduleSeasonalNotifications(toSchedule);
          for (const id of scheduledIds) {
            await AsyncStorage.setItem(`virla_seasonal_push_${SEASONAL_PUSH_FLAG_VERSION}_${id}_${role}`, '1');
          }
        }

        // 2. Deliver in-app festive greeting once per occasion when active
        const activeCampaign = selectActiveSeasonalCampaign(now, role);
        if (!activeCampaign || cancelled) return;

        const seenFlag = `virla_seasonal_seen_${SEASONAL_PUSH_FLAG_VERSION}_${activeCampaign.id}`;
        if (await AsyncStorage.getItem(seenFlag)) return;
        await AsyncStorage.setItem(seenFlag, '1');

        if (cancelled) return;
        useNotificationStore.getState().addNotification({
          title: activeCampaign.title,
          body: activeCampaign.body,
          icon: activeCampaign.icon,
          type: activeCampaign.type,
          priority: activeCampaign.priority,
          actionLabel: activeCampaign.actionLabel,
          deepLink: activeCampaign.deepLink,
        });
      } catch (err) {
        console.warn('[SeasonalNotifications] Hook execution skipped:', err);
      }
    };

    runSeasonalCheck();

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !cancelled) {
        runSeasonalCheck();
      }
    });

    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [isLoggedIn, userId, role]);
}
