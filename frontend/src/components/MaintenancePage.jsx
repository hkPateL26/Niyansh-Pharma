import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Phone, MessageCircle, Mail, ShieldCheck } from 'lucide-react';

export default function MaintenancePage({ note = '' }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="np-m-page">
      <style>{`
        .np-m-page {
          min-height: 100vh;
          min-height: 100dvh;
          width: 100%;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: clamp(20px, 4vw, 40px) clamp(16px, 4vw, 24px);
          background:
            radial-gradient(680px circle at 50% 0%, rgba(12, 61, 108, 0.06), transparent 70%),
            #f8fafc;
          font-family: 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          color: #0f172a;
        }
        .np-m-card {
          width: 100%;
          max-width: 500px;
          box-sizing: border-box;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 20px;
          padding: clamp(28px, 5vw, 44px) clamp(20px, 5vw, 40px);
          text-align: center;
          box-shadow: 0 18px 50px -18px rgba(15, 23, 42, 0.12);
        }
        .np-m-logo {
          display: block;
          height: clamp(54px, 10vw, 72px);
          width: auto;
          max-width: 210px;
          margin: 0 auto 20px;
          object-fit: contain;
        }
        .np-m-pill {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 5px 12px;
          border-radius: 999px;
          background: #f0fdfa;
          border: 1px solid #ccfbf1;
          color: #0f766e;
          font-size: 0.74rem;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          margin-bottom: 18px;
        }
        .np-m-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #14b8a6;
          animation: npDotPulse 1.8s ease-in-out infinite;
        }
        @keyframes npDotPulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.45; transform: scale(0.8); }
        }
        .np-m-title {
          margin: 0 0 10px;
          font-size: clamp(1.45rem, 4.2vw, 1.85rem);
          font-weight: 800;
          letter-spacing: -0.025em;
          color: #0c3d6c;
          line-height: 1.2;
        }
        .np-m-desc {
          margin: 0 auto 24px;
          max-width: 400px;
          font-size: clamp(0.88rem, 2.4vw, 0.96rem);
          line-height: 1.6;
          color: #64748b;
        }
        .np-m-track {
          width: 100%;
          max-width: 260px;
          height: 3px;
          margin: 0 auto 28px;
          background: #e2e8f0;
          border-radius: 999px;
          overflow: hidden;
        }
        .np-m-bar {
          width: 40%;
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #0c3d6c, #14b8a6);
          animation: npBarSlide 1.7s ease-in-out infinite;
        }
        @keyframes npBarSlide {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(280%); }
        }
        .np-m-actions {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
          margin-bottom: 16px;
        }
        .np-m-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 14px;
          border-radius: 10px;
          font-size: 0.86rem;
          font-weight: 700;
          text-decoration: none;
          box-sizing: border-box;
          width: 100%;
          transition: transform 0.15s ease, opacity 0.15s ease;
        }
        .np-m-btn:active {
          transform: scale(0.98);
        }
        .np-m-btn-primary {
          background: #0c3d6c;
          color: #ffffff;
        }
        .np-m-btn-primary:hover {
          opacity: 0.94;
        }
        .np-m-btn-wa {
          background: #f0fdf4;
          color: #15803d;
          border: 1px solid #bbf7d0;
        }
        .np-m-btn-wa:hover {
          background: #dcfce7;
        }
        .np-m-mail {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          font-size: 0.82rem;
          color: #64748b;
          text-decoration: none;
          font-weight: 600;
        }
        .np-m-mail:hover {
          color: #0c3d6c;
        }
        .np-m-footer {
          margin-top: 20px;
          font-size: 0.76rem;
          color: #94a3b8;
          font-weight: 500;
          text-align: center;
        }
        .np-m-admin-btn {
          position: fixed;
          top: 16px;
          right: 16px;
          z-index: 20;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 14px;
          border-radius: 999px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          color: #0c3d6c;
          font-size: 0.8rem;
          font-weight: 700;
          text-decoration: none;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08);
          transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
        }
        .np-m-admin-btn:hover {
          border-color: #0c3d6c;
          box-shadow: 0 6px 18px rgba(12, 61, 108, 0.14);
        }
        .np-m-admin-btn:active {
          transform: scale(0.97);
        }
        .np-m-note {
          margin: 0 auto 20px;
          max-width: 400px;
          padding: 10px 14px;
          border-radius: 10px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          color: #334155;
          font-size: 0.84rem;
          line-height: 1.5;
        }
        @media (max-width: 480px) {
          .np-m-actions {
            grid-template-columns: 1fr;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .np-m-dot,
          .np-m-bar {
            animation: none !important;
          }
        }
      `}</style>

      <a href="/admin" className="np-m-admin-btn" aria-label="Admin Console">
        <ShieldCheck size={14} />
        <span>Admin</span>
      </a>

      <motion.main
        className="np-m-card"
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        role="main"
        aria-label="Niyansh Pharma Scheduled Maintenance"
      >
        <img
          src="/niyansh.gif"
          alt="Niyansh Pharma"
          className="np-m-logo"
          onError={(e) => {
            if (!e.currentTarget.dataset.fallbackTried) {
              e.currentTarget.dataset.fallbackTried = '1';
              e.currentTarget.src = '/logo-header.png';
            } else {
              e.currentTarget.style.display = 'none';
            }
          }}
        />

        <div className="np-m-pill">
          <span className="np-m-dot" />
          Scheduled Maintenance
        </div>

        <h1 className="np-m-title">We’re upgrading our portal</h1>
        <p className="np-m-desc">
          Niyansh Pharma is temporarily offline for scheduled system upgrades. We’ll be back shortly.
        </p>

        {note ? (
          <div className="np-m-note">
            {note}
          </div>
        ) : null}

        <div className="np-m-track" aria-hidden="true">
          <div className="np-m-bar" />
        </div>

        <div className="np-m-actions">
          <a href="tel:+919909923130" className="np-m-btn np-m-btn-primary">
            <Phone size={15} />
            <span>+91 99099 23130</span>
          </a>
          <a
            href="https://wa.me/919909923130"
            target="_blank"
            rel="noopener noreferrer"
            className="np-m-btn np-m-btn-wa"
          >
            <MessageCircle size={15} />
            <span>WhatsApp Support</span>
          </a>
        </div>

        <a href="mailto:info@niyanshpharma.com" className="np-m-mail">
          <Mail size={13} />
          <span>info@niyanshpharma.com</span>
        </a>
      </motion.main>

      <footer className="np-m-footer">
        Niyansh Pharma • Rajkot, Gujarat &copy; 2026
      </footer>
    </div>
  );
}
