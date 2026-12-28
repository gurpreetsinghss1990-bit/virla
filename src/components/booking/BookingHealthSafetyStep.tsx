import React, { useState } from 'react';
import { View, Text, Pressable, TextInput } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Loading } from '../Loading';
import { softShadow } from '../../utils/shadows';

export interface BookingHealthSafetyStepProps {
  workoutFrequency: string;
  setWorkoutFrequency: (val: string) => void;
  injuriesOrPain: string[];
  setInjuriesOrPain: (val: string[]) => void;
  otherInjuryText: string;
  setOtherInjuryText: (val: string) => void;
  healthConditions: string[];
  setHealthConditions: (val: string[]) => void;
  otherHealthText: string;
  setOtherHealthText: (val: string) => void;
  doctorAdvice: string;
  setDoctorAdvice: (val: string) => void;
  safetyNotes: string;
  setSafetyNotes: (val: string) => void;
  healthValidationErrors: Record<string, string>;
  setHealthValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onContinue: () => Promise<void> | void;
}

export const BookingHealthSafetyStep = React.memo(function BookingHealthSafetyStep({
  workoutFrequency,
  setWorkoutFrequency,
  injuriesOrPain,
  setInjuriesOrPain,
  otherInjuryText,
  setOtherInjuryText,
  healthConditions,
  setHealthConditions,
  otherHealthText,
  setOtherHealthText,
  doctorAdvice,
  setDoctorAdvice,
  safetyNotes,
  setSafetyNotes,
  healthValidationErrors,
  setHealthValidationErrors,
  onContinue,
}: BookingHealthSafetyStepProps) {
  const [isSavingHealth, setIsSavingHealth] = useState(false);

  const handlePressContinue = async () => {
    if (isSavingHealth) return;
    setIsSavingHealth(true);
    try {
      await onContinue();
    } finally {
      setIsSavingHealth(false);
    }
  };

  return (
    <View className="gap-6 pb-28">
      <View>
        <View className="flex-row items-center gap-1.5 mb-1">
          <Text className="text-[#E11D48] text-xs font-black uppercase tracking-[1.8px]">
            YOUR SAFETY COMES FIRST
          </Text>
          <Text className="text-sm">❤️</Text>
        </View>
        <Text className="text-zinc-950 text-2xl font-black tracking-tight leading-tight">
          Let’s personalise your workout
        </Text>
        <Text className="text-zinc-500 text-sm font-normal mt-1.5 leading-relaxed">
          Help us understand your fitness routine and health needs so your trainer can prepare a suitable session.
        </Text>
      </View>

      {/* Question 1 */}
      <View
        className={`bg-white border p-5 rounded-[24px] shadow-2xs gap-3.5 ${
          healthValidationErrors.workoutFrequency
            ? 'border-rose-400 bg-rose-50/20'
            : 'border-[#E5E7EB]'
        }`}
      >
        <View>
          <Text className="text-zinc-900 text-sm font-bold tracking-tight">
            1. How often do you work out?
          </Text>
          <Text className="text-zinc-400 text-xs font-medium mt-0.5">Select one.</Text>
          {healthValidationErrors.workoutFrequency && (
            <View className="flex-row items-center gap-1.5 mt-1.5">
              <Feather name="alert-circle" size={12} color="#E11D48" />
              <Text className="text-[#E11D48] text-[11px] font-semibold">
                {healthValidationErrors.workoutFrequency}
              </Text>
            </View>
          )}
        </View>
        <View className="gap-2">
          {[
            'Rarely or never',
            '1–2 days a week',
            '3–4 days a week',
            '5 or more days a week',
          ].map((opt) => {
            const isSelected = workoutFrequency === opt;
            return (
              <Pressable
                key={opt}
                onPress={() => {
                  setWorkoutFrequency(opt);
                  if (healthValidationErrors.workoutFrequency) {
                    setHealthValidationErrors((prev) => {
                      const n = { ...prev };
                      delete n.workoutFrequency;
                      return n;
                    });
                  }
                }}
                className={`flex-row items-center justify-between p-3.5 rounded-2xl border transition-all ${
                  isSelected
                    ? 'bg-rose-50/60 border-[#E11D48]'
                    : 'bg-zinc-50/60 border-zinc-200/80'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    isSelected ? 'text-zinc-950 font-bold' : 'text-zinc-700'
                  }`}
                >
                  {opt}
                </Text>
                <View
                  className={`w-5 h-5 rounded-full items-center justify-center border ${
                    isSelected ? 'border-[#E11D48] bg-[#E11D48]' : 'border-zinc-300 bg-white'
                  }`}
                >
                  {isSelected && <View className="w-2 h-2 rounded-full bg-white" />}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Question 2 */}
      <View
        className={`bg-white border p-5 rounded-[24px] shadow-2xs gap-3.5 ${
          healthValidationErrors.injuriesOrPain || healthValidationErrors.otherInjury
            ? 'border-rose-400 bg-rose-50/20'
            : 'border-[#E5E7EB]'
        }`}
      >
        <View>
          <Text className="text-zinc-900 text-sm font-bold tracking-tight">
            2. Do you currently have any injuries or pain?
          </Text>
          <Text className="text-zinc-400 text-xs font-medium mt-0.5">Select all that apply.</Text>
          {healthValidationErrors.injuriesOrPain && (
            <View className="flex-row items-center gap-1.5 mt-1.5">
              <Feather name="alert-circle" size={12} color="#E11D48" />
              <Text className="text-[#E11D48] text-[11px] font-semibold">
                {healthValidationErrors.injuriesOrPain}
              </Text>
            </View>
          )}
        </View>
        <View className="gap-2">
          {[
            'No injuries or pain',
            'Back or neck pain',
            'Knee or joint pain',
            'Shoulder or wrist injury',
            'Muscle injury or strain',
            'Other injury or pain',
          ].map((opt) => {
            const isSelected = injuriesOrPain.includes(opt);
            return (
              <Pressable
                key={opt}
                onPress={() => {
                  if (healthValidationErrors.injuriesOrPain) {
                    setHealthValidationErrors((prev) => {
                      const n = { ...prev };
                      delete n.injuriesOrPain;
                      return n;
                    });
                  }
                  if (opt === 'No injuries or pain') {
                    setInjuriesOrPain(['No injuries or pain']);
                    setOtherInjuryText('');
                  } else {
                    const filtered = injuriesOrPain.filter(
                      (item) => item !== 'No injuries or pain'
                    );
                    if (isSelected) {
                      const next = filtered.filter((item) => item !== opt);
                      setInjuriesOrPain(next.length > 0 ? next : ['No injuries or pain']);
                      if (opt === 'Other injury or pain') {
                        setOtherInjuryText('');
                      }
                    } else {
                      setInjuriesOrPain([...filtered, opt]);
                    }
                  }
                }}
                className={`flex-row items-center justify-between p-3.5 rounded-2xl border ${
                  isSelected
                    ? 'bg-rose-50/60 border-[#E11D48]'
                    : 'bg-zinc-50/60 border-zinc-200/80'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    isSelected ? 'text-zinc-950 font-bold' : 'text-zinc-700'
                  }`}
                >
                  {opt}
                </Text>
                <View
                  className={`w-5 h-5 rounded-md items-center justify-center border ${
                    isSelected ? 'border-[#E11D48] bg-[#E11D48]' : 'border-zinc-300 bg-white'
                  }`}
                >
                  {isSelected && <Feather name="check" size={13} color="#FFFFFF" />}
                </View>
              </Pressable>
            );
          })}
        </View>

        {injuriesOrPain.includes('Other injury or pain') && (
          <View className="mt-1 gap-1.5">
            <Text className="text-zinc-700 text-xs font-semibold">
              Specify injury or pain details <Text className="text-rose-500">*</Text>
            </Text>
            <TextInput
              value={otherInjuryText}
              onChangeText={(txt) => {
                setOtherInjuryText(txt);
                if (healthValidationErrors.otherInjury && txt.trim()) {
                  setHealthValidationErrors((prev) => {
                    const n = { ...prev };
                    delete n.otherInjury;
                    return n;
                  });
                }
              }}
              placeholder="e.g. Lower back stiffness, right ankle sprain"
              placeholderTextColor="#9CA3AF"
              className={`bg-zinc-50 border p-3.5 rounded-2xl text-xs font-medium text-zinc-900 ${
                healthValidationErrors.otherInjury
                  ? 'border-rose-400 bg-rose-50/40'
                  : 'border-zinc-200/90'
              }`}
              maxLength={120}
            />
            {healthValidationErrors.otherInjury && (
              <View className="flex-row items-center gap-1.5 pl-1">
                <Feather name="alert-circle" size={12} color="#E11D48" />
                <Text className="text-[#E11D48] text-[11px] font-semibold">
                  {healthValidationErrors.otherInjury}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Question 3 */}
      <View
        className={`bg-white border p-5 rounded-[24px] shadow-2xs gap-3.5 ${
          healthValidationErrors.healthConditions || healthValidationErrors.otherHealth
            ? 'border-rose-400 bg-rose-50/20'
            : 'border-[#E5E7EB]'
        }`}
      >
        <View>
          <Text className="text-zinc-900 text-sm font-bold tracking-tight">
            3. Do you have any health conditions your trainer should know about?
          </Text>
          <Text className="text-zinc-400 text-xs font-medium mt-0.5">Select all that apply.</Text>
          {healthValidationErrors.healthConditions && (
            <View className="flex-row items-center gap-1.5 mt-1.5">
              <Feather name="alert-circle" size={12} color="#E11D48" />
              <Text className="text-[#E11D48] text-[11px] font-semibold">
                {healthValidationErrors.healthConditions}
              </Text>
            </View>
          )}
        </View>
        <View className="gap-2">
          {[
            'None',
            'Heart or blood pressure condition',
            'Asthma or breathing condition',
            'Diabetes',
            'Other health condition',
            'Prefer not to say',
          ].map((opt) => {
            const isSelected = healthConditions.includes(opt);
            return (
              <Pressable
                key={opt}
                onPress={() => {
                  if (healthValidationErrors.healthConditions) {
                    setHealthValidationErrors((prev) => {
                      const n = { ...prev };
                      delete n.healthConditions;
                      return n;
                    });
                  }
                  if (opt === 'None' || opt === 'Prefer not to say') {
                    setHealthConditions([opt]);
                    setOtherHealthText('');
                  } else {
                    const filtered = healthConditions.filter(
                      (item) => item !== 'None' && item !== 'Prefer not to say'
                    );
                    if (isSelected) {
                      const next = filtered.filter((item) => item !== opt);
                      setHealthConditions(next.length > 0 ? next : ['None']);
                      if (opt === 'Other health condition') {
                        setOtherHealthText('');
                      }
                    } else {
                      setHealthConditions([...filtered, opt]);
                    }
                  }
                }}
                className={`flex-row items-center justify-between p-3.5 rounded-2xl border ${
                  isSelected
                    ? 'bg-rose-50/60 border-[#E11D48]'
                    : 'bg-zinc-50/60 border-zinc-200/80'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    isSelected ? 'text-zinc-950 font-bold' : 'text-zinc-700'
                  }`}
                >
                  {opt}
                </Text>
                <View
                  className={`w-5 h-5 rounded-md items-center justify-center border ${
                    isSelected ? 'border-[#E11D48] bg-[#E11D48]' : 'border-zinc-300 bg-white'
                  }`}
                >
                  {isSelected && <Feather name="check" size={13} color="#FFFFFF" />}
                </View>
              </Pressable>
            );
          })}
        </View>

        {healthConditions.includes('Other health condition') && (
          <View className="mt-1 gap-1.5">
            <Text className="text-zinc-700 text-xs font-semibold">
              Specify health condition details <Text className="text-rose-500">*</Text>
            </Text>
            <TextInput
              value={otherHealthText}
              onChangeText={(txt) => {
                setOtherHealthText(txt);
                if (healthValidationErrors.otherHealth && txt.trim()) {
                  setHealthValidationErrors((prev) => {
                    const n = { ...prev };
                    delete n.otherHealth;
                    return n;
                  });
                }
              }}
              placeholder="e.g. Hypertension, vertigo, post-surgery recovery"
              placeholderTextColor="#9CA3AF"
              className={`bg-zinc-50 border p-3.5 rounded-2xl text-xs font-medium text-zinc-900 ${
                healthValidationErrors.otherHealth
                  ? 'border-rose-400 bg-rose-50/40'
                  : 'border-zinc-200/90'
              }`}
              maxLength={120}
            />
            {healthValidationErrors.otherHealth && (
              <View className="flex-row items-center gap-1.5 pl-1">
                <Feather name="alert-circle" size={12} color="#E11D48" />
                <Text className="text-[#E11D48] text-[11px] font-semibold">
                  {healthValidationErrors.otherHealth}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Question 4 */}
      <View
        className={`bg-white border p-5 rounded-[24px] shadow-2xs gap-3.5 ${
          healthValidationErrors.doctorAdvice ? 'border-rose-400 bg-rose-50/20' : 'border-[#E5E7EB]'
        }`}
      >
        <View>
          <Text className="text-zinc-900 text-sm font-bold tracking-tight">
            4. Has a doctor advised you to avoid any exercises or physical activities?
          </Text>
          <Text className="text-zinc-400 text-xs font-medium mt-0.5">Select one.</Text>
          {healthValidationErrors.doctorAdvice && (
            <View className="flex-row items-center gap-1.5 mt-1.5">
              <Feather name="alert-circle" size={12} color="#E11D48" />
              <Text className="text-[#E11D48] text-[11px] font-semibold">
                {healthValidationErrors.doctorAdvice}
              </Text>
            </View>
          )}
        </View>
        <View className="gap-2">
          {['No', 'Yes', 'Not sure', 'Prefer not to say'].map((opt) => {
            const isSelected = doctorAdvice === opt;
            return (
              <Pressable
                key={opt}
                onPress={() => {
                  setDoctorAdvice(opt);
                  if (healthValidationErrors.doctorAdvice) {
                    setHealthValidationErrors((prev) => {
                      const n = { ...prev };
                      delete n.doctorAdvice;
                      return n;
                    });
                  }
                }}
                className={`flex-row items-center justify-between p-3.5 rounded-2xl border ${
                  isSelected
                    ? 'bg-rose-50/60 border-[#E11D48]'
                    : 'bg-zinc-50/60 border-zinc-200/80'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    isSelected ? 'text-zinc-950 font-bold' : 'text-zinc-700'
                  }`}
                >
                  {opt}
                </Text>
                <View
                  className={`w-5 h-5 rounded-full items-center justify-center border ${
                    isSelected ? 'border-[#E11D48] bg-[#E11D48]' : 'border-zinc-300 bg-white'
                  }`}
                >
                  {isSelected && <View className="w-2 h-2 rounded-full bg-white" />}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Question 5 */}
      <View className="bg-white p-5 rounded-[24px] shadow-2xs gap-3">
        <View className="flex-row items-center justify-between">
          <Text className="text-zinc-900 text-sm font-bold tracking-tight">
            5. Is there anything else your trainer should know?
          </Text>
          <Text className="text-zinc-400 text-xs font-semibold">Optional</Text>
        </View>
        <View
          className={`bg-zinc-50 border rounded-2xl p-3.5 ${
            healthValidationErrors.safetyNotes
              ? 'border-rose-400 bg-rose-50/40'
              : 'border-zinc-200/90'
          }`}
        >
          <TextInput
            multiline
            numberOfLines={3}
            value={safetyNotes}
            onChangeText={(txt) => {
              setSafetyNotes(txt);
              if (txt.length <= 250 && healthValidationErrors.safetyNotes) {
                setHealthValidationErrors((prev) => {
                  const n = { ...prev };
                  delete n.safetyNotes;
                  return n;
                });
              }
            }}
            placeholder="Add a note (e.g. recovering from mild shoulder strain, prefers low impact)"
            placeholderTextColor="#9CA3AF"
            className="text-zinc-900 text-xs font-medium h-16 text-start"
            style={{ minHeight: 60, padding: 0, textAlignVertical: 'top' }}
            maxLength={250}
          />
          <Text
            className={`text-right text-[10px] font-medium mt-1 ${
              safetyNotes.length >= 240 ? 'text-rose-500 font-bold' : 'text-zinc-400'
            }`}
          >
            {safetyNotes.length}/250
          </Text>
        </View>
        {healthValidationErrors.safetyNotes && (
          <View className="flex-row items-center gap-1.5 pl-1">
            <Feather name="alert-circle" size={12} color="#E11D48" />
            <Text className="text-[#E11D48] text-[11px] font-semibold">
              {healthValidationErrors.safetyNotes}
            </Text>
          </View>
        )}
      </View>

      {/* Trust Banner */}
      <View className="bg-zinc-100/70 p-4 rounded-2xl flex-row items-start gap-2.5">
        <Feather name="shield" size={16} color="#E11D48" style={{ marginTop: 2 }} />
        <Text className="text-zinc-600 text-xs font-medium flex-1 leading-5">
          Your safety matters. Please share any relevant health concerns or exercise restrictions with your trainer before your session.
        </Text>
      </View>

      {/* Save & Continue Primary Action */}
      <Pressable
        onPress={handlePressContinue}
        disabled={isSavingHealth}
        android_ripple={{ color: 'rgba(255, 255, 255, 0.2)' }}
        style={{
          backgroundColor: '#E11D48',
          height: 52,
          borderRadius: 26,
          ...softShadow({ color: '#E11D48', opacity: 0.28, radius: 10, offsetY: 4 }),
        }}
        className="w-full items-center justify-center flex-row gap-2 mt-1"
      >
        {isSavingHealth ? (
          <Loading size="small" color="#FFFFFF" />
        ) : (
          <>
            <Text className="text-white text-xs font-black uppercase tracking-wider">
              SAVE & CONTINUE
            </Text>
            <Feather name="arrow-right" size={15} color="#FFFFFF" />
          </>
        )}
      </Pressable>
    </View>
  );
});
