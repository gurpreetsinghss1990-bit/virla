import { View, Text } from 'react-native';

interface BookingStatusBadgeProps {
  status: 'upcoming' | 'completed' | 'cancelled' | 'client_no_show' | 'trainer_no_show' | 'missed_session_not_started';
  className?: string;
}

export function BookingStatusBadge({ status, className = '' }: BookingStatusBadgeProps) {
  const styles = {
    upcoming: {
      bg: 'bg-indigo-50 border-indigo-150',
      text: 'text-indigo-700',
      label: 'Upcoming',
    },
    completed: {
      bg: 'bg-emerald-50 border-emerald-200',
      text: 'text-emerald-700',
      label: 'Completed',
    },
    cancelled: {
      bg: 'bg-red-50 border-red-150',
      text: 'text-red-500',
      label: 'Cancelled',
    },
    client_no_show: {
      bg: 'bg-orange-50 border-orange-150',
      text: 'text-orange-600',
      label: 'Client No-Show',
    },
    trainer_no_show: {
      bg: 'bg-red-50 border-red-150',
      text: 'text-red-600',
      label: 'Trainer No-Show',
    },
    missed_session_not_started: {
      bg: 'bg-zinc-100 border-zinc-300',
      text: 'text-zinc-500',
      label: 'Missed — Session Not Started',
    },
  }[status];

  return (
    <View className={`border px-3 py-1 rounded-full items-center justify-center ${styles.bg} ${className}`}>
      <Text className={`text-[10px] font-black uppercase tracking-wider ${styles.text}`}>
        {styles.label}
      </Text>
    </View>
  );
}
