import { create } from 'zustand';

export type BasemapMode =
  | 'osm'
  | 'topo'
  | 'flat'
  | 'satellite'
  | 'hybrid'
  | 'atlas'
  | 'dark';

interface UiState {
  theme: 'light' | 'dark';
  dir: 'rtl' | 'ltr';
  sidebarOpen: boolean;
  basemap: BasemapMode;
  showTargets: boolean;
  showEvents: boolean;
  showTracks: boolean;
  showCellZones: boolean;
  showTargetHeat: boolean;
  showEventHeat: boolean;
  showTargetLabels: boolean;
  showEventLabels: boolean;
  showTrackLabels: boolean;
  showDatesInLabels: boolean;
  showTrackArrows: boolean;
  toggleTheme: () => void;
  toggleDir: () => void;
  setSidebarOpen: (open: boolean) => void;
  setBasemap: (mode: BasemapMode) => void;
  toggleLayer: (
    key:
      | 'showTargets'
      | 'showEvents'
      | 'showTracks'
      | 'showCellZones'
      | 'showTargetHeat'
      | 'showEventHeat'
      | 'showTargetLabels'
      | 'showEventLabels'
      | 'showTrackLabels'
      | 'showDatesInLabels'
      | 'showTrackArrows',
  ) => void;
}

export const useUiStore = create<UiState>((set) => ({
  theme: 'light',
  dir: 'rtl',
  sidebarOpen: true,
  basemap: 'flat',
  showTargets: true,
  showEvents: true,
  showTracks: true,
  showCellZones: false,
  showTargetHeat: false,
  showEventHeat: false,
  showTargetLabels: true,
  showEventLabels: true,
  showTrackLabels: true,
  showDatesInLabels: true,
  showTrackArrows: true,
  toggleTheme: () =>
    set((s) => {
      const next = s.theme === 'light' ? 'dark' : 'light';
      document.documentElement.classList.toggle('dark', next === 'dark');
      return { theme: next };
    }),
  toggleDir: () =>
    set((s) => {
      const next = s.dir === 'rtl' ? 'ltr' : 'rtl';
      document.documentElement.setAttribute('dir', next);
      document.documentElement.setAttribute('lang', next === 'rtl' ? 'ar' : 'en');
      return { dir: next };
    }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setBasemap: (mode) => set({ basemap: mode }),
  toggleLayer: (key) => set((s) => ({ [key]: !s[key] })),
}));
