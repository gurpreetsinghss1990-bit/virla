import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { softShadow } from '../../utils/shadows';

export interface ClientQuickActionsCardProps {
  onNavigateStats: () => void;
  onNavigateAddresses: () => void;
  onNavigateSupport: () => void;
  onOpenGoals: () => void;
}

export const ClientQuickActionsCard = React.memo(function ClientQuickActionsCard({
  onNavigateStats,
  onNavigateAddresses,
  onNavigateSupport,
  onOpenGoals,
}: ClientQuickActionsCardProps) {
  return (
    <View
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 8,
        borderWidth: 1,
        borderColor: 'rgba(226, 232, 240, 0.8)',
        marginBottom: 16,
        ...softShadow({ color: '#0F172A', opacity: 0.04, radius: 10, offsetY: 2 }),
      }}
    >
        <Pressable
          onPress={onNavigateStats}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 13, borderRadius: 16 }}
        >
          <View className="flex-row items-center gap-3">
            <Feather name="bar-chart-2" size={18} color="#475569" />
            <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, lineHeight: 18, color: '#334155' }}>
              Workout History & Metrics
            </Text>
          </View>
          <Feather name="chevron-right" size={16} color="#94A3B8" />
        </Pressable>

        <View style={{ height: 1, backgroundColor: '#F1F5F9', marginHorizontal: 8 }} />

        <Pressable
          onPress={onNavigateAddresses}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 13, borderRadius: 16 }}
        >
          <View className="flex-row items-center gap-3">
            <Feather name="map-pin" size={18} color="#475569" />
            <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, lineHeight: 18, color: '#334155' }}>
              Saved Workout Locations
            </Text>
          </View>
          <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 11.5, color: '#94A3B8' }}>
            Home, Office
          </Text>
        </Pressable>

        <View style={{ height: 1, backgroundColor: '#F1F5F9', marginHorizontal: 8 }} />

        <Pressable
          onPress={onNavigateSupport}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 13, borderRadius: 16 }}
        >
          <View className="flex-row items-center gap-3">
            <Feather name="message-square" size={18} color="#475569" />
            <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, lineHeight: 18, color: '#334155' }}>
              Dedicated Concierge Support
            </Text>
          </View>
          <View style={{ backgroundColor: 'rgba(225, 29, 72, 0.1)', paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 9999 }}>
            <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 10.5, color: '#E11D48' }}>
              24/7 Priority
            </Text>
          </View>
        </Pressable>

        <View style={{ height: 1, backgroundColor: '#F1F5F9', marginHorizontal: 8 }} />

        <Pressable
          onPress={onOpenGoals}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 13, borderRadius: 16 }}
        >
          <View className="flex-row items-center gap-3">
            <Feather name="target" size={18} color="#475569" />
            <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, lineHeight: 18, color: '#334155' }}>
              Fitness Goals
            </Text>
          </View>
          <Feather name="chevron-right" size={16} color="#94A3B8" />
        </Pressable>
    </View>
  );
});

export interface ClientSignOutButtonProps {
  onLogout: () => void;
}

export const ClientSignOutButton = React.memo(function ClientSignOutButton({
  onLogout,
}: ClientSignOutButtonProps) {
  return (
    <View className="pt-2 pb-6 items-center">
      <Pressable onPress={onLogout} className="flex-row items-center gap-1.5 px-4 py-2 rounded-full hover:bg-rose-50">
        <Feather name="log-out" size={15} color="#E11D48" style={{ transform: [{ rotate: '-90deg' }] }} />
        <Text style={{ fontFamily: 'Outfit_700Bold' }} className="text-[#E11D48] text-xs font-bold uppercase tracking-wider">
          SIGN OUT
        </Text>
      </Pressable>
    </View>
  );
});

