import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTabDockTotalHeight } from '../../src/utils/tabDock';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Surface, TouchableRipple } from 'react-native-paper';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import {
  Search,
  SlidersHorizontal,
  X,
  Package,
  Tag,
  Check,
  RotateCcw,
  Lock,
  LayoutGrid,
  List,
  Star,
  Sparkles,
} from 'lucide-react-native';
import { useCartStore } from '../../src/store/useCartStore';
import { useFavoritesStore } from '../../src/store/useFavoritesStore';
import { apiClient, resolveMediaUrl } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';
import { useLanguage } from '../../src/context/LanguageContext';
import { formatCurrency } from '../../src/shared/formatters';
import {
  cleanPharmaText,
  getEffectiveMrp,
  getEffectivePtr,
  getMarginPercent,
  isNewProduct,
  ProductLike,
} from '../../src/shared/pricing';
import { CatalogSkeleton } from '../../src/components/Skeleton';
import { ProProductCard } from '../../src/components/ProProductCard';
import { FloatingCartBar } from '../../src/components/FloatingCartBar';
import { NavyWaveHeader, useSafeHeaderTop } from '../../src/components/NavyWaveHeader';
import { TypewriterText } from '../../src/components/TypewriterText';
import { triggerLightHaptic, triggerSelectionHaptic } from '../../src/utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

const QUICK_FORMS = ['All', 'Tablet', 'Capsule', 'Syrup', 'Injection', 'Drops', 'Cream'];

export default function CatalogScreen() {
  const insets = useSafeAreaInsets();
  const headerTop = useSafeHeaderTop(10);
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string; form?: string; company?: string }>();
  const { colors, isDark } = useTheme();
  const { language, t } = useLanguage();
  const { user, isAuthenticated } = useAuth();
  const authCacheKey = isAuthenticated ? String(user?._id || user?.phone || 'auth') : 'guest';
  const cartCount = useCartStore((s) => s.items.length);
  const favoriteProductIds = useFavoritesStore((s) => s.favoriteProductIds);

  const [searchInput, setSearchInput] = useState(params.q ? String(params.q) : '');
  const [debouncedSearch, setDebouncedSearch] = useState(params.q ? String(params.q).trim() : '');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedForm, setSelectedForm] = useState<string>(params.form ? String(params.form) : 'All');
  const [selectedCompany, setSelectedCompany] = useState<string>(params.company ? String(params.company) : '');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [schemesOnly, setSchemesOnly] = useState<boolean>(false);
  const [favoritesOnly, setFavoritesOnly] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const filterSheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['72%'], []);

  useEffect(() => {
    if (params.q !== undefined) {
      const q = String(params.q);
      const qTrim = q.trim();
      setSearchInput((prev) => (prev === q ? prev : q));
      setDebouncedSearch((prev) => (prev === qTrim ? prev : qTrim));
    }
    if (params.form !== undefined) {
      setSelectedForm(String(params.form) || 'All');
    }
    if (params.company !== undefined) {
      setSelectedCompany(String(params.company) || '');
    }
  }, [params.q, params.form, params.company]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  const { data: metaFilters } = useQuery({
    queryKey: ['product-meta-filters'],
    queryFn: async () => {
      const [metaRes, compRes] = await Promise.all([
        apiClient.get('/products/meta/filters').catch(() => ({ data: {} })),
        apiClient.get('/companies').catch(() => ({ data: {} })),
      ]);
      const meta = metaRes.data || {};
      const compList = Array.isArray(compRes.data?.companies)
        ? compRes.data.companies.map((c: { name?: string }) => c.name).filter(Boolean)
        : Array.isArray(meta.companies)
        ? meta.companies
        : [];
      return {
        companies: compList as string[],
        categories: (Array.isArray(meta.categories) ? meta.categories : []) as string[],
        forms: (Array.isArray(meta.forms) ? meta.forms : []) as string[],
      };
    },
    staleTime: 5 * 60 * 1000,
  });

  const {
    data: productsData,
    isLoading,
    isFetching,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ['catalog-products', authCacheKey, debouncedSearch, selectedForm, selectedCompany, selectedCategory, inStockOnly, schemesOnly, favoritesOnly],
    queryFn: async () => {
      const queryParams: Record<string, string | number | boolean> = { limit: schemesOnly || favoritesOnly ? 200 : 60 };
      if (debouncedSearch) queryParams.search = debouncedSearch;
      if (selectedForm && selectedForm !== 'All') queryParams.form = selectedForm;
      if (selectedCompany) queryParams.company = selectedCompany;
      if (selectedCategory) queryParams.category = selectedCategory;
      if (inStockOnly) queryParams.inStock = true;

      const res = await apiClient.get('/products', { params: queryParams });
      const list: ProductLike[] =
        res.data?.products || res.data?.data || (Array.isArray(res.data) ? res.data : []);
      return {
        products: list,
        total: Number(res.data?.total || list.length),
      };
    },
    placeholderData: (prev) => prev,
    staleTime: 30 * 1000,
  });

  const rawProducts = productsData?.products || [];
  const products = useMemo(() => {
    let list = rawProducts;
    if (schemesOnly) {
      list = list.filter((p) => cleanPharmaText(p.scheme, '') !== '');
    }
    if (favoritesOnly) {
      const favSet = new Set(favoriteProductIds);
      list = list.filter((p) => p._id && favSet.has(String(p._id)));
    }
    return list;
  }, [rawProducts, schemesOnly, favoritesOnly, favoriteProductIds]);
  const activeFilterCount =
    (selectedCompany ? 1 : 0) +
    (selectedCategory ? 1 : 0) +
    (selectedForm !== 'All' ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (schemesOnly ? 1 : 0) +
    (favoritesOnly ? 1 : 0);

  const openFilterSheet = useCallback(() => {
    triggerLightHaptic();
    filterSheetRef.current?.present();
  }, []);

  const resetFilters = useCallback(() => {
    triggerSelectionHaptic();
    setSelectedForm('All');
    setSelectedCompany('');
    setSelectedCategory('');
    setInStockOnly(false);
    setSchemesOnly(false);
    setFavoritesOnly(false);
  }, []);

  const renderBackdrop = useCallback(
    (props: React.ComponentProps<typeof BottomSheetBackdrop>) => (
      <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.45} />
    ),
    []
  );

  const renderItem = useCallback(
    ({ item }: { item: ProductLike }) => (
      <View style={viewMode === 'grid' ? styles.gridItemOuter : { paddingHorizontal: 14, paddingBottom: 10 }}>
        <ProProductCard item={item} variant={viewMode} />
      </View>
    ),
    [viewMode]
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Top Search & Filter Header */}
      <View
        style={[
          styles.header,
          { backgroundColor: colors.primaryNavy, paddingTop: headerTop, overflow: 'hidden' },
        ]}
      >
        <NavyWaveHeader compact />
        <View style={styles.titleRow}>
          <Text allowFontScaling={false} style={styles.headerTitle}>
            {t('mobile.catalog.title', 'Wholesale Catalog')}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text allowFontScaling={false} style={styles.headerCount}>
              {productsData?.total ?? products.length} SKUs
            </Text>
            <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 8, padding: 2 }}>
              <TouchableOpacity
                onPress={() => { triggerSelectionHaptic(); setViewMode('grid'); }}
                style={{ paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, backgroundColor: viewMode === 'grid' ? '#0F766E' : 'transparent' }}
              >
                <LayoutGrid color="#FFFFFF" size={14} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { triggerSelectionHaptic(); setViewMode('list'); }}
                style={{ paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, backgroundColor: viewMode === 'list' ? '#0F766E' : 'transparent' }}
              >
                <List color="#FFFFFF" size={14} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: isDark ? '#13263E' : '#FFFFFF',
                borderColor: isDark ? '#1E334D' : '#E2E8F0',
              },
            ]}
          >
            <Search color={colors.textMuted} size={17} />
            <TextInput
              value={searchInput}
              onChangeText={setSearchInput}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              placeholder={t('mobile.catalog.searchPlaceholder', 'Search name, salt, company...')}
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
              returnKeyType="search"
              onSubmitEditing={() => setSearchFocused(false)}
            />
            {isFetching && debouncedSearch.length >= 2 ? (
              <ActivityIndicator size="small" color={colors.teal} />
            ) : null}
            {searchInput.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  setSearchInput('');
                  setDebouncedSearch('');
                }}
              >
                <X color={colors.textMuted} size={16} />
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity
            onPress={openFilterSheet}
            activeOpacity={0.8}
            style={[
              styles.filterBtn,
              { backgroundColor: activeFilterCount > 0 ? '#0F766E' : 'rgba(255,255,255,0.12)' },
            ]}
          >
            <SlidersHorizontal color="#FFFFFF" size={18} />
            {activeFilterCount > 0 ? (
              <View style={styles.filterBadge}>
                <Text allowFontScaling={false} style={styles.filterBadgeText}>
                  {activeFilterCount}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>

        {/* Live Search Suggestions List (reuses single debounced query — zero duplicate requests) */}
        {searchFocused && debouncedSearch.length >= 2 && products.length > 0 ? (
          <View
            style={{
              borderRadius: 12,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              overflow: 'hidden',
            }}
          >
            {products.slice(0, 5).map((sug, idx) => (
              <TouchableOpacity
                key={`sug-${String(sug._id || idx)}`}
                activeOpacity={0.8}
                onPress={() => {
                  triggerLightHaptic();
                  setSearchFocused(false);
                  if (sug._id) router.push(`/product/${sug._id}`);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 9,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderBottomWidth: idx < Math.min(4, products.length - 1) ? StyleSheet.hairlineWidth : 0,
                  borderBottomColor: colors.border,
                }}
              >
                <Search color={colors.teal} size={13} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: FONT_BOLD, fontSize: 12, color: colors.text }}>
                    {sug.name}
                  </Text>
                  <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: FONT_REGULAR, fontSize: 10.5, color: colors.textMuted }}>
                    {cleanPharmaText(sug.company || sug.brand, 'Niyansh Pharma')}
                    {sug.packing ? ` • ${sug.packing}` : ''}
                  </Text>
                </View>
                {isNewProduct(sug) ? (
                  <View style={{ backgroundColor: isDark ? '#0D9488' : '#059669', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 }}>
                    <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 8.5 }}>NEW</Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {/* Quick Form & Trade Schemes Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}
        >
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => {
              triggerSelectionHaptic();
              setFavoritesOnly((v) => !v);
            }}
            style={[
              styles.chip,
              { flexDirection: 'row', alignItems: 'center', gap: 5 },
              favoritesOnly
                ? { backgroundColor: '#0D9488', borderColor: '#5EEAD4' }
                : {
                    backgroundColor: 'rgba(255,255,255,0.09)',
                    borderColor: 'rgba(255,255,255,0.18)',
                  },
            ]}
          >
            <Star
              color={favoritesOnly ? '#FFFFFF' : '#FDE047'}
              fill={favoritesOnly ? '#FFFFFF' : favoriteProductIds.length > 0 ? '#FDE047' : 'transparent'}
              size={12}
            />
            <Text allowFontScaling={false} style={styles.chipText}>
              Regulars{favoriteProductIds.length > 0 ? ` (${favoriteProductIds.length})` : ''}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => {
              triggerSelectionHaptic();
              setSchemesOnly((v) => !v);
            }}
            style={[
              styles.chip,
              { flexDirection: 'row', alignItems: 'center', gap: 5 },
              schemesOnly
                ? { backgroundColor: '#B45309', borderColor: '#FCD34D' }
                : {
                    backgroundColor: 'rgba(255,255,255,0.09)',
                    borderColor: 'rgba(255,255,255,0.18)',
                  },
            ]}
          >
            <Tag color={schemesOnly ? '#FFFFFF' : '#FCD34D'} size={12} />
            <Text allowFontScaling={false} style={styles.chipText}>
              {t('mobile.order.tradeSchemes', 'Trade Schemes')}
            </Text>
          </TouchableOpacity>

          {QUICK_FORMS.map((form) => {
            const active = selectedForm === form;
            return (
              <TouchableOpacity
                key={form}
                activeOpacity={0.8}
                onPress={() => {
                  triggerSelectionHaptic();
                  setSelectedForm(form);
                }}
                style={[
                  styles.chip,
                  active
                    ? { backgroundColor: colors.tealBright, borderColor: colors.tealBright }
                    : {
                        backgroundColor: 'rgba(255,255,255,0.09)',
                        borderColor: 'rgba(255,255,255,0.18)',
                      },
                ]}
              >
                <Text allowFontScaling={false} style={styles.chipText}>
                  {form}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Typewriter Search Summary Reveal */}
      {debouncedSearch.length >= 2 && !isLoading && products.length > 0 ? (
        <View
          style={{
            marginHorizontal: 12,
            marginTop: 10,
            marginBottom: 2,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 10,
            borderWidth: 1,
            backgroundColor: colors.badgeTealBg,
            borderColor: isDark ? 'rgba(45,212,191,0.35)' : '#99F6E4',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Sparkles color={colors.teal} size={14} />
          <TypewriterText
            text={`Found ${productsData?.total ?? products.length} matching formulation${(productsData?.total ?? products.length) === 1 ? '' : 's'} for "${debouncedSearch}". Pull down to sync latest stock.`}
            style={{
              flex: 1,
              fontFamily: FONT_SEMIBOLD,
              fontSize: 11.5,
              color: colors.text,
              lineHeight: 16,
            }}
          />
        </View>
      ) : null}

      {/* Catalog Grid */}
      {isLoading && products.length === 0 ? (
        <CatalogSkeleton showFilterChips={false} cardCount={6} />
      ) : products.length === 0 ? (
        <View style={styles.centerBox}>
          {favoritesOnly ? (
            <Star color={colors.teal} size={40} />
          ) : (
            <Package color={colors.textMuted} size={40} />
          )}
          <Text allowFontScaling={false} style={[styles.emptyTitle, { color: colors.text }]}>
            {favoritesOnly && favoriteProductIds.length === 0
              ? 'No Regulars starred yet'
              : 'No medicines match your filter'}
          </Text>
          {favoritesOnly && favoriteProductIds.length === 0 ? (
            <Text
              allowFontScaling={false}
              style={{
                fontFamily: FONT_REGULAR,
                fontSize: 12.5,
                color: colors.textMuted,
                textAlign: 'center',
                paddingHorizontal: 28,
              }}
            >
              Tap the ★ icon on any medicine to save it to your quick reorder list.
            </Text>
          ) : null}
          <TouchableOpacity
            onPress={resetFilters}
            style={[styles.resetBtn, { backgroundColor: colors.teal }]}
          >
            <Text allowFontScaling={false} style={styles.resetBtnText}>
              {favoritesOnly ? 'Browse All Medicines' : 'Reset Filters'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Animated.View entering={FadeIn.duration(180)} style={{ flex: 1 }}>
          <FlashList
            key={viewMode}
            data={products}
            numColumns={viewMode === 'grid' ? 2 : 1}
            keyExtractor={(item, idx) => String(item._id || idx)}
            renderItem={renderItem}
            contentContainerStyle={[styles.listContent, { paddingBottom: getTabDockTotalHeight(insets.bottom) + (cartCount > 0 ? 64 : 16) }]}
            onRefresh={() => {
              triggerLightHaptic();
              refetch();
            }}
            refreshing={isRefetching}
          />
        </Animated.View>
      )}

      <FloatingCartBar />

      {/* Filter Bottom Sheet */}
      <BottomSheetModal
        ref={filterSheetRef}
        index={0}
        snapPoints={snapPoints}
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: colors.surface }}
        handleIndicatorStyle={{ backgroundColor: colors.border }}
      >
        <BottomSheetScrollView contentContainerStyle={styles.sheetContent}>
          <View style={styles.sheetHeader}>
            <Text allowFontScaling={false} style={[styles.sheetTitle, { color: colors.text }]}>
              Filter Catalog
            </Text>
            <TouchableOpacity onPress={resetFilters} style={styles.sheetResetBtn}>
              <RotateCcw color={colors.teal} size={14} />
              <Text allowFontScaling={false} style={[styles.sheetResetText, { color: colors.teal }]}>
                Reset
              </Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.stockToggleRow, { borderColor: colors.border }]}>
            <Text allowFontScaling={false} style={[styles.sheetSectionLabel, { color: colors.text }]}>
              In-Stock Medicines Only
            </Text>
            <Switch
              value={inStockOnly}
              onValueChange={(v) => {
                triggerSelectionHaptic();
                setInStockOnly(v);
              }}
              trackColor={{ false: colors.border, true: colors.teal }}
              thumbColor="#FFFFFF"
            />
          </View>

          <Text allowFontScaling={false} style={[styles.sheetSectionLabel, { color: colors.text }]}>
            Formulation
          </Text>
          <View style={styles.wrapChips}>
            {['All', ...(metaFilters?.forms?.length ? metaFilters.forms.slice(0, 14) : QUICK_FORMS.slice(1))].map(
              (f) => {
                const active = selectedForm === f;
                return (
                  <TouchableOpacity
                    key={f}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setSelectedForm(f);
                    }}
                    style={[
                      styles.sheetChip,
                      {
                        backgroundColor: active ? colors.badgeTealBg : colors.surfaceAlt,
                        borderColor: active ? colors.teal : colors.border,
                      },
                    ]}
                  >
                    <Text
                      allowFontScaling={false}
                      style={[
                        styles.sheetChipText,
                        { color: active ? colors.teal : colors.textMedium },
                      ]}
                    >
                      {f}
                    </Text>
                  </TouchableOpacity>
                );
              }
            )}
          </View>

          {metaFilters?.categories?.length ? (
            <>
              <Text allowFontScaling={false} style={[styles.sheetSectionLabel, { color: colors.text }]}>
                Category
              </Text>
              <View style={styles.wrapChips}>
                {metaFilters.categories.slice(0, 12).map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => {
                        triggerSelectionHaptic();
                        setSelectedCategory(active ? '' : cat);
                      }}
                      style={[
                        styles.sheetChip,
                        {
                          backgroundColor: active ? colors.badgeTealBg : colors.surfaceAlt,
                          borderColor: active ? colors.teal : colors.border,
                        },
                      ]}
                    >
                      <Text
                        allowFontScaling={false}
                        style={[
                          styles.sheetChipText,
                          { color: active ? colors.teal : colors.textMedium },
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          ) : null}

          {metaFilters?.companies?.length ? (
            <>
              <Text allowFontScaling={false} style={[styles.sheetSectionLabel, { color: colors.text }]}>
                Company / Manufacturer
              </Text>
              <View style={styles.wrapChips}>
                {metaFilters.companies.slice(0, 18).map((comp) => {
                  const active = selectedCompany === comp;
                  return (
                    <TouchableOpacity
                      key={comp}
                      onPress={() => {
                        triggerSelectionHaptic();
                        setSelectedCompany(active ? '' : comp);
                      }}
                      style={[
                        styles.sheetChip,
                        {
                          backgroundColor: active ? colors.badgeTealBg : colors.surfaceAlt,
                          borderColor: active ? colors.teal : colors.border,
                        },
                      ]}
                    >
                      {active ? <Check color={colors.teal} size={12} /> : null}
                      <Text
                        allowFontScaling={false}
                        style={[
                          styles.sheetChipText,
                          { color: active ? colors.teal : colors.textMedium },
                        ]}
                      >
                        {comp}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          ) : null}

          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              filterSheetRef.current?.dismiss();
            }}
            style={[styles.applyBtn, { backgroundColor: colors.teal }]}
          >
            <Text allowFontScaling={false} style={styles.applyBtnText}>
              Apply Filters
            </Text>
          </TouchableOpacity>
        </BottomSheetScrollView>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 18,
    includeFontPadding: false,
  },
  headerCount: {
    color: '#99F6E4',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12,
    includeFontPadding: false,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONT_REGULAR,
    fontSize: 13,
    paddingVertical: 2,
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    flexShrink: 0,
  },
  filterBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 9,
    includeFontPadding: false,
  },
  chipsScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  chipText: {
    color: '#FFFFFF',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12,
    includeFontPadding: false,
  },
  listContent: {
    paddingHorizontal: 8,
    paddingTop: 12,
    paddingBottom: 24,
  },
  gridItemOuter: {
    flex: 1,
    padding: 5,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    flex: 1,
  },
  imgBox: {
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    position: 'relative',
  },
  img: {
    width: '100%',
    height: '100%',
  },
  schemePill: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  schemeText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 9,
    includeFontPadding: false,
  },
  stockPill: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  stockText: {
    fontFamily: FONT_BOLD,
    fontSize: 9,
    includeFontPadding: false,
  },
  cardBody: {
    padding: 10,
    gap: 4,
  },
  companyText: {
    fontFamily: FONT_BOLD,
    fontSize: 10,
    textTransform: 'uppercase',
    includeFontPadding: false,
  },
  productName: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
    minHeight: 34,
  },
  priceRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 4,
  },
  ptrLabel: {
    fontFamily: FONT_BOLD,
    fontSize: 9,
    includeFontPadding: false,
  },
  ptrValue: {
    fontFamily: FONT_BOLD,
    fontSize: 14,
    includeFontPadding: false,
  },
  mrpBox: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  mrpValue: {
    fontFamily: FONT_REGULAR,
    fontSize: 10,
    textDecorationLine: 'line-through',
    includeFontPadding: false,
  },
  marginBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    marginTop: 2,
  },
  marginText: {
    fontFamily: FONT_BOLD,
    fontSize: 9,
    includeFontPadding: false,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  stateText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 13,
  },
  emptyTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 16,
  },
  resetBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  resetBtnText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 13,
    includeFontPadding: false,
  },
  sheetContent: {
    padding: 20,
    paddingBottom: 36,
    gap: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 18,
  },
  sheetResetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  sheetResetText: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
  },
  stockToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  sheetSectionLabel: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sheetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  sheetChipText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12,
    includeFontPadding: false,
  },
  applyBtn: {
    marginTop: 8,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 14,
    includeFontPadding: false,
  },
  aiFab: {
    position: 'absolute',
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#2dd4bf',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 7,
    zIndex: 45,
  },
  aiFabText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 12,
    includeFontPadding: false,
  },
});
