import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type DailyGoalType = 'minutes' | 'lessons';
export type StudyDaysOption = 'daily' | 'weekdays' | 'custom';

export interface LearningPreferences {
  dailyGoalType: DailyGoalType;
  dailyGoalValue: number; // e.g., 60 mins or 3 lessons; 0 = unconfigured
  studyDays: StudyDaysOption;
  customDays: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
  reminderTime: string; // e.g. "20:00"
  enableNotifications: boolean;
  enableStreak: boolean;
  enableAchievements: boolean;
  enableWeeklySummary: boolean;
}

interface LearningStoreState extends LearningPreferences {
  updatePreferences: (prefs: Partial<LearningPreferences>) => void;
  resetPreferences: () => void;
}

export async function switchLearning(id:string){
 const name='localstudy-learning-preferences:'+id
 useLearningStore.persist.setOptions({name})
 if(localStorage.getItem(name))await useLearningStore.persist.rehydrate()
 else useLearningStore.getState().resetPreferences()
}
const DEFAULT_PREFERENCES: LearningPreferences = {
  dailyGoalType: 'minutes',
  dailyGoalValue: 60, // default 60 minutes
  studyDays: 'daily',
  customDays: [1, 2, 3, 4, 5],
  reminderTime: '20:00',
  enableNotifications: true,
  enableStreak: true,
  enableAchievements: true,
  enableWeeklySummary: true,
};

export const useLearningStore = create<LearningStoreState>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFERENCES,

      updatePreferences: (prefs) =>
        set((state) => ({
          ...state,
          ...prefs,
        })),

      resetPreferences: () => set(DEFAULT_PREFERENCES),
    }),
    {
      name: 'localstudy-learning-preferences',
    }
  )
);
