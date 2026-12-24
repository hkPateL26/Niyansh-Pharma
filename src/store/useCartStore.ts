import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { getEffectiveMrp, getEffectivePtr, getStockBoxCount, type ProductLike } from '../shared/pricing';
import type { CartItemInput } from '../shared/cartPricing';

function hasValidOrderPrice(product: ProductLike): boolean {
  if (product.ptrVisible === false) {
    return getEffectiveMrp(product) > 0;
  }
  return getEffectivePtr(product) > 0;
}

function showStockToast(text1: string, text2: string) {
  Toast.show({
    type: 'info',
    text1,
    text2,
    visibilityTime: 2400,
  });
}

interface CartState {
  items: CartItemInput[];
  _hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  addToCart: (product: ProductLike, quantity?: number, isBoxMode?: boolean) => boolean;
  updateQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      _hasHydrated: false,
      setHasHydrated: (hydrated) => set({ _hasHydrated: hydrated }),
      addToCart: (product, quantity = 1, isBoxMode = false) => {
        let didAdd = false;
        set((state) => {
          const id = product._id;
          if (!id) return state;

          const stockCap = getStockBoxCount(product);
          if (product.inStock === false || (stockCap !== null && stockCap <= 0)) {
            showStockToast('Out of stock', `${product.name || 'This item'} is currently out of stock.`);
            return state;
          }

          if (!hasValidOrderPrice(product)) {
            showStockToast(
              'Quote / Price Unavailable',
              `Wholesale rate is not set for ${product.name || 'this item'}.`
            );
            return state;
          }

          const addQty = Math.max(1, Math.floor(Number(quantity) || 1));
          const existingIdx = state.items.findIndex((i) => i.product?._id === id);
          if (existingIdx >= 0) {
            const currentQty = Math.max(1, Math.floor(Number(state.items[existingIdx].quantity) || 1));
            if (stockCap !== null && currentQty >= stockCap) {
              showStockToast(
                'Stock limit reached',
                `Only ${stockCap} box${stockCap === 1 ? '' : 'es'} in stock — max already in cart.`
              );
              return state;
            }
            let nextQty = currentQty + addQty;
            if (stockCap !== null && nextQty > stockCap) {
              nextQty = stockCap;
              showStockToast(
                'Stock limit reached',
                `Only ${stockCap} box${stockCap === 1 ? '' : 'es'} in stock — max available added.`
              );
            }
            const updated = [...state.items];
            updated[existingIdx] = {
              ...updated[existingIdx],
              product: { ...updated[existingIdx].product, ...product },
              quantity: nextQty,
            };
            didAdd = true;
            return { items: updated };
          }

          let initialQty = addQty;
          if (stockCap !== null && initialQty > stockCap) {
            initialQty = stockCap;
            showStockToast(
              'Stock limit reached',
              `Only ${stockCap} box${stockCap === 1 ? '' : 'es'} in stock — max available added.`
            );
          }

          didAdd = true;
          return {
            items: [
              ...state.items,
              {
                product,
                quantity: initialQty,
                isBoxMode,
                unitsPerBox: Number(product.unitsPerBox) || 10,
              },
            ],
          };
        });
        return didAdd;
      },
      updateQuantity: (productId, quantity) =>
        set((state) => {
          if (quantity <= 0) {
            return { items: state.items.filter((i) => i.product?._id !== productId) };
          }
          const target = state.items.find((i) => i.product?._id === productId);
          if (!target) return state;

          const stockCap = getStockBoxCount(target.product);
          if (target.product.inStock === false || (stockCap !== null && stockCap <= 0)) {
            showStockToast('Out of stock', `${target.product.name || 'This item'} is currently out of stock.`);
            return state;
          }

          let nextQty = Math.floor(quantity);
          if (stockCap !== null && nextQty > stockCap) {
            nextQty = stockCap;
            showStockToast(
              'Stock limit reached',
              `Only ${stockCap} box${stockCap === 1 ? '' : 'es'} in stock — max available added.`
            );
          }

          return {
            items: state.items.map((i) =>
              i.product?._id === productId ? { ...i, quantity: nextQty } : i
            ),
          };
        }),
      removeFromCart: (productId) =>
        set((state) => ({
          items: state.items.filter((i) => i.product?._id !== productId),
        })),
      clearCart: () => set({ items: [] }),
    }),
    {
      name: 'niyansh_enquiry_cart',
      storage: createJSONStorage(() => AsyncStorage),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
