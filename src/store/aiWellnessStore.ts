import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Database } from '../database/Database';

export interface AIWellnessPlan {
  // Collected Info
  age: string;
  gender: string;
  height: string;
  weight: string;
  fitnessGoal: string;
  activityLevel: string;
  workoutFrequency: string;
  preferredDuration: string;
  wakeupTime: string;
  sleepTime: string;
  lifestyle: string[];
  foodPreference: string;
  dietRestrictions: string[];
  medicalConditions: string[];
  waterIntake: string;
  supplements: string[];

  // Generated Plan Recommendations
  dailyCalories: number;
  proteinTarget: number;
  carbTarget: number;
  fatTarget: number;
  hydrationGoal: string;
  mealTiming: string;
  breakfastSuggestions: string[];
  lunchSuggestions: string[];
  dinnerSuggestions: string[];
  snackSuggestions: string[];
  workoutRecommendation: string;
  dailyStepGoal: number;
  sleepRecommendation: string;
  recoveryAdvice: string;
  weeklyProgressGoals: string[];
  
  generatedAt: number;
}

interface AIWellnessState {
  savedPlan: AIWellnessPlan | null;
  ownerUserId: string | null;
  savePlan: (plan: AIWellnessPlan, userId?: string | null) => void;
  clearPlan: () => void;
  syncFromDB: (userId?: string | null) => Promise<void>;
}

export const useAIWellnessStore = create<AIWellnessState>()(
  persist(
    (set, get) => ({
      savedPlan: null,
      ownerUserId: null,
      savePlan: (plan, userId) => {
        const owner = userId ?? get().ownerUserId ?? Database.getCurrentUserId();
        set({ savedPlan: plan, ownerUserId: owner });
        if (owner) {
          Database.saveAIWellnessPlan(owner, plan).catch((err) => {
            console.warn('[AIWellnessStore] save to backend failed:', err);
          });
        }
      },
      clearPlan: () => set({ savedPlan: null }),
      syncFromDB: async (userId) => {
        if (!useAIWellnessStore.persist.hasHydrated()) {
          await new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              unsub();
              clearTimeout(timer);
              resolve();
            };
            const unsub = useAIWellnessStore.persist.onFinishHydration(finish);
            const timer = setTimeout(finish, 500);
          });
        }

        const uid = userId ?? Database.getCurrentUserId();
        if (!uid) {
          set({ savedPlan: null, ownerUserId: null });
          return;
        }

        const state = get();
        if (state.ownerUserId && state.ownerUserId !== uid) {
          set({ savedPlan: null, ownerUserId: uid });
        } else if (!state.ownerUserId && state.savedPlan) {
          // Adopt a plan saved before accounts were linked, then back it up.
          set({ ownerUserId: uid });
        }

        const dbPlan = await Database.getAIWellnessPlan(uid);
        const latest = get();
        const local = latest.ownerUserId === uid ? latest.savedPlan : null;

        if (dbPlan && (!local || dbPlan.generatedAt >= local.generatedAt)) {
          set({ savedPlan: dbPlan, ownerUserId: uid });
          return;
        }
        if (local && (!dbPlan || local.generatedAt > dbPlan.generatedAt)) {
          await Database.saveAIWellnessPlan(uid, local);
          return;
        }
        if (!dbPlan && !local) {
          set({ savedPlan: null, ownerUserId: uid });
        }
      },
    }),
    {
      name: 'virla-ai-wellness-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
