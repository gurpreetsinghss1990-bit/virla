import React, { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import { Animated, Easing, Keyboard, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function KeyboardLift({ children, style }: Props) {
  const insets = useSafeAreaInsets();
  const containerRef = useRef<ComponentRef<typeof View>>(null);
  const translateY = useRef(new Animated.Value(0)).current;
  const keyboardTopRef = useRef<number | null>(null);

  const applyLift = useCallback((keyboardTop: number | null) => {
    keyboardTopRef.current = keyboardTop;
    containerRef.current?.measureInWindow((_x, y, width, height) => {
      if (!width || !height) return;
      const overlap = keyboardTop == null ? 0 : Math.max(0, y + height - keyboardTop);
      const lift = Math.min(overlap, Math.max(0, y - insets.top - 8));
      Animated.timing(translateY, {
        toValue: -lift,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    });
  }, [insets.top, translateY]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => {
      applyLift(event.endCoordinates.screenY);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      applyLift(null);
    });
    if (Keyboard.isVisible()) {
      const metrics = Keyboard.metrics();
      if (metrics) {
        requestAnimationFrame(() => applyLift(metrics.screenY));
      }
    }
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [applyLift]);

  const handleLayout = useCallback(() => {
    if (keyboardTopRef.current != null) {
      requestAnimationFrame(() => applyLift(keyboardTopRef.current));
    }
  }, [applyLift]);

  return (
    <View ref={containerRef} onLayout={handleLayout} style={style}>
      <Animated.View style={{ transform: [{ translateY }] }}>
        {children}
      </Animated.View>
    </View>
  );
}
