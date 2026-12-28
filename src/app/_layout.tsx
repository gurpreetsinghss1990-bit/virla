import { Stack, router, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useFonts } from 'expo-font';
import { LogBox } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PushNotificationService } from '../services/PushNotificationService';
import { useUserStore } from '../store/userStore';
import { TopToastNotification } from '../components/TopToastNotification';
import { BackgroundLocationDisclosureModal } from '../components/BackgroundLocationDisclosureModal';
import { ForegroundLocationDisclosureDialog } from '../utils/locationDisclosure';
import { AppErrorBoundary, AppErrorFallback } from '../components/AppErrorBoundary';
import { configureGlobalTextInputCursor } from '../utils/configureTextInputCursor';
import { useEngagementNudges } from '../hooks/useEngagementNudges';
import { useSeasonalNotifications } from '../hooks/useSeasonalNotifications';
import { useToastStore } from '../store/toastStore';
import { initMetaTracking } from '../utils/metaTracking';
import { configureGlobalInterFont } from '../utils/configureFonts';
import { cssInterop } from 'nativewind';
import { Image as ExpoImage } from 'expo-image';
import '../global.css';

// expo-image is not registered by NativeWind, so className (width/height/rounded) was dropped on native.
cssInterop(ExpoImage, { className: 'style' });

// Install custom alert interceptor so Alert.alert routes to clean top popup

// Configure universal black cursor & rounded teardrop selection handle across all input bars
configureGlobalTextInputCursor();

// Suppress known upstream React Native Fabric / Expo Router useLinking race condition warning
LogBox.ignoreLogs([
  "Can't perform a React state update on a component that hasn't mounted yet",
  "setLayoutAnimationEnabledExperimental is currently a no-op in the New Architecture",
  "ImageBackground is deprecated",
]);

// Keep the splash screen visible while fonts and resources load.
SplashScreen.preventAutoHideAsync().catch(() => {});

// Runtime font map: keeps fonts available over OTA updates even when the native binary predates the expo-font plugin.
const APP_FONTS = {
  PlaywriteCAGuides: require('../../assets/fonts/PlaywriteCAGuides-Regular.ttf'),
  Inter_300Light: require('../../node_modules/@expo-google-fonts/inter/300Light/Inter_300Light.ttf'),
  Inter_400Regular: require('../../node_modules/@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
  Inter_500Medium: require('../../node_modules/@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
  Inter_600SemiBold: require('../../node_modules/@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
  Inter_700Bold: require('../../node_modules/@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
  Inter_800ExtraBold: require('../../node_modules/@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf'),
  Inter_900Black: require('../../node_modules/@expo-google-fonts/inter/900Black/Inter_900Black.ttf'),
  Outfit_400Regular: require('../../node_modules/@expo-google-fonts/outfit/400Regular/Outfit_400Regular.ttf'),
  Outfit_500Medium: require('../../node_modules/@expo-google-fonts/outfit/500Medium/Outfit_500Medium.ttf'),
  Outfit_600SemiBold: require('../../node_modules/@expo-google-fonts/outfit/600SemiBold/Outfit_600SemiBold.ttf'),
  Outfit_700Bold: require('../../node_modules/@expo-google-fonts/outfit/700Bold/Outfit_700Bold.ttf'),
  Outfit_800ExtraBold: require('../../node_modules/@expo-google-fonts/outfit/800ExtraBold/Outfit_800ExtraBold.ttf'),
  PlusJakartaSans_400Regular: require('../../node_modules/@expo-google-fonts/plus-jakarta-sans/400Regular/PlusJakartaSans_400Regular.ttf'),
  PlusJakartaSans_500Medium: require('../../node_modules/@expo-google-fonts/plus-jakarta-sans/500Medium/PlusJakartaSans_500Medium.ttf'),
  PlusJakartaSans_600SemiBold: require('../../node_modules/@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf'),
  PlusJakartaSans_700Bold: require('../../node_modules/@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf'),
};

configureGlobalInterFont();

export default function RootLayout() {
  useEngagementNudges();
  useSeasonalNotifications();
  const [fontsLoaded, fontError] = useFonts(APP_FONTS);
  const fontsReady = fontsLoaded || !!fontError;

  useEffect(() => {
    if (!fontsReady) return;
    if (fontError) {
      console.warn('[Fonts] Font preload failed, continuing with fallback:', fontError);
    }
    configureGlobalInterFont();
    SplashScreen.hideAsync().catch(() => {});

    // Initialize Meta SDK & request iOS ATT permission
    initMetaTracking();

    let isMounted = true;
    let responseSubscription: any = null;
    let notificationReceivedSubscription: any = null;
    let urlSubscription: any = null;

    // 0. Deferred Deep-Link Handling: Capture 'ref' parameter from invite URLs
    const handleIncomingDeepLink = async (urlStr: string | null) => {
      if (!urlStr) return;
      try {
        const parsed = Linking.parse(urlStr);
        const refParam = parsed.queryParams?.ref;
        if (refParam && typeof refParam === 'string') {
          await AsyncStorage.setItem('pending_referral_id', refParam);
          console.log('[REFERRAL] Captured pending referral ID from incoming link:', refParam);
        }
      } catch (e) {
        console.warn('[REFERRAL] Failed to parse incoming deep link URL:', e);
      }
    };

    Linking.getInitialURL().then((initialUrl) => {
      if (initialUrl && isMounted) {
        handleIncomingDeepLink(initialUrl);
      }
    });

    urlSubscription = Linking.addEventListener('url', (event) => {
      if (event.url && isMounted) {
        handleIncomingDeepLink(event.url);
      }
    });

    if (PushNotificationService.isNotificationsSupported()) {
      try {
        const Notifications = require('expo-notifications');

        // Configure presentation handler: disable native system banner in foreground to show custom Top Toast!
        Notifications.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowAlert: false,
            shouldPlaySound: true,
            shouldSetBadge: true,
            shouldShowBanner: false,
            shouldShowList: true,
          }),
        });

        // Listen for notifications received while app is in foreground and show custom Top Toast
        notificationReceivedSubscription = Notifications.addNotificationReceivedListener((notification: any) => {
          const content = notification?.request?.content;
          if (content) {
            useToastStore.getState().showToast({
              title: content.title || 'VIRLA Notification',
              message: content.body || '',
              deepLink: content.data?.deepLink,
              type: content.data?.type || 'info',
            });
          }
        });

        // 1. Configure Android notification channels
        PushNotificationService.configureNotificationChannelsAsync().then();

        // 2. Request permission and register token if user is already logged in on startup
        const userId = useUserStore.getState().user.id;
        if (userId) {
          PushNotificationService.syncTokenWithBackend(userId).then();
        }

        // 3. Listen to notifications clicked/tapped (deep linking) while app is backgrounded or in foreground
        responseSubscription = Notifications.addNotificationResponseReceivedListener((response: any) => {
          const deepLink = response.notification.request.content.data?.deepLink;
          if (deepLink) {
            try {
              router.push(deepLink as any);
            } catch (e) {
              console.error('[NAVIGATION] Deep link route push failed:', e);
            }
          }
        });

        // 4. Check if the app was opened from a terminated state via a notification click
        Notifications.getLastNotificationResponseAsync().then((response: any) => {
          if (!isMounted) return;
          const deepLink = response?.notification?.request?.content?.data?.deepLink;
          if (deepLink) {
            // Wait a moment for navigation layout to mount before pushing the deep link
            setTimeout(() => {
              if (isMounted) {
                try {
                  router.push(deepLink as any);
                } catch (e) {
                  console.error('[NAVIGATION] Terminated state deep link push failed:', e);
                }
              }
            }, 1200);
          }
        });

      } catch (err: any) {
        console.warn('[LAYOUT] Push notifications native modules not available (likely simulator/uncompiled build):', err.message);
      }
    } else {
      console.warn('[LAYOUT] Push notifications native modules not available (likely simulator/uncompiled build). Skipping initialization.');
    }

    return () => {
      isMounted = false;
      if (responseSubscription) {
        responseSubscription.remove();
      }
      if (notificationReceivedSubscription) {
        notificationReceivedSubscription.remove();
      }
      if (urlSubscription) {
        urlSubscription.remove();
      }
    };
  }, [fontsReady, fontError]);

  // Keep the native splash visible until every app font is registered.
  if (!fontsReady) return null;

  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }} />
        <TopToastNotification />
        <BackgroundLocationDisclosureModal />
        <ForegroundLocationDisclosureDialog />
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}

// Catches errors thrown by the layout body itself (above AppErrorBoundary).
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <AppErrorFallback error={error} onRetry={retry} onReload={retry} />;
}
