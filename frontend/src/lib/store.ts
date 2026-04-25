import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Example store - customize for your app
type AppStore = {
  // UI state
  sidebarOpen: boolean;
  toggleSidebar: () => void;

  // User preferences (persisted to localStorage)
  theme: 'light' | 'dark' | 'system';
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
};

export const useAppStore = create<AppStore>()(
  persist(
    (set) => ({
      sidebarOpen: true,
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),

      theme: 'dark',
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: 'app-store', // localStorage key
      partialize: (state) => ({ theme: state.theme }), // Only persist theme
    }
  )
);
