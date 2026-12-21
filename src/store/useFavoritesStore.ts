import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface FavoritesState {
  favoriteProductIds: string[];
  toggleFavorite: (id: string) => boolean;
  isFavorite: (id?: string | null) => boolean;
}

/**
 * Lightweight persisted "My Regulars / Favorites" store for B2B chemists
 * to star frequently reordered medicines and filter them in 1 tap.
 */
export const useFavoritesStore = create<FavoritesState>()(
  persist(
    (set, get) => ({
      favoriteProductIds: [],
      toggleFavorite: (id) => {
        const cleanId = String(id || '').trim();
        if (!cleanId) return false;
        const current = get().favoriteProductIds;
        const exists = current.includes(cleanId);
        const next = exists
          ? current.filter((x) => x !== cleanId)
          : [cleanId, ...current];
        set({ favoriteProductIds: next });
        return !exists;
      },
      isFavorite: (id) => {
        const cleanId = String(id || '').trim();
        if (!cleanId) return false;
        return get().favoriteProductIds.includes(cleanId);
      },
    }),
    {
      name: 'niyansh_regular_favorites',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
