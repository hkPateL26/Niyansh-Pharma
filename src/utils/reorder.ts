import Toast from 'react-native-toast-message';
import { router } from 'expo-router';
import { apiClient } from '../api/client';
import { getStockBoxCount, type ProductLike } from '../shared/pricing';
import { triggerLightHaptic, triggerSuccessHaptic } from './haptics';

export interface ReorderLineItem {
  product?: string | { _id?: string; ptr?: number; price?: number; mrp?: number } | null;
  productName?: string;
  name?: string;
  company?: string;
  form?: string;
  packing?: string;
  hsnCode?: string;
  scheme?: string;
  unitPrice?: number;
  ptr?: number;
  price?: number;
  mrp?: number;
  gstRate?: number;
  unitsPerBox?: number;
  boxes?: number;
  quantity?: number;
  inStock?: boolean;
  isActive?: boolean;
}

export interface ReorderableOrder {
  _id?: string;
  orderNumber?: string;
  items?: ReorderLineItem[];
}

interface ReorderResult {
  addedCount: number;
  skippedCount: number;
}

const isValidObjectId = (id: string): boolean => /^[a-fA-F0-9]{24}$/.test(id);

function extractRawId(productField: ReorderLineItem['product']): string {
  if (!productField) return '';
  if (typeof productField === 'string') return productField.trim();
  if (typeof productField === 'object' && productField._id) return String(productField._id).trim();
  return '';
}

function getStrictAuthoritativePrice(prod: ProductLike): number {
  const p = Number(prod.price);
  if (Number.isFinite(p) && p > 0) return p;
  const ptr = Number(prod.ptr);
  if (Number.isFinite(ptr) && ptr > 0) return ptr;
  // For hidePtr users where server bills at MRP, allow positive MRP
  if (prod.ptrVisible === false) {
    const mrp = Number(prod.mrp);
    if (Number.isFinite(mrp) && mrp > 0) return mrp;
  }
  return 0;
}

/**
 * Shared 1-Tap Reorder helper across Home, Orders/Ledger, and Order Detail.
 * Fetches live authoritative product pricing from the API so stale/₹0 items are never added to cart.
 */
export async function reorderItems(
  order: ReorderableOrder | null | undefined,
  addToCart: (product: ProductLike, quantity?: number, isBoxMode?: boolean) => void,
  products?: ProductLike[],
  options?: { navigateToCart?: boolean }
): Promise<ReorderResult> {
  const items = Array.isArray(order?.items) ? order!.items! : [];
  if (items.length === 0) {
    Toast.show({
      type: 'info',
      text1: 'Nothing to reorder',
      text2: 'This order does not contain any items.',
      visibilityTime: 2500,
    });
    return { addedCount: 0, skippedCount: 0 };
  }

  const catalogMap = new Map<string, ProductLike>();
  if (Array.isArray(products)) {
    products.forEach((p) => {
      if (p?._id) catalogMap.set(String(p._id), p);
    });
  }

  // Always resolve live authoritative product records from API in parallel
  const idsToFetch = [...new Set(items.map((it) => extractRawId(it.product)).filter(isValidObjectId))];
  const liveApiMap = new Map<string, ProductLike>();
  if (idsToFetch.length > 0) {
    await Promise.all(
      idsToFetch.map(async (id) => {
        try {
          const res = await apiClient.get(`/products/${encodeURIComponent(id)}`);
          const prod = (res.data?.product || res.data) as ProductLike | undefined;
          if (prod && prod._id) {
            liveApiMap.set(String(prod._id), prod);
          }
        } catch {
          // Fall back cleanly to catalogMap below if request fails
        }
      })
    );
  }

  let addedCount = 0;
  let skippedCount = 0;
  const skippedOutOfStock: string[] = [];
  const skippedUnpriced: string[] = [];

  items.forEach((it) => {
    const rawId = extractRawId(it.product);
    const label = it.productName || it.name || 'Medicine';
    const liveMatch = (rawId ? liveApiMap.get(rawId) : undefined) || (rawId ? catalogMap.get(rawId) : undefined);

    const liveStock = liveMatch ? getStockBoxCount(liveMatch) : null;
    const isUnavailable =
      it.inStock === false ||
      it.isActive === false ||
      (liveMatch && liveMatch.inStock === false) ||
      (liveStock !== null && liveStock <= 0);

    if (isUnavailable) {
      skippedCount += 1;
      skippedOutOfStock.push(label);
      return;
    }

    let qty = Math.max(1, Math.floor(Number(it.boxes || it.quantity) || 1));

    if (liveMatch) {
      const livePrice = getStrictAuthoritativePrice(liveMatch);
      if (!(livePrice > 0)) {
        skippedCount += 1;
        skippedUnpriced.push(label);
        return;
      }
      if (liveStock !== null && qty > liveStock) {
        qty = liveStock;
      }
      addToCart(liveMatch, qty, true);
      addedCount += 1;
      return;
    }

    // No live record fetched: only fall back if historical line carries a valid positive unit price
    const histPrice = Number(it.unitPrice ?? it.ptr ?? it.price) || 0;
    const histMrp = Number(it.mrp) || 0;
    if (!(histPrice > 0)) {
      skippedCount += 1;
      skippedUnpriced.push(label);
      return;
    }

    const productPayload: ProductLike = {
      _id: rawId || `reorder-${label}-${addedCount}`,
      name: label,
      company: it.company || 'Niyansh Pharma',
      form: it.form || 'Tablet',
      packing: it.packing || 'Standard Pack',
      hsnCode: it.hsnCode || '3004',
      scheme: it.scheme || '',
      price: histPrice,
      ptr: histPrice,
      mrp: histMrp > 0 ? histMrp : undefined,
      gstRate: it.gstRate ?? 12,
      unitsPerBox: Number(it.unitsPerBox) || 10,
      inStock: true,
    };

    addToCart(productPayload, qty, true);
    addedCount += 1;
  });

  if (addedCount > 0) {
    triggerSuccessHaptic();
    const orderTag = order?.orderNumber ? `#${order.orderNumber}` : 'order';
    const skipParts: string[] = [];
    if (skippedOutOfStock.length > 0) skipParts.push(`${skippedOutOfStock.length} out of stock`);
    if (skippedUnpriced.length > 0) skipParts.push(`${skippedUnpriced.length} price unavailable`);
    Toast.show({
      type: skippedCount > 0 ? 'info' : 'success',
      text1: `Added ${addedCount} item${addedCount > 1 ? 's' : ''} to cart — review & tap Place Order`,
      text2:
        skipParts.length > 0
          ? `Reordered from ${orderTag}. Skipped: ${skipParts.join(', ')}.`
          : `Live prices applied from ${orderTag}.`,
      visibilityTime: 3000,
    });
    if (options?.navigateToCart !== false) {
      router.push('/cart');
    }
  } else {
    triggerLightHaptic();
    const reason =
      skippedUnpriced.length > 0 && skippedOutOfStock.length === 0
        ? `Wholesale PTR is unavailable for: ${skippedUnpriced.join(', ')}.`
        : skippedOutOfStock.length > 0 && skippedUnpriced.length === 0
        ? `Currently out of stock: ${skippedOutOfStock.join(', ')}.`
        : 'Medicines in this order are currently out of stock or missing pricing.';
    Toast.show({
      type: 'error',
      text1: 'Cannot reorder items',
      text2: reason,
      visibilityTime: 3500,
    });
  }

  return { addedCount, skippedCount };
}
