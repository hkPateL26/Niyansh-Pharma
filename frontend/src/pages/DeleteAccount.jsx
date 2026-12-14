import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, ShieldAlert, CheckCircle2, Mail, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function DeleteAccount() {
  const { isLoggedIn, user, token, logout } = useAuth();
  const [confirmEmail, setConfirmEmail] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSelfDelete = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!isLoggedIn || !token) {
      setErrorMsg('Please sign in first or email info@niyanshpharma.com from your registered email.');
      return;
    }
    if (confirmEmail.trim().toLowerCase() !== (user?.email || '').trim().toLowerCase()) {
      setErrorMsg('Please type your exact registered email address to confirm permanent deletion.');
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch('/api/users/me', {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setStatusMsg('Your Niyansh Pharma account and profile data have been permanently deleted.');
        logout?.();
      } else {
        setErrorMsg(data?.message || 'Unable to delete account. Please contact info@niyanshpharma.com.');
      }
    } catch {
      setErrorMsg('Network error. Please try again or email info@niyanshpharma.com.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div style={{ minHeight: '75vh', backgroundColor: 'var(--bg-main)', padding: '48px 16px' }}>
      <div
        style={{
          maxWidth: '640px',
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
              backgroundColor: 'rgba(220, 38, 38, 0.1)',
              color: '#DC2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Trash2 size={22} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-dark)' }}>
              Delete Niyansh Pharma Account
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-light)' }}>
              Permanent account &amp; profile deletion request
            </p>
          </div>
        </div>

        {statusMsg ? (
          <div
            style={{
              padding: '16px',
              borderRadius: '12px',
              backgroundColor: '#ECFDF5',
              border: '1px solid #A7F3D0',
              color: '#065F46',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontWeight: 700,
            }}
          >
            <CheckCircle2 size={20} />
            <span>{statusMsg}</span>
          </div>
        ) : (
          <>
            <div
              style={{
                padding: '14px',
                borderRadius: '12px',
                backgroundColor: 'rgba(220, 38, 38, 0.08)',
                border: '1px solid rgba(220, 38, 38, 0.25)',
                color: '#B91C1C',
                fontSize: '0.88rem',
                lineHeight: 1.55,
                marginBottom: '20px',
                display: 'flex',
                gap: '10px',
              }}
            >
              <ShieldAlert size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                Deleting your account permanently removes your chemist profile, login credentials, and saved preferences. Statutory GST invoices already issued are retained only as required by Indian tax law.
              </div>
            </div>

            {isLoggedIn && user?.email ? (
              <form onSubmit={handleSelfDelete} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <label style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                  Type your registered email ({user.email}) to confirm:
                </label>
                <input
                  type="email"
                  value={confirmEmail}
                  onChange={(e) => setConfirmEmail(e.target.value)}
                  placeholder={user.email}
                  required
                  style={{
                    padding: '11px 14px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-medium)',
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--text-dark)',
                    fontSize: '0.94rem',
                  }}
                />
                {errorMsg && (
                  <p style={{ margin: 0, color: '#DC2626', fontSize: '0.84rem', fontWeight: 700 }}>{errorMsg}</p>
                )}
                <button
                  type="submit"
                  disabled={deleting}
                  style={{
                    padding: '12px 16px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#DC2626',
                    color: '#FFFFFF',
                    fontWeight: 800,
                    fontSize: '0.95rem',
                    cursor: deleting ? 'wait' : 'pointer',
                  }}
                >
                  {deleting ? 'Deleting Account...' : 'Permanently Delete My Account'}
                </button>
              </form>
            ) : (
              <div style={{ fontSize: '0.92rem', color: 'var(--text-medium)', lineHeight: 1.65 }}>
                <p style={{ marginTop: 0 }}>
                  <strong>Option 1 (In-App):</strong> Open the Niyansh Pharma Android app → <strong>Profile → Account Actions → Delete Account</strong>.
                </p>
                <p>
                  <strong>Option 2 (Email Request):</strong> Send an email from your registered address to{' '}
                  <a href="mailto:info@niyanshpharma.com?subject=Account%20Deletion%20Request" style={{ color: '#0F766E', fontWeight: 700 }}>
                    <Mail size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                    info@niyanshpharma.com
                  </a>{' '}
                  with your Shop Name and Mobile Number. Requests are processed within 48 hours.
                </p>
              </div>
            )}
          </>
        )}

        <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between' }}>
          <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#0F766E', fontWeight: 700, fontSize: '0.88rem' }}>
            <ArrowLeft size={15} /> Back to Home
          </Link>
          <Link to="/privacy-policy" style={{ color: 'var(--text-light)', fontWeight: 600, fontSize: '0.88rem' }}>
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
