import React from 'react';
import { Wrench, Phone, Clock } from 'lucide-react';

export default function MaintenancePage() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        background: 'linear-gradient(135deg, #071e38 0%, #0c3d6c 55%, #0f766e 100%)',
        color: '#ffffff',
        fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
      }}
    >
      <div
        style={{
          maxWidth: '540px',
          width: '100%',
          backgroundColor: 'rgba(255, 255, 255, 0.98)',
          color: '#0f172a',
          borderRadius: '20px',
          padding: '36px 28px',
          textAlign: 'center',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div style={{ marginBottom: '18px' }}>
          <img
            src="/logo-header.png"
            alt="Niyansh Pharma"
            style={{ height: '54px', width: 'auto', objectFit: 'contain' }}
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        </div>

        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '18px',
            backgroundColor: '#eff6ff',
            border: '1px solid #bfdbfe',
            color: '#0c3d6c',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '18px',
          }}
        >
          <Wrench size={30} />
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: '#fef3c7',
            color: '#92400e',
            border: '1px solid #fde68a',
            borderRadius: '999px',
            padding: '4px 12px',
            fontSize: '0.78rem',
            fontWeight: '700',
            marginBottom: '14px',
          }}
        >
          <Clock size={13} /> Scheduled Maintenance
        </div>

        <h1
          style={{
            margin: '0 0 10px',
            fontSize: 'clamp(1.45rem, 3.5vw, 1.85rem)',
            fontWeight: '800',
            color: '#0c3d6c',
            lineHeight: 1.25,
          }}
        >
          Website Under Maintenance
        </h1>

        <p
          style={{
            margin: '0 0 24px',
            fontSize: '0.96rem',
            color: '#475569',
            lineHeight: 1.6,
          }}
        >
          We are currently performing scheduled updates and improvements to serve you better.
          Our portal will be back online shortly. Thank you for your patience!
        </p>

        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '14px 16px',
            fontSize: '0.86rem',
            color: '#334155',
          }}
        >
          <div style={{ fontWeight: '700', color: '#0f172a', marginBottom: '6px' }}>
            NIYANSH PHARMA • Wholesale Support Desk
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <a
              href="tel:+919909923130"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                color: '#0c3d6c',
                fontWeight: '700',
                textDecoration: 'none',
              }}
            >
              <Phone size={14} /> +91 99099 23130
            </a>
            <a
              href="https://wa.me/919909923130"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                color: '#15803d',
                fontWeight: '700',
                textDecoration: 'none',
              }}
            >
              WhatsApp Support
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
