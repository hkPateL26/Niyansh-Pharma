import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import { TrendingUp, PieChart } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { getIntlLocale } from '../utils/formatters';

const formatCompactINR = (val) => {
  const num = Number(val) || 0;
  if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(1)}k`;
  return `₹${Math.round(num)}`;
};

export default function RetailerAnalyticsPanel({ orders = [], ledger = {} }) {
  const { isDark } = useTheme();
  const { t, language, formatCurrency } = useLanguage();
  const intlLocale = getIntlLocale(language);

  // Build 6-month order spend trend from actual orders
  const monthlyData = useMemo(() => {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString(intlLocale, { month: 'short' });
      months.push({ key, label, amount: 0, count: 0 });
    }

    const monthMap = new Map(months.map((m) => [m.key, m]));
    const safeOrders = Array.isArray(orders) ? orders : [];
    safeOrders.forEach((order) => {
      if (!order || typeof order !== 'object') return;
      if (String(order.orderStatus || '').toLowerCase() === 'cancelled') return;
      const rawDate = order.createdAt || order.orderDate || order.date;
      if (!rawDate) return;
      const d = new Date(rawDate);
      if (Number.isNaN(d.getTime())) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthMap.get(key);
      if (bucket) {
        bucket.amount += Number(order.totalAmount || order.grandTotal || order.subtotal || 0);
        bucket.count += 1;
      }
    });

    return months;
  }, [orders, intlLocale]);

  // Build Invoice / Credit Utilization breakdown
  const creditSummaryData = useMemo(() => {
    const outstanding = Math.max(0, Number(ledger?.outstandingBalance) || 0);
    const creditLimit = Math.max(1, Number(ledger?.creditLimit) || 100000);
    const available = Math.max(0, creditLimit - outstanding);
    const safePayments = Array.isArray(ledger?.payments) ? ledger.payments : [];
    const totalPaid = safePayments.reduce((sum, p) => {
      const st = String(p?.status || 'Cleared');
      if (st === 'Cleared' || st === 'Paid') {
        return sum + (Number(p?.amount) || 0);
      }
      return sum;
    }, 0);

    return [
      { name: t('analytics.availableCredit', 'Available Credit'), value: available },
      { name: t('analytics.outstandingDue', 'Outstanding Due'), value: outstanding },
      { name: t('analytics.totalSettled', 'Total Settled'), value: totalPaid }
    ];
  }, [ledger, t]);

  const hasOrders = monthlyData.some((m) => m.amount > 0 || m.count > 0);
  const gridColor = isDark ? '#243049' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';
  const tooltipBg = isDark ? '#162032' : '#ffffff';
  const tooltipBorder = isDark ? '#334155' : '#e2e8f0';

  return (
    <div className="np-analytics-grid">
      {/* Left Card: 6-Month Wholesale Purchase Trend */}
      <div className="np-analytics-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              backgroundColor: isDark ? 'rgba(56, 189, 248, 0.14)' : '#eff6ff',
              color: isDark ? '#38bdf8' : '#0c3d6c',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <TrendingUp size={16} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: '800', color: 'var(--text-dark)' }}>
                {t('analytics.spendTitle', '6-Month Wholesale Spend')}
              </h3>
              <span style={{ fontSize: '0.73rem', color: 'var(--text-light)' }}>
                {hasOrders
                  ? t('analytics.spendSubHasOrders', 'Order volume trend across recent months')
                  : t('analytics.spendSubEmpty', 'Trend updates automatically as you place orders')}
              </span>
            </div>
          </div>
        </div>

        <div style={{ width: '100%', height: '210px', minWidth: 0 }}>
          <ResponsiveContainer width="100%" height={210} minWidth={0}>
            <AreaChart data={monthlyData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="npSpendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={isDark ? '#38bdf8' : '#0c3d6c'} stopOpacity={0.32} />
                  <stop offset="95%" stopColor={isDark ? '#38bdf8' : '#0c3d6c'} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={formatCompactINR} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(val) => [formatCurrency(val, { minimumFractionDigits: 0, maximumFractionDigits: 0 }), t('analytics.orderValueLabel', 'Order Value')]}
                contentStyle={{
                  backgroundColor: tooltipBg,
                  border: `1px solid ${tooltipBorder}`,
                  borderRadius: '10px',
                  fontSize: '0.8rem',
                  color: 'var(--text-dark)'
                }}
                itemStyle={{ color: isDark ? '#f8fafc' : '#0f172a' }}
                labelStyle={{ color: isDark ? '#cbd5e1' : '#475569', fontWeight: 700 }}
              />
              <Area
                type="monotone"
                dataKey="amount"
                stroke={isDark ? '#38bdf8' : '#0a365c'}
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#npSpendGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Right Card: Credit & Ledger Snapshot */}
      <div className="np-analytics-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '9px',
            backgroundColor: isDark ? 'rgba(52, 211, 153, 0.14)' : '#ecfdf5',
            color: isDark ? '#34d399' : '#059669',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <PieChart size={16} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: '800', color: 'var(--text-dark)' }}>
              {t('analytics.creditMixTitle', 'Credit & Settlement Mix')}
            </h3>
            <span style={{ fontSize: '0.73rem', color: 'var(--text-light)' }}>
              {t('analytics.creditMixSub', 'Available credit vs dues & payments')}
            </span>
          </div>
        </div>

        <div style={{ width: '100%', height: '210px', minWidth: 0 }}>
          <ResponsiveContainer width="100%" height={210} minWidth={0}>
            <BarChart data={creditSummaryData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey="name" tick={{ fill: tickColor, fontSize: 10.5 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={formatCompactINR} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(val) => [formatCurrency(val, { minimumFractionDigits: 0, maximumFractionDigits: 0 }), t('analytics.amountLabel', 'Amount')]}
                contentStyle={{
                  backgroundColor: tooltipBg,
                  border: `1px solid ${tooltipBorder}`,
                  borderRadius: '10px',
                  fontSize: '0.8rem',
                  color: 'var(--text-dark)'
                }}
                itemStyle={{ color: isDark ? '#f8fafc' : '#0f172a' }}
                labelStyle={{ color: isDark ? '#cbd5e1' : '#475569', fontWeight: 700 }}
              />
              <Bar dataKey="value" fill={isDark ? '#2dd4bf' : '#0f766e'} radius={[6, 6, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
