import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import SkeletonLoader from '../components/SkeletonLoader';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useLiveSync, SYNC_EVENTS } from '../utils/liveSync';
import { openWholesaleInvoiceWindow } from '../utils/invoiceTemplate';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { cleanPharmaText, getEffectiveMrp, getEffectivePtr } from '../utils/pricing';
import {
  Search,
  ShoppingCart,
  Send,
  Download,
  FileSpreadsheet,
  Mail,
  Printer,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Table,
  Grid,
  Plus,
  Minus,
  Package,
  CreditCard,
  X,
  ShieldCheck,
  Store,
  Tag,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Flame,
  QrCode,
  Trash2,
  Lock
} from 'lucide-react';

// Extensive mock fallback products covering all 14 formulation forms & all major pharma companies
const FALLBACK_PRODUCTS = [
  {
    _id: 'p-1',
    name: 'MUCIDAX 600 TAB',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'Pharma Products',
    sku: 'DAX-MUC-600',
    price: 185.0,
    mrp: 260.0,
    gstRate: 12,
    minReorderQty: 2,
    unitsPerBox: 10,
    qualitySpecs: 'WHO-GMP Certified',
    scheme: '10+1 Free',
    inStock: true,
    packing: '10 x 10 Tablets',
    composition: 'Acetylcysteine Effervescent 600mg',
    form: 'Tablet',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'Mucolytic effervescent formulation indicated for respiratory conditions.'
  },
  {
    _id: 'p-2',
    name: 'AMLOSKY - 2.5 TAB',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'Pharma Products',
    sku: 'DAX-AML-25',
    price: 28.5,
    mrp: 45.0,
    gstRate: 12,
    minReorderQty: 5,
    unitsPerBox: 10,
    qualitySpecs: 'WHO-GMP Certified',
    scheme: '20+2 Free',
    inStock: true,
    packing: '10 x 10 Tablets',
    composition: 'Amlodipine Besylate IP 2.5mg',
    form: 'Tablet',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'First-line calcium channel blocker for hypertension management.'
  },
  {
    _id: 'p-3',
    name: 'BENIDAX 4 mg TAB',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'Pharma Products',
    sku: 'DAX-BEN-4',
    price: 72.0,
    mrp: 110.0,
    gstRate: 12,
    minReorderQty: 3,
    unitsPerBox: 10,
    qualitySpecs: 'WHO-GMP Certified',
    scheme: '10+1 Free',
    inStock: true,
    packing: '10 x 10 Tablets',
    composition: 'Benidipine Hydrochloride 4mg',
    form: 'Tablet',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'Triple calcium channel blocker for renal protective therapy.'
  },
  {
    _id: 'p-4',
    name: 'CLOBEDAX-GM CREAM 15g',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'Dermatology & Topicals',
    sku: 'DAX-CLO-GM',
    price: 42.0,
    mrp: 68.0,
    gstRate: 12,
    minReorderQty: 5,
    unitsPerBox: 20,
    qualitySpecs: 'WHO-GMP Certified',
    scheme: '10+1 Free',
    inStock: true,
    packing: '15g Tube',
    composition: 'Clobetasol Propionate 0.05% + Neomycin 0.5% + Miconazole 2.0%',
    form: 'Cream',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'Triple-action anti-inflammatory and antifungal dermatological cream.'
  },
  {
    _id: 'p-5',
    name: 'LULIDAX 1% CREAM 30g',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'Dermatology & Topicals',
    sku: 'DAX-LUL-30',
    price: 92.0,
    mrp: 160.0,
    gstRate: 12,
    minReorderQty: 3,
    unitsPerBox: 10,
    qualitySpecs: 'WHO-GMP Certified',
    scheme: '10+2 Free',
    inStock: true,
    packing: '30g Tube',
    composition: 'Luliconazole IP 1.0% w/w',
    form: 'Cream',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'Broad-spectrum imidazole antifungal cream for persistent dermatophytes.'
  },
  {
    _id: 'p-6',
    name: 'MOXIDAX-D EYE DROPS 5ml',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'Pharma Products',
    sku: 'DAX-MOX-D',
    price: 48.0,
    mrp: 85.0,
    gstRate: 12,
    minReorderQty: 5,
    unitsPerBox: 20,
    qualitySpecs: 'Sterile Ophthalmic Solution',
    scheme: '10+1 Free',
    inStock: true,
    packing: '5ml Dropper Vial',
    composition: 'Moxifloxacin HCl 0.5% + Dexamethasone 0.1% w/v',
    form: 'Drops',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'Sterile ophthalmic solution for bacterial conjunctivitis and ocular surgery.'
  },
  {
    _id: 'p-7',
    name: 'CALADAX LOTION 100ml',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'Dermatology & Topicals',
    sku: 'DAX-CAL-100',
    price: 55.0,
    mrp: 95.0,
    gstRate: 12,
    minReorderQty: 4,
    unitsPerBox: 12,
    qualitySpecs: 'Dermatologically Tested',
    scheme: '10+1 Free',
    inStock: true,
    packing: '100ml Bottle',
    composition: 'Calamine 8% + Diphenhydramine 1% + Camphor 0.1%',
    form: 'Lotion',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'Soothing antiseptic anti-pruritic lotion for heat and contact allergies.'
  },
  {
    _id: 'p-8',
    name: 'KETODAX 2% MEDICATED SOAP 75g',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'Dermatology & Topicals',
    sku: 'DAX-KET-75',
    price: 48.0,
    mrp: 82.0,
    gstRate: 18,
    minReorderQty: 6,
    unitsPerBox: 24,
    qualitySpecs: 'Grade 1 TFM 76%',
    scheme: '12+2 Free',
    inStock: true,
    packing: '75g Bar',
    composition: 'Ketoconazole IP 2.0% w/w Soap Base',
    form: 'Soap',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'Antifungal cleanser soap bar for skin hygiene and dandruff prevention.'
  },
  {
    _id: 'p-9',
    name: 'RELAXODAX PAIN RELIEF SPRAY 55g',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'OTC Products',
    sku: 'DAX-REL-55',
    price: 78.0,
    mrp: 130.0,
    gstRate: 12,
    minReorderQty: 4,
    unitsPerBox: 12,
    qualitySpecs: 'WHO-GMP Certified',
    scheme: '10+1 Free',
    inStock: true,
    packing: '55g / 75ml Aerosol Can',
    composition: 'Diclofenac 1.16% + Methyl Salicylate 10% + Menthol 5%',
    form: 'Spray',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'Micro-fine pain relief aerosol spray with rapid skin penetration.'
  },
  {
    _id: 'p-10',
    name: 'MAHAVISHGARBHA AYURVEDIC PAIN OIL 100ml',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'Ayurvedic Products',
    sku: 'DAX-MHV-100',
    price: 85.0,
    mrp: 145.0,
    gstRate: 12,
    minReorderQty: 3,
    unitsPerBox: 12,
    qualitySpecs: 'AYUSH Standard Certified',
    scheme: '10+1 Free',
    inStock: true,
    packing: '100ml Amber Bottle',
    composition: 'Classical Mahavishgarbha Taila, Dhatura, Kupilu & Til Taila',
    form: 'Oil',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'Classical Ayurvedic medicated oil for joint stiffness and sciatica.'
  },
  {
    _id: 'p-11',
    name: 'ASHWAGANDHADAX HERBAL RASAYAN 200ml',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'Ayurvedic Products',
    sku: 'DAX-ASH-200',
    price: 95.0,
    mrp: 160.0,
    gstRate: 12,
    minReorderQty: 3,
    unitsPerBox: 12,
    qualitySpecs: 'AYUSH Premium Certified',
    scheme: '10+1 Free',
    inStock: true,
    packing: '200ml Syrup Bottle',
    composition: 'Ashwagandha 500mg + Shatavari 250mg + Safed Musli 100mg',
    form: 'Ayurvedic',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'Immunity revitalizer and adaptogenic herbal tonic.'
  },
  {
    _id: 'p-12',
    name: 'FLOGAT 75 CAP',
    brand: 'Daxia Healthcare',
    company: 'DAXIA',
    category: 'Pharma Products',
    sku: 'DAX-FLO-75',
    price: 115.0,
    mrp: 175.0,
    gstRate: 12,
    minReorderQty: 3,
    unitsPerBox: 10,
    qualitySpecs: 'WHO-GMP Certified',
    scheme: '10+1 Free',
    inStock: true,
    packing: '10 x 10 Capsules',
    composition: 'Prasugrel Hydrochloride 75mg',
    form: 'Capsule',
    manufacturer: 'Daxia Healthcare Pvt. Ltd.',
    imageUrl: '',
    description: 'Potent thienopyridine antiplatelet agent for acute coronary syndrome.'
  },
  {
    _id: 'p-13',
    name: 'Diclofenac Injection IP 75mg/ml',
    brand: 'Troikaa Pharmaceuticals',
    company: 'Troikaa',
    category: 'Injectables',
    sku: 'NP-DF-75',
    price: 14.5,
    mrp: 28.0,
    gstRate: 12,
    minReorderQty: 10,
    unitsPerBox: 10,
    qualitySpecs: 'WHO-GMP Certified Sterile',
    scheme: '50+5 Free',
    inStock: true,
    packing: '1ml Ampoule',
    composition: 'Diclofenac Sodium 75mg / ml',
    form: 'Injection',
    manufacturer: 'Troikaa Pharmaceuticals Ltd.',
    imageUrl: '',
    description: 'Fast-acting analgesic and anti-inflammatory injection.'
  },
  {
    _id: 'p-14',
    name: 'Pantoprazole Injection IP 40mg',
    brand: 'Lucid Pharma',
    company: 'Lucid Pharma',
    category: 'Injectables',
    sku: 'NP-PP-40',
    price: 32.0,
    mrp: 55.0,
    gstRate: 12,
    minReorderQty: 5,
    unitsPerBox: 10,
    qualitySpecs: 'Lyophilized Sterile Vial',
    scheme: '20+2 Free',
    inStock: true,
    packing: '1 Vial (with Sterile Water 10ml)',
    composition: 'Pantoprazole Sodium IP 40mg',
    form: 'Injection',
    manufacturer: 'Lucid Pharma',
    imageUrl: '',
    description: 'Proton pump inhibitor injection for acute gastric ulceration.'
  },
  {
    _id: 'p-15',
    name: 'Ceftriaxone Injection IP 1gm',
    brand: 'Namcare Pharma',
    company: 'Namcare Pharma',
    category: 'Injectables',
    sku: 'NP-CF-1G',
    price: 48.0,
    mrp: 82.0,
    gstRate: 12,
    minReorderQty: 5,
    unitsPerBox: 10,
    qualitySpecs: 'WHO-GMP Sterile Crystalline',
    scheme: '20+2 Free',
    inStock: true,
    packing: '1 Vial with WFI',
    composition: 'Ceftriaxone Sodium IP 1g',
    form: 'Injection',
    manufacturer: 'Namcare Pharma',
    imageUrl: '',
    description: 'Broad-spectrum cephalosporin antibiotic injection.'
  },
  {
    _id: 'p-16',
    name: 'Ambroxol & Levosalbutamol Cough Syrup 100ml',
    brand: 'Leeford Healthcare',
    company: 'Leeford',
    category: 'Pharma Products',
    sku: 'NP-AMB-100',
    price: 36.0,
    mrp: 65.0,
    gstRate: 12,
    minReorderQty: 5,
    unitsPerBox: 12,
    qualitySpecs: 'Sugar-Free Mucolytic',
    scheme: '12+1 Free',
    inStock: true,
    packing: '100ml PET Bottle',
    composition: 'Ambroxol HCl 30mg + Levosalbutamol 1mg + Guaiphenesin 50mg / 5ml',
    form: 'Syrup',
    manufacturer: 'Leeford Healthcare Ltd.',
    imageUrl: '',
    description: 'Bronchodilator and mucolytic syrup for productive cough.'
  },
  {
    _id: 'p-17',
    name: 'Normal Saline IV Fluid (0.9% NaCl)',
    brand: 'Biochem',
    company: 'Biochem',
    category: 'Surgical & Medical Supplies',
    sku: 'NP-NS-500',
    price: 26.5,
    mrp: 45.0,
    gstRate: 12,
    minReorderQty: 10,
    unitsPerBox: 24,
    qualitySpecs: 'FFS Sterile Infusion IP',
    scheme: '24+2 Free',
    inStock: true,
    packing: '500ml Euro-Head Bottle',
    composition: 'Sodium Chloride IP 0.9% w/v',
    form: 'IV Fluid',
    manufacturer: 'Biochem Healthcare',
    imageUrl: '',
    description: 'Sterile solution for fluid replenishment and drug infusion.'
  },
  {
    _id: 'p-18',
    name: 'Sterile Surgical Gloves (Size 7)',
    brand: 'Steris Pharma',
    company: 'Steris Pharma',
    category: 'Surgical & Medical Supplies',
    sku: 'NP-SG-70',
    price: 8.5,
    mrp: 18.0,
    gstRate: 12,
    minReorderQty: 10,
    unitsPerBox: 50,
    qualitySpecs: 'CE & ISO 13485 Certified',
    scheme: '50+5 Free',
    inStock: true,
    packing: '1 Pair Pack',
    composition: 'Natural Rubber Latex Hypoallergenic',
    form: 'Surgical',
    manufacturer: 'Steris Pharma',
    imageUrl: '',
    description: 'Micro-textured sterile surgical gloves for clinical handling.'
  },
  {
    _id: 'p-19',
    name: 'Paracetamol Tablet IP 500mg',
    brand: 'Cipla',
    company: 'Cipla',
    category: 'Pharma Products',
    sku: 'NP-PT-500',
    price: 16.5,
    mrp: 28.0,
    gstRate: 12,
    minReorderQty: 5,
    unitsPerBox: 10,
    qualitySpecs: 'IP Standard WHO-GMP',
    scheme: '20+2 Free',
    inStock: true,
    packing: '10 x 10 Tablets',
    composition: 'Paracetamol IP 500mg',
    form: 'Tablet',
    manufacturer: 'Cipla Ltd.',
    imageUrl: '',
    description: 'Antipyretic and analgesic for fever and mild to moderate pain.'
  },
  {
    _id: 'p-20',
    name: 'Amoxicillin Capsule IP 250mg',
    brand: 'Sun Pharma',
    company: 'Sun Pharma',
    category: 'Pharma Products',
    sku: 'NP-AM-250',
    price: 24.0,
    mrp: 42.0,
    gstRate: 12,
    minReorderQty: 5,
    unitsPerBox: 10,
    qualitySpecs: 'WHO-GMP Certified',
    scheme: '10+1 Free',
    inStock: true,
    packing: '10 x 10 Capsules',
    composition: 'Amoxicillin Trihydrate IP 250mg',
    form: 'Capsule',
    manufacturer: 'Sun Pharmaceutical Industries Ltd.',
    imageUrl: '',
    description: 'Antibiotic for bacterial infections of respiratory and urinary tract.'
  },
  {
    _id: 'p-21',
    name: 'Azithromycin Tablet IP 500mg',
    brand: 'Abbott',
    company: 'Abbott',
    category: 'Pharma Products',
    sku: 'NP-AZ-500',
    price: 58.0,
    mrp: 95.0,
    gstRate: 12,
    minReorderQty: 3,
    unitsPerBox: 10,
    qualitySpecs: 'USP Standard',
    scheme: '10+1 Free',
    inStock: true,
    packing: '1 x 3 Tablets',
    composition: 'Azithromycin Dihydrate IP 500mg',
    form: 'Tablet',
    manufacturer: 'Abbott India Ltd.',
    imageUrl: '',
    description: 'Broad-spectrum macrolide antibiotic for respiratory and throat infections.'
  },
  {
    _id: 'p-22',
    name: 'Dolo 650 Tablet',
    brand: 'Healing Pharma',
    company: 'Healing Pharma',
    category: 'OTC Products',
    sku: 'NP-DL-650',
    price: 16.0,
    mrp: 30.5,
    gstRate: 12,
    minReorderQty: 5,
    unitsPerBox: 15,
    qualitySpecs: 'WHO-GMP Certified',
    scheme: '15+1 Free',
    inStock: true,
    packing: '15 Tablets Strip',
    composition: 'Paracetamol IP 650mg',
    form: 'Tablet',
    manufacturer: 'Healing Pharma',
    imageUrl: '',
    description: 'Fast-acting paracetamol formulation for high fever and body ache.'
  },
  {
    _id: 'p-23',
    name: 'Montelukast & Levocetirizine Tablet',
    brand: 'Intas Pharmaceuticals',
    company: 'Intas',
    category: 'Pharma Products',
    sku: 'INT-MON-10',
    price: 68.0,
    mrp: 115.0,
    gstRate: 12,
    minReorderQty: 3,
    unitsPerBox: 10,
    qualitySpecs: 'WHO-GMP Certified',
    scheme: '10+1 Free',
    inStock: true,
    packing: '10 x 10 Tablets',
    composition: 'Montelukast Sodium 10mg + Levocetirizine HCl 5mg',
    form: 'Tablet',
    manufacturer: 'Intas Pharmaceuticals Ltd.',
    imageUrl: '',
    description: 'Antihistamine and leukotriene receptor antagonist for allergic rhinitis.'
  },
  {
    _id: 'p-24',
    name: 'Rabeprazole & Domperidone SR Capsule',
    brand: 'Alkem Laboratories',
    company: 'Alkem',
    category: 'Pharma Products',
    sku: 'ALK-RAB-DSR',
    price: 84.0,
    mrp: 140.0,
    gstRate: 12,
    minReorderQty: 3,
    unitsPerBox: 10,
    qualitySpecs: 'WHO-GMP Certified',
    scheme: '10+1 Free',
    inStock: true,
    packing: '10 x 10 Capsules',
    composition: 'Rabeprazole Sodium 20mg + Domperidone 30mg SR',
    form: 'Capsule',
    manufacturer: 'Alkem Laboratories Ltd.',
    imageUrl: '',
    description: 'Proton pump inhibitor with prokinetic agent for GERD and acid reflux.'
  }
];

const ALL_FORMS = [
  'All',
  'Cream',
  'Drops',
  'Lotion',
  'Soap',
  'Spray',
  'Oil',
  'Ayurvedic',
  'Tablet',
  'Capsule',
  'Injection',
  'Syrup',
  'IV Fluid',
  'Surgical'
];

const DEFAULT_COMPANIES = [
  'All',
  'DAXIA',
  'Sun Pharma',
  'Cipla',
  'Leeford',
  'Intas',
  'Troikaa',
  'Abbott',
  'Alkem',
  'Zydus',
  'Biochem',
  'Namcare Pharma',
  'Healing Pharma',
  'Steris Pharma',
  'Lucid Pharma'
];

function QuickOrder() {
  const { t } = useLanguage();
  const { isLoggedIn, user, openAuth } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Retailer Header Info State
  const [shopName, setShopName] = useState('');
  const [retailerMobile, setRetailerMobile] = useState('');
  const [retailerEmail, setRetailerEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [destinationWhatsApp, setDestinationWhatsApp] = useState('9316566894');
  const [showConfig, setShowConfig] = useState(false);

  // Catalog & Filter State
  const [products, setProducts] = useState([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [companiesList, setCompaniesList] = useState(DEFAULT_COMPANIES);
  const [formsList, setFormsList] = useState(ALL_FORMS);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('search') || '');
  const [selectedCompany, setSelectedCompany] = useState('All');
  const [selectedForm, setSelectedForm] = useState('All');
  const [showOnlySelected, setShowOnlySelected] = useState(false);
  const [viewMode, setViewMode] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 768 ? 'card' : 'table')); // 'table' | 'card'

  // Sync searchQuery whenever URL ?search= parameter changes
  useEffect(() => {
    const urlSearch = searchParams.get('search');
    if (urlSearch !== null && urlSearch !== searchQuery) {
      setSearchQuery(urlSearch);
    }
  }, [searchParams]);

  // Box Quantities state: { [productId]: boxQtyNumber } persisted in localStorage
  const [boxQuantities, setBoxQuantities] = useState(() => {
    try {
      const saved = localStorage.getItem('niyansh_quickorder_cart');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (_) {}
    return {};
  });

  useEffect(() => {
    try {
      localStorage.setItem('niyansh_quickorder_cart', JSON.stringify(boxQuantities));
    } catch (_) {}
  }, [boxQuantities]);

  // Listen for cart updates triggered from Catalog / ProductDetail / Cart Drawer
  useEffect(() => {
    const handleExternalQuickOrderUpdate = (e) => {
      const incoming = e?.detail;
      if (incoming && typeof incoming === 'object' && !Array.isArray(incoming)) {
        setBoxQuantities((prev) => {
          const prevStr = JSON.stringify(prev);
          const nextStr = JSON.stringify(incoming);
          return prevStr === nextStr ? prev : incoming;
        });
      }
    };
    window.addEventListener('niyansh:quickorder-updated', handleExternalQuickOrderUpdate);
    return () => window.removeEventListener('niyansh:quickorder-updated', handleExternalQuickOrderUpdate);
  }, []);

  // Keep global Header Cart / EnquiryCartModal synchronized with QuickOrder selections
  useEffect(() => {
    if (!isLoggedIn || products.length === 0) return;
    const syncedItems = products
      .filter((p) => (boxQuantities[p._id] || 0) > 0)
      .map((p) => ({
        product: p,
        quantity: boxQuantities[p._id],
        isBoxMode: true,
        unitsPerBox: p.unitsPerBox || 10
      }));
    try {
      localStorage.setItem('niyansh_enquiry_cart', JSON.stringify(syncedItems));
    } catch (_) {}
    window.dispatchEvent(new CustomEvent('niyansh:quickorder-cart-sync', { detail: syncedItems }));
  }, [boxQuantities, products, isLoggedIn]);

  // Dispatch & Modal States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successModalData, setSuccessModalData] = useState(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [isMobileSummaryOpen, setIsMobileSummaryOpen] = useState(false);

  // Retailer Ledger Modal State
  const [isLedgerOpen, setIsLedgerOpen] = useState(false);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerData, setLedgerData] = useState(null);
  const [statementSentMessage, setStatementSentMessage] = useState(false);

  // Lock background page scroll (iOS Safari safe) whenever any QuickOrder modal/sheet is open
  useBodyScrollLock(isMobileSummaryOpen || Boolean(successModalData) || isLedgerOpen || showClearConfirm);

  // Load initial retailer info from localStorage or session
  useEffect(() => {
    try {
      const savedInfo = localStorage.getItem('niyansh_retailer_info');
      if (savedInfo) {
        const parsed = JSON.parse(savedInfo);
        if (parsed.shopName) setShopName(parsed.shopName);
        if (parsed.retailerMobile) setRetailerMobile(parsed.retailerMobile);
        if (parsed.retailerEmail) setRetailerEmail(parsed.retailerEmail);
        if (parsed.gstin) setGstin(parsed.gstin);
        if (parsed.destinationWhatsApp) setDestinationWhatsApp(parsed.destinationWhatsApp);
      } else {
        const savedUser = localStorage.getItem('niyansh_user');
        if (savedUser) {
          const user = JSON.parse(savedUser);
          if (user.company || user.name) setShopName(user.company || user.name);
          if (user.phone || user.mobile) setRetailerMobile(user.phone || user.mobile);
          if (user.email) setRetailerEmail(user.email);
          if (user.gstin) setGstin(user.gstin);
        }
      }
    } catch (err) {
      console.error('Failed reading saved retailer info', err);
    }
  }, []);

  // Save retailer info to localStorage on change
  useEffect(() => {
    try {
      const info = {
        shopName,
        retailerMobile,
        retailerEmail,
        gstin,
        destinationWhatsApp
      };
      localStorage.setItem('niyansh_retailer_info', JSON.stringify(info));
    } catch (e) {
      console.error('Failed saving retailer info', e);
    }
  }, [shopName, retailerMobile, retailerEmail, gstin, destinationWhatsApp]);

  // Fetch live products & metadata filters
  const fetchCatalog = useCallback(async () => {
    try {
      setIsCatalogLoading(true);
      // Fetch products
      const prodRes = await fetch('/api/products?limit=15000');
      if (prodRes.ok) {
        const data = await prodRes.json();
        setProducts(Array.isArray(data.products) ? data.products : []);
      }

      // Fetch meta filters
      const metaRes = await fetch('/api/products/meta/filters');
      if (metaRes.ok) {
        const metaData = await metaRes.json();
        if (metaData.companies && metaData.companies.length > 0) {
          const combinedComp = ['All', ...new Set([...DEFAULT_COMPANIES.slice(1), ...metaData.companies])];
          setCompaniesList(combinedComp);
        }
        if (metaData.forms && metaData.forms.length > 0) {
          const combinedForms = ['All', ...new Set([...ALL_FORMS.slice(1), ...metaData.forms])];
          setFormsList(combinedForms);
        }
      }
    } catch (err) {
      console.warn('Using offline mock products for Quick Order matrix:', err);
    } finally {
      setIsCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  // Live multi-tab sync for Quick Order Pad
  useLiveSync((event) => {
    if (event.type === SYNC_EVENTS.PRODUCT_DELETED) {
      const deletedId = event.payload?.id;
      if (deletedId) {
        setProducts((prev) => prev.filter((p) => p._id !== deletedId && p.id !== deletedId));
        setBoxQuantities((prev) => {
          if (!prev[deletedId]) return prev;
          const copy = { ...prev };
          delete copy[deletedId];
          return copy;
        });
      }
      fetchCatalog();
    } else if (
      event.type === SYNC_EVENTS.PRODUCT_UPDATED ||
      event.type === SYNC_EVENTS.PRODUCT_CREATED ||
      event.type === SYNC_EVENTS.PRODUCT_BULK_IMPORTED ||
      event.type === 'TAB_FOCUSED_REVALIDATE'
    ) {
      fetchCatalog();
    }
  }, [fetchCatalog]);

  // Quantity Mutators
  const getBoxQty = (id) => boxQuantities[id] || 0;

  const setBoxQty = (id, qty) => {
    const parsed = Math.max(0, parseInt(qty, 10) || 0);
    setBoxQuantities((prev) => {
      if (parsed === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: parsed };
    });
  };

  const incrementBoxQty = (id, step = 1) => {
    const current = getBoxQty(id);
    setBoxQty(id, current + step);
  };

  const decrementBoxQty = (id, step = 1) => {
    const current = getBoxQty(id);
    if (current - step <= 0) {
      setBoxQty(id, 0);
    } else {
      setBoxQty(id, current - step);
    }
  };

  const setMoqQty = (product) => {
    const moq = product.minReorderQty || 1;
    setBoxQty(product._id, moq);
  };

  const clearAllQuantities = () => {
    setBoxQuantities({});
    setShowClearConfirm(false);
  };

  // Helper to parse trade scheme and calculate free bonus units
  const calculateSchemeBonus = (boxes, unitsPerBox, schemeStr) => {
    if (!boxes || !schemeStr) return { bonusBoxes: 0, bonusUnits: 0 };
    // Looks for patterns like "10+1 Free", "20+2 Free", "15+1 Free", "50+5 Free"
    const match = schemeStr.match(/(\d+)\s*\+\s*(\d+)/i);
    if (!match) return { bonusBoxes: 0, bonusUnits: 0 };
    const buyRequirement = parseInt(match[1], 10);
    const freeAward = parseInt(match[2], 10);
    if (buyRequirement > 0 && boxes >= buyRequirement) {
      const multiples = Math.floor(boxes / buyRequirement);
      const bonusBoxes = multiples * freeAward;
      const bonusUnits = bonusBoxes * unitsPerBox;
      return { bonusBoxes, bonusUnits };
    }
    return { bonusBoxes: 0, bonusUnits: 0 };
  };

  // Filtered Products Memo
  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      // Show only selected filter
      if (showOnlySelected && getBoxQty(item._id) === 0) {
        return false;
      }

      // Company filter
      if (selectedCompany !== 'All') {
        const itemComp = (item.company || item.brand || '').toLowerCase();
        if (!itemComp.includes(selectedCompany.toLowerCase())) {
          return false;
        }
      }

      // Form filter
      if (selectedForm !== 'All') {
        const itemForm = (item.form || '').toLowerCase();
        if (itemForm !== selectedForm.toLowerCase()) {
          return false;
        }
      }

      // Search Query filter
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim();
        const nameMatch = (item.name || '').toLowerCase().includes(q);
        const compMatch = (item.composition || '').toLowerCase().includes(q);
        const brandMatch = (item.brand || '').toLowerCase().includes(q);
        const companyMatch = (item.company || '').toLowerCase().includes(q);
        const formMatch = (item.form || '').toLowerCase().includes(q);
        const skuMatch = (item.sku || '').toLowerCase().includes(q);
        if (!nameMatch && !compMatch && !brandMatch && !companyMatch && !formMatch && !skuMatch) {
          return false;
        }
      }

      return true;
    });
  }, [products, showOnlySelected, selectedCompany, selectedForm, searchQuery, boxQuantities]);

  // Reset pagination to page 1 whenever filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCompany, selectedForm, showOnlySelected, pageSize]);

  const totalFilteredCount = filteredProducts.length;
  const totalPages = pageSize === 'all' ? 1 : Math.ceil(totalFilteredCount / pageSize);
  const paginatedProducts = useMemo(() => {
    if (pageSize === 'all') return filteredProducts;
    const start = (currentPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, currentPage, pageSize]);

  const getPaginationNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, '...', totalPages];
    }
    if (currentPage >= totalPages - 3) {
      return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }
    return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
  };

  // Real-Time Commercial Wholesale Billing Calculations
  const commercialBilling = useMemo(() => {
    let totalSelectedItems = 0;
    let totalBoxes = 0;
    let totalUnits = 0;
    let taxableSubtotal = 0;
    let gst12Taxable = 0;
    let gst12Amount = 0;
    let gst18Taxable = 0;
    let gst18Amount = 0;
    let totalSchemeBonusUnits = 0;
    let totalSchemeBonusBoxes = 0;
    let totalSchemeSavings = 0;
    const lineItems = [];
    const moqWarnings = [];

    products.forEach((product) => {
      const boxes = boxQuantities[product._id] || 0;
      if (boxes > 0) {
        totalSelectedItems += 1;
        totalBoxes += boxes;
        const unitsPerBox = product.unitsPerBox || 10;
        const itemUnits = boxes * unitsPerBox;
        totalUnits += itemUnits;

        const unitPrice = getEffectivePtr(product);
        const effectiveMrp = getEffectiveMrp(product);
        const lineSubtotal = Math.round(itemUnits * unitPrice * 100) / 100;
        taxableSubtotal += lineSubtotal;

        const gstRate = product.gstRate !== undefined ? parseFloat(product.gstRate) : 12;
        const lineGst = Math.round(((lineSubtotal * gstRate) / 100) * 100) / 100;

        if (gstRate === 18) {
          gst18Taxable += lineSubtotal;
          gst18Amount += lineGst;
        } else {
          gst12Taxable += lineSubtotal;
          gst12Amount += lineGst;
        }

        const { bonusBoxes, bonusUnits } = calculateSchemeBonus(boxes, unitsPerBox, product.scheme);
        totalSchemeBonusBoxes += bonusBoxes;
        totalSchemeBonusUnits += bonusUnits;
        const schemeSavings = Math.round(bonusUnits * unitPrice * 100) / 100;
        totalSchemeSavings += schemeSavings;

        // MOQ verification
        const minMoq = product.minReorderQty || 1;
        if (boxes < minMoq) {
          moqWarnings.push({
            productId: product._id,
            name: product.name,
            current: boxes,
            required: minMoq
          });
        }

        lineItems.push({
          product: product._id,
          productName: product.name,
          company: cleanPharmaText(product.company || product.brand, 'DAXIA'),
          form: cleanPharmaText(product.form, 'Tablet'),
          composition: cleanPharmaText(product.composition, ''),
          packing: cleanPharmaText(product.packing, ''),
          unitsPerBox,
          boxes,
          totalUnits: itemUnits,
          unitPrice,
          mrp: effectiveMrp || unitPrice * 1.4,
          gstRate,
          lineSubtotal,
          lineGst,
          lineTotal: Math.round((lineSubtotal + lineGst) * 100) / 100,
          scheme: cleanPharmaText(product.scheme, ''),
          bonusBoxes,
          bonusUnits
        });
      }
    });

    const totalGstAmount = Math.round((gst12Amount + gst18Amount) * 100) / 100;
    const grandTotal = Math.round((taxableSubtotal + totalGstAmount) * 100) / 100;

    return {
      totalSelectedItems,
      totalBoxes,
      totalUnits,
      taxableSubtotal: Math.round(taxableSubtotal * 100) / 100,
      gst12Taxable: Math.round(gst12Taxable * 100) / 100,
      gst12Amount: Math.round(gst12Amount * 100) / 100,
      gst18Taxable: Math.round(gst18Taxable * 100) / 100,
      gst18Amount: Math.round(gst18Amount * 100) / 100,
      totalGstAmount,
      totalSchemeBonusBoxes,
      totalSchemeBonusUnits,
      totalSchemeSavings: Math.round(totalSchemeSavings * 100) / 100,
      grandTotal,
      lineItems,
      moqWarnings
    };
  }, [products, boxQuantities]);

  // Validation before ordering
  const validateOrder = () => {
    if (!isLoggedIn) {
      openAuth();
      return false;
    }
    if (!shopName.trim()) {
      alert('Please enter your Medical Store / Chemist Name.');
      setShowConfig(true);
      return false;
    }
    const cleanMobile = retailerMobile.replace(/\D/g, '');
    if (!cleanMobile || cleanMobile.length !== 10) {
      alert('Retailer mobile number must contain exactly 10 numeric digits.');
      setShowConfig(true);
      return false;
    }
    if (commercialBilling.totalSelectedItems === 0) {
      alert('Your order grid is empty. Please select at least 1 product box quantity.');
      return false;
    }
    return true;
  };

  // Generate formatted WhatsApp message text matching Daxia Demo standard
  const generateWhatsAppText = (orderNo = `NP-ORD-${Date.now().toString().slice(-6)}`) => {
    const dateStr = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    const formattedItems = commercialBilling.lineItems
      .map((item, idx) => {
        const companyStr = item.company ? ` (${item.company})` : '';
        const schemeStr = item.scheme ? `\n   • Scheme: ${item.scheme}${item.bonusUnits > 0 ? ` (+${item.bonusUnits} Free Units)` : ''}` : '';
        return `${idx + 1}. *${item.productName}*${companyStr}\n   • Qty: ${item.boxes} Box${item.boxes > 1 ? 'es' : ''} (${item.totalUnits} Units)\n   • Rate: ₹${(Number(item.unitPrice) || 0).toFixed(2)} | Subtotal: ₹${(Number(item.lineSubtotal) || 0).toFixed(2)} (+${item.gstRate}% GST)${schemeStr}`;
      })
      .join('\n\n');

    const gstinLine = gstin.trim() ? `\n*GSTIN:* ${gstin.trim()}` : '';
    const schemeBonusLine = commercialBilling.totalSchemeBonusUnits > 0
      ? `\n*Estimated Scheme Bonus:* ${commercialBilling.totalSchemeBonusUnits} Units (~₹${(Number(commercialBilling.totalSchemeSavings) || 0).toFixed(2)} Free Value)`
      : '';

    const text = `*NEW B2B ORDER - NIYANSH PHARMA*
━━━━━━━━━━━━━━━━━━━━
*Order ID:* ${orderNo}
*Store Name:* ${shopName.trim()}
*Retailer Mobile:* ${retailerMobile.trim()}${gstinLine}
*Order Date:* ${dateStr}

*ORDERED ITEMS (${commercialBilling.totalSelectedItems} Items | ${commercialBilling.totalBoxes} Boxes | ${commercialBilling.totalUnits} Units):*
${formattedItems}

━━━━━━━━━━━━━━━━━━━━
*Subtotal (Taxable):* ₹${(Number(commercialBilling.taxableSubtotal) || 0).toFixed(2)}
*Total GST Tax:* ₹${(Number(commercialBilling.totalGstAmount) || 0).toFixed(2)}${schemeBonusLine}
*Grand Commercial Total:* ₹${(Number(commercialBilling.grandTotal) || 0).toFixed(2)}
*Payment Status:* Pending Wholesale Dispatch
*Order Status:* Booked via Quick Matrix
━━━━━━━━━━━━━━━━━━━━
_Niyansh Pharma B2B Ordering & Commercial Desk_
_Rajkot Wholesale Hub | Support: +91 9316566894_`;

    return text;
  };

  // 1. WhatsApp Order Booking & Server Persistence
  const handleWhatsAppBooking = async () => {
    if (!validateOrder()) return;

    setIsSubmitting(true);
    const orderNo = `NP-ORD-${Date.now().toString().slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;

    const payload = {
      orderNumber: orderNo,
      shopName: shopName.trim(),
      retailerMobile: retailerMobile.trim(),
      retailerEmail: retailerEmail.trim(),
      gstin: gstin.trim(),
      destinationWhatsApp: destinationWhatsApp.trim() || '9316566894',
      items: commercialBilling.lineItems.map((item) => ({
        product: item.product,
        productName: item.productName,
        company: item.company,
        form: item.form,
        boxes: item.boxes,
        unitsPerBox: item.unitsPerBox,
        totalUnits: item.totalUnits,
        unitPrice: item.unitPrice,
        gstRate: item.gstRate,
        itemTotal: item.lineSubtotal
      })),
      discountAmount: 0, // Trade scheme bonus units are supplied as free goods, not cash deductions
      paymentStatus: 'Pending',
      orderStatus: 'Booked'
    };

    let whatsappDirectUrl = '';
    let savedOrderResult = null;

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        const data = await response.json();
        savedOrderResult = data.order || payload;
        whatsappDirectUrl = data.whatsappUrl;
      }
    } catch (err) {
      console.warn('Backend order persistence fallback (offline mode):', err);
    }

    if (!whatsappDirectUrl) {
      const messageText = generateWhatsAppText(orderNo);
      const cleanPhone = (destinationWhatsApp || '9316566894').replace(/\D/g, '').replace(/^91/, '');
      const targetPhone = '91' + (cleanPhone || '9316566894');
      whatsappDirectUrl = `https://api.whatsapp.com/send?phone=${targetPhone}&text=${encodeURIComponent(messageText)}`;
    }

    // Open WhatsApp in new tab
    window.open(whatsappDirectUrl, '_blank', 'noopener,noreferrer');

    // Display Success Modal
    setSuccessModalData({
      orderNumber: (savedOrderResult && savedOrderResult.orderNumber) || orderNo,
      trackingId: (savedOrderResult && savedOrderResult.trackingId) || '',
      timestamp: new Date().toLocaleString('en-IN'),
      grandTotal: commercialBilling.grandTotal,
      totalBoxes: commercialBilling.totalBoxes,
      totalUnits: commercialBilling.totalUnits,
      itemsCount: commercialBilling.totalSelectedItems,
      whatsappUrl: whatsappDirectUrl,
      shopName: shopName.trim(),
      retailerMobile: retailerMobile.trim()
    });

    setIsSubmitting(false);
  };

  // 2. CSV / Excel Export
  const handleExportCSV = () => {
    if (commercialBilling.totalSelectedItems === 0) {
      alert('Please select items in the matrix before downloading CSV.');
      return;
    }

    const orderNo = `NP-INV-${Date.now().toString().slice(-6)}`;
    const now = new Date();
    const dateISO = now.toISOString().split('T')[0];
    const dateFormatted = now.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    const metaHeader = [
      `"NIYANSH PHARMA - B2B WHOLESALE TAX INVOICE"`,
      `"Invoice No: ${orderNo}","Invoice Date: ${dateFormatted}","Store Name: ${(shopName || 'Chemist Store').replace(/"/g, '""')}","Retailer Mobile: ${retailerMobile || 'N/A'}","GSTIN: ${gstin || 'N/A'}"`,
      '""'
    ];

    const headers = [
      'Invoice No',
      'Invoice Date',
      'Store Name',
      'Retailer Mobile',
      'GSTIN',
      'Item Code / SKU',
      'Product Name',
      'Manufacturer / Company',
      'Formulation Form',
      'Composition',
      'Packing',
      'Units Per Box',
      'Ordered Boxes',
      'Total Units',
      'PTR Rate (₹)',
      'MRP (₹)',
      'GST %',
      'Line Subtotal (₹)',
      'Line GST (₹)',
      'Line Grand Total (₹)',
      'Trade Scheme',
      'Bonus Units'
    ];

    const rows = commercialBilling.lineItems.map((item) => [
      `"${orderNo}"`,
      `"${dateFormatted}"`,
      `"${(shopName || 'Chemist').replace(/"/g, '""')}"`,
      `"${retailerMobile || ''}"`,
      `"${gstin || ''}"`,
      `"${item.product || ''}"`,
      `"${item.productName.replace(/"/g, '""')}"`,
      `"${item.company.replace(/"/g, '""')}"`,
      `"${item.form}"`,
      `"${(item.composition || '').replace(/"/g, '""')}"`,
      `"${(item.packing || '').replace(/"/g, '""')}"`,
      item.unitsPerBox,
      item.boxes,
      item.totalUnits,
      (Number(item.unitPrice) || 0).toFixed(2),
      (Number(item.mrp) || 0).toFixed(2),
      `${item.gstRate || 0}%`,
      (Number(item.lineSubtotal) || 0).toFixed(2),
      (Number(item.lineGst) || 0).toFixed(2),
      (Number(item.lineTotal) || 0).toFixed(2),
      `"${item.scheme || 'None'}"`,
      item.bonusUnits
    ]);

    // Footer summary row
    rows.push([]);
    rows.push([
      '"SUMMARY"',
      `"Date: ${dateFormatted}"`,
      `"${(shopName || 'Chemist').replace(/"/g, '""')}"`,
      '""',
      '""',
      '""',
      `"Total Lines: ${commercialBilling.totalSelectedItems}"`,
      '""',
      '""',
      '""',
      '""',
      '""',
      `"Total Boxes: ${commercialBilling.totalBoxes}"`,
      `"Total Units: ${commercialBilling.totalUnits}"`,
      '""',
      '""',
      '""',
      `"Subtotal: ₹${commercialBilling.taxableSubtotal.toFixed(2)}"`,
      `"GST: ₹${commercialBilling.totalGstAmount.toFixed(2)}"`,
      `"Grand Total: ₹${commercialBilling.grandTotal.toFixed(2)}"`,
      `"Bonus Units: ${commercialBilling.totalSchemeBonusUnits}"`,
      '""'
    ]);

    const csvContent = '\uFEFF' + [...metaHeader, headers.join(','), ...rows.map((e) => (Array.isArray(e) ? e.join(',') : ''))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Niyansh_Pharma_Invoice_${orderNo}_${dateISO}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // 3. Email Dispatch Helper
  const handleSendEmail = () => {
    if (commercialBilling.totalSelectedItems === 0) {
      alert('Please select items before composing email.');
      return;
    }
    const orderNo = `NP-ORD-${Date.now().toString().slice(-6)}`;
    const subject = encodeURIComponent(`B2B Order Booking: ${shopName || 'Retailer'} - ${orderNo}`);
    const body = encodeURIComponent(generateWhatsAppText(orderNo).replace(/\*/g, ''));
    const mailtoUrl = `mailto:info@niyanshpharma.com?cc=${encodeURIComponent(retailerEmail || '')}&subject=${subject}&body=${body}`;
    window.location.href = mailtoUrl;
  };

  // 4. Print Wholesale Tax Invoice using shared GST Bill Template
  const handlePrintInvoice = () => {
    if (commercialBilling.totalSelectedItems === 0) {
      alert('Please select items to generate printable invoice.');
      return;
    }

    const orderNo = `NP-INV-${Date.now().toString().slice(-6)}`;
    openWholesaleInvoiceWindow({
      invoiceNumber: orderNo,
      invoiceDate: new Date().toISOString(),
      shopName: shopName || 'Retail Chemist Store',
      retailerMobile: retailerMobile || 'N/A',
      retailerEmail: retailerEmail || '',
      gstin: gstin || '',
      drugLicense: user?.drugLicense1 || user?.drugLicense || '',
      items: commercialBilling.lineItems,
      taxableSubtotal: commercialBilling.taxableSubtotal,
      totalGstAmount: commercialBilling.totalGstAmount,
      grandTotal: commercialBilling.grandTotal,
      totalBoxes: commercialBilling.totalBoxes,
      totalUnits: commercialBilling.totalUnits,
      totalSchemeBonusUnits: commercialBilling.totalSchemeBonusUnits,
      totalSchemeSavings: commercialBilling.totalSchemeSavings,
      paymentStatus: 'Pending Wholesale Dispatch'
    });
  };

  // 5. Fetch & Open Retailer Outstanding Ledger
  const handleOpenLedger = async (mobileNumberToFetch) => {
    const targetMobile = (mobileNumberToFetch || retailerMobile || '').trim();
    const cleanMobile = targetMobile.replace(/\D/g, '');
    if (!cleanMobile || cleanMobile.length !== 10) {
      alert('Retailer mobile number must contain exactly 10 numeric digits.');
      setShowConfig(true);
      return;
    }

    setIsLedgerOpen(true);
    setLedgerLoading(true);
    setStatementSentMessage(false);

    try {
      const response = await fetch(`/api/ledger/${targetMobile}?shopName=${encodeURIComponent(shopName || 'Retailer')}`);
      if (!response.ok) throw new Error('Could not fetch ledger from server');
      const data = await response.json();
      if (data.ledger) {
        setLedgerData(data.ledger);
      } else {
        throw new Error('Ledger data not found');
      }
    } catch (err) {
      console.warn('Ledger fetch fallback mock:', err);
      // Fallback mock ledger
      setLedgerData({
        retailerMobile: targetMobile,
        shopName: shopName || 'Retailer Pharmacy',
        email: retailerEmail || 'pharmacy@gmail.com',
        gstin: gstin || '24AAACS1234F1Z5',
        totalBilled: 125000,
        totalPaid: 85000,
        outstandingBalance: 40000,
        creditLimit: 150000,
        invoices: [
          {
            invoiceNumber: 'INV-2026-0812',
            date: new Date(Date.now() - 20 * 86400000).toISOString(),
            dueDate: new Date(Date.now() + 5 * 86400000).toISOString(),
            amount: 45000,
            paidAmount: 45000,
            balance: 0,
            status: 'Paid'
          },
          {
            invoiceNumber: 'INV-2026-0888',
            date: new Date(Date.now() - 5 * 86400000).toISOString(),
            dueDate: new Date(Date.now() + 15 * 86400000).toISOString(),
            amount: 40000,
            paidAmount: 0,
            balance: 40000,
            status: 'Pending'
          }
        ],
        payments: [
          {
            paymentId: 'PMT-9812',
            date: new Date(Date.now() - 10 * 86400000).toISOString(),
            amount: 45000,
            method: 'UPI',
            transactionRef: 'UPI/260810381920',
            notes: 'Cleared INV-2026-0812'
          }
        ]
      });
    } finally {
      setLedgerLoading(false);
    }
  };

  // Share Statement on WhatsApp
  const handleSendStatementWhatsApp = async () => {
    if (!ledgerData) return;
    try {
      const res = await fetch('/api/ledger/send-statement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ retailerMobile: ledgerData.retailerMobile })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.whatsappUrl) {
          window.open(data.whatsappUrl, '_blank');
          setStatementSentMessage(true);
        }
      }
    } catch (e) {
      console.error('Error sending statement:', e);
    }
  };

  return (
    <div className="quickorder-page-wrapper" style={{ backgroundColor: 'var(--bg-main)', minHeight: '100vh' }}>
      {/* Top Breadcrumb & Quick Portal Hero */}
      <div
        className="np-page-hero"
        style={{
          padding: '18px 0 16px 0'
        }}
      >
        <div className="container" style={{ position: 'relative', zIndex: 2 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(15, 118, 110, 0.2)', border: '1px solid rgba(45, 212, 191, 0.35)', padding: '3px 10px', borderRadius: '6px', fontSize: '0.72rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px', color: '#5eead4' }}>
                <Flame size={12} color="#2dd4bf" /> {t('quickOrder.badge', 'Wholesale Quick Booking')}
              </div>
              <h1 style={{ color: '#ffffff', fontSize: '1.5rem', fontWeight: '800', margin: 0, letterSpacing: '-0.3px', lineHeight: 1.2 }}>
                {t('quickOrder.title', 'Wholesale Quick Order Matrix')}
              </h1>
              <p style={{ color: '#e0f2fe', fontSize: '0.82rem', margin: '3px 0 0 0', maxWidth: '620px' }}>
                {t('quickOrder.subtitle', 'Live PTR pricing, trade scheme bonuses, instant GST calculation & multi-channel WhatsApp dispatch.')}
              </p>
            </div>

            {/* View Mode Switcher */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', backgroundColor: 'rgba(0, 0, 0, 0.25)', padding: '3px', borderRadius: '8px' }}>
                <button
                  onClick={() => setViewMode('table')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: '700',
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor: viewMode === 'table' ? '#ffffff' : 'transparent',
                    color: viewMode === 'table' ? '#0c3d6c' : '#ffffff',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <Table size={14} /> {t('quickOrder.matrixGrid', 'Matrix Grid')}
                </button>
                <button
                  onClick={() => setViewMode('card')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: '700',
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor: viewMode === 'card' ? '#ffffff' : 'transparent',
                    color: viewMode === 'card' ? '#0c3d6c' : '#ffffff',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <Grid size={14} /> {t('quickOrder.cards', 'Cards')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container" style={{ marginTop: '16px' }}>
        {/* Retailer Information Bar */}
        <div
          style={{
            backgroundColor: 'var(--bg-card)',
            borderRadius: '10px',
            padding: '10px 16px',
            marginBottom: '14px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
            border: '1px solid var(--border-light)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  backgroundColor: '#eff6ff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#1b75bc',
                  border: '1px solid #bfdbfe'
                }}
              >
                <Store size={18} />
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '0.95rem', fontWeight: '800', color: '#0f172a' }}>
                    {shopName.trim() ? shopName : t('quickOrder.storeProfile', 'Set Retailer Store Profile')}
                  </span>
                  <span style={{ fontSize: '0.7rem', backgroundColor: '#dcfce7', color: '#15803d', fontWeight: '700', padding: '1px 6px', borderRadius: '10px' }}>
                    Wholesale B2B
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.78rem', color: '#64748b', marginTop: '1px', flexWrap: 'wrap' }}>
                  <span><strong>{t('quickOrder.mobile', 'Mobile:')}</strong> {retailerMobile || 'Not configured'}</span>
                  {gstin && <span><strong>{t('quickOrder.gstin', 'GSTIN:')}</strong> {gstin}</span>}
                  <span><strong>{t('quickOrder.dispatchDesk', 'Dispatch Desk:')}</strong> +91 {destinationWhatsApp}</span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                onClick={() => setShowConfig(!showConfig)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  fontWeight: '700',
                  backgroundColor: showConfig ? '#e2e8f0' : '#f1f5f9',
                  color: '#334155',
                  border: '1px solid #cbd5e1',
                  cursor: 'pointer'
                }}
              >
                {showConfig ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                {showConfig ? t('quickOrder.hideProfileFields', 'Hide Profile Fields') : t('quickOrder.editBookingDetails', 'Edit Booking Details')}
              </button>
            </div>
          </div>

          {/* Expandable Retailer Form Configuration */}
          {showConfig && (
            <div
              style={{
                marginTop: '16px',
                paddingTop: '16px',
                borderTop: '1px solid #f1f5f9',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                gap: '12px'
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                  {t('quickOrder.chemistStoreName', 'Chemist / Store Name')} <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Shanti Medical Store"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                  {t('quickOrder.retailerMobileNumber', 'Retailer Mobile Number')} <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  value={retailerMobile}
                  onChange={(e) => setRetailerMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                  Retailer Email (Optional)
                </label>
                <input
                  type="email"
                  placeholder="e.g. pharmacy@gmail.com"
                  value={retailerEmail}
                  onChange={(e) => setRetailerEmail(e.target.value.toLowerCase())}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                  GSTIN Number (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 24AAACS1234F1Z5"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    textTransform: 'uppercase'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                  Destination WhatsApp Desk
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  placeholder="9316566894"
                  value={destinationWhatsApp}
                  onChange={(e) => setDestinationWhatsApp(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem'
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Filters & Search Header */}
        <div
          style={{
            backgroundColor: 'var(--bg-card)',
            borderRadius: '12px',
            padding: '14px',
            marginBottom: '18px',
            boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
            border: '1px solid var(--border-light)',
            minWidth: 0,
            maxWidth: '100%',
            boxSizing: 'border-box',
            overflow: 'hidden'
          }}
        >
          {/* Top Search & Company Filter Row */}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '12px', minWidth: 0 }}>
            <div style={{ flex: '1 1 220px', minWidth: 0, width: '100%', position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
              <input
                type="text"
                className="no-uppercase quickorder-search-input"
                data-no-uppercase="true"
                placeholder="Search medicine, brand, composition..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '9px 34px 9px 36px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-light)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-dark)',
                  fontSize: '0.88rem',
                  outline: 'none',
                  textTransform: 'none'
                }}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8' }}
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {/* Company Dropdown Filter */}
            <div style={{ flex: '1 1 160px', minWidth: 0 }}>
              <select
                value={selectedCompany}
                onChange={(e) => setSelectedCompany(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-light)',
                  backgroundColor: 'var(--bg-input)',
                  fontSize: '0.88rem',
                  fontWeight: '600',
                  color: 'var(--text-dark)'
                }}
              >
                {companiesList.map((comp) => (
                  <option key={comp} value={comp}>
                    {comp === 'All' ? t('quickOrder.allCompanies', 'All Companies') : comp}
                  </option>
                ))}
              </select>
            </div>

            {/* Only In-Cart Items Toggle Button */}
            <button
              onClick={() => setShowOnlySelected(!showOnlySelected)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 15px',
                borderRadius: '8px',
                fontSize: '0.85rem',
                fontWeight: '700',
                cursor: 'pointer',
                backgroundColor: showOnlySelected ? '#0c3d6c' : '#f1f5f9',
                color: showOnlySelected ? '#ffffff' : '#334155',
                border: showOnlySelected ? '1px solid #0c3d6c' : '1px solid #cbd5e1',
                transition: 'all 0.2s ease'
              }}
            >
              <ShoppingCart size={15} />
              <span>{t('quickOrder.inCart', 'In-Cart')} ({commercialBilling.totalSelectedItems})</span>
            </button>

            {/* Clear All Filters Button */}
            {(searchQuery || selectedCompany !== 'All' || selectedForm !== 'All' || showOnlySelected) && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCompany('All');
                  setSelectedForm('All');
                  setShowOnlySelected(false);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  fontWeight: '600',
                  color: '#dc2626',
                  backgroundColor: '#fee2e2',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                <RotateCcw size={13} /> {t('quickOrder.resetFilters', 'Reset Filters')}
              </button>
            )}
          </div>

          {/* Formulation Form Filter Pills */}
          <div style={{ minWidth: 0, maxWidth: '100%' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>
              Filter by Formulation Form:
            </div>
            <div
              className="touch-scroll-row no-scrollbar"
              style={{
                display: 'flex',
                gap: '6px',
                overflowX: 'auto',
                paddingBottom: '4px',
                WebkitOverflowScrolling: 'touch',
                whiteSpace: 'nowrap',
                width: '100%',
                maxWidth: '100%',
                minWidth: 0
              }}
            >
              {formsList.map((formName) => {
                const isSelected = selectedForm.toLowerCase() === formName.toLowerCase();
                return (
                  <button
                    key={formName}
                    onClick={() => setSelectedForm(formName)}
                    style={{
                      flexShrink: 0,
                      padding: '5px 12px',
                      borderRadius: '6px',
                      fontSize: '0.78rem',
                      fontWeight: isSelected ? '700' : '600',
                      border: isSelected ? '1px solid var(--primary-blue, #0a365c)' : '1px solid var(--border-light, #dce3ec)',
                      backgroundColor: isSelected ? 'var(--primary-blue, #0a365c)' : 'var(--bg-surface, #ffffff)',
                      color: isSelected ? '#ffffff' : 'var(--text-medium)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {formName}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Main 2-Column Portal Grid: Matrix / Catalog + Live Commercial Sidebar */}
        <div className="quickorder-matrix-layout" style={{ minWidth: 0, maxWidth: '100%' }}>
          
          {/* LEFT COLUMN: Product Catalog / Matrix Grid */}
          <div id="quickorder-catalog-anchor" style={{ minWidth: 0, maxWidth: '100%' }}>
            {/* Filter Count Subtitle */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ fontSize: '0.85rem', color: '#475569', fontWeight: '600' }}>
                Showing <strong>{pageSize === 'all' ? totalFilteredCount : `${(currentPage - 1) * pageSize + 1} - ${Math.min(currentPage * pageSize, totalFilteredCount)} of ${totalFilteredCount}`}</strong> products
                {selectedCompany !== 'All' && <span> • Company: <strong>{selectedCompany}</strong></span>}
                {selectedForm !== 'All' && <span> • Form: <strong>{selectedForm}</strong></span>}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Box Stepper: Direct type or click <strong>+5 / +10</strong>
              </div>
            </div>

            {/* Catalog Loading Skeleton vs Empty State */}
            {isCatalogLoading ? (
              <div style={{ padding: '16px 0' }}>
                <SkeletonLoader variant={viewMode === 'card' ? 'product-grid' : 'table'} count={8} rows={8} />
              </div>
            ) : filteredProducts.length === 0 ? (
              <div
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderRadius: '12px',
                  padding: '60px 20px',
                  textAlign: 'center',
                  border: '1px solid var(--border-light)'
                }}
              >
                <Package size={48} color="#94a3b8" style={{ margin: '0 auto 12px auto' }} />
                <h3 style={{ fontSize: '1.2rem', color: 'var(--text-dark)', marginBottom: '6px' }}>{t('quickOrder.noMedicinesFound', 'No medicines found')}</h3>
                <p style={{ fontSize: '0.88rem', color: '#64748b', maxWidth: '400px', margin: '0 auto 16px auto' }}>
                  No pharmaceutical formulations matched your current search filters. Try adjusting your query or resetting filters.
                </p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCompany('All');
                    setSelectedForm('All');
                    setShowOnlySelected(false);
                  }}
                  className="btn btn-primary btn-sm"
                >
                  Clear All Filters
                </button>
              </div>
            ) : null}

            {/* TABLE / MATRIX VIEW MODE */}
            {viewMode === 'table' && filteredProducts.length > 0 && (
              <div
                className="quickorder-desktop-table"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderRadius: '12px',
                  overflow: 'hidden',
                  boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
                  border: '1px solid var(--border-light)'
                }}
              >
                <div className="table-responsive" style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '750px' }}>
                    <thead>
                      <tr style={{ backgroundColor: 'var(--bg-surface-elevated)', borderBottom: '2px solid var(--border-light)', color: 'var(--primary-blue)', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        <th style={{ padding: '12px 14px', width: '38%', verticalAlign: 'middle' }}>{t('quickOrder.colProduct', 'Product & Composition')}</th>
                        <th style={{ padding: '12px 12px', width: '16%', verticalAlign: 'middle' }}>{t('quickOrder.colPacking', 'Pack & MOQ')}</th>
                        <th style={{ padding: '12px 12px', width: '18%', verticalAlign: 'middle' }}>{t('quickOrder.colPtr', 'Wholesale PTR & Scheme')}</th>
                        <th style={{ padding: '12px 12px', width: '28%', verticalAlign: 'middle' }}>{t('quickOrder.colQty', 'Box Qty Stepper & Total')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedProducts.map((product) => {
                        const boxQty = getBoxQty(product._id);
                        const isSelected = boxQty > 0;
                        const unitsPerBox = product.unitsPerBox || 10;
                        const totalUnits = boxQty * unitsPerBox;
                        const effectivePtr = getEffectivePtr(product);
                        const effectiveMrp = getEffectiveMrp(product);
                        const lineSubtotal = Math.round(totalUnits * effectivePtr * 100) / 100;
                        const lineGst = Math.round((lineSubtotal * (product.gstRate || 12) / 100) * 100) / 100;
                        const lineTotal = Math.round((lineSubtotal + lineGst) * 100) / 100;
                        const cleanComp = cleanPharmaText(product.composition, '');
                        const cleanCompany = cleanPharmaText(product.company || product.brand, 'Daxia Healthcare');
                        const cleanForm = cleanPharmaText(product.form, 'Tablet');
                        const cleanPacking = cleanPharmaText(product.packing, `${unitsPerBox} Units/Box`);
                        const isDaxia = cleanCompany.toUpperCase().includes('DAXIA');
                        const isMoqViolated = isSelected && boxQty < (product.minReorderQty || 1);

                        return (
                          <tr
                            key={product._id}
                            style={{
                              borderBottom: '1px solid var(--border-light)',
                              backgroundColor: isSelected ? 'rgba(52, 211, 153, 0.12)' : 'transparent',
                              transition: 'background-color 0.15s ease'
                            }}
                          >
                            {/* Column 1: Product & Composition */}
                            <td style={{ padding: '14px 14px', verticalAlign: 'middle' }}>
                              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setBoxQty(product._id, product.minReorderQty || 1);
                                    } else {
                                      setBoxQty(product._id, 0);
                                    }
                                  }}
                                  style={{ marginTop: '3px', cursor: 'pointer', accentColor: '#0c3d6c' }}
                                />
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                    <span style={{ fontWeight: '800', color: '#0f172a', fontSize: '0.92rem' }}>
                                      {product.name}
                                    </span>
                                    {isDaxia ? (
                                      <span style={{ fontSize: '0.7rem', fontWeight: '800', backgroundColor: '#0c3d6c', color: '#ffffff', padding: '1px 6px', borderRadius: '4px' }}>
                                        DAXIA
                                      </span>
                                    ) : (
                                      <span style={{ fontSize: '0.7rem', fontWeight: '700', backgroundColor: '#f1f5f9', color: '#475569', padding: '1px 6px', borderRadius: '4px' }}>
                                        {cleanCompany}
                                      </span>
                                    )}
                                  </div>

                                  {cleanComp && (
                                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px', lineHeight: '1.3' }}>
                                      {cleanComp}
                                    </div>
                                  )}

                                  <div style={{ display: 'flex', gap: '6px', marginTop: '5px', flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '0.7rem', fontWeight: '600', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '1px 7px', borderRadius: '10px' }}>
                                      {cleanForm}
                                    </span>
                                    <span style={{ fontSize: '0.7rem', fontWeight: '600', backgroundColor: '#f0fdf4', color: '#15803d', padding: '1px 7px', borderRadius: '10px' }}>
                                      {product.qualitySpecs || 'WHO-GMP Certified'}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Column 2: Pack & MOQ */}
                            <td style={{ padding: '14px 12px', verticalAlign: 'middle' }}>
                              <div style={{ fontSize: '0.82rem', fontWeight: '700', color: '#334155' }}>
                                {cleanPacking}
                              </div>
                              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
                                {unitsPerBox} units / box
                              </div>
                              <div style={{ marginTop: '5px' }}>
                                <span
                                  style={{
                                    fontSize: '0.7rem',
                                    fontWeight: '700',
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    backgroundColor: isMoqViolated ? '#fee2e2' : '#f8fafc',
                                    color: isMoqViolated ? '#dc2626' : '#64748b',
                                    border: isMoqViolated ? '1px solid #f87171' : '1px solid #e2e8f0'
                                  }}
                                >
                                  MOQ: {product.minReorderQty || 1} Box{(product.minReorderQty || 1) > 1 ? 'es' : ''}
                                </span>
                              </div>
                            </td>

                            {/* Column 3: PTR & Schemes */}
                            <td style={{ padding: '14px 12px', verticalAlign: 'middle' }}>
                              {isLoggedIn ? (
                                <>
                                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                                    <span style={{ fontSize: '0.95rem', fontWeight: '800', color: '#0c3d6c' }}>
                                      {effectivePtr > 0 ? `₹${effectivePtr.toFixed(2)}` : 'Rate on Request'}
                                    </span>
                                    {effectiveMrp > effectivePtr && (
                                      <span style={{ fontSize: '0.75rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                                        ₹{effectiveMrp.toFixed(2)}
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                                    GST: {product.gstRate || 12}%
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                                    <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '700' }}>MRP:</span>
                                    <span style={{ fontSize: '0.95rem', fontWeight: '800', color: '#1e293b' }}>
                                      {effectiveMrp > 0 ? `₹${effectiveMrp.toFixed(2)}` : 'Quote on Request'}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={openAuth}
                                    style={{
                                      marginTop: '4px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px',
                                      fontSize: '0.7rem',
                                      fontWeight: '700',
                                      color: '#0c3d6c',
                                      backgroundColor: '#eff6ff',
                                      border: '1px solid #bfdbfe',
                                      borderRadius: '4px',
                                      padding: '2px 6px',
                                      cursor: 'pointer'
                                    }}
                                    title="Login to view wholesale PTR rate"
                                  >
                                    <Lock size={10} /> Login for PTR
                                  </button>
                                </>
                              )}

                              {product.scheme && (
                                <div style={{ marginTop: '4px' }}>
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px',
                                      fontSize: '0.72rem',
                                      fontWeight: '800',
                                      backgroundColor: '#ffedd5',
                                      color: '#ea580c',
                                      padding: '2px 7px',
                                      borderRadius: '4px',
                                      border: '1px solid #fed7aa'
                                    }}
                                  >
                                    <Flame size={11} /> {product.scheme}
                                  </span>
                                </div>
                              )}
                            </td>

                            {/* Column 4: Stepper & Calculated Total */}
                            <td style={{ padding: '14px 12px', verticalAlign: 'middle' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                {/* Stepper Box */}
                                <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid #cbd5e1', borderRadius: '6px', overflow: 'hidden', backgroundColor: '#ffffff', height: '30px' }}>
                                  <button
                                    onClick={() => decrementBoxQty(product._id)}
                                    disabled={boxQty === 0}
                                    style={{
                                      width: '28px',
                                      height: '30px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      backgroundColor: boxQty === 0 ? '#f1f5f9' : '#e2e8f0',
                                      border: 'none',
                                      cursor: boxQty === 0 ? 'not-allowed' : 'pointer',
                                      color: '#334155'
                                    }}
                                  >
                                    <Minus size={13} />
                                  </button>
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    min="0"
                                    value={boxQty === 0 ? '' : boxQty}
                                    placeholder="0"
                                    onChange={(e) => setBoxQty(product._id, e.target.value)}
                                    style={{
                                      width: '45px',
                                      height: '30px',
                                      lineHeight: '30px',
                                      textAlign: 'center',
                                      border: 'none',
                                      fontSize: '0.88rem',
                                      fontWeight: '700',
                                      outline: 'none',
                                      padding: 0,
                                      margin: 0,
                                      color: boxQty > 0 ? '#0c3d6c' : '#94a3b8'
                                    }}
                                  />
                                  <button
                                    onClick={() => incrementBoxQty(product._id)}
                                    style={{
                                      width: '28px',
                                      height: '30px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      backgroundColor: '#0c3d6c',
                                      border: 'none',
                                      cursor: 'pointer',
                                      color: '#ffffff'
                                    }}
                                  >
                                    <Plus size={13} />
                                  </button>
                                </div>

                                {/* Quick Add Badges */}
                                <button
                                  onClick={() => incrementBoxQty(product._id, 5)}
                                  title="Add +5 Boxes"
                                  style={{
                                    height: '30px',
                                    padding: '0 10px',
                                    borderRadius: '6px',
                                    fontSize: '0.75rem',
                                    fontWeight: '700',
                                    backgroundColor: '#f1f5f9',
                                    color: '#475569',
                                    border: '1px solid #cbd5e1',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                  }}
                                >
                                  +5
                                </button>
                                <button
                                  onClick={() => incrementBoxQty(product._id, 10)}
                                  title="Add +10 Boxes"
                                  style={{
                                    height: '30px',
                                    padding: '0 10px',
                                    borderRadius: '6px',
                                    fontSize: '0.75rem',
                                    fontWeight: '700',
                                    backgroundColor: '#f1f5f9',
                                    color: '#475569',
                                    border: '1px solid #cbd5e1',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                  }}
                                >
                                  +10
                                </button>
                                <button
                                  onClick={() => setMoqQty(product)}
                                  title={`Set to MOQ (${product.minReorderQty || 1})`}
                                  style={{
                                    height: '30px',
                                    padding: '0 10px',
                                    borderRadius: '6px',
                                    fontSize: '0.75rem',
                                    fontWeight: '700',
                                    backgroundColor: '#eff6ff',
                                    color: '#1b75bc',
                                    border: '1px solid #bfdbfe',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                  }}
                                >
                                  MOQ
                                </button>
                              </div>

                              {/* Calculated Total for line */}
                              {isSelected && (
                                <div style={{ marginTop: '6px', fontSize: '0.78rem' }}>
                                  {isLoggedIn ? (
                                    <>
                                      <span style={{ color: '#475569' }}>
                                        {totalUnits} Units = <strong>₹{lineTotal.toFixed(2)}</strong>
                                      </span>
                                      <span style={{ fontSize: '0.7rem', color: '#64748b', marginLeft: '4px' }}>
                                        (incl. GST)
                                      </span>
                                    </>
                                  ) : (
                                    <span style={{ color: '#475569' }}>
                                      {totalUnits} Units · <button onClick={openAuth} style={{ border: 'none', background: 'transparent', color: '#0c3d6c', fontWeight: '700', cursor: 'pointer', padding: 0 }}>Login for Wholesale Total</button>
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* CARD VIEW MODE / MOBILE SMART CARDS */}
            {filteredProducts.length > 0 && (
              <div 
                className={viewMode === 'card' ? 'quickorder-cards-container' : 'quickorder-mobile-cards-forced'}
                style={{
                  display: viewMode === 'card' ? 'grid' : undefined,
                  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 265px), 1fr))',
                  gap: '14px',
                  width: '100%',
                  minWidth: 0,
                  boxSizing: 'border-box'
                }}
              >
                {paginatedProducts.map((product) => {
                  const boxQty = getBoxQty(product._id);
                  const isSelected = boxQty > 0;
                  const unitsPerBox = product.unitsPerBox || 10;
                  const totalUnits = boxQty * unitsPerBox;
                  const effectivePtr = getEffectivePtr(product);
                  const effectiveMrp = getEffectiveMrp(product);
                  const lineSubtotal = Math.round(totalUnits * effectivePtr * 100) / 100;
                  const lineGst = Math.round((lineSubtotal * (product.gstRate || 12) / 100) * 100) / 100;
                  const lineTotal = Math.round((lineSubtotal + lineGst) * 100) / 100;
                  const cleanComp = cleanPharmaText(product.composition, '');
                  const cleanCompany = cleanPharmaText(product.company || product.brand, 'Daxia Healthcare');
                  const cleanForm = cleanPharmaText(product.form, 'Tablet');
                  const cleanPacking = cleanPharmaText(product.packing, `${unitsPerBox} Units/Box`);
                  const isDaxia = cleanCompany.toUpperCase().includes('DAXIA');

                  return (
                    <div
                      key={product._id}
                      className="quickorder-mobile-card"
                      style={{
                        backgroundColor: isSelected ? 'rgba(15, 118, 110, 0.08)' : 'var(--bg-card)',
                        borderRadius: '10px',
                        padding: '14px',
                        boxShadow: isSelected ? '0 4px 14px rgba(15, 118, 110, 0.14)' : '0 2px 8px rgba(0,0,0,0.03)',
                        border: isSelected ? '2px solid #0f766e' : '1px solid var(--border-light)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        transition: 'transform 0.16s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.16s ease, box-shadow 0.16s ease',
                        minWidth: 0,
                        width: '100%',
                        boxSizing: 'border-box',
                        overflow: 'hidden'
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
                          <span style={{
                            fontSize: '0.70rem', fontWeight: '800',
                            backgroundColor: isDaxia ? '#0c3d6c' : 'var(--bg-surface-alt)',
                            color: isDaxia ? '#ffffff' : 'var(--text-medium)',
                            padding: '2px 8px', borderRadius: '4px',
                            lineHeight: 1.25, wordBreak: 'break-word'
                          }}>
                            {cleanCompany}
                          </span>
                          <span style={{
                            fontSize: '0.70rem', fontWeight: '700',
                            backgroundColor: '#e0f2fe', color: '#0369a1',
                            padding: '2px 8px', borderRadius: '12px',
                            whiteSpace: 'nowrap', flexShrink: 0
                          }}>
                            {cleanForm}
                          </span>
                        </div>

                        <h3 style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--text-dark)', margin: '8px 0 4px 0', lineHeight: '1.3', minHeight: '2.5rem', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', wordBreak: 'break-word' }}>
                          {product.name}
                        </h3>

                        <div style={{ fontSize: '0.76rem', color: '#64748b', marginBottom: '8px', minHeight: cleanComp ? '1.3rem' : '0.4rem', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', wordBreak: 'break-word' }} title={cleanComp}>
                          {cleanComp || null}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '0.76rem', color: 'var(--text-medium)', backgroundColor: 'var(--bg-surface-alt)', padding: '6px 10px', borderRadius: '6px', marginBottom: '10px' }}>
                          <span style={{ minWidth: 0, wordBreak: 'break-word' }}>Pack: <strong>{cleanPacking}</strong></span>
                          <span style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>MOQ: <strong>{product.minReorderQty || 1} Box</strong></span>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                          {isLoggedIn ? (
                            <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '1.12rem', fontWeight: '800', color: 'var(--primary-blue)' }} className="tabular-nums">
                                {effectivePtr > 0 ? `₹${effectivePtr.toFixed(2)}` : 'Rate on Request'}
                              </span>
                              {effectiveMrp > effectivePtr && (
                                <span style={{ fontSize: '0.76rem', color: '#94a3b8', textDecoration: 'line-through' }} className="tabular-nums">
                                  ₹{effectiveMrp.toFixed(2)}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div>
                              <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '700', marginRight: '4px' }}>MRP:</span>
                              <span style={{ fontSize: '1.08rem', fontWeight: '800', color: 'var(--text-dark)' }}>
                                {effectiveMrp > 0 ? `₹${effectiveMrp.toFixed(2)}` : 'Quote on Request'}
                              </span>
                              <button
                                type="button"
                                onClick={openAuth}
                                style={{
                                  display: 'block',
                                  marginTop: '3px',
                                  fontSize: '0.7rem',
                                  fontWeight: '700',
                                  color: '#0c3d6c',
                                  backgroundColor: '#eff6ff',
                                  border: '1px solid #bfdbfe',
                                  borderRadius: '4px',
                                  padding: '2px 6px',
                                  cursor: 'pointer'
                                }}
                              >
                                <Lock size={11} style={{ marginRight: '3px', verticalAlign: 'middle' }} /> Login for PTR
                              </button>
                            </div>
                          )}
                          {product.scheme && (
                            <span style={{ fontSize: '0.70rem', fontWeight: '800', backgroundColor: '#ffedd5', color: '#ea580c', padding: '2px 6px', borderRadius: '4px', whiteSpace: 'nowrap' }}>
                              {product.scheme}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Card Stepper & Action */}
                      <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#ffffff', height: '34px', flexShrink: 0 }}>
                            <button
                              type="button"
                              onClick={() => decrementBoxQty(product._id)}
                              disabled={boxQty === 0}
                              style={{ width: '32px', height: '34px', minHeight: '34px', padding: 0, border: 'none', backgroundColor: boxQty === 0 ? '#f1f5f9' : '#e2e8f0', color: '#0f172a', cursor: boxQty === 0 ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                              aria-label="Decrease boxes"
                            >
                              <Minus size={13} />
                            </button>
                            <input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              className="stepper-qty-input"
                              value={boxQty === 0 ? '' : boxQty}
                              placeholder="0"
                              onChange={(e) => setBoxQty(product._id, e.target.value)}
                              style={{ width: '44px', height: '34px', minHeight: '34px', lineHeight: '34px', padding: 0, margin: 0, textAlign: 'center', border: 'none', fontWeight: '800', fontSize: '0.9rem', outline: 'none', color: '#0c3d6c', backgroundColor: '#ffffff' }}
                              aria-label="Box quantity"
                            />
                            <button
                              type="button"
                              onClick={() => incrementBoxQty(product._id)}
                              style={{ width: '32px', height: '34px', minHeight: '34px', padding: 0, border: 'none', backgroundColor: '#0c3d6c', color: '#ffffff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                              aria-label="Increase boxes"
                            >
                              <Plus size={13} />
                            </button>
                          </div>

                          <div style={{ display: 'flex', gap: '5px', alignItems: 'center', flexShrink: 0 }}>
                            <button
                              type="button"
                              onClick={() => incrementBoxQty(product._id, 5)}
                              style={{ height: '34px', minHeight: '34px', padding: '0 9px', borderRadius: '6px', fontSize: '0.74rem', fontWeight: '700', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', cursor: 'pointer' }}
                            >
                              +5
                            </button>
                            <button
                              type="button"
                              onClick={() => incrementBoxQty(product._id, 10)}
                              style={{ height: '34px', minHeight: '34px', padding: '0 9px', borderRadius: '6px', fontSize: '0.74rem', fontWeight: '700', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', cursor: 'pointer' }}
                            >
                              +10
                            </button>
                            <button
                              type="button"
                              onClick={() => setMoqQty(product)}
                              style={{ height: '34px', minHeight: '34px', padding: '0 8px', borderRadius: '6px', fontSize: '0.72rem', fontWeight: '700', backgroundColor: '#eff6ff', color: '#0c3d6c', border: '1px solid #bfdbfe', cursor: 'pointer' }}
                            >
                              MOQ
                            </button>
                          </div>
                        </div>

                        {isSelected && (
                          <div style={{ marginTop: '8px', fontSize: '0.8rem', fontWeight: '700', color: '#15803d', display: 'flex', justifyContent: 'space-between' }}>
                            <span>{totalUnits} Units</span>
                            {isLoggedIn ? (
                              <span>₹{lineTotal.toFixed(2)} (inc. GST)</span>
                            ) : (
                              <button onClick={openAuth} style={{ border: 'none', background: 'transparent', color: '#0c3d6c', fontWeight: '700', cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <Lock size={11} /> Login for Total
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* SMART PAGINATION BAR */}
            {filteredProducts.length > 0 && (
              <div
                id="quickorder-pagination-bar"
                style={{
                  marginTop: '18px',
                  padding: '12px 18px',
                  backgroundColor: '#ffffff',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}
              >
                {/* Item range info & Page Size Selector */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.84rem', color: '#475569', fontWeight: '600' }}>
                    {pageSize === 'all' ? (
                      <>Showing all <strong>{totalFilteredCount}</strong> medicines</>
                    ) : (
                      <>
                        Showing <strong>{(currentPage - 1) * pageSize + 1}</strong> – <strong>{Math.min(currentPage * pageSize, totalFilteredCount)}</strong> of <strong>{totalFilteredCount}</strong> medicines
                      </>
                    )}
                  </span>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Show:</span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        const val = e.target.value === 'all' ? 'all' : Number(e.target.value);
                        setPageSize(val);
                        setCurrentPage(1);
                      }}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#f8fafc',
                        fontSize: '0.82rem',
                        fontWeight: '700',
                        color: '#0c3d6c',
                        cursor: 'pointer'
                      }}
                    >
                      <option value={25}>25 / page</option>
                      <option value={50}>50 / page</option>
                      <option value={100}>100 / page</option>
                      <option value="all">All ({totalFilteredCount})</option>
                    </select>
                  </div>
                </div>

                {/* Page number buttons (if not 'all' and totalPages > 1) */}
                {pageSize !== 'all' && totalPages > 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <button
                      onClick={() => {
                        setCurrentPage((prev) => Math.max(prev - 1, 1));
                        const el = document.getElementById('quickorder-catalog-anchor');
                        if (el) el.scrollIntoView({ behavior: 'smooth' });
                      }}
                      disabled={currentPage === 1}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: currentPage === 1 ? '#f8fafc' : '#ffffff',
                        color: currentPage === 1 ? '#94a3b8' : '#0c3d6c',
                        fontWeight: '700',
                        fontSize: '0.8rem',
                        cursor: currentPage === 1 ? 'not-allowed' : 'pointer'
                      }}
                    >
                      ‹ Prev
                    </button>

                    {getPaginationNumbers().map((num, idx) => {
                      if (num === '...') {
                        return <span key={`ellipsis-${idx}`} style={{ padding: '0 4px', color: '#94a3b8', fontSize: '0.85rem' }}>…</span>;
                      }
                      const isCur = num === currentPage;
                      return (
                        <button
                          key={num}
                          onClick={() => {
                            setCurrentPage(num);
                            const el = document.getElementById('quickorder-catalog-anchor');
                            if (el) el.scrollIntoView({ behavior: 'smooth' });
                          }}
                          style={{
                            minWidth: '32px',
                            height: '32px',
                            padding: '0 6px',
                            borderRadius: '6px',
                            border: isCur ? '1px solid #0c3d6c' : '1px solid #e2e8f0',
                            backgroundColor: isCur ? '#0c3d6c' : '#ffffff',
                            color: isCur ? '#ffffff' : '#334155',
                            fontWeight: isCur ? '800' : '600',
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          {num}
                        </button>
                      );
                    })}

                    <button
                      onClick={() => {
                        setCurrentPage((prev) => Math.min(prev + 1, totalPages));
                        const el = document.getElementById('quickorder-catalog-anchor');
                        if (el) el.scrollIntoView({ behavior: 'smooth' });
                      }}
                      disabled={currentPage === totalPages}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: currentPage === totalPages ? '#f8fafc' : '#ffffff',
                        color: currentPage === totalPages ? '#94a3b8' : '#0c3d6c',
                        fontWeight: '700',
                        fontSize: '0.8rem',
                        cursor: currentPage === totalPages ? 'not-allowed' : 'pointer'
                      }}
                    >
                      Next ›
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Live Commercial Wholesale Billing Sidebar */}
          <div className="sticky-form-desktop" style={{ position: 'sticky', top: '90px', minWidth: 0, maxWidth: '100%' }}>
            <div
              style={{
                backgroundColor: 'var(--bg-card)',
                borderRadius: '14px',
                padding: '16px',
                boxShadow: 'var(--card-shadow)',
                border: '1px solid var(--border-light)',
                minWidth: 0,
                maxWidth: '100%',
                boxSizing: 'border-box',
                overflow: 'hidden'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-light)', paddingBottom: '12px', marginBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShoppingCart size={20} color="var(--primary-blue)" />
                  <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--primary-blue)', margin: 0 }}>
                    Commercial Billing
                  </h3>
                </div>
                {commercialBilling.totalSelectedItems > 0 && (
                  <button
                    onClick={() => setShowClearConfirm(true)}
                    title="Reset order"
                    style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: '700', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                  >
                    <RotateCcw size={12} /> {t('quickOrder.clearOrder', 'Clear')}
                  </button>
                )}
              </div>

              {/* Order Item Count Metrics */}
              <div className="np-quickorder-metrics" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginBottom: '16px' }}>
                <div style={{ backgroundColor: 'var(--bg-surface-alt)', padding: '8px 10px', borderRadius: '8px', textAlign: 'center', border: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-light)', fontWeight: '600' }}>{t('quickOrder.selected', 'Selected')}</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--primary-blue)' }}>{commercialBilling.totalSelectedItems}</div>
                </div>
                <div style={{ backgroundColor: 'var(--bg-surface-alt)', padding: '8px 10px', borderRadius: '8px', textAlign: 'center', border: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-light)', fontWeight: '600' }}>{t('quickOrder.boxes', 'Boxes')}</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--primary-blue)' }}>{commercialBilling.totalBoxes}</div>
                </div>
                <div style={{ backgroundColor: 'var(--bg-surface-alt)', padding: '8px 10px', borderRadius: '8px', textAlign: 'center', border: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-light)', fontWeight: '600' }}>{t('quickOrder.units', 'Units')}</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--primary-blue)' }}>{commercialBilling.totalUnits}</div>
                </div>
              </div>

              {/* Line items preview / breakdown */}
              <div style={{ borderBottom: '1px dashed #cbd5e1', paddingBottom: '12px', marginBottom: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.85rem', color: '#475569', marginBottom: '6px' }}>
                  <span style={{ minWidth: 0 }}>{t('quickOrder.taxableSubtotal', 'Taxable Subtotal (PTR)')}</span>
                  <span style={{ fontWeight: '700', color: '#0f172a', flexShrink: 0 }} className="tabular-nums">₹{commercialBilling.taxableSubtotal.toFixed(2)}</span>
                </div>

                {commercialBilling.gst12Amount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.8rem', color: '#64748b', marginBottom: '4px' }}>
                    <span>GST @ 12%</span>
                    <span style={{ flexShrink: 0 }} className="tabular-nums">+₹{commercialBilling.gst12Amount.toFixed(2)}</span>
                  </div>
                )}

                {commercialBilling.gst18Amount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.8rem', color: '#64748b', marginBottom: '4px' }}>
                    <span>GST @ 18%</span>
                    <span style={{ flexShrink: 0 }} className="tabular-nums">+₹{commercialBilling.gst18Amount.toFixed(2)}</span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.82rem', color: '#475569', marginTop: '4px' }}>
                  <span style={{ minWidth: 0 }}>{t('quickOrder.totalGst', 'Total GST Tax Amount')}</span>
                  <span style={{ fontWeight: '600', flexShrink: 0 }} className="tabular-nums">₹{commercialBilling.totalGstAmount.toFixed(2)}</span>
                </div>
              </div>

              {/* Trade Scheme Savings Estimate */}
              {commercialBilling.totalSchemeBonusUnits > 0 && (
                <div
                  style={{
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    borderRadius: '8px',
                    padding: '10px 12px',
                    marginBottom: '14px',
                    fontSize: '0.82rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#047857', fontWeight: '800' }}>
                    <Tag size={15} /> Trade Scheme Bonus Earned
                  </div>
                  <div style={{ color: '#065f46', marginTop: '3px', fontSize: '0.78rem' }}>
                    • Free Bonus Units: <strong>+{commercialBilling.totalSchemeBonusUnits} Units</strong> ({commercialBilling.totalSchemeBonusBoxes} Free Boxes)
                  </div>
                  <div style={{ color: '#065f46', fontSize: '0.78rem' }}>
                    • Estimated Scheme Benefit: <strong>₹{commercialBilling.totalSchemeSavings.toFixed(2)}</strong>
                  </div>
                </div>
              )}

              {/* MOQ Warnings Alert */}
              {commercialBilling.moqWarnings.length > 0 && (
                <div
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: '8px',
                    padding: '10px 12px',
                    marginBottom: '14px',
                    fontSize: '0.78rem',
                    color: '#92400e'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: '700', marginBottom: '4px' }}>
                    <AlertTriangle size={14} color="#d97706" /> MOQ Minimum Order Alerts ({commercialBilling.moqWarnings.length})
                  </div>
                  {commercialBilling.moqWarnings.slice(0, 2).map((w) => (
                    <div key={w.productId} style={{ fontSize: '0.72rem', marginTop: '2px' }}>
                      • {w.name}: <strong>{w.current} / {w.required} req.</strong>
                    </div>
                  ))}
                </div>
              )}

              {/* Grand Commercial Total Display */}
              <div
                style={{
                  backgroundColor: '#f0fdf4',
                  border: '2px solid #86efac',
                  borderRadius: '10px',
                  padding: '12px',
                  marginBottom: '16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  flexWrap: 'wrap'
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.74rem', color: '#166534', fontWeight: '700', textTransform: 'uppercase' }}>
                    Grand Commercial Total
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#15803d' }}>{t('quickOrder.inclusiveTaxes', 'Inclusive of all Taxes')}</div>
                </div>
                <div style={{ fontSize: isLoggedIn ? '1.35rem' : '1rem', fontWeight: '900', color: '#15803d', flexShrink: 0 }} className="tabular-nums">
                    {isLoggedIn ? (
                      `₹${commercialBilling.grandTotal.toFixed(2)}`
                    ) : (
                      <button onClick={openAuth} style={{ border: 'none', background: '#dcfce7', color: '#166534', padding: '4px 10px', borderRadius: '6px', fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Lock size={12} /> {t('quickOrder.loginForPtrTotal', 'Login for PTR Total')}
                      </button>
                    )}
                  </div>
              </div>

              {/* Multi-Channel Action Buttons */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                {/* 0. Proceed to Full Checkout (Address + Payment + Order Tracking) */}
                <button
                  onClick={() => navigate('/checkout')}
                  disabled={commercialBilling.totalSelectedItems === 0}
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '8px',
                    fontSize: '0.92rem',
                    fontWeight: '800',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    backgroundColor: '#ea580c',
                    color: '#ffffff',
                    border: 'none',
                    cursor: commercialBilling.totalSelectedItems === 0 ? 'not-allowed' : 'pointer',
                    opacity: commercialBilling.totalSelectedItems === 0 ? 0.6 : 1,
                    boxShadow: '0 4px 12px rgba(234, 88, 12, 0.25)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <CreditCard size={16} /> Proceed to Checkout →
                </button>

                {/* 1. Send Order on WhatsApp */}
                <button
                  onClick={handleWhatsAppBooking}
                  disabled={isSubmitting || commercialBilling.totalSelectedItems === 0}
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '8px',
                    fontSize: '0.92rem',
                    fontWeight: '800',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    backgroundColor: '#16a34a',
                    color: '#ffffff',
                    border: 'none',
                    cursor: commercialBilling.totalSelectedItems === 0 ? 'not-allowed' : 'pointer',
                    opacity: commercialBilling.totalSelectedItems === 0 ? 0.6 : 1,
                    boxShadow: '0 4px 12px rgba(22, 163, 74, 0.25)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <Send size={16} /> {t('quickOrder.sendOrderWhatsApp', 'Send Order on WhatsApp')}
                </button>

                {/* 2. Download CSV / Excel */}
                <button
                  onClick={handleExportCSV}
                  disabled={commercialBilling.totalSelectedItems === 0}
                  style={{
                    width: '100%',
                    padding: '10px',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    fontWeight: '700',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    backgroundColor: '#0c3d6c',
                    color: '#ffffff',
                    border: 'none',
                    cursor: commercialBilling.totalSelectedItems === 0 ? 'not-allowed' : 'pointer',
                    opacity: commercialBilling.totalSelectedItems === 0 ? 0.6 : 1,
                    transition: 'all 0.2s ease'
                  }}
                >
                  <FileSpreadsheet size={15} /> {t('quickOrder.downloadExcel', 'Download CSV / Excel')}
                </button>

                <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  {/* 3. Print Invoice */}
                  <button
                    onClick={handlePrintInvoice}
                    disabled={commercialBilling.totalSelectedItems === 0}
                    style={{
                      padding: '9px 6px',
                      borderRadius: '8px',
                      fontSize: '0.78rem',
                      fontWeight: '700',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      backgroundColor: '#f8fafc',
                      color: '#334155',
                      border: '1px solid #cbd5e1',
                      cursor: commercialBilling.totalSelectedItems === 0 ? 'not-allowed' : 'pointer',
                      minWidth: 0
                    }}
                  >
                    <Printer size={14} style={{ flexShrink: 0 }} /> <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t('quickOrder.printInvoice', 'Print Invoice')}</span>
                  </button>

                  {/* 4. Send via Email */}
                  <button
                    onClick={handleSendEmail}
                    disabled={commercialBilling.totalSelectedItems === 0}
                    style={{
                      padding: '9px 6px',
                      borderRadius: '8px',
                      fontSize: '0.78rem',
                      fontWeight: '700',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      backgroundColor: '#f8fafc',
                      color: '#334155',
                      border: '1px solid #cbd5e1',
                      cursor: commercialBilling.totalSelectedItems === 0 ? 'not-allowed' : 'pointer',
                      minWidth: 0
                    }}
                  >
                    <Mail size={14} style={{ flexShrink: 0 }} /> <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Email PO</span>
                  </button>
                </div>
              </div>

              {/* Delivery / Wholesale Trust Strip */}
              <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #f1f5f9', fontSize: '0.72rem', color: '#64748b', lineHeight: '1.4' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '3px', color: '#0c3d6c', fontWeight: '700' }}>
                  <ShieldCheck size={14} color="#16a34a" /> 100% Genuine Wholesale Guarantee
                </div>
                Orders are processed directly from Niyansh Pharma Rajkot Warehouse with complete batch documentation and GST tax invoice.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* FLOATING STICKY MOBILE ACTION BAR (Screens <= 992px) */}
      {commercialBilling.totalSelectedItems > 0 && (
        <div className="quickorder-mobile-sticky-bar">
          <div className="quickorder-mobile-bar-content">
            <div
              onClick={() => setIsMobileSummaryOpen(true)}
              style={{ cursor: 'pointer', flex: 1, minWidth: 0 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '0.72rem', backgroundColor: '#dcfce7', color: '#166534', fontWeight: '800', padding: '2px 7px', borderRadius: '4px' }}>
                  {commercialBilling.totalSelectedItems} Items
                </span>
                <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600' }}>
                  ({commercialBilling.totalBoxes} Boxes)
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', marginTop: '2px' }}>
                <span style={{ fontSize: isLoggedIn ? '1.15rem' : '0.85rem', fontWeight: '900', color: '#0c3d6c' }}>
                  {isLoggedIn ? (
                    `₹${commercialBilling.grandTotal.toFixed(2)}`
                  ) : (
                    <button onClick={openAuth} style={{ border: 'none', background: '#eff6ff', color: '#0c3d6c', padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Lock size={11} /> Login for Total
                    </button>
                  )}
                </span>
                <span style={{ fontSize: '0.68rem', color: '#16a34a', fontWeight: '700' }}>
                  inc. GST
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                onClick={() => setIsMobileSummaryOpen(true)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  backgroundColor: '#f1f5f9',
                  color: '#0c3d6c',
                  border: '1px solid #cbd5e1',
                  fontWeight: '700',
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <ShoppingCart size={14} /> Bill
              </button>
              <button
                onClick={handleWhatsAppBooking}
                disabled={isSubmitting}
                style={{
                  padding: '9px 14px',
                  borderRadius: '8px',
                  backgroundColor: '#16a34a',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: '800',
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 3px 10px rgba(22, 163, 74, 0.3)'
                }}
              >
                <Send size={14} /> WhatsApp Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MOBILE SUMMARY BOTTOM SHEET DRAWER MODAL */}
      {isMobileSummaryOpen && (
        <div
          className="quickorder-bottom-sheet-overlay"
          onClick={() => setIsMobileSummaryOpen(false)}
        >
          <div
            className="quickorder-bottom-sheet-panel"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShoppingCart size={18} color="#0c3d6c" />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: '#0c3d6c' }}>
                  Commercial Order Summary
                </h3>
                <span style={{ fontSize: '0.72rem', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: '800', padding: '2px 8px', borderRadius: '10px' }}>
                  {commercialBilling.totalSelectedItems} Items
                </span>
              </div>
              <button
                onClick={() => setIsMobileSummaryOpen(false)}
                style={{ border: 'none', background: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Retailer Store Badge */}
            <div style={{ padding: '8px 16px', backgroundColor: '#f1f5f9', borderBottom: '1px solid #e2e8f0', fontSize: '0.75rem', color: '#475569', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 10px' }}>
              <span>Store: <strong>{shopName || 'Retail Chemist'}</strong> ({retailerMobile || 'No mobile'})</span>
              <span>WhatsApp: +91 {destinationWhatsApp}</span>
            </div>

            {/* Line Items Scrollable List */}
            <div style={{ overflowY: 'auto', overscrollBehavior: 'contain', padding: '12px 16px', flex: 1, maxHeight: '42vh' }}>
              {commercialBilling.lineItems.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px 0', color: '#94a3b8' }}>
                  No items in order
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {commercialBilling.lineItems.map((item) => (
                    <div
                      key={item.product}
                      style={{
                        padding: '10px 12px',
                        backgroundColor: '#f8fafc',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px'
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.productName}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px' }}>
                          {item.company} • {item.packing || `${item.unitsPerBox} Units/Box`}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#16a34a', fontWeight: '600' }}>
                          ₹{item.unitPrice.toFixed(2)}/unit × {item.totalUnits} = ₹{item.lineTotal.toFixed(2)}
                        </div>
                        {item.bonusUnits > 0 && (
                          <div style={{ fontSize: '0.7rem', color: '#ea580c', fontWeight: '700' }}>
                            +{item.bonusUnits} Free Bonus Units
                          </div>
                        )}
                      </div>

                      {/* Stepper controls */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid #cbd5e1', borderRadius: '6px', overflow: 'hidden', backgroundColor: '#ffffff' }}>
                          <button
                            onClick={() => decrementBoxQty(item.product)}
                            style={{ width: '26px', height: '28px', border: 'none', backgroundColor: '#e2e8f0', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Minus size={12} />
                          </button>
                          <span style={{ width: '32px', textAlign: 'center', fontSize: '0.82rem', fontWeight: '700' }}>
                            {item.boxes}
                          </span>
                          <button
                            onClick={() => incrementBoxQty(item.product)}
                            style={{ width: '26px', height: '28px', border: 'none', backgroundColor: '#0c3d6c', color: '#ffffff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                        <button
                          onClick={() => setBoxQty(item.product, 0)}
                          title="Remove item"
                          style={{ border: 'none', background: 'none', color: '#ef4444', cursor: 'pointer', padding: '4px' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Financial Summary & Action Panel */}
            <div style={{ borderTop: '1px solid #e2e8f0', padding: '14px 20px', backgroundColor: '#ffffff' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: '#64748b', marginBottom: '4px' }}>
                <span>Taxable PTR Subtotal:</span>
                <span style={{ fontWeight: '700', color: '#0f172a' }}>₹{commercialBilling.taxableSubtotal.toFixed(2)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#64748b', marginBottom: '8px' }}>
                <span>Total GST (12% & 18%):</span>
                <span>+₹{commercialBilling.totalGstAmount.toFixed(2)}</span>
              </div>

              {commercialBilling.totalSchemeSavings > 0 && (
                <div style={{ backgroundColor: '#ecfdf5', padding: '6px 10px', borderRadius: '6px', fontSize: '0.75rem', color: '#065f46', marginBottom: '10px', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Free Scheme Benefit:</span>
                  <span style={{ fontWeight: '800' }}>+{commercialBilling.totalSchemeBonusUnits} Units (₹{commercialBilling.totalSchemeSavings.toFixed(2)})</span>
                </div>
              )}

              {/* Grand Total */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', backgroundColor: '#f0fdf4', border: '1px solid #86efac', borderRadius: '8px', marginBottom: '12px' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: '#166534', fontWeight: '800', textTransform: 'uppercase' }}>Grand Commercial Total</div>
                  <div style={{ fontSize: '0.68rem', color: '#15803d' }}>{commercialBilling.totalBoxes} Boxes ({commercialBilling.totalUnits} Units)</div>
                </div>
                <div style={{ fontSize: isLoggedIn ? '1.35rem' : '0.95rem', fontWeight: '900', color: '#15803d' }}>
                  {isLoggedIn ? (
                    `₹${commercialBilling.grandTotal.toFixed(2)}`
                  ) : (
                    <button onClick={openAuth} style={{ border: 'none', background: '#dcfce7', color: '#166534', padding: '4px 10px', borderRadius: '6px', fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Lock size={11} /> Login for Total
                    </button>
                  )}
                </div>
              </div>

              {/* WhatsApp & Checkout Actions */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <button
                  onClick={() => {
                    setIsMobileSummaryOpen(false);
                    navigate('/checkout');
                  }}
                  disabled={commercialBilling.totalSelectedItems === 0}
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '8px',
                    backgroundColor: '#ea580c',
                    color: '#ffffff',
                    border: 'none',
                    fontWeight: '800',
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 12px rgba(234, 88, 12, 0.25)'
                  }}
                >
                  <CreditCard size={16} /> Proceed to Checkout →
                </button>

                <button
                  onClick={() => {
                    handleWhatsAppBooking();
                    setIsMobileSummaryOpen(false);
                  }}
                  disabled={isSubmitting || commercialBilling.totalSelectedItems === 0}
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '8px',
                    backgroundColor: '#16a34a',
                    color: '#ffffff',
                    border: 'none',
                    fontWeight: '800',
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 12px rgba(22, 163, 74, 0.25)'
                  }}
                >
                  <Send size={16} /> Confirm & Send WhatsApp Order
                </button>

                <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <button
                    onClick={() => {
                      handleExportCSV();
                      setIsMobileSummaryOpen(false);
                    }}
                    style={{
                      padding: '8px',
                      borderRadius: '6px',
                      backgroundColor: '#f1f5f9',
                      border: '1px solid #cbd5e1',
                      color: '#0c3d6c',
                      fontWeight: '700',
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '4px'
                    }}
                  >
                    <FileSpreadsheet size={13} /> Export CSV
                  </button>
                  <button
                    onClick={() => {
                      handlePrintInvoice();
                      setIsMobileSummaryOpen(false);
                    }}
                    style={{
                      padding: '8px',
                      borderRadius: '6px',
                      backgroundColor: '#f1f5f9',
                      border: '1px solid #cbd5e1',
                      color: '#334155',
                      fontWeight: '700',
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '4px'
                    }}
                  >
                    <Printer size={13} /> Print Invoice
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: ORDER BOOKING SUCCESS MODAL */}
      {successModalData && typeof document !== 'undefined' && createPortal(
        <div
          data-lenis-prevent
          data-modal-lock="true"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSuccessModalData(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10050,
            padding: '16px',
            overflow: 'hidden',
            overscrollBehavior: 'contain',
            animation: 'fadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
          }}
        >
          <div
            data-lenis-prevent
            className="np-modal-shell"
            style={{
              backgroundColor: 'var(--bg-card, #ffffff)',
              borderRadius: '14px',
              maxWidth: '520px',
              width: '100%',
              maxHeight: 'min(90dvh, calc(100% - 16px))',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              overscrollBehavior: 'contain',
              padding: '28px',
              boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
              position: 'relative'
            }}
          >
            <button
              onClick={() => setSuccessModalData(null)}
              style={{ position: 'absolute', right: '16px', top: '16px', border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8' }}
            >
              <X size={20} />
            </button>

            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  backgroundColor: '#dcfce7',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px auto',
                  color: '#16a34a'
                }}
              >
                <CheckCircle2 size={36} />
              </div>
              <h2 style={{ fontSize: '1.4rem', fontWeight: '800', color: '#0f172a', margin: '0 0 4px 0' }}>
                Order Booked Successfully!
              </h2>
              <p style={{ fontSize: '0.88rem', color: '#64748b', margin: 0 }}>
                Your B2B order has been generated and queued for wholesale dispatch.
              </p>
            </div>

            {/* Order Details Card */}
            <div
              style={{
                backgroundColor: '#f8fafc',
                borderRadius: '10px',
                padding: '16px',
                marginBottom: '20px',
                border: '1px solid #e2e8f0',
                fontSize: '0.85rem'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ color: '#64748b' }}>Order Number:</span>
                <span style={{ fontWeight: '800', color: '#0c3d6c' }}>{successModalData.orderNumber}</span>
              </div>
              {successModalData.trackingId && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ color: '#64748b' }}>Tracking ID:</span>
                  <span style={{ fontWeight: '800', color: '#0284c7', fontFamily: 'monospace' }}>{successModalData.trackingId}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ color: '#64748b' }}>Store Name:</span>
                <span style={{ fontWeight: '700', color: '#0f172a' }}>{successModalData.shopName}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ color: '#64748b' }}>Items / Boxes:</span>
                <span style={{ fontWeight: '600' }}>
                  {successModalData.itemsCount} Items ({successModalData.totalBoxes} Boxes / {successModalData.totalUnits} Units)
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ color: '#64748b' }}>Booking Time:</span>
                <span>{successModalData.timestamp}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px', borderTop: '1px solid #e2e8f0', fontSize: '1rem', fontWeight: '800', color: '#15803d' }}>
                <span>Grand Total:</span>
                <span>₹{successModalData.grandTotal.toFixed(2)}</span>
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <a
                href={successModalData.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  padding: '12px',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  fontWeight: '700',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  backgroundColor: '#16a34a',
                  color: '#ffffff',
                  textDecoration: 'none'
                }}
              >
                <Send size={16} /> Re-Open WhatsApp Order Dispatch
              </a>

              <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <button
                  onClick={handleExportCSV}
                  style={{
                    padding: '10px',
                    borderRadius: '8px',
                    fontSize: '0.82rem',
                    fontWeight: '700',
                    backgroundColor: '#0c3d6c',
                    color: '#ffffff',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <Download size={14} /> Download CSV
                </button>

                <button
                  onClick={handlePrintInvoice}
                  style={{
                    padding: '10px',
                    borderRadius: '8px',
                    fontSize: '0.82rem',
                    fontWeight: '700',
                    backgroundColor: '#f1f5f9',
                    color: '#334155',
                    border: '1px solid #cbd5e1',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <Printer size={14} /> Print Invoice
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 2: RETAILER OUTSTANDING LEDGER MODAL */}
      {isLedgerOpen && typeof document !== 'undefined' && createPortal(
        <div
          data-lenis-prevent
          data-modal-lock="true"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsLedgerOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10050,
            padding: '16px',
            overflow: 'hidden',
            overscrollBehavior: 'contain',
            animation: 'fadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
          }}
        >
          <div
            data-lenis-prevent
            className="np-modal-shell"
            style={{
              backgroundColor: 'var(--bg-card, #ffffff)',
              borderRadius: '14px',
              maxWidth: '680px',
              width: '100%',
              maxHeight: 'min(90dvh, calc(100% - 16px))',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              overscrollBehavior: 'contain',
              padding: '26px',
              boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
              position: 'relative'
            }}
          >
            <button
              onClick={() => setIsLedgerOpen(false)}
              style={{ position: 'absolute', right: '16px', top: '16px', border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8' }}
            >
              <X size={20} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '8px', backgroundColor: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0369a1' }}>
                <CreditCard size={22} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                  Retailer Outstanding Ledger
                </h2>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  {ledgerData ? `${ledgerData.shopName} (${ledgerData.retailerMobile})` : 'Loading statement...'}
                </div>
              </div>
            </div>

            {ledgerLoading && (
              <div style={{ padding: '16px 0' }}>
                <SkeletonLoader variant="ledger-statement" rows={3} />
              </div>
            )}

            {!ledgerLoading && ledgerData && (
              <div>
                {/* Ledger Financial Summary Tiles */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', marginBottom: '18px' }}>
                  <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', padding: '12px', borderRadius: '10px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: '#b91c1c', fontWeight: '700', textTransform: 'uppercase' }}>Outstanding Due</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: '900', color: '#dc2626', marginTop: '2px' }}>
                      ₹{ledgerData.outstandingBalance?.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '12px', borderRadius: '10px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: '700', textTransform: 'uppercase' }}>Total Paid</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: '900', color: '#16a34a', marginTop: '2px' }}>
                      ₹{ledgerData.totalPaid?.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', padding: '12px', borderRadius: '10px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Total Billed</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: '900', color: '#0c3d6c', marginTop: '2px' }}>
                      ₹{ledgerData.totalBilled?.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div style={{ backgroundColor: 'var(--bg-surface-alt)', border: '1px solid var(--border-light)', padding: '12px', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--primary-blue)', fontWeight: '700', textTransform: 'uppercase' }}>Credit Limit</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--primary-blue)', marginTop: '2px', fontFamily: 'var(--font-family-mono)' }} className="tabular-nums">
                      ₹{ledgerData.creditLimit?.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                {/* Instant UPI Pay Card */}
                <div
                  style={{
                    backgroundColor: '#07223B',
                    borderRadius: '10px',
                    border: '1px solid rgba(255,255,255,0.12)',
                    padding: '16px',
                    color: '#ffffff',
                    marginBottom: '18px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#5eead4', fontWeight: '700' }}>
                      Instant Dues Settlement (0% Surcharge)
                    </div>
                    <div style={{ fontSize: '0.92rem', fontWeight: '700', marginTop: '2px', fontFamily: 'var(--font-family-mono)' }}>
                      UPI ID: 9909923130@kotak (NIYANSH PHARMA)
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#cbd5e1', marginTop: '2px' }}>
                      Pay using Google Pay, PhonePe, Paytm, or BHIM UPI
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <a
                      href={`upi://pay?pa=9909923130@kotak&pn=NIYANSH%20PHARMA&am=${ledgerData.outstandingBalance || 0}&cu=INR&tn=Wholesale%20Ledger%20Settlement`}
                      style={{
                        padding: '9px 16px',
                        backgroundColor: '#0f766e',
                        color: '#ffffff',
                        borderRadius: '6px',
                        fontWeight: '800',
                        fontSize: '0.85rem',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <QrCode size={15} /> Pay via UPI
                    </a>
                  </div>
                </div>

                {/* Recent Invoices Table */}
                <div style={{ marginBottom: '18px' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: '800', color: '#0c3d6c', marginBottom: '8px' }}>
                    Invoices & Due Tracking
                  </div>
                  <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                          <th style={{ padding: '8px 10px' }}>Invoice No</th>
                          <th style={{ padding: '8px 10px' }}>Date</th>
                          <th style={{ padding: '8px 10px' }}>Amount</th>
                          <th style={{ padding: '8px 10px' }}>Balance Due</th>
                          <th style={{ padding: '8px 10px' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(ledgerData.invoices || []).length === 0 ? (
                          <tr>
                            <td colSpan="5" style={{ padding: '15px', textAlign: 'center', color: '#94a3b8' }}>
                              No past invoices found for this account.
                            </td>
                          </tr>
                        ) : (
                          (ledgerData.invoices || []).map((inv, idx) => (
                            <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '8px 10px', fontWeight: '700', color: '#0c3d6c' }}>{inv.invoiceNumber}</td>
                              <td style={{ padding: '8px 10px', color: '#64748b' }}>{new Date(inv.date).toLocaleDateString('en-IN')}</td>
                              <td style={{ padding: '8px 10px', fontWeight: '600' }}>₹{inv.amount?.toLocaleString('en-IN')}</td>
                              <td style={{ padding: '8px 10px', fontWeight: '700', color: inv.balance > 0 ? '#dc2626' : '#16a34a' }}>
                                ₹{inv.balance?.toLocaleString('en-IN')}
                              </td>
                              <td style={{ padding: '8px 10px' }}>
                                <span
                                  style={{
                                    fontSize: '0.7rem',
                                    fontWeight: '700',
                                    padding: '2px 7px',
                                    borderRadius: '12px',
                                    backgroundColor: inv.status === 'Paid' ? '#dcfce7' : inv.status === 'Overdue' ? '#fee2e2' : '#fef3c7',
                                    color: inv.status === 'Paid' ? '#15803d' : inv.status === 'Overdue' ? '#b91c1c' : '#b45309'
                                  }}
                                >
                                  {inv.status}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* WhatsApp Statement Dispatch Button */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                  <button
                    onClick={handleSendStatementWhatsApp}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '9px 16px',
                      borderRadius: '6px',
                      backgroundColor: '#16a34a',
                      color: '#ffffff',
                      fontSize: '0.82rem',
                      fontWeight: '700',
                      border: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <Send size={14} /> Send Statement to WhatsApp
                  </button>

                  {statementSentMessage && (
                    <span style={{ fontSize: '0.8rem', color: '#16a34a', fontWeight: '600' }}>
                      Statement dispatched!
                    </span>
                  )}

                  <button
                    onClick={() => setIsLedgerOpen(false)}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '6px',
                      backgroundColor: '#f1f5f9',
                      color: '#475569',
                      fontSize: '0.82rem',
                      fontWeight: '700',
                      border: '1px solid #cbd5e1',
                      cursor: 'pointer'
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* CONFIRMATION MODAL: CLEAR ORDER */}
      {showClearConfirm && typeof document !== 'undefined' && createPortal(
        <div
          data-lenis-prevent
          data-modal-lock="true"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowClearConfirm(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(2px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10050,
            padding: '16px',
            overflow: 'hidden',
            overscrollBehavior: 'contain'
          }}
        >
          <div
            data-lenis-prevent
            className="np-modal-shell"
            style={{
              backgroundColor: 'var(--bg-card, #ffffff)',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '400px',
              width: '100%',
              maxHeight: 'min(90dvh, calc(100% - 16px))',
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              textAlign: 'center',
              boxShadow: '0 20px 30px rgba(0,0,0,0.22)'
            }}
          >
            <AlertTriangle size={36} color="#dc2626" style={{ margin: '0 auto 10px auto' }} />
            <h3 style={{ fontSize: '1.15rem', color: '#0f172a', marginBottom: '6px' }}>Reset Order Quantities?</h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '20px' }}>
              Are you sure you want to clear all box quantities selected in the matrix? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
              <button
                onClick={() => setShowClearConfirm(false)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  color: '#475569',
                  fontWeight: '600',
                  fontSize: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={clearAllQuantities}
                style={{
                  padding: '8px 18px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: '#dc2626',
                  color: '#ffffff',
                  fontWeight: '700',
                  fontSize: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                Yes, Reset All
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default QuickOrder;
