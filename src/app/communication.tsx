import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, Pressable, ScrollView, TextInput, Alert, KeyboardAvoidingView, Platform, Keyboard, Linking } from 'react-native';
import { Text } from '../components/TrainerText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useBookingStore } from '../store/bookingStore';
import { AvatarImage } from '../components/AvatarImage';
import { useNotificationStore } from '../store/notificationStore';
import { useWalletStore } from '../store/walletStore';
import { Feather } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { requestForegroundLocationWithDisclosure } from '../utils/locationDisclosure';
import { ConfirmationDialog } from '../components';

import { Database } from '../database/Database';
import { useUserStore } from '../store/userStore';
import { useChatStore } from '../store/chatStore';
import { supabase } from '../database/supabaseClient';
import { getBookingISTDateRange, getDisplayWorkoutTitle } from '../utils/date';
import { NativeSheet } from '../components/NativeSheet';

interface ChatMessage {
  id: string;
  sender: 'customer' | 'trainer';
  text: string;
  timestamp: string;
  pending?: boolean;
}

export default function CommunicationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const bookingId = params.id as string;

  const { bookings, cancelSession } = useBookingStore();
  const { addNotification } = useNotificationStore();
  const { refundCredit } = useWalletStore();
  const { markAsRead } = useChatStore();

  const booking = bookings.find((b) => b.id === bookingId) || bookings[0];

  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const h = e.endCoordinates ? e.endCoordinates.height : 0;
      setKeyboardHeight(h);
      setIsKeyboardVisible(true);
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 100);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
      setIsKeyboardVisible(false);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const getSessionStartDate = (): Date => {
    try {
      if (!booking) return new Date();
      return getBookingISTDateRange(booking).start;
    } catch (e) {
      console.log('Error parsing date:', e);
    }
    const fallback = new Date();
    fallback.setHours(fallback.getHours() + 2);
    return fallback;
  };

  const getMinutesToSession = () => {
    if (!booking) return 0;
    const sessionDate = getSessionStartDate();
    const now = new Date();
    return (sessionDate.getTime() - now.getTime()) / (1000 * 60);
  };

  const { user, role } = useUserStore();
  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const isTrainer = role === 'trainer';

  // Session-isolated symmetrical thread key between the client and coach for THIS specific booking only.
  // Keeps hyphens and dots on booking.id, clientId, and trainerId so Supabase RLS (chat_id LIKE '%' || user_id || '%') matches for both users,
  // while ensuring every newly booked session starts with a 100% fresh chat box even if the trainer is the same.
  const symmetricChatId = useMemo(() => {
    if (!booking) return `session_${bookingId || 'general'}`;
    const sId = (booking.id || bookingId || 'session').trim().replace(/[^a-zA-Z0-9_.-]/g, '_');
    const cId = (booking.clientId || 'client').trim().replace(/[^a-zA-Z0-9_.-]/g, '_');
    const tId = (booking.trainerId || booking.trainerName || 'coach').trim().replace(/[^a-zA-Z0-9_.-]/g, '_');
    return `chat_${sId}_${cId}_${tId}`;
  }, [booking, bookingId]);

  const unifiedChatId = symmetricChatId;
  const isCompletedSession = booking?.status === 'completed' || booking?.timelineStatus === 'session_closed';
  const isSessionStarted = [
    'otp_verified',
    'workout_started',
    'workout_completed',
    'trainer_report_submitted',
    'customer_review_pending',
  ].includes(booking?.timelineStatus || '');
  // Opened for a booking id we no longer hold (e.g. an old notification): never
  // let the user post into a thread that is not theirs to continue.
  const isStaleSession = !!bookingId && bookings.length > 0 && !bookings.some(b => b.id === bookingId);
  const isChatLocked = isCompletedSession || isSessionStarted || isStaleSession;

  // Strictly scoped to THIS booking's unique session IDs only (never pulls messages from older sessions with the same trainer)
  const relatedChatIds = useMemo(() => {
    const ids: string[] = [symmetricChatId];
    if (booking?.id) ids.push(booking.id);
    if (bookingId) ids.push(bookingId);

    if (booking) {
      const sId = (booking.id || bookingId || 'session').trim().replace(/[^a-zA-Z0-9_.-]/g, '_');
      const sUnderscore = (booking.id || bookingId || 'session').toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
      const cUnderscore = (booking.clientId || 'client').toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
      const tUnderscore = (booking.trainerId || booking.trainerName || 'coach').toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
      ids.push(`chat_${sId}_${cUnderscore}_${tUnderscore}`);
      ids.push(`chat_${sUnderscore}_${cUnderscore}_${tUnderscore}`);
    }

    return Array.from(new Set(ids.filter(Boolean)));
  }, [booking, bookingId, symmetricChatId]);

  const mapDbMessage = (msg: any): ChatMessage => {
    let localSender: 'customer' | 'trainer' = 'customer';
    if (msg.sender === 'trainer' || msg.sender === 'coach') {
      localSender = 'trainer';
    }
    return {
      id: msg.id,
      sender: localSender,
      text: msg.text,
      timestamp: msg.timestamp,
    };
  };

  const refreshMessagesFromDb = () => {
    const dbMsgs = Database.getUnifiedChatMessages(relatedChatIds);
    setMessages(dbMsgs.map(mapDbMessage));
    if (dbMsgs.length > 0) {
      const keysToMark = Array.from(new Set([bookingId, booking?.id, unifiedChatId, ...relatedChatIds].filter(Boolean) as string[]));
      markAsRead(keysToMark, dbMsgs.map((m) => m.id));
    }
  };

  useEffect(() => {
    if (!booking) return;

    if (user?.id) {
      Database.setCurrentUserId(user.id);
    }

    // 1. Initial load from local DB cache
    refreshMessagesFromDb();

    // 2. Listen to Database real-time messages directly
    const unsubscribeDb = Database.onChatMessage((msg) => {
      if (msg && relatedChatIds.includes(msg.chatId)) {
        refreshMessagesFromDb();
      }
    });

    // 3. Fetch latest remote messages from Supabase for these related chat IDs
    const fetchRemoteLatest = async () => {
      try {
        const { data, error } = await supabase
          .from('chat_messages')
          .select('*')
          .in('chat_id', relatedChatIds)
          .order('timestamp', { ascending: true });

        if (!error && data && data.length > 0) {
          for (const row of data) {
            Database.receiveChatMessage({
              id: row.id,
              chatId: row.chat_id,
              sender: row.sender,
              text: row.text,
              timestamp: row.timestamp,
              isPinned: row.is_pinned ?? false,
              isFavorite: row.is_favorite ?? false,
            });
          }
          refreshMessagesFromDb();
        }
      } catch (err) {
        console.log('[Realtime Chat] Remote fetch error, using local cache:', err);
      }
    };
    fetchRemoteLatest();

    // If session is locked (started / completed / stale), load history once and skip Realtime + polling
    if (isChatLocked) {
      return () => {
        unsubscribeDb();
      };
    }

    // 4. Ultra-lightweight Realtime WebSocket channel for instant sub-50ms sync (WhatsApp style)
    const channelName = `realtime-chat-${unifiedChatId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
        },
        (payload) => {
          const newRow = payload.new;
          if (newRow && relatedChatIds.includes(newRow.chat_id)) {
            Database.receiveChatMessage({
              id: newRow.id,
              chatId: newRow.chat_id,
              sender: newRow.sender,
              text: newRow.text,
              timestamp: newRow.timestamp,
              isPinned: newRow.is_pinned ?? false,
              isFavorite: newRow.is_favorite ?? false,
            });
            refreshMessagesFromDb();
          }
        }
      )
      .subscribe((status) => {
        console.log(`[Realtime Chat] Channel ${channelName} status:`, status);
      });

    // 5. Active in-screen background refresh (2.5s interval) ensuring 100% guarantee even if WebSocket reconnects
    const pollTimer = setInterval(() => {
      fetchRemoteLatest();
    }, 2500);

    return () => {
      unsubscribeDb();
      clearInterval(pollTimer);
      supabase.removeChannel(channel);
    };
  }, [booking, relatedChatIds, bookingId, unifiedChatId, markAsRead, isChatLocked]);

  useEffect(() => {
    // Immediate mark as read on entering the screen
    if (bookingId || booking?.id) {
      const keysToMark = Array.from(new Set([bookingId, booking?.id, unifiedChatId, ...relatedChatIds].filter(Boolean) as string[]));
      markAsRead(keysToMark);
    }
  }, [bookingId, booking?.id, unifiedChatId, relatedChatIds, markAsRead]);

  useEffect(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  }, [messages, isTyping]);

  if (!booking) {
    return (
      <View style={{ flex: 1, backgroundColor: 'white', paddingTop: insets.top }} className="justify-center items-center">
        <Text className="text-zinc-400 font-semibold">No booking details found.</Text>
        <Pressable onPress={() => router.back()} className="mt-4 bg-zinc-900 px-6 py-2 rounded-full">
          <Text className="text-white font-bold text-xs">Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const handleSendMessage = () => {
    const textToSend = messageText.trim();
    if (!textToSend || !booking || isChatLocked) return;

    const sender = role === 'trainer' ? 'trainer' : 'customer';
    setMessageText('');

    // Instant local state update (Zero-latency optimistic UI)
    const sentMsg = Database.sendChatMessage(unifiedChatId, textToSend, sender);
    setMessages((prev) => [...prev, mapDbMessage(sentMsg)]);
  };

  const [isMenuVisible, setIsMenuVisible] = useState(false);
  const [isLocationConfirmVisible, setIsLocationConfirmVisible] = useState(false);
  const [isCancelConfirmVisible, setIsCancelConfirmVisible] = useState(false);
  const [isSharingLocation, setIsSharingLocation] = useState(false);
  const isCallLocked = getMinutesToSession() > 60;

  const handleCall = async () => {
    setIsMenuVisible(false);
    if (getMinutesToSession() > 60) {
      Alert.alert('Secure Line Locked', 'Voice calling unlocks 60 minutes before session start.');
      return;
    }
    // ponytail: real number only, no hardcoded dummy. Trainer dials the real client number.
    const dialNumber = isTrainer ? booking.clientPhone : undefined;
    if (!dialNumber) {
      Alert.alert('Contact Unavailable', 'Phone number is not available for this booking.');
      return;
    }
    try {
      await Linking.openURL(`tel:${dialNumber}`);
    } catch {
      Alert.alert('Call Failed', 'Could not open the dialer.');
    }
  };

  const handleShareRoute = () => {
    setIsMenuVisible(false);
    if (!booking) return;

    // Open custom stylish confirmation modal smoothly after menu closes
    setTimeout(() => {
      setIsLocationConfirmVisible(true);
    }, 200);
  };

  const confirmShareLocation = async () => {
    if (!booking) return;
    const sender = role === 'trainer' ? 'trainer' : 'customer';
    setIsSharingLocation(true);
    try {
      const { status } = await requestForegroundLocationWithDisclosure(
        'VIRLA uses your location while the app is in use to share your current location in chat.'
      );
      if (status !== 'granted') {
        setIsSharingLocation(false);
        setIsLocationConfirmVisible(false);
        Alert.alert('Location Permission Needed', 'Allow location access for Virla in Settings to share your live location.', [
          { text: 'Not Now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => { Linking.openSettings().catch(() => {}); } },
        ]);
        return;
      }

      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = pos.coords;

      let placeName = '';
      try {
        const geocoded = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (geocoded && geocoded.length > 0) {
          const g = geocoded[0];
          const parts = [g.name, g.street, g.subregion || g.district, g.city].filter(Boolean);
          if (parts.length > 0) {
            placeName = parts.join(', ');
          }
        }
      } catch (geoErr) {
        // reverse geocode is optional
      }

      const mapsUrl = `https://maps.google.com/?q=${latitude},${longitude}`;
      const locationMsg = `📍 Live Location:\n${placeName ? `Near: ${placeName}\n` : ''}Coordinates: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}\n${mapsUrl}`;

      Database.sendChatMessage(unifiedChatId, locationMsg, sender);
    } catch (err) {
      // Graceful fallback to booking address
      const addressStr = booking.address || 'Client Scheduled Address';
      const routeMsg = `📍 Location Details:\n${booking.workoutTitle || 'Training Session'}\nDestination: ${addressStr}`;
      Database.sendChatMessage(unifiedChatId, routeMsg, sender);
    } finally {
      setIsSharingLocation(false);
      setIsLocationConfirmVisible(false);
    }
  };

  // Session active check: if workout has started or is completed/closed, cancel option is disabled and hidden
  const isWorkoutActive = useMemo(() => {
    if (!booking) return false;
    const activeTimelineStatuses = ['otp_verified', 'workout_started', 'workout_completed', 'session_closed'];
    return (
      activeTimelineStatuses.includes(booking.timelineStatus || '') ||
      Boolean(booking.workoutStartedAt)
    );
  }, [booking]);

  const canCancelBooking = booking?.status === 'upcoming' && !isWorkoutActive;

  // Enforce late cancellation business rules
  const handleCancelBooking = () => {
    setIsMenuVisible(false);
    if (!booking || booking.status !== 'upcoming') {
      Alert.alert('Notice', 'This session is already cancelled or completed.');
      return;
    }
    if (isWorkoutActive) {
      Alert.alert('Notice', 'Session is already in progress and cannot be cancelled.');
      return;
    }

    setTimeout(() => {
      setIsCancelConfirmVisible(true);
    }, 200);
  };

  const coachDisplayName = useMemo(() => {
    if (role === 'trainer') {
      return booking ? `Client ${'VIRLA-C' + booking.id.slice(-6).toUpperCase()}` : 'Client';
    }
    const name = booking?.trainerName || '';
    if (!name || name.toLowerCase().includes('no trainer') || name.toLowerCase().includes('admin') || booking?.trainerId === 'searching') {
      return 'VIRLA Concierge Line';
    }
    return name.toLowerCase().startsWith('coach') ? name : `Coach ${name}`;
  }, [role, booking]);

  const coachAvatar = useMemo(() => {
    const name = booking?.trainerName || '';
    if (!name || name.toLowerCase().includes('no trainer') || name.toLowerCase().includes('admin')) {
      return '';
    }
    return booking?.trainerPhoto || '';
  }, [booking]);

  // ponytail: "Live" only when session is actually live (upcoming + inside 60-min window). No fake presence.
  const isLive = booking.status === 'upcoming' && !isCallLocked;
  const coachSubtitle = useMemo(() => {
    if (role === 'trainer') {
      return isLive ? 'Solo Session • Live' : 'Solo Session • Upcoming';
    }
    const name = booking?.trainerName || '';
    if (!name || name.toLowerCase().includes('no trainer') || name.toLowerCase().includes('admin')) {
      return 'Priority Concierge & Safety';
    }
    if (!isLive) {
      return [booking?.date, booking?.time].filter(Boolean).join(' • ') || 'Upcoming Session';
    }
    return `${getDisplayWorkoutTitle(booking?.workoutTitle || '') || 'Session'} • Live`;
  }, [role, booking, isLive]);

  return (
    <KeyboardAvoidingView 
      style={{ flex: 1, backgroundColor: '#FAFAFC', paddingBottom: Platform.OS === 'android' ? keyboardHeight + (keyboardHeight > 0 ? 8 : 0) : 0 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
    >
      {/* Stitch TopHeader */}
      <View 
        style={{
          paddingTop: Math.max(insets.top, 12),
          backgroundColor: '#FFFFFF',
          borderBottomWidth: 1,
          borderBottomColor: '#E2E8F0',
          paddingHorizontal: 16,
          paddingBottom: 12,
        }}
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-3 flex-1">
            <Pressable 
              onPress={() => router.back()} 
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}
            >
              <Feather name="arrow-left" size={19} color="#0F172A" />
            </Pressable>

            {/* Avatar & Identity */}
            <View className="flex-row items-center gap-3 flex-1">
              <AvatarImage
                uri={coachAvatar}
                style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0' }}
                className="bg-slate-100"
              />

              <View className="flex-1">
                <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 15, color: '#0F172A', letterSpacing: -0.2 }}>
                  {coachDisplayName}
                </Text>
                <View className="flex-row items-center gap-1.5 mt-0.5">
                  <Text numberOfLines={1} style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, color: '#64748B' }}>
                    {booking.sessionType === 'COUPLE' ? 'Couple Session' : 'Solo Session'}
                  </Text>
                  <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, color: '#64748B' }}>•</Text>
                  <View className="flex-row items-center gap-1">
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#E11D48' }} />
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                      {isLive ? 'Live' : (coachSubtitle.includes('•') ? coachSubtitle.split('•').pop()?.trim() : 'Active')}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </View>

          {/* Right spacer to keep header balanced */}
          <View style={{ width: 36 }} />
        </View>
      </View>

      {/* Stitch SessionContextCard */}
      <View className="px-4 pt-3.5 pb-1">
        <View
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: 16,
            borderWidth: 1,
            borderColor: '#E2E8F0',
            padding: 14,
          }}
        >
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-row items-center gap-3 flex-1">
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  backgroundColor: 'rgba(225, 29, 72, 0.1)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Feather name="activity" size={18} color="#E11D48" />
              </View>
              <View className="flex-1">
                <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 14, color: '#0F172A' }}>
                  {getDisplayWorkoutTitle(booking.workoutTitle) || 'Personal Training Session'}
                </Text>
                <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: '#64748B', marginTop: 1 }}>
                  {booking.date ? `${booking.date} • ${booking.time || 'Upcoming'}` : (booking.time || 'Upcoming Session')}
                </Text>
              </View>
            </View>

            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: '#FAFAFC',
                borderWidth: 1,
                borderColor: '#E2E8F0',
              }}
            >
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, letterSpacing: 0.6, color: '#0F172A', textTransform: 'uppercase' }}>
                {booking.sessionType === 'COUPLE' ? 'COUPLE' : 'SOLO'}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Chat Messages List - Claude Editorial Typography Stream */}
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        className="flex-1 px-4 pt-1"
        contentContainerStyle={{ paddingBottom: 16 }}
      >
        {/* Stitch Security Pill */}
        <View
          style={{
            alignSelf: 'center',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: '#E2E8F0',
            paddingHorizontal: 12,
            paddingVertical: 5,
            borderRadius: 999,
            marginBottom: 16,
            marginTop: 6,
          }}
        >
          <Feather name="lock" size={11} color="#94A3B8" />
          <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 11, color: '#64748B' }}>
            Private Line • Monitored for safety
          </Text>
        </View>

        {/* Conversation Stream */}
        <View className="gap-3.5 mt-1">
          {messages.map((msg) => {
            const isMe = isTrainer
              ? msg.sender === 'trainer'
              : msg.sender === 'customer';
            
            let timeDisplay = msg.timestamp || '';
            try {
              const d = new Date(msg.timestamp);
              if (!isNaN(d.getTime())) {
                timeDisplay = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              }
            } catch (e) {}

            return (
              <View
                key={msg.id}
                style={{
                  maxWidth: '82%',
                  alignSelf: isMe ? 'flex-end' : 'flex-start',
                }}
                className={`max-w-[82%] ${isMe ? 'self-end' : 'self-start'}`}
              >
                <View
                  style={{
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    borderRadius: 16,
                    ...(isMe
                      ? { backgroundColor: '#0F172A', borderTopRightRadius: 4 }
                      : { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderTopLeftRadius: 4 }),
                  }}
                >
                  {msg.text.includes('📍') ? (
                    <View className="gap-2">
                      <View className="flex-row items-center gap-1.5 pb-1" style={{ borderBottomWidth: 1, borderBottomColor: isMe ? 'rgba(255,255,255,0.12)' : '#E2E8F0' }}>
                        <Feather name="navigation" size={13} color={isMe ? '#FFFFFF' : '#E11D48'} />
                        <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: isMe ? '#FFFFFF' : '#0F172A' }}>
                          Live Location
                        </Text>
                      </View>
                      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13.5, lineHeight: 20, color: isMe ? '#F1F5F9' : '#334155' }}>
                        {msg.text
                          .replace(/^📍\s*(Shared Route & Location Coordinates|Live Location|Location Details):\n?/, '')
                          .replace(/https?:\/\/maps\.google\.com\S+/, '')
                          .trim()}
                      </Text>
                      {msg.text.includes('maps.google.com') && (
                        <Pressable
                          onPress={() => {
                            const match = msg.text.match(/https?:\/\/maps\.google\.com\S+/);
                            if (match) {
                              Linking.openURL(match[0]);
                            }
                          }}
                          style={{
                            marginTop: 4,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                            paddingVertical: 6,
                            paddingHorizontal: 12,
                            borderRadius: 10,
                            backgroundColor: isMe ? 'rgba(255,255,255,0.12)' : '#FAFAFC',
                            borderWidth: isMe ? 0 : 1,
                            borderColor: '#E2E8F0',
                          }}
                        >
                          <Feather name="map-pin" size={12} color={isMe ? '#FFFFFF' : '#E11D48'} />
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: isMe ? '#FFFFFF' : '#E11D48' }}>
                            Open in Google Maps
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  ) : (
                    <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 14, lineHeight: 21, color: isMe ? '#FFFFFF' : '#0F172A' }}>
                      {msg.text}
                    </Text>
                  )}

                  <View className="flex-row items-center gap-1 mt-1 justify-end self-end">
                    <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: isMe ? '#CBD5E1' : '#94A3B8' }}>
                      {timeDisplay}
                    </Text>
                    {isMe && (
                      <Feather name="check" size={12} color="#CBD5E1" />
                    )}
                  </View>
                </View>
              </View>
            );
          })}

          {/* Typing Indicator */}
          {isTyping && (
            <View className="bg-white p-3 rounded-2xl rounded-bl-xs self-start flex-row gap-1.5 items-center">
              <View className="w-2 h-2 rounded-full bg-[#8C8983]" />
              <View className="w-2 h-2 rounded-full bg-[#8C8983]" />
              <View className="w-2 h-2 rounded-full bg-[#8C8983]" />
            </View>
          )}
        </View>
      </ScrollView>

      {/* Claude Quick Suggestion Chips */}
      <View className="py-1.5 px-4">
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 8 }}
        >
          {[
            "I've arrived at the gate.",
            "I'm running 5 minutes late.",
            "Please ring the doorbell.",
            "Ready for workout!",
            "Do you need special equipment?"
          ].map((msgText, idx) => (
            <Pressable
              key={idx}
              disabled={isChatLocked || !booking}
              onPress={() => {
                if (!booking || isChatLocked) return;
                const sender = role === 'trainer' ? 'trainer' : 'customer';
                const sentMsg = Database.sendChatMessage(unifiedChatId, msgText, sender);
                setMessages((prev) => [...prev, mapDbMessage(sentMsg)]);
              }}
              style={{
                backgroundColor: isChatLocked ? '#F8FAFC' : '#FFFFFF',
                borderWidth: 1,
                borderColor: '#E2E8F0',
                paddingHorizontal: 14,
                paddingVertical: 6,
                borderRadius: 999,
                opacity: isChatLocked ? 0.5 : 1,
              }}
            >
              <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, color: isChatLocked ? '#94A3B8' : '#0F172A' }}>
                {msgText}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* Claude's Iconic Floating Prompt Input Box or Session Completed Notice */}
      {/* ponytail: keyboard offset lives on outer KAV (whole screen lifts).
          Inner keeps only safe-area — padding inner alone just shrinks ScrollView
          and leaves bottom edge behind keyboard on edge-to-edge Android. */}
      {isChatLocked ? (
        <View 
          style={{ 
            paddingBottom: Math.max(insets.bottom, 16),
            paddingTop: 12,
            backgroundColor: '#FAFAFC',
            borderTopWidth: 1,
            borderTopColor: '#E2E8F0',
          }}
          className="px-4 items-center justify-center"
        >
          <View
            style={{
              width: '100%',
              backgroundColor: '#FFFFFF',
              borderWidth: 1,
              borderColor: '#E2E8F0',
              borderRadius: 999,
              paddingVertical: 12,
              paddingHorizontal: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <Feather name="lock" size={14} color="#64748B" />
            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12.5, color: '#0F172A' }}>
              {isSessionStarted && !isCompletedSession
                ? 'This session is started.'
                : 'The session is already completed.'}
            </Text>
          </View>
        </View>
      ) : (
        <View 
          style={{ 
            paddingBottom: Platform.OS === 'android'
              ? Math.max(insets.bottom, 12)
              : (isKeyboardVisible ? 8 : Math.max(insets.bottom, 16)),
            paddingTop: 10,
            backgroundColor: '#FAFAFC',
            borderTopWidth: 1,
            borderTopColor: '#E2E8F0',
          }}
          className="px-4"
        >
          <View
            style={{
              backgroundColor: '#FFFFFF',
              borderWidth: 1,
              borderColor: '#E2E8F0',
              borderRadius: 999,
              paddingLeft: 16,
              paddingRight: 6,
              paddingVertical: 6,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            {/* Text Input */}
            <TextInput
              maxLength={1200}
              value={messageText}
              onChangeText={setMessageText}
              placeholder={role === 'trainer' ? 'Message client securely...' : `Message ${coachDisplayName}...`}
              placeholderTextColor="#94A3B8"
              multiline
              className="flex-1 max-h-28"
              style={{
                minHeight: 36,
                textAlignVertical: 'center',
                fontFamily: 'Outfit_400Regular',
                fontSize: 14,
                color: '#0F172A',
                paddingVertical: 4,
              }}
            />

            {/* Stitch Obsidian Circular Send Button */}
            <Pressable
              onPress={handleSendMessage}
              disabled={!messageText.trim()}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: messageText.trim() ? '#0F172A' : '#E2E8F0',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Feather 
                name="arrow-up" 
                size={16} 
                color={messageText.trim() ? '#FFFFFF' : '#94A3B8'} 
              />
            </Pressable>
          </View>
        </View>
      )}

      {/* Lean v1 Confirmation Dialog: Live Location */}
      <ConfirmationDialog
        visible={isLocationConfirmVisible}
        title="Share Live Location?"
        message="Your real-time GPS coordinates and a map link will be shared directly in this chat so your coach can locate you instantly."
        confirmText="Share Location"
        cancelText="Cancel"
        iconName="navigation"
        isDestructive={false}
        isLoading={isSharingLocation}
        loadingText="Locating..."
        onConfirm={confirmShareLocation}
        onCancel={() => {
          if (!isSharingLocation) setIsLocationConfirmVisible(false);
        }}
      />

      {/* Lean v1 Confirmation Dialog: Destructive Cancel Booking */}
      <ConfirmationDialog
        visible={isCancelConfirmVisible}
        title="Cancel Booking?"
        message={
          booking?.timelineStatus === 'trainer_travelling' || booking?.timelineStatus === 'trainer_arrived'
            ? 'Your trainer is already travelling. Cancelling now forfeits 1 credit as travel compensation for the coach.'
            : 'Are you sure you want to cancel this session? Your credit will be fully refunded to your wallet.'
        }
        confirmText="Cancel Booking"
        cancelText="Keep Session"
        iconName="alert-triangle"
        isDestructive={true}
        onConfirm={async () => {
          setIsCancelConfirmVisible(false);
          try {
            await cancelSession(booking.id);
            Alert.alert('Booking Cancelled', 'Session has been successfully cancelled.');
            router.back();
          } catch (err: any) {
            Alert.alert('Notice', err?.message || 'Could not cancel this session.');
          }
        }}
        onCancel={() => setIsCancelConfirmVisible(false)}
      />
    </KeyboardAvoidingView>
  );
}
