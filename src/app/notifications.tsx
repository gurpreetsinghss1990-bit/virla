import { useState, useEffect, useMemo } from 'react';
import { View, Text, Pressable, TextInput, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useNotificationStore } from '../store/notificationStore';
import { Feather } from '@expo/vector-icons';
import Svg, { Line } from 'react-native-svg';
import { ScreenHeader } from '../components/ScreenHeader';
import { EmptyState } from '../components/EmptyState';
import { FlashList } from '@shopify/flash-list';
import { NotificationItem } from '../types';
import { NativeAlertDialog } from '../components/NativeAlertDialog';

let useMaterialColorsSafe: any = null;
if (Platform.OS === 'android') {
  try {
    const compose = require('@expo/ui/jetpack-compose');
    useMaterialColorsSafe = compose.useMaterialColors;
  } catch {}
}
const INITIAL_PAGE_SIZE = 20;

interface TimelineGroup {
  title: string;
  items: NotificationItem[];
}

type NotificationRow =
  | { kind: 'header'; key: string; title: string; count: number }
  | { kind: 'item'; key: string; item: NotificationItem };

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { notifications, markAsRead, deleteNotification, deleteNotifications, unreadCount, syncFromDB } = useNotificationStore();

  const [searchQuery, setSearchQuery] = useState('');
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
  const [pageSize, setPageSize] = useState(INITIAL_PAGE_SIZE);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    syncFromDB();
  }, [syncFromDB]);

  const handleNotificationPress = (item: NotificationItem) => {
    if (isSelectionMode) {
      toggleSelectItem(item.id);
      return;
    }

    if (!item.read) {
      markAsRead(item.id);
    }
    if (item.deepLink) {
      try {
        router.push(item.deepLink as any);
      } catch {
        setNativeAlertState({
          visible: true,
          title: 'Notice',
          message: 'Could not open the linked page.',
          confirmText: 'OK',
          onConfirm: () => setNativeAlertState(prev => ({ ...prev, visible: false })),
        });
      }
    }
  };

  const toggleSelectItem = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAll = (allItems: NotificationItem[]) => {
    if (allItems.length > 0 && selectedIds.size >= allItems.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(allItems.map(n => n.id)));
    }
  };

  const handleDeleteSelected = () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    const count = ids.length;
    setNativeAlertState({
      visible: true,
      title: 'Delete Notifications',
      message: `Are you sure you want to delete ${count} selected ${count === 1 ? 'notification' : 'notifications'}?`,
      cancelText: 'Cancel',
      confirmText: `Delete (${count})`,
      onConfirm: () => {
        deleteNotifications(ids);
        setSelectedIds(new Set());
        setIsSelectionMode(false);
        setPageSize(INITIAL_PAGE_SIZE);
        setNativeAlertState(prev => ({ ...prev, visible: false }));
      },
    });
  };

  // Filter logic (search only)
  const filteredNotifications = useMemo(() => {
    if (!searchQuery.trim()) return notifications;
    const q = searchQuery.toLowerCase().trim();
    return notifications.filter(n => 
      (n.title && n.title.toLowerCase().includes(q)) || 
      (n.body && n.body.toLowerCase().includes(q)) ||
      (n.type && n.type.toLowerCase().includes(q))
    );
  }, [notifications, searchQuery]);

  const paginated = filteredNotifications.slice(0, pageSize);
  const hasMore = filteredNotifications.length > pageSize;

  // Robust grouping
  const groupedNotifications = useMemo((): TimelineGroup[] => {
    const todayItems: NotificationItem[] = [];
    const yesterdayItems: NotificationItem[] = [];
    const earlierItems: NotificationItem[] = [];

    paginated.forEach(n => {
      const ts = (n.timestamp || '').toLowerCase();
      if (
        n.group === 'today' || 
        ts.includes('just now') || 
        ts.includes('now') || 
        ts.includes('min') || 
        ts.includes('hour') || 
        ts.includes('today')
      ) {
        todayItems.push(n);
      } else if (n.group === 'yesterday' || ts.includes('yesterday')) {
        yesterdayItems.push(n);
      } else {
        earlierItems.push(n);
      }
    });

    const groups: TimelineGroup[] = [];
    if (todayItems.length > 0) groups.push({ title: 'Today', items: todayItems });
    if (yesterdayItems.length > 0) groups.push({ title: 'Yesterday', items: yesterdayItems });
    if (earlierItems.length > 0) groups.push({ title: 'Earlier', items: earlierItems });

    // Fallback if timestamps didn't match any bucket
    if (groups.length === 0 && paginated.length > 0) {
      groups.push({ title: 'Notifications', items: paginated });
    }

    return groups;
  }, [paginated]);

  const notificationRows = useMemo((): NotificationRow[] => {
    const rows: NotificationRow[] = [];
    groupedNotifications.forEach(g => {
      if (g.items.length === 0) return;
      rows.push({ kind: 'header', key: `header-${g.title}`, title: g.title, count: g.items.length });
      g.items.forEach(i => rows.push({ kind: 'item', key: i.id, item: i }));
    });
    return rows;
  }, [groupedNotifications]);

  const resolveNotificationCategory = (item: NotificationItem): string | null => {
    if (item.type && item.type !== 'System') {
      return item.type;
    }
    const text = `${item.title || ''} ${item.body || ''}`.toLowerCase();
    if (text.includes('booking') || text.includes('session') || text.includes('workout')) return 'Bookings';
    if (text.includes('credit') || text.includes('wallet') || text.includes('recharge')) return 'Credits';
    if (text.includes('payment') || text.includes('paid') || text.includes('invoice')) return 'Payments';
    if (text.includes('trainer') || text.includes('coach')) return 'Trainer Updates';
    if (text.includes('safety') || text.includes('emergency')) return 'Safety';
    return null;
  };

  const getCategoryTheme = (type?: string) => {
    switch (type) {
      case 'Bookings':
        return {
          icon: 'calendar',
          color: '#E11D48',
          bg: 'bg-rose-50/80',
          border: 'border-transparent',
          badgeText: 'text-rose-700',
          badgeBg: 'bg-rose-50/80 border-transparent',
        };
      case 'Membership':
        return {
          icon: 'award',
          color: '#8B5CF6',
          bg: 'bg-purple-50/80',
          border: 'border-transparent',
          badgeText: 'text-purple-700',
          badgeBg: 'bg-purple-50/80 border-transparent',
        };
      case 'Credits':
        return {
          icon: 'credit-card',
          color: '#D97706',
          bg: 'bg-amber-50/80',
          border: 'border-transparent',
          badgeText: 'text-amber-700',
          badgeBg: 'bg-amber-50/80 border-transparent',
        };
      case 'Payments':
        return {
          icon: 'check-circle',
          color: '#059669',
          bg: 'bg-emerald-50/80',
          border: 'border-transparent',
          badgeText: 'text-emerald-700',
          badgeBg: 'bg-emerald-50/80 border-transparent',
        };
      case 'Promotions':
        return {
          icon: 'zap',
          color: '#EA580C',
          bg: 'bg-orange-50/80',
          border: 'border-transparent',
          badgeText: 'text-orange-700',
          badgeBg: 'bg-orange-50/80 border-transparent',
        };
      case 'Trainer Updates':
        return {
          icon: 'user-check',
          color: '#2563EB',
          bg: 'bg-blue-50/80',
          border: 'border-transparent',
          badgeText: 'text-blue-700',
          badgeBg: 'bg-blue-50/80 border-transparent',
        };
      case 'Safety':
        return {
          icon: 'shield',
          color: '#DC2626',
          bg: 'bg-red-50/80',
          border: 'border-transparent',
          badgeText: 'text-red-700',
          badgeBg: 'bg-red-50/80 border-transparent',
        };
      case 'System':
      default:
        return {
          icon: 'bell',
          color: '#475569',
          bg: 'bg-slate-100/80',
          border: 'border-transparent',
          badgeText: 'text-slate-700',
          badgeBg: 'bg-slate-100/80 border-transparent',
        };
    }
  };

  const backgroundColor = '#FAFAFC';

  return (
    <View style={{ flex: 1, backgroundColor, position: 'relative' }}>
      {/* Subtle Scratchy / Raw Noise Texture Overlay */}
      <View 
        pointerEvents="none" 
        style={[StyleSheet.absoluteFill, { opacity: 0.12 }]}
      >
        <Svg width="100%" height="100%">
          {/* Subtle micro scratch lines */}
          {Array.from({ length: 40 }).map((_, i) => {
            const x1 = (i * 37) % 360;
            const y1 = (i * 53) % 800;
            const length = 18 + ((i * 13) % 25);
            const angle = ((i * 47) % 180) * (Math.PI / 180);
            return (
              <Line
                key={`scratch-${i}`}
                x1={x1}
                y1={y1}
                x2={x1 + Math.cos(angle) * length}
                y2={y1 + Math.sin(angle) * length}
                stroke="#E11D48"
                strokeWidth={0.8}
                strokeDasharray="2,3"
                opacity={0.4}
              />
            );
          })}
        </Svg>
      </View>

      {/* Unified Screen Header - Virla Concierge category removed, borderless */}
      <ScreenHeader 
        title={isSelectionMode ? `${selectedIds.size} Selected` : 'Notifications'} 
        category=""
        showBorder={false}
        backgroundColor="transparent"
        titleClassName="text-zinc-950 text-2xl font-black tracking-tight mt-0.5"
        subtitle={!isSelectionMode && unreadCount > 0 ? `${unreadCount} unread` : undefined}
        onBack={isSelectionMode ? () => {
          setIsSelectionMode(false);
          setSelectedIds(new Set());
        } : undefined}
        rightElement={
          isSelectionMode ? (
            <View className="flex-row items-center gap-2">
              <Pressable 
                onPress={() => handleSelectAll(filteredNotifications)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                className="px-2.5 py-1.5 rounded-full bg-white shadow-xs"
              >
                <Text className="text-zinc-900 text-xs font-black">
                  {filteredNotifications.length > 0 && selectedIds.size >= filteredNotifications.length ? 'Deselect All' : 'Select All'}
                </Text>
              </Pressable>
              <Pressable 
                onPress={() => {
                  setIsSelectionMode(false);
                  setSelectedIds(new Set());
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                className="px-2.5 py-1.5 rounded-full bg-white shadow-xs"
              >
                <Text className="text-zinc-600 text-xs font-bold">Done</Text>
              </Pressable>
            </View>
          ) : (
            notifications.length > 0 ? (
              <Pressable 
                onPress={() => setIsSelectionMode(true)} 
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                className="w-9 h-9 items-center justify-center"
              >
                <Feather name="trash-2" size={20} color="#101828" />
              </Pressable>
            ) : undefined
          )
        }
      />

      {/* Search Input Bar (shown only when notifications exist and not selecting) */}
      {!isSelectionMode && notifications.length > 0 && (
        <View className="px-5 pt-2 pb-2 bg-transparent">
          <View className="flex-row items-center bg-white/90 border border-transparent px-3.5 py-2.5 rounded-2xl shadow-xs">
            <Feather name="search" size={15} color="#9CA3AF" />
            <TextInput
              maxLength={250}
              placeholder="Search notifications..."
              placeholderTextColor="#9CA3AF"
              value={searchQuery}
              onChangeText={setSearchQuery}
              className="flex-1 text-sm font-semibold text-zinc-900 ml-2.5 py-0"
              clearButtonMode="while-editing"
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <View className="w-4 h-4 rounded-full bg-zinc-300 items-center justify-center">
                  <Feather name="x" size={10} color="white" />
                </View>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Notifications List - Completely borderless, no horizontal lines */}
      <View className="flex-1">
        {filteredNotifications.length > 0 ? (
          <FlashList
            data={notificationRows}
            keyExtractor={(row) => row.key}
            getItemType={(row) => row.kind}
            extraData={`${isSelectionMode ? 1 : 0}|${selectedIds.size}`}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 8,
              paddingBottom: Math.max(insets.bottom + (isSelectionMode ? 88 : 32), 64),
            }}
            renderItem={({ item: row }) => {
              if (row.kind === 'header') {
                return (
                  <View className="flex-row items-center justify-between pt-3 pb-2">
                    {/* Group Header (borderless, no horizontal line) */}
                    <Text className="text-zinc-900 text-sm font-black uppercase tracking-wider">
                      {row.title}
                    </Text>
                    <View className="bg-rose-100/60 px-2.5 py-0.5 rounded-full">
                      <Text className="text-rose-900 text-xs font-bold">
                        {row.count} {row.count === 1 ? 'alert' : 'alerts'}
                      </Text>
                    </View>
                  </View>
                );
              }

              const item = row.item;
                      const category = resolveNotificationCategory(item);
                      const theme = getCategoryTheme(category || undefined);
                      const isUnread = !item.read;
                      const isSelected = selectedIds.has(item.id);

                      return (
                        <Pressable
                          key={item.id}
                          onPress={() => handleNotificationPress(item)}
                          onLongPress={() => {
                            if (!isSelectionMode) {
                              setIsSelectionMode(true);
                              setSelectedIds(new Set([item.id]));
                            }
                          }}
                          className={`py-3.5 px-3 rounded-2xl flex-row items-start gap-3.5 ${
                            isSelected ? 'bg-rose-100/40' : 'bg-transparent'
                          }`}
                        >
                          {/* Selection Checkbox */}
                          {isSelectionMode && (
                            <View className="pt-2.5">
                              {isSelected ? (
                                <View className="w-5 h-5 rounded-full bg-[#101828] items-center justify-center">
                                  <Feather name="check" size={13} color="white" />
                                </View>
                              ) : (
                                <View className="w-5 h-5 rounded-full border-2 border-zinc-300 bg-white" />
                              )}
                            </View>
                          )}

                          {/* Category Icon Badge - Zero border */}
                          <View className={`w-11 h-11 rounded-2xl items-center justify-center ${theme.bg}`}>
                            <Feather name={(item.icon as any) || theme.icon} size={19} color={theme.color} />
                          </View>
                          
                          {/* Main Content */}
                          <View className="flex-1">
                            {/* Category Tag & Time / Status Header */}
                            <View className="flex-row items-center justify-between mb-1.5">
                              <View className="flex-row items-center gap-2">
                                {Boolean(category) && (
                                  <View className={`px-2 py-0.5 rounded-md ${theme.badgeBg}`}>
                                    <Text className={`text-[11px] font-extrabold uppercase tracking-wider ${theme.badgeText}`}>
                                      {category}
                                    </Text>
                                  </View>
                                )}
                                {item.priority === 'high' && (
                                  <View className="bg-rose-100/70 px-1.5 py-0.5 rounded-md flex-row items-center gap-1">
                                    <View className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                                    <Text className="text-rose-700 text-[10px] font-black uppercase">Urgent</Text>
                                  </View>
                                )}
                              </View>
                              
                              <View className="flex-row items-center gap-2">
                                {isUnread && (
                                  <View className="flex-row items-center gap-1 bg-rose-100/80 px-2 py-0.5 rounded-full">
                                    <View className="w-1.5 h-1.5 rounded-full bg-[#E11D48]" />
                                    <Text className="text-[#E11D48] text-[9.5px] font-black uppercase tracking-wide">New</Text>
                                  </View>
                                )}
                                <Text className="text-zinc-500 text-xs font-semibold">
                                  {(() => {
                                    const raw = (item.timestamp || '').trim();
                                    const directDate = raw && raw.toLowerCase() !== 'just now' ? new Date(raw) : null;
                                    const idMatch = (item.id || '').match(/^notify-(\d{13})-/);
                                    const parsed =
                                      directDate && !Number.isNaN(directDate.getTime())
                                        ? directDate
                                        : idMatch
                                          ? new Date(Number(idMatch[1]))
                                          : null;
                                    if (!parsed || Number.isNaN(parsed.getTime())) {
                                      return raw.toLowerCase() === 'just now' ? 'Earlier' : raw;
                                    }
                                    const diffMs = Date.now() - parsed.getTime();
                                    const diffMins = Math.floor(diffMs / 60000);
                                    if (diffMins < 1) return 'Just now';
                                    if (diffMins < 60) return `${diffMins}m ago`;
                                    const diffHrs = Math.floor(diffMins / 60);
                                    if (diffHrs < 24) return `${diffHrs}h ago`;
                                    const diffDays = Math.floor(diffHrs / 24);
                                    if (diffDays === 1) return 'Yesterday';
                                    if (diffDays < 7) return `${diffDays}d ago`;
                                    return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
                                  })()}
                                </Text>
                              </View>
                            </View>
                            
                            {/* Title - Bigger typography */}
                            <Text className={`text-base tracking-tight leading-snug ${isUnread ? 'font-black text-zinc-950' : 'font-bold text-zinc-800'}`}>
                              {item.title}
                            </Text>

                            {/* Message Body - Bigger typography */}
                            <Text className={`text-sm leading-relaxed mt-1.5 ${isUnread ? 'font-medium text-zinc-700' : 'font-normal text-zinc-500'}`}>
                              {item.body}
                            </Text>

                            {/* Call to Action Button */}
                            {item.actionLabel && (
                              <Pressable
                                onPress={() => handleNotificationPress(item)}
                                className="bg-zinc-950 px-4 py-2 rounded-xl self-start mt-2.5 flex-row items-center gap-1.5 shadow-xs"
                              >
                                <Text className="text-white text-sm font-bold">
                                  {item.actionLabel}
                                </Text>
                                <Feather name="arrow-right" size={13} color="white" />
                              </Pressable>
                            )}
                          </View>
                        </Pressable>
                      );
            }}
            ListFooterComponent={
              hasMore ? (
                <Pressable
                  onPress={() => setPageSize(prev => prev + 15)}
                  className="w-full py-4 items-center justify-center mt-2 mb-4"
                >
                  <Text className="text-zinc-600 text-xs font-extrabold uppercase tracking-wider">
                    Load More Notifications
                  </Text>
                </Pressable>
              ) : null
            }
          />
        ) : searchQuery.trim().length > 0 ? (
          <View className="flex-1 justify-center items-center py-16 gap-3">
            <View className="w-14 h-14 rounded-full bg-zinc-100 items-center justify-center">
              <Feather name="search" size={24} color="#9CA3AF" />
            </View>
            <Text className="text-zinc-900 text-base font-black">No results found</Text>
            <Text className="text-zinc-500 text-xs text-center px-8 leading-relaxed">
              We couldn&apos;t find any notifications matching &ldquo;{searchQuery}&rdquo;.
            </Text>
            <Pressable
              onPress={() => setSearchQuery('')}
              className="mt-2 px-4 py-2 rounded-full bg-zinc-900"
            >
              <Text className="text-white text-xs font-bold">Clear Search</Text>
            </Pressable>
          </View>
        ) : (
          <View className="flex-1 justify-center items-center py-12">
            <EmptyState 
              type="no-notifications" 
              showCard={false}
              message="Your notification center is clear. We’ll alert you on upcoming workout schedules and trainer updates."
            />
          </View>
        )}
      </View>

      {/* Floating Bottom Selection Actions Bar */}
      {isSelectionMode && (
        <View 
          style={{ paddingBottom: Math.max(insets.bottom, 16) }} 
          className="px-5 pt-3 bg-white border-t border-zinc-100 flex-row items-center gap-3 shadow-md"
        >
          <Pressable
            disabled={selectedIds.size === 0}
            onPress={handleDeleteSelected}
            className={`flex-1 py-3.5 rounded-2xl flex-row items-center justify-center gap-2 ${
              selectedIds.size > 0 ? 'bg-[#E11D48]' : 'bg-zinc-200'
            }`}
          >
            <Feather name="trash-2" size={16} color={selectedIds.size > 0 ? 'white' : '#9CA3AF'} />
            <Text className={`text-sm font-black uppercase tracking-wider ${
              selectedIds.size > 0 ? 'text-white' : 'text-zinc-400'
            }`}>
              Delete {selectedIds.size > 0 ? `(${selectedIds.size})` : 'Selected'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setIsSelectionMode(false);
              setSelectedIds(new Set());
            }}
            className="px-5 py-3.5 rounded-2xl bg-zinc-100 items-center justify-center"
          >
            <Text className="text-zinc-700 text-xs font-bold uppercase tracking-wider">Cancel</Text>
          </Pressable>
        </View>
      )}

      {/* Native Alert Dialog */}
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
