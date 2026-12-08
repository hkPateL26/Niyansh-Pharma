import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, MapPin, Loader2 } from 'lucide-react';

const DEFAULT_CENTER = [22.3039, 70.8022]; // Rajkot, Gujarat

const PIN_ICON = L.divIcon({
  className: 'np-map-pin-icon',
  html: `<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 6px rgba(12,61,108,0.45));">
    <svg width="30" height="30" viewBox="0 0 24 24" fill="#ea580c" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
      <circle cx="12" cy="10" r="3" fill="#ffffff"/>
    </svg>
  </div>`,
  iconSize: [32, 32],
  iconAnchor: [16, 30],
});

export default function MapLocationPicker({ value, onSelectLocation, onNotify }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  const reverseGeocode = async (lat, lng) => {
    setIsGeocoding(true);
    const roundedLat = Number(lat.toFixed(6));
    const roundedLng = Number(lng.toFixed(6));
    const mapUrl = `https://maps.google.com/?q=${roundedLat},${roundedLng}`;
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${roundedLat}&lon=${roundedLng}&addressdetails=1`,
        { headers: { Accept: 'application/json' } }
      );
      const data = await res.json().catch(() => ({}));
      const addr = data.address || {};
      const city =
        addr.city ||
        addr.town ||
        addr.village ||
        addr.county ||
        addr.state_district ||
        '';
      const pincode = String(addr.postcode || '').replace(/\D/g, '').slice(0, 6);
      const lineParts = [
        addr.house_number,
        addr.building,
        addr.road,
        addr.neighbourhood || addr.suburb || addr.locality,
        city,
        addr.state,
      ].filter(Boolean);
      const formattedAddress =
        lineParts.length > 0 ? lineParts.join(', ') : data.display_name || '';

      onSelectLocation?.({
        lat: roundedLat,
        lng: roundedLng,
        mapUrl,
        formattedAddress,
        city,
        pincode,
      });
      onNotify?.('success', 'Map location pinned & address auto-filled!');
    } catch (_) {
      onSelectLocation?.({
        lat: roundedLat,
        lng: roundedLng,
        mapUrl,
        formattedAddress: '',
        city: '',
        pincode: '',
      });
      onNotify?.('success', 'Map coordinates pinned!');
    } finally {
      setIsGeocoding(false);
    }
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const startLat = value?.lat || DEFAULT_CENTER[0];
    const startLng = value?.lng || DEFAULT_CENTER[1];

    const map = L.map(mapContainerRef.current, {
      center: [startLat, startLng],
      zoom: value?.lat ? 16 : 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([startLat, startLng], {
      icon: PIN_ICON,
      draggable: true,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      map.panTo(pos);
      reverseGeocode(pos.lat, pos.lng);
    });

    map.on('click', (e) => {
      marker.setLatLng(e.latlng);
      map.panTo(e.latlng);
      reverseGeocode(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (value?.lat && value?.lng && mapRef.current && markerRef.current) {
      const next = [value.lat, value.lng];
      markerRef.current.setLatLng(next);
      mapRef.current.setView(next, Math.max(mapRef.current.getZoom(), 15));
    }
  }, [value?.lat, value?.lng]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      onNotify?.('error', 'GPS location is not supported in this browser.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (mapRef.current && markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
          mapRef.current.setView([lat, lng], 16);
        }
        setIsLocating(false);
        reverseGeocode(lat, lng);
      },
      () => {
        setIsLocating(false);
        onNotify?.('error', 'Location permission denied. Click directly on the map to drop a pin.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div style={{ border: '1px solid var(--border-medium)', borderRadius: '10px', overflow: 'hidden', backgroundColor: 'var(--bg-surface)', marginTop: '8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '8px 12px', backgroundColor: 'var(--bg-surface-alt)', borderBottom: '1px solid var(--border-light)' }}>
        <div style={{ fontSize: '0.76rem', fontWeight: '700', color: 'var(--primary-blue)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <MapPin size={14} color="#ea580c" />
          <span>Click anywhere on the map or drag pin to auto-fill delivery address</span>
          {isGeocoding && <Loader2 size={13} className="animate-spin" color="#0f766e" />}
        </div>
        <button
          type="button"
          onClick={handleUseGps}
          disabled={isLocating}
          style={{
            padding: '4px 10px',
            borderRadius: '6px',
            border: '1px solid #0f766e',
            backgroundColor: '#f0fdfa',
            color: '#0f766e',
            fontSize: '0.73rem',
            fontWeight: '700',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px'
          }}
        >
          <Navigation size={12} /> {isLocating ? 'Locating...' : 'Use Current GPS'}
        </button>
      </div>
      <div ref={mapContainerRef} style={{ width: '100%', height: '220px', zIndex: 1 }} />
    </div>
  );
}
