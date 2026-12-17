import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Phone, MessageCircle, Mail, ShieldCheck, RefreshCw, PackageCheck, MapPin } from 'lucide-react';

const STATUS_PILLS = [
  { icon: RefreshCw, label: 'Prompt ERP & Stock Sync', state: 'Upgrading' },
  { icon: PackageCheck, label: 'B2B Ordering & GST Billing', state: 'Optimizing' },
  { icon: ShieldCheck, label: 'Chemist Portal Security', state: 'Verifying' },
];

export default function MaintenancePage() {
  const prefersReducedMotion = useReducedMotion();

  const cardVariants = {
    hidden: prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 20, scale: 0.985 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
    },
  };

  return (
    <div className="np-maint-root">
      <style>{`
        .np-maint-root {
          position: relative;
          min-height: 100vh;
          min-height: 100dvh;
          width: 100%;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: clamp(14px, 3vw, 32px);
          overflow-x: hidden;
          background: radial-gradient(circle at 15% 15%, rgba(14, 165, 233, 0.18) 0%, transparent 45%),
                      radial-gradient(circle at 85% 85%, rgba(20, 184, 166, 0.18) 0%, transparent 48%),
                      linear-gradient(145deg, #041224 0%, #071e38 48%, #0a3358 100%);
          font-family: 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          color: #f8fafc;
        }
        .np-maint-grid {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background-image:
            linear-gradient(to right, rgba(148, 163, 184, 0.06) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(148, 163, 184, 0.06) 1px, transparent 1px);
          background-size: 44px 44px;
          mask-image: radial-gradient(circle at center, rgba(0, 0, 0, 0.85) 35%, transparent 85%);
          -webkit-mask-image: radial-gradient(circle at center, rgba(0, 0, 0, 0.85) 35%, transparent 85%);
        }
        .np-maint-card {
          position: relative;
          z-index: 1;
          width: 100%;
          max-width: 660px;
          box-sizing: border-box;
          background: rgba(255, 255, 255, 0.98);
          color: #0f172a;
          border-radius: clamp(18px, 3vw, 26px);
          border: 1px solid rgba(226, 232, 240, 0.9);
          box-shadow: 0 30px 70px rgba(2, 12, 27, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.08);
          overflow: hidden;
        }
        .np-maint-banner {
          background: linear-gradient(135deg, #071e38 0%, #0c3d6c 65%, #0f766e 100%);
          padding: clamp(22px, 4vw, 32px) clamp(18px, 4vw, 32px) clamp(18px, 3.5vw, 26px);
          text-align: center;
          position: relative;
          border-bottom: 3px solid #14b8a6;
        }
        .np-logo-frame {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 10px 18px;
          border-radius: 16px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.16);
          backdrop-filter: blur(8px);
          margin-bottom: 14px;
        }
        .np-logo-img {
          display: block;
          height: clamp(50px, 9vw, 68px);
          width: auto;
          max-width: 220px;
          object-fit: contain;
          border-radius: 8px;
        }
        .np-status-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 14px;
          border-radius: 999px;
          background: rgba(20, 184, 166, 0.16);
          border: 1px solid rgba(45, 212, 191, 0.45);
          color: #ccfbf1;
          font-size: 0.74rem;
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
        }
        .np-pulse-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #2dd4bf;
          box-shadow: 0 0 0 0 rgba(45, 212, 191, 0.7);
          animation: npPulse 1.8s infinite;
        }
        @keyframes npPulse {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(45, 212, 191, 0.7); }
          70% { transform: scale(1); box-shadow: 0 0 0 8px rgba(45, 212, 191, 0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(45, 212, 191, 0); }
        }
        .np-maint-body {
          padding: clamp(22px, 4vw, 34px) clamp(18px, 4vw, 34px);
          text-align: center;
        }
        .np-maint-title {
          margin: 0 0 10px;
          font-size: clamp(1.38rem, 4vw, 2rem);
          font-weight: 800;
          letter-spacing: -0.025em;
          color: #0c3d6c;
          line-height: 1.2;
        }
        .np-maint-desc {
          margin: 0 auto 22px;
          max-width: 520px;
          font-size: clamp(0.88rem, 2.3vw, 0.98rem);
          line-height: 1.65;
          color: #475569;
        }
        .np-progress-track {
          width: 100%;
          height: 6px;
          background: #e2e8f0;
          border-radius: 999px;
          overflow: hidden;
          margin-bottom: 22px;
        }
        .np-progress-bar {
          width: 42%;
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #0c3d6c, #0f766e, #14b8a6);
          animation: npSlide 1.9s ease-in-out infinite;
        }
        @keyframes npSlide {
          0% { transform: translateX(-110%); }
          100% { transform: translateX(260%); }
        }
        .np-pill-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
          margin-bottom: 24px;
          text-align: left;
        }
        .np-pill-item {
          padding: 12px;
          border-radius: 12px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .np-pill-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }
        .np-pill-state {
          font-size: 0.68rem;
          font-weight: 800;
          color: #0f766e;
          background: #ccfbf1;
          padding: 2px 8px;
          border-radius: 999px;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        .np-pill-label {
          font-size: 0.78rem;
          font-weight: 700;
          color: #1e293b;
          line-height: 1.35;
        }
        .np-support-box {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          padding: clamp(14px, 3vw, 20px);
        }
        .np-support-head {
          font-size: 0.82rem;
          font-weight: 800;
          color: #0f172a;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          margin-bottom: 12px;
        }
        .np-cta-row {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        .np-cta-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 16px;
          border-radius: 11px;
          font-size: 0.88rem;
          font-weight: 700;
          text-decoration: none;
          transition: transform 0.16s ease, box-shadow 0.16s ease, opacity 0.16s ease;
          box-sizing: border-box;
          width: 100%;
        }
        .np-cta-btn:active {
          transform: scale(0.98);
        }
        .np-cta-call {
          background: linear-gradient(135deg, #071e38 0%, #0c3d6c 100%);
          color: #ffffff;
          box-shadow: 0 6px 16px rgba(12, 61, 108, 0.24);
        }
        .np-cta-wa {
          background: linear-gradient(135deg, #15803d 0%, #16a34a 100%);
          color: #ffffff;
          box-shadow: 0 6px 16px rgba(22, 163, 74, 0.24);
        }
        .np-mail-row {
          margin-top: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          font-size: 0.82rem;
          color: #475569;
          flex-wrap: wrap;
        }
        .np-mail-link {
          color: #0c3d6c;
          font-weight: 700;
          text-decoration: none;
        }
        .np-maint-footer {
          padding: 13px 20px;
          background: #f1f5f9;
          border-top: 1px solid #e2e8f0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 0.76rem;
          color: #64748b;
          font-weight: 600;
        }
        @media (max-width: 640px) {
          .np-pill-grid {
            grid-template-columns: 1fr;
            gap: 8px;
          }
          .np-pill-item {
            flex-direction: row;
            align-items: center;
            justify-content: space-between;
            padding: 10px 12px;
          }
          .np-pill-top {
            order: 2;
          }
          .np-pill-label {
            order: 1;
          }
          .np-cta-row {
            grid-template-columns: 1fr;
          }
          .np-maint-footer {
            justify-content: center;
            text-align: center;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .np-pulse-dot,
          .np-progress-bar {
            animation: none !important;
          }
        }
      `}</style>

      <div className="np-maint-grid" aria-hidden="true" />

      <motion.main
        className="np-maint-card"
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        role="main"
        aria-label="Niyansh Pharma Scheduled Maintenance"
      >
        {/* Top Executive Pharma Banner with Animated GIF Logo */}
        <div className="np-maint-banner">
          <motion.div
            className="np-logo-frame"
            animate={prefersReducedMotion ? undefined : { y: [0, -3, 0] }}
            transition={prefersReducedMotion ? undefined : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
          >
            <img
              src="/niyansh.gif"
              alt="Niyansh Pharma"
              className="np-logo-img"
              onError={(e) => {
                if (!e.currentTarget.dataset.fallbackTried) {
                  e.currentTarget.dataset.fallbackTried = '1';
                  e.currentTarget.src = '/logo-header.png';
                } else {
                  e.currentTarget.style.display = 'none';
                }
              }}
            />
          </motion.div>

          <div>
            <span className="np-status-badge">
              <span className="np-pulse-dot" />
              System Upgrade In Progress
            </span>
          </div>
        </div>

        {/* Main Content */}
        <div className="np-maint-body">
          <h1 className="np-maint-title">Website Under Maintenance</h1>
          <p className="np-maint-desc">
            We are upgrading our wholesale B2B portal, live ERP inventory sync, and billing systems to serve your pharmacy faster and more reliably. We will be back online shortly.
          </p>

          <div className="np-progress-track" aria-hidden="true">
            <div className="np-progress-bar" />
          </div>

          <div className="np-pill-grid">
            {STATUS_PILLS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="np-pill-item">
                  <div className="np-pill-top">
                    <Icon size={16} color="#0c3d6c" />
                    <span className="np-pill-state">{item.state}</span>
                  </div>
                  <div className="np-pill-label">{item.label}</div>
                </div>
              );
            })}
          </div>

          {/* Wholesale Support Desk */}
          <div className="np-support-box">
            <div className="np-support-head">Niyansh Pharma • Urgent Orders &amp; Support Desk</div>
            <div className="np-cta-row">
              <a href="tel:+919909923130" className="np-cta-btn np-cta-call">
                <Phone size={16} />
                <span>Call +91 99099 23130</span>
              </a>
              <a
                href="https://wa.me/919909923130"
                target="_blank"
                rel="noopener noreferrer"
                className="np-cta-btn np-cta-wa"
              >
                <MessageCircle size={16} />
                <span>WhatsApp Support</span>
              </a>
            </div>
            <div className="np-mail-row">
              <Mail size={14} color="#64748b" />
              <span>Email Desk:</span>
              <a href="mailto:info@niyanshpharma.com" className="np-mail-link">
                info@niyanshpharma.com
              </a>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="np-maint-footer">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <MapPin size={13} color="#0f766e" /> Rajkot, Gujarat • Wholesale Pharma Hub
          </span>
          <span>&copy; 2026 Niyansh Pharma</span>
        </div>
      </motion.main>
    </div>
  );
}
