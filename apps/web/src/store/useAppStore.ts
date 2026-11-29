/**
 * Global client state (zustand + localStorage persistence).
 * Holds the household profile (persona, city, commute, sensitivities) and the
 * adopted-swap impact ledger.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Persona } from '@vayusense/shared';

export interface AdoptedSwap {
  quantityPerDay: number;
  daysPerWeek: number;
}

interface AppState {
  persona: Persona;
  city: string;
  coords: { lat: number; lng: number };
  locale: 'en' | 'hi';
  householdSize: number;
  commuteKm: number;
  sensitivities: string[];
  adoptedSwaps: Record<string, AdoptedSwap>;
  setPersona: (persona: Persona) => void;
  setCity: (city: string) => void;
  setCoords: (coords: { lat: number; lng: number }) => void;
  setLocale: (locale: 'en' | 'hi') => void;
  setHouseholdSize: (size: number) => void;
  setCommuteKm: (km: number) => void;
  toggleSensitivity: (item: string) => void;
  adoptSwap: (swapId: string, swap: AdoptedSwap) => void;
  removeSwap: (swapId: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      persona: 'family_kids',
      city: 'New Delhi',
      coords: { lat: 28.6139, lng: 77.209 },
      locale: 'en',
      householdSize: 4,
      commuteKm: 12,
      sensitivities: [],
      adoptedSwaps: {},
      setPersona: (persona) => set({ persona }),
      setCity: (city) => set({ city }),
      setCoords: (coords) => set({ coords }),
      setLocale: (locale) => set({ locale }),
      setHouseholdSize: (size) =>
        set({ householdSize: Math.min(12, Math.max(1, Math.round(size) || 1)) }),
      setCommuteKm: (km) => set({ commuteKm: Math.min(200, Math.max(0, Math.round(km) || 0)) }),
      toggleSensitivity: (item) =>
        set((state) => {
          const exists = state.sensitivities.includes(item);
          const sensitivities = exists
            ? state.sensitivities.filter((s) => s !== item)
            : [...state.sensitivities, item].slice(0, 6);
          return { sensitivities };
        }),
      adoptSwap: (swapId, swap) =>
        set((state) => ({ adoptedSwaps: { ...state.adoptedSwaps, [swapId]: swap } })),
      removeSwap: (swapId) =>
        set((state) => {
          const next = { ...state.adoptedSwaps };
          delete next[swapId];
          return { adoptedSwaps: next };
        }),
    }),
    {
      name: 'vayusense-profile',
      partialize: (state) => ({
        persona: state.persona,
        city: state.city,
        coords: state.coords,
        locale: state.locale,
        householdSize: state.householdSize,
        commuteKm: state.commuteKm,
        sensitivities: state.sensitivities,
        adoptedSwaps: state.adoptedSwaps,
      }),
    },
  ),
);
