import React, { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  TextInput,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import MapView, { PROVIDER_DEFAULT, PROVIDER_GOOGLE } from 'react-native-maps';
import { EdgeInsets } from 'react-native-safe-area-context';
import { Database } from '../../database/Database';
import { Loading } from '../Loading';
import { NativeAlertDialog } from '../NativeAlertDialog';
import { softShadow } from '../../utils/shadows';
import { reverseGeocodeCoords } from '../../utils/distance';

class SafeMapWrapper extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: any) {
    console.warn('[SafeMapWrapper] Caught MapView render crash gracefully:', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback || (
          <View
            style={{
              flex: 1,
              backgroundColor: '#E2E8F0',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <Feather name="map-pin" size={32} color="#E11D48" />
            <Text
              style={{
                marginTop: 10,
                color: '#475569',
                fontSize: 13,
                fontWeight: '700',
                textAlign: 'center',
              }}
            >
              Map View Unavailable
            </Text>
            <Text
              style={{
                marginTop: 4,
                color: '#64748B',
                fontSize: 11,
                textAlign: 'center',
              }}
            >
              Please use search or GPS button to set your address.
            </Text>
          </View>
        )
      );
    }
    return <View style={{ flex: 1 }}>{this.props.children}</View>;
  }
}

export interface BookingLocationStepProps {
  insets: EdgeInsets;
  addresses: any[];
  selectedAddressId: string;
  setSelectedAddressId: (id: string) => void;
  isAreaCoveredByTrainer: (lat: number, lng: number) => boolean;
  isLocationOutsideCoverage: boolean;
  setIsLocationOutsideCoverage: (val: boolean) => void;
  openAddressModal: () => Promise<void> | void;
  isAddAddressModalVisible: boolean;
  setIsAddAddressModalVisible: (val: boolean) => void;
  addAddressStep: 1 | 2;
  setAddAddressStep: (step: 1 | 2) => void;
  mapRef: React.RefObject<MapView | null>;
  activeCoords: { lat: number; lng: number };
  setActiveCoords: (coords: { lat: number; lng: number }) => void;
  reverseGeocodeTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  geocodeRequestCounterRef: React.MutableRefObject<number>;
  isReverseGeocoding: boolean;
  setIsReverseGeocoding: (val: boolean) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  placeId: string;
  setPlaceId: (id: string) => void;
  hasConfirmedSearchSelection: boolean;
  setHasConfirmedSearchSelection: (val: boolean) => void;
  isPinSelectionAuthoritative: boolean;
  setIsPinSelectionAuthoritative: (val: boolean) => void;
  resolvedPlaceName: string;
  setResolvedPlaceName: (name: string) => void;
  handleSearchTextChange: (text: string) => void;
  showSearchDropdown: boolean;
  googleSuggestions: any[];
  handleSelectGoogleSuggestion: (item: any) => void;
  handleUseCurrentGps: () => Promise<void> | void;
  setIsMapConfirmed: (val: boolean) => void;
  isMapConfirmed: boolean;
  newHouseNo: string;
  setNewHouseNo: (val: string) => void;
  newBuildingName: string;
  setNewBuildingName: (val: string) => void;
  newFloor: string;
  setNewFloor: (val: string) => void;
  newTower: string;
  setNewTower: (val: string) => void;
  newLandmark: string;
  setNewLandmark: (val: string) => void;
  newArrivalInstructions: string;
  setNewArrivalInstructions: (val: string) => void;
  newAddressLabelType: 'Home' | 'Office' | 'Gym' | 'Custom';
  setNewAddressLabelType: (val: 'Home' | 'Office' | 'Gym' | 'Custom') => void;
  newCustomLabel: string;
  setNewCustomLabel: (val: string) => void;
  addressFieldTouched: Record<string, boolean>;
  setAddressFieldTouched: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setAddressFormAttempted: (val: boolean) => void;
  showAddressHouseError: boolean;
  addressHouseError: string | null;
  showAddressBuildingError: boolean;
  addressBuildingError: string | null;
  showAddressCustomLabelError: boolean;
  addressCustomLabelError: string | null;
  validateHouseNo: (val: string) => string | null;
  validateBuildingName: (val: string) => string | null;
  validateCustomLabel: (val: string, labelType: string) => string | null;
  isActiveCoordsServed: boolean | null;
  isAddressFormValid: boolean;
  addAddress: (payload: any) => Promise<any>;
  resolveExactLocation: (lat: number, lng: number, address: string, results?: any[]) => Promise<{ buildingName: string }>;
  user: { id?: string; name?: string };
}

export const BookingLocationStep = React.memo(function BookingLocationStep(
  props: BookingLocationStepProps
) {
  const {
    insets,
    addresses,
    selectedAddressId,
    setSelectedAddressId,
    isAreaCoveredByTrainer,
    isLocationOutsideCoverage,
    setIsLocationOutsideCoverage,
    openAddressModal,
    isAddAddressModalVisible,
    setIsAddAddressModalVisible,
    addAddressStep,
    setAddAddressStep,
    mapRef,
    activeCoords,
    setActiveCoords,
    reverseGeocodeTimerRef,
    geocodeRequestCounterRef,
    isReverseGeocoding,
    setIsReverseGeocoding,
    searchQuery,
    setSearchQuery,
    placeId,
    setPlaceId,
    hasConfirmedSearchSelection,
    setHasConfirmedSearchSelection,
    isPinSelectionAuthoritative,
    setIsPinSelectionAuthoritative,
    resolvedPlaceName,
    setResolvedPlaceName,
    handleSearchTextChange,
    showSearchDropdown,
    googleSuggestions,
    handleSelectGoogleSuggestion,
    handleUseCurrentGps,
    setIsMapConfirmed,
    isMapConfirmed,
    newHouseNo,
    setNewHouseNo,
    newBuildingName,
    setNewBuildingName,
    newFloor,
    setNewFloor,
    newTower,
    setNewTower,
    newLandmark,
    setNewLandmark,
    newArrivalInstructions,
    setNewArrivalInstructions,
    newAddressLabelType,
    setNewAddressLabelType,
    newCustomLabel,
    setNewCustomLabel,
    addressFieldTouched,
    setAddressFieldTouched,
    setAddressFormAttempted,
    showAddressHouseError,
    addressHouseError,
    showAddressBuildingError,
    addressBuildingError,
    showAddressCustomLabelError,
    addressCustomLabelError,
    validateHouseNo,
    validateBuildingName,
    validateCustomLabel,
    isActiveCoordsServed,
    isAddressFormValid,
    addAddress,
    resolveExactLocation,
    user,
  } = props;

  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [isOpeningMap, setIsOpeningMap] = useState(false);
  const [alertState, setAlertState] = useState<{
    visible: boolean;
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({ visible: false, title: '', message: '' });

  const showMaterialAlert = (title: string, message: string, onConfirm?: () => void) => {
    setAlertState({ visible: true, title, message, onConfirm });
  };

  const onPressEnable = async () => {
    if (isOpeningMap) return;
    setIsOpeningMap(true);
    try {
      await openAddressModal();
    } finally {
      setIsOpeningMap(false);
    }
  };

  const onPressGps = async () => {
    if (isLocatingGps) return;
    setIsLocatingGps(true);
    try {
      await handleUseCurrentGps();
    } finally {
      setIsLocatingGps(false);
    }
  };

  return (
    <View className="gap-6">
      <View>
        <Text
          className="text-[#E11D48] text-[11px] uppercase tracking-[1.5px] mb-1.5"
          style={{ fontFamily: 'Outfit_700Bold' }}
        >
          TRAINING VENUE
        </Text>
        <Text
          className="text-[#0F172A] text-[26px] tracking-tight leading-tight mb-2"
          style={{ fontFamily: 'Outfit_700Bold' }}
        >
          Select Training Location
        </Text>
        <Text
          className="text-[#64748B] text-[14px] leading-relaxed"
          style={{ fontFamily: 'Outfit_400Regular' }}
        >
          Choose where your VIRLA Wellness Coach should visit.
        </Text>
      </View>

      {/* Saved Locations List */}
      <View className="gap-2.5">
        {addresses.map((addr) => {
          const isSelected = selectedAddressId === addr.id;
          const isCovered =
            addr.lat && addr.lng ? isAreaCoveredByTrainer(addr.lat, addr.lng) : false;

          return (
            <Pressable
              key={addr.id}
              onPress={() => {
                setSelectedAddressId(addr.id);
                if (addr.lat && addr.lng) {
                  setIsLocationOutsideCoverage(!isAreaCoveredByTrainer(addr.lat, addr.lng));
                } else {
                  setIsLocationOutsideCoverage(true);
                }
              }}
              className={`p-4 rounded-[22px] flex-row items-center justify-between ${
                isSelected ? 'bg-rose-50/40' : 'bg-white'
              }`}
              style={{
                ...softShadow({
                  color: '#101828',
                  opacity: isSelected ? 0.05 : 0.03,
                  radius: 8,
                  offsetY: 2,
                }),
              }}
            >
              <View className="flex-row items-center gap-3.5 flex-1">
                <Text className="text-xl">
                  {addr.label === 'Home'
                    ? '🏠'
                    : addr.label === 'Office'
                    ? '🏢'
                    : addr.label === 'Gym'
                    ? '🏋️'
                    : '📍'}
                </Text>

                <View className="flex-1 gap-0.5">
                  <View className="flex-row items-center gap-2">
                    <Text
                      className="text-[#0F172A] text-[15px]"
                      style={{ fontFamily: 'Outfit_600SemiBold' }}
                    >
                      {addr.label}
                    </Text>
                    {addr.isDefault && (
                      <Text
                        className="text-[#64748B] text-[10px] uppercase tracking-wider"
                        style={{ fontFamily: 'Outfit_600SemiBold' }}
                      >
                        • Default
                      </Text>
                    )}
                  </View>
                  <Text
                    className="text-[#64748B] text-[13px] leading-relaxed"
                    style={{ fontFamily: 'Outfit_400Regular' }}
                    numberOfLines={2}
                  >
                    {addr.addressLine}
                  </Text>
                  <View className="flex-row items-center gap-2 mt-0.5">
                    {isCovered ? (
                      <Text
                        className="text-emerald-600 text-[11px]"
                        style={{ fontFamily: 'Outfit_600SemiBold' }}
                      >
                        ✓ Covered
                      </Text>
                    ) : (
                      <Text
                        className="text-rose-500 text-[11px]"
                        style={{ fontFamily: 'Outfit_600SemiBold' }}
                      >
                        ✕ Not Available
                      </Text>
                    )}
                  </View>
                </View>
              </View>

              <View className="ml-2">
                {isSelected ? (
                  <View className="w-5 h-5 rounded-full bg-[#E11D48] items-center justify-center">
                    <Feather name="check" size={12} color="white" />
                  </View>
                ) : (
                  <View className="w-5 h-5 rounded-full bg-zinc-100" />
                )}
              </View>
            </Pressable>
          );
        })}

        {addresses.length === 0 && (
          <View className="p-8 rounded-2xl bg-white border border-[#E2E8F0] items-center justify-center gap-2">
            <Text className="text-3xl">📍</Text>
            <Text
              className="text-[#0F172A] text-[15px]"
              style={{ fontFamily: 'Outfit_700Bold' }}
            >
              No Saved Addresses
            </Text>
            <Text
              className="text-[#64748B] text-[13px] text-center"
              style={{ fontFamily: 'Outfit_400Regular' }}
            >
              Add a training location to begin booking.
            </Text>
          </View>
        )}

        {addresses.length > 0 && (
          <View className="flex-row items-center my-1 px-2">
            <View className="flex-1 h-[1px] bg-zinc-200/60" />
            <Text className="text-zinc-400 text-[9px] font-bold uppercase tracking-widest px-3">
              OR
            </Text>
            <View className="flex-1 h-[1px] bg-zinc-200/60" />
          </View>
        )}

        {/* Add New Location Row */}
        <View
          className="p-4 rounded-[22px] bg-white flex-row items-center justify-between"
          style={{
            ...softShadow({ color: '#101828', opacity: 0.03, radius: 8, offsetY: 2 }),
          }}
        >
          <View className="flex-1 pr-3">
            <Text
              className="text-[#0F172A] text-[13px] uppercase tracking-wider"
              style={{ fontFamily: 'Outfit_700Bold' }}
            >
              Add New Location
            </Text>
            <Text
              className="text-[#64748B] text-[12px] mt-0.5 leading-tight"
              style={{ fontFamily: 'Outfit_400Regular' }}
            >
              Virla uses location to pinpoint your doorstep workout address
            </Text>
          </View>

          <Pressable
            onPress={onPressEnable}
            disabled={isOpeningMap}
            android_ripple={{ color: 'rgba(255, 255, 255, 0.2)' }}
            className="bg-[#0F172A] px-4 py-2.5 rounded-full min-w-[76px] items-center justify-center"
          >
            {isOpeningMap ? (
              <Loading size="small" color="#FFFFFF" />
            ) : (
              <Text
                className="text-white text-[11px] uppercase tracking-wider"
                style={{ fontFamily: 'Outfit_700Bold' }}
              >
                Enable
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      {selectedAddressId ? (
        !isLocationOutsideCoverage ? (
          <View className="px-2 py-2 flex-row items-center gap-2">
            <Feather name="check-circle" size={15} color="#059669" />
            <Text className="text-emerald-700 text-xs font-semibold flex-1">
              Virla is available in your area. Proceed to select Date &amp; Time.
            </Text>
          </View>
        ) : (
          <View className="px-2 py-2 gap-1">
            <View className="flex-row items-center gap-2">
              <Feather name="alert-triangle" size={15} color="#DC2626" />
              <Text className="text-red-700 text-xs font-semibold flex-1">
                Sorry, Virla is not yet available in your area. We are expanding soon!
              </Text>
            </View>
            <Text className="text-zinc-500 text-xs leading-relaxed pl-6">
              We will notify you once we are available in your area.
            </Text>
          </View>
        )
      ) : null}

      <Modal
        visible={isAddAddressModalVisible && addAddressStep === 1}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setIsAddAddressModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: '#F7F8FC' }}>
          <StatusBar style="dark" />
          <View style={{ flex: 1, backgroundColor: '#F7F8FC' }}>
            {/* STAGE 1: MAP + SEARCH */}
            <View style={{ flex: 1, position: 'relative' }}>
                <SafeMapWrapper>
                  <MapView
                    ref={mapRef}
                    provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : PROVIDER_DEFAULT}
                    style={{ flex: 1, width: '100%', height: '100%' }}
                    initialRegion={{
                      latitude: activeCoords.lat,
                      longitude: activeCoords.lng,
                      latitudeDelta: 0.005,
                      longitudeDelta: 0.005,
                    }}
                    onRegionChange={() => {
                      if (reverseGeocodeTimerRef.current) {
                        clearTimeout(reverseGeocodeTimerRef.current);
                        reverseGeocodeTimerRef.current = null;
                      }
                    }}
                    onRegionChangeComplete={(region) => {
                      setIsLocationOutsideCoverage(
                        !isAreaCoveredByTrainer(region.latitude, region.longitude)
                      );

                      const latDiff = Math.abs(region.latitude - activeCoords.lat);
                      const lngDiff = Math.abs(region.longitude - activeCoords.lng);
                      if (latDiff > 0.00005 || lngDiff > 0.00005) {
                        if (reverseGeocodeTimerRef.current) {
                          clearTimeout(reverseGeocodeTimerRef.current);
                        }
                        setIsReverseGeocoding(true);
                        const requestId = ++geocodeRequestCounterRef.current;

                        reverseGeocodeTimerRef.current = setTimeout(async () => {
                          try {
                            const res = await reverseGeocodeCoords(
                              region.latitude,
                              region.longitude
                            );
                            if (requestId !== geocodeRequestCounterRef.current) {
                              return;
                            }

                            setActiveCoords({ lat: region.latitude, lng: region.longitude });
                            setSearchQuery(res.address);
                            setPlaceId(res.placeId || '');
                            setHasConfirmedSearchSelection(false);
                            setIsPinSelectionAuthoritative(true);

                            const resolved = await resolveExactLocation(
                              region.latitude,
                              region.longitude,
                              res.address,
                              res.results
                            );
                            setResolvedPlaceName(resolved.buildingName);

                            setIsLocationOutsideCoverage(
                              !isAreaCoveredByTrainer(region.latitude, region.longitude)
                            );
                          } catch (e) {
                            console.warn('Map settle geocode failure:', e);
                          } finally {
                            if (requestId === geocodeRequestCounterRef.current) {
                              setIsReverseGeocoding(false);
                            }
                          }
                        }, 900);
                      }
                    }}
                  />
                </SafeMapWrapper>

                {/* Existing 3D sphere marker */}
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    marginLeft: -13,
                    marginTop: -40,
                    alignItems: 'center',
                    zIndex: 20,
                  }}
                >
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: isLocationOutsideCoverage ? '#E11D48' : '#10B981',
                      borderWidth: 2,
                      borderColor: '#FFFFFF',
                      ...softShadow({ color: '#000000', opacity: 0.35, radius: 6, offsetY: 3 }),
                    }}
                  >
                    <View
                      style={{
                        position: 'absolute',
                        top: 1.5,
                        left: 2.5,
                        width: 7,
                        height: 3.5,
                        borderRadius: 3,
                        backgroundColor: 'rgba(255, 255, 255, 0.75)',
                        transform: [{ rotate: '-25deg' }],
                      }}
                    />
                    <View
                      style={{
                        position: 'absolute',
                        top: 1,
                        right: 2.5,
                        width: 2,
                        height: 2,
                        borderRadius: 1,
                        backgroundColor: 'rgba(255, 255, 255, 0.45)',
                      }}
                    />
                  </View>
                  <View
                    style={{
                      width: 3,
                      height: 14,
                      backgroundColor: '#FFFFFF',
                      borderRadius: 1.5,
                      marginTop: -0.5,
                      ...softShadow({ color: '#000000', opacity: 0.25, radius: 2, offsetY: 1.5 }),
                    }}
                  />
                  <View
                    style={{
                      width: 0,
                      height: 0,
                      borderLeftWidth: 2.5,
                      borderRightWidth: 2.5,
                      borderTopWidth: 6,
                      borderLeftColor: 'transparent',
                      borderRightColor: 'transparent',
                      borderTopColor: '#FFFFFF',
                      marginTop: -0.5,
                    }}
                  />
                  <View
                    style={{
                      width: 5,
                      height: 2,
                      borderRadius: 2,
                      backgroundColor: 'rgba(0, 0, 0, 0.3)',
                      marginTop: 1,
                    }}
                  />
                </View>

                {/* Floating Header */}
                <View
                  style={{
                    position: 'absolute',
                    top: Math.max(insets.top, 16) + 8,
                    left: 16,
                    right: 16,
                    backgroundColor: 'rgba(255, 255, 255, 0.94)',
                    borderRadius: 24,
                    padding: 14,
                    zIndex: 50,
                    ...softShadow({ color: '#000000', opacity: 0.05, radius: 10, offsetY: 2 }),
                  }}
                >
                  <View className="flex-row items-center justify-between mb-3">
                    <Pressable
                      onPress={() => setIsAddAddressModalVisible(false)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      className="w-9 h-9 items-center justify-center rounded-full bg-[#F1F5F9]"
                    >
                      <Ionicons name="chevron-back" size={18} color="#0F172A" />
                    </Pressable>
                    <View className="items-center flex-1 mx-2">
                      <Text
                        className="text-[#0F172A] text-[15px] tracking-tight"
                        style={{ fontFamily: 'Outfit_700Bold' }}
                      >
                        Set Training Location
                      </Text>
                    </View>
                    <View className="w-9" />
                  </View>

                  <View className="flex-row items-center bg-[#F1F5F9] px-3.5 h-11 rounded-2xl">
                    <Feather name="search" size={15} color="#94A3B8" />
                    <TextInput
                      maxLength={250}
                      placeholder="Search location, street, area..."
                      placeholderTextColor="#94A3B8"
                      selectionColor="#0F172A"
                      value={searchQuery}
                      onChangeText={(t) => handleSearchTextChange(t)}
                      className="flex-1 ml-2.5"
                      style={{
                        fontFamily: 'Outfit_500Medium',
                        fontSize: 13,
                        color: '#0F172A',
                        paddingVertical: 0,
                      }}
                    />
                    {searchQuery.trim().length > 0 && (
                      <Pressable
                        onPress={() => handleSearchTextChange('')}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        className="w-5 h-5 rounded-full bg-[#CBD5E1] items-center justify-center"
                      >
                        <Feather name="x" size={12} color="#475569" />
                      </Pressable>
                    )}
                  </View>

                  {showSearchDropdown && googleSuggestions.length > 0 && (
                    <ScrollView
                      style={{ maxHeight: 200 }}
                      keyboardShouldPersistTaps="handled"
                      showsVerticalScrollIndicator={false}
                      className="mt-2 border-t border-zinc-100"
                    >
                      {googleSuggestions.map((item, idx) => (
                        <Pressable
                          key={idx}
                          onPress={() => handleSelectGoogleSuggestion(item)}
                          className="py-3 border-b border-zinc-100 flex-row justify-between items-center bg-white"
                        >
                          <View className="flex-1 pr-2 gap-0.5">
                            <Text className="text-zinc-900 text-xs font-bold">
                              {item.mainText || item.description}
                            </Text>
                            {!!item.secondaryText && (
                              <Text className="text-zinc-500 text-[10px] font-semibold">
                                {item.secondaryText}
                              </Text>
                            )}
                          </View>
                          <Feather name="arrow-up-left" size={12} color="#9CA3AF" />
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}
                </View>

                {/* Floating Current Location Button */}
                <Pressable
                  onPress={onPressGps}
                  disabled={isLocatingGps}
                  style={{
                    position: 'absolute',
                    bottom: Math.max(insets.bottom, 16) + 215,
                    right: 16,
                    width: 48,
                    height: 48,
                    borderRadius: 24,
                    backgroundColor: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                    ...softShadow({ color: '#0F172A', opacity: 0.12, radius: 10, offsetY: 4 }),
                    zIndex: 30,
                  }}
                >
                  {isLocatingGps ? (
                    <Loading size="small" color="#0F172A" />
                  ) : (
                    <Ionicons name="locate" size={20} color="#0F172A" />
                  )}
                </Pressable>

                {/* Bottom Sheet Address Panel */}
                <View
                  style={{
                    position: 'absolute',
                    bottom: Math.max(insets.bottom + 8, Platform.OS === 'android' ? 20 : 16),
                    left: 16,
                    right: 16,
                    backgroundColor: '#FFFFFF',
                    borderRadius: 28,
                    paddingHorizontal: 20,
                    paddingVertical: 18,
                    ...softShadow({ color: '#0F172A', opacity: 0.08, radius: 16, offsetY: 6 }),
                    zIndex: 30,
                  }}
                >
                  <View className="flex-row items-center justify-between mb-2">
                    <View className="flex-row items-center gap-2">
                      <Ionicons name="location" size={16} color="#E11D48" />
                      <Text
                        className="text-[#0F172A] text-[12px] uppercase tracking-[1.2px]"
                        style={{ fontFamily: 'Outfit_700Bold' }}
                      >
                        SELECTED LOCATION
                      </Text>
                    </View>
                    <View
                      className={`px-2.5 py-1 rounded-full border ${
                        isLocationOutsideCoverage
                          ? 'bg-[#FFF1F2] border-[#FECDD3]'
                          : 'bg-[#ECFDF5] border-[#A7F3D0]'
                      }`}
                    >
                      <Text
                        className={`text-[11px] ${
                          isLocationOutsideCoverage ? 'text-[#E11D48]' : 'text-[#059669]'
                        }`}
                        style={{ fontFamily: 'Outfit_600SemiBold' }}
                      >
                        {isLocationOutsideCoverage ? '• Outside Area' : '• Serviceable Zone'}
                      </Text>
                    </View>
                  </View>

                  <Text
                    className="text-[#475569] text-[13px] leading-[20px] mb-4"
                    style={{ fontFamily: 'Outfit_400Regular' }}
                  >
                    {isReverseGeocoding
                      ? 'Fetching address details...'
                      : !hasConfirmedSearchSelection && !isPinSelectionAuthoritative
                      ? 'Select location or move pin on map'
                      : searchQuery || resolvedPlaceName || 'Select location on map'}
                  </Text>

                  <Pressable
                    disabled={
                      isReverseGeocoding ||
                      isLocationOutsideCoverage ||
                      (!hasConfirmedSearchSelection && !isPinSelectionAuthoritative)
                    }
                    onPress={() => {
                      if (isLocationOutsideCoverage) {
                        showMaterialAlert(
                          'Outside Service Area',
                          'Sorry, Virla is not yet available in this area.'
                        );
                        return;
                      }
                      setIsMapConfirmed(true);
                      if (
                        resolvedPlaceName &&
                        resolvedPlaceName !== 'Selected Location' &&
                        !/^\d/.test(resolvedPlaceName) &&
                        !resolvedPlaceName.includes('°')
                      ) {
                        setNewBuildingName(resolvedPlaceName);
                      } else {
                        setNewBuildingName('');
                      }
                      setAddAddressStep(2);
                    }}
                    style={{
                      height: 50,
                      borderRadius: 25,
                    }}
                    className={`w-full items-center justify-center flex-row gap-2 ${
                      isReverseGeocoding ||
                      isLocationOutsideCoverage ||
                      (!hasConfirmedSearchSelection && !isPinSelectionAuthoritative)
                        ? 'bg-[#E2E8F0]'
                        : 'bg-[#0F172A]'
                    }`}
                  >
                    {isReverseGeocoding ? (
                      <Loading size="small" color="#64748B" />
                    ) : (
                      <Text
                        className={`text-[13px] uppercase tracking-[1.2px] ${
                          isReverseGeocoding ||
                          isLocationOutsideCoverage ||
                          (!hasConfirmedSearchSelection && !isPinSelectionAuthoritative)
                            ? 'text-[#64748B]'
                            : 'text-white'
                        }`}
                        style={{ fontFamily: 'Outfit_700Bold' }}
                      >
                        CONFIRM LOCATION
                      </Text>
                    )}
                  </Pressable>
                </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* STAGE 2: ADDRESS DETAILS FULL-SCREEN MODAL */}
      <Modal
        visible={isAddAddressModalVisible && addAddressStep === 2}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setAddAddressStep(1)}
      >
        <View style={{ flex: 1, backgroundColor: '#FAFAFC' }}>
          <StatusBar style="dark" />
          <View
            style={{ paddingTop: insets.top }}
            className="bg-[#FAFAFC]"
          >
            <View className="h-14 flex-row items-center px-5 justify-between">
              <Pressable
                onPress={() => setAddAddressStep(1)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                className="w-9 h-9 items-center justify-center rounded-full bg-[#F1F5F9]"
              >
                <Ionicons name="chevron-back" size={18} color="#0F172A" />
              </Pressable>
              <View className="items-center flex-1 mx-2">
                <View className="flex-row items-center gap-1.5">
                  <View className="w-1.5 h-1.5 rounded-full bg-[#E11D48]" />
                  <Text
                    style={{ fontFamily: 'Outfit_700Bold', letterSpacing: 1.8 }}
                    className="text-[#64748B] text-[10px] uppercase"
                  >
                    TRAINING LOCATION
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: 'Outfit_700Bold' }}
                  className="text-[#0F172A] text-[16px] tracking-tight mt-0.5"
                >
                  Address Details
                </Text>
              </View>
              <View className="w-9" />
            </View>
          </View>

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={{ flex: 1, backgroundColor: '#FAFAFC' }}
          >
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: 20,
                paddingTop: 20,
                paddingBottom: Math.max(insets.bottom + 32, 60),
              }}
              className="flex-1 bg-[#FAFAFC]"
            >
              <View className="gap-6">
                <View className="gap-2">
                  <View className="flex-row items-center justify-between">
                    <Text
                      className="text-[#64748B] text-[11px] uppercase tracking-[1.4px] pl-0.5"
                      style={{ fontFamily: 'Outfit_700Bold' }}
                    >
                      CONFIRMED LOCATION
                    </Text>
                    <Pressable
                      onPress={() => setAddAddressStep(1)}
                      className="flex-row items-center gap-1"
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Feather name="edit-2" size={11} color="#E11D48" />
                      <Text
                        className="text-[#E11D48] text-[11px] uppercase tracking-wider"
                        style={{ fontFamily: 'Outfit_700Bold' }}
                      >
                        CHANGE
                      </Text>
                    </Pressable>
                  </View>
                  <View className="bg-white border border-[#E2E8F0] p-4 rounded-2xl flex-row items-start gap-3">
                    <View className="w-9 h-9 rounded-full bg-[#FFF1F2] items-center justify-center mt-0.5">
                      <Ionicons name="location-outline" size={18} color="#E11D48" />
                    </View>
                    <View className="flex-1">
                      <Text
                        className="text-[#0F172A] text-[13px] mb-0.5 uppercase tracking-tight"
                        style={{ fontFamily: 'Outfit_700Bold' }}
                      >
                        {resolvedPlaceName}
                      </Text>
                      <Text
                        className="text-[#64748B] text-[12px] leading-relaxed"
                        style={{ fontFamily: 'Outfit_400Regular' }}
                      >
                        {searchQuery}
                      </Text>
                    </View>
                  </View>
                </View>

                <View className="gap-4">
                  <Text
                    className="text-[#64748B] text-[11px] uppercase tracking-[1.4px] pl-0.5"
                    style={{ fontFamily: 'Outfit_700Bold' }}
                  >
                    HOUSE & STREET DETAILS
                  </Text>
                  <View className="gap-3.5">
                    <View className="gap-1.5">
                      <View className="flex-row items-center justify-between">
                        <View className="flex-row items-center gap-1">
                          <Text
                            className="text-[#0F172A] text-[11px] uppercase tracking-wider pl-0.5"
                            style={{ fontFamily: 'Outfit_700Bold' }}
                          >
                            FLAT / HOUSE NO.
                          </Text>
                          <Text className="text-[#E11D48] text-xs" style={{ fontFamily: 'Outfit_700Bold' }}>*</Text>
                        </View>
                        <Text
                          className="text-[#E11D48] text-[10px] uppercase tracking-wider"
                          style={{ fontFamily: 'Outfit_700Bold' }}
                        >
                          REQUIRED
                        </Text>
                      </View>
                      <TextInput
                        value={newHouseNo}
                        onChangeText={(text) => {
                          setNewHouseNo(text);
                          if (!addressFieldTouched.houseNo) {
                            setAddressFieldTouched((prev) => ({ ...prev, houseNo: true }));
                          }
                        }}
                        onBlur={() =>
                          setAddressFieldTouched((prev) => ({ ...prev, houseNo: true }))
                        }
                        placeholder="Enter flat or house number (e.g. 401, A-12)"
                        placeholderTextColor="#94A3B8"
                        maxLength={30}
                        style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, color: '#0F172A' }}
                        className={`h-12 border px-4 rounded-2xl ${
                          showAddressHouseError
                            ? 'border-[#E11D48] bg-rose-50/20'
                            : 'border-[#E2E8F0] bg-white'
                        }`}
                      />
                      {showAddressHouseError && (
                        <View className="flex-row items-center gap-1 pl-0.5 mt-0.5">
                          <Feather name="alert-circle" size={11} color="#E11D48" />
                          <Text className="text-[#E11D48] text-[11px]" style={{ fontFamily: 'Outfit_600SemiBold' }}>
                            {addressHouseError}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View className="gap-1.5">
                      <View className="flex-row items-center justify-between">
                        <View className="flex-row items-center gap-1">
                          <Text
                            className="text-[#0F172A] text-[11px] uppercase tracking-wider pl-0.5"
                            style={{ fontFamily: 'Outfit_700Bold' }}
                          >
                            BUILDING / SOCIETY NAME
                          </Text>
                          <Text className="text-[#E11D48] text-xs" style={{ fontFamily: 'Outfit_700Bold' }}>*</Text>
                        </View>
                        <Text
                          className="text-[#E11D48] text-[10px] uppercase tracking-wider"
                          style={{ fontFamily: 'Outfit_700Bold' }}
                        >
                          REQUIRED
                        </Text>
                      </View>
                      <TextInput
                        value={newBuildingName}
                        onChangeText={(text) => {
                          setNewBuildingName(text);
                          if (!addressFieldTouched.buildingName) {
                            setAddressFieldTouched((prev) => ({ ...prev, buildingName: true }));
                          }
                        }}
                        onBlur={() =>
                          setAddressFieldTouched((prev) => ({ ...prev, buildingName: true }))
                        }
                        placeholder="Enter building or society name (e.g. Oberoi Woods)"
                        placeholderTextColor="#94A3B8"
                        maxLength={80}
                        style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, color: '#0F172A' }}
                        className={`h-12 border px-4 rounded-2xl ${
                          showAddressBuildingError
                            ? 'border-[#E11D48] bg-rose-50/20'
                            : 'border-[#E2E8F0] bg-white'
                        }`}
                      />
                      {showAddressBuildingError && (
                        <View className="flex-row items-center gap-1 pl-0.5 mt-0.5">
                          <Feather name="alert-circle" size={11} color="#E11D48" />
                          <Text className="text-[#E11D48] text-[11px]" style={{ fontFamily: 'Outfit_600SemiBold' }}>
                            {addressBuildingError}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View className="flex-row gap-3">
                      <View className="flex-1 gap-1.5">
                        <View className="flex-row items-center justify-between">
                          <Text
                            className="text-[#0F172A] text-[11px] uppercase tracking-wider pl-0.5"
                            style={{ fontFamily: 'Outfit_700Bold' }}
                          >
                            FLOOR
                          </Text>
                          <Text className="text-[#94A3B8] text-[10px]" style={{ fontFamily: 'Outfit_500Medium' }}>
                            Optional
                          </Text>
                        </View>
                        <TextInput
                          value={newFloor}
                          onChangeText={setNewFloor}
                          placeholder="e.g. 5th Floor"
                          placeholderTextColor="#94A3B8"
                          maxLength={20}
                          style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, color: '#0F172A' }}
                          className="h-12 border border-[#E2E8F0] px-4 rounded-2xl bg-white"
                        />
                      </View>
                      <View className="flex-1 gap-1.5">
                        <View className="flex-row items-center justify-between">
                          <Text
                            className="text-[#0F172A] text-[11px] uppercase tracking-wider pl-0.5"
                            style={{ fontFamily: 'Outfit_700Bold' }}
                          >
                            TOWER / WING
                          </Text>
                          <Text className="text-[#94A3B8] text-[10px]" style={{ fontFamily: 'Outfit_500Medium' }}>
                            Optional
                          </Text>
                        </View>
                        <TextInput
                          value={newTower}
                          onChangeText={setNewTower}
                          placeholder="e.g. Wing B"
                          placeholderTextColor="#94A3B8"
                          maxLength={20}
                          style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, color: '#0F172A' }}
                          className="h-12 border border-[#E2E8F0] px-4 rounded-2xl bg-white"
                        />
                      </View>
                    </View>

                    <View className="gap-1.5">
                      <View className="flex-row items-center justify-between">
                        <Text
                          className="text-[#0F172A] text-[11px] uppercase tracking-wider pl-0.5"
                          style={{ fontFamily: 'Outfit_700Bold' }}
                        >
                          LANDMARK
                        </Text>
                        <Text className="text-[#94A3B8] text-[10px]" style={{ fontFamily: 'Outfit_500Medium' }}>
                          Optional
                        </Text>
                      </View>
                      <TextInput
                        value={newLandmark}
                        onChangeText={setNewLandmark}
                        placeholder="e.g. Opposite Citi Mall / Near Gate 2"
                        placeholderTextColor="#94A3B8"
                        maxLength={80}
                        style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, color: '#0F172A' }}
                        className="h-12 border border-[#E2E8F0] px-4 rounded-2xl bg-white"
                      />
                    </View>

                    <View className="gap-1.5">
                      <View className="flex-row items-center justify-between">
                        <Text
                          className="text-[#0F172A] text-[11px] uppercase tracking-wider pl-0.5"
                          style={{ fontFamily: 'Outfit_700Bold' }}
                        >
                          ARRIVAL INSTRUCTIONS
                        </Text>
                        <Text className="text-[#94A3B8] text-[10px]" style={{ fontFamily: 'Outfit_500Medium' }}>
                          Optional
                        </Text>
                      </View>
                      <TextInput
                        value={newArrivalInstructions}
                        onChangeText={setNewArrivalInstructions}
                        placeholder="e.g. Call me when you reach the security gate"
                        placeholderTextColor="#94A3B8"
                        maxLength={200}
                        style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, color: '#0F172A' }}
                        className="h-12 border border-[#E2E8F0] px-4 rounded-2xl bg-white"
                      />
                    </View>
                  </View>
                </View>

                <View className="gap-2.5">
                  <Text
                    className="text-[#64748B] text-[11px] uppercase tracking-[1.4px] pl-0.5"
                    style={{ fontFamily: 'Outfit_700Bold' }}
                  >
                    SAVE ADDRESS AS
                  </Text>
                  <View className="flex-row gap-2">
                    {[
                      { id: 'Home', icon: 'home' },
                      { id: 'Office', icon: 'briefcase' },
                      { id: 'Gym', icon: 'activity' },
                      { id: 'Custom', icon: 'map-pin' },
                    ].map((item) => {
                      const isSel = newAddressLabelType === item.id;
                      return (
                        <Pressable
                          key={item.id}
                          onPress={() => setNewAddressLabelType(item.id as any)}
                          className={`flex-1 py-3 rounded-xl border items-center justify-center flex-row gap-1.5 ${
                            isSel
                              ? 'bg-[#0F172A] border-[#0F172A]'
                              : 'bg-white border-[#E2E8F0]'
                          }`}
                        >
                          <Feather name={item.icon as any} size={13} color={isSel ? '#FFFFFF' : '#0F172A'} />
                          <Text
                            className={`text-[11px] uppercase ${
                              isSel ? 'text-white' : 'text-[#0F172A]'
                            }`}
                            style={{ fontFamily: 'Outfit_700Bold' }}
                          >
                            {item.id}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                      {newAddressLabelType === 'Custom' && (
                        <View className="gap-1.5 mt-1">
                          <View className="flex-row items-center justify-between">
                            <View className="flex-row items-center gap-1">
                              <Text className="text-zinc-700 text-[10px] font-bold uppercase tracking-wider pl-0.5">
                                Custom Label
                              </Text>
                              <Text className="text-red-500 font-black text-xs">*</Text>
                            </View>
                            <Text className="text-red-500 text-[9px] font-black uppercase tracking-wider">
                              Required
                            </Text>
                          </View>
                          <TextInput
                            value={newCustomLabel}
                            onChangeText={(text) => {
                              setNewCustomLabel(text);
                              if (!addressFieldTouched.customLabel) {
                                setAddressFieldTouched((prev) => ({ ...prev, customLabel: true }));
                              }
                            }}
                            onBlur={() =>
                              setAddressFieldTouched((prev) => ({ ...prev, customLabel: true }))
                            }
                            placeholder="Custom label (e.g. Parents, Guest, Studio)"
                            placeholderTextColor="#9CA3AF"
                            maxLength={20}
                            className={`h-12 border px-4 rounded-xl text-xs font-semibold text-zinc-900 ${
                              showAddressCustomLabelError
                                ? 'border-red-500 bg-red-50/20'
                                : 'border-zinc-200/90 bg-zinc-50'
                            }`}
                          />
                          {showAddressCustomLabelError && (
                            <View className="flex-row items-center gap-1 pl-0.5 mt-0.5">
                              <Feather name="alert-circle" size={11} color="#EF4444" />
                              <Text className="text-red-500 text-[10px] font-bold">
                                {addressCustomLabelError}
                              </Text>
                            </View>
                          )}
                        </View>
                      )}
                    </View>

                    <View className="gap-2">
                      <Text
                        className="text-[#64748B] text-[11px] uppercase tracking-[1.4px] pl-0.5"
                        style={{ fontFamily: 'Outfit_700Bold' }}
                      >
                        RECEIVER DETAILS
                      </Text>
                      <View className="bg-white border border-[#E2E8F0] p-4 rounded-2xl gap-2.5">
                        <View className="flex-row justify-between items-center">
                          <Text
                            className="text-[#64748B] text-[11px] uppercase tracking-wider"
                            style={{ fontFamily: 'Outfit_600SemiBold' }}
                          >
                            NAME
                          </Text>
                          <Text
                            className="text-[#0F172A] text-[13px]"
                            style={{ fontFamily: 'Outfit_600SemiBold' }}
                          >
                            {user.name}
                          </Text>
                        </View>
                        <View className="flex-row justify-between items-center border-t border-[#E2E8F0] pt-2.5 mt-1">
                          <Text
                            className="text-[#64748B] text-[11px] uppercase tracking-wider"
                            style={{ fontFamily: 'Outfit_600SemiBold' }}
                          >
                            PHONE
                          </Text>
                          <Text
                            className="text-[#0F172A] text-[13px]"
                            style={{ fontFamily: 'Outfit_600SemiBold' }}
                          >
                            {Database.schema.users.find((u) => u.id === user?.id)?.phone ||
                              'No phone number'}
                          </Text>
                        </View>
                      </View>
                      <Text
                        className="text-[#94A3B8] text-[11px] pl-0.5"
                        style={{ fontFamily: 'Outfit_400Regular' }}
                      >
                        To edit receiver details, update profile settings.
                      </Text>
                    </View>

                    {isActiveCoordsServed !== null && (
                      <View
                        className={`flex-row items-center gap-2 px-3 py-2.5 rounded-2xl border ${
                          isActiveCoordsServed
                            ? 'bg-emerald-50 border-emerald-200'
                            : 'bg-rose-50 border-rose-200'
                        }`}
                      >
                        <Ionicons
                          name={isActiveCoordsServed ? 'shield-checkmark' : 'close-circle'}
                          size={14}
                          color={isActiveCoordsServed ? '#059669' : '#E11D48'}
                        />
                        <Text
                          className={`text-[10px] font-black uppercase tracking-wider ${
                            isActiveCoordsServed ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {isActiveCoordsServed
                            ? 'Virla Service Area Active'
                            : 'Outside Virla Service Area'}
                        </Text>
                      </View>
                    )}

                    <Pressable
                      disabled={isSavingAddress}
                      onPress={async () => {
                        if (isSavingAddress) return;
                        setAddressFormAttempted(true);

                        const houseErr = validateHouseNo(newHouseNo);
                        if (houseErr) {
                          showMaterialAlert('Flat / House No. Required', houseErr);
                          return;
                        }

                        const bldgErr = validateBuildingName(newBuildingName);
                        if (bldgErr) {
                          showMaterialAlert('Building / Society Required', bldgErr);
                          return;
                        }

                        const customErr = validateCustomLabel(newCustomLabel, newAddressLabelType);
                        if (customErr) {
                          showMaterialAlert('Custom Label Required', customErr);
                          return;
                        }

                        if (
                          !activeCoords.lat ||
                          !activeCoords.lng ||
                          activeCoords.lat === 0 ||
                          activeCoords.lng === 0
                        ) {
                          showMaterialAlert(
                            'Validation Error',
                            'Verified location coordinates are missing. Please confirm your location on the map.'
                          );
                          return;
                        }
                        if (
                          activeCoords.lat < -90 ||
                          activeCoords.lat > 90 ||
                          activeCoords.lng < -180 ||
                          activeCoords.lng > 180
                        ) {
                          showMaterialAlert(
                            'Validation Error',
                            'Invalid location coordinates detected. Please confirm your location on the map again.'
                          );
                          return;
                        }
                        if (!isMapConfirmed) {
                          showMaterialAlert(
                            'Validation Error',
                            'Please confirm your location pin on the map.'
                          );
                          return;
                        }
                        if (placeId && placeId.startsWith('mock-')) {
                          showMaterialAlert(
                            'Location Not Verified',
                            'Ye location Google se verify nahi hui. Search se apna asli address chunein ya map par pin karein.'
                          );
                          return;
                        }
                        if (isActiveCoordsServed === false) {
                          showMaterialAlert(
                            'Outside Service Area',
                            'Sorry, Virla is not yet available in this area. Pick a location closer to our trainers.'
                          );
                          return;
                        }

                        const finalLabel = (
                          newAddressLabelType === 'Custom'
                            ? newCustomLabel.trim() || 'Custom'
                            : newAddressLabelType
                        ) as 'Home' | 'Office' | 'Gym' | 'Custom';

                        const displayBuilding = newTower.trim()
                          ? `${newBuildingName.trim()} (${newTower.trim()})`
                          : newBuildingName.trim();
                        const fullBuilding = `${newHouseNo.trim()}, ${displayBuilding}`;
                        const fullStreet = [
                          newFloor.trim() ? `${newFloor.trim()}` : '',
                          searchQuery.trim(),
                        ]
                          .filter(Boolean)
                          .join(', ');

                        setIsSavingAddress(true);
                        try {
                          const added = await addAddress({
                            label: finalLabel,
                            building: fullBuilding,
                            street: fullStreet,
                            landmark: newLandmark.trim(),
                            city: 'Mumbai',
                            pinCode: '',
                            isDefault: false,
                            lat: activeCoords.lat,
                            lng: activeCoords.lng,
                            apartment: newHouseNo.trim(),
                            floor: newFloor.trim(),
                            notes: newArrivalInstructions.trim(),
                            placeId: placeId || undefined,
                          });

                          setSelectedAddressId(added.id);
                          showMaterialAlert(
                            'Address Saved 🏠',
                            'Your training venue has been successfully saved with exact GPS coordinates.',
                            () => setIsAddAddressModalVisible(false)
                          );
                        } catch (err: any) {
                          console.error('[DIAGNOSTIC] Saving address failed:', err);
                          showMaterialAlert(
                            'Save Failed',
                            `Database error: ${err?.message || 'Could not persist location.'}`
                          );
                        } finally {
                          setIsSavingAddress(false);
                        }
                      }}
                      android_ripple={{ color: 'rgba(255, 255, 255, 0.2)' }}
                      className={`w-full h-14 rounded-full items-center justify-center mt-2 ${
                        isAddressFormValid ? 'bg-[#0F172A]' : 'bg-[#0F172A]'
                      }`}
                      style={
                        isAddressFormValid
                          ? softShadow({ color: '#0F172A', opacity: 0.15, radius: 6, offsetY: 3 })
                          : undefined
                      }
                    >
                      {isSavingAddress ? (
                        <Loading size="small" color="#FFFFFF" />
                      ) : (
                        <Text
                          className="text-[13px] uppercase tracking-[1.2px] text-white"
                          style={{ fontFamily: 'Outfit_700Bold' }}
                        >
                          SAVE & CONTINUE
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </ScrollView>
              </KeyboardAvoidingView>
        </View>
      </Modal>

      <NativeAlertDialog
        visible={alertState.visible}
        title={alertState.title}
        message={alertState.message}
        confirmText="OK"
        onConfirm={alertState.onConfirm}
        onClose={() => setAlertState((prev) => ({ ...prev, visible: false }))}
      />
    </View>
  );
});
