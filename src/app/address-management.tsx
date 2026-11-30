import { NativeSwitch } from '../components/NativeSwitch';
import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, Pressable, TextInput, Alert, KeyboardAvoidingView, Platform, TextStyle, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';
import { useUserProfileStore, SavedAddress } from '../store/userProfileStore';
import { Ionicons, Feather } from '@expo/vector-icons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { fetchGooglePlacesAutocomplete, fetchGooglePlaceDetails, isValidServiceCoord, reverseGeocodeCoords, AutocompleteSuggestion, getCurrentLocationCoords } from '../utils/distance';
import { useCoachStore } from '../store/coachStore';
import { isAreaServedByAnyTrainer } from '../utils/serviceArea';
import { digitsOnly } from '../utils/inputSafety';
import { softShadow } from '../utils/shadows';

const FIELD_LABEL_STYLE: TextStyle = {
  fontFamily: 'Outfit_700Bold',
  fontSize: 10,
  lineHeight: 14,
  letterSpacing: 0.8,
  color: '#64748B',
  textTransform: 'uppercase',
};

const CARD_SURFACE_STYLE: ViewStyle = {
  backgroundColor: '#FFFFFF',
  borderRadius: 24,
  borderWidth: 1,
  borderColor: '#E2E8F0',
  padding: 20,
  ...softShadow({ color: '#0F172A', opacity: 0.04, radius: 12, offsetY: 2 }),
};

const getInputStyle = (isFocused: boolean): TextStyle => ({
  fontFamily: 'Inter_400Regular',
  fontSize: 13,
  lineHeight: 19,
  color: '#0F172A',
  backgroundColor: '#FFFFFF',
  borderRadius: 16,
  borderWidth: isFocused ? 1.5 : 1,
  borderColor: isFocused ? '#E11D48' : '#E2E8F0',
  paddingHorizontal: 14,
  paddingVertical: 12,
});

export default function AddressManagementScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { addresses, addAddress, updateAddress, deleteAddress, setDefaultAddress } = useUserProfileStore();
  const coaches = useCoachStore((state) => state.coaches);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // Form states
  const [label, setLabel] = useState<'Home' | 'Office' | 'Gym' | 'Custom'>('Home');
  const [name, setName] = useState('');
  const [building, setBuilding] = useState('');
  const [street, setStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  // New location-based states
  const [lat, setLat] = useState<number | undefined>(undefined);
  const [lng, setLng] = useState<number | undefined>(undefined);
  const [placeId, setPlaceId] = useState('');
  
  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Array<AutocompleteSuggestion>>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [sessionToken, setSessionToken] = useState('');

  // Generate session token on form open
  useEffect(() => {
    if (!showForm) return;
    const timer = setTimeout(() => {
      setSessionToken(Math.random().toString(36).substring(2, 15) + Date.now().toString());
    }, 0);
    return () => clearTimeout(timer);
  }, [showForm]);

  // Debounced search query autocomplete
  useEffect(() => {
    if (searchQuery.trim().length < 3) {
      const clearTimer = setTimeout(() => {
        setSuggestions([]);
      }, 0);
      return () => clearTimeout(clearTimer);
    }
    let active = true;
    const controller = new AbortController();
    const delay = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetchGooglePlacesAutocomplete(searchQuery, sessionToken, controller.signal);
        if (active) {
          setSuggestions(res);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') console.warn('Autocomplete fetch failed:', err);
      } finally {
        if (active) {
          setIsSearching(false);
        }
      }
    }, 350);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(delay);
    };
  }, [searchQuery, sessionToken]);

  useEffect(() => {
    useCoachStore.getState().syncFromDB();
  }, []);

  // Service area = any trainer base within that trainer's radius (max 5 km) — same rule as booking.
  // An empty coach list is treated as unknown, never as "outside", so a cold start cannot block a save.
  const isOutsideCoverage = useMemo(() => {
    if (!coaches.length) return false;
    if (lat === undefined || lng === undefined || lat === 0 || lng === 0) return false;
    return !isAreaServedByAnyTrainer(lat, lng, coaches);
  }, [coaches, lat, lng]);

  const handleUseCurrentLocation = async () => {
    setIsSearching(true);
    try {
      const coords = await getCurrentLocationCoords();
      const { latitude, longitude } = coords;
      const res = await reverseGeocodeCoords(latitude, longitude);

      setLat(latitude);
      setLng(longitude);
      setPlaceId(res.placeId || '');
      setStreet(res.address);
      setSearchQuery(res.address);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to get current location.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectSuggestion = async (suggestion: AutocompleteSuggestion) => {
    setIsSearching(true);
    setSuggestions([]);
    try {
      const details = await fetchGooglePlaceDetails(suggestion.placeId);
      if (!isValidServiceCoord(details.latitude, details.longitude)) {
        throw new Error('Is address ke sahi coordinates nahi mile. Dobara try karein.');
      }
      setLat(details.latitude);
      setLng(details.longitude);
      setPlaceId(suggestion.placeId);
      setStreet(details.address);
      setSearchQuery(details.address);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to load place details.');
    } finally {
      setIsSearching(false);
    }
  };

  const resetForm = () => {
    setLabel('Home');
    setName('');
    setBuilding('');
    setStreet('');
    setLandmark('');
    setCity('');
    setPinCode('');
    setIsDefault(false);
    setLat(undefined);
    setLng(undefined);
    setPlaceId('');
    setSearchQuery('');
    setSuggestions([]);
    setEditingId(null);
    setShowForm(false);
  };

  const handleSave = () => {
    if (!name.trim() || !building.trim() || !street.trim() || !city.trim() || !pinCode.trim()) {
      Alert.alert('Incomplete Form', 'Please fill in Name, Building, Street, City, and PIN Code.');
      return;
    }
    if (lat === undefined || lng === undefined || lat === 0 || lng === 0) {
      Alert.alert('Location Required', 'Please resolve your coordinates by using Current Location or selecting an autocomplete suggestion.');
      return;
    }
    if (placeId && placeId.startsWith('mock-')) {
      Alert.alert('Location Not Verified', 'Ye location Google se verify nahi hui. Search se apna asli address chunein ya map par pin karein.');
      return;
    }
    if (coaches.length > 0 && !isAreaServedByAnyTrainer(lat, lng, coaches)) {
      Alert.alert('Outside Service Area', 'Sorry, Virla is not yet available in this area. Try another address closer to our trainers.');
      return;
    }

    const payload = {
      label,
      name: name.trim(),
      building: building.trim(),
      street: street.trim(),
      landmark: landmark.trim(),
      city: city.trim(),
      pinCode: pinCode.trim(),
      isDefault,
      lat,
      lng,
      placeId,
      gpsPlaceholder: `${lat.toFixed(5)}, ${lng.toFixed(5)}`
    };

    if (editingId) {
      updateAddress(editingId, payload);
      Alert.alert('Success', 'Address updated successfully.');
    } else {
      addAddress(payload);
      Alert.alert('Success', 'New address added successfully.');
    }

    resetForm();
  };

  const handleEdit = (addr: SavedAddress) => {
    setEditingId(addr.id);
    setLabel(addr.label);
    setName(addr.name);
    setBuilding(addr.building);
    setStreet(addr.street);
    setLandmark(addr.landmark || '');
    setCity(addr.city);
    setPinCode(addr.pinCode);
    setIsDefault(addr.isDefault);
    setLat(addr.lat);
    setLng(addr.lng);
    setPlaceId(addr.placeId || '');
    setSearchQuery(addr.street);
    setShowForm(true);
  };

  const handleDelete = (id: string) => {
    Alert.alert(
      'Delete Address',
      'Are you sure you want to remove this address?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteAddress(id);
            Alert.alert('Deleted', 'Address removed successfully.');
          }
        }
      ]
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#F8F9FA' }}>
      <StatusBar style="dark" />

      {/* Header with Botanical Concierge Watermark */}
      <View
        style={{
          paddingTop: insets.top,
          backgroundColor: '#F8F9FA',
          borderBottomWidth: 1,
          borderBottomColor: 'rgba(226, 232, 240, 0.7)',
          overflow: 'hidden',
        }}
      >
        {/* Subtle Botanical Leaf Watermark Accent */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            right: -24,
            top: -32,
            width: 176,
            height: 176,
            opacity: 0.06,
            transform: [{ rotate: '12deg' }],
            zIndex: 0,
          }}
        >
          <Svg width="100%" height="100%" viewBox="0 0 200 200" fill="none">
            <Path
              d="M100 0 C120 40 180 80 190 130 C198 170 170 195 130 195 C75 195 40 150 35 110 C30 70 70 30 100 0 Z M98 25 C78 70 65 110 70 145 C75 180 110 180 128 175 C98 135 105 85 98 25 Z"
              fill="#0F172A"
            />
          </Svg>
        </View>

        <View
          style={{
            height: 64,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            zIndex: 10,
          }}
        >
          {/* Back & Navigation Title */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
            <Pressable
              onPress={() => router.back()}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={({ pressed }) => ({
                width: 40,
                height: 40,
                borderRadius: 9999,
                backgroundColor: pressed ? '#F1F5F9' : '#FFFFFF',
                borderWidth: 1,
                borderColor: '#E2E8F0',
                alignItems: 'center',
                justifyContent: 'center',
                transform: [{ scale: pressed ? 0.95 : 1 }],
                ...softShadow({ color: '#0F172A', opacity: 0.04, radius: 6, offsetY: 1 }),
              })}
            >
              <Ionicons name="arrow-back" size={20} color="#0F172A" />
            </Pressable>

            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 6, height: 6, borderRadius: 9999, backgroundColor: '#E11D48' }} />
                <Text
                  style={{
                    fontFamily: 'Outfit_700Bold',
                    fontSize: 10,
                    lineHeight: 14,
                    letterSpacing: 1.0,
                    color: '#64748B',
                    textTransform: 'uppercase',
                  }}
                >
                  VIRLA PLACES
                </Text>
              </View>
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: 'Outfit_700Bold',
                  fontSize: 16,
                  lineHeight: 22,
                  letterSpacing: -0.2,
                  color: '#0F172A',
                }}
              >
                Saved Addresses
              </Text>
            </View>
          </View>

          {/* Top-right: + Add New pill OR Cancel text */}
          {showForm ? (
            <Pressable
              onPress={resetForm}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text
                style={{
                  fontFamily: 'Outfit_600SemiBold',
                  fontSize: 13,
                  lineHeight: 18,
                  color: '#64748B',
                }}
              >
                Cancel
              </Text>
            </Pressable>
          ) : (
            <View
              style={{
                height: 36,
                paddingHorizontal: 14,
                borderRadius: 9999,
                backgroundColor: '#E11D48',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                ...softShadow({ color: '#E11D48', opacity: 0.2, radius: 8, offsetY: 2 }),
              }}
            >
              <Pressable
                onPress={() => setShowForm(true)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                <Feather name="plus" size={15} color="#FFFFFF" />
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: 'Outfit_600SemiBold',
                    fontSize: 12,
                    lineHeight: 16,
                    letterSpacing: 0.3,
                    color: '#FFFFFF',
                  }}
                >
                  Add New
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 18,
            paddingBottom: Math.max(insets.bottom + 24, 36),
          }}
        >
          <View>
            {/* Hero / Section Title Intro */}
            <View style={{ paddingBottom: 20 }}>
              <Text
                style={{
                  fontFamily: 'Outfit_700Bold',
                  fontSize: 24,
                  lineHeight: 30,
                  letterSpacing: -0.3,
                  color: '#0F172A',
                }}
              >
                Addresses
              </Text>
              <Text
                style={{
                  fontFamily: 'Inter_400Regular',
                  fontSize: 13,
                  lineHeight: 20,
                  color: '#475569',
                  marginTop: 4,
                }}
              >
                Add, edit, or set default delivery addresses for fitness sessions at home or work.
              </Text>
            </View>

            {showForm ? (
              /* Add/Edit Form Panel */
              <View style={CARD_SURFACE_STYLE} className="gap-4">
                <View style={{ paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}>
                  <Text
                    style={{
                      fontFamily: 'Outfit_700Bold',
                      fontSize: 16,
                      lineHeight: 22,
                      color: '#0F172A',
                    }}
                  >
                    {editingId ? 'Edit Address' : 'New Address'}
                  </Text>
                  <Text style={{ fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 18, color: '#64748B', marginTop: 2 }}>
                    Used for doorstep trainer arrival and service coverage checks.
                  </Text>
                </View>

                {/* Label Category Selection */}
                <View className="gap-2">
                  <Text style={FIELD_LABEL_STYLE}>Address Label</Text>
                  <View className="flex-row flex-wrap gap-2">
                    {(['Home', 'Office', 'Gym', 'Custom'] as const).map((l) => {
                      const isSelected = label === l;
                      return (
                        <Pressable
                          key={l}
                          onPress={() => setLabel(l)}
                          style={{
                            height: 34,
                            paddingHorizontal: 14,
                            borderRadius: 9999,
                            borderWidth: 1,
                            borderColor: isSelected ? '#0F172A' : '#E2E8F0',
                            backgroundColor: isSelected ? '#0F172A' : '#FFFFFF',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: 'Outfit_600SemiBold',
                              fontSize: 12,
                              lineHeight: 16,
                              color: isSelected ? '#FFFFFF' : '#475569',
                            }}
                          >
                            {l}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View className="gap-1.5">
                  <Text style={FIELD_LABEL_STYLE}>Location Nickname</Text>
                  <TextInput
                    maxLength={250}
                    value={name}
                    onChangeText={setName}
                    onFocus={() => setFocusedField('name')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="e.g. Home, Workplace / Office"
                    placeholderTextColor="#94A3B8"
                    style={getInputStyle(focusedField === 'name')}
                  />
                </View>

                <View className="gap-1.5">
                  <Text style={FIELD_LABEL_STYLE}>Flat / Building Name</Text>
                  <TextInput
                    maxLength={250}
                    value={building}
                    onChangeText={setBuilding}
                    onFocus={() => setFocusedField('building')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Flat 12A, Sea Tower"
                    placeholderTextColor="#94A3B8"
                    style={getInputStyle(focusedField === 'building')}
                  />
                </View>

                {/* Search Address / Autocomplete */}
                <View
                  style={{
                    backgroundColor: '#F8F9FA',
                    borderColor: '#E2E8F0',
                    borderWidth: 1,
                    borderRadius: 16,
                    padding: 14,
                    gap: 10,
                  }}
                >
                  <Text style={FIELD_LABEL_STYLE}>Resolve Workout Address</Text>

                  <Pressable
                    onPress={handleUseCurrentLocation}
                    disabled={isSearching}
                    style={({ pressed }) => ({
                      backgroundColor: pressed ? '#F1F5F9' : '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderWidth: 1,
                      borderRadius: 9999,
                      paddingVertical: 10,
                      flexDirection: 'row',
                      justifyContent: 'center',
                      alignItems: 'center',
                      gap: 8,
                    })}
                  >
                    <Feather name="navigation" size={13} color="#E11D48" />
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, lineHeight: 16, color: '#0F172A' }}>
                      Use Current Location
                    </Text>
                  </Pressable>

                  <TextInput
                    maxLength={250}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    onFocus={() => setFocusedField('search')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Search address..."
                    placeholderTextColor="#94A3B8"
                    style={getInputStyle(focusedField === 'search')}
                  />

                  {suggestions.length > 0 && (
                    <View
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: 16,
                        borderWidth: 1,
                        borderColor: '#E2E8F0',
                        overflow: 'hidden',
                        maxHeight: 168,
                      }}
                    >
                      {suggestions.map((item, idx) => (
                        <Pressable
                          key={idx}
                          onPress={() => handleSelectSuggestion(item)}
                          style={{
                            padding: 12,
                            borderBottomWidth: idx < suggestions.length - 1 ? 1 : 0,
                            borderBottomColor: '#F1F5F9',
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <Feather name="map-pin" size={12} color="#64748B" />
                          <Text
                            style={{ fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 17, color: '#0F172A', flex: 1 }}
                            numberOfLines={2}
                          >
                            {item.description}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {lat !== undefined && lng !== undefined && (
                    <View className="flex-row items-center gap-1.5">
                      <Ionicons name="checkmark-circle" size={15} color="#059669" />
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, lineHeight: 14, color: '#059669' }}>
                        Location verified
                      </Text>
                    </View>
                  )}

                  {lat !== undefined && lng !== undefined && coaches.length > 0 && (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: 12,
                        borderWidth: 1,
                        backgroundColor: isOutsideCoverage ? '#FFF1F2' : '#ECFDF5',
                        borderColor: isOutsideCoverage ? '#FFE4E6' : '#A7F3D0',
                      }}
                    >
                      <Ionicons
                        name={isOutsideCoverage ? 'close-circle' : 'shield-checkmark'}
                        size={14}
                        color={isOutsideCoverage ? '#E11D48' : '#059669'}
                      />
                      <Text
                        style={{
                          fontFamily: 'Outfit_600SemiBold',
                          fontSize: 11,
                          lineHeight: 14,
                          color: isOutsideCoverage ? '#E11D48' : '#059669',
                        }}
                      >
                        {isOutsideCoverage ? 'Outside Virla Service Area' : 'Doorstep workout access verified'}
                      </Text>
                    </View>
                  )}
                </View>

                <View className="gap-1.5">
                  <Text style={FIELD_LABEL_STYLE}>Street / Locality</Text>
                  <TextInput
                    maxLength={250}
                    value={street}
                    onChangeText={setStreet}
                    onFocus={() => setFocusedField('street')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="e.g. Worli Sea Face road"
                    placeholderTextColor="#94A3B8"
                    style={getInputStyle(focusedField === 'street')}
                  />
                </View>

                <View className="gap-1.5">
                  <Text style={FIELD_LABEL_STYLE}>Access Note / Landmark (Optional)</Text>
                  <TextInput
                    maxLength={250}
                    value={landmark}
                    onChangeText={setLandmark}
                    onFocus={() => setFocusedField('landmark')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="e.g. Reception check-in required"
                    placeholderTextColor="#94A3B8"
                    style={getInputStyle(focusedField === 'landmark')}
                  />
                </View>

                <View className="flex-row gap-3">
                  <View className="flex-1 gap-1.5">
                    <Text style={FIELD_LABEL_STYLE}>City</Text>
                    <TextInput
                      maxLength={250}
                      value={city}
                      onChangeText={setCity}
                      onFocus={() => setFocusedField('city')}
                      onBlur={() => setFocusedField(null)}
                      placeholder="Mumbai"
                      placeholderTextColor="#94A3B8"
                      style={getInputStyle(focusedField === 'city')}
                    />
                  </View>
                  <View className="flex-1 gap-1.5">
                    <Text style={FIELD_LABEL_STYLE}>PIN Code</Text>
                    <TextInput
                      value={pinCode}
                      onChangeText={(v) => setPinCode(digitsOnly(v, 6))}
                      onFocus={() => setFocusedField('pinCode')}
                      onBlur={() => setFocusedField(null)}
                      placeholder="400030"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                      maxLength={6}
                      style={getInputStyle(focusedField === 'pinCode')}
                    />
                  </View>
                </View>

                <View className="flex-row justify-between items-center py-1">
                  <Text style={{ fontFamily: 'Inter_500Medium', fontSize: 13, lineHeight: 18, color: '#0F172A' }}>
                    Set as default address
                  </Text>
                  <NativeSwitch value={isDefault} onValueChange={setIsDefault} />
                </View>

                <Pressable
                  onPress={handleSave}
                  disabled={coaches.length > 0 && isOutsideCoverage}
                  style={({ pressed }) => {
                    const isDisabled = coaches.length > 0 && isOutsideCoverage;
                    return {
                      width: '100%',
                      height: 48,
                      borderRadius: 9999,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginTop: 4,
                      backgroundColor: isDisabled ? '#E2E8F0' : pressed ? '#BE123C' : '#E11D48',
                      transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
                      ...(!isDisabled ? softShadow({ color: '#E11D48', opacity: 0.2, radius: 8, offsetY: 2 }) : {}),
                    };
                  }}
                >
                  <Text
                    style={{
                      fontFamily: 'Outfit_600SemiBold',
                      fontSize: 14,
                      lineHeight: 18,
                      color: coaches.length > 0 && isOutsideCoverage ? '#94A3B8' : '#FFFFFF',
                    }}
                  >
                    {coaches.length > 0 && isOutsideCoverage
                      ? 'Outside Service Area'
                      : (editingId ? 'Update Address' : 'Save Address')}
                  </Text>
                </Pressable>
              </View>
            ) : addresses.length === 0 ? (
              /* Empty State */
              <View style={[CARD_SURFACE_STYLE, { alignItems: 'center', paddingVertical: 32 }]} className="gap-4">
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 9999,
                    backgroundColor: '#F1F5F9',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Feather name="map-pin" size={18} color="#64748B" />
                </View>
                <View className="items-center gap-1">
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 16, lineHeight: 22, color: '#0F172A' }}>
                    No Saved Addresses
                  </Text>
                  <Text style={{ fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 20, color: '#475569', textAlign: 'center' }}>
                    Save your home or office address for faster doorstep session bookings.
                  </Text>
                </View>
                <Pressable
                  onPress={() => setShowForm(true)}
                  style={({ pressed }) => ({
                    height: 44,
                    paddingHorizontal: 24,
                    borderRadius: 9999,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: pressed ? '#BE123C' : '#E11D48',
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                    ...softShadow({ color: '#E11D48', opacity: 0.2, radius: 8, offsetY: 2 }),
                  })}
                >
                  <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13, lineHeight: 18, color: '#FFFFFF' }}>
                    Add New Address
                  </Text>
                </Pressable>
              </View>
            ) : (
              /* Saved Location Cards Stack */
              <View style={{ gap: 14 }}>
                {addresses.map((addr) => {
                  const isVerified = Boolean(addr.lat && addr.lng);
                  const fullAddress = [addr.building, addr.street, addr.city, addr.pinCode].filter(Boolean).join(', ');

                  return (
                    <View key={addr.id} style={CARD_SURFACE_STYLE}>
                      {/* Card Header Row */}
                      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                          <View
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 9999,
                              backgroundColor: '#F1F5F9',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {addr.label === 'Office' ? (
                              <MaterialCommunityIcons name="office-building-outline" size={17} color="#64748B" />
                            ) : addr.label === 'Gym' ? (
                              <MaterialCommunityIcons name="dumbbell" size={16} color="#64748B" />
                            ) : (
                              <Feather name="home" size={16} color="#64748B" />
                            )}
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, flexWrap: 'wrap' }}>
                            <Text
                              style={{
                                fontFamily: 'Outfit_700Bold',
                                fontSize: 16,
                                lineHeight: 22,
                                letterSpacing: -0.2,
                                color: '#0F172A',
                              }}
                            >
                              {addr.name}
                            </Text>
                            {addr.isDefault && (
                              <View
                                style={{
                                  paddingHorizontal: 8,
                                  paddingVertical: 2,
                                  borderRadius: 9999,
                                  backgroundColor: '#FFF1F2',
                                }}
                              >
                                <Text
                                  style={{
                                    fontFamily: 'Outfit_700Bold',
                                    fontSize: 10,
                                    lineHeight: 14,
                                    letterSpacing: 0.6,
                                    color: '#E11D48',
                                    textTransform: 'uppercase',
                                  }}
                                >
                                  Default
                                </Text>
                              </View>
                            )}
                          </View>
                        </View>

                        {isVerified ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 2 }}>
                            <MaterialCommunityIcons name="check-decagram-outline" size={15} color="#059669" />
                            <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, lineHeight: 16, color: '#059669' }}>
                              Verified
                            </Text>
                          </View>
                        ) : (
                          <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, lineHeight: 16, color: '#64748B', paddingTop: 2 }}>
                            {addr.label}
                          </Text>
                        )}
                      </View>

                      {/* Address Body */}
                      <Text
                        style={{
                          fontFamily: 'Inter_400Regular',
                          fontSize: 13,
                          lineHeight: 20,
                          color: '#475569',
                          paddingLeft: 40,
                          marginBottom: 12,
                        }}
                      >
                        {fullAddress}
                      </Text>

                      {/* Subtle Note */}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 40, marginBottom: 16 }}>
                        {addr.landmark ? (
                          <>
                            <Feather name="info" size={14} color="#B45309" />
                            <Text style={{ fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 16, color: '#64748B', flex: 1 }}>
                              {addr.landmark}
                            </Text>
                          </>
                        ) : (
                          <>
                            <MaterialCommunityIcons
                              name={isVerified ? 'dumbbell' : 'information-outline'}
                              size={15}
                              color={isVerified ? '#059669' : '#B45309'}
                            />
                            <Text style={{ fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 16, color: '#64748B', flex: 1 }}>
                              {isVerified ? 'Doorstep workout access verified' : 'Location coordinates pending'}
                            </Text>
                          </>
                        )}
                      </View>

                      {/* Action Row */}
                      <View
                        style={{
                          paddingTop: 12,
                          borderTopWidth: 1,
                          borderTopColor: 'rgba(226, 232, 240, 0.6)',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <View
                            style={{
                              height: 32,
                              paddingHorizontal: 12,
                              borderRadius: 9999,
                              backgroundColor: '#F1F5F9',
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Pressable
                              onPress={() => handleEdit(addr)}
                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                            >
                              <Feather name="edit-2" size={13} color="#64748B" />
                              <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, lineHeight: 16, color: '#0F172A' }}>
                                Edit
                              </Text>
                            </Pressable>
                          </View>

                          {addr.isDefault ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <View style={{ width: 6, height: 6, borderRadius: 9999, backgroundColor: '#E11D48' }} />
                              <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, lineHeight: 16, color: '#64748B' }}>
                                Current default
                              </Text>
                            </View>
                          ) : (
                            <View
                              style={{
                                height: 32,
                                paddingHorizontal: 12,
                                borderRadius: 9999,
                                backgroundColor: '#FFFFFF',
                                borderWidth: 1,
                                borderColor: '#E2E8F0',
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'center',
                                ...softShadow({ color: '#0F172A', opacity: 0.03, radius: 4, offsetY: 1 }),
                              }}
                            >
                              <Pressable
                                onPress={() => setDefaultAddress(addr.id)}
                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                              >
                                <Feather name="circle" size={13} color="#64748B" />
                                <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, lineHeight: 16, color: '#0F172A' }}>
                                  Make Default
                                </Text>
                              </Pressable>
                            </View>
                          )}
                        </View>

                        <Pressable
                          onPress={() => handleDelete(addr.id)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          style={({ pressed }) => ({
                            width: 32,
                            height: 32,
                            borderRadius: 9999,
                            backgroundColor: pressed ? '#FFF1F2' : 'transparent',
                            alignItems: 'center',
                            justifyContent: 'center',
                            transform: [{ scale: pressed ? 0.95 : 1 }],
                          })}
                        >
                          <Feather name="trash-2" size={16} color="#64748B" />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
