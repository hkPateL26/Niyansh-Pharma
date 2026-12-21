/**
 * One-time idempotent repair script for order payment, ledger balance, and users.billingHold sync.
 *
 * Usage:
 *   node scripts/repairBillingSync.js --dry-run   (default — read-only report)
 *   node scripts/repairBillingSync.js --apply     (writes idempotent updates; zero deletes)
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const connectDB = require('../config/db');
const { getPool } = connectDB;
const Order = require('../models/Order');
const Ledger = require('../models/Ledger');
const User = require('../models/User');
const {
  round2,
  cleanMobile10,
  hasOverdueInvoices,
} = require('../utils/billingSync');

const isApply = process.argv.includes('--apply');

async function main() {
  console.log(`\n[repairBillingSync] Mode: ${isApply ? 'APPLY (writes enabled)' : 'DRY-RUN (read-only)'}`);
  await connectDB();

  const orders = (await Order.find({})) || [];
  const ledgers = (await Ledger.find({})) || [];
  const users = (await User.find({})) || [];

  const ledgerByMobile = new Map();
  for (const l of ledgers) {
    const key = cleanMobile10(l.retailerMobile);
    if (key && !ledgerByMobile.has(key)) {
      ledgerByMobile.set(key, l);
    }
  }

  const ordersToFix = [];
  const dirtyLedgers = new Map(); // ledger._id -> { ledger, changes: string[], addedPaidDelta: number }

  // 1. Orders marked Paid where paidAmount < grandTotal
  for (const o of orders) {
    const payStatus = String(o.paymentStatus || '').trim().toLowerCase();
    if (payStatus !== 'paid') continue;

    const grandTotal = round2(o.grandTotal || 0);
    const currentPaid = round2(o.paidAmount || 0);
    if (grandTotal > 0 && currentPaid < grandTotal) {
      ordersToFix.push({
        order: o,
        fromPaid: currentPaid,
        toPaid: grandTotal,
      });
    }

    // 2. Sync matching ledger invoice if still open / partial
    const mobKey = cleanMobile10(o.retailerMobile);
    const ledger = mobKey ? ledgerByMobile.get(mobKey) : null;
    if (!ledger || !Array.isArray(ledger.invoices)) continue;

    const inv = ledger.invoices.find((i) => i.invoiceNumber === o.orderNumber);
    if (!inv) continue;

    const invAmount = round2(Number(inv.amount) || grandTotal);
    const prevInvPaid = round2(Number(inv.paidAmount) || 0);
    const prevBal = round2(Number(inv.balance) || 0);
    if (inv.status !== 'Paid' || prevBal > 0 || prevInvPaid < invAmount) {
      const sumClearedForInv = (Array.isArray(ledger.payments) ? ledger.payments : [])
        .filter((p) => (p.status || 'Cleared') === 'Cleared' && p.invoiceNumber === inv.invoiceNumber)
        .reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0);
      const alreadyCountedPaid = Math.max(prevInvPaid, round2(sumClearedForInv));
      const paidDelta = Math.max(0, round2(invAmount - alreadyCountedPaid));

      if (!dirtyLedgers.has(String(ledger._id))) {
        dirtyLedgers.set(String(ledger._id), {
          ledger,
          changes: [],
          addedPaidDelta: 0,
          fixedInvNumbers: new Set(),
        });
      }
      const entry = dirtyLedgers.get(String(ledger._id));
      entry.changes.push(
        `Invoice ${inv.invoiceNumber}: status ${inv.status}->Paid, balance ${prevBal}->0, paid ${prevInvPaid}->${invAmount}`
      );
      entry.fixedInvNumbers.add(inv.invoiceNumber);
      entry.addedPaidDelta = round2(entry.addedPaidDelta + paidDelta);

      if (isApply) {
        inv.paidAmount = invAmount;
        inv.balance = 0;
        inv.status = 'Paid';
      }
    }
  }

  // Recompute totals for any touched ledger (and compute projected values in dry-run)
  const projectedLedgerState = new Map();
  for (const l of ledgers) {
    const key = cleanMobile10(l.retailerMobile);
    const entry = dirtyLedgers.get(String(l._id));
    const invoices = Array.isArray(l.invoices) ? l.invoices : [];

    let projOutstanding = round2(Math.max(0, Number(l.outstandingBalance) || 0));
    let projTotalPaid = round2(Number(l.totalPaid) || 0);
    let projHold = Boolean(l.isBillingHold);
    let projOverdue = hasOverdueInvoices(invoices, l.creditDays);

    if (entry) {
      // Build projected invoices for dry-run accuracy
      const projInvoices = invoices.map((i) =>
        !isApply && entry.fixedInvNumbers.has(i.invoiceNumber)
          ? { ...i, status: 'Paid', balance: 0, paidAmount: round2(Number(i.amount) || 0) }
          : i
      );
      projOutstanding = round2(
        Math.max(0, projInvoices.reduce((sum, i) => sum + Math.max(0, Number(i.balance) || 0), 0))
      );
      projTotalPaid = round2(projTotalPaid + entry.addedPaidDelta);
      projOverdue = hasOverdueInvoices(projInvoices, l.creditDays);
      if (projOutstanding <= 0 && !projOverdue && projHold) {
        projHold = false;
        entry.changes.push('isBillingHold true->false');
      }
      entry.projOutstanding = projOutstanding;
      entry.projTotalPaid = projTotalPaid;
      entry.projHold = projHold;
    }

    if (key) {
      projectedLedgerState.set(key, {
        isBillingHold: projHold,
        outstandingBalance: projOutstanding,
        hasOverdue: projOverdue,
        shopName: l.shopName || '',
      });
    }
  }

  // 3. Users with billingHold truthy whose matching ledger has no hold and zero overdue/outstanding
  const usersToRelease = [];
  for (const u of users) {
    const role = String(u.role || '').toLowerCase();
    if (role === 'admin' || role === 'superadmin') continue;
    if (!u.billingHold) continue;

    const mobKey = cleanMobile10(u.phone);
    const ledgerState = mobKey ? projectedLedgerState.get(mobKey) : null;
    if (!ledgerState) continue;
    if (!ledgerState.isBillingHold && ledgerState.outstandingBalance <= 0 && !ledgerState.hasOverdue) {
      usersToRelease.push({
        user: u,
        mobile: mobKey,
        shopName: u.companyName || u.shopName || ledgerState.shopName || '',
      });
    }
  }

  // Print structured report (zero secrets, zero PII beyond order numbers/IDs/mobile mask)
  console.log(`\n1) Paid orders with paidAmount < grandTotal: ${ordersToFix.length}`);
  for (const item of ordersToFix) {
    console.log(`   - ${item.order.orderNumber} (_id=${item.order._id}): paidAmount ${item.fromPaid} -> ${item.toPaid}`);
  }

  console.log(`\n2) Ledgers needing invoice/balance sync: ${dirtyLedgers.size}`);
  for (const [id, entry] of dirtyLedgers.entries()) {
    const mob = cleanMobile10(entry.ledger.retailerMobile);
    const masked = mob ? `******${mob.slice(-4)}` : 'unknown';
    console.log(
      `   - Ledger ${id} (${entry.ledger.shopName || 'Shop'}, ${masked}): outstanding ${round2(entry.ledger.outstandingBalance || 0)} -> ${entry.projOutstanding}, totalPaid ${round2(entry.ledger.totalPaid || 0)} -> ${entry.projTotalPaid}`
    );
    for (const ch of entry.changes) {
      console.log(`       • ${ch}`);
    }
  }

  console.log(`\n3) Users to release billingHold (1 -> 0): ${usersToRelease.length}`);
  for (const item of usersToRelease) {
    const masked = item.mobile ? `******${item.mobile.slice(-4)}` : 'unknown';
    console.log(`   - User _id=${item.user._id} (${item.shopName}, ${masked}): billingHold 1 -> 0`);
  }

  if (isApply) {
    console.log('\nApplying updates...');
    for (const item of ordersToFix) {
      item.order.paidAmount = item.toPaid;
      await item.order.save();
    }
    for (const entry of dirtyLedgers.values()) {
      entry.ledger.outstandingBalance = entry.projOutstanding;
      entry.ledger.totalPaid = entry.projTotalPaid;
      if (!entry.projHold) {
        entry.ledger.isBillingHold = false;
        entry.ledger.holdReason = '';
      }
      await entry.ledger.save();
    }
    for (const item of usersToRelease) {
      await User.findByIdAndUpdate(item.user._id, {
        billingHold: 0,
        billingHoldReason: '',
      });
    }
    console.log(
      `Done. Updated ${ordersToFix.length} order(s), ${dirtyLedgers.size} ledger(s), ${usersToRelease.length} user(s).`
    );
  } else {
    console.log('\nDry-run complete. No database records were modified.');
  }
}

main()
  .catch((err) => {
    const detail =
      err?.message ||
      err?.code ||
      (Array.isArray(err?.errors) ? err.errors.map((e) => e?.code || e?.message).filter(Boolean).join(', ') : '') ||
      String(err);
    console.error('[repairBillingSync] Error:', detail);
    if (err?.code === 'ECONNREFUSED' || detail.includes('ECONNREFUSED')) {
      console.error('[repairBillingSync] Hint: MySQL is not reachable from this machine. Run this script on the server where MySQL runs.');
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      const pool = getPool();
      if (pool && typeof pool.end === 'function') {
        await pool.end();
      }
    } catch {
      // ignore close errors
    }
  });
