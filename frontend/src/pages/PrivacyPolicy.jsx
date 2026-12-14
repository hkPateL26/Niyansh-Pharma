import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, Trash2, Mail } from 'lucide-react';

export default function PrivacyPolicy() {
  return (
    <div style={{ minHeight: '75vh', backgroundColor: 'var(--bg-main)', padding: '48px 16px' }}>
      <div
        style={{
          maxWidth: '860px',
          margin: '0 auto',
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-light)',
          borderRadius: '16px',
          padding: '32px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              backgroundColor: 'rgba(15, 118, 110, 0.12)',
              color: '#0F766E',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ShieldCheck size={24} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-dark)' }}>
              Niyansh Pharma Privacy Policy
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-light)' }}>
              Effective Date: December 2026 • B2B Pharmaceutical Distribution Platform
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', color: 'var(--text-medium)', lineHeight: 1.65, fontSize: '0.94rem' }}>
          <section>
            <h2 style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-dark)', marginBottom: '6px' }}>
              1. Information We Collect
            </h2>
            <p style={{ margin: 0 }}>
              To comply with the Indian Drugs &amp; Cosmetics Act and verify licensed B2B pharmacy partners, Niyansh Pharma collects:
            </p>
            <ul style={{ marginTop: '8px', paddingLeft: '20px' }}>
              <li><strong>Business &amp; Contact Information:</strong> Shop/Chemist Name, Contact Person Name, Mobile Number, Email Address, and Delivery Address.</li>
              <li><strong>Regulatory &amp; Tax KYC Documents:</strong> PAN Number, GSTIN, Drug License (Form 20 &amp; Form 21), and uploaded verification documents/images.</li>
              <li><strong>Location (Optional):</strong> Shop GPS coordinates pinned during checkout to ensure accurate cold-chain and transport route delivery.</li>
              <li><strong>Camera, Media &amp; Microphone (Optional):</strong> Used only when you choose to scan medicine slips, upload KYC/payment proof screenshots, or use voice search/dictation in Ask Niyansh.</li>
            </ul>
          </section>

          <section>
            <h2 style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-dark)', marginBottom: '6px' }}>
              2. How We Use &amp; Protect Your Data
            </h2>
            <p style={{ margin: 0 }}>
              Your data is used strictly to verify wholesale chemist eligibility, process B2B medicine orders, generate GST tax invoices, maintain your 21-day credit ledger, and verify UTR/bank payment proofs. Authentication tokens are stored encrypted on-device and transmitted over HTTPS. We never sell or rent your personal or business data to third parties.
            </p>
          </section>

          <section>
            <h2 style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-dark)', marginBottom: '6px' }}>
              3. Account Deletion &amp; Data Rights
            </h2>
            <p style={{ margin: 0 }}>
              You may permanently delete your chemist account directly inside the Niyansh Pharma Android app under <strong>Profile → Account Actions → Delete Account</strong>, or request deletion online via our{' '}
              <Link to="/delete-account" style={{ color: '#0F766E', fontWeight: 700 }}>
                Delete Account page
              </Link>{' '}
              or by emailing{' '}
              <a href="mailto:info@niyanshpharma.com" style={{ color: '#0F766E', fontWeight: 700 }}>
                info@niyanshpharma.com
              </a>.
            </p>
          </section>

          <div
            style={{
              marginTop: '8px',
              padding: '14px 16px',
              borderRadius: '12px',
              backgroundColor: 'var(--bg-surface-alt)',
              border: '1px solid var(--border-light)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem', fontWeight: 700 }}>
              <Lock size={16} color="#0F766E" />
              <span>Niyansh Pharma • Rajkot, Gujarat, India</span>
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
              <Link to="/delete-account" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#DC2626', fontWeight: 700, fontSize: '0.85rem' }}>
                <Trash2 size={14} /> Delete Account
              </Link>
              <a href="mailto:info@niyanshpharma.com" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#0F766E', fontWeight: 700, fontSize: '0.85rem' }}>
                <Mail size={14} /> info@niyanshpharma.com
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
