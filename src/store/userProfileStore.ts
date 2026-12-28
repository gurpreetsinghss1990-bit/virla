

import { create } from 'zustand';
import { Database } from '../database/Database';

export interface SavedAddress {
  id: string;
  label: 'Home' | 'Office' | 'Gym' | 'Custom';
  name: string;
  building: string;
  street: string;
  landmark: string;
  city: string;
  pinCode: string;
  gpsPlaceholder?: string;
  isDefault: boolean;
  lat?: number;
  lng?: number;
  apartment?: string;
  floor?: string;
  notes?: string;
  placeId?: string;
}

export interface EmergencyContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  altPhone?: string;
  medicalNotes?: string;
  isPrimary: boolean;
}

export interface HealthProfile {
  medicalConditions: string;
  pastInjuries: string;
  jointPain: string;
  bloodPressure: string;
  diabetes: string;
  heartCondition: string;
  asthma: string;
  pregnancy: string;
  surgeries: string;
  medication: string;
  foodAllergies: string;
  workoutRestrictions: string;
  doctorNotes: string;
  emergencyMedicalNotes: string;
}

export interface NotificationPrefs {
  bookingUpdates: boolean;
  trainerMessages: boolean;
  offers: boolean;
  membershipAlerts: boolean;
  workoutReminders: boolean;
  progressReports: boolean;
  promotions: boolean;
  emailNotifications: boolean;
  smsNotifications: boolean;
  pushNotifications: boolean;
}

export interface PrivacySecuritySettings {
  biometricLogin: boolean;
  faceId: boolean;
  pinLock: boolean;
  locationPermission: boolean;
  cameraPermission: boolean;
  microphonePermission: boolean;
}

export interface GeneralSettings {
  theme: 'Light' | 'Dark';
  language: string;
  units: 'Metric' | 'Imperial';
  distanceUnit: 'km' | 'miles';
  timeFormat: '12h' | '24h';
}

interface UserProfileState {
  // Core profile details
  avatar: string;
  name: string;
  mobile: string;
  email: string;
  gender: string;
  age: number;
  dob: string;
  height: string;
  weight: string;
  fitnessLevel: string;
  targetGoal: string;
  preferredLanguage: string;
  city: string;
  memberSince: string;

  // Analytics stats
  totalSessions: number;
  totalCalories: number;
  lifetimeSpend: string;
  cancelledSessions: number;
  hoursTrained: number;
  averageRatingGiven: number;
  favoriteTrainer: string;
  currentStreak: number;

  // Personalization lists
  selectedGoals: string[];
  addresses: SavedAddress[];
  emergencyContacts: EmergencyContact[];
  healthProfile: HealthProfile;
  notifications: NotificationPrefs;
  privacy: PrivacySecuritySettings;
  settings: GeneralSettings;

  // Actions
  updateCoreProfile: (fields: Partial<Omit<UserProfileState, 'addresses' | 'emergencyContacts' | 'healthProfile' | 'notifications' | 'privacy' | 'settings'>>) => Promise<void>;
  updateHealthProfile: (fields: Partial<HealthProfile>) => void;
  toggleGoal: (goal: string) => void;
  setGoals: (goals: string[]) => Promise<void>;

  // Address CRUD
  addAddress: (address: Omit<SavedAddress, 'id'>) => void;
  updateAddress: (id: string, address: Partial<SavedAddress>) => void;
  deleteAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;

  // Emergency Contacts CRUD
  addEmergencyContact: (contact: Omit<EmergencyContact, 'id'>) => void;
  updateEmergencyContact: (id: string, contact: Partial<EmergencyContact>) => void;
  deleteEmergencyContact: (id: string) => void;
  setPrimaryEmergencyContact: (id: string) => void;

  // Preferences toggles
  updateNotificationPrefs: (fields: Partial<NotificationPrefs>) => void;
  updatePrivacySettings: (fields: Partial<PrivacySecuritySettings>) => void;
  updateGeneralSettings: (fields: Partial<GeneralSettings>) => void;
  syncFromDB: () => void;
}

// ponytail: debounce timer for goal persist — per-tap network + full syncFromDB was freezing the UI
let goalSaveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingGoals: string[] | null = null;

export const useUserProfileStore = create<UserProfileState>((set, get) => ({
  avatar: '',
  name: '',
  mobile: '',
  email: '',
  gender: '',
  age: 0,
  dob: '',
  height: '',
  weight: '',
  fitnessLevel: '',
  targetGoal: '',
  preferredLanguage: '',
  city: '',
  memberSince: '',

  // Stats (will be fetched/calculated dynamically)
  totalSessions: 0,
  totalCalories: 0,
  lifetimeSpend: '₹0',
  cancelledSessions: 0,
  hoursTrained: 0,
  averageRatingGiven: 5.0,
  favoriteTrainer: 'None',
  currentStreak: 0,

  selectedGoals: [],
  addresses: [],
  emergencyContacts: [],

  healthProfile: {
    medicalConditions: '',
    pastInjuries: '',
    jointPain: '',
    bloodPressure: '',
    diabetes: '',
    heartCondition: '',
    asthma: '',
    pregnancy: '',
    surgeries: '',
    medication: '',
    foodAllergies: '',
    workoutRestrictions: '',
    doctorNotes: '',
    emergencyMedicalNotes: ''
  },

  notifications: {
    bookingUpdates: true,
    trainerMessages: true,
    offers: false,
    membershipAlerts: true,
    workoutReminders: true,
    progressReports: true,
    promotions: false,
    emailNotifications: true,
    smsNotifications: true,
    pushNotifications: true
  },

  privacy: {
    biometricLogin: true,
    faceId: true,
    pinLock: false,
    locationPermission: true,
    cameraPermission: true,
    microphonePermission: false
  },

  settings: {
    theme: 'Light',
    language: 'English',
    units: 'Metric',
    distanceUnit: 'km',
    timeFormat: '12h'
  },

  updateCoreProfile: async (fields) => {
    const userId = Database.getCurrentUserId();
    if (!userId) {
      throw new Error('Session expired. Please sign in again to save your profile.');
    }
    const userFields: any = {};
    const profileFields: any = { ...fields };

    if ('name' in fields) {
      userFields.name = fields.name;
      delete profileFields.name;
    }
    if ('email' in fields) {
      userFields.email = fields.email;
      delete profileFields.email;
    }
    if ('mobile' in fields) {
      userFields.phone = fields.mobile;
      delete profileFields.mobile;
    }
    if ('avatar' in fields) {
      userFields.avatar = fields.avatar;
      delete profileFields.avatar;
    }

    if (Object.keys(userFields).length > 0) {
      await Database.updateUser(userId, userFields);
    }
    if (Object.keys(profileFields).length > 0) {
      await Database.updateProfile(userId, profileFields);
    }

    get().syncFromDB();
  },

  updateHealthProfile: (fields) => {
    const userId = Database.getCurrentUserId();
    if (userId) {
      const profile = Database.getProfile(userId);
      if (profile) {
        const currentHealth = profile.medicalNotes ? JSON.parse(profile.medicalNotes) : {};
        const updatedHealth = { ...currentHealth, ...fields };
        Database.updateProfile(userId, { medicalNotes: JSON.stringify(updatedHealth) });
        get().syncFromDB();
      }
    }
  },

  toggleGoal: (goal) => {
    const currentGoals = Array.isArray(get().selectedGoals) ? get().selectedGoals : [];
    const updated = currentGoals.includes(goal)
      ? currentGoals.filter(g => g !== goal)
      : [...currentGoals, goal];
    set({ selectedGoals: updated });
  },

  setGoals: async (goals: string[]) => {
    const primaryGoal = goals.length > 0 ? goals[0] : '';
    set({ selectedGoals: goals, targetGoal: primaryGoal });
    const userId = Database.getCurrentUserId();
    if (userId) {
      const dbProfile = Database.getProfile(userId);
      if (dbProfile) {
        dbProfile.selectedGoals = goals;
        if (primaryGoal) dbProfile.fitnessGoal = primaryGoal;
      }
      try {
        await Database.updateProfile(userId, { selectedGoals: goals, fitnessGoal: primaryGoal } as any);
      } catch (e) {
        console.warn('[ProfileStore] setGoals persist error:', e);
      }
    }
  },

  // Address CRUD
  addAddress: (addr) => {
    const userId = Database.getCurrentUserId();
    if (userId) {
      Database.addAddress(userId, {
        label: addr.label,
        name: addr.name,
        building: addr.building,
        street: addr.street,
        landmark: addr.landmark,
        city: addr.city,
        pinCode: addr.pinCode,
        gpsPlaceholder: addr.gpsPlaceholder,
        isDefault: addr.isDefault,
        lat: addr.lat,
        lng: addr.lng,
        placeId: addr.placeId,
        apartment: addr.apartment,
        floor: addr.floor,
        notes: addr.notes
      });
      get().syncFromDB();
      try {
        const { useAddressStore } = require('./addressStore');
        useAddressStore.getState().syncFromDB();
      } catch { }
    }
  },

  updateAddress: (id, fields) => {
    Database.updateAddress(id, fields as any);
    get().syncFromDB();
    try {
      const { useAddressStore } = require('./addressStore');
      useAddressStore.getState().syncFromDB();
    } catch { }
  },

  deleteAddress: (id) => {
    Database.deleteAddress(id);
    get().syncFromDB();
    try {
      const { useAddressStore } = require('./addressStore');
      useAddressStore.getState().syncFromDB();
    } catch { }
  },

  setDefaultAddress: (id) => {
    Database.updateAddress(id, { isDefault: true } as any);
    get().syncFromDB();
    try {
      const { useAddressStore } = require('./addressStore');
      useAddressStore.getState().syncFromDB();
    } catch { }
  },

  // Emergency Contacts CRUD
  addEmergencyContact: (contact) => {
    const userId = Database.getCurrentUserId();
    if (userId) {
      Database.updateProfile(userId, { emergencyContact: JSON.stringify(contact) });
      get().syncFromDB();
    }
  },

  updateEmergencyContact: (id, fields) => {
    const userId = Database.getCurrentUserId();
    if (userId) {
      const profile = Database.getProfile(userId);
      if (profile && profile.emergencyContact) {
        const currentContact = JSON.parse(profile.emergencyContact);
        Database.updateProfile(userId, { emergencyContact: JSON.stringify({ ...currentContact, ...fields }) });
        get().syncFromDB();
      }
    }
  },

  deleteEmergencyContact: (id) => {
    const userId = Database.getCurrentUserId();
    if (userId) {
      Database.updateProfile(userId, { emergencyContact: '' });
      get().syncFromDB();
    }
  },

  setPrimaryEmergencyContact: (id) => {
    // Single emergency contact maps to primary directly
  },

  // Toggles
  updateNotificationPrefs: (fields) => {
    const userId = Database.getCurrentUserId();
    if (userId) {
      const user = Database.schema.users.find(u => u.id === userId);
      if (user) {
        const currentPrefs = user.notificationPrefs ? JSON.parse(user.notificationPrefs) : {};
        user.notificationPrefs = JSON.stringify({ ...currentPrefs, ...fields });
        // Notification prefs live on users, not user_profiles
        void Database.updateUser(userId, { notificationPrefs: user.notificationPrefs } as any);
        get().syncFromDB();
      }
    }
  },

  updatePrivacySettings: (fields) => {
    set((state) => ({ privacy: { ...state.privacy, ...fields } }));
  },

  updateGeneralSettings: (fields) => {
    set((state) => ({ settings: { ...state.settings, ...fields } }));
  },

  syncFromDB: () => {
    const userId = Database.getCurrentUserId();
    if (userId) {
      if (!Database.getIsLoaded()) {
        console.warn('[ProfileStore] syncFromDB called before database finished loading. Skipping sync.');
        return;
      }
      const profile = Database.getProfile(userId);
      const userDb = Database.schema.users.find(u => u.id === userId);
      if (profile && userDb) {
        const addressesList = Database.getAddresses(userId).map(addr => ({
          id: addr.id,
          label: addr.label,
          name: addr.name,
          building: addr.building,
          street: addr.street,
          landmark: addr.landmark,
          city: addr.city,
          pinCode: addr.pinCode,
          gpsPlaceholder: addr.gpsPlaceholder,
          isDefault: addr.isDefault
        }));

        let emergencyList: EmergencyContact[] = [];
        try {
          if (profile.emergencyContact && profile.emergencyContact.trim().startsWith('{')) {
            const contact = JSON.parse(profile.emergencyContact);
            if (contact) {
              emergencyList.push({
                id: 'em-1',
                name: contact.name || '',
                relationship: contact.relationship || '',
                phone: contact.phone || '',
                isPrimary: true
              });
            }
          }
        } catch (err) {
          console.warn('[ProfileStore] Failed to parse emergency contact JSON:', err);
        }

        let healthObj: any = {};
        try {
          if (profile.medicalNotes && profile.medicalNotes.trim().startsWith('{')) {
            healthObj = JSON.parse(profile.medicalNotes);
          }
        } catch (err) {
          console.warn('[ProfileStore] Failed to parse medical notes JSON:', err);
        }

        const fullHealth: HealthProfile = {
          medicalConditions: healthObj.medicalConditions || '',
          pastInjuries: healthObj.pastInjuries || '',
          jointPain: healthObj.jointPain || '',
          bloodPressure: healthObj.bloodPressure || '',
          diabetes: healthObj.diabetes || '',
          heartCondition: healthObj.heartCondition || '',
          asthma: healthObj.asthma || '',
          pregnancy: healthObj.pregnancy || '',
          surgeries: healthObj.surgeries || '',
          medication: healthObj.medication || '',
          foodAllergies: healthObj.foodAllergies || '',
          workoutRestrictions: healthObj.workoutRestrictions || '',
          doctorNotes: healthObj.doctorNotes || '',
          emergencyMedicalNotes: healthObj.emergencyMedicalNotes || ''
        };

        let notificationPrefs: any = {};
        try {
          if (userDb.notificationPrefs && userDb.notificationPrefs.trim().startsWith('{')) {
            notificationPrefs = JSON.parse(userDb.notificationPrefs);
          }
        } catch (err) {
          console.warn('[ProfileStore] Failed to parse notification prefs JSON:', err);
        }

        // Calculate dynamic stats
        const bookingsList = Database.getBookings(userId);
        const completedSessions = bookingsList.filter(b => b.status === 'completed');
        const cancelledCount = bookingsList.filter(b => b.status === 'cancelled').length;
        const totalCals = Database.getCalories(userId, new Date().toLocaleDateString('en-CA')); // YYYY-MM-DD
        const currentStreakVal = Database.getStreak(userId);

        let favoriteTrainerName = 'None';
        if (completedSessions.length > 0) {
          const trainersMap: Record<string, number> = {};
          completedSessions.forEach(s => {
            trainersMap[s.trainerName] = (trainersMap[s.trainerName] || 0) + 1;
          });
          favoriteTrainerName = Object.keys(trainersMap).reduce((a, b) => trainersMap[a] > trainersMap[b] ? a : b);
        }

        set({
          name: userDb.name,
          email: userDb.email,
          mobile: userDb.phone,
          avatar: userDb.avatar,
          gender: profile.gender,
          age: profile.age || 0,
          dob: profile.dob,
          height: profile.height,
          weight: profile.weight,
          fitnessLevel: profile.fitnessLevel,
          targetGoal: profile.fitnessGoal,
          preferredLanguage: profile.preferredLanguage,
          city: profile.city,
          memberSince: profile.memberSince,
          addresses: addressesList,
          emergencyContacts: emergencyList,
          healthProfile: fullHealth,
          notifications: {
            bookingUpdates: notificationPrefs.bookingUpdates ?? true,
            trainerMessages: notificationPrefs.trainerMessages ?? true,
            offers: notificationPrefs.offers ?? false,
            membershipAlerts: notificationPrefs.membershipAlerts ?? true,
            workoutReminders: notificationPrefs.workoutReminders ?? true,
            progressReports: notificationPrefs.progressReports ?? true,
            promotions: notificationPrefs.promotions ?? false,
            emailNotifications: notificationPrefs.emailNotifications ?? true,
            smsNotifications: notificationPrefs.smsNotifications ?? true,
            pushNotifications: notificationPrefs.pushNotifications ?? true
          },
          // Stats
          totalSessions: completedSessions.length,
          totalCalories: totalCals,
          lifetimeSpend: `₹${completedSessions.length * 1200}`,
          cancelledSessions: cancelledCount,
          hoursTrained: Math.round((completedSessions.length * 45) / 60),
          currentStreak: currentStreakVal,
          favoriteTrainer: favoriteTrainerName,
          selectedGoals: Array.isArray((profile as any).selectedGoals) ? (profile as any).selectedGoals : ['Strength', 'Fitness']
        });
      }
    } else {
      set({
        name: '',
        email: '',
        mobile: '',
        avatar: '',
        gender: '',
        age: 0,
        dob: '',
        height: '',
        weight: '',
        fitnessLevel: '',
        targetGoal: '',
        preferredLanguage: '',
        city: '',
        memberSince: '',
        addresses: [],
        emergencyContacts: [],
        healthProfile: {
          medicalConditions: '',
          pastInjuries: '',
          jointPain: '',
          bloodPressure: '',
          diabetes: '',
          heartCondition: '',
          asthma: '',
          pregnancy: '',
          surgeries: '',
          medication: '',
          foodAllergies: '',
          workoutRestrictions: '',
          doctorNotes: '',
          emergencyMedicalNotes: ''
        },
        totalSessions: 0,
        totalCalories: 0,
        lifetimeSpend: '₹0',
        cancelledSessions: 0,
        hoursTrained: 0,
        currentStreak: 0,
        favoriteTrainer: 'None',
        selectedGoals: []
      });
    }
  }
}));
