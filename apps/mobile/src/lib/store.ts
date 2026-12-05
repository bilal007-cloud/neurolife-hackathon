import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import type { Lang } from './types';

const KEY = 'neurolife.session.v1';

/** Best guess for the API address:
 *  1. EXPO_PUBLIC_API_URL if set (e.g. your deployed API),
 *  2. on a phone running Expo Go: the same computer that serves the JS bundle, port 8000,
 *  3. otherwise localhost:8000. */
export function defaultApiUrl(): string {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, '');
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.hostname) {
      const { protocol, hostname, port, origin } = window.location;
      // Expo dev server (8081/19006): the API runs next to it on :8000.
      // Anything else: the API is serving this page, so use the same origin.
      if (port === '8081' || port === '19006') return `${protocol}//${hostname}:8000`;
      return origin;
    }
    return 'http://localhost:8000';
  }
  const hostUri = Constants.expoConfig?.hostUri; // "192.168.1.20:8081"
  const host = hostUri?.split(':')[0];
  if (host) return `http://${host}:8000`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';
}

type Persisted = {
  token: string | null; lang: Lang; apiUrl: string; name: string | null; isDemo: boolean; email: string | null;
  /** Demo only: the three linked demo people (person, caregiver, clinician) you can switch between. */
  personas: { key: string; name: string; role: string; token: string }[];
};

type State = Persisted & {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  set: (patch: Partial<Persisted>) => void;
  signOut: () => void;
};

async function readRaw(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(KEY) ?? null;
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

async function writeRaw(v: string) {
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, v);
    else await SecureStore.setItemAsync(KEY, v);
  } catch {
    /* storage unavailable: session lasts until reload */
  }
}

const initial: Persisted = { token: null, lang: 'en', apiUrl: defaultApiUrl(), name: null, isDemo: false, email: null, personas: [] };

export const useSession = create<State>((set, get) => ({
  ...initial,
  hydrated: false,
  hydrate: async () => {
    const raw = await readRaw();
    if (raw) {
      try {
        const saved = JSON.parse(raw) as Partial<Persisted>;
        set({ ...initial, ...saved, hydrated: true });
        return;
      } catch {
        /* ignore corrupt state */
      }
    }
    set({ hydrated: true });
  },
  set: (patch) => {
    set(patch);
    const { token, lang, apiUrl, name, isDemo, email, personas } = { ...get(), ...patch };
    writeRaw(JSON.stringify({ token, lang, apiUrl, name, isDemo, email, personas }));
  },
  signOut: () => {
    const { lang, apiUrl } = get();
    set({ token: null, name: null, isDemo: false, email: null, personas: [] });
    writeRaw(JSON.stringify({ token: null, lang, apiUrl, name: null, isDemo: false, email: null, personas: [] }));
  },
}));
