import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import * as Location from 'expo-location';
import { X, Navigation, MapPin, CheckCircle2 } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { triggerLightHaptic, triggerSuccessHaptic } from '../utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

const DEFAULT_LAT = 22.287219;
const DEFAULT_LNG = 70.761947;

export interface MapPinResult {
  lat: number;
  lng: number;
  mapUrl: string;
  formattedAddress: string;
  city: string;
  pincode: string;
}

interface MapPinModalProps {
  visible: boolean;
  initialPin?: { lat: number; lng: number } | null;
  onClose: () => void;
  onConfirm: (result: MapPinResult) => void;
}

const MapWebView = WebView as unknown as React.ComponentType<Record<string, unknown>>;

export function MapPinModal({
  visible,
  initialPin,
  onClose,
  onConfirm,
}: MapPinModalProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const webViewRef = useRef<WebView>(null);

  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: initialPin?.lat || DEFAULT_LAT,
    lng: initialPin?.lng || DEFAULT_LNG,
  });
  const [previewAddress, setPreviewAddress] = useState('Move map or tap to position shop pin');
  const [previewCity, setPreviewCity] = useState('');
  const [previewPin, setPreviewPin] = useState('');
  const [locating, setLocating] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (visible) {
      const startLat = initialPin?.lat || DEFAULT_LAT;
      const startLng = initialPin?.lng || DEFAULT_LNG;
      setCoords({ lat: startLat, lng: startLng });
      reverseLookup(startLat, startLng);
    }
  }, [visible, initialPin]);

  const reverseLookup = async (lat: number, lng: number) => {
    try {
      const places = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      if (places && places.length > 0) {
        const p = places[0];
        const parts = [p.name, p.street, p.district || p.subregion, p.city, p.region]
          .filter(Boolean)
          .filter((v, i, arr) => arr.indexOf(v) === i);
        const addr = parts.join(', ');
        setPreviewAddress(addr || `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
        setPreviewCity(p.city || p.subregion || '');
        setPreviewPin((p.postalCode || '').replace(/\D/g, '').slice(0, 6));
        return {
          formattedAddress: addr,
          city: p.city || p.subregion || '',
          pincode: (p.postalCode || '').replace(/\D/g, '').slice(0, 6),
        };
      }
    } catch {
      setPreviewAddress(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    }
    return { formattedAddress: '', city: '', pincode: '' };
  };

  const leafletHtml = useMemo(() => {
    const startLat = initialPin?.lat || DEFAULT_LAT;
    const startLng = initialPin?.lng || DEFAULT_LNG;
    return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #eef2f7; }
    .leaflet-control-attribution { font-size: 9px !important; opacity: 0.7; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: true }).setView([${startLat}, ${startLng}], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(map);

    function postCenter() {
      var c = map.getCenter();
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ lat: c.lat, lng: c.lng }));
      }
    }

    map.on('moveend', postCenter);
    map.on('click', function(e) {
      map.panTo(e.latlng, { animate: true });
    });

    window.panToCoords = function(lat, lng) {
      map.setView([lat, lng], 17, { animate: true });
    };
  </script>
</body>
</html>`;
  }, [initialPin?.lat, initialPin?.lng]);

  const handleWebViewMessage = (e: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(e.nativeEvent.data);
      if (typeof data.lat === 'number' && typeof data.lng === 'number') {
        const lat = Number(data.lat.toFixed(6));
        const lng = Number(data.lng.toFixed(6));
        setCoords({ lat, lng });
        reverseLookup(lat, lng);
      }
    } catch {}
  };

  const handleUseCurrentGps = async () => {
    triggerLightHaptic();
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setPreviewAddress('Location permission denied. Drag map manually.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      setCoords({ lat, lng });
      webViewRef.current?.injectJavaScript(`window.panToCoords && window.panToCoords(${lat}, ${lng}); true;`);
      await reverseLookup(lat, lng);
      triggerSuccessHaptic();
    } catch {
      setPreviewAddress('Could not fetch GPS. Drag map manually.');
    } finally {
      setLocating(false);
    }
  };

  const handleConfirm = async () => {
    triggerSuccessHaptic();
    setConfirming(true);
    try {
      const geo = await reverseLookup(coords.lat, coords.lng);
      onConfirm({
        lat: coords.lat,
        lng: coords.lng,
        mapUrl: `https://maps.google.com/?q=${coords.lat},${coords.lng}`,
        formattedAddress: geo.formattedAddress || (previewAddress.includes('Move map') ? '' : previewAddress),
        city: geo.city || previewCity,
        pincode: geo.pincode || previewPin,
      });
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        {/* Header */}
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <View style={{ flex: 1 }}>
            <Text allowFontScaling={false} style={styles.headerTitle}>
              Pin Shop Location
            </Text>
            <Text allowFontScaling={false} style={styles.headerSub}>
              Drag map or tap to place pin on your medical store
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <X color="#FFFFFF" size={18} />
          </TouchableOpacity>
        </View>

        {/* Map Container with Centered Swiggy-style Pin */}
        <View style={styles.mapWrap}>
          <MapWebView
            ref={webViewRef}
            source={{ html: leafletHtml }}
            originWhitelist={['*']}
            javaScriptEnabled
            domStorageEnabled
            onMessage={handleWebViewMessage}
            style={{ flex: 1 }}
          />

          {/* Centered Floating Pin */}
          <View pointerEvents="none" style={styles.centerPinWrap}>
            <View style={styles.pinBubble}>
              <MapPin color="#FFFFFF" size={20} fill="#0F766E" />
            </View>
            <View style={styles.pinShadow} />
          </View>

          {/* Floating Use Current GPS Button */}
          <TouchableOpacity
            onPress={handleUseCurrentGps}
            disabled={locating}
            style={[styles.gpsFloatBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            {locating ? (
              <ActivityIndicator size="small" color={colors.teal} />
            ) : (
              <Navigation color={colors.teal} size={15} />
            )}
            <Text allowFontScaling={false} style={[styles.gpsFloatText, { color: colors.teal }]}>
              {locating ? 'Locating...' : 'Use Current GPS'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Bottom Address Preview & Confirm */}
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 14),
            },
          ]}
        >
          <View style={styles.addrRow}>
            <MapPin color={colors.teal} size={18} />
            <View style={{ flex: 1 }}>
              <Text allowFontScaling={false} style={[styles.coordsText, { color: colors.textMuted }]}>
                {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </Text>
              <Text style={[styles.addrPreview, { color: colors.text }]} numberOfLines={2}>
                {previewAddress}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            disabled={confirming}
            onPress={handleConfirm}
            style={[styles.confirmBtn, { backgroundColor: colors.teal }]}
          >
            {confirming ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <CheckCircle2 color="#FFFFFF" size={18} />
                <Text allowFontScaling={false} style={styles.confirmBtnText}>
                  Confirm Pin & Auto-Fill Address
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    backgroundColor: '#07223B',
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 16, includeFontPadding: false },
  headerSub: { color: '#99F6E4', fontFamily: FONT_REGULAR, fontSize: 11, marginTop: 2 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapWrap: { flex: 1, position: 'relative' },
  centerPinWrap: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -20,
    marginTop: -42,
    alignItems: 'center',
  },
  pinBubble: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#07223B',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.24,
    shadowRadius: 6,
    elevation: 6,
  },
  pinShadow: {
    width: 10,
    height: 4,
    borderRadius: 5,
    backgroundColor: 'rgba(15,23,42,0.35)',
    marginTop: 2,
  },
  gpsFloatBtn: {
    position: 'absolute',
    bottom: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
  },
  gpsFloatText: { fontFamily: FONT_BOLD, fontSize: 12, includeFontPadding: false },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    gap: 12,
  },
  addrRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  coordsText: { fontFamily: FONT_SEMIBOLD, fontSize: 10.5 },
  addrPreview: { fontFamily: FONT_BOLD, fontSize: 13, lineHeight: 18, marginTop: 2 },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },
  confirmBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 14, includeFontPadding: false },
});
