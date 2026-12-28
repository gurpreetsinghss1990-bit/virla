import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

interface SantaCapHomeIconProps {
  isFocused: boolean;
}

/**
 * Renders the Home bottom-tab icon topped with a vector Santa Claus cap
 * perched along the roof peak so both active and inactive states stay crisp.
 */
export const SantaCapHomeIcon: React.FC<SantaCapHomeIconProps> = ({ isFocused }) => {
  const iconName = isFocused ? 'home' : 'home-outline';
  const iconColor = isFocused ? '#E11D48' : '#475569';

  return (
    <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
      <Ionicons name={iconName} size={22} color={iconColor} />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: -7,
          left: 4,
          width: 20,
          height: 17,
        }}
      >
        <Svg width="100%" height="100%" viewBox="0 0 26 22">
          <Defs>
            <LinearGradient id="santaCapRedGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#F43F5E" />
              <Stop offset="55%" stopColor="#DC2626" />
              <Stop offset="100%" stopColor="#991B1B" />
            </LinearGradient>
            <LinearGradient id="santaCapBrimGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#FFFFFF" />
              <Stop offset="100%" stopColor="#F1F5F9" />
            </LinearGradient>
          </Defs>

          {/* Main drooping Santa cap crown */}
          <Path
            d="M 3.8 13.4 C 4.2 6.8, 8.8 2.4, 14.2 3.0 C 18.6 3.5, 21.8 6.6, 22.0 10.6 C 19.8 9.2, 17.6 10.2, 16.2 13.4 Z"
            fill="url(#santaCapRedGrad)"
            stroke="#991B1B"
            strokeWidth={0.65}
            strokeLinejoin="round"
          />

          {/* Subtle fold shadow under the drooping tail */}
          <Path
            d="M 15.6 12.8 C 16.8 9.8, 19.2 8.8, 21.6 10.2 C 20.5 7.4, 18.2 5.4, 15.8 4.8 C 17.4 7.0, 16.4 9.8, 15.6 12.8 Z"
            fill="#7F1D1D"
            opacity={0.22}
          />

          {/* Soft highlight along the crown curve */}
          <Path
            d="M 6.3 10.6 C 7.1 6.8, 9.7 4.8, 13.1 4.6"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity={0.45}
            strokeWidth={1.1}
            strokeLinecap="round"
          />

          {/* Fluffy white fur brim */}
          <Path
            d="M 3.6 12.6 C 5.2 11.7, 7.2 12.4, 8.8 11.9 C 10.4 11.4, 12.2 12.3, 14.0 11.9 C 15.6 11.6, 17.2 12.2, 17.3 13.8 C 17.4 15.4, 15.8 16.3, 14.0 16.0 C 12.2 15.7, 10.4 16.4, 8.6 16.0 C 6.8 15.7, 4.8 16.4, 3.4 15.7 C 2.1 15.0, 2.2 13.3, 3.6 12.6 Z"
            fill="url(#santaCapBrimGrad)"
            stroke="#CBD5E1"
            strokeWidth={0.75}
            strokeLinejoin="round"
          />

          {/* Fluffy pom-pom at the cap tip */}
          <Circle
            cx={22.2}
            cy={11.4}
            r={2.7}
            fill="url(#santaCapBrimGrad)"
            stroke="#CBD5E1"
            strokeWidth={0.75}
          />
        </Svg>
      </View>
    </View>
  );
};
