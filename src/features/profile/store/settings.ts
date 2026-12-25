import { create } from 'zustand';

const SETTINGS_KEY = 'acnevision.userSettings';

export interface UserSettingsState {
  cameraIntroSeen: boolean;
  uploadConsentGiven: boolean;
  flashConsentGiven: boolean;
  realtimeAiEnabled: boolean;
  setCameraIntroSeen: (seen: boolean) => void;
  setUploadConsentGiven: (seen: boolean) => void;
  setFlashConsentGiven: (seen: boolean) => void;
  setRealtimeAiEnabled: (enabled: boolean) => void;
}

interface PersistedSettings {
  cameraIntroSeen: boolean;
  uploadConsentGiven: boolean;
  flashConsentGiven: boolean;
  realtimeAiEnabled: boolean;
}

const DEFAULTS: PersistedSettings = {
  cameraIntroSeen: false,
  uploadConsentGiven: false,
  flashConsentGiven: false,
  realtimeAiEnabled: true,
};

function readSettings(): PersistedSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<PersistedSettings>) };
  } catch {
    return DEFAULTS;
  }
}

function writeSettings(s: PersistedSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore storage quota errors
  }
}

const initial = readSettings();

const persist = (s: UserSettingsState) => {
  writeSettings({
    cameraIntroSeen: s.cameraIntroSeen,
    uploadConsentGiven: s.uploadConsentGiven,
    flashConsentGiven: s.flashConsentGiven,
    realtimeAiEnabled: s.realtimeAiEnabled,
  });
};

export const useSettings = create<UserSettingsState>((set, get) => ({
  ...initial,
  setCameraIntroSeen: (cameraIntroSeen) => {
    set({ cameraIntroSeen });
    persist(get());
  },
  setUploadConsentGiven: (uploadConsentGiven) => {
    set({ uploadConsentGiven });
    persist(get());
  },
  setFlashConsentGiven: (flashConsentGiven) => {
    set({ flashConsentGiven });
    persist(get());
  },
  setRealtimeAiEnabled: (realtimeAiEnabled) => {
    set({ realtimeAiEnabled });
    persist(get());
  },
}));
