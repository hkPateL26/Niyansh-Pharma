import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Sparkles, X, Send, Bot, RefreshCw, ShoppingBag,
  Check, Info, Package, Camera, ShieldCheck, Lock, Tag,
  Maximize2, Minimize2, Copy, RotateCcw, Plus, History, Trash2,
  Mic, MicOff, Square, Minus, Receipt, Truck, MessageCircle,
  Volume2, VolumeX, FileText, ThumbsUp, ThumbsDown, Share2
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4MB
const STORAGE_SESSIONS_KEY = 'niyanshu_chat_sessions_v1';
const STORAGE_ACTIVE_ID_KEY = 'niyanshu_active_session_v1';
const STORAGE_SESSION_TOKENS_KEY = 'niyanshu_session_tokens_v1';
const WHATSAPP_SUPPORT_NUMBER = '919909923130';

function createSessionId() {
  return `niyanshu_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getThemePalette(isDark) {
  if (isDark) {
    return {
      bgWindow: '#0f172a',
      bgMessages: '#0b1120',
      bgCard: '#1e293b',
      bgAssistantBubble: '#1e293b',
      bgInput: '#1e293b',
      bgFooter: '#0f172a',
      bgHistory: '#111827',
      bgChip: '#1e293b',
      bgChipHover: '#334155',
      bgFollowChip: '#0c2d48',
      border: '#334155',
      borderSoft: '#1e293b',
      textPrimary: '#f1f5f9',
      textSecondary: '#cbd5e1',
      textMuted: '#94a3b8',
      accentText: '#38bdf8',
      tableHeaderBg: '#0c3d6c',
      tableRowAlt: '#162032',
      authBg: '#064e3b',
      authText: '#a7f3d0',
      pendingBg: '#451a03',
      pendingText: '#fcd34d',
      guestBg: '#1e293b',
      guestText: '#cbd5e1',
      badgeSuccessBg: 'rgba(16, 185, 129, 0.18)',
      badgeSuccessText: '#6ee7b7',
      badgeDangerBg: 'rgba(239, 68, 68, 0.18)',
      badgeDangerText: '#fca5a5',
      badgeWarningBg: 'rgba(245, 158, 11, 0.18)',
      badgeWarningText: '#fcd34d',
      badgeInfoBg: 'rgba(59, 130, 246, 0.18)',
      badgeInfoText: '#93c5fd',
      badgeSkyBg: 'rgba(14, 165, 233, 0.18)',
      badgeSkyText: '#7dd3fc',
    };
  }
  return {
    bgWindow: '#ffffff',
    bgMessages: '#f8fafc',
    bgCard: '#ffffff',
    bgAssistantBubble: '#ffffff',
    bgInput: '#f8fafc',
    bgFooter: '#ffffff',
    bgHistory: '#f1f5f9',
    bgChip: '#f1f5f9',
    bgChipHover: '#e2e8f0',
    bgFollowChip: '#e0f2fe',
    border: '#cbd5e1',
    borderSoft: '#e2e8f0',
    textPrimary: '#0f172a',
    textSecondary: '#334155',
    textMuted: '#64748b',
    accentText: '#0c3d6c',
    tableHeaderBg: '#0c3d6c',
    tableRowAlt: '#f8fafc',
    authBg: '#ecfdf5',
    authText: '#065f46',
    pendingBg: '#fef3c7',
    pendingText: '#92400e',
    guestBg: '#f1f5f9',
    guestText: '#475569',
    badgeSuccessBg: '#dcfce7',
    badgeSuccessText: '#15803d',
    badgeDangerBg: '#fee2e2',
    badgeDangerText: '#b91c1c',
    badgeWarningBg: '#fef3c7',
    badgeWarningText: '#b45309',
    badgeInfoBg: '#dbeafe',
    badgeInfoText: '#1d4ed8',
    badgeSkyBg: '#e0f2fe',
    badgeSkyText: '#0369a1',
  };
}

function renderInlineMarkdown(text, isDark) {
  if (!text) return null;
  const segments = text.split(/(\*\*.*?\*\*|`[^`]+`|\*[^*]+\*)/g);
  return segments.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} style={{ fontWeight: 700 }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          style={{
            backgroundColor: isDark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.07)',
            padding: '1px 4px',
            borderRadius: '4px',
            fontSize: '0.9em',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} style={{ color: isDark ? '#cbd5e1' : '#475569' }}>
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
}

function parseTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line) {
  const trimmed = (line || '').trim();
  if (!trimmed.includes('|') && !trimmed.includes('-')) return false;
  const cells = parseTableRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function FormattedMessage({ text, isUser, isDark }) {
  if (!text) return null;
  const palette = getThemePalette(isDark);
  const lines = text.split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim().startsWith('```')) {
      const langLabel = line.trim().slice(3).trim();
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i++;
      }
      blocks.push({ type: 'code', lang: langLabel, code: codeLines.join('\n') });
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableRow(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    blocks.push({ type: 'line', text: line });
    i++;
  }

  return (
    <>
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return (
            <div
              key={bIdx}
              style={{
                margin: '8px 0',
                borderRadius: '8px',
                overflow: 'hidden',
                border: '1px solid #334155',
                backgroundColor: '#0f172a',
                color: '#e2e8f0',
              }}
            >
              {block.lang && (
                <div
                  style={{
                    backgroundColor: '#1e293b',
                    color: '#94a3b8',
                    fontSize: '10px',
                    fontWeight: 600,
                    padding: '4px 10px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.4px',
                  }}
                >
                  {block.lang}
                </div>
              )}
              <pre
                style={{
                  margin: 0,
                  padding: '10px',
                  overflowX: 'auto',
                  fontSize: '11.5px',
                  lineHeight: '1.45',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                }}
              >
                <code>{block.code}</code>
              </pre>
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div
              key={bIdx}
              style={{
                overflowX: 'auto',
                margin: '8px 0',
                borderRadius: '8px',
                border: `1px solid ${palette.border}`,
                backgroundColor: palette.bgCard,
              }}
            >
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '11.5px',
                  lineHeight: '1.35',
                  color: palette.textPrimary,
                  minWidth: '320px',
                }}
              >
                <thead>
                  <tr style={{ backgroundColor: palette.tableHeaderBg, color: '#ffffff' }}>
                    {block.headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        style={{
                          padding: '6px 8px',
                          textAlign: 'left',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          borderBottom: `1px solid ${palette.border}`,
                        }}
                      >
                        {renderInlineMarkdown(h, true)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      style={{
                        backgroundColor: rIdx % 2 === 0 ? palette.bgCard : palette.tableRowAlt,
                        borderBottom: `1px solid ${palette.borderSoft}`,
                      }}
                    >
                      {block.headers.map((_, cIdx) => (
                        <td
                          key={cIdx}
                          style={{
                            padding: '6px 8px',
                            verticalAlign: 'top',
                            fontWeight: cIdx === 0 ? 600 : 400,
                          }}
                        >
                          {renderInlineMarkdown(row[cIdx] || '-', isDark)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        const line = block.text;
        const trimmed = line.trim();

        if (/^#{1,3}\s+/.test(trimmed)) {
          const headingText = trimmed.replace(/^#{1,3}\s+/, '');
          return (
            <div
              key={bIdx}
              style={{
                fontWeight: 700,
                fontSize: '13.5px',
                margin: '6px 0 3px',
                color: isUser ? '#ffffff' : palette.accentText,
              }}
            >
              {renderInlineMarkdown(headingText, isDark)}
            </div>
          );
        }

        if (trimmed.startsWith('• ') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          const content = trimmed.slice(2);
          return (
            <div key={bIdx} style={{ display: 'flex', gap: '6px', margin: '3px 0', alignItems: 'flex-start' }}>
              <span style={{ color: isUser ? '#7dd3fc' : '#0284c7', fontWeight: 'bold' }}>•</span>
              <span style={{ flex: 1 }}>{renderInlineMarkdown(content, isDark)}</span>
            </div>
          );
        }

        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={bIdx} style={{ display: 'flex', gap: '6px', margin: '3px 0', alignItems: 'flex-start' }}>
              <span style={{ color: isUser ? '#7dd3fc' : palette.accentText, fontWeight: 700 }}>
                {numMatch[1]}.
              </span>
              <span style={{ flex: 1 }}>{renderInlineMarkdown(numMatch[2], isDark)}</span>
            </div>
          );
        }

        return (
          <span
            key={bIdx}
            style={{
              display: 'block',
              minHeight: line === '' ? '7px' : 'auto',
              margin: '2px 0',
            }}
          >
            {renderInlineMarkdown(line, isDark)}
          </span>
        );
      })}
    </>
  );
}

function OrderSummaryCards({ orders, palette }) {
  if (!Array.isArray(orders) || orders.length === 0) return null;
  const statusColors = {
    Delivered: { bg: palette.badgeSuccessBg, text: palette.badgeSuccessText },
    Dispatched: { bg: palette.badgeInfoBg, text: palette.badgeInfoText },
    Confirmed: { bg: palette.badgeSkyBg, text: palette.badgeSkyText },
    Cancelled: { bg: palette.badgeDangerBg, text: palette.badgeDangerText },
    Booked: { bg: palette.badgeWarningBg, text: palette.badgeWarningText },
  };

  return (
    <div style={{ width: '100%', marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ fontSize: '11px', fontWeight: 600, color: palette.textMuted, display: 'flex', alignItems: 'center', gap: '4px' }}>
        <Truck size={12} />
        Live Order Status:
      </div>
      {orders.map((ord) => {
        const badge = statusColors[ord.orderStatus] || statusColors.Booked;
        return (
          <div
            key={ord._id || ord.orderNumber}
            style={{
              backgroundColor: palette.bgCard,
              border: `1px solid ${palette.borderSoft}`,
              borderRadius: '10px',
              padding: '9px 11px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontWeight: 700, fontSize: '12.5px', color: palette.textPrimary }}>
                {ord.orderNumber}
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: '99px',
                  backgroundColor: badge.bg,
                  color: badge.text,
                }}
              >
                {ord.orderStatus}
              </span>
            </div>
            <div style={{ fontSize: '11px', color: palette.textMuted, display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <span>Total: <strong style={{ color: palette.textPrimary }}>₹{Number(ord.grandTotal || 0).toLocaleString('en-IN')}</strong></span>
              <span>•</span>
              <span>Payment: {ord.paymentStatus}</span>
              {ord.trackingId && (
                <>
                  <span>•</span>
                  <span>Tracking: <code>{ord.trackingId}</code></span>
                </>
              )}
            </div>
            {ord.topItems && ord.topItems.length > 0 && (
              <div style={{ fontSize: '10.5px', color: palette.textMuted }}>
                {ord.topItems.join(', ')}
                {ord.itemsCount > ord.topItems.length ? ` +${ord.itemsCount - ord.topItems.length} more` : ''}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function LedgerSummaryCard({ ledger, palette }) {
  const { t, formatCurrency } = useLanguage();
  if (!ledger) return null;
  return (
    <div
      style={{
        width: '100%',
        marginTop: '8px',
        backgroundColor: palette.bgCard,
        border: `1px solid ${palette.borderSoft}`,
        borderRadius: '10px',
        padding: '10px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '11px', fontWeight: 700, color: palette.textMuted, display: 'flex', alignItems: 'center', gap: '5px' }}>
          <Receipt size={12} />
          Ledger Summary — {ledger.shopName}
        </span>
        <span
          style={{
            fontSize: '10px',
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: '99px',
            backgroundColor: ledger.isBillingHold ? palette.badgeDangerBg : palette.badgeSuccessBg,
            color: ledger.isBillingHold ? palette.badgeDangerText : palette.badgeSuccessText,
          }}
        >
          {ledger.isBillingHold ? 'Billing Hold' : 'Active'}
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
        <div>
          <div style={{ fontSize: '10px', color: palette.textMuted }}>{t('aiAssistant.outstandingLabel', 'Outstanding')}</div>
          <div style={{ fontSize: '13px', fontWeight: 700, color: ledger.outstandingBalance > 0 ? '#ef4444' : '#22c55e' }}>
            {formatCurrency(ledger.outstandingBalance || 0)}
          </div>
        </div>
        <div>
          <div style={{ fontSize: '10px', color: palette.textMuted }}>{t('aiAssistant.totalPaidLabel', 'Total Paid')}</div>
          <div style={{ fontSize: '12.5px', fontWeight: 700, color: palette.textPrimary }}>
            {formatCurrency(ledger.totalPaid || 0)}
          </div>
        </div>
        <div>
          <div style={{ fontSize: '10px', color: palette.textMuted }}>{t('aiAssistant.creditLimitLabel', 'Credit Limit')}</div>
          <div style={{ fontSize: '12.5px', fontWeight: 700, color: palette.textPrimary }}>
            {ledger.creditLimit > 0 ? formatCurrency(ledger.creditLimit) : t('aiAssistant.standardLimit', 'Standard')}
          </div>
        </div>
      </div>
    </div>
  );
}

function SlipItemsCard({ slipItems, palette, addToCart, isLoggedIn, openAuth }) {
  const [bulkAddedCount, setBulkAddedCount] = useState(0);
  if (!Array.isArray(slipItems) || slipItems.length === 0) return null;

  const availableItems = slipItems.filter(
    (s) => s.matchedProduct && s.matchedProduct.inStock && s.matchedProduct.stockQuantity !== 0
  );

  const handleAddAll = () => {
    if (!isLoggedIn && openAuth) {
      openAuth();
      return;
    }
    if (typeof addToCart !== 'function') return;
    let addedCount = 0;
    for (const item of availableItems) {
      const prod = item.matchedProduct;
      const minQty = Number(prod.minReorderQty) > 1 ? Number(prod.minReorderQty) : 1;
      const hasStockCap = typeof prod.stockQuantity === 'number' && Number.isFinite(prod.stockQuantity);
      if (hasStockCap && prod.stockQuantity <= 0) continue;
      let clampedQty = Math.max(minQty, parseInt(item.quantity, 10) || 1);
      if (hasStockCap && clampedQty > prod.stockQuantity) {
        clampedQty = prod.stockQuantity;
      }
      const res = addToCart(prod, clampedQty);
      if (res !== false) addedCount += 1;
    }
    if (addedCount > 0) {
      setBulkAddedCount(addedCount);
      setTimeout(() => setBulkAddedCount(0), 3000);
    }
  };

  return (
    <div
      style={{
        width: '100%',
        marginTop: '8px',
        backgroundColor: palette.bgCard,
        border: `1px solid ${palette.borderSoft}`,
        borderRadius: '10px',
        padding: '10px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '7px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '11px', fontWeight: 700, color: palette.textMuted, display: 'flex', alignItems: 'center', gap: '5px' }}>
          <FileText size={12} />
          Detected Slip Items ({slipItems.length})
        </span>
        {availableItems.length > 0 && addToCart && (
          <button
            type="button"
            onClick={handleAddAll}
            style={{
              backgroundColor: bulkAddedCount > 0 ? '#15803d' : '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              padding: '4px 9px',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            {bulkAddedCount > 0 ? <Check size={11} /> : <ShoppingBag size={11} />}
            {bulkAddedCount > 0 ? `Added ${bulkAddedCount} to Cart` : `Add All Available (${availableItems.length})`}
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
        {slipItems.map((item, idx) => (
          <div
            key={idx}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '11.5px',
              padding: '5px 8px',
              borderRadius: '6px',
              backgroundColor: palette.bgInput,
              border: `1px solid ${palette.borderSoft}`,
              gap: '8px',
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 700, color: palette.textPrimary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {item.matchedProduct ? item.matchedProduct.name : item.requestedName}
              </div>
              <div style={{ fontSize: '10.5px', color: palette.textMuted }}>
                Requested: {item.requestedName} • Qty: <strong>{item.quantity}</strong>
              </div>
            </div>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 700,
                padding: '2px 6px',
                borderRadius: '4px',
                backgroundColor: item.matchedProduct
                  ? item.matchedProduct.inStock
                    ? palette.badgeSuccessBg
                    : palette.badgeDangerBg
                  : palette.badgeWarningBg,
                color: item.matchedProduct
                  ? item.matchedProduct.inStock
                    ? palette.badgeSuccessText
                    : palette.badgeDangerText
                  : palette.badgeWarningText,
                whiteSpace: 'nowrap',
              }}
            >
              {item.matchedProduct
                ? item.matchedProduct.inStock
                  ? item.matchedProduct.price > 0
                    ? `PTR ₹${item.matchedProduct.price}`
                    : 'In Stock'
                  : 'Out of Stock'
                : 'Not Found'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProductSuggestionCard({ prod, palette, qty, onChangeQty, onAdd, isAdded, addToCart, t }) {
  const minQty = Number(prod.minReorderQty) > 1 ? Math.floor(Number(prod.minReorderQty)) : 1;
  const hasStockCap = typeof prod.stockQuantity === 'number' && Number.isFinite(prod.stockQuantity);
  const maxQty = hasStockCap ? Math.max(0, Math.floor(prod.stockQuantity)) : 500;
  const canOrder = Boolean(prod.inStock) && (!hasStockCap || maxQty >= 1);
  const effectiveMin = maxQty > 0 ? Math.min(minQty, maxQty) : minQty;
  const clampedQty = Math.max(effectiveMin, Math.min(Math.max(effectiveMin, maxQty), Number(qty) || effectiveMin));
  return (
    <div
      style={{
        backgroundColor: palette.bgCard,
        border: `1px solid ${palette.borderSoft}`,
        borderRadius: '10px',
        padding: '10px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        boxShadow: '0 2px 5px rgba(0,0,0,0.03)',
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700, fontSize: '12.5px', color: palette.textPrimary }}>
            {prod.name}
          </span>
          {prod.scheme && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                fontSize: '10px',
                padding: '1px 6px',
                borderRadius: '4px',
                backgroundColor: palette.badgeWarningBg,
                color: palette.badgeWarningText,
                fontWeight: 700,
              }}
            >
              <Tag size={10} />
              {prod.scheme}
            </span>
          )}
        </div>

        {prod.composition && (
          <div
            style={{
              fontSize: '11px',
              color: palette.accentText,
              marginTop: '2px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            title={prod.composition}
          >
            {prod.composition}
          </div>
        )}

        <div
          style={{
            fontSize: '11px',
            color: palette.textMuted,
            display: 'flex',
            gap: '5px',
            alignItems: 'center',
            marginTop: '2px',
            flexWrap: 'wrap',
          }}
        >
          <span>{prod.company || prod.brand}</span>
          <span>•</span>
          <span>{prod.form || 'Tablet'}</span>
          <span>•</span>
          <span>{prod.packing || 'Std'}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '5px', flexWrap: 'wrap' }}>
          {prod.price > 0 ? (
            <span style={{ fontWeight: 700, fontSize: '12px', color: palette.accentText }}>
              PTR ₹{prod.price}
              {prod.mrp > 0 ? (
                <span style={{ fontWeight: 500, color: palette.textMuted, marginLeft: '5px', fontSize: '11px' }}>
                  (MRP ₹{prod.mrp})
                </span>
              ) : null}
            </span>
          ) : prod.mrp > 0 ? (
            <span style={{ fontWeight: 700, fontSize: '12px', color: palette.accentText }}>
              MRP ₹{prod.mrp}
            </span>
          ) : (
            <span style={{ fontSize: '11px', color: palette.textMuted, fontWeight: 600 }}>
              {t('aiAssistant.priceOnEnquiry', 'Price on enquiry')}
            </span>
          )}

          <span
            style={{
              fontSize: '10px',
              padding: '1px 6px',
              borderRadius: '4px',
              backgroundColor: prod.inStock ? palette.badgeSuccessBg : palette.badgeDangerBg,
              color: prod.inStock ? palette.badgeSuccessText : palette.badgeDangerText,
              fontWeight: 600,
            }}
          >
            {prod.inStock
              ? t('products.inStock', 'In Stock')
              : t('products.outOfStock', 'Out of Stock')}
          </span>
        </div>
      </div>

      {addToCart && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '5px', flexShrink: 0 }}>
          {canOrder && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                border: `1px solid ${palette.border}`,
                borderRadius: '6px',
                overflow: 'hidden',
                backgroundColor: palette.bgInput,
              }}
            >
              <button
                type="button"
                onClick={() => onChangeQty(Math.max(effectiveMin, clampedQty - 1))}
                aria-label="Decrease quantity"
                style={{
                  background: 'none',
                  border: 'none',
                  color: palette.textSecondary,
                  padding: '3px 6px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <Minus size={10} />
              </button>
              <span style={{ fontSize: '11px', fontWeight: 700, padding: '0 6px', color: palette.textPrimary }}>
                {clampedQty}
              </span>
              <button
                type="button"
                onClick={() => onChangeQty(Math.min(maxQty, clampedQty + 1))}
                aria-label="Increase quantity"
                style={{
                  background: 'none',
                  border: 'none',
                  color: palette.textSecondary,
                  padding: '3px 6px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <Plus size={10} />
              </button>
            </div>
          )}

          <button
            onClick={() => onAdd(prod, clampedQty)}
            disabled={!canOrder}
            style={{
              backgroundColor: isAdded ? '#15803d' : '#0c3d6c',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '6px 10px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: canOrder ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              opacity: canOrder ? 1 : 0.55,
              transition: 'all 0.2s',
              whiteSpace: 'nowrap',
            }}
          >
            {isAdded ? (
              <>
                <Check size={12} />
                {t('aiAssistant.added', 'Added')}
              </>
            ) : (
              <>
                <ShoppingBag size={12} />
                {t('aiAssistant.addCart', '+ Cart')}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

export default function AIAssistant({ addToCart }) {
  const { t, language, formatCurrency, formatTime } = useLanguage();
  const { user, isLoggedIn, token, openAuth } = useAuth();
  const { isDark } = useTheme();
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');
  const isApprovedChemist = Boolean(
    isLoggedIn &&
      user &&
      user.isActive !== false &&
      (user.role === 'admin' || user.role === 'superadmin' || user.isApproved === true || user.status === 'approved')
  );
  const palette = getThemePalette(isDark);

  const createWelcomeMessage = (isReset = false) => ({
    id: isReset ? 'welcome-reset' : 'welcome-1',
    sender: 'assistant',
    text: isReset
      ? t(
          'aiAssistant.resetMessage',
          'Started a fresh chat with **Niyanshu**. Ask me in ANY language—English, Gujarati, Gujlish, Hindi, Hinglish, or any other language—and I will reply in your exact language!'
        )
      : t(
          'aiAssistant.welcome',
          "Hello! I'm **Niyanshu**, Niyansh Pharma's intelligent AI assistant.\n\nAsk me in **any language** (English, ગુજરાતી, Gujlish, हिन्दी, Hinglish, Marathi, etc.) about medicines, live stock, schemes, your orders, ledger balance, or upload a strip/order slip photo—I'll reply right in your language!"
        ),
    timestamp: new Date().toISOString(),
    suggestedProducts: [],
    followUpSuggestions: [],
    orderSummaries: [],
    ledgerSummary: null,
    cartActions: [],
    slipItems: [],
  });

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  // Always start with a fresh session; previous sessions live in History
  const [sessionId, setSessionId] = useState(() => createSessionId());
  const [savedSessions, setSavedSessions] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SESSIONS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  });
  const [messages, setMessages] = useState(() => [createWelcomeMessage(false)]);

  const [inputMessage, setInputMessage] = useState('');
  const [attachedImage, setAttachedImage] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [streamStatusLabel, setStreamStatusLabel] = useState('');
  const [addedItemIds, setAddedItemIds] = useState({});
  const [productQtys, setProductQtys] = useState({});
  const [copiedMsgId, setCopiedMsgId] = useState(null);
  const [sharedMsgId, setSharedMsgId] = useState(null);
  const [speakingMsgId, setSpeakingMsgId] = useState(null);
  const userStoppedRef = useRef(false);
  const guestSessionTokensRef = useRef((() => {
    try {
      const raw = localStorage.getItem(STORAGE_SESSION_TOKENS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  })());
  const [isListening, setIsListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState('auto');
  const [whatsappNumber, setWhatsappNumber] = useState(WHATSAPP_SUPPORT_NUMBER);
  const [voiceEnabledByAdmin, setVoiceEnabledByAdmin] = useState(true);
  const [slipScannerEnabledByAdmin, setSlipScannerEnabledByAdmin] = useState(true);
  const [feedbackByMsgId, setFeedbackByMsgId] = useState({});

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const recognitionRef = useRef(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const ttsSupported =
    typeof window !== 'undefined' &&
    Boolean(window.speechSynthesis && typeof window.SpeechSynthesisUtterance !== 'undefined');

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true ||
      document.body.classList.contains('standalone-pwa'));

  const quickChips = isLoggedIn
    ? [
        'Check my recent orders',
        'Check my ledger balance',
        'Show products with trade schemes',
        t('aiAssistant.chip2', 'What products do you offer?'),
        t('aiAssistant.chip4', 'How can I contact your company?'),
      ]
    : [
        t('aiAssistant.chip1', 'What is Niyansh Pharma?'),
        t('aiAssistant.chip2', 'What products do you offer?'),
        'Show products with trade schemes',
        t('aiAssistant.chip3', 'How can I become a supplier?'),
        t('aiAssistant.chip4', 'How can I contact your company?'),
        t('aiAssistant.chip6', 'How can I apply for a job?'),
      ];

  // Persist current conversation safely to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_ID_KEY, sessionId);
      const hasUserTurn = messages.some((m) => m.sender === 'user');
      if (!hasUserTurn) return;

      const firstUserMsg = messages.find((m) => m.sender === 'user');
      const title = (firstUserMsg?.text || 'Conversation').slice(0, 48);
      const compactMsgs = messages.slice(-30).map((m) => ({
        ...m,
        imagePreview: '',
        isStreaming: false,
      }));

      setSavedSessions((prev) => {
        const filtered = prev.filter((s) => s.id !== sessionId);
        const next = [{ id: sessionId, title, updatedAt: new Date().toISOString(), messages: compactMsgs }, ...filtered].slice(0, 12);
        try {
          localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
        } catch (_) {}
        return next;
      });
    } catch (_) {}
  }, [messages, sessionId]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isLoading, streamStatusLabel]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 200);
    }
  }, [isOpen]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 110)}px`;
  }, [inputMessage]);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/ai/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.whatsappNumber) setWhatsappNumber(data.whatsappNumber);
        if (typeof data?.voiceSupported === 'boolean') setVoiceEnabledByAdmin(data.voiceSupported);
        if (typeof data?.slipScannerSupported === 'boolean') setSlipScannerEnabledByAdmin(data.slipScannerSupported);
      })
      .catch(() => {});

    const authToken = token || localStorage.getItem('niyansh_token');
    if (isLoggedIn && authToken) {
      fetch('/api/ai/history/my-sessions', {
        headers: { Authorization: `Bearer ${authToken}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.success && Array.isArray(data.sessions) && data.sessions.length > 0) {
            setSavedSessions((prev) => {
              const map = new Map();
              for (const s of prev) {
                if (s?.id) map.set(s.id, s);
              }
              for (const s of data.sessions) {
                if (s?.id && !map.has(s.id)) {
                  map.set(s.id, s);
                }
              }
              const merged = Array.from(map.values())
                .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
                .slice(0, 20);
              try {
                localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(merged));
              } catch (_) {}
              return merged;
            });
          }
        })
        .catch(() => {});
    }
  }, [isOpen, isLoggedIn, token]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      try {
        recognitionRef.current?.stop();
      } catch (_) {}
      try {
        window.speechSynthesis?.cancel();
      } catch (_) {}
    };
  }, []);

  const handleImageSelect = (e) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setUploadError(t('aiAssistant.invalidImage', 'Please upload a JPG, PNG, or WEBP medicine photo.'));
      e.target.value = '';
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(t('aiAssistant.imageTooLarge', 'Image size must be under 4 MB.'));
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      if (base64) {
        setAttachedImage({
          previewUrl: dataUrl,
          base64,
          mimeType: file.type === 'image/jpg' ? 'image/jpeg' : file.type,
          name: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const saveGuestSessionToken = (sid, tok) => {
    if (!sid || !tok) return;
    guestSessionTokensRef.current = { ...guestSessionTokensRef.current, [sid]: tok };
    try {
      localStorage.setItem(STORAGE_SESSION_TOKENS_KEY, JSON.stringify(guestSessionTokensRef.current));
    } catch (_) {}
  };

  const getAuthAndSessionHeaders = (sid, includeJson = false) => {
    const headers = includeJson ? { 'Content-Type': 'application/json' } : {};
    const authToken = token || localStorage.getItem('niyansh_token');
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    } else if (sid && guestSessionTokensRef.current[sid]) {
      headers['x-chat-session-token'] = guestSessionTokensRef.current[sid];
    }
    return headers;
  };

  const applyCartActions = (cartActions) => {
    if (!Array.isArray(cartActions) || cartActions.length === 0 || typeof addToCart !== 'function') return;
    for (const action of cartActions) {
      if (action?.product) {
        const prod = action.product;
        const minQty = Number(prod.minReorderQty) > 1 ? Math.floor(Number(prod.minReorderQty)) : 1;
        const hasStockCap = typeof prod.stockQuantity === 'number' && Number.isFinite(prod.stockQuantity);
        if (prod.inStock === false || (hasStockCap && prod.stockQuantity <= 0)) continue;
        let qty = Math.max(minQty, parseInt(action.quantity, 10) || 1);
        if (hasStockCap && qty > prod.stockQuantity) qty = Math.floor(prod.stockQuantity);
        const added = addToCart(prod, qty);
        if (added !== false && prod._id) {
          setAddedItemIds((prev) => ({ ...prev, [prod._id]: true }));
        }
      }
    }
  };

  /**
   * Stream SSE response from /api/ai/chat-stream with 30s timeout and graceful fallback to /api/ai/chat.
   */
  const requestAIStream = async ({ query, historyMessages, imageSnapshot, assistantMsgId }) => {
    const history = historyMessages
      .filter((m) => m.id !== 'welcome-1' && m.id !== 'welcome-reset')
      .slice(-16)
      .map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        text: m.text,
      }));

    const headers = getAuthAndSessionHeaders(sessionId, true);

    const pathMatch = (location.pathname || '').match(/^\/products\/([a-zA-Z0-9_-]{4,64})/);
    const payload = {
      message: query,
      history,
      language: 'auto',
      sessionId,
      pageContext: {
        pathname: location.pathname || '/',
        productId: pathMatch ? pathMatch[1] : '',
      },
    };
    if (imageSnapshot) {
      payload.imageBase64 = imageSnapshot.base64;
      payload.imageMimeType = imageSnapshot.mimeType;
    }

    userStoppedRef.current = false;
    const streamFallback = async () => {
      const fbController = new AbortController();
      abortControllerRef.current = fbController;
      const fbTimer = setTimeout(() => fbController.abort(), 30000);
      try {
        const fbRes = await fetch('/api/ai/chat', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: fbController.signal,
        });
        if (!fbRes.ok) {
          const errData = await fbRes.json().catch(() => ({}));
          throw new Error(errData.reply || errData.message || `Server returned ${fbRes.status}`);
        }
        const json = await fbRes.json();
        if (json.sessionToken) saveGuestSessionToken(sessionId, json.sessionToken);
        applyCartActions(json.cartActions);
        return json;
      } finally {
        clearTimeout(fbTimer);
      }
    };

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let timedOut = false;
    const streamTimeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30000);

    try {
      const res = await fetch('/api/ai/chat-stream', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (res.status >= 400 && res.status < 500) {
          const clientErr = new Error(errData.reply || errData.message || `Server returned ${res.status}`);
          clientErr.noFallback = true;
          throw clientErr;
        }
        clearTimeout(streamTimeoutId);
        return await streamFallback();
      }

      const contentType = res.headers.get('content-type') || '';
      if (!res.body || !contentType.includes('text/event-stream')) {
        const json = await res.json();
        if (json.sessionToken) saveGuestSessionToken(sessionId, json.sessionToken);
        applyCartActions(json.cartActions);
        return json;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let accumulatedText = '';
      let finalData = null;
      let currentEvent = 'message';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (!line) {
            currentEvent = 'message';
            continue;
          }
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
            continue;
          }
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const parsed = JSON.parse(jsonStr);
            if (currentEvent === 'status') {
              setStreamStatusLabel(parsed.label || '');
            } else if (currentEvent === 'delta') {
              accumulatedText += parsed.text || '';
              setStreamStatusLabel('');
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, text: accumulatedText, isStreaming: true } : m
                )
              );
            } else if (currentEvent === 'done') {
              finalData = parsed;
            } else if (currentEvent === 'error') {
              throw new Error(parsed.message || 'Streaming error');
            }
          } catch (parseErr) {
            if (currentEvent === 'error') throw parseErr;
          }
        }
      }

      if (finalData) {
        if (finalData.sessionToken) saveGuestSessionToken(sessionId, finalData.sessionToken);
        applyCartActions(finalData.cartActions);
        return {
          ...finalData,
          reply: finalData.reply || accumulatedText,
        };
      }

      if (accumulatedText) {
        return {
          reply: accumulatedText,
          suggestedProducts: [],
          followUpSuggestions: [],
          orderSummaries: [],
          ledgerSummary: null,
          cartActions: [],
        };
      }

      clearTimeout(streamTimeoutId);
      return await streamFallback();
    } catch (err) {
      clearTimeout(streamTimeoutId);
      if (userStoppedRef.current || err?.noFallback) throw err;
      if (timedOut || err?.name !== 'AbortError') {
        setStreamStatusLabel('Reconnecting to assistant...');
        return await streamFallback();
      }
      throw err;
    } finally {
      clearTimeout(streamTimeoutId);
    }
  };

  const handleStopGenerating = () => {
    userStoppedRef.current = true;
    abortControllerRef.current?.abort();
    setIsLoading(false);
    setStreamStatusLabel('');
    setMessages((prev) =>
      prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m))
    );
  };

  const handleSendMessage = async (textToSend) => {
    const query = (textToSend !== undefined ? textToSend : inputMessage).trim();
    if ((!query && !attachedImage) || isLoading) return;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch (_) {}
      setIsListening(false);
    }

    const imageSnapshot = attachedImage;
    const displayUserText = query || t('aiAssistant.photoUploaded', 'Identify this medicine photograph');
    const nowTs = Date.now();

    const userMsg = {
      id: `user-${nowTs}`,
      sender: 'user',
      text: displayUserText,
      imagePreview: imageSnapshot?.previewUrl || '',
      timestamp: new Date().toISOString(),
    };

    const assistantMsgId = `assistant-${nowTs + 1}`;
    const placeholderAiMsg = {
      id: assistantMsgId,
      sender: 'assistant',
      text: '',
      isStreaming: true,
      suggestedProducts: [],
      followUpSuggestions: [],
      orderSummaries: [],
      ledgerSummary: null,
      cartActions: [],
      timestamp: new Date().toISOString(),
    };

    const prevMessages = [...messages];
    setMessages((prev) => [...prev, userMsg, placeholderAiMsg]);
    if (textToSend === undefined) setInputMessage('');
    setAttachedImage(null);
    setUploadError('');
    setShowHistory(false);
    setIsLoading(true);
    setStreamStatusLabel(t('aiAssistant.consulting', 'Niyanshu is thinking...'));

    try {
      const data = await requestAIStream({
        query: displayUserText,
        historyMessages: prevMessages,
        imageSnapshot,
        assistantMsgId,
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: data.reply || m.text || 'Here is the verified information from Niyansh Pharma.',
                isStreaming: false,
                suggestedProducts: data.suggestedProducts || [],
                followUpSuggestions: data.followUpSuggestions || [],
                orderSummaries: data.orderSummaries || [],
                ledgerSummary: data.ledgerSummary || null,
                cartActions: data.cartActions || [],
                slipItems: data.slipItems || [],
                isAuthorised: Boolean(data.isAuthorised),
              }
            : m
        )
      );
    } catch (err) {
      if (err.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  text: m.text || '_Generation stopped._',
                  isStreaming: false,
                }
              : m
          )
        );
      } else {
        console.error('AI chat error:', err);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  isStreaming: false,
                  isError: true,
                  text:
                    err.message && !err.message.startsWith('Server returned')
                      ? err.message
                      : 'I am momentarily having trouble connecting to the catalog server. Please try again or search directly in the Products section.',
                }
              : m
          )
        );
      }
    } finally {
      setIsLoading(false);
      setStreamStatusLabel('');
      abortControllerRef.current = null;
    }
  };

  const handleRegenerateLast = async () => {
    if (isLoading) return;
    const lastUserIdx = [...messages].reverse().findIndex((m) => m.sender === 'user');
    if (lastUserIdx === -1) return;
    const actualUserIdx = messages.length - 1 - lastUserIdx;
    const lastUserMsg = messages[actualUserIdx];
    const historyBeforeUser = messages.slice(0, actualUserIdx);

    const assistantMsgId = `assistant-${Date.now()}`;
    const placeholderAiMsg = {
      id: assistantMsgId,
      sender: 'assistant',
      text: '',
      isStreaming: true,
      suggestedProducts: [],
      followUpSuggestions: [],
      orderSummaries: [],
      ledgerSummary: null,
      cartActions: [],
      timestamp: new Date().toISOString(),
    };

    setMessages([...messages.slice(0, actualUserIdx + 1), placeholderAiMsg]);
    setIsLoading(true);
    setStreamStatusLabel('Regenerating response...');

    try {
      const data = await requestAIStream({
        query: lastUserMsg.text,
        historyMessages: historyBeforeUser,
        imageSnapshot: null,
        assistantMsgId,
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: data.reply || m.text || 'Here is the updated response from Niyanshu.',
                isStreaming: false,
                suggestedProducts: data.suggestedProducts || [],
                followUpSuggestions: data.followUpSuggestions || [],
                orderSummaries: data.orderSummaries || [],
                ledgerSummary: data.ledgerSummary || null,
                cartActions: data.cartActions || [],
                slipItems: data.slipItems || [],
                isAuthorised: Boolean(data.isAuthorised),
              }
            : m
        )
      );
    } catch (err) {
      if (err.name !== 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  isStreaming: false,
                  isError: true,
                  text: 'Could not regenerate the response right now. Please try again.',
                }
              : m
          )
        );
      }
    } finally {
      setIsLoading(false);
      setStreamStatusLabel('');
      abortControllerRef.current = null;
    }
  };

  const cycleVoiceLang = () => {
    const order = ['auto', 'gu', 'hi', 'en'];
    const next = order[(order.indexOf(voiceLang) + 1) % order.length];
    setVoiceLang(next);
  };

  const toggleVoiceInput = () => {
    if (!speechSupported || isLoading) return;
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch (_) {}
      setIsListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    const langMap = { gu: 'gu-IN', hi: 'hi-IN', en: 'en-IN' };
    const effectiveLang = voiceLang === 'auto' ? (langMap[language] || 'en-IN') : (langMap[voiceLang] || 'en-IN');
    recognition.lang = effectiveLang;
    recognition.interimResults = true;
    recognition.continuous = false;

    const baseText = inputMessage.trim();
    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      const next = baseText ? `${baseText} ${transcript}`.trim() : transcript.trim();
      setInputMessage(next);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const handleSpeakMessage = (msg) => {
    if (!ttsSupported || !msg?.text) return;
    try {
      if (speakingMsgId === msg.id) {
        window.speechSynthesis.cancel();
        setSpeakingMsgId(null);
        return;
      }
      window.speechSynthesis.cancel();
      const plain = msg.text
        .replace(/[*_`#|>-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1200);
      const utter = new window.SpeechSynthesisUtterance(plain);
      if (/[\u0A80-\u0AFF]/.test(plain)) utter.lang = 'gu-IN';
      else if (/[\u0900-\u097F]/.test(plain)) utter.lang = 'hi-IN';
      else utter.lang = 'en-IN';
      utter.onend = () => setSpeakingMsgId(null);
      utter.onerror = () => setSpeakingMsgId(null);
      setSpeakingMsgId(msg.id);
      window.speechSynthesis.speak(utter);
    } catch (_) {
      setSpeakingMsgId(null);
    }
  };

  const handleOpenWhatsAppSupport = () => {
    const lastUser = [...messages].reverse().find((m) => m.sender === 'user');
    const summary = lastUser?.text
      ? `Hello Niyansh Pharma team, I need assistance with: "${lastUser.text.slice(0, 180)}"`
      : 'Hello Niyansh Pharma team, I need wholesale assistance.';
    const cleanWa = String(whatsappNumber || WHATSAPP_SUPPORT_NUMBER).replace(/\D/g, '') || WHATSAPP_SUPPORT_NUMBER;
    window.open(
      `https://wa.me/${cleanWa}?text=${encodeURIComponent(summary)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleCopyMessage = async (msg) => {
    try {
      await navigator.clipboard.writeText(msg.text || '');
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(null), 2000);
    } catch (_) {}
  };

  const handleShareMessage = async (msg) => {
    const text = String(msg?.text || '').trim();
    if (!text) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: 'Niyansh Pharma AI', text });
        setSharedMsgId(msg.id);
        setTimeout(() => setSharedMsgId(null), 2000);
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setSharedMsgId(msg.id);
      setTimeout(() => setSharedMsgId(null), 2000);
    } catch (_) {}
  };

  const handleMessageFeedback = async (msg, rating) => {
    if (!msg?.id || feedbackByMsgId[msg.id] === rating) return;
    setFeedbackByMsgId((prev) => ({ ...prev, [msg.id]: rating }));
    const idx = messages.findIndex((m) => m.id === msg.id);
    const prevUser = idx > 0 ? [...messages.slice(0, idx)].reverse().find((m) => m.sender === 'user') : null;
    try {
      const headers = { 'Content-Type': 'application/json' };
      const authToken = token || localStorage.getItem('niyansh_token');
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      await fetch('/api/ai/feedback', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          query: prevUser?.text || '',
          reply: msg.text || '',
          rating,
          sessionId,
        }),
      });
    } catch (_) {}
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleAddToCart = (product, qty = 1) => {
    if (!isLoggedIn && openAuth) {
      openAuth();
      return;
    }
    if (typeof addToCart === 'function') {
      const added = addToCart(product, Math.max(1, qty));
      if (added === false) return;
      setAddedItemIds((prev) => ({ ...prev, [product._id]: true }));
      setTimeout(() => {
        setAddedItemIds((prev) => ({ ...prev, [product._id]: false }));
      }, 2500);
    }
  };

  const startNewChat = () => {
    const newId = createSessionId();
    setSessionId(newId);
    setAttachedImage(null);
    setUploadError('');
    setShowHistory(false);
    setStreamStatusLabel('');
    setMessages([createWelcomeMessage(false)]);
  };

  // On chat close: archive current conversation into History (if it has user turns) and prepare a fresh conversation for next open
  const handleCloseChat = () => {
    abortControllerRef.current?.abort();
    setIsLoading(false);
    try {
      recognitionRef.current?.stop();
    } catch (_) {}
    setIsListening(false);
    try {
      window.speechSynthesis?.cancel();
    } catch (_) {}
    setSpeakingMsgId(null);

    const hasUserTurn = messages.some((m) => m.sender === 'user');
    if (hasUserTurn) {
      const firstUserMsg = messages.find((m) => m.sender === 'user');
      const title = (firstUserMsg?.text || 'Conversation').slice(0, 48);
      const compactMsgs = messages.slice(-30).map((m) => ({
        ...m,
        imagePreview: '',
        isStreaming: false,
      }));
      setSavedSessions((prev) => {
        const filtered = prev.filter((s) => s.id !== sessionId);
        const next = [{ id: sessionId, title, updatedAt: new Date().toISOString(), messages: compactMsgs }, ...filtered].slice(0, 20);
        try {
          localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
        } catch (_) {}
        return next;
      });
    }

    setIsOpen(false);
  };

  const resetChat = () => {
    const currentId = sessionId;
    setAttachedImage(null);
    setUploadError('');
    setShowHistory(false);
    setMessages([createWelcomeMessage(true)]);
    setSavedSessions((prev) => {
      const next = prev.filter((s) => s.id !== currentId);
      try {
        localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
      } catch (_) {}
      return next;
    });
    fetch(`/api/ai/history/${encodeURIComponent(currentId)}`, {
      method: 'DELETE',
      headers: getAuthAndSessionHeaders(currentId, false),
    }).catch(() => {});
  };

  const loadSavedSession = (sess) => {
    if (!sess) return;
    setSessionId(sess.id);
    const normalized =
      Array.isArray(sess.messages) && sess.messages.length > 0
        ? sess.messages.map((m, idx) => ({
            ...m,
            id: m.id || `${sess.id}_${idx}`,
            sender: m.sender || (m.role === 'user' ? 'user' : 'assistant'),
            timestamp: m.timestamp || sess.updatedAt || new Date().toISOString(),
          }))
        : [createWelcomeMessage(false)];
    setMessages(normalized);
    setShowHistory(false);
  };

  const deleteSavedSession = (e, sessId) => {
    e.stopPropagation();
    setSavedSessions((prev) => {
      const next = prev.filter((s) => s.id !== sessId);
      try {
        localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
      } catch (_) {}
      return next;
    });
    fetch(`/api/ai/history/${encodeURIComponent(sessId)}`, {
      method: 'DELETE',
      headers: getAuthAndSessionHeaders(sessId, false),
    }).catch(() => {});
    if (sessId === sessionId) {
      startNewChat();
    }
  };

  return (
    <>
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          aria-label={t('aiAssistant.title', 'Niyanshu')}
          title={t('aiAssistant.title', 'Niyanshu — Niyansh Pharma AI')}
          className="ai-chat-trigger ai-smart-trigger-btn"
        >
          <div className="ai-smart-icon-wrapper">
            <Bot size={20} className="ai-smart-sparkle" />
            <span className="ai-smart-ping" />
            <span className="ai-smart-dot" />
          </div>
          <span className="ai-smart-label">
            {t('aiAssistant.shortTitle', 'Ask Niyanshu')}
          </span>
        </button>
      )}

      <style>{`
        .ai-smart-trigger-btn {
          position: fixed;
          bottom: 24px;
          right: 24px;
          z-index: 9995;
          height: 48px;
          min-width: 48px;
          padding: 0;
          border-radius: 50px;
          border: 1px solid rgba(45, 212, 191, 0.35);
          background: #07223B;
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          box-shadow: 0 6px 20px rgba(7, 34, 59, 0.32);
          transition: all 0.25s ease;
          overflow: hidden;
          white-space: nowrap;
        }

        @keyframes aiSmartAura {
          0%, 100% {
            box-shadow: 0 6px 20px rgba(12, 61, 108, 0.35), 0 0 0 0 rgba(56, 189, 248, 0.45);
          }
          50% {
            box-shadow: 0 8px 24px rgba(12, 61, 108, 0.45), 0 0 0 6px rgba(56, 189, 248, 0);
          }
        }

        @keyframes niyanshuMsgIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes niyanshuTypingDot {
          0%, 80%, 100% { transform: scale(0.7); opacity: 0.45; }
          40% { transform: scale(1.1); opacity: 1; }
        }

        .niyanshu-msg-anim {
          animation: niyanshuMsgIn 0.2s ease-out;
        }

        .niyanshu-typing-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background-color: #0284c7;
          display: inline-block;
          animation: niyanshuTypingDot 1.3s infinite ease-in-out;
        }

        .ai-smart-icon-wrapper {
          position: relative;
          width: 48px;
          height: 48px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .ai-smart-sparkle {
          color: #38bdf8;
          filter: drop-shadow(0 0 4px rgba(56, 189, 248, 0.6));
          transition: transform 0.3s ease;
        }

        .ai-smart-dot {
          position: absolute;
          top: 9px;
          right: 9px;
          width: 7.5px;
          height: 7.5px;
          background-color: #14b8a6;
          border-radius: 50%;
          border: 1.5px solid #07223B;
        }

        .ai-smart-ping {
          position: absolute;
          top: 9px;
          right: 9px;
          width: 7.5px;
          height: 7.5px;
          background-color: #2dd4bf;
          border-radius: 50%;
          animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;
          opacity: 0.75;
          pointer-events: none;
        }

        .ai-smart-label {
          display: inline-block;
          max-width: 0;
          opacity: 0;
          overflow: hidden;
          font-size: 13.5px;
          font-weight: 700;
          letter-spacing: 0.2px;
          color: #ffffff;
          transition: max-width 0.32s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease, padding 0.32s ease;
          pointer-events: none;
          padding: 0;
        }

        @media (hover: hover) and (min-width: 769px) {
          .ai-smart-trigger-btn:hover {
            padding-right: 15px;
            transform: translateY(-2px);
            box-shadow: 0 8px 26px rgba(2, 132, 199, 0.45), 0 0 16px rgba(56, 189, 248, 0.35);
            border-color: rgba(56, 189, 248, 0.75);
          }
          .ai-smart-trigger-btn:hover .ai-smart-sparkle {
            transform: scale(1.1) rotate(6deg);
          }
          .ai-smart-trigger-btn:hover .ai-smart-label {
            max-width: 130px;
            opacity: 1;
            padding-left: 2px;
          }
        }

        .ai-chat-window .ai-header-title {
          color: #ffffff !important;
          font-size: 15.5px !important;
          line-height: 1.25 !important;
        }

        .ai-chat-window .ai-header-subtitle {
          color: #cbd5e1 !important;
          font-size: 11px !important;
          line-height: 1.3 !important;
        }

        .ai-chat-window.ai-light .ai-assistant-bubble,
        .ai-chat-window.ai-light .ai-assistant-bubble p,
        .ai-chat-window.ai-light .ai-assistant-bubble strong,
        .ai-chat-window.ai-light .ai-assistant-bubble b {
          color: #1e293b !important;
        }

        .ai-chat-window.ai-dark .ai-assistant-bubble,
        .ai-chat-window.ai-dark .ai-assistant-bubble p,
        .ai-chat-window.ai-dark .ai-assistant-bubble strong,
        .ai-chat-window.ai-dark .ai-assistant-bubble b {
          color: #e2e8f0 !important;
        }

        .ai-chat-window .ai-assistant-bubble table thead th,
        .ai-chat-window .ai-assistant-bubble table thead th * {
          color: #ffffff !important;
        }

        .ai-chat-window .ai-assistant-bubble pre,
        .ai-chat-window .ai-assistant-bubble pre code {
          color: #e2e8f0 !important;
        }

        .ai-chat-window .ai-user-bubble,
        .ai-chat-window .ai-user-bubble p,
        .ai-chat-window .ai-user-bubble strong,
        .ai-chat-window .ai-user-bubble b {
          color: #ffffff !important;
        }

        .ai-chat-window .ai-chat-input,
        .ai-chat-window .ai-chat-input::placeholder {
          text-transform: none !important;
        }

        @media (max-width: 768px) {
          .ai-smart-trigger-btn {
            width: 46px !important;
            height: 46px !important;
            min-width: 46px !important;
            padding: 0 !important;
            border-radius: 50% !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            bottom: ${isAdmin ? 'calc(16px + env(safe-area-inset-bottom, 0px))' : isStandalone ? 'calc(76px + env(safe-area-inset-bottom, 0px))' : 'calc(16px + env(safe-area-inset-bottom, 0px))'} !important;
            right: max(14px, env(safe-area-inset-right, 14px)) !important;
            box-shadow: 0 4px 18px rgba(12, 61, 108, 0.45) !important;
          }
          .ai-smart-icon-wrapper {
            width: 46px !important;
            height: 46px !important;
          }
          .ai-smart-label {
            display: none !important;
          }
          .ai-chat-window {
            bottom: ${isAdmin ? 'calc(16px + env(safe-area-inset-bottom, 0px))' : isStandalone ? 'calc(76px + env(safe-area-inset-bottom, 0px))' : 'calc(16px + env(safe-area-inset-bottom, 0px))'} !important;
            right: max(10px, env(safe-area-inset-right, 10px)) !important;
            left: max(10px, env(safe-area-inset-left, 10px)) !important;
            width: auto !important;
            max-width: none !important;
            height: min(82vh, 82dvh) !important;
            max-height: 640px !important;
          }
        }
      `}</style>

      {isOpen && (
        <div
          data-lenis-prevent
          className={`ai-chat-window ${isDark ? 'ai-dark' : 'ai-light'}`}
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            width: isExpanded ? '680px' : '450px',
            maxWidth: 'calc(100vw - 32px)',
            height: isExpanded ? '730px' : '630px',
            maxHeight: 'calc(100dvh - 72px)',
            backgroundColor: palette.bgWindow,
            borderRadius: '16px',
            boxShadow: isDark
              ? '0 22px 55px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(148, 163, 184, 0.16)'
              : '0 20px 50px rgba(12, 61, 108, 0.24), 0 0 0 1px rgba(12, 61, 108, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            zIndex: 10000,
            overflow: 'hidden',
            overscrollBehavior: 'contain',
            fontFamily: 'var(--font-family-body)',
            transition: 'width 0.22s ease, height 0.22s ease',
            animation: 'aiModalPop 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards',
          }}
        >
          {/* Header */}
          <div
            style={{
              background: '#07223B',
              color: '#ffffff',
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: '0 2px 10px rgba(0, 0, 0, 0.1)',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(255, 255, 255, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  flexShrink: 0,
                }}
              >
                <Bot size={20} style={{ color: '#38bdf8' }} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <h3
                    className="ai-header-title"
                    style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, letterSpacing: '0.2px', color: '#ffffff' }}
                  >
                    {t('aiAssistant.title', 'Niyanshu')}
                  </h3>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '10px',
                      backgroundColor: 'rgba(74, 222, 128, 0.2)',
                      color: '#4ade80',
                      padding: '2px 6px',
                      borderRadius: '10px',
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: '#4ade80' }} />
                    {t('aiAssistant.online', 'Online')}
                  </span>
                </div>
                <p
                  className="ai-header-subtitle"
                  style={{ margin: 0, fontSize: '11px', color: '#cbd5e1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {t('aiAssistant.subtitle', 'Niyansh Pharma Intelligent AI Assistant')}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
              <button
                onClick={handleOpenWhatsAppSupport}
                title={t('aiAssistant.whatsappSupportTitle', 'Talk to Human Support on WhatsApp')}
                aria-label={t('aiAssistant.whatsappSupportAria', 'WhatsApp Support')}
                style={{
                  background: 'rgba(34, 197, 94, 0.18)',
                  border: '1px solid rgba(74, 222, 128, 0.35)',
                  color: '#86efac',
                  cursor: 'pointer',
                  padding: '5px 7px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '10.5px',
                  fontWeight: 600,
                  marginRight: '2px',
                }}
              >
                <MessageCircle size={13} />
                <span>{t('aiAssistant.supportBtn', 'Support')}</span>
              </button>

              <button
                onClick={startNewChat}
                title={t('aiAssistant.newChat', 'New Chat')}
                aria-label={t('aiAssistant.newChat', 'New Chat')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.15)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <Plus size={16} />
              </button>

              <button
                onClick={() => setShowHistory((prev) => !prev)}
                title={t('aiAssistant.historyTitle', 'Conversation History')}
                aria-label={t('aiAssistant.historyTitle', 'Conversation History')}
                style={{
                  background: showHistory ? 'rgba(255, 255, 255, 0.2)' : 'transparent',
                  border: 'none',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.15)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = showHistory ? 'rgba(255, 255, 255, 0.2)' : 'transparent')}
              >
                <History size={15} />
              </button>

              <button
                onClick={() => setIsExpanded((prev) => !prev)}
                title={isExpanded ? t('aiAssistant.compactView', 'Compact View') : t('aiAssistant.expandView', 'Expand View')}
                aria-label={isExpanded ? t('aiAssistant.compactView', 'Compact View') : t('aiAssistant.expandView', 'Expand View')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.15)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                {isExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>

              <button
                onClick={resetChat}
                title={t('aiAssistant.clearChat', 'Clear Chat')}
                aria-label={t('aiAssistant.clearChat', 'Clear Chat')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.15)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <RefreshCw size={15} />
              </button>

              <button
                onClick={handleCloseChat}
                title={t('aiAssistant.closeChatTitle', 'Close (starts fresh chat next time; saves to History)')}
                aria-label={t('aiAssistant.closeChatAria', 'Close')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#ffffff',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.15)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Auth Mode Banner */}
          <div
            style={{
              padding: '5px 14px',
              backgroundColor: isApprovedChemist
                ? palette.authBg
                : isLoggedIn
                ? palette.pendingBg
                : palette.guestBg,
              borderBottom: `1px solid ${palette.borderSoft}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '10.5px',
              color: isApprovedChemist
                ? palette.authText
                : isLoggedIn
                ? palette.pendingText
                : palette.guestText,
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
              {isApprovedChemist ? (
                <ShieldCheck size={12} color="#10b981" />
              ) : (
                <Lock size={11} color={isLoggedIn ? palette.pendingText : palette.textMuted} />
              )}
              {isApprovedChemist
                ? t('aiAssistant.wholesaleMode', 'Authorised Chemist Mode — PTR, Orders, Ledger & Cart Active')
                : isLoggedIn
                ? t('aiAssistant.pendingMode', 'Pending KYC Approval — PTR & Cart unlock after verification')
                : t('aiAssistant.publicMode', 'Catalog Mode — Login for Wholesale PTR, Orders & Ledger')}
            </span>
            {!isLoggedIn && openAuth && (
              <button
                type="button"
                onClick={openAuth}
                style={{
                  background: 'none',
                  border: 'none',
                  color: palette.accentText,
                  fontWeight: 700,
                  fontSize: '10.5px',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                  padding: 0,
                }}
              >
                {t('aiAssistant.loginBtn', 'Login')}
              </button>
            )}
          </div>

          {/* Conversation History Drawer */}
          {showHistory && (
            <div
              data-lenis-prevent
              style={{
                backgroundColor: palette.bgHistory,
                borderBottom: `1px solid ${palette.border}`,
                maxHeight: '190px',
                overflowY: 'auto',
                overscrollBehavior: 'contain',
                flexShrink: 0,
                padding: '10px 12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: palette.accentText }}>
                  Recent Conversations ({savedSessions.length})
                </span>
                <button
                  type="button"
                  onClick={startNewChat}
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: '#0284c7',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  + New Chat
                </button>
              </div>
              {savedSessions.length === 0 ? (
                <div style={{ fontSize: '11.5px', color: palette.textMuted, padding: '4px 0' }}>
                  No saved conversations yet. Start chatting with Niyanshu!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {savedSessions.map((sess) => (
                    <div
                      key={sess.id}
                      onClick={() => loadSavedSession(sess)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '6px 8px',
                        borderRadius: '8px',
                        backgroundColor: sess.id === sessionId ? palette.bgFollowChip : palette.bgCard,
                        border: `1px solid ${sess.id === sessionId ? '#38bdf8' : palette.borderSoft}`,
                        cursor: 'pointer',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '11.5px',
                          fontWeight: sess.id === sessionId ? 700 : 500,
                          color: palette.textPrimary,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          flex: 1,
                        }}
                      >
                        {sess.title}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => deleteSavedSession(e, sess.id)}
                        title="Delete conversation"
                        style={{ background: 'none', border: 'none', color: palette.textMuted, cursor: 'pointer', padding: '2px' }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Messages Container */}
          <div
            data-lenis-prevent
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              overscrollBehavior: 'contain',
              padding: '14px',
              backgroundColor: palette.bgMessages,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            {messages.map((msg, msgIdx) => {
              const isLatestAssistant = msg.sender === 'assistant' && msgIdx === messages.length - 1;
              const isWelcome = msg.id === 'welcome-1' || msg.id === 'welcome-reset';
              const hasUserBefore = messages.slice(0, msgIdx).some((m) => m.sender === 'user');
              const showStreamingPlaceholder = msg.isStreaming && !msg.text;

              return (
                <div
                  key={msg.id}
                  className="niyanshu-msg-anim"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                  }}
                >
                  <div
                    className={msg.sender === 'user' ? 'ai-user-bubble' : 'ai-assistant-bubble'}
                    style={{
                      maxWidth: msg.sender === 'user' ? '85%' : '94%',
                      padding: '10px 13px',
                      borderRadius: msg.sender === 'user' ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                      backgroundColor:
                        msg.sender === 'user'
                          ? '#0c3d6c'
                          : msg.isError
                          ? isDark ? '#450a0a' : '#fef2f2'
                          : palette.bgAssistantBubble,
                      color: msg.sender === 'user' ? '#ffffff' : palette.textPrimary,
                      fontSize: '13px',
                      lineHeight: '1.5',
                      boxShadow: msg.sender === 'user' ? '0 2px 8px rgba(12, 61, 108, 0.2)' : '0 2px 6px rgba(0, 0, 0, 0.05)',
                      border:
                        msg.sender === 'user'
                          ? 'none'
                          : msg.isError
                          ? '1px solid #f87171'
                          : `1px solid ${palette.borderSoft}`,
                      wordBreak: 'break-word',
                    }}
                  >
                    {msg.imagePreview && (
                      <img
                        src={msg.imagePreview}
                        alt="Uploaded medicine"
                        style={{
                          maxWidth: '180px',
                          maxHeight: '140px',
                          borderRadius: '8px',
                          marginBottom: '6px',
                          display: 'block',
                          objectFit: 'cover',
                        }}
                      />
                    )}

                    {showStreamingPlaceholder ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                          <span className="niyanshu-typing-dot" style={{ animationDelay: '0s' }} />
                          <span className="niyanshu-typing-dot" style={{ animationDelay: '0.18s' }} />
                          <span className="niyanshu-typing-dot" style={{ animationDelay: '0.36s' }} />
                        </span>
                        <span style={{ fontSize: '12px', color: palette.textMuted, fontWeight: 500 }}>
                          {streamStatusLabel || t('aiAssistant.consulting', 'Niyanshu is thinking...')}
                        </span>
                      </div>
                    ) : (
                      <FormattedMessage text={msg.text} isUser={msg.sender === 'user'} isDark={isDark} />
                    )}

                    {/* Auto-Cart Confirmation Badges */}
                    {Array.isArray(msg.cartActions) && msg.cartActions.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                        {msg.cartActions.map((act, idx) => (
                          <span
                            key={idx}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: 600,
                              padding: '3px 8px',
                              borderRadius: '6px',
                              backgroundColor: palette.badgeSuccessBg,
                              color: palette.badgeSuccessText,
                            }}
                          >
                            <Check size={12} />
                            Added {act.quantity} × {act.product?.name} to cart
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Action row for assistant messages: Copy & Regenerate */}
                    {msg.sender === 'assistant' && !isWelcome && !msg.isStreaming && msg.text && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          marginTop: '8px',
                          paddingTop: '6px',
                          borderTop: `1px solid ${palette.borderSoft}`,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg)}
                          title="Copy response"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: 'none',
                            border: 'none',
                            color: copiedMsgId === msg.id ? '#22c55e' : palette.textMuted,
                            fontSize: '10.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          {copiedMsgId === msg.id ? <Check size={11} /> : <Copy size={11} />}
                          {copiedMsgId === msg.id ? 'Copied' : 'Copy'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleShareMessage(msg)}
                          title="Share response"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: 'none',
                            border: 'none',
                            color: sharedMsgId === msg.id ? '#22c55e' : palette.textMuted,
                            fontSize: '10.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          {sharedMsgId === msg.id ? <Check size={11} /> : <Share2 size={11} />}
                          {sharedMsgId === msg.id ? 'Shared' : 'Share'}
                        </button>

                        {ttsSupported && (
                          <button
                            type="button"
                            onClick={() => handleSpeakMessage(msg)}
                            title={speakingMsgId === msg.id ? 'Stop speaking' : 'Listen aloud'}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              background: 'none',
                              border: 'none',
                              color: speakingMsgId === msg.id ? '#0284c7' : palette.textMuted,
                              fontSize: '10.5px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          >
                            {speakingMsgId === msg.id ? <VolumeX size={11} /> : <Volume2 size={11} />}
                            {speakingMsgId === msg.id ? 'Stop' : 'Listen'}
                          </button>
                        )}

                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
                          <button
                            type="button"
                            onClick={() => handleMessageFeedback(msg, 'up')}
                            title="Helpful"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              background: 'none',
                              border: 'none',
                              color: feedbackByMsgId[msg.id] === 'up' ? '#22c55e' : palette.textMuted,
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          >
                            <ThumbsUp size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMessageFeedback(msg, 'down')}
                            title="Needs improvement"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              background: 'none',
                              border: 'none',
                              color: feedbackByMsgId[msg.id] === 'down' ? '#ef4444' : palette.textMuted,
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          >
                            <ThumbsDown size={11} />
                          </button>
                        </div>

                        {isLatestAssistant && hasUserBefore && !isLoading && (
                          <button
                            type="button"
                            onClick={handleRegenerateLast}
                            title="Regenerate response"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              background: 'none',
                              border: 'none',
                              color: palette.textMuted,
                              fontSize: '10.5px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          >
                            <RotateCcw size={11} />
                            Regenerate
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Live Order Cards */}
                  <OrderSummaryCards orders={msg.orderSummaries} palette={palette} />

                  {/* Live Ledger Card */}
                  <LedgerSummaryCard ledger={msg.ledgerSummary} palette={palette} />

                  {/* Detected Order Slip Items Card */}
                  <SlipItemsCard
                    slipItems={msg.slipItems}
                    palette={palette}
                    addToCart={addToCart}
                    isLoggedIn={isLoggedIn}
                    openAuth={openAuth}
                  />

                  {/* Suggested Products mini-cards */}
                  {msg.suggestedProducts && msg.suggestedProducts.length > 0 && (
                    <div
                      style={{
                        width: '100%',
                        marginTop: '8px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '7px',
                      }}
                    >
                      <div style={{ fontSize: '11px', fontWeight: 600, color: palette.textMuted, display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Package size={12} />
                        {t('aiAssistant.matchingProducts', 'Matching Catalog Products:')}
                      </div>
                      {msg.suggestedProducts.map((prod) => {
                        const prodKey = prod._id || prod.name;
                        const qty = productQtys[prodKey] || 1;
                        return (
                          <ProductSuggestionCard
                            key={prodKey}
                            prod={prod}
                            palette={palette}
                            qty={qty}
                            onChangeQty={(nextQty) => setProductQtys((prev) => ({ ...prev, [prodKey]: nextQty }))}
                            onAdd={handleAddToCart}
                            isAdded={Boolean(addedItemIds[prod._id])}
                            addToCart={addToCart}
                            t={t}
                          />
                        );
                      })}
                    </div>
                  )}

                  {/* Dynamic Follow-Up Chips */}
                  {isLatestAssistant &&
                    msg.followUpSuggestions &&
                    msg.followUpSuggestions.length > 0 &&
                    !isLoading && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '7px' }}>
                        {msg.followUpSuggestions.map((fChip, fIdx) => (
                          <button
                            key={fIdx}
                            onClick={() => handleSendMessage(fChip)}
                            style={{
                              backgroundColor: palette.bgFollowChip,
                              border: `1px solid ${isDark ? '#0284c7' : '#bae6fd'}`,
                              borderRadius: '12px',
                              padding: '4px 9px',
                              fontSize: '11px',
                              fontWeight: 600,
                              color: isDark ? '#7dd3fc' : '#0369a1',
                              cursor: 'pointer',
                            }}
                          >
                            {fChip}
                          </button>
                        ))}
                      </div>
                    )}

                  <span style={{ fontSize: '10px', color: palette.textMuted, marginTop: '3px', padding: '0 4px' }}>
                    {formatTime(msg.timestamp)}
                  </span>
                </div>
              );
            })}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Suggestion Chips */}
          <div
            style={{
              padding: '6px 12px',
              backgroundColor: palette.bgFooter,
              borderTop: `1px solid ${palette.borderSoft}`,
              display: 'flex',
              gap: '6px',
              overflowX: 'auto',
              scrollbarWidth: 'none',
            }}
          >
            {quickChips.map((chip, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(chip)}
                disabled={isLoading}
                style={{
                  backgroundColor: palette.bgChip,
                  border: `1px solid ${palette.borderSoft}`,
                  borderRadius: '14px',
                  padding: '4px 10px',
                  fontSize: '11px',
                  color: palette.textSecondary,
                  cursor: isLoading ? 'not-allowed' : 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'background-color 0.2s',
                  flexShrink: 0,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = palette.bgChipHover;
                  e.currentTarget.style.color = palette.accentText;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = palette.bgChip;
                  e.currentTarget.style.color = palette.textSecondary;
                }}
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input Footer */}
          <div
            style={{
              padding: '10px 12px',
              backgroundColor: palette.bgFooter,
              borderTop: `1px solid ${palette.borderSoft}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            {uploadError && (
              <div style={{ fontSize: '11px', color: '#ef4444', padding: '0 2px' }}>
                {uploadError}
              </div>
            )}

            {attachedImage && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: palette.bgChip,
                  border: `1px solid ${palette.border}`,
                  borderRadius: '8px',
                  padding: '4px 8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <img
                    src={attachedImage.previewUrl}
                    alt="Medicine preview"
                    style={{ width: '30px', height: '30px', borderRadius: '6px', objectFit: 'cover' }}
                  />
                  <span style={{ fontSize: '11px', color: palette.textSecondary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {attachedImage.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: palette.textMuted, padding: '2px' }}
                  title="Remove photo"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-end' }}>
              {slipScannerEnabledByAdmin && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageSelect}
                    style={{ display: 'none' }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isLoading}
                    title={t('aiAssistant.uploadPhoto', 'Upload medicine photo')}
                    aria-label={t('aiAssistant.uploadPhoto', 'Upload medicine photo')}
                    style={{
                      backgroundColor: palette.bgChip,
                      color: palette.accentText,
                      border: `1px solid ${palette.border}`,
                      borderRadius: '10px',
                      width: '36px',
                      height: '38px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: isLoading ? 'not-allowed' : 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <Camera size={16} />
                  </button>
                </>
              )}

              {speechSupported && voiceEnabledByAdmin && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    disabled={isLoading}
                    title={isListening ? t('aiAssistant.stopVoice', 'Stop voice input') : `${t('aiAssistant.voiceInput', 'Voice input')} (${voiceLang.toUpperCase()})`}
                    aria-label={isListening ? t('aiAssistant.stopVoice', 'Stop voice input') : t('aiAssistant.voiceInput', 'Voice input')}
                    style={{
                      backgroundColor: isListening ? '#ef4444' : palette.bgChip,
                      color: isListening ? '#ffffff' : palette.accentText,
                      border: `1px solid ${isListening ? '#ef4444' : palette.border}`,
                      borderRadius: '10px',
                      width: '36px',
                      height: '38px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: isLoading ? 'not-allowed' : 'pointer',
                      flexShrink: 0,
                      transition: 'all 0.2s',
                    }}
                  >
                    {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                  </button>
                  <button
                    type="button"
                    onClick={cycleVoiceLang}
                    disabled={isLoading || isListening}
                    title={t('aiAssistant.switchVoiceLang', 'Switch voice recognition language (Auto / Gujarati / Hindi / English)')}
                    style={{
                      backgroundColor: palette.bgChip,
                      color: palette.textSecondary,
                      border: `1px solid ${palette.border}`,
                      borderRadius: '8px',
                      height: '38px',
                      padding: '0 6px',
                      fontSize: '10px',
                      fontWeight: 700,
                      cursor: isLoading || isListening ? 'not-allowed' : 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    {voiceLang === 'auto' ? 'AUTO' : voiceLang === 'gu' ? 'ગુજ' : voiceLang === 'hi' ? 'हिं' : 'EN'}
                  </button>
                </div>
              )}

              <textarea
                ref={inputRef}
                rows={1}
                className="no-uppercase ai-chat-input"
                data-no-uppercase="true"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isListening
                    ? 'Listening... speak now'
                    : t('aiAssistant.inputPlaceholder', 'Ask in any language (medicines, orders, ledger, cart)...')
                }
                disabled={isLoading}
                style={{
                  flex: 1,
                  padding: '9px 12px',
                  fontSize: '13px',
                  lineHeight: '1.4',
                  textTransform: 'none',
                  border: `1px solid ${palette.border}`,
                  borderRadius: '10px',
                  outline: 'none',
                  backgroundColor: palette.bgInput,
                  color: palette.textPrimary,
                  resize: 'none',
                  overflowY: 'auto',
                  maxHeight: '110px',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.2s',
                }}
                onFocus={(e) => (e.target.style.borderColor = '#0284c7')}
                onBlur={(e) => (e.target.style.borderColor = palette.border)}
              />

              {isLoading ? (
                <button
                  type="button"
                  onClick={handleStopGenerating}
                  title={t('aiAssistant.stopGenerating', 'Stop generating')}
                  aria-label={t('aiAssistant.stopGenerating', 'Stop generating')}
                  style={{
                    backgroundColor: '#ef4444',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    width: '38px',
                    height: '38px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <Square size={14} fill="#ffffff" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSendMessage()}
                  disabled={!inputMessage.trim() && !attachedImage}
                  aria-label={t('aiAssistant.sendMessage', 'Send Message')}
                  style={{
                    backgroundColor: inputMessage.trim() || attachedImage ? '#0c3d6c' : palette.border,
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    width: '38px',
                    height: '38px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: inputMessage.trim() || attachedImage ? 'pointer' : 'not-allowed',
                    transition: 'all 0.2s',
                    flexShrink: 0,
                  }}
                >
                  <Send size={16} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
              <Info size={10} style={{ color: palette.textMuted }} />
              <span style={{ fontSize: '10px', color: palette.textMuted }}>
                {t('aiAssistant.disclaimer', 'For licensed B2B wholesale enquiries. Not direct consumer medical advice.')}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
