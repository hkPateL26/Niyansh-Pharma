const Order = require('../models/Order');
const Ledger = require('../models/Ledger');
const Product = require('../models/Product');
const Enquiry = require('../models/Enquiry');
const { getOverdueSummary, round2 } = require('./billingSync');
const { detectPromptInjection } = require('./pharmaKnowledgeBase');
const {
  searchCatalogAndContext,
  sanitizeProductForAI,
} = require('./aiCatalogEngine');

const CALLBACK_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const CALLBACK_COOLDOWN_MS = 60 * 1000; // 1 minute min gap between submissions
const callbackIpStore = new Map();
const callbackPhoneStore = new Map();
const callbackUserStore = new Map();
const callbackMsgHashes = new Map();

function pruneCooldownMap(store, now, windowMs = CALLBACK_WINDOW_MS) {
  if (store.size <= 1000) return;
  for (const [k, list] of store.entries()) {
    const fresh = list.filter((ts) => now - ts < windowMs);
    if (fresh.length === 0) store.delete(k);
    else store.set(k, fresh);
  }
}

function checkAndRecordLimit(store, key, now, { maxCount, windowMs, cooldownMs }) {
  if (!key) return { allowed: true };
  const recent = (store.get(key) || []).filter((ts) => now - ts < windowMs);
  if (cooldownMs > 0 && recent.length > 0 && now - recent[recent.length - 1] < cooldownMs) {
    return { allowed: false, reason: 'Please wait at least a minute before submitting another callback request.' };
  }
  if (recent.length >= maxCount) {
    return { allowed: false, reason: 'Too many callback requests submitted recently. Please call our desk directly or try again later.' };
  }
  recent.push(now);
  store.set(key, recent);
  pruneCooldownMap(store, now, windowMs);
  return { allowed: true };
}

function isValidIndianMobile10(phone) {
  return /^[6-9]\d{9}$/.test(String(phone || ''));
}

const PRODUCT_FIELDS =
  'name brand company manufacturer category subCategory sku form packing composition price mrp inStock stockQuantity scheme batchNumber expiryDate minReorderQty unitsPerBox qualitySpecs salesGst gstRate hsnCode description imageUrl images isOurProduct';

const escapeRegex = (str) =>
  (str || '').toString().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const cleanPhone10 = (val) => {
  const digits = String(val || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.slice(-10);
};

/**
 * Gemini REST API functionDeclarations for live Niyansh Pharma B2B actions.
 */
const GEMINI_FUNCTION_DECLARATIONS = [
  {
    name: 'search_catalog',
    description:
      'Search Niyansh Pharma live product catalog by medicine name, salt/composition, manufacturer/company, dosage form, or active trade scheme.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Medicine name, generic salt, manufacturer, or symptom keyword.',
        },
        onlyInStock: {
          type: 'BOOLEAN',
          description: 'Filter to only currently in-stock products when true.',
        },
        onlyWithScheme: {
          type: 'BOOLEAN',
          description: 'Filter to only products with active trade schemes (e.g., 10+1) when true.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_my_orders',
    description:
      'Retrieve recent wholesale orders or check a specific order status/tracking for the currently logged-in chemist. Never use for unauthenticated guests.',
    parameters: {
      type: 'OBJECT',
      properties: {
        orderNumber: {
          type: 'STRING',
          description: 'Optional order number (e.g., NP-2026-001) to look up a specific order.',
        },
        limit: {
          type: 'INTEGER',
          description: 'Max number of recent orders to return (default 5, max 8).',
        },
      },
    },
  },
  {
    name: 'get_my_ledger',
    description:
      'Retrieve the outstanding balance, credit limit, total billed/paid, and pending invoices for the currently logged-in chemist.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'add_to_cart_intent',
    description:
      'Find a specific in-stock medicine in the catalog and queue it to be added to the chemist enquiry/order cart with a requested box quantity.',
    parameters: {
      type: 'OBJECT',
      properties: {
        productQuery: {
          type: 'STRING',
          description: 'Exact or partial medicine name/brand to add to cart.',
        },
        quantity: {
          type: 'INTEGER',
          description: 'Number of boxes/units to add (default 1, minimum 1).',
        },
      },
      required: ['productQuery'],
    },
  },
  {
    name: 'create_callback_enquiry',
    description:
      'Submit a callback or wholesale quote request to the Niyansh Pharma team when the user explicitly asks for a callback or quote and a valid 10-digit phone is available.',
    parameters: {
      type: 'OBJECT',
      properties: {
        name: {
          type: 'STRING',
          description: 'Contact person or medical store name.',
        },
        phone: {
          type: 'STRING',
          description: '10-digit Indian mobile number.',
        },
        message: {
          type: 'STRING',
          description: 'Summary of products, quote, or assistance requested.',
        },
      },
      required: ['message'],
    },
  },
];

/**
 * Lightweight deterministic detector for order, ledger, and cart-action queries.
 */
function detectAccountOrCartQuery(query) {
  const q = (query || '').toLowerCase();
  const isOrderQuery =
    /\b(my order|my orders|order status|status of (?:my )?order|track(?:ing)?|where(?:'s| is) my order|dispatch(?:ed)?|bilty|last order|recent order|order history|order number|np-(?:ord-)?\d+)\b/i.test(
      q
    ) ||
    /(mara|maro|meri|mera)\s+order/i.test(q);

  const isLedgerQuery =
    /\b(ledger|outstanding|how much (?:do )?i owe|what (?:do )?i owe|pending (?:balance|payment|amount|bill|bills)|credit limit|available credit|credit available|due amount|my dues?|amount due|payment due|overdue|payable|unpaid|khata|baki|udhar|statement|invoice|invoices|my balance|account balance|billing hold|on hold)\b/i.test(
      q
    ) ||
    /\bdue\b/i.test(q) && !/\bdue to\b/i.test(q) ||
    /\bbalance\b/i.test(q) && !/\b(body|electrolyte|water|hormone|pH|gut|diet)\s+balance\b/i.test(q) ||
    /(maru|mara|meri|mera)\s+(payment|baki|khata|balance|bill|hisaab|hisab)/i.test(q);

  const isCartAction =
    /\b(add to cart|add in cart|put in cart|cart ma|cart me|order cart)\b/i.test(q) ||
    (/\b(add|put)\b/i.test(q) && /\b(cart|box|boxes|strip|strips|bottle|bottles|pack|packs|\d+)\b/i.test(q)) ||
    /\badd\s+\d+\s+[a-z]/i.test(q);

  return {
    isOrderQuery,
    isLedgerQuery,
    isCartAction,
    isAny: isOrderQuery || isLedgerQuery || isCartAction,
  };
}

/**
 * Format a MySQL Order document into a safe summary for AI context and UI cards.
 */
function formatOrderSummary(order) {
  const tracking =
    order.dispatchDetails?.trackingId ||
    order.trackingId ||
    order.lrNumber ||
    order.dispatchDetails?.biltyNo ||
    '';
  const items = Array.isArray(order.items) ? order.items : [];
  return {
    _id: String(order._id),
    orderNumber: order.orderNumber,
    orderStatus: order.orderStatus || order.status || 'Booked',
    paymentStatus: order.paymentStatus || 'Pending',
    grandTotal: Number(order.grandTotal ?? order.totalAmount ?? 0),
    itemsCount: items.length,
    topItems: items.slice(0, 3).map((it) => `${it.productName || it.name || 'Item'} x${it.boxes || it.quantity || 1}`),
    trackingId: tracking,
    dispatchMode: order.dispatchDetails?.mode || '',
    courierOrTransport:
      order.courierName ||
      order.dispatchDetails?.courierName ||
      order.dispatchDetails?.transportName ||
      order.dispatchDetails?.personName ||
      '',
    createdAt: order.createdAt,
  };
}

/**
 * Execute a named AI agent tool safely with strict user scoping on MySQL models.
 */
async function executeAgentTool({ name, args = {}, user = null, isAuthorised = false, history = [], clientIp = '' }) {
  const sideEffects = {
    suggestedProducts: [],
    cartActions: [],
    orderSummaries: [],
    ledgerSummary: null,
  };

  if (name === 'search_catalog') {
    const searchQuery = String(args.query || '').trim();
    if (!searchQuery) {
      return { result: { error: 'Empty search query' }, sideEffects };
    }

    const catalogData = await searchCatalogAndContext({
      query: searchQuery,
      history,
      isAuthorised,
    });

    let products = catalogData.products || [];
    if (args.onlyInStock) {
      products = products.filter((p) => p.inStock);
    }
    if (args.onlyWithScheme) {
      products = products.filter((p) => Boolean(p.scheme));
    }

    sideEffects.suggestedProducts = products.slice(0, 6);
    return {
      result: {
        count: products.length,
        products: products.slice(0, 8),
        notes: catalogData.searchNotes || [],
      },
      sideEffects,
    };
  }

  if (name === 'get_my_orders') {
    if (!user) {
      return {
        result: {
          requiresLogin: true,
          message: 'User is not logged in. Ask them to log in to view live order status and tracking.',
        },
        sideEffects,
      };
    }

    const isAdmin = user.role === 'admin' || user.role === 'superadmin';
    const userPhone = cleanPhone10(user.phone);
    const filter = {};

    if (!isAdmin) {
      const orConditions = [{ user: String(user._id) }, { userId: String(user._id) }];
      if (userPhone) {
        orConditions.push({ retailerMobile: userPhone });
      }
      filter.$or = orConditions;
    }

    if (args.orderNumber) {
      const escOrder = escapeRegex(String(args.orderNumber).trim());
      filter.orderNumber = { $regex: escOrder, $options: 'i' };
    }

    const limit = Math.min(Math.max(parseInt(args.limit, 10) || 5, 1), 8);
    const orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const summaries = (orders || []).map(formatOrderSummary);
    sideEffects.orderSummaries = summaries;

    return {
      result: {
        found: summaries.length,
        orders: summaries,
      },
      sideEffects,
    };
  }

  if (name === 'get_my_ledger') {
    if (!user) {
      return {
        result: {
          requiresLogin: true,
          message: 'User is not logged in. Ask them to log in to check their ledger and outstanding balance.',
        },
        sideEffects,
      };
    }

    const userPhone = cleanPhone10(user.phone);
    const orConditions = [{ userId: String(user._id) }];
    if (userPhone) orConditions.push({ retailerMobile: userPhone });

    const ledger = await Ledger.findOne({ $or: orConditions }).lean();
    if (!ledger) {
      return {
        result: {
          found: false,
          message: 'No ledger statement is currently recorded for your registered account (balance ₹0).',
        },
        sideEffects,
      };
    }

    const pendingInvoices = (Array.isArray(ledger.invoices) ? ledger.invoices : [])
      .filter((inv) => inv.status !== 'Paid' && Number(inv.balance || 0) > 0)
      .slice(0, 5)
      .map((inv) => ({
        invoiceNumber: inv.invoiceNumber,
        balance: Number(inv.balance || 0),
        status: inv.status,
        dueDate: inv.dueDate || null,
      }));

    const creditDays = Number(ledger.creditDays || user.creditDays || 21);
    const overdue = getOverdueSummary(ledger.invoices, creditDays);
    const outstandingBalance = round2(ledger.outstandingBalance || 0);
    const isManualHold = Boolean(ledger.isManualHold);
    const hasDuesOrOverdue = outstandingBalance > 0 || overdue.overdueCount > 0;
    const isBillingHold =
      !hasDuesOrOverdue && !isManualHold
        ? false
        : Boolean(ledger.isBillingHold || ledger.billingHold || user.billingHold || overdue.overdueCount > 0 || isManualHold);
    const holdReason = !isBillingHold
      ? ''
      : String(
          ledger.holdReason ||
            ledger.billingHoldReason ||
            user.billingHoldReason ||
            (overdue.overdueCount > 0 ? `${overdue.overdueCount} overdue invoice(s)` : '')
        ).trim();

    const summary = {
      shopName: ledger.shopName || user.companyName || user.name || 'Chemist Account',
      retailerMobile: ledger.retailerMobile || userPhone,
      totalBilled: round2(ledger.totalBilled || 0),
      totalPaid: round2(ledger.totalPaid || 0),
      outstandingBalance,
      creditLimit: round2(ledger.creditLimit || 0),
      creditDays,
      overdueCount: overdue.overdueCount,
      overdueAmount: overdue.overdueAmount,
      isBillingHold,
      isManualHold,
      holdReason,
      pendingInvoices,
    };

    sideEffects.ledgerSummary = summary;
    return {
      result: { found: true, ledger: summary },
      sideEffects,
    };
  }

  if (name === 'add_to_cart_intent') {
    const productQuery = String(args.productQuery || '').trim();
    const quantity = Math.min(Math.max(parseInt(args.quantity, 10) || 1, 1), 500);

    if (!productQuery) {
      return { result: { added: false, message: 'No product name specified.' }, sideEffects };
    }

    const esc = escapeRegex(productQuery);
    const matches = await Product.find({
      isActive: { $ne: false },
      $or: [
        { name: { $regex: esc, $options: 'i' } },
        { brand: { $regex: esc, $options: 'i' } },
        { composition: { $regex: esc, $options: 'i' } },
      ],
    })
      .sort({ inStock: -1, featured: -1 })
      .limit(5)
      .select(PRODUCT_FIELDS)
      .lean();

    if (!matches || matches.length === 0) {
      const fallbackSearch = await searchCatalogAndContext({
        query: productQuery,
        history,
        isAuthorised,
      });
      if (fallbackSearch.products.length > 0) {
        sideEffects.suggestedProducts = fallbackSearch.products.slice(0, 4);
      }
      return {
        result: {
          added: false,
          message: `No exact product matching "${productQuery}" was found in live stock.`,
          alternatives: fallbackSearch.products.slice(0, 3),
        },
        sideEffects,
      };
    }

    const sanitizedList = matches.map((p) => sanitizeProductForAI(p, isAuthorised));
    sideEffects.suggestedProducts = sanitizedList;

    const topProduct = sanitizedList.find((p) => p.inStock) || sanitizedList[0];
    if (!topProduct.inStock) {
      return {
        result: {
          added: false,
          message: `${topProduct.name} is currently out of stock.`,
          product: topProduct,
        },
        sideEffects,
      };
    }

    if (!user) {
      return {
        result: {
          requiresLogin: true,
          added: false,
          message: `Found ${topProduct.name}, but the visitor must log in as a chemist to add items to the wholesale cart.`,
          product: topProduct,
        },
        sideEffects,
      };
    }

    if (!isAuthorised) {
      return {
        result: {
          requiresApproval: true,
          added: false,
          message: `Found ${topProduct.name}, but your chemist account is pending wholesale approval. Please wait for admin approval or contact our Rajkot desk.`,
          product: topProduct,
        },
        sideEffects,
      };
    }

    const minQty = Number(topProduct.minReorderQty) > 1 ? Number(topProduct.minReorderQty) : 1;
    let finalQty = Math.max(quantity, minQty);
    let qtyNote = '';
    if (finalQty > quantity) {
      qtyNote = ` (adjusted to minimum order quantity ${minQty})`;
    }
    if (topProduct.stockQuantity !== null && finalQty > topProduct.stockQuantity) {
      if (topProduct.stockQuantity <= 0) {
        return {
          result: {
            added: false,
            message: `${topProduct.name} currently has 0 stock available.`,
            product: topProduct,
          },
          sideEffects,
        };
      }
      finalQty = topProduct.stockQuantity;
      qtyNote = ` (capped to available live stock of ${topProduct.stockQuantity})`;
    }

    sideEffects.cartActions.push({
      product: topProduct,
      quantity: finalQty,
    });

    return {
      result: {
        added: true,
        quantity: finalQty,
        product: topProduct,
        message: `Queued ${finalQty} box(es) of ${topProduct.name} to be added to the user's cart${qtyNote}.`,
      },
      sideEffects,
    };
  }

  if (name === 'create_callback_enquiry') {
    const contactName = String(args.name || user?.companyName || user?.name || '').trim();
    const contactPhone = cleanPhone10(args.phone || user?.phone || '');
    const enquiryMsg = String(args.message || '').trim();

    if (!contactName || !isValidIndianMobile10(contactPhone)) {
      return {
        result: {
          created: false,
          needsDetails: true,
          message:
            'To submit a callback enquiry, ask the user for their Name/Store Name and a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).',
        },
        sideEffects,
      };
    }

    if (!enquiryMsg || enquiryMsg.length < 5) {
      return {
        result: { created: false, message: 'Please provide a brief enquiry message (at least 5 characters).' },
        sideEffects,
      };
    }

    // Block prompt-injection payloads or URL-heavy spam bursts
    const urlMatches = enquiryMsg.match(/https?:\/\/|www\./gi) || [];
    if (detectPromptInjection(enquiryMsg) || detectPromptInjection(contactName) || urlMatches.length > 2) {
      return {
        result: {
          created: false,
          blocked: true,
          message: 'Unable to submit this enquiry automatically. Please contact our Rajkot wholesale desk directly.',
        },
        sideEffects,
      };
    }

    const now = Date.now();
    const safeIp = String(clientIp || '').trim();
    if (user?._id) {
      const userCheck = checkAndRecordLimit(callbackUserStore, String(user._id), now, {
        maxCount: 3,
        windowMs: 15 * 60 * 1000,
        cooldownMs: CALLBACK_COOLDOWN_MS,
      });
      if (!userCheck.allowed) {
        return { result: { created: false, rateLimited: true, message: userCheck.reason }, sideEffects };
      }
    } else {
      // Unauthenticated guests: strict per-IP and per-phone cooldowns
      const ipCheck = checkAndRecordLimit(callbackIpStore, safeIp || 'unknown', now, {
        maxCount: 2,
        windowMs: CALLBACK_WINDOW_MS,
        cooldownMs: CALLBACK_COOLDOWN_MS,
      });
      if (!ipCheck.allowed) {
        return { result: { created: false, rateLimited: true, message: ipCheck.reason }, sideEffects };
      }
    }

    const phoneCheck = checkAndRecordLimit(callbackPhoneStore, contactPhone, now, {
      maxCount: 2,
      windowMs: CALLBACK_WINDOW_MS,
      cooldownMs: 5 * 60 * 1000,
    });
    if (!phoneCheck.allowed) {
      return {
        result: {
          created: false,
          rateLimited: true,
          message: 'A callback request for this mobile number was recently received. Our team will contact you shortly.',
        },
        sideEffects,
      };
    }

    const msgKey = `${contactPhone}:${enquiryMsg.toLowerCase().replace(/\s+/g, ' ').slice(0, 120)}`;
    const dupCheck = checkAndRecordLimit(callbackMsgHashes, msgKey, now, {
      maxCount: 1,
      windowMs: 15 * 60 * 1000,
      cooldownMs: 15 * 60 * 1000,
    });
    if (!dupCheck.allowed) {
      return {
        result: {
          created: false,
          duplicate: true,
          message: 'This callback request has already been logged. Our team will contact you shortly.',
        },
        sideEffects,
      };
    }

    const created = await Enquiry.create({
      type: 'General Enquiry',
      user: user?._id ? String(user._id) : undefined,
      name: contactName.slice(0, 120),
      phone: contactPhone,
      email: user?.email || '',
      message: `[Niyanshu AI] ${enquiryMsg.slice(0, 1000)}`,
      status: 'Pending',
    });

    return {
      result: {
        created: true,
        enquiryId: String(created._id),
        name: contactName,
        phone: contactPhone,
        message: 'Callback enquiry saved successfully. Our Rajkot wholesale desk will contact you shortly.',
      },
      sideEffects,
    };
  }

  return { result: { error: `Unknown tool: ${name}` }, sideEffects };
}

/**
 * Extract product name and quantity for offline / fallback cart intents.
 */
function parseCartRequestText(query) {
  const q = String(query || '').trim();
  const qtyRegex = /\b(\d{1,3})\s*(?:box|boxes|pcs|pack|packs|strip|strips|bottle|bottles|qty|x)\b/i;
  const qtyMatch = q.match(qtyRegex);
  const quantity = qtyMatch ? Math.min(Math.max(parseInt(qtyMatch[1], 10) || 1, 1), 500) : 1;

  const withoutQty = qtyMatch ? q.replace(qtyMatch[0], ' ') : q;
  const cleaned = withoutQty
    .replace(/\b(add|put|please|pls|to|in|into|of|for|my|the|cart|order|na|nu|ne|ma|maa|me|ka|ke|ki|karo|kar|de|box|boxes|strip|strips|bottle|bottles|pack|packs|pcs)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return { productQuery: cleaned || q, quantity };
}

/**
 * Format deterministic fallback replies when Gemini is unavailable for order/ledger/cart tools.
 */
function formatDeterministicToolReply({ accountIntent, toolOutput, isAuthorised, detectedLang = 'en' }) {
  const isGu = detectedLang === 'gu';
  const isGujlish = detectedLang === 'gu-en';
  const isHi = detectedLang === 'hi' || detectedLang === 'hi-en';

  if (accountIntent.isOrderQuery) {
    if (toolOutput.result?.requiresLogin) {
      if (isGu) return 'તમારા લાઇવ ઓર્ડર અને ટ્રેકિંગ જોવા માટે કૃપા કરીને તમારા રજિસ્ટર્ડ કેમિસ્ટ એકાઉન્ટથી **લૉગિન** કરો.';
      if (isGujlish) return 'Tamara live orders ane tracking jova mate please tamara chemist account thi **login** karo.';
      if (isHi) return 'Apne live orders aur tracking dekhne ke liye kripya apne chemist account se **login** karein.';
      return 'Please **sign in** with your registered chemist account to view your live order status, dispatch mode, and tracking details.';
    }
    const orders = toolOutput.sideEffects?.orderSummaries || [];
    if (orders.length === 0) {
      if (isGu) return 'તમારા એકાઉન્ટમાં હજુ સુધી કોઈ ઓર્ડર મળ્યો નથી. ઓર્ડર કરવા માટે **Products** કેટલોગ જુઓ.';
      if (isGujlish) return 'Tamara account ma haju sudhi koi order malyo nathi. Order karva mate **Products** catalog check karo!';
      if (isHi) return 'Aapke account me abhi tak koi order nahi mila hai. Order karne ke liye **Products** catalog dekhein!';
      return 'No recent wholesale orders were found under your account yet. Browse our **Products** catalog to place your first order!';
    }
    const lines = orders.map(
      (o) =>
        `• **${o.orderNumber}** — **${o.orderStatus}** | Payment: ${o.paymentStatus} | Total: **₹${o.grandTotal.toLocaleString('en-IN')}**${
          o.trackingId ? ` | Tracking: \`${o.trackingId}\`` : ''
        }`
    );
    const hdr = isGu
      ? 'તમારા તાજેતરના **Niyansh Pharma** ઓર્ડર્સ:'
      : isGujlish
      ? 'Tamara recent **Niyansh Pharma** orders:'
      : isHi
      ? 'Aapke recent **Niyansh Pharma** orders:'
      : 'Here are your recent **Niyansh Pharma** orders:';
    return `${hdr}\n\n${lines.join('\n')}`;
  }

  if (accountIntent.isLedgerQuery) {
    if (toolOutput.result?.requiresLogin) {
      if (isGu) return 'તમારું લાઇવ લેજર અને બાકી બેલેન્સ જોવા માટે કૃપા કરીને કેમિસ્ટ એકાઉન્ટમાં **લૉગિન** કરો.';
      if (isGujlish) return 'Tamaru live ledger ane pending balance check karva mate please chemist account ma **login** karo.';
      if (isHi) return 'Apna live ledger aur pending balance check karne ke liye kripya chemist account me **login** karein.';
      return 'Please **sign in** to your approved chemist account to check your live outstanding balance and credit ledger.';
    }
    const ledger = toolOutput.sideEffects?.ledgerSummary;
    if (!ledger) {
      return toolOutput.result?.message || 'No pending ledger balance found for your account.';
    }
    const title = isGu
      ? `**${ledger.shopName}** નું લાઇવ લેજર:`
      : isGujlish
      ? `**${ledger.shopName}** nu live ledger summary:`
      : isHi
      ? `**${ledger.shopName}** ka live ledger summary:`
      : `Here is the live ledger summary for **${ledger.shopName}**:`;
    return [
      title,
      `• **Outstanding Balance:** ₹${ledger.outstandingBalance.toLocaleString('en-IN')}`,
      `• **Total Billed:** ₹${ledger.totalBilled.toLocaleString('en-IN')}`,
      `• **Total Paid:** ₹${ledger.totalPaid.toLocaleString('en-IN')}`,
      ledger.creditLimit > 0 ? `• **Credit Limit:** ₹${ledger.creditLimit.toLocaleString('en-IN')}` : null,
      ledger.isBillingHold ? `• **Billing Status:** On Hold${ledger.holdReason ? ` (${ledger.holdReason})` : ''}` : `• **Billing Status:** Active`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (accountIntent.isCartAction) {
    if (toolOutput.result?.requiresLogin) {
      return `I found **${toolOutput.result?.product?.name || 'that product'}**, please **log in** as a chemist to add items to your wholesale cart.`;
    }
    if (toolOutput.result?.added) {
      const p = toolOutput.result.product;
      if (isGu) return `તમારા કાર્ટમાં **${p.name}** ના **${toolOutput.result.quantity} બોક્સ** ઉમેરાઈ ગયા છે.`;
      if (isGujlish) return `Tamara cart ma **${p.name}** na **${toolOutput.result.quantity} box** add thai gaya chhe!`;
      if (isHi) return `Aapke cart me **${p.name}** ke **${toolOutput.result.quantity} box** add ho gaye hain!`;
      return `Added **${toolOutput.result.quantity} box(es)** of **${p.name}**${isAuthorised && p.price > 0 ? ` (PTR ₹${p.price})` : ''} to your wholesale cart.`;
    }
    return toolOutput.result?.message || 'Could not find a matching in-stock product to add to your cart.';
  }

  return null;
}

module.exports = {
  GEMINI_FUNCTION_DECLARATIONS,
  detectAccountOrCartQuery,
  executeAgentTool,
  parseCartRequestText,
  formatDeterministicToolReply,
};
