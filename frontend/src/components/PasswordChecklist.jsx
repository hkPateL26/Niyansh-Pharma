import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { getPasswordRules } from '../utils/passwordValidation';

export default function PasswordChecklist({ password, isAdmin = false }) {
  const rules = getPasswordRules(password, isAdmin);
  return (
    <div
      style={{
        marginTop: '6px',
        padding: '8px 10px',
        borderRadius: '8px',
        backgroundColor: 'var(--bg-surface-alt, #f8fafc)',
        border: '1px solid var(--border-light, #e2e8f0)',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: '4px 10px',
      }}
    >
      {rules.map((rule) => (
        <div
          key={rule.key}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.75rem',
            lineHeight: 1.35,
            fontWeight: rule.met ? 600 : 400,
            color: rule.met ? '#059669' : 'var(--text-light, #64748b)',
          }}
        >
          {rule.met ? (
            <CheckCircle2 size={13} color="#059669" style={{ flexShrink: 0 }} />
          ) : (
            <Circle size={13} color="currentColor" style={{ flexShrink: 0 }} />
          )}
          <span>{rule.label}</span>
        </div>
      ))}
    </div>
  );
}
