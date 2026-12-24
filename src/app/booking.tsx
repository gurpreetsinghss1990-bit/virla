/* eslint-disable react-hooks/set-state-in-effect */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, Alert, KeyboardAvoidingView, Platform, Share, Linking } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  interpolate,
  cancelAnimation,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useBookingStore } from '../store/bookingStore';
import { useMembershipStore } from '../store/membershipStore';
import { calculateDistanceKm, trainerServiceRadiusKm, fetchGooglePlacesAutocomplete, fetchGooglePlaceDetails, isValidServiceCoord, reverseGeocodeCoords, AutocompleteSuggestion, searchNearbyPlaces } from '../utils/distance';
import { normalizeDate, canonicalizeTimeRange, formatToDDMMYYYY } from '../utils/date';
import * as Location from 'expo-location';
import { requestForegroundLocationWithDisclosure } from '../utils/locationDisclosure';
import { useAddressStore } from '../store/addressStore';
import { useCoachStore, generateMonthlySlots } from '../store/coachStore';
import { isAreaServedByAnyTrainer } from '../utils/serviceArea';
import { useNotificationStore } from '../store/notificationStore';
import { useUserStore } from '../store/userStore';
import { BookingSuccessAnimation } from '../components';
import { Ionicons, Feather } from '@expo/vector-icons';
import MapView from 'react-native-maps';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { AssignmentEngine } from '../services/AssignmentEngine';
import { Database, getCurrentServerTime, getISTDateInfo } from '../database/Database';
import { WORKOUT_CATEGORY_MAPPING } from '../config/WorkoutMapping';

import { softShadow } from '../utils/shadows';
import { BookingExperienceStep, EXPERIENCES, Experience } from '../components/booking/BookingExperienceStep';
import { BookingTrainerPreferenceStep } from '../components/booking/BookingTrainerPreferenceStep';
import { BookingLocationStep } from '../components/booking/BookingLocationStep';
import { BookingDateTimeStep } from '../components/booking/BookingDateTimeStep';
import { BookingHealthSafetyStep } from '../components/booking/BookingHealthSafetyStep';
import { BookingReviewStep } from '../components/booking/BookingReviewStep';

async function getCurrentPositionWithTimeout(timeoutMs = 12000) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Location request timed out. Please try again or enter your address manually.')),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function showLocationSettingsAlert(title: string, message: string) {
  Alert.alert(title, message, [
    { text: 'Not Now', style: 'cancel' },
    { text: 'Open Settings', onPress: () => { Linking.openSettings().catch(() => {}); } },
  ]);
}

function splitAddress(fullAddress: string) {
  if (!fullAddress) return { main: 'Selected Location', secondary: '' };
  const commaIndex = fullAddress.indexOf(',');
  if (commaIndex === -1) return { main: fullAddress, secondary: '' };
  const main = fullAddress.substring(0, commaIndex).trim();
  const secondary = fullAddress.substring(commaIndex + 1).trim();
  return { main, secondary };
}

function resolveBuildingName(
  results: any[] | undefined,
  defaultAddress: string
): { buildingName: string; formattedAddress: string } {
  if (!results || results.length === 0) {
    const parts = splitAddress(defaultAddress);
    return { buildingName: parts.main || 'Selected Location', formattedAddress: defaultAddress };
  }

  // Priority building/premise types we want to match
  const buildingTypes = [
    'premise',
    'subpremise',
    'shopping_mall',
    'residential_complex',
    'apartment',
    'society',
    'condominium',
    'establishment',
    'point_of_interest'
  ];

  // Excluded business types we want to avoid choosing as building names
  const excludedBusinessTypes = [
    'restaurant', 'food', 'cafe', 'bar', 'clothing_store', 'store', 'beauty_salon',
    'hair_care', 'spa', 'gym', 'health', 'atm', 'bank', 'liquor_store', 'car_repair',
    'gas_station', 'doctor', 'pharmacy'
  ];

  for (const res of results) {
    // Check if the overall result has any of our priority building/premise types
    const hasBuildingType = res.types && res.types.some((t: string) => buildingTypes.includes(t));
    if (hasBuildingType) {
      if (res.address_components && res.address_components.length > 0) {
        // The first component is usually the building/establishment name
        const firstComp = res.address_components[0];
        
        // Ensure the component is not a street number or just digits
        const isDigits = /^\d+$/.test(firstComp.long_name || '');
        const isStreetNumber = firstComp.types && firstComp.types.includes('street_number');

        if (!isDigits && !isStreetNumber) {
          // Verify it's not an excluded business type
          const isExcludedBusiness = res.types && res.types.some((t: string) => excludedBusinessTypes.includes(t));
          
          if (!isExcludedBusiness) {
            return {
              buildingName: firstComp.long_name,
              formattedAddress: res.formatted_address || defaultAddress
            };
          }
        }
      }
    }
  }

  // 2. Priority 3: route + street number
  for (const res of results) {
    if (res.types && (res.types.includes('street_address') || res.types.includes('route'))) {
      const streetNumber = res.address_components?.find((c: any) => c.types && c.types.includes('street_number'))?.long_name;
      const route = res.address_components?.find((c: any) => c.types && c.types.includes('route'))?.long_name;
      if (streetNumber && route) {
        return {
          buildingName: `${streetNumber} ${route}`,
          formattedAddress: res.formatted_address || defaultAddress
        };
      } else if (route) {
        return {
          buildingName: route,
          formattedAddress: res.formatted_address || defaultAddress
        };
      }
    }
  }

  // 3. Priority 4: neighbourhood / sublocality
  for (const type of ['neighborhood', 'sublocality_level_1', 'sublocality_level_2', 'sublocality']) {
    for (const res of results) {
      if (res.types && res.types.includes(type)) {
        const comp = res.address_components?.find((c: any) => c.types && c.types.includes(type));
        if (comp && comp.long_name) {
          return {
            buildingName: comp.long_name,
            formattedAddress: res.formatted_address || defaultAddress
          };
        }
      }
    }
  }

  // 4. Default fallback
  const firstRes = results[0];
  const mainPart = splitAddress(firstRes.formatted_address || defaultAddress).main;
  return {
    buildingName: mainPart || 'Selected Location',
    formattedAddress: firstRes.formatted_address || defaultAddress
  };
}

function rankNearbyCandidates(
  places: any[],
  centerLat: number,
  centerLng: number
): any | null {
  if (!places || places.length === 0) return null;

  const excludedTypes = [
    'restaurant', 'food', 'cafe', 'bar', 'clothing_store', 'store', 
    'beauty_salon', 'hair_care', 'spa', 'gym', 'health', 'atm', 'bank', 
    'liquor_store', 'car_repair', 'gas_station', 'doctor', 'pharmacy'
  ];

  const candidates = places.map(place => {
    const lat1 = centerLat;
    const lon1 = centerLng;
    const lat2 = place.location?.latitude || 0;
    const lon2 = place.location?.longitude || 0;
    
    const distance = calculateDistanceKm(lat1, lon1, lat2, lon2) * 1000; // meters

    let weight = 0;
    const types = place.types || [];
    
    const name = (place.displayName?.text || '').toLowerCase();
    const isNamedBuilding = name.includes('society') || 
                            name.includes('building') || 
                            name.includes('apartment') || 
                            name.includes('residences') ||
                            name.includes('chambers') || 
                            name.includes('complex') || 
                            name.includes('park') || 
                            name.includes('tower') || 
                            name.includes('heights') || 
                            name.includes('villa') || 
                            name.includes('residency') || 
                            name.includes('manor') || 
                            name.includes('estate') ||
                            name.includes('mall') ||
                            name.includes('plaza') ||
                            name.includes('court') ||
                            name.includes('house') ||
                            name.includes('gardens') ||
                            name.includes('arcade') ||
                            name.includes('square') ||
                            name.includes('center') ||
                            name.includes('centre');

    if (types.includes('premise') || types.includes('subpremise')) {
      weight += 100;
    } else if (types.includes('residential') || types.includes('housing')) {
      weight += 80;
    } else if (isNamedBuilding) {
      weight += 60;
    } else if (types.includes('establishment') || types.includes('point_of_interest')) {
      weight += 30;
    }

    const hasExcludedType = types.some((t: string) => excludedTypes.includes(t));
    if (hasExcludedType) {
      weight -= 80;
    }

    const finalScore = weight - distance;

    return {
      place,
      distance,
      isNamedBuilding,
      finalScore
    };
  });

  candidates.sort((a, b) => b.finalScore - a.finalScore);

  const best = candidates[0];
  if (best && best.finalScore > 10) {
    return best.place;
  }
  return null;
}

async function resolveExactLocation(
  latitude: number,
  longitude: number,
  geocodedAddress: string,
  geocodedResults: any[] | undefined
): Promise<{ buildingName: string; formattedAddress: string }> {
  const geoResolved = resolveBuildingName(geocodedResults, geocodedAddress);
  
  const isGeneric = geoResolved.buildingName === 'Selected Location' ||
                    /^\d/.test(geoResolved.buildingName) ||
                    geoResolved.buildingName.includes('°') ||
                    geoResolved.buildingName.toLowerCase() === 'andheri west' ||
                    geoResolved.buildingName.toLowerCase() === 'mumbai suburban' ||
                    geoResolved.buildingName.toLowerCase() === 'mumbai' ||
                    geoResolved.buildingName.toLowerCase() === 'maharashtra' ||
                    geoResolved.buildingName.toLowerCase() === 'juhu' ||
                    geoResolved.buildingName.toLowerCase() === 'bandra west' ||
                    geoResolved.buildingName.toLowerCase() === 'bandra' ||
                    geoResolved.buildingName.toLowerCase() === 'colaba' ||
                    geoResolved.buildingName.toLowerCase() === 'powai' ||
                    /\b(road|rd|lane|nagar|gali|marg|street|st)\b/i.test(geoResolved.buildingName);

  if (isGeneric) {
    try {
      const nearbyPlaces = await searchNearbyPlaces(latitude, longitude);
      const bestCandidate = rankNearbyCandidates(nearbyPlaces, latitude, longitude);
      if (bestCandidate) {
        return {
          buildingName: bestCandidate.displayName?.text || geoResolved.buildingName,
          formattedAddress: bestCandidate.formattedAddress || geoResolved.formattedAddress
        };
      }
    } catch (e) {
      console.warn('Failed resolving nearby places for center pin:', e);
    }
  }

  return geoResolved;
}

export default function BookingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const noteInputRef = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const params = useLocalSearchParams();
  const initialWorkoutId = params.workoutId as string;
  const initialWorkoutType = params.workoutType as string;
  const initialWorkoutName = params.workoutName as string;

  const { addBooking, bookings } = useBookingStore();
  const { consumeCredit } = useMembershipStore();
  const { addresses, addAddress, selectedAddressId, setSelectedAddressId } = useAddressStore();
  const { coaches } = useCoachStore();
  const { addNotification } = useNotificationStore();
  const { user } = useUserStore();

  // Booking Wizard Steps (1 to 7)
  const initialBookingId = (params.bookingId as string) || '';
  const initialStep = params.step 
    ? Math.min(Math.max(parseInt(params.step as string, 10), 1), 7)
    : (initialBookingId ? 7 : 1);
  const [step, setStep] = useState<number>(initialStep);

  // Animated slide-up and fade for the floating Continue button
  const continueButtonAnim = useSharedValue(0);

  const getInitialExperience = () => {
    const searchString = [initialWorkoutId, initialWorkoutType, initialWorkoutName]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (searchString) {
      if (
        searchString.includes('pilates') ||
        searchString.includes('corealign') ||
        searchString.includes('exp-pilates') ||
        searchString.includes('w-3')
      ) {
        return EXPERIENCES.find((e) => e.id === 'exp-pilates') || EXPERIENCES[0];
      } else if (
        searchString.includes('strength') ||
        searchString.includes('forge') ||
        searchString.includes('exp-strength') ||
        searchString.includes('w-1')
      ) {
        return EXPERIENCES.find((e) => e.id === 'exp-strength') || EXPERIENCES[1];
      } else if (
        searchString.includes('aerial') ||
        searchString.includes('hammock') ||
        searchString.includes('exp-aerial')
      ) {
        return EXPERIENCES.find((e) => e.id === 'exp-aerial') || EXPERIENCES[6];
      } else if (
        searchString.includes('yoga') || 
        searchString.includes('flow') || 
        searchString.includes('mind & body') || 
        searchString.includes('w-2')
      ) {
        return EXPERIENCES.find((e) => e.id === 'exp-flow') || EXPERIENCES[2];
      } else if (
        searchString.includes('dance') || 
        searchString.includes('rhythm') || 
        searchString.includes('cardio') || 
        searchString.includes('w-4')
      ) {
        return EXPERIENCES.find((e) => e.id === 'exp-rhythm') || EXPERIENCES[3];
      } else if (
        searchString.includes('stretch') || 
        searchString.includes('recovery') || 
        searchString.includes('reset') || 
        searchString.includes('mobility') || 
        searchString.includes('w-5')
      ) {
        return EXPERIENCES.find((e) => e.id === 'exp-reset') || EXPERIENCES[4];
      } else if (
        searchString.includes('boxing') || 
        searchString.includes('combat') || 
        searchString.includes('kickboxing') || 
        searchString.includes('w-8')
      ) {
        return EXPERIENCES.find((e) => e.id === 'exp-combat') || EXPERIENCES[5];
      }
    }
    return null;
  };

  const [selectedExperience, setSelectedExperience] = useState<Experience | null>(() => getInitialExperience());
  const [trainerPref, setTrainerPref] = useState<'any' | 'female' | 'male' | 'favourite'>(() => {
    const profile = Database.getProfile(useUserStore.getState().user?.id || '');
    const pref = (profile?.trainerPreference || 'no_preference').toLowerCase();
    if (pref === 'male') return 'male';
    if (pref === 'female') return 'female';
    return 'any';
  });
  const [selectedTrainerId, setSelectedTrainerId] = useState<string>('');
  
  // Location selection (legacy tabs unused state cleaned)
  const [addrDefault, setAddrDefault] = useState(false);

  // Location SPRINT 4 states
  const [gpsPermission, setGpsPermission] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [gpsSignalFailure, setGpsSignalFailure] = useState(false);
  const [networkFailure, setNetworkFailure] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  // 0/0 means "not chosen yet": the map is only ever centred on a real point (never a fabricated Mumbai pair).
  const [activeCoords, setActiveCoords] = useState({ lat: 0, lng: 0 });
  const [googleSuggestions, setGoogleSuggestions] = useState<Array<AutocompleteSuggestion>>([]);
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const [sessionToken, setSessionToken] = useState(() => Math.random().toString(36).substring(2, 15) + Date.now().toString());
  const [hasConfirmedSearchSelection, setHasConfirmedSearchSelection] = useState(false);
  const [isPinSelectionAuthoritative, setIsPinSelectionAuthoritative] = useState(true);

  // Debounced search query autocomplete for workout location selector
  useEffect(() => {
    if (searchQuery.trim().length < 3 || hasConfirmedSearchSelection) {
      setGoogleSuggestions([]);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const delay = setTimeout(async () => {
      setIsSearchingLocation(true);
      try {
        const res = await fetchGooglePlacesAutocomplete(searchQuery, sessionToken, controller.signal);
        if (active) {
          setGoogleSuggestions(res);
          setShowSearchDropdown(true);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') console.warn('Google autocomplete failed:', err);
      } finally {
        if (active) {
          setIsSearchingLocation(false);
        }
      }
    }, 350);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(delay);
    };
  }, [searchQuery, sessionToken, hasConfirmedSearchSelection]);
  const [etaText, setEtaText] = useState('~12 mins travel');
  const [distanceText, setDistanceText] = useState('3.2 km');
  const [isLocationOutsideCoverage, setIsLocationOutsideCoverage] = useState(false);

  // Trainer-First service area check (Step 3):
  // Area is available if ANY registered trainer operating base is within 5 km approx walking distance
  // (Haversine straight-line distance x 1.5).
  // Online/offline status is NOT checked here because this strictly evaluates geographical serviceability.
  // Stops early immediately on the first matching trainer (no extra loops). Trainer identity is never exposed.
  const isAreaCoveredByTrainer = useCallback((userLat: number, userLng: number): boolean => {
    // Database se fresh coaches uthao, na ki stale store se
    const freshCoaches = Database.getCoaches();
    const activeCoaches = freshCoaches.length > 0 ? freshCoaches : coaches;
    // Coaches not loaded yet = unknown, never falsely mark a real address as outside.
    if (!activeCoaches?.length) return true;
    return isAreaServedByAnyTrainer(userLat, userLng, activeCoaches);
  }, [coaches]);
  const [successBookingId, setSuccessBookingId] = useState(initialBookingId);

  useEffect(() => {
    if (step === 3) {
      // Har baar Step 3 pe aane par coaches aur addresses sync karo
      useCoachStore.getState().syncFromDB();
      useAddressStore.getState().syncFromDB();
    }
  }, [step]);

  // Re-check coverage once trainer bases finish loading/reload so a cold start
  // never leaves an in-area address stuck on "Outside Area".
  useEffect(() => {
    if (step !== 3 || !coaches.length) return;
    const addr = !isAddAddressModalVisible && selectedAddressId
      ? addresses.find(a => a.id === selectedAddressId)
      : undefined;
    const lat = addr ? addr.lat : activeCoords.lat;
    const lng = addr ? addr.lng : activeCoords.lng;
    if (!lat || !lng) return;
    setIsLocationOutsideCoverage(!isAreaServedByAnyTrainer(lat, lng, coaches));
  }, [coaches, step]);


  // Fallback to latest booking if step 7 (success) is mounted/refreshed without a specific bookingId
  useEffect(() => {
    if (step === 7 && !successBookingId) {
      const userBookings = bookings.filter(b => !user?.id || b.clientId === user?.id);
      const latest = userBookings[userBookings.length - 1] || bookings[bookings.length - 1];
      if (latest) {
        setSuccessBookingId(latest.id);
      }
    }
  }, [step, successBookingId, bookings, user?.id]);

  // Redesigned Step 3 location modal/flow states
  const [isAddAddressModalVisible, setIsAddAddressModalVisible] = useState(false);
  const [addAddressStep, setAddAddressStep] = useState<1 | 2>(1); // Stage 1 (Map/Search), Stage 2 (Details)
  const [placeId, setPlaceId] = useState('');
  const [resolvedPlaceName, setResolvedPlaceName] = useState('Selected Location');
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
  const [isMapConfirmed, setIsMapConfirmed] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const mapRef = useRef<MapView>(null);
  const reverseGeocodeTimerRef = useRef<any>(null);
  const geocodeRequestCounterRef = useRef(0);
  const isMountedRef = useRef(true);
  const autoTransitionTimerRef = useRef<any>(null);

  // New address form fields
  const [newHouseNo, setNewHouseNo] = useState('');
  const [newBuildingName, setNewBuildingName] = useState('');
  const [newFloor, setNewFloor] = useState('');
  const [newTower, setNewTower] = useState('');
  const [newLandmark, setNewLandmark] = useState('');
  const [newArrivalInstructions, setNewArrivalInstructions] = useState('');
  const [newAddressLabelType, setNewAddressLabelType] = useState<'Home' | 'Office' | 'Gym' | 'Custom'>('Home');
  const [newCustomLabel, setNewCustomLabel] = useState('');
  const [addressFormAttempted, setAddressFormAttempted] = useState(false);
  const [addressFieldTouched, setAddressFieldTouched] = useState<{ [key: string]: boolean }>({});

  const validateHouseNo = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return 'Flat / House number is mandatory';
    if (!/[a-zA-Z0-9]/.test(trimmed)) return 'Must contain valid letters or digits (e.g. 401, A-12)';
    if (trimmed.length > 30) return 'Must be 30 characters or less';
    return null;
  };

  const validateBuildingName = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return 'Building / Society name is mandatory';
    if (trimmed.length < 3) return 'Must be at least 3 characters';
    if (!/[a-zA-Z0-9]/.test(trimmed)) return 'Must contain a valid building or society name';
    if (trimmed.length > 80) return 'Must be 80 characters or less';
    return null;
  };

  const validateCustomLabel = (val: string, labelType: string) => {
    if (labelType !== 'Custom') return null;
    const trimmed = val.trim();
    if (!trimmed) return 'Custom label is mandatory';
    if (trimmed.length < 2) return 'Must be at least 2 characters (e.g. Studio, Villa)';
    if (!/[a-zA-Z0-9]/.test(trimmed)) return 'Must contain letters or numbers';
    if (trimmed.length > 20) return 'Must be 20 characters or less';
    return null;
  };

  const openAddressModal = async () => {
    // Prominently request permission FIRST before opening the map page
    try {
      const { status } = await requestForegroundLocationWithDisclosure(
        'VIRLA uses your location while the app is in use to detect your training address and match nearby trainers.'
      );
      if (status !== 'granted') {
        showLocationSettingsAlert(
          'Location Permission Required 📍',
          'Virla requires location access to pinpoint your doorstep workout address and check service availability. Please allow location access in Settings or enter your address manually.'
        );
        return;
      }
    } catch (err) {
      console.warn('[Booking] Location permission check error:', err);
      return;
    }

    // Coaches ko sync karo taaki fresh data mile
    useCoachStore.getState().syncFromDB();

    geocodeRequestCounterRef.current++;
    if (reverseGeocodeTimerRef.current) {
      clearTimeout(reverseGeocodeTimerRef.current);
    }
    setIsReverseGeocoding(false);

    setAddressFormAttempted(false);
    setAddressFieldTouched({});
    setNewHouseNo('');
    setNewBuildingName('');
    setNewFloor('');
    setNewLandmark('');
    setNewTower('');
    setNewAddressLabelType('Home');
    setNewCustomLabel('');
    setSearchQuery('');
    setPlaceId('');
    setResolvedPlaceName('Selected Location');
    setHasConfirmedSearchSelection(false);
    setIsPinSelectionAuthoritative(true);
    
    // Automatically fetch current GPS location so user starts at their current spot.
    // Fall back to a previously chosen point or the user's saved address — never to invented coordinates.
    const savedFallback = addresses.find((a) => a.isDefault && a.lat && a.lng) ?? addresses.find((a) => a.lat && a.lng);
    let lat = activeCoords.lat !== 0 ? activeCoords.lat : (savedFallback?.lat ?? 0);
    let lng = activeCoords.lng !== 0 ? activeCoords.lng : (savedFallback?.lng ?? 0);

    try {
      const loc = await getCurrentPositionWithTimeout();
      lat = loc.coords.latitude;
      lng = loc.coords.longitude;
      setGpsAccuracy(loc.coords.accuracy || null);
      reverseGeocodeCoords(lat, lng).then((res) => {
        setSearchQuery(res.address);
        setPlaceId(res.placeId || '');
        setResolvedPlaceName(res.name || 'Current Location');
      }).catch(() => {});
    } catch (locErr) {
      console.warn('[Booking] Initial GPS position fetch error:', locErr);
    }

    if (!lat || !lng) {
      Alert.alert('Location Required 📍', 'Aapki current location nahi mil saki. Search se apna address chunein ya location ON karke dobara try karein.');
      return;
    }

    setActiveCoords({ lat, lng });
    setIsLocationOutsideCoverage(!isAreaCoveredByTrainer(lat, lng));

    setTimeout(() => {
      mapRef.current?.animateToRegion({
        latitude: lat,
        longitude: lng,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      }, 300);
    }, 300);

    setAddAddressStep(1);
    setIsAddAddressModalVisible(true);
  };

  const handleSearchTextChange = (text: string) => {
    setSearchQuery(text);
    setHasConfirmedSearchSelection(false);
    setIsPinSelectionAuthoritative(false);
    setPlaceId('');
    if (text.trim().length < 3) {
      setGoogleSuggestions([]);
      setShowSearchDropdown(false);
    } else {
      setShowSearchDropdown(true);
    }
  };

  const formatISTDate = (date: Date): string => {
    const info = getISTDateInfo(date);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[info.month - 1]} ${info.day}, ${info.year}`;
  };

  // Date selection
  const [dateSelectionType, setDateSelectionType] = useState<'today' | 'tomorrow' | 'dayafter' | 'calendar'>('today');
  const [selectedDate, setSelectedDate] = useState(() => {
    const istNow = getCurrentServerTime();
    const info = getISTDateInfo(istNow);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[info.month - 1]} ${info.day}, ${info.year}`;
  });
  const [showCalendarPicker, setShowCalendarPicker] = useState(false);

  const getDefaultTimePeriod = () => {
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 21) return 'evening';
    return 'night';
  };
  const [timePeriod, setTimePeriod] = useState<'morning' | 'afternoon' | 'evening' | 'night'>(() => getDefaultTimePeriod());
  const [selectedTime, setSelectedTime] = useState('');

  // Matchmaker and reveal state
  const [matchDone, setMatchDone] = useState(false);
  const [matchedCoach, setMatchedCoach] = useState<any>(null);
  const [trainerNote, setTrainerNote] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);

  // Step 5: Health & Safety Questionnaire States
  const [workoutFrequency, setWorkoutFrequency] = useState<string>('3–4 days a week');
  const [injuriesOrPain, setInjuriesOrPain] = useState<string[]>(['No injuries or pain']);
  const [healthConditions, setHealthConditions] = useState<string[]>(['None']);
  const [doctorAdvice, setDoctorAdvice] = useState<string>('No');
  const [safetyNotes, setSafetyNotes] = useState<string>('');
  const [otherInjuryText, setOtherInjuryText] = useState<string>('');
  const [otherHealthText, setOtherHealthText] = useState<string>('');
  const [healthValidationErrors, setHealthValidationErrors] = useState<Record<string, string>>({});
  const [hasAttemptedSafetySubmit, setHasAttemptedSafetySubmit] = useState<boolean>(false);
  const [showHealthDetailsModal, setShowHealthDetailsModal] = useState<boolean>(false);

  // Reservation states (Phase 3.1)
  const [reservationId, setReservationId] = useState<string>('');
  const [reservationTimeLeft, setReservationTimeLeft] = useState<number>(0);
  const reservationTimeRef = useRef<number>(0);

  // Layout Animation
  const slideAnim = useSharedValue(0);
  const radarAnim = useSharedValue(0);

  // Synchronize database content on mount in case of direct deep link / refresh
  useEffect(() => {
    const initData = async () => {
      try {
        console.log('[BOOKING] Waiting for userStore hydration on mount...');
        // Wait for Zustand store to rehydrate from persistent storage
        while (!useUserStore.persist.hasHydrated()) {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }

        const user = useUserStore.getState().user;
        const isLoggedIn = useUserStore.getState().isLoggedIn;
        console.log('[BOOKING] userStore hydrated. isLoggedIn:', isLoggedIn, 'userId:', user?.id);

        if (isLoggedIn && user && user.id) {
          Database.setCurrentUserId(user.id);
        } else {
          console.warn('[BOOKING] User is not logged in or userId is missing on mount');
        }

        if (!Database.getIsLoaded()) {
          await Database.load();
        }

        if (isMountedRef.current) {
          useCoachStore.getState().syncFromDB();
          useAddressStore.getState().syncFromDB();
          console.log('[BOOKING] Database reloaded and stores synchronized.');
        }
      } catch (err) {
        console.warn('Direct store sync failed on mount:', err);
      }
    };
    initData();

    return () => {
      isMountedRef.current = false;
      if (autoTransitionTimerRef.current) {
        clearTimeout(autoTransitionTimerRef.current);
      }
      if (reverseGeocodeTimerRef.current) {
        clearTimeout(reverseGeocodeTimerRef.current);
      }
    };
  }, []);

  const parseTimeToMinutesHelper = (timeStr: string): number => {
    const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (!match) return 0;
    let hours = parseInt(match[1]);
    const minutes = parseInt(match[2]);
    const ampm = match[3].toUpperCase();
    if (ampm === 'PM' && hours < 12) hours += 12;
    if (ampm === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  };

  const getDevelopmentDiagnostics = () => {
    const targetCategory = selectedExperience ? (WORKOUT_CATEGORY_MAPPING[selectedExperience.id] || '') : '';
    const customerAddress = addresses.find(a => a.id === selectedAddressId);
    
    const candidates = coaches.length;
    let favFilter = 0;
    let onlineFilter = 0;
    let partnerFilter = 0;
    let workoutFilter = 0;
    let locationFilter = 0;
    let radiusFilter = 0;
    let workloadFilter = 0;

    if (!customerAddress || customerAddress.lat === undefined || customerAddress.lng === undefined || customerAddress.lat === null || customerAddress.lng === null) {
      return {
        candidates,
        favFilter,
        onlineFilter,
        partnerFilter,
        workoutFilter,
        locationFilter,
        radiusFilter,
        workloadFilter,
        customerLocationError: true
      };
    }

    const customerLat = customerAddress.lat;
    const customerLng = customerAddress.lng;

    for (const coach of coaches) {
      const isFavOk = (trainerPref !== 'favourite' || !selectedTrainerId || coach.id === selectedTrainerId);
      if (isFavOk) favFilter++;

      const isOnline = coach.preferences?.online !== false;
      if (isFavOk && isOnline) onlineFilter++;

      const isPartnerApproved = coach.verifiedBadge !== false;
      if (isFavOk && isOnline && isPartnerApproved) partnerFilter++;
      const assignments = Database.getWorkoutAssignments(coach.id);
      const isApproved = assignments.some(a => a.workoutCategory === targetCategory && a.status === 'APPROVED');
      const acceptsAll = assignments.some(a => a.workoutCategory === 'All Workouts' && a.status === 'APPROVED');
      const workoutApproved = acceptsAll || isApproved;
      if (isFavOk && isOnline && isPartnerApproved && workoutApproved) workoutFilter++;

      const locationStatus = coach.preferences?.operatingLocationStatus;
      const isLocationApproved = locationStatus === 'verified';
      if (isFavOk && isOnline && isPartnerApproved && workoutApproved && isLocationApproved) locationFilter++;

      const trainerLat = coach.preferences?.operatingLatitude;
      const trainerLng = coach.preferences?.operatingLongitude;
      const radiusLimit = trainerServiceRadiusKm(coach.preferences?.radiusKm);
      let distance = 999999;
      let insideRadius = false;
      if (trainerLat !== undefined && trainerLat !== null && trainerLng !== undefined && trainerLng !== null) {
        distance = calculateDistanceKm(trainerLat, trainerLng, customerLat, customerLng);
        insideRadius = distance <= radiusLimit;
      }
      if (isFavOk && isOnline && isPartnerApproved && workoutApproved && isLocationApproved && insideRadius) radiusFilter++;

      const activeCount = bookings.filter(b => 
        b.trainerId === coach.id && 
        normalizeDate(b.date) === normalizeDate(selectedDate) &&
        b.status === 'upcoming' &&
        (b.timelineStatus === 'booked' || b.timelineStatus === 'trainer_assigned' || b.timelineStatus === 'trainer_accepted' || b.timelineStatus === 'trainer_preparing' || b.timelineStatus === 'trainer_travelling' || b.timelineStatus === 'trainer_arrived' || b.timelineStatus === 'otp_verified' || b.timelineStatus === 'workout_started')
      ).length;
      const maxSessions = coach.preferences?.maxDailySessions || 5;
      const workloadOk = activeCount < maxSessions;
      if (isFavOk && isOnline && isPartnerApproved && workoutApproved && isLocationApproved && insideRadius && workloadOk) workloadFilter++;
    }

    return {
      candidates,
      favFilter,
      onlineFilter,
      partnerFilter,
      workoutFilter,
      locationFilter,
      radiusFilter,
      workloadFilter,
      customerLocationError: false
    };
  };

  const checkDateHasAvailableSlots = (dateStr: string): boolean => {
    if (!selectedExperience) return false;
    const targetCategory = WORKOUT_CATEGORY_MAPPING[selectedExperience.id] || '';
    if (!targetCategory) return false;

    const customerAddress = addresses.find(a => a.id === selectedAddressId);
    if (!customerAddress || customerAddress.lat === undefined || customerAddress.lng === undefined || customerAddress.lat === null || customerAddress.lng === null) {
      return false;
    }

    const customerLat = customerAddress.lat;
    const customerLng = customerAddress.lng;
    const normalizedDateStr = normalizeDate(dateStr);
    const dateParts = normalizedDateStr.split('-');
    const targetYear = parseInt(dateParts[0], 10);
    const targetMonth = parseInt(dateParts[1], 10) - 1;

    const monthlyDaySlots = generateMonthlySlots(targetMonth, targetYear);
    const defaultDaySlots = monthlyDaySlots.find(d => normalizeDate(d.date) === normalizedDateStr)?.slots || [];

    const now = getCurrentServerTime();
    const nowUtc = now.getTime();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istTime = new Date(nowUtc + istOffset);
    const istYear = istTime.getUTCFullYear();
    const istMonth = istTime.getUTCMonth() + 1;
    const istDay = istTime.getUTCDate();
    const istHours = istTime.getUTCHours();
    const istMinutes = istTime.getUTCMinutes();
    const istSeconds = istTime.getUTCSeconds();
    const nowIst = new Date(Date.UTC(istYear, istMonth - 1, istDay, istHours, istMinutes, istSeconds));

    for (const coach of coaches) {
      if (trainerPref === 'favourite' && selectedTrainerId && coach.id !== selectedTrainerId) {
        continue;
      }
      const isOnline = coach.preferences?.online !== false;
      const isPartnerApproved = coach.verifiedBadge !== false;
      if (!isOnline || !isPartnerApproved) continue;

      const assignments = Database.getWorkoutAssignments(coach.id);
      const isApproved = assignments.some(a => a.workoutCategory === targetCategory && a.status === 'APPROVED');
      const acceptsAll = assignments.some(a => a.workoutCategory === 'All Workouts' && a.status === 'APPROVED');
      if (!acceptsAll && !isApproved) continue;

      const locationStatus = coach.preferences?.operatingLocationStatus;
      const locationApproved = locationStatus === 'verified' || locationStatus === 'pending' || !locationStatus;
      if (!locationApproved) continue;

      const trainerGender = (coach.gender || '').toLowerCase();
      const genderValid = !trainerGender || trainerGender === 'male' || trainerGender === 'female';
      if (!genderValid) continue;

      let genderApproved = false;
      if (trainerPref === 'any') {
        genderApproved = true;
      } else if (trainerPref === 'male') {
        genderApproved = trainerGender === 'male';
      } else if (trainerPref === 'female') {
        genderApproved = trainerGender === 'female';
      } else if (trainerPref === 'favourite') {
        const clientPref = (Database.getProfile(user.id || '')?.trainerPreference || 'no_preference').toLowerCase();
        genderApproved = clientPref === 'male' ? trainerGender === 'male' : clientPref === 'female' ? trainerGender === 'female' : true;
      }
      if (!genderApproved) continue;

      const trainerLat = coach.preferences?.operatingLatitude;
      const trainerLng = coach.preferences?.operatingLongitude;
      const radiusLimit = trainerServiceRadiusKm(coach.preferences?.radiusKm);
      if (trainerLat !== undefined && trainerLat !== null && trainerLng !== undefined && trainerLng !== null) {
        const distance = calculateDistanceKm(trainerLat, trainerLng, customerLat, customerLng);
        if (distance > radiusLimit) continue;
      } else {
        continue;
      }

      const activeCount = bookings.filter(b => 
        b.trainerId === coach.id && 
        normalizeDate(b.date) === normalizedDateStr &&
        b.status === 'upcoming'
      ).length;
      const maxSessions = coach.preferences?.maxDailySessions || 5;
      if (activeCount >= maxSessions) continue;

      const overrides = coach.preferences?.availabilityOverrides || [];
      const dailySlots = defaultDaySlots.map(slot => {
        const override = overrides.find(o => 
          normalizeDate(o.date) === normalizedDateStr && 
          canonicalizeTimeRange(o.time) === canonicalizeTimeRange(slot.time)
        );
        const isAvailable = override ? override.isAvailable : true;
        const slotCategory = override?.category || '';
        return {
          ...slot,
          isAvailable,
          category: slotCategory
        };
      }).filter((s: any) => {
        if (!s.isAvailable) return false;
        const categoryMatch = !s.category || s.category === 'All Workouts' || s.category === 'ANY WORKOUT' || s.category === targetCategory;
        if (!categoryMatch) return false;

        const startPart = s.time.split('-')[0].trim();
        const match = startPart.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        if (match) {
          let hour = parseInt(match[1], 10);
          const minute = parseInt(match[2], 10);
          const ampm = match[3].toUpperCase();
          if (ampm === 'PM' && hour < 12) hour += 12;
          if (ampm === 'AM' && hour === 12) hour = 0;

          const slotStartIst = new Date(Date.UTC(targetYear, targetMonth, parseInt(dateParts[2], 10), hour, minute, 0));
          if (nowIst.getTime() > slotStartIst.getTime() - 15 * 60 * 1000) return false;
        }
        return true;
      });

      for (const slot of dailySlots) {
        const hasBooking = bookings.some(b => 
          b.trainerId === coach.id && 
          b.status === 'upcoming' && 
          normalizeDate(b.date) === normalizedDateStr && 
          canonicalizeTimeRange(b.time) === canonicalizeTimeRange(slot.time)
        );
        if (!hasBooking) return true; // Found at least 1 available slot on this date!
      }
    }
    return false;
  };

  const getDynamicAvailableSlots = (): any[] => {
    if (!selectedExperience) return [];
    const targetCategory = WORKOUT_CATEGORY_MAPPING[selectedExperience.id] || '';
    if (!targetCategory) return [];

    const customerAddress = addresses.find(a => a.id === selectedAddressId);
    if (!customerAddress || customerAddress.lat === undefined || customerAddress.lng === undefined || customerAddress.lat === null || customerAddress.lng === null) {
      console.log('CUSTOMER_LOCATION_ERROR: Customer booking address has no coordinates');
      return [];
    }

    const customerLat = customerAddress.lat;
    const customerLng = customerAddress.lng;

    const normalizedDateStr = normalizeDate(selectedDate);
    const dateParts = normalizedDateStr.split('-');
    const targetYear = parseInt(dateParts[0], 10);
    const targetMonth = parseInt(dateParts[1], 10) - 1; // 0-indexed month
    const targetDay = parseInt(dateParts[2], 10);
    const targetDateObj = new Date(targetYear, targetMonth, targetDay);

    const monthlyDaySlots = generateMonthlySlots(targetMonth, targetYear);
    const defaultDaySlots = monthlyDaySlots.find(d => normalizeDate(d.date) === normalizedDateStr)?.slots || [];

    const trainerPool = coaches.map(coach => {
      // 1. Account approved
      const isOnline = coach.preferences?.online !== false;
      const isPartnerApproved = coach.verifiedBadge !== false;
      const accountApproved = isOnline && isPartnerApproved;

      // 2. Workout approved
      const assignments = Database.getWorkoutAssignments(coach.id);
      const isApproved = assignments.some(a => a.workoutCategory === targetCategory && a.status === 'APPROVED');
      const acceptsAll = assignments.some(a => a.workoutCategory === 'All Workouts' && a.status === 'APPROVED');
      const workoutApproved = acceptsAll || isApproved;

      // 3. Location approved
      const locationStatus = coach.preferences?.operatingLocationStatus;
      const locationApproved = locationStatus === 'verified' || locationStatus === 'pending' || !locationStatus;

      // 3b. Gender approved (using canonical lowercase comparison)
      const trainerGender = (coach.gender || '').toLowerCase();
      const genderValid = !trainerGender || trainerGender === 'male' || trainerGender === 'female';
      
      let genderApproved = false;
      if (genderValid) {
        if (trainerPref === 'any') {
          genderApproved = true;
        } else if (trainerPref === 'male') {
          genderApproved = trainerGender === 'male';
        } else if (trainerPref === 'female') {
          genderApproved = trainerGender === 'female';
        } else if (trainerPref === 'favourite') {
          const clientPref = (Database.getProfile(user.id || '')?.trainerPreference || 'no_preference').toLowerCase();
          if (clientPref === 'male') {
            genderApproved = trainerGender === 'male';
          } else if (clientPref === 'female') {
            genderApproved = trainerGender === 'female';
          } else {
            genderApproved = true;
          }
        }
      }

      // 4. Radius eligible
      const trainerLat = coach.preferences?.operatingLatitude;
      const trainerLng = coach.preferences?.operatingLongitude;
      const radiusLimit = trainerServiceRadiusKm(coach.preferences?.radiusKm);
      let distance = 999999;
      let radiusEligible = false;
      if (trainerLat !== undefined && trainerLat !== null && trainerLng !== undefined && trainerLng !== null) {
        distance = calculateDistanceKm(trainerLat, trainerLng, customerLat, customerLng);
        radiusEligible = distance <= radiusLimit;
      }

      // 5. Workload OK
      const activeCount = bookings.filter(b => 
        b.trainerId === coach.id && 
        normalizeDate(b.date) === normalizedDateStr &&
        b.status === 'upcoming' &&
        (b.timelineStatus === 'booked' || b.timelineStatus === 'trainer_assigned' || b.timelineStatus === 'trainer_accepted' || b.timelineStatus === 'trainer_preparing' || b.timelineStatus === 'trainer_travelling' || b.timelineStatus === 'trainer_arrived' || b.timelineStatus === 'otp_verified' || b.timelineStatus === 'workout_started')
      ).length;
      const maxSessions = coach.preferences?.maxDailySessions || 5;
      const workloadOk = activeCount < maxSessions;

      // 6. Slots availability mapping
      const overrides = coach.preferences?.availabilityOverrides || [];
      
      // Get current time in IST (UTC+5:30)
      const now = getCurrentServerTime();
      const nowUtc = now.getTime();
      const istOffset = 5.5 * 60 * 60 * 1000;
      const istTime = new Date(nowUtc + istOffset);
      const istYear = istTime.getUTCFullYear();
      const istMonth = istTime.getUTCMonth() + 1;
      const istDay = istTime.getUTCDate();
      const istHours = istTime.getUTCHours();
      const istMinutes = istTime.getUTCMinutes();
      const istSeconds = istTime.getUTCSeconds();
      const nowIst = new Date(Date.UTC(istYear, istMonth - 1, istDay, istHours, istMinutes, istSeconds));

      const dailySlots = defaultDaySlots.map(slot => {
        const override = overrides.find(o => 
          normalizeDate(o.date) === normalizedDateStr && 
          canonicalizeTimeRange(o.time) === canonicalizeTimeRange(slot.time)
        );
        const isAvailable = override ? override.isAvailable : true;
        const slotCategory = override?.category || '';
        return {
          ...slot,
          isAvailable,
          category: slotCategory
        };
      }).filter((s: any) => {
        if (!s.isAvailable) return false;

        const categoryMatch = !s.category || s.category === 'All Workouts' || s.category === 'ANY WORKOUT' || s.category === targetCategory;
        if (!categoryMatch) return false;

        // Apply universal 15-minute slot visibility rule
        const startPart = s.time.split('-')[0].trim(); // e.g. "07:00 PM"
        const match = startPart.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        if (match) {
          let hour = parseInt(match[1], 10);
          const minute = parseInt(match[2], 10);
          const ampm = match[3].toUpperCase();
          if (ampm === 'PM' && hour < 12) hour += 12;
          if (ampm === 'AM' && hour === 12) hour = 0;

          const dateParts = normalizedDateStr.split('-');
          const slotYear = parseInt(dateParts[0], 10);
          const slotMonth = parseInt(dateParts[1], 10);
          const slotDay = parseInt(dateParts[2], 10);

          const slotStartIst = new Date(Date.UTC(slotYear, slotMonth - 1, slotDay, hour, minute, 0));
          const visibilityStartMs = slotStartIst.getTime() - 15 * 60 * 1000;

          if (nowIst.getTime() > visibilityStartMs) {
            return false; // Hide slot if after T-15 minutes
          }
        }
        return true;
      });

      let hasAvailableSlot = false;
      for (const slot of dailySlots) {
        const hasBooking = bookings.some(b => 
          b.trainerId === coach.id && 
          b.status === 'upcoming' && 
          normalizeDate(b.date) === normalizedDateStr && 
          canonicalizeTimeRange(b.time) === canonicalizeTimeRange(slot.time)
        );
        const targetMinutes = parseTimeToMinutesHelper(slot.time);
        const hasBufferConflict = bookings.some(b => {
          if (b.trainerId !== coach.id || b.status !== 'upcoming' || normalizeDate(b.date) !== normalizedDateStr) return false;
          const bMinutes = parseTimeToMinutesHelper(b.time);
          const diff = Math.abs(bMinutes - targetMinutes);
          const duration = b.durationMinutes || 60;
          return diff < (duration + 30);
        });
        const slotReservations = Database.schema.slot_reservations || [];
        const isReserved = slotReservations.some(r => 
          r.trainer_id === coach.id && 
          normalizeDate(r.slot_date) === normalizedDateStr && 
          canonicalizeTimeRange(r.slot_time) === canonicalizeTimeRange(slot.time) && 
          r.client_id !== user.id
        );
        if (!hasBooking && !hasBufferConflict && !isReserved) {
          hasAvailableSlot = true;
        }
      }
      const slotEligible = hasAvailableSlot;

      // 7. Favoring/Explicit selection checks
      const isFavOk = (trainerPref !== 'favourite' || !selectedTrainerId || coach.id === selectedTrainerId);

      // Final Eligibility
      const coachEligible = isFavOk && accountApproved && workoutApproved && locationApproved && radiusEligible && workloadOk && genderApproved && genderValid;
      const finalEligible = coachEligible && slotEligible;

      // 8. Exclusion reasons list
      const exclusionReasons: string[] = [];
      if (!genderValid) exclusionReasons.push('INVALID_GENDER');
      if (genderValid && !genderApproved) exclusionReasons.push('GENDER_MISMATCH');
      if (trainerPref === 'favourite' && selectedTrainerId && coach.id !== selectedTrainerId) exclusionReasons.push('NOT_SELECTED_FAVOURITE_TRAINER');
      if (!isOnline) exclusionReasons.push('TRAINER_OFFLINE');
      if (!isPartnerApproved) exclusionReasons.push('TRAINER_NOT_VERIFIED');
      if (!workoutApproved) exclusionReasons.push('WORKOUT_NOT_APPROVED');
      if (!locationApproved) exclusionReasons.push('TRAINER_LOCATION_NOT_VERIFIED');
      if (trainerLat === undefined || trainerLat === null || trainerLng === undefined || trainerLng === null) {
        exclusionReasons.push('TRAINER_LOCATION_MISSING');
      } else if (!radiusEligible) {
        exclusionReasons.push('OUTSIDE_SERVICE_RADIUS');
      }
      if (!workloadOk) exclusionReasons.push('DAILY_LIMIT');
      if (coachEligible && !slotEligible) exclusionReasons.push('NO_AVAILABLE_SLOTS');

      return {
        id: coach.id,
        name: coach.name,
        isRealBackendTrainer: !coach.id.startsWith('c-'),
        accountApproved,
        workoutApproved,
        locationApproved,
        radiusEligible,
        slotEligible,
        finalEligible,
        exclusionReasons
      };
    });

    const finalEligibleTrainers = trainerPool.filter(t => t.finalEligible);

    console.log('TRAINER_MATCH_DEBUG', JSON.stringify({
      databaseSource: Database.loadSource === 'supabase' ? 'REMOTE_SUPABASE' : 'LOCAL_FALLBACK',
      databaseTrainerCount: coaches.length,
      trainerPool,
      finalEligibleTrainerCount: finalEligibleTrainers.length,
      finalEligibleTrainerIds: finalEligibleTrainers.map(t => t.id),
      finalEligibleTrainerNames: finalEligibleTrainers.map(t => t.name)
    }, null, 2));

    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.log('\n================ TRAINER MATCHING DIAGNOSTICS ================');
      trainerPool.forEach(tp => {
        const coachObj = coaches.find(c => c.id === tp.id);
        if (!coachObj) return;

        const trainerGender = (coachObj.gender || '').toLowerCase();
        const genderValid = trainerGender === 'male' || trainerGender === 'female';
        
        let genderApproved = false;
        if (genderValid) {
          if (trainerPref === 'any') {
            genderApproved = true;
          } else if (trainerPref === 'male') {
            genderApproved = trainerGender === 'male';
          } else if (trainerPref === 'female') {
            genderApproved = trainerGender === 'female';
          } else if (trainerPref === 'favourite') {
            const clientPref = (Database.getProfile(user.id || '')?.trainerPreference || 'no_preference').toLowerCase();
            if (clientPref === 'male') {
              genderApproved = trainerGender === 'male';
            } else if (clientPref === 'female') {
              genderApproved = trainerGender === 'female';
            } else {
              genderApproved = true;
            }
          }
        }

        const isOnline = coachObj.preferences?.online !== false;
        const isPartnerApproved = coachObj.verifiedBadge !== false;
        
        const assignments = Database.getWorkoutAssignments(coachObj.id);
        const isApproved = assignments.some(a => a.workoutCategory === targetCategory && a.status === 'APPROVED');
        const acceptsAll = assignments.some(a => a.workoutCategory === 'All Workouts' && a.status === 'APPROVED');
        const workoutApproved = acceptsAll || isApproved;

        const locationStatus = coachObj.preferences?.operatingLocationStatus;
        const locationApproved = locationStatus === 'verified';

        const trainerLat = coachObj.preferences?.operatingLatitude;
        const trainerLng = coachObj.preferences?.operatingLongitude;
        const radiusLimit = trainerServiceRadiusKm(coachObj.preferences?.radiusKm);
        let distance = 999999;
        let radiusEligible = false;
        if (trainerLat !== undefined && trainerLat !== null && trainerLng !== undefined && trainerLng !== null) {
          distance = calculateDistanceKm(trainerLat, trainerLng, customerLat, customerLng);
          radiusEligible = distance <= radiusLimit;
        }

        const activeCount = bookings.filter(b => 
          b.trainerId === coachObj.id && 
          normalizeDate(b.date) === normalizedDateStr &&
          b.status === 'upcoming'
        ).length;
        const maxSessions = coachObj.preferences?.maxDailySessions || 5;
        const workloadOk = activeCount < maxSessions;

        // Evaluate failed steps
        let firstFailedStep = '';
        if (!isOnline) firstFailedStep = 'Step 2: Trainer is offline';
        else if (!isPartnerApproved) firstFailedStep = 'Step 3: Trainer is not verified';
        else if (!genderValid) firstFailedStep = 'Step 4: Invalid/missing trainer gender in database';
        else if (!genderApproved) firstFailedStep = `Step 5: Trainer gender (${trainerGender}) does not match client preference (${trainerPref})`;
        else if (!workoutApproved) firstFailedStep = `Step 6: Trainer is not approved for category "${targetCategory}"`;
        else if (!locationApproved) firstFailedStep = `Step 12: Trainer operating location verification status is "${locationStatus}"`;
        else if (trainerLat === undefined || trainerLng === undefined) firstFailedStep = 'Step 12: Trainer has no operating coordinates configured';
        else if (!radiusEligible) firstFailedStep = `Step 11: Trainer is outside service radius (Distance: ${distance === 999999 ? 'N/A' : distance.toFixed(1) + ' km'}, Limit: ${radiusLimit} km)`;
        else if (!workloadOk) firstFailedStep = `Step 10: Maximum daily session limit reached (${activeCount}/${maxSessions})`;
        else if (!tp.slotEligible) firstFailedStep = 'Step 8: No time slots available on this date';

        console.log(`TRAINER MATCHING DIAGNOSTIC\n\n` +
          `Trainer: ${coachObj.name}\n` +
          `Trainer ID: ${coachObj.id}\n\n` +
          `Gender:\n` +
          `  Database gender: ${coachObj.gender || 'null'}\n` +
          `  Mapped gender: ${trainerGender}\n` +
          `  Gender valid: ${genderValid ? 'PASS' : 'FAIL'}\n` +
          `  Gender preference match: ${genderApproved ? 'PASS' : 'FAIL'}\n\n` +
          `Status:\n` +
          `  Trainer active: ${isOnline ? 'PASS' : 'FAIL'}\n` +
          `  Trainer verified: ${isPartnerApproved ? 'PASS' : 'FAIL'}\n\n` +
          `Workout:\n` +
          `  Requested workout: ${selectedExperience?.title || 'None'} (Category: ${targetCategory})\n` +
          `  Trainer workout approved: ${workoutApproved ? 'PASS' : 'FAIL'}\n\n` +
          `Date:\n` +
          `  Requested date: ${selectedDate} (${normalizedDateStr})\n` +
          `  Trainer available that date: PASS (no overrides blocking the day)\n\n` +
          `Location:\n` +
          `  Client location coordinates: ${customerLat}, ${customerLng}\n` +
          `  Trainer operating location coordinates: ${trainerLat || 'null'}, ${trainerLng || 'null'}\n` +
          `  Service radius limit: ${radiusLimit} km\n` +
          `  Distance calculated: ${distance === 999999 ? 'N/A' : distance.toFixed(2) + ' km'}\n` +
          `  Radius eligibility: ${radiusEligible ? 'PASS' : 'FAIL'}\n\n` +
          `Final:\n` +
          `  ELIGIBLE: ${tp.finalEligible ? 'YES' : 'NO'}\n` +
          (tp.finalEligible ? '' : `  REJECTION REASON: ${firstFailedStep}\n`)
        );
      });
      console.log('==============================================================\n');
    }

    // Construct slot mapping
    const aggregatedSlotsMap: Record<string, { slot: any; trainers: typeof coaches }> = {};
    const eligibleCoachesList = coaches.filter(c => {
      const matchStatus = trainerPool.find(tp => tp.id === c.id);
      return matchStatus ? matchStatus.finalEligible : false;
    });

    for (const coach of eligibleCoachesList) {
      const overrides = coach.preferences?.availabilityOverrides || [];
      const dailySlots = defaultDaySlots.map(slot => {
        const override = overrides.find(o => 
          normalizeDate(o.date) === normalizedDateStr && 
          canonicalizeTimeRange(o.time) === canonicalizeTimeRange(slot.time)
        );
        const isAvailable = override ? override.isAvailable : true;
        const slotCategory = override?.category || '';
        return {
          ...slot,
          isAvailable,
          category: slotCategory
        };
      }).filter((s: any) => 
        s.isAvailable && 
        (!s.category || s.category === 'All Workouts' || s.category === 'ANY WORKOUT' || s.category === targetCategory)
      );

      for (const slot of dailySlots) {
        const hasBooking = bookings.some(b => 
          b.trainerId === coach.id && 
          b.status === 'upcoming' && 
          normalizeDate(b.date) === normalizedDateStr && 
          canonicalizeTimeRange(b.time) === canonicalizeTimeRange(slot.time)
        );
        const targetMinutes = parseTimeToMinutesHelper(slot.time);
        const hasBufferConflict = bookings.some(b => {
          if (b.trainerId !== coach.id || b.status !== 'upcoming' || normalizeDate(b.date) !== normalizedDateStr) return false;
          const bMinutes = parseTimeToMinutesHelper(b.time);
          const diff = Math.abs(bMinutes - targetMinutes);
          const duration = b.durationMinutes || 60;
          return diff < (duration + 30);
        });
        const slotReservations = Database.schema.slot_reservations || [];
        const isReserved = slotReservations.some(r => 
          r.trainer_id === coach.id && 
          normalizeDate(r.slot_date) === normalizedDateStr && 
          canonicalizeTimeRange(r.slot_time) === canonicalizeTimeRange(slot.time) && 
          r.client_id !== user.id
        );

        if (!hasBooking && !hasBufferConflict && !isReserved) {
          if (!aggregatedSlotsMap[slot.time]) {
            aggregatedSlotsMap[slot.time] = { slot, trainers: [] };
          }
          aggregatedSlotsMap[slot.time].trainers.push(coach);
        }
      }
    }

    return Object.keys(aggregatedSlotsMap).map(time => {
      const { slot, trainers } = aggregatedSlotsMap[time];
      return {
        time,
        tag: slot.isPrime ? 'Prime Time' : '',
        isPrime: slot.isPrime,
        trainers: trainers.map(t => t.id)
      };
    });
  };

  const handleSelectGoogleSuggestion = async (suggestion: AutocompleteSuggestion) => {
    setIsSearchingLocation(true);
    setGoogleSuggestions([]);
    setShowSearchDropdown(false);
    try {
      const details = await fetchGooglePlaceDetails(suggestion.placeId);
      if (!isValidServiceCoord(details.latitude, details.longitude)) {
        throw new Error('Is address ke sahi coordinates nahi mile. Map se pin karein.');
      }
      
      // Increment request counter and clear timers to prevent map pan geocodes from overwriting
      geocodeRequestCounterRef.current++;
      if (reverseGeocodeTimerRef.current) {
        clearTimeout(reverseGeocodeTimerRef.current);
      }
      setIsReverseGeocoding(false);

      setActiveCoords({ lat: details.latitude, lng: details.longitude });
      setSearchQuery(details.address);
      setPlaceId(suggestion.placeId || '');
      setHasConfirmedSearchSelection(true);
      setIsPinSelectionAuthoritative(false);
      
      let finalBuildingName = details.placeName || splitAddress(details.address).main;
      const isGenericName = !finalBuildingName || 
                            finalBuildingName === 'Selected Location' ||
                            /^\d/.test(finalBuildingName) ||
                            finalBuildingName.includes('°') ||
                            ['andheri west', 'mumbai suburban', 'mumbai', 'maharashtra', 'juhu', 'bandra west', 'bandra', 'colaba', 'powai'].includes(finalBuildingName.toLowerCase()) ||
                            /\b(road|rd|lane|nagar|gali|marg|street|st)\b/i.test(finalBuildingName);
      
      if (isGenericName) {
        const resolved = await resolveExactLocation(details.latitude, details.longitude, details.address, undefined);
        finalBuildingName = resolved.buildingName;
      }
      
      setResolvedPlaceName(finalBuildingName);
      setIsMapConfirmed(false);
      setGpsAccuracy(null);
      
      setIsLocationOutsideCoverage(!isAreaCoveredByTrainer(details.latitude, details.longitude));

      // Animate map to coordinates
      mapRef.current?.animateToRegion({
        latitude: details.latitude,
        longitude: details.longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005
      }, 800);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load details.');
    } finally {
      setIsSearchingLocation(false);
    }
  };

  const handleUseCurrentGps = async () => {
    setIsSearchingLocation(true);
    try {
      const { status } = await requestForegroundLocationWithDisclosure(
        'VIRLA uses your location while the app is in use to detect your training address and match nearby trainers.'
      );
      if (status !== 'granted') {
        showLocationSettingsAlert(
          'Location Permission Needed',
          'Allow location access for Virla in Settings to use your current location, or enter your address manually.'
        );
        return;
      }
      
      const loc = await getCurrentPositionWithTimeout();
      const { latitude, longitude, accuracy } = loc.coords;
      setGpsAccuracy(accuracy || null);

      const res = await reverseGeocodeCoords(latitude, longitude);

      // Increment request counter and clear timers to prevent map pan geocodes from overwriting
      geocodeRequestCounterRef.current++;
      if (reverseGeocodeTimerRef.current) {
        clearTimeout(reverseGeocodeTimerRef.current);
      }
      setIsReverseGeocoding(false);

      setActiveCoords({ lat: latitude, lng: longitude });
      setSearchQuery(res.address);
      setPlaceId(res.placeId || '');
      setHasConfirmedSearchSelection(false);
      setIsPinSelectionAuthoritative(true);
      
      const resolved = await resolveExactLocation(latitude, longitude, res.address, res.results);
      setResolvedPlaceName(resolved.buildingName);
      setIsMapConfirmed(false);
      
      setIsLocationOutsideCoverage(!isAreaCoveredByTrainer(latitude, longitude));

      // Animate map to current location coordinates
      mapRef.current?.animateToRegion({
        latitude,
        longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005
      }, 800);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to resolve current location.');
    } finally {
      setIsSearchingLocation(false);
    }
  };

  const handleSelectSlot = useCallback((slotTime: string, eligibleTrainerIds: string[]) => {
    setSelectedTime(slotTime);
    const tempBooking = {
      id: 'temp-id',
      workoutTitle: (() => {
        switch (selectedExperience?.id) {
          case 'exp-pilates': return 'Pilates';
          case 'exp-strength': return 'Strength Training';
          case 'exp-flow': return 'Yoga & Mobility';
          case 'exp-rhythm': return 'Dance Fitness';
          case 'exp-reset': return 'Stretch & Recovery';
          case 'exp-combat': return 'Boxing Fitness';
          case 'exp-aerial': return 'Aerial Yoga';
          default: return selectedExperience?.title || 'Pilates';
        }
      })(),
      date: selectedDate,
      time: slotTime,
      address: (() => {
        const addr = addresses.find(a => a.id === selectedAddressId);
        if (!addr) return 'Selected Location';
        const jsonPayload = {
          addressLine: addr.addressLine || '',
          lat: addr.lat,
          lng: addr.lng,
          place_id: addr.placeId || '',
          buildingName: addr.building || '',
          flatNumber: addr.apartment || '',
          floor: addr.floor || '',
          landmark: addr.landmark || '',
          arrivalInstructions: addr.notes || ''
        };
        return JSON.stringify(jsonPayload);
      })(),
      timelineStatus: 'booked' as const,
      status: 'upcoming' as const,
      createdAt: Date.now()
    };
    if (trainerPref === 'favourite' && selectedTrainerId) {
      const fav = coaches.find(c => c.id === selectedTrainerId);
      if (fav && eligibleTrainerIds.includes(fav.id)) {
        setMatchedCoach(fav);
        return;
      }
    }
    const rated = AssignmentEngine.rankTrainers(tempBooking as any);
    const matched = rated.find(rt => eligibleTrainerIds.includes(rt.coach.id));
    if (matched) {
      setMatchedCoach(matched.coach);
    } else {
      const coach = coaches.find(c => eligibleTrainerIds.includes(c.id));
      if (coach) setMatchedCoach(coach);
    }
  }, [selectedExperience, selectedDate, addresses, selectedAddressId, coaches]);

  const handleReleaseReservation = async () => {
    if (reservationId) {
      await Database.releaseSlot(reservationId);
      setReservationId('');
      setReservationTimeLeft(0);
    }
  };

  useEffect(() => {
    reservationTimeRef.current = reservationTimeLeft;
  }, [reservationTimeLeft]);

  useEffect(() => {
    if (!reservationId) return;
    const timer = setInterval(() => {
      const next = Math.max(0, reservationTimeRef.current - 1);
      reservationTimeRef.current = next;
      setReservationTimeLeft(next);
      if (next === 0) {
        clearInterval(timer);
        handleReleaseReservation();
        Alert.alert('Reservation Expired ⚠️', 'Your temporary slot holding time has expired. Please re-select the slot.');
        setStep(4);
      }
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reservationId]);

  useEffect(() => {
    return () => {
      if (reservationId) {
        Database.releaseSlot(reservationId);
      }
    };
  }, [reservationId]);

  // Initial workout matching logic for Sprint 3 compatibility
  useEffect(() => {
    const searchString = [initialWorkoutId, initialWorkoutType, initialWorkoutName]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (searchString) {
      let matchedExp = EXPERIENCES[0];
      if (
        searchString.includes('aerial') ||
        searchString.includes('hammock') ||
        searchString.includes('w-aerial')
      ) {
        matchedExp = EXPERIENCES[5];
      } else if (
        searchString.includes('yoga') || 
        searchString.includes('flow') || 
        searchString.includes('pilates') || 
        searchString.includes('mind & body') || 
        searchString.includes('w-2') || 
        searchString.includes('w-3')
      ) {
        matchedExp = EXPERIENCES[1];
      } else if (
        searchString.includes('dance') || 
        searchString.includes('rhythm') || 
        searchString.includes('cardio') || 
        searchString.includes('w-4')
      ) {
        matchedExp = EXPERIENCES[2];
      } else if (
        searchString.includes('stretch') || 
        searchString.includes('recovery') || 
        searchString.includes('reset') || 
        searchString.includes('mobility') || 
        searchString.includes('w-5')
      ) {
        matchedExp = EXPERIENCES[3];
      } else if (
        searchString.includes('boxing') || 
        searchString.includes('combat') || 
        searchString.includes('kickboxing') || 
        searchString.includes('w-8')
      ) {
        matchedExp = EXPERIENCES[4];
      }
      setSelectedExperience(matchedExp);
    }
  }, [initialWorkoutId, initialWorkoutType, initialWorkoutName]);

  useEffect(() => {

    if (step === 3 && selectedAddressId) {
      const addr = addresses.find(a => a.id === selectedAddressId);
      if (addr) {
        if (addr.lat !== undefined && addr.lng !== undefined && addr.lat !== 0 && addr.lng !== 0) {
          setActiveCoords({ lat: addr.lat, lng: addr.lng });
          setIsLocationOutsideCoverage(!isAreaCoveredByTrainer(addr.lat, addr.lng));
        } else {
          // No coordinates saved for this address: trainer coverage cannot be verified
          setIsLocationOutsideCoverage(true);
        }
      }
    }
  }, [selectedAddressId, step, addresses, isAreaCoveredByTrainer]);

  const [isLoadingAvailability, setIsLoadingAvailability] = useState(false);
  const availabilityLoadedRef = useRef(false);

  const loadAvailabilityForSelectedDate = useCallback(async (dateStr: string, forceReload = false) => {
    // Only hit DB reload if not already loaded or explicitly forced
    if (availabilityLoadedRef.current && !forceReload) {
      return;
    }
    setIsLoadingAvailability(true);
    try {
      console.log(`[AVAILABILITY] Loading availability for date: ${dateStr}`);
      await Database.reload();
      useCoachStore.getState().syncFromDB();
      useBookingStore.getState().syncFromDB();
      useAddressStore.getState().syncFromDB();
      availabilityLoadedRef.current = true;
    } catch (err) {
      console.warn('Failed to reload database for availability:', err);
    } finally {
      setIsLoadingAvailability(false);
    }
  }, []);

  // Pulse animation for radar scanning map
  useEffect(() => {
    if (step !== 3) return;
    radarAnim.value = 0;
    radarAnim.value = withRepeat(withTiming(1, { duration: 3000 }), -1, false);
    return () => {
      cancelAnimation(radarAnim);
      radarAnim.value = 0;
    };
  }, [step, radarAnim]);

  // Step transitions
  const triggerTransition = (nextStep: number) => {
    if (!isMountedRef.current) return;
    if (autoTransitionTimerRef.current) {
      clearTimeout(autoTransitionTimerRef.current);
      autoTransitionTimerRef.current = null;
    }

    slideAnim.value = withSequence(
      withTiming(-10, { duration: 120 }),
      withTiming(10, { duration: 0 }),
      withTiming(0, { duration: 180 })
    );
    
    if (nextStep === 6) {
      const activeCoach = matchedCoach || coaches[0];
      if (activeCoach) {
        Database.reserveSlot(user.id, activeCoach.id, selectedDate, selectedTime).then(resId => {
          if (!isMountedRef.current) return;
          if (resId) {
            setReservationId(resId);
            setReservationTimeLeft(300); // 5 mins countdown
            setStep(6);
          } else {
            Alert.alert('Slot Unavailable ⚠️', 'That slot has just been reserved by another user. Please choose another time.');
            setStep(4);
          }
        }).catch(() => {
          if (isMountedRef.current) {
            setStep(4);
          }
        });
        return;
      }
    }

    if (isMountedRef.current) {
      setStep(nextStep);
    }
  };

  const hasActiveSession = bookings.some(b =>
    (!user?.id || b.clientId === user?.id) &&
    b.status === 'upcoming' &&
    !!b.timelineStatus &&
    ['trainer_travelling', 'trainer_arrived', 'otp_verified', 'workout_started'].includes(b.timelineStatus)
  );

  const handleNext = () => {
    if (hasActiveSession && step <= 4) return;
    if (step === 1 && !selectedExperience) {
      Alert.alert('Selection Required', 'Please select a training experience.');
      return;
    }
    if (step === 2 && trainerPref === 'favourite' && !selectedTrainerId) {
      const favouritesExist = coaches.some(c => c.isFavourite);
      if (favouritesExist) {
        Alert.alert('Selection Required', 'Please select one of your favorite coaches.');
        return;
      }
      // If none exist, they are stuck, let them change preference
      Alert.alert('Preference Required', 'Please choose another trainer preference.');
      return;
    }
    if (step === 2 && user.id && trainerPref !== 'favourite') {
      const dbPref = trainerPref === 'any' ? 'no_preference' : trainerPref;
      Database.updateProfile(user.id, { trainerPreference: dbPref });
    }
    if (step === 3) {
      if (!selectedAddressId) {
        Alert.alert('Location Required', 'Please choose a training address.');
        return;
      }
      if (isLocationOutsideCoverage) {
        Alert.alert('Outside Coverage', 'The selected address lies outside the VIRLA active fitness coverage zone.');
        return;
      }
      // Navigate to step 4 (Select Date & Time) with Today selected by default
      setDateSelectionType('today');
      setShowCalendarPicker(false);
      const istNow = getCurrentServerTime();
      const info = getISTDateInfo(istNow);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const formatted = `${months[info.month - 1]} ${info.day}, ${info.year}`;
      setSelectedDate(formatted);
      setSelectedTime('');
      triggerTransition(4);
      loadAvailabilityForSelectedDate(formatted);
      return;
    }
    if (step === 4) {
      if (!selectedDate) {
        Alert.alert('Date Required', 'Please select a date.');
        return;
      }
      if (!selectedTime) {
        Alert.alert('Time Required', 'Please select an available time slot.');
        return;
      }
      finalizeMatch();
      triggerTransition(5);
      return;
    }
    if (step === 5) {
      setHasAttemptedSafetySubmit(true);
      const errors: Record<string, string> = {};
      if (!workoutFrequency) {
        errors.workoutFrequency = 'Please select how often you work out.';
      }
      if (!injuriesOrPain || injuriesOrPain.length === 0) {
        errors.injuriesOrPain = 'Please select at least one option.';
      } else if (injuriesOrPain.includes('Other injury or pain') && !otherInjuryText.trim()) {
        errors.otherInjury = 'Please specify your injury or pain details.';
      }
      if (!healthConditions || healthConditions.length === 0) {
        errors.healthConditions = 'Please select at least one health option.';
      } else if (healthConditions.includes('Other health condition') && !otherHealthText.trim()) {
        errors.otherHealth = 'Please specify your health condition details.';
      }
      if (!doctorAdvice) {
        errors.doctorAdvice = 'Please select an option regarding doctor advice.';
      }
      if (safetyNotes && safetyNotes.length > 250) {
        errors.safetyNotes = 'Safety notes cannot exceed 250 characters.';
      }

      setHealthValidationErrors(errors);
      if (Object.keys(errors).length > 0) {
        Alert.alert('Incomplete Information ⚠️', 'Please answer all required health & safety questions marked below.');
        return;
      }

      triggerTransition(6);
      return;
    }
    triggerTransition(step + 1);
  };

  const handleBack = () => {
    if (autoTransitionTimerRef.current) {
      clearTimeout(autoTransitionTimerRef.current);
      autoTransitionTimerRef.current = null;
    }

    if (step === 6) {
      handleReleaseReservation();
    }
    if (step > 1) {
      triggerTransition(step - 1);
    } else {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)');
      }
    }
  };

  const finalizeMatch = () => {
    // Check favourite trainer mismatch conflict if applicable
    if (trainerPref === 'favourite' && selectedTrainerId) {
      const fav = coaches.find(c => c.id === selectedTrainerId);
      if (fav) {
        const favGender = (fav.gender || '').toLowerCase();
        const clientPref = (Database.getProfile(user.id || '')?.trainerPreference || 'no_preference').toLowerCase();
        
        if ((clientPref === 'male' && favGender !== 'male') || (clientPref === 'female' && favGender !== 'female')) {
          Alert.alert(
            'Preference Mismatch ⚠️',
            'Your selected Trainer does not match your Trainer preference. Please choose another Trainer or update your preference.',
            [{ text: 'OK', onPress: () => setStep(2) }]
          );
          setMatchedCoach(undefined as any);
          setMatchDone(false);
          return;
        }
      }
    }

    // Select coach based on preference and workout specialty
    let pool = coaches;

    // Filter by gender if requested
    if (trainerPref === 'female') {
      pool = pool.filter(c => (c.gender || '').toLowerCase() === 'female');
    } else if (trainerPref === 'male') {
      pool = pool.filter(c => (c.gender || '').toLowerCase() === 'male');
    } else if (trainerPref === 'favourite') {
      const clientPref = (Database.getProfile(user.id || '')?.trainerPreference || 'no_preference').toLowerCase();
      if (clientPref === 'male') {
        pool = pool.filter(c => (c.gender || '').toLowerCase() === 'male');
      } else if (clientPref === 'female') {
        pool = pool.filter(c => (c.gender || '').toLowerCase() === 'female');
      }
    }

    // Filter by specialty if applicable
    let specFilter = 'Strength';
    if (selectedExperience?.id === 'exp-pilates') specFilter = 'Pilates';
    if (selectedExperience?.id === 'exp-flow') specFilter = 'Yoga';
    if (selectedExperience?.id === 'exp-rhythm') specFilter = 'Dance';
    if (selectedExperience?.id === 'exp-reset') specFilter = 'Mobility';
    if (selectedExperience?.id === 'exp-combat') specFilter = 'Boxing';
    if (selectedExperience?.id === 'exp-aerial') specFilter = 'Aerial Yoga';

    let specialtyPool = pool.filter(c => c.specialty.includes(specFilter) || c.workoutSpecialties?.some(s => s.includes(specFilter)));
    if (specialtyPool.length === 0) {
      if (selectedExperience?.id === 'exp-aerial') {
        Alert.alert('No Trainers Available ⚠️', 'No certified Aerial Yoga trainers are currently available in your area.');
        setStep(2);
        setMatchedCoach(undefined as any);
        setMatchDone(false);
        return;
      }
      specialtyPool = pool;
    }

    // Pick specific coach
    let finalCoach = specialtyPool[0];
    if (trainerPref === 'favourite' && selectedTrainerId) {
      const fav = coaches.find(c => c.id === selectedTrainerId);
      if (fav) finalCoach = fav;
    }

    // Fallback if somehow undefined
    if (!finalCoach) finalCoach = coaches[0];

    setMatchedCoach(finalCoach);
    setMatchDone(true);
  };

  // Legacy add address handler removed in favor of Step 3 Redesign Add Address wizard modal

  const handleConfirmBooking = () => {
    if (isConfirming) return;
    setIsConfirming(true);

    const targetAddress = (() => {
      const addr = addresses.find(a => a.id === selectedAddressId);
      if (!addr) return 'Selected Location';
      const jsonPayload = {
        addressLine: addr.addressLine || '',
        lat: addr.lat,
        lng: addr.lng,
        place_id: addr.placeId || '',
        buildingName: addr.building || '',
        flatNumber: addr.apartment || '',
        floor: addr.floor || '',
        landmark: addr.landmark || '',
        arrivalInstructions: addr.notes || ''
      };
      return JSON.stringify(jsonPayload);
    })();
    const activeCoach = matchedCoach || coaches[0];

    if (!activeCoach) {
      Alert.alert('Selection Error', 'No matching trainer selected.');
      setIsConfirming(false);
      return;
    }

    const clientProfile = Database.getProfile(user.id || '');
    const isCouple = (clientProfile?.membershipStatus || '').toLowerCase().includes('couple');

    const tempBooking = {
      trainerId: activeCoach.id,
      trainerName: activeCoach.name,
      trainerPhoto: activeCoach.photo,
      workoutTitle: (() => {
        switch (selectedExperience?.id) {
          case 'exp-pilates': return 'Pilates';
          case 'exp-strength': return 'Strength Training';
          case 'exp-flow': return 'Yoga & Mobility';
          case 'exp-rhythm': return 'Dance Fitness';
          case 'exp-reset': return 'Stretch & Recovery';
          case 'exp-combat': return 'Boxing Fitness';
          case 'exp-aerial': return 'Aerial Yoga';
          default: return selectedExperience?.title || 'Pilates';
        }
      })(),
      date: selectedDate,
      time: selectedTime,
      price: activeCoach.price || 1200,
      address: targetAddress,
      goal: selectedExperience?.title || 'Workout',
      trainerLevel: activeCoach.level || 'Certified',
      trainerRating: activeCoach.rating,
      trainerCompletedSessions: activeCoach.completedSessions || 150,
      trainerSpeciality: activeCoach.specialty,
      trainerLanguages: activeCoach.languages,
      trainerDistance: `${(1.5 + Math.random() * 2).toFixed(1)} km`,
      trainerArrivalTime: `${Math.round(10 + Math.random() * 10)} mins`,
      assignedTrainersPool: [activeCoach.id],
      currentTrainerIndex: 0,
      trainerNote: trainerNote.trim() || undefined,
      durationMinutes: selectedExperience?.duration || 60,
      createdAt: Date.now(),
      preferredCoachId: (trainerPref === 'favourite' && selectedTrainerId) ? selectedTrainerId : undefined,
      isFavouriteTrainer: (trainerPref === 'favourite' && !!selectedTrainerId && (selectedTrainerId === activeCoach.id)),
      questionnaire: {
        workoutFrequency,
        injuriesOrPain,
        healthConditions,
        doctorAdvice,
        safetyNotes: safetyNotes.trim() || undefined,
      },
      participantCount: isCouple ? 2 : 1,
      sessionType: (isCouple ? 'COUPLE' : 'SINGLE') as 'SINGLE' | 'COUPLE',
      originalPackageType: (isCouple ? 'COUPLE' : 'SINGLE') as 'SINGLE' | 'COUPLE',
    };

    setTimeout(async () => {
      try {
        // Enforce mid-flow slot availability check before confirmation
        const freshCoaches = Database.getCoaches();
        const freshCoach = freshCoaches.find(c => c.id === activeCoach.id);
        
        const overrides = freshCoach?.preferences?.availabilityOverrides || [];
        const override = overrides.find(o => 
          normalizeDate(o.date) === normalizeDate(selectedDate) && 
          canonicalizeTimeRange(o.time) === canonicalizeTimeRange(selectedTime)
        );
        const isAvailable = override ? override.isAvailable : true;
        
        const bookings = Database.schema.bookings || [];
        const isBooked = bookings.some((b: any) => 
          b.trainerId === activeCoach.id && 
          normalizeDate(b.date) === normalizeDate(selectedDate) && 
          canonicalizeTimeRange(b.time) === canonicalizeTimeRange(selectedTime) && 
          b.status === 'upcoming'
        );
        
        if (!isAvailable || isBooked) {
          throw new Error('This slot is no longer available. Please select another slot.');
        }

        // Call transactional add with validations
        const finalBooking = await Database.addBookingWithValidation(user.id, tempBooking);
        
        // Sync stores
        useBookingStore.getState().syncFromDB();

        // Release temporary reservation
        handleReleaseReservation();

        // Trigger notifications
        addNotification({
          title: 'Booking Confirmed 📅',
          body: `Your VIRLA ${selectedExperience?.title || 'Workout'} session is confirmed for ${selectedDate} @ ${selectedTime}. Waiting for Trainer Confirmation.`,
        });

        setSuccessBookingId(finalBooking.id);
        setStep(7);
        router.setParams({ step: '7', bookingId: finalBooking.id });
      } catch (err: any) {
        Alert.alert('Booking Failed ⚠️', err.message || 'Unable to complete your booking. Please try again.');
      } finally {
        setIsConfirming(false);
      }
    }, 1800);
  };

  interface SlotItem {
    time: string;
    tag: string;
    isPrime: boolean;
    isBooked?: boolean;
    trainers?: string[];
  }

  const isTimeSlotPassed = (timeSlotStr: string, dateStr: string) => {
    const istNow = getCurrentServerTime();
    const info = getISTDateInfo(istNow);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const todayStr = `${months[info.month - 1]} ${info.day}, ${info.year}`;
    if (dateStr !== todayStr) {
      return false;
    }

    const startTimePart = timeSlotStr.split(' - ')[0]; // e.g. "06:00 AM"
    const [timeVal, modifier] = startTimePart.split(' '); // ["06:00", "AM"]
    let [hours, minutes] = timeVal.split(':').map(Number);

    if (modifier === 'PM' && hours < 12) {
      hours += 12;
    }
    if (modifier === 'AM' && hours === 12) {
      hours = 0;
    }

    const slotDateTime = new Date(Date.UTC(info.year, info.month - 1, info.day, hours, minutes, 0, 0));
    const slotTimeMs = slotDateTime.getTime() - 5.5 * 60 * 60 * 1000;

    return slotTimeMs <= istNow.getTime();
  };

  // Slot + calendar availability are O(days x trainers x bookings) and used to be
  // recomputed two or three times per render, once per visible calendar capsule.
  // This screen re-renders on every tap and every reservation tick, so the results
  // are memoized and only recomputed when the underlying data really changes.
  const reservationSignature = (() => {
    const reservations = Database.schema.slot_reservations || [];
    return `${reservations.length}:${reservations[reservations.length - 1]?.id || ''}`;
  })();

  const slotDataKey = [
    selectedExperience?.id,
    selectedAddressId,
    selectedDate,
    trainerPref,
    selectedTrainerId,
    reservationSignature,
    coaches.length,
    bookings.length,
  ].join('|');

  const dynamicSlots = React.useMemo(
    () => (step === 4 ? getDynamicAvailableSlots() : []),
    [step, slotDataKey, coaches, bookings, addresses]
  );

  const [availabilityClock, setAvailabilityClock] = useState(0);

  useEffect(() => {
    if (step !== 4) return;
    const clock = setInterval(() => setAvailabilityClock(Date.now()), 60000);
    return () => clearInterval(clock);
  }, [step]);

  const displaySlots = React.useMemo(() => {
    const todayNormalized = normalizeDate(getCurrentServerTime());
    if (normalizeDate(selectedDate) === todayNormalized) {
      return dynamicSlots.filter((slot: any) => !isTimeSlotPassed(slot.time, selectedDate));
    }
    return dynamicSlots;
  }, [dynamicSlots, selectedDate, availabilityClock]);

  const calendarDayKey = normalizeDate(getCurrentServerTime());

  const calendarItems = React.useMemo(() => {
    if (!calendarDayKey) return [];
    const istNow = getCurrentServerTime();
    const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthsFull = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const weekdaysShort = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

    const items: any[] = [];
    let lastMonthIdx = -1;

    // Show 21 days forward from day after tomorrow onwards
    for (let i = 2; i < 25; i++) {
      const dateObj = new Date(istNow.getTime() + i * 24 * 60 * 60 * 1000);
      const info = getISTDateInfo(dateObj);
      const currentMonthIdx = info.month - 1;

      if (currentMonthIdx !== lastMonthIdx) {
        items.push({
          type: 'month-badge',
          key: `cal-month-${info.year}-${currentMonthIdx}`,
          shortName: monthsShort[currentMonthIdx].toUpperCase(),
          fullName: monthsFull[currentMonthIdx],
        });
        lastMonthIdx = currentMonthIdx;
      }

      const dateFormatted = `${monthsShort[currentMonthIdx]} ${info.day}, ${info.year}`;
      const dayDate = new Date(info.year, currentMonthIdx, info.day);
      const weekday = weekdaysShort[dayDate.getDay()];

      items.push({
        type: 'date-capsule',
        key: `cal-date-${info.year}-${info.month}-${info.day}`,
        dateString: dateFormatted,
        dayNum: info.day,
        monthShort: monthsShort[currentMonthIdx].toUpperCase(),
        weekday,
      });
    }
    return items;
  }, [calendarDayKey]);

  const calendarAvailability = React.useMemo(() => {
    const availability: Record<string, boolean> = {};
    if (!showCalendarPicker) return availability;
    for (const item of calendarItems) {
      if (item.type === 'date-capsule') {
        availability[item.dateString] = checkDateHasAvailableSlots(item.dateString);
      }
    }
    return availability;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCalendarPicker, calendarItems, slotDataKey, coaches, bookings, addresses]);

  const isContinueVisible = step <= 4 && (step !== 1 || !!selectedExperience) && (step !== 4 || !!selectedTime) && (step !== 3 || (!!selectedAddressId && !isLocationOutsideCoverage));

  useEffect(() => {
    if (isContinueVisible) {
      continueButtonAnim.value = withTiming(1, { duration: 220 });
    } else {
      continueButtonAnim.value = withTiming(0, { duration: 180 });
    }
  }, [isContinueVisible, continueButtonAnim]);

  const continueButtonAnimatedStyle = useAnimatedStyle(() => ({
    opacity: continueButtonAnim.value,
    transform: [
      {
        translateY: interpolate(continueButtonAnim.value, [0, 1], [50, 0]),
      },
    ],
  }));

  const renderBadge = (slotObj: any) => {
    if (slotObj.isBooked) {
      return (
        <View className="bg-zinc-100 px-2.5 py-1 rounded-full flex-row items-center gap-1">
          <Text className="text-zinc-500 text-[9px] font-black uppercase tracking-wider">⛔ Fully Booked</Text>
        </View>
      );
    }
    if (slotObj.tag === 'High Demand') {
      return (
        <View className="bg-red-50 border border-red-100 px-2.5 py-1 rounded-full flex-row items-center gap-1">
          <Text className="text-red-500 text-[9px] font-black uppercase tracking-wider">🔥 High Demand</Text>
        </View>
      );
    }
    if (slotObj.tag === 'Almost Full' || slotObj.tag === 'Only 2 left' || slotObj.tag === 'Only 1 left') {
      return (
        <View className="bg-amber-50 border border-amber-100 px-2.5 py-1 rounded-full flex-row items-center gap-1">
          <Text className="text-amber-600 text-[9px] font-black uppercase tracking-wider">⚠ Only 2 Left</Text>
        </View>
      );
    }
    if (slotObj.isPrime) {
      return (
        <View className="bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-full flex-row items-center gap-1">
          <Text className="text-indigo-600 text-[9px] font-black uppercase tracking-wider">⭐ Prime Time</Text>
        </View>
      );
    }
    return null;
  };

  const getWorkoutImage = (id: string) => {
    switch (id) {
      case 'exp-pilates':
        return 'https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=800&q=80';
      case 'exp-strength':
        return 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?auto=format&fit=crop&w=800&q=80';
      case 'exp-flow':
        return 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=800&q=80';
      case 'exp-rhythm':
        return 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=800&q=80';
      case 'exp-reset':
        return 'https://images.unsplash.com/photo-1476480862126-209bfaa8edc8?auto=format&fit=crop&w=800&q=80';
      case 'exp-combat':
        return 'https://images.unsplash.com/photo-1549719386-74dfcbf7dbed?auto=format&fit=crop&w=800&q=80';
      case 'exp-aerial':
        return 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=800&q=80';
      default:
        return 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?auto=format&fit=crop&w=800&q=80';
    }
  };

  const getFormattedDateLabel = () => {
    return formatToDDMMYYYY(selectedDate);
  };

  const handleChipPress = (chip: string) => {
    if (chip === 'Other') {
      noteInputRef.current?.focus();
      return;
    }
    setTrainerNote((prev) => {
      const trimmed = prev.trim();
      if (prev.includes(chip)) {
        const regex = new RegExp(`\\s*${chip},?\\s*|\\s*,?\\s*${chip}`, 'g');
        let next = prev.replace(regex, '').trim();
        next = next.replace(/,\s*,/g, ',').replace(/^,|,$/g, '').trim();
        return next;
      } else {
        if (trimmed.length === 0) {
          return chip;
        }
        const suffix = `, ${chip}`;
        if (trimmed.length + suffix.length <= 250) {
          return `${trimmed}${suffix}`;
        }
        return prev;
      }
    });
  };

  const handleShareBooking = async () => {
    try {
      const shareMessage = `I just booked a ${selectedExperience?.title || 'Forge Strength'} session with VIRLA for ${selectedDate}, ${selectedTime}! Join me on VIRLA: https://virla.app/booking/${successBookingId || ''}`;
      await Share.share({
        message: shareMessage,
      });
    } catch (error) {
      console.log('Error sharing booking:', error);
    }
  };

  const addressHouseError = validateHouseNo(newHouseNo);
  const showAddressHouseError = (addressFormAttempted || addressFieldTouched.houseNo) && !!addressHouseError;

  const addressBuildingError = validateBuildingName(newBuildingName);
  const showAddressBuildingError = (addressFormAttempted || addressFieldTouched.buildingName) && !!addressBuildingError;

  const addressCustomLabelError = validateCustomLabel(newCustomLabel, newAddressLabelType);
  const showAddressCustomLabelError = (addressFormAttempted || addressFieldTouched.customLabel) && !!addressCustomLabelError;

  const isAddressFormValid = !addressHouseError && !addressBuildingError && !addressCustomLabelError;
  // Same 5 km service-area rule as the rest of the flow; null = coach list not loaded yet (unknown, not "outside").
  const isActiveCoordsServed = activeCoords.lat && activeCoords.lng && coaches.length > 0
    ? isAreaCoveredByTrainer(activeCoords.lat, activeCoords.lng)
    : null;

  return (
    <View style={{ flex: 1, backgroundColor: '#F7F8FC' }}>
      <StatusBar style="dark" />

      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'} 
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <View style={{ flex: 1, backgroundColor: '#F7F8FC' }}>
          {step <= 7 ? (
          <ScrollView 
            showsVerticalScrollIndicator={false} 
            scrollEnabled={step !== 4}
            style={{ flex: 1 }} 
            contentContainerStyle={{ 
              paddingHorizontal: 24, 
              paddingTop: insets.top + 60, 
              paddingBottom: (step === 4 || step === 5) ? 0 : 100,
              flexGrow: (step === 4 || step === 5) ? 1 : undefined
            }}
          >
            <View className="gap-6">
              {hasActiveSession && step <= 4 && (
                <View className="flex-row items-center gap-2 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">
                  <Feather name="alert-circle" size={16} color="#E11D48" />
                  <Text className="text-[#E11D48] text-[13px] font-semibold flex-1">
                    You already have an active session.
                  </Text>
                </View>
              )}
              
              {/* STEP 1: EXPERIENCE SELECTOR */}
              {step === 1 && (
                <BookingExperienceStep
                  selectedExperience={selectedExperience}
                  onSelectExperience={setSelectedExperience}
                />
              )}

              {/* STEP 2: TRAINER PREFERENCE */}
              {step === 2 && (
                <BookingTrainerPreferenceStep
                  trainerPref={trainerPref}
                  onSelectTrainerPref={setTrainerPref}
                  selectedTrainerId={selectedTrainerId}
                  onSelectTrainerId={setSelectedTrainerId}
                  bookings={bookings}
                  coaches={coaches}
                  userId={user?.id}
                />
              )}

              {/* STEP 3: LOCATION & MAP */}
              {step === 3 && (
                <BookingLocationStep
                  insets={insets}
                  addresses={addresses}
                  selectedAddressId={selectedAddressId}
                  setSelectedAddressId={setSelectedAddressId}
                  isAreaCoveredByTrainer={isAreaCoveredByTrainer}
                  isLocationOutsideCoverage={isLocationOutsideCoverage}
                  setIsLocationOutsideCoverage={setIsLocationOutsideCoverage}
                  openAddressModal={openAddressModal}
                  isAddAddressModalVisible={isAddAddressModalVisible}
                  setIsAddAddressModalVisible={setIsAddAddressModalVisible}
                  addAddressStep={addAddressStep}
                  setAddAddressStep={setAddAddressStep}
                  mapRef={mapRef}
                  activeCoords={activeCoords}
                  setActiveCoords={setActiveCoords}
                  reverseGeocodeTimerRef={reverseGeocodeTimerRef}
                  geocodeRequestCounterRef={geocodeRequestCounterRef}
                  isReverseGeocoding={isReverseGeocoding}
                  setIsReverseGeocoding={setIsReverseGeocoding}
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                  placeId={placeId}
                  setPlaceId={setPlaceId}
                  hasConfirmedSearchSelection={hasConfirmedSearchSelection}
                  setHasConfirmedSearchSelection={setHasConfirmedSearchSelection}
                  isPinSelectionAuthoritative={isPinSelectionAuthoritative}
                  setIsPinSelectionAuthoritative={setIsPinSelectionAuthoritative}
                  resolvedPlaceName={resolvedPlaceName}
                  setResolvedPlaceName={setResolvedPlaceName}
                  handleSearchTextChange={handleSearchTextChange}
                  showSearchDropdown={showSearchDropdown}
                  googleSuggestions={googleSuggestions}
                  handleSelectGoogleSuggestion={handleSelectGoogleSuggestion}
                  handleUseCurrentGps={handleUseCurrentGps}
                  setIsMapConfirmed={setIsMapConfirmed}
                  isMapConfirmed={isMapConfirmed}
                  newHouseNo={newHouseNo}
                  setNewHouseNo={setNewHouseNo}
                  newBuildingName={newBuildingName}
                  setNewBuildingName={setNewBuildingName}
                  newFloor={newFloor}
                  setNewFloor={setNewFloor}
                  newTower={newTower}
                  setNewTower={setNewTower}
                  newLandmark={newLandmark}
                  setNewLandmark={setNewLandmark}
                  newArrivalInstructions={newArrivalInstructions}
                  setNewArrivalInstructions={setNewArrivalInstructions}
                  newAddressLabelType={newAddressLabelType}
                  setNewAddressLabelType={setNewAddressLabelType}
                  newCustomLabel={newCustomLabel}
                  setNewCustomLabel={setNewCustomLabel}
                  addressFieldTouched={addressFieldTouched}
                  setAddressFieldTouched={setAddressFieldTouched}
                  setAddressFormAttempted={setAddressFormAttempted}
                  showAddressHouseError={showAddressHouseError}
                  addressHouseError={addressHouseError}
                  showAddressBuildingError={showAddressBuildingError}
                  addressBuildingError={addressBuildingError}
                  showAddressCustomLabelError={showAddressCustomLabelError}
                  addressCustomLabelError={addressCustomLabelError}
                  validateHouseNo={validateHouseNo}
                  validateBuildingName={validateBuildingName}
                  validateCustomLabel={validateCustomLabel}
                  isActiveCoordsServed={isActiveCoordsServed}
                  isAddressFormValid={isAddressFormValid}
                  addAddress={addAddress}
                  resolveExactLocation={resolveExactLocation}
                  user={user}
                />
              )}

              {/* STEP 4: DATE & TIME SELECTOR */}
              {step === 4 && (
                <BookingDateTimeStep
                  insets={insets}
                  dateSelectionType={dateSelectionType}
                  setDateSelectionType={setDateSelectionType}
                  showCalendarPicker={showCalendarPicker}
                  setShowCalendarPicker={setShowCalendarPicker}
                  selectedDate={selectedDate}
                  setSelectedDate={setSelectedDate}
                  selectedTime={selectedTime}
                  setSelectedTime={setSelectedTime}
                  loadAvailabilityForSelectedDate={loadAvailabilityForSelectedDate}
                  calendarItems={calendarItems}
                  calendarAvailability={calendarAvailability}
                  isLoadingAvailability={isLoadingAvailability}
                  addresses={addresses}
                  selectedAddressId={selectedAddressId}
                  triggerTransition={triggerTransition}
                  displaySlots={displaySlots}
                  selectedExperience={selectedExperience}
                  trainerPref={trainerPref}
                  handleSelectSlot={handleSelectSlot}
                />
              )}

              {/* STEP 5: HEALTH & SAFETY QUESTIONNAIRE */}
              {step === 5 && (
                <BookingHealthSafetyStep
                  workoutFrequency={workoutFrequency}
                  setWorkoutFrequency={setWorkoutFrequency}
                  injuriesOrPain={injuriesOrPain}
                  setInjuriesOrPain={setInjuriesOrPain}
                  otherInjuryText={otherInjuryText}
                  setOtherInjuryText={setOtherInjuryText}
                  healthConditions={healthConditions}
                  setHealthConditions={setHealthConditions}
                  otherHealthText={otherHealthText}
                  setOtherHealthText={setOtherHealthText}
                  doctorAdvice={doctorAdvice}
                  setDoctorAdvice={setDoctorAdvice}
                  safetyNotes={safetyNotes}
                  setSafetyNotes={setSafetyNotes}
                  healthValidationErrors={healthValidationErrors}
                  setHealthValidationErrors={setHealthValidationErrors}
                  onContinue={handleNext}
                />
              )}

              {/* STEP 6: REVIEW & CONFIRM */}
              {step === 6 && (
                <BookingReviewStep
                  reservationTimeLeft={reservationTimeLeft}
                  triggerTransition={triggerTransition}
                  getWorkoutImage={getWorkoutImage}
                  selectedExperience={selectedExperience}
                  getFormattedDateLabel={getFormattedDateLabel}
                  selectedTime={selectedTime}
                  trainerPref={trainerPref}
                  addresses={addresses}
                  selectedAddressId={selectedAddressId}
                  workoutFrequency={workoutFrequency}
                  injuriesOrPain={injuriesOrPain}
                  healthConditions={healthConditions}
                  doctorAdvice={doctorAdvice}
                  safetyNotes={safetyNotes}
                  showHealthDetailsModal={showHealthDetailsModal}
                  setShowHealthDetailsModal={setShowHealthDetailsModal}
                  trainerNote={trainerNote}
                  setTrainerNote={setTrainerNote}
                  handleChipPress={handleChipPress}
                  noteInputRef={noteInputRef}
                  onOpenLegalCenter={() => router.push("/legal-center")}
                  handleConfirmBooking={handleConfirmBooking}
                  isConfirming={isConfirming}
                />
              )}

              {/* STEP 7: SUCCESS EXPERIENCE */}
              {step === 7 && (
                <BookingSuccessAnimation
                  workoutTitle={selectedExperience?.title || 'Workout Session'}
                  workoutDuration={selectedExperience?.duration || 60}
                  selectedDate={selectedDate}
                  selectedTime={selectedTime}
                  locationAddress={addresses.find(a => a.id === selectedAddressId)?.addressLine || 'Selected Location'}
                  successBookingId={successBookingId}
                  onViewSession={(id) => {
                    router.replace({
                      pathname: '/session-detail',
                      params: { id },
                    });
                  }}
                  onBackToHome={() => {
                    router.replace('/(tabs)');
                  }}
                  onShare={handleShareBooking}
                />
              )}

            </View>
          </ScrollView>
        ) : null}
      </View>
    </KeyboardAvoidingView>

      {/* Footer wizard navigation buttons (Steps 1 to 4) - Animated smooth slide-up red pill button */}
      {step <= 4 && (
        <Animated.View 
          pointerEvents={isContinueVisible ? 'box-none' : 'none'}
          className="absolute left-0 right-0 items-center justify-center"
          style={[
            {
              bottom: Math.max(insets.bottom + 12, Platform.OS === 'android' ? 28 : 20),
              zIndex: 40,
            },
            continueButtonAnimatedStyle,
          ]}
        >
          <Pressable
            onPress={handleNext}
            style={{
              backgroundColor: '#E11D48', // Virla signature primary red
              height: 44,
              borderRadius: 22, // Curvy pill shape
              paddingHorizontal: 32, // Content-hugging natural width
              ...softShadow({ color: '#E11D48', opacity: 0.32, radius: 8, offsetY: 4 }),
            }}
            className="items-center justify-center flex-row gap-2"
          >
            <Text className="text-white text-xs font-black uppercase tracking-wider">
              Continue
            </Text>
            <Feather name="arrow-right" size={14} color="#FFFFFF" />
          </Pressable>
        </Animated.View>
      )}

      {/* Floating Top Header: Left Back Button, Center Pill Section, Right Share/Slot status */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: insets.top + 8,
          left: 16,
          right: 16,
          zIndex: 40,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View 
          pointerEvents="box-none" 
          className="relative flex-row items-center"
          style={{ zIndex: 50 }}
        >
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -6,
              left: -8,
              right: -32,
              bottom: -6,
            }}
          >
            <Svg width="100%" height="100%" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="bookingBackBtnScrim" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor="#F7F8FC" stopOpacity="0.95" />
                  <Stop offset="65%" stopColor="#F7F8FC" stopOpacity="0.85" />
                  <Stop offset="85%" stopColor="#F7F8FC" stopOpacity="0.4" />
                  <Stop offset="100%" stopColor="#F7F8FC" stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" rx={25} ry={25} fill="url(#bookingBackBtnScrim)" />
            </Svg>
          </View>

          <Pressable
            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
            onPress={() => {
              console.log('[BOOKING] Back button pressed, current step:', step);
              if (step < 6) {
                handleBack();
              } else {
                router.replace('/(tabs)');
              }
            }}
            style={{ zIndex: 51 }}
            className="w-10 h-10 rounded-full bg-white/90 shadow-xs items-center justify-center"
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="chevron-back" size={22} color="#101828" style={{ marginLeft: -1 }} />
          </Pressable>
        </View>

        {/* Center Pill Section: Same styling as Credit Details, dynamically switches on scroll */}
        <View pointerEvents="none" className="absolute left-0 right-0 items-center justify-center">
          <View 
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.55)',
              borderColor: 'rgba(226, 232, 240, 0.7)',
              borderWidth: 1,
            }}
            className="flex-col items-center px-4 py-1.5 rounded-full shadow-2xs"
          >
            <View className="flex-row items-center gap-1">
              <View className="w-1.5 h-1.5 rounded-full bg-[#E11D48]" />
              <Text 
                style={{ letterSpacing: 1.5 }}
                className="text-zinc-500 text-[8.5px] font-bold uppercase"
              >
                VIRLA AT-HOME
              </Text>
            </View>
            <Text className="text-zinc-950 text-[12px] font-black tracking-tight">
              {step === 5 ? 'Health & Safety' : step === 6 ? 'Review & Confirm' : step === 7 ? 'Session Confirmed' : 'Schedule Home Session'}
            </Text>
          </View>
        </View>

        {/* Right side element: step/5 small pill for steps 1-5, Share button for step 7 */}
        {step <= 5 ? (
          <View 
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.65)',
              borderColor: 'rgba(226, 232, 240, 0.8)',
              borderWidth: 1,
            }}
            className="px-2.5 py-1 rounded-full items-center justify-center shadow-2xs"
          >
            <Text className="text-zinc-800 text-[10.5px] font-black uppercase tracking-wider">
              {step}/5
            </Text>
          </View>
        ) : step === 7 ? (
          <Pressable
            onPress={handleShareBooking}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            className="w-10 h-10 items-center justify-center rounded-full bg-white/90 shadow-xs"
          >
            <Feather name="share-2" size={16} color="#09090B" />
          </Pressable>
        ) : (
          <View style={{ width: 40 }} pointerEvents="none" />
        )}
      </View>
    </View>
  );
}

