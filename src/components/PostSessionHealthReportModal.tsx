import { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, Platform, Alert, Dimensions, Keyboard } from 'react-native';
import { NativeSheet } from './NativeSheet';
import { Feather, Ionicons } from '@expo/vector-icons';
import { Booking } from '../types';

interface PostSessionHealthReportModalProps {
  visible: boolean;
  clientName: string;
  onClose: () => void;
  onSubmit: (report: NonNullable<Booking['questionnaire']>) => Promise<void>;
}

const HEALTH_STATUS_OPTIONS = [
  'Feeling well',
  'Low energy / fatigue',
  'Poor sleep',
  'Muscle soreness',
  'Pain or discomfort',
  'Feeling unwell',
];

const AFFECTED_AREAS_OPTIONS = [
  'Neck / Back',
  'Shoulder',
  'Elbow / Wrist',
  'Hip',
  'Knee',
  'Ankle / Foot',
  'Other',
];

const HEALTH_CHANGE_OPTIONS = [
  'No change',
  'New health concern',
  'Existing concern has improved',
  'Existing concern has worsened',
];

export function PostSessionHealthReportModal({
  visible,
  clientName,
  onClose,
  onSubmit,
}: PostSessionHealthReportModalProps) {
  const sheetHeight = Math.round(Dimensions.get('window').height * 0.88);
  const scrollRef = useRef<ScrollView>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEvt, (e) => setKeyboardHeight(e.endCoordinates?.height || 280));
    const s2 = Keyboard.addListener(hideEvt, () => setKeyboardHeight(0));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);
  // Q1. Current health (multi-select)
  const [selectedHealthStatus, setSelectedHealthStatus] = useState<string[]>([]);

  // Q2. Injury or physical limitation (yes/no)
  const [hasInjury, setHasInjury] = useState<boolean>(false);
  const [selectedAffectedAreas, setSelectedAffectedAreas] = useState<string[]>([]);
  const [injuryDetails, setInjuryDetails] = useState<string>('');

  // Q3. Exercises to avoid / modify (yes/no)
  const [hasModifications, setHasModifications] = useState<boolean>(false);
  const [exercisesAvoidDetails, setExercisesAvoidDetails] = useState<string>('');

  // Q4. Changes since previous session
  const [healthChangeStatus, setHealthChangeStatus] = useState<string>('No change');
  const [healthChangeDetails, setHealthChangeDetails] = useState<string>('');

  // Q5. Important info for next trainer (Mandatory)
  const [nextTrainerInfo, setNextTrainerInfo] = useState<string>('');

  // Q6. Confirmation checkbox
  const [confirmed, setConfirmed] = useState<boolean>(false);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const toggleHealthStatus = (opt: string) => {
    setSelectedHealthStatus((prev) => {
      if (opt === 'Feeling well') {
        return prev.includes('Feeling well') ? [] : ['Feeling well'];
      }
      const filtered = prev.filter((i) => i !== 'Feeling well');
      if (filtered.includes(opt)) {
        const next = filtered.filter((i) => i !== opt);
        return next.length === 0 ? ['Feeling well'] : next;
      }
      return [...filtered, opt];
    });
  };

  const toggleAffectedArea = (area: string) => {
    setSelectedAffectedAreas((prev) =>
      prev.includes(area) ? prev.filter((i) => i !== area) : [...prev, area]
    );
  };

  const handleSubmit = async () => {
    if (selectedHealthStatus.length === 0) {
      Alert.alert('Required Field', "Please answer Question 1: How is the client's current health?");
      return;
    }

    if (hasInjury && selectedAffectedAreas.length === 0 && !injuryDetails.trim()) {
      Alert.alert('Required Field', 'Please specify the affected area or details for the injury reported in Question 2.');
      return;
    }

    if (hasModifications && !exercisesAvoidDetails.trim()) {
      Alert.alert('Required Field', 'Please mention which movements to avoid/modify in Question 3.');
      return;
    }

    if (!nextTrainerInfo.trim()) {
      Alert.alert('Required Field', 'Question 5 is mandatory. Please write what the next trainer must know before training this client.');
      return;
    }

    if (!confirmed) {
      Alert.alert('Confirmation Required', 'Please check the confirmation box to verify that you have recorded the health details accurately.');
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmit({
        clientHealthStatus: selectedHealthStatus,
        hasInjuryOrLimitation: hasInjury,
        affectedAreas: hasInjury ? selectedAffectedAreas : [],
        injuryDetails: hasInjury ? injuryDetails.trim() : '',
        hasExerciseModifications: hasModifications,
        exercisesToAvoidDetails: hasModifications ? exercisesAvoidDetails.trim() : '',
        healthChangeStatus,
        healthChangeDetails: healthChangeDetails.trim(),
        nextTrainerInfo: nextTrainerInfo.trim(),
        trainerConfirmed: confirmed,
        isLimitationResolved: false,
        coachNotes: nextTrainerInfo.trim(),
      });
      onClose();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not submit report.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <NativeSheet visible={visible} onClose={onClose} fullHeight backgroundColor="#FFFFFF">
            <View
              style={{ height: sheetHeight, width: '100%', backgroundColor: '#FFFFFF' }}
            >
              {/* Header */}
              <View
                style={{
                  paddingTop: 14,
                  paddingBottom: 10,
                  paddingHorizontal: 18,
                  backgroundColor: '#FFFFFF',
                  borderBottomWidth: 1,
                  borderBottomColor: '#E2E8F0',
                }}
                className="flex-row items-center justify-between"
              >
                <View className="flex-1 pr-2">
                  <Text numberOfLines={1} style={{ fontFamily: 'Outfit_700Bold', fontSize: 16, color: '#0F172A' }}>
                    Client Health & Limitation Form
                  </Text>
                  <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                    Client: <Text style={{ fontFamily: 'Outfit_600SemiBold', color: '#0F172A' }}>{clientName || 'Client'}</Text>
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: '#FAFAFC',
                    borderWidth: 1,
                    borderColor: '#E2E8F0',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="close" size={16} color="#0F172A" />
                </Pressable>
              </View>

              {/* Form Body */}
              <ScrollView
                ref={scrollRef}
                style={{ flex: 1, backgroundColor: '#FAFAFC' }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled={true}
                contentContainerStyle={{ padding: 20, paddingBottom: keyboardHeight > 0 ? keyboardHeight + 36 : 48, gap: 22 }}
              >
                {/* 1. Current Health */}
                <View style={{ gap: 12 }}>
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 14, color: '#0F172A' }}>
                    1. Client&apos;s current health
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {HEALTH_STATUS_OPTIONS.map((opt) => {
                      const isSelected = selectedHealthStatus.includes(opt);
                      return (
                        <Pressable
                          key={opt}
                          onPress={() => toggleHealthStatus(opt)}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            paddingHorizontal: 16,
                            paddingVertical: 10,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: isSelected ? '#0F172A' : '#E2E8F0',
                            backgroundColor: isSelected ? '#0F172A' : '#FFFFFF',
                          }}
                        >
                          {isSelected && <Feather name="check" size={13} color="#FFFFFF" />}
                          <Text
                            numberOfLines={1}
                            style={{
                              fontFamily: isSelected ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                              fontSize: 13,
                              color: isSelected ? '#FFFFFF' : '#0F172A',
                            }}
                          >
                            {opt}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* 2. Injury or Medical Condition */}
                <View style={{ gap: 12 }}>
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 14, color: '#0F172A' }}>
                    2. Any injury or physical limitation?
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    {[
                      { label: 'No', value: false },
                      { label: 'Yes', value: true },
                    ].map((btn) => {
                      const isSelected = hasInjury === btn.value;
                      return (
                        <Pressable
                          key={btn.label}
                          onPress={() => setHasInjury(btn.value)}
                          style={{
                            flex: 1,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            paddingVertical: 13,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: isSelected ? '#0F172A' : '#E2E8F0',
                            backgroundColor: '#FFFFFF',
                          }}
                        >
                          <View
                            style={{
                              width: 16,
                              height: 16,
                              borderRadius: 8,
                              borderWidth: 1.5,
                              borderColor: isSelected ? '#0F172A' : '#CBD5E1',
                              backgroundColor: isSelected ? '#0F172A' : '#FFFFFF',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {isSelected && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' }} />}
                          </View>
                          <Text
                            style={{
                              fontFamily: isSelected ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                              fontSize: 13,
                              color: '#0F172A',
                            }}
                          >
                            {btn.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Sub-question if Yes */}
                  {hasInjury && (
                    <View className="mt-2 p-3.5 bg-rose-50/30 border border-rose-100 rounded-2xl gap-3">
                      <Text className="text-zinc-800 text-xs font-bold">
                        If yes, select the affected area:
                      </Text>
                      <View className="flex-row flex-wrap gap-2">
                        {AFFECTED_AREAS_OPTIONS.map((area) => {
                          const isSel = selectedAffectedAreas.includes(area);
                          return (
                            <Pressable
                              key={area}
                              onPress={() => toggleAffectedArea(area)}
                              className={`px-3 py-2 rounded-lg border ${
                                isSel
                                  ? 'bg-[#E11D48] border-[#E11D48]'
                                  : 'bg-white border-zinc-200'
                              }`}
                            >
                              <Text
                                className={`text-xs ${
                                  isSel ? 'font-bold text-white' : 'font-medium text-zinc-700'
                                }`}
                              >
                                {area}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      <View className="gap-1 mt-1">
                        <Text className="text-zinc-700 text-[11px] font-bold">
                          Brief details: What has the client reported?
                        </Text>
                        <TextInput
                          maxLength={1200}
                          value={injuryDetails}
                          onChangeText={setInjuryDetails}
                          placeholder="e.g. Mild lower back stiffness while bending, started 2 days ago"
                          placeholderTextColor="#A1A1AA"
                          className="border border-zinc-200 bg-white p-3 rounded-xl text-xs font-medium"
                          multiline
                          numberOfLines={2}
                        />
                      </View>
                    </View>
                  )}
                </View>

                {/* 3. Exercises to avoid / modify */}
                <View style={{ gap: 12 }}>
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 14, color: '#0F172A' }}>
                    3. Exercises to avoid or modify?
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    {[
                      { label: 'No', value: false },
                      { label: 'Yes', value: true },
                    ].map((btn) => {
                      const isSelected = hasModifications === btn.value;
                      return (
                        <Pressable
                          key={btn.label}
                          onPress={() => setHasModifications(btn.value)}
                          style={{
                            flex: 1,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            paddingVertical: 13,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: isSelected ? '#0F172A' : '#E2E8F0',
                            backgroundColor: '#FFFFFF',
                          }}
                        >
                          <View
                            style={{
                              width: 16,
                              height: 16,
                              borderRadius: 8,
                              borderWidth: 1.5,
                              borderColor: isSelected ? '#0F172A' : '#CBD5E1',
                              backgroundColor: isSelected ? '#0F172A' : '#FFFFFF',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {isSelected && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' }} />}
                          </View>
                          <Text
                            style={{
                              fontFamily: isSelected ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                              fontSize: 13,
                              color: '#0F172A',
                            }}
                          >
                            {btn.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {hasModifications && (
                    <View style={{ gap: 6, marginTop: 4 }}>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#475569' }}>
                        Which movements, and why?
                      </Text>
                      <TextInput
                        maxLength={1200}
                        value={exercisesAvoidDetails}
                        onChangeText={setExercisesAvoidDetails}
                        placeholder="e.g. Avoid heavy overhead presses due to right shoulder fatigue"
                        placeholderTextColor="#94A3B8"
                        style={{
                          borderWidth: 1,
                          borderColor: '#E2E8F0',
                          backgroundColor: '#FFFFFF',
                          padding: 12,
                          borderRadius: 12,
                          fontFamily: 'Outfit_400Regular',
                          fontSize: 13,
                          color: '#0F172A',
                        }}
                        multiline
                        numberOfLines={2}
                      />
                    </View>
                  )}
                </View>

                {/* 4. Changes since previous session */}
                <View style={{ gap: 12 }}>
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 14, color: '#0F172A' }}>
                    4. Any change since last session?
                  </Text>
                  <View style={{ gap: 10 }}>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      {HEALTH_CHANGE_OPTIONS.slice(0, 2).map((opt) => {
                        const isSelected = healthChangeStatus === opt;
                        return (
                          <Pressable
                            key={opt}
                            onPress={() => setHealthChangeStatus(opt)}
                            style={{
                              flex: 1,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6,
                              paddingHorizontal: 12,
                              paddingVertical: 13,
                              borderRadius: 999,
                              borderWidth: 1,
                              borderColor: isSelected ? '#0F172A' : '#E2E8F0',
                              backgroundColor: isSelected ? '#0F172A' : '#FFFFFF',
                            }}
                          >
                            {isSelected && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' }} />}
                            <Text
                              numberOfLines={1}
                              style={{
                                fontFamily: isSelected ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                                fontSize: 12.5,
                                color: isSelected ? '#FFFFFF' : '#0F172A',
                              }}
                            >
                              {opt}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {HEALTH_CHANGE_OPTIONS.slice(2).map((opt) => {
                      const isSelected = healthChangeStatus === opt;
                      return (
                        <Pressable
                          key={opt}
                          onPress={() => setHealthChangeStatus(opt)}
                          style={{
                            width: '100%',
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            paddingHorizontal: 16,
                            paddingVertical: 13,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: isSelected ? '#0F172A' : '#E2E8F0',
                            backgroundColor: isSelected ? '#0F172A' : '#FFFFFF',
                          }}
                        >
                          {isSelected && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' }} />}
                          <Text
                            numberOfLines={1}
                            style={{
                              fontFamily: isSelected ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                              fontSize: 13,
                              color: isSelected ? '#FFFFFF' : '#0F172A',
                            }}
                          >
                            {opt}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {healthChangeStatus !== 'No change' && (
                    <View style={{ gap: 6, marginTop: 4 }}>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#475569' }}>
                        Brief details:
                      </Text>
                      <TextInput
                        maxLength={1200}
                        value={healthChangeDetails}
                        onChangeText={setHealthChangeDetails}
                        placeholder="Provide details about the improved, new or worsened concern..."
                        placeholderTextColor="#94A3B8"
                        style={{
                          borderWidth: 1,
                          borderColor: '#E2E8F0',
                          backgroundColor: '#FFFFFF',
                          padding: 12,
                          borderRadius: 12,
                          fontFamily: 'Outfit_400Regular',
                          fontSize: 13,
                          color: '#0F172A',
                        }}
                        multiline
                        numberOfLines={2}
                      />
                    </View>
                  )}
                </View>

                {/* 5. Important Information for the Next Trainer (Mandatory) */}
                <View style={{ gap: 8 }}>
                  <View className="flex-row items-center justify-between">
                    <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 14, color: '#0F172A', flex: 1, paddingRight: 8 }}>
                      5. Notes for next trainer
                    </Text>
                    <View style={{ backgroundColor: 'rgba(225, 29, 72, 0.08)', borderWidth: 1, borderColor: 'rgba(225, 29, 72, 0.25)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
                      <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 9, color: '#E11D48', textTransform: 'uppercase', letterSpacing: 0.6 }}>Mandatory</Text>
                    </View>
                  </View>
                  <TextInput
                    maxLength={1200}
                    value={nextTrainerInfo}
                    onChangeText={setNextTrainerInfo}
                    onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 140)}
                    placeholder="e.g. Excellent core strength. Keep warm-up extended to 8 mins. Focus on mobility before weighted sets."
                    placeholderTextColor="#94A3B8"
                    style={{
                      borderWidth: 1,
                      borderColor: '#E2E8F0',
                      backgroundColor: '#FFFFFF',
                      padding: 14,
                      borderRadius: 14,
                      fontFamily: 'Outfit_400Regular',
                      fontSize: 13,
                      color: '#0F172A',
                      minHeight: 80,
                      textAlignVertical: 'top',
                    }}
                    multiline
                    numberOfLines={3}
                  />
                </View>

                {/* 6. Trainer Confirmation */}
                <Pressable
                  onPress={() => setConfirmed(!confirmed)}
                  style={{
                    paddingVertical: 4,
                    paddingHorizontal: 2,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    width: '100%',
                  }}
                >
                  <View
                    style={{
                      flexShrink: 0,
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      borderWidth: 1.5,
                      borderColor: confirmed ? '#059669' : '#CBD5E1',
                      backgroundColor: confirmed ? '#059669' : '#FFFFFF',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {confirmed && <Feather name="check" size={13} color="#FFFFFF" />}
                  </View>
                  <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12.5, lineHeight: 18, color: '#334155', flex: 1, flexShrink: 1 }}>
                    I confirm these health notes are accurate for the next trainer.
                  </Text>
                </Pressable>

                {/* Submit Button */}
                <Pressable
                  disabled={isSubmitting}
                  onPress={handleSubmit}
                  style={{
                    width: '100%',
                    backgroundColor: '#0F172A',
                    paddingVertical: 16,
                    borderRadius: 999,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: isSubmitting ? 0.7 : 1,
                  }}
                >
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 13.5, letterSpacing: 1, color: '#FFFFFF', textTransform: 'uppercase' }}>
                    {isSubmitting ? 'Saving Health Update...' : 'Submit Health Update'}
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
    </NativeSheet>
  );
}
