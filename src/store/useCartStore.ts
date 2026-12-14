import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ProductLike } from '../shared/pricing';
import type { CartItemInput } from '../shared/cartPricing';

interface CartState {
  items: CartItemInput[];
  addToCart: (product: ProductLike, quantity?: number, isBoxMode?: boolean) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      addToCart: (product, quantity = 1, isBoxMode = false) =>
        set((state) => {
          const id = product._id;
          if (!id) return state;
          const addQty = Math.max(1, Number(quantity) || 1);
          const existingIdx = state.items.findIndex((i) => i.product?._id === id);
          if (existingIdx >= 0) {
            const updated = [...state.items];
            updated[existingIdx] = {
              ...updated[existingIdx],
              quantity: updated[existingIdx].quantity + addQty,
            };
            return { items: updated };
          }
          return {
            items: [
              ...state.items,
              {
                product,
                quantity: addQty,
                isBoxMode,
                unitsPerBox: Number(product.unitsPerBox) || 10,
              },
            ],
          };
        }),
      updateQuantity: (productId, quantity) =>
        set((state) => {
          if (quantity <= 0) {
            return { items: state.items.filter((i) => i.product?._id !== productId) };
          }
          return {
            items: state.items.map((i) =>
              i.product?._id === productId ? { ...i, quantity } : i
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
    }
  )
);
