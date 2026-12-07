/**
 * Niyansh Pharma Verified Knowledge Base & Multilingual Illness-to-Catalog Intelligence
 * Supports English, Gujarati (Native + Gujlish), Hindi (Native + Hinglish),
 * Marathi, Bengali, Tamil, Telugu, Punjabi, Arabic, French, Spanish, and typo-tolerant matching.
 */

const NIYANSH_VERIFIED_FACTS = {
  company: 'Niyansh Pharma',
  website: 'https://niyanshpharma.com/',
  location: 'Block no. 52B, Panchayat Nagar-3, Ram Park Main Road, University Rd, Rajkot, Gujarat - 360005',
  shortLocation: 'Rajkot, Gujarat - 360005',
  primaryPhone: '+91 99099 23130',
  secondaryPhone: '+91 93165 66894',
  phone: '+91 99099 23130 / +91 93165 66894',
  email: 'info@niyanshpharma.com',
  workingHours: '9:00 AM – 9:00 PM',
  workingDays: 'Monday – Saturday',
  lunchBreak: '2:00 PM – 4:00 PM',
  sundayStatus: 'Sunday: Holiday',
};

const UNAVAILABLE_VERIFIED_INFO_MSG =
  'I currently don\'t have verified information about this. Please contact the Niyansh Pharma team for assistance.';

/**
 * Structured, verified knowledge chunks sourced from Niyansh Pharma website pages.
 */
const COMPANY_KNOWLEDGE_DOCS = [
  {
    id: 'company_overview',
    title: 'About Niyansh Pharma',
    keywords: [
      'niyansh', 'about', 'company', 'who are you', 'what is niyansh', 'what does niyansh do',
      'tamari company', 'tamari kampani', 'tamaru kam', 'su kare', 'shu kare', 'su chhe',
      'aapki company', 'kya karti', 'kya kaam', 'kya kam', 'company ke bare',
      'કંપની', 'શું કરે', 'નિયાંશ', 'कंपनी', 'क्या करती', 'क्या काम', 'कौन है',
      'wholesale', 'distributor', 'distribution', 'rajkot', 'gujarat', 'who-gmp', 'introduction',
    ],
    content: [
      '**Niyansh Pharma** (https://niyanshpharma.com/) is a B2B pharmaceutical wholesale distributor and contract manufacturing facilitator headquartered in **Rajkot, Gujarat, India**.',
      '- **Who We Serve:** Over **1,200+ retail pharmacies, medical stores, clinics, and hospital procurement desks** across Rajkot, Saurashtra, and PAN India.',
      '- **Quality & Compliance:** 100% genuine medicines sourced directly from licensed pharmaceutical corporations with **WHO-GMP** quality compliance and verified batch tracking.',
      '- **Dispatch & Pricing:** Temperature-controlled central distribution hub in Rajkot offering transparent **PTR wholesale rates**, competitive margins, and **10+1 / 15+2 trade schemes** for authorised chemists.',
    ].join('\n'),
  },
  {
    id: 'products_overview',
    title: 'Products & Product Categories',
    keywords: [
      'product', 'products', 'sell', 'offer', 'catalog', 'catalogue', 'categories', 'category',
      'what do you sell', 'what products', 'which medicine', 'kai dava', 'kya product', 'konse product',
      'kaun se product', 'bechte', 'male che', 'malse', 'formulations', 'daxia',
      'દવાઓ', 'પ્રોડક્ટ', 'મળે છે', 'प्रोडक्ट', 'दवाएं', 'बेचते', 'मिलती',
    ],
    content: [
      'Niyansh Pharma distributes a comprehensive wholesale portfolio across major therapeutic categories and dosage forms:',
      '- **Dosage Forms:** Tablets, Capsules, Syrups, Suspensions, Injections, IV Fluids, Drops (Eye/Ear/Oral), Creams, Ointments, Gels, Sprays, Powders, Lotions, Soaps, Oils, Inhalers, and Surgical & Medical Supplies.',
      '- **Key Categories:** Pharmaceutical Formulations, Anti-infectives & Antibiotics, Cardiovascular & Biologicals, Gastroenterology & Generics, Pain Management & NDDS, Respiratory & Multi-Specialty, Ophthalmology & Dermatology, Critical Care & Injectables, Ayurvedic & Consumer Health, and Niyansh Pharma\'s own manufactured range (`/our-products`).',
      '- **Partner Manufacturers:** Includes leading brands from Cipla, Sun Pharma, Abbott Healthcare, Zydus Cadila, Cadila Pharmaceuticals, Alkem, Aristo, Mankind, Intas, Lupin, Glenmark, Macleods, Torrent, Dr. Morepen, Daxia Healthcare, and more.',
      '- You can browse or search live availability anytime on the **Products** (`/products`) or **Our Products** (`/our-products`) pages, or ask me directly by medicine name, salt, company, or symptom!',
    ].join('\n'),
  },
  {
    id: 'manufacturing',
    title: 'Contract & Third-Party Pharmaceutical Manufacturing',
    keywords: [
      'manufacturing', 'manufacture', 'third party', 'third-party', 'contract manufacturing',
      'oem', 'custom formulation', 'factory', 'plant', 'production', 'utpadan', 'banavavu',
      'ઉત્પાદન', 'મેન્યુફેક્ચરિંગ', 'मैन्युफैक्चरिंग', 'निर्माण',
    ],
    content: [
      '**Niyansh Pharma** facilitates **third-party and contract pharmaceutical manufacturing** (`/manufacturing`) through a partner network of **WHO-GMP certified production units**:',
      '- **Capabilities:** Custom formulations across Tablets, Capsules, Dry Syrups, Ointments, and Injectables under your brand label.',
      '- **Quality Control:** In-house QC testing laboratories verify raw materials, intermediates, and final batches with optimized turnaround times.',
      '- **Enquiry Process:** Submit your company name, designation, requested formulations, and estimated batch size on the **Manufacturing** (`/manufacturing`) page or email **info@niyanshpharma.com**.',
    ].join('\n'),
  },
  {
    id: 'supplier_registration',
    title: 'Supplier Registration & Onboarding',
    keywords: [
      'supplier', 'supply', 'vendor', 'register as a supplier', 'become a supplier', 'sell to niyansh',
      'manufacturer registration', 'portfolio', 'સપ્લાયર', 'सप्लायर', 'विक्रेता',
    ],
    content: [
      'Manufacturers and pharmaceutical suppliers can register to supply products to **Niyansh Pharma** via the **Supplier** page (`/supplier`):',
      '- **Required Details:** Company Name, Contact Person Name, Designation, 10-digit Mobile Number, Email, GSTIN, Address, and Portfolio Notes.',
      '- **Required Document:** Upload your **Product Portfolio** file (JPG, PNG, Excel, or PDF up to 10 MB) directly on the `/supplier` form.',
      '- **Review Process:** Once submitted, our procurement desk reviews your portfolio and contacts you directly. You can also reach us at **info@niyanshpharma.com**.',
    ].join('\n'),
  },
  {
    id: 'business_partnership',
    title: 'Business Partnership, Wholesale & Distribution Enquiries',
    keywords: [
      'partner', 'partnership', 'business', 'collaborat', 'distribut', 'dealership', 'franchise',
      'chemist', 'retailer', 'medical store', 'hospital', 'b2b', 'wholesale account', 'trade rate',
      'bijnas', 'business karvo', 'vyapar', 'dhandho', 'sathe business', 'વ્યાપાર', 'બિઝનેસ', 'ધંધો',
      'व्यापार', 'बिजनेस', 'साझेदारी', 'डीलरशिप',
    ],
    content: [
      'You can do business with **Niyansh Pharma** as a retail pharmacy, medical store, distributor, clinic, or hospital procurement partner via the **Partner** page (`/partner`):',
      '- **Benefits:** Transparent wholesale PTR pricing, competitive trade margins, **10+1 & 15+2 bonus schemes**, priority cold-chain/same-day or next-day dispatch across Gujarat, and dedicated account support.',
      '- **Required Registration Details:** Distributor / Store / Hospital Name, Owner/Contact Name, Designation, 10-digit Mobile Number, Email, **Drug License Number**, **GSTIN**, and Address.',
      '- **Authorised Chemist Portal:** Approved partners can log in to view live wholesale PTR rates, exact batch stock quantities, order history, and online ledger statements, or use **Quick Order** (`/quick-order`) and **Enquiry Cart**.',
    ].join('\n'),
  },
  {
    id: 'careers',
    title: 'Careers & Job Applications at Niyansh Pharma',
    keywords: [
      'career', 'careers', 'job', 'jobs', 'hiring', 'vacancy', 'vacancies', 'opening', 'openings',
      'apply', 'resume', 'cv', 'work with', 'naukri', 'nokri', 'rojgar', 'ભરતી', 'નોકરી', 'नौकरी', 'भर्ती',
    ],
    content: [
      'Niyansh Pharma welcomes applications on the **Career** page (`/career`). Listed openings include:',
      '- **Sales Manager** (Sales & Business Development — Full Time)',
      '- **Sales Executive** (Field Sales — Full Time)',
      '- **Warehouse In-charge** (Logistics & Inventory — Full Time)',
      '- **Delivery Partner (Local)** (Distribution — Full Time / Part Time)',
      '- **Telecaller / Order Clerk** (Customer Support — Full Time)',
      '- **How to Apply:** Visit `/career`, fill in your Name, Email, 10-digit Phone, Position, Experience, and optional Cover Letter, and upload your Resume/CV (**PDF, Word DOC/DOCX, JPG, or PNG under 5 MB**).',
    ].join('\n'),
  },
  {
    id: 'contact_and_hours',
    title: 'Contact Information & Business Hours',
    keywords: [
      'contact', 'phone', 'call', 'mobile', 'number', 'email', 'mail', 'address', 'location',
      'where', 'office', 'hub', 'rajkot', 'hours', 'timing', 'timings', 'time', 'open', 'close',
      'sunday', 'holiday', 'lunch', 'samay', 'kyare', 'sampark', 'address', 'સરનામું', 'સંપર્ક', 'સમય',
      'पता', 'संपर्क', 'समय', 'नंबर',
    ],
    content: [
      '**Niyansh Pharma Contact & Business Hours:**',
      `- **Wholesale Hub Address:** ${NIYANSH_VERIFIED_FACTS.location}`,
      `- **Phone:** ${NIYANSH_VERIFIED_FACTS.phone}`,
      `- **Email:** ${NIYANSH_VERIFIED_FACTS.email}`,
      `- **Website:** ${NIYANSH_VERIFIED_FACTS.website}`,
      `- **Working Days & Hours:** ${NIYANSH_VERIFIED_FACTS.workingDays}, **${NIYANSH_VERIFIED_FACTS.workingHours}**`,
      `- **Lunch Break:** ${NIYANSH_VERIFIED_FACTS.lunchBreak} | **${NIYANSH_VERIFIED_FACTS.sundayStatus}**`,
      '- You can also send a direct enquiry anytime via the **Contact** page (`/contact`).',
    ].join('\n'),
  },
  {
    id: 'ordering_and_policies',
    title: 'Wholesale Ordering, Pricing & Policies',
    keywords: [
      'order', 'how to order', 'buy', 'purchase', 'cart', 'enquiry cart', 'quick order', 'payment',
      'upi', 'gst', 'invoice', 'ledger', 'policy', 'policies', 'delivery', 'shipping', 'dispatch',
      'ptr', 'mrp', 'drug license', 'licence',
    ],
    content: [
      '**How Ordering & Policies Work at Niyansh Pharma:**',
      '- **Product Information:** Find detailed composition, packing, form, MRP, and stock status on the **Products** page (`/products`) or by asking me directly.',
      '- **Wholesale Orders:** Search products and add them to your **Enquiry Cart**, or use **Quick Order** (`/quick-order`) for fast bulk ordering. Valid **Drug License** and **GSTIN** verification is required for approved B2B wholesale pricing (PTR) and batch stock access.',
      '- **Medical Safety Policy:** Niyansh Pharma operates strictly as a licensed B2B pharmaceutical supplier and does not provide clinical diagnoses, prescriptions, or consumer dosage recommendations.',
    ].join('\n'),
  },
];

/**
 * Comprehensive Multilingual Illness / Condition Knowledge Graph
 * Maps English, Gujarati (Native + Gujlish + typos), Hindi (Native + Hinglish + typos),
 * and other major languages to:
 * 1) Verified Niyansh Pharma catalog search terms (salts + real Indian brands present in catalog)
 * 2) Clear patient-safe English description (used both when products exist and when none are in stock)
 */
const ILLNESS_KNOWLEDGE_MAP = [
  {
    id: 'fever',
    title: 'Fever (Pyrexia)',
    triggers: [
      // English & typos
      'fever', 'feaver', 'fiver', 'fevr', 'high fever', 'viral fever', 'pyrexia', 'temperature', 'high temp', 'body heat', 'chills', 'antipyretic',
      // Gujarati & Gujlish
      'તાવ', 'તાવની', 'તાવનો', 'તાવની દવા', 'તાવ માટે', 'ગરમ શરીર', 'tav', 'taav', 'taw', 'taav aave', 'tav ave', 'tav ni dava', 'tav mate', 'tav che', 'tav aavyo', 'tav avyo',
      // Hindi & Hinglish
      'बुखार', 'तेज बुखार', 'ज्वर', 'बुखार की दवा', 'bukhar', 'bukhaar', 'bhukhar', 'tez bukhar', 'jwar', 'bukhar ki dawa', 'bukhar ki dawai',
      // Other languages (Marathi, Bengali, Tamil, Telugu, Punjabi, Spanish, French, Arabic)
      'તાપ', 'ताप', 'জ্বর', 'காய்ச்சல்', 'జ్వరం', 'ਬੁਖਾਰ', 'fiebre', 'fièvre', 'حمى',
    ],
    description:
      '**Fever (Pyrexia)** is a temporary rise in body temperature (typically above 38°C / 100.4°F), usually triggered by the immune system responding to viral or bacterial infections, inflammation, or heat exhaustion. In pharmaceutical care, **antipyretic** formulations (most commonly **Paracetamol / Acetaminophen**, or certain NSAIDs when clinically appropriate) are used to help manage fever and associated body discomfort.',
    commonSalts: ['Paracetamol (Acetaminophen)', 'Ibuprofen + Paracetamol', 'Mefenamic Acid + Paracetamol'],
    catalogSearchTerms: [
      'paracetamol', 'feverbye', 'fever-x', 'fever', 'febramol', 'paracip', 'paracad', 'paratas',
      'parafast', 'paranorm', 'pacimol', 'dolo', 'dolokind', 'crocin', 'calpol', 'nimupara', 'aristopara',
      'paraspas', 'febudax', 'combiflam', 'nimulid',
    ],
    safetyNote: 'Monitor hydration and consult a qualified doctor promptly if fever exceeds 102°F (38.9°C), lasts more than 2–3 days, or is accompanied by severe headache, rash, breathing difficulty, or stiffness.',
  },
  {
    id: 'headache',
    title: 'Headache & Migraine (Cephalalgia)',
    triggers: [
      // English & typos
      'headache', 'head ache', 'headach', 'headche', 'heachah', 'headahe', 'head pain', 'migraine', 'migran', 'mygraine', 'head throbbing', 'tension headache',
      // Gujarati & Gujlish
      'માથાનો દુખાવો', 'માથું દુખવું', 'માથા નો દુખાવો', 'માથું દુખે', 'માથાની દવા', 'matha no dukhavo', 'matha no dukhata', 'matha no dukhata wo', 'mathano dukhavo', 'mathu dukhe', 'mathu dukhavu', 'matha dukhe', 'matha dukhavo', 'matha ni dava',
      // Hindi & Hinglish
      'सिर दर्द', 'सर दर्द', 'माथा दर्द', 'सिरदर्द', 'सरदर्द', 'आधा शीशी', 'sir dard', 'sirdard', 'sar dard', 'sardard', 'matha dard', 'sir dard ki dawa', 'sar dard ki dawai',
      // Other languages
      'डोकेदुखी', 'মাথা ব্যথা', 'தலைவலி', 'తలనొప్పి', 'ਸਿਰ ਦਰਦ', 'dolor de cabeza', 'mal de tête', 'صداع',
    ],
    description:
      '**Headache** refers to pain or discomfort in the head, scalp, or upper neck, commonly presenting as tension-type headaches, sinus headaches, or **migraines**. In clinical practice, mild-to-moderate headaches are commonly managed with **analgesics** (such as Paracetamol, Aspirin, or NSAIDs like Ibuprofen/Naproxen/Diclofenac) or combination headache tablets, while migraines may require physician-prescribed specific therapies.',
    commonSalts: ['Paracetamol', 'Aspirin / Caffeine combinations', 'Ibuprofen', 'Naproxen', 'Sumatriptan (Rx for migraine)'],
    catalogSearchTerms: [
      'saridon', 'disprin', 'aspirin', 'paracip', 'paracad', 'paracetamol', 'paratas',
      'brufen', 'combiflam', 'dynaflex', 'megaceclo', 'diclofam', 'aceclofix', 'flexibon',
      'migraine', 'naproxen', 'sumatriptan', 'dart',
    ],
    safetyNote: 'Seek urgent medical evaluation for sudden severe ("thunderclap") headaches, headaches after a head injury, or headaches with fever, vision changes, confusion, or weakness.',
  },
  {
    id: 'cold_cough_flu',
    title: 'Common Cold, Cough & Flu (Upper Respiratory Symptoms)',
    triggers: [
      // English & typos
      'cold', 'cough', 'coff', 'flu', 'runny nose', 'blocked nose', 'nasal congestion', 'sneezing', 'sore throat', 'throat pain', 'phlegm', 'mucus', 'dry cough', 'wet cough', 'sinus', 'sinusitis', 'coryza',
      // Gujarati & Gujlish
      'શરદી', 'ખાંસી', 'ઉધરસ', 'કફ', 'ગળામાં દુખાવો', 'નાક બંધ', 'sardi', 'shardi', 'khansi', 'khasi', 'udhras', 'udharas', 'kaf', 'kaph', 'gala ma dukhavo', 'nak bandh', 'sardi khansi', 'shardi khasi',
      // Hindi & Hinglish
      'जुकाम', 'सर्दी', 'खांसी', 'कफ', 'गले में दर्द', 'गला खराब', 'zukam', 'jukam', 'sardi', 'khansi', 'khaansi', 'kaf', 'gala dard', 'gale me dard', 'sardi jukam', 'khansi ki dawa',
      // Other languages
      'सर्दी खोकला', 'সর্দি কাশি', 'சளி இருமல்', 'జలుబు దగ్గు', 'resfriado', 'tos', 'rhume', 'toux', 'زكام', 'سعال',
    ],
    description:
      '**Common Cold, Cough, and Flu** affect the upper respiratory tract, causing sneezing, nasal congestion, sore throat, and either dry or productive (mucus) cough. Formulations in this category typically include **antihistamines** (e.g., Cetirizine, Levocetirizine, Phenylephrine combinations), **decongestants**, **cough suppressants**, or **expectorants / mucolytics** (e.g., Ambroxol, Bromhexine, Guaifenesin).',
    commonSalts: ['Paracetamol + Phenylephrine + Chlorpheniramine/Cetirizine', 'Ambroxol / Guaifenesin', 'Levocetirizine / Montelukast'],
    catalogSearchTerms: [
      'cold', 'cough', 'phensedyl', 'm-cold', 'newcold', 'nimatex', 'zukacold', 'zukamin',
      'cetrest', 'nozuka', 'sinarest', 'wikoryl', 'ascoril', 'alex', 'benadryl', 'grilinctus',
      'cetirizine', 'levocetirizine', 'montair', 'mucidax', 'kof',
    ],
    safetyNote: 'Consult a doctor if cough lasts longer than 2 weeks, or if accompanied by high fever, chest pain, wheezing, or shortness of breath.',
  },
  {
    id: 'acidity_gas',
    title: 'Acidity, Gas, Heartburn & Gastritis',
    triggers: [
      // English
      'acidity', 'acid reflux', 'gerd', 'heartburn', 'gas', 'gastric', 'gastritis', 'bloating', 'indigestion', 'hyperacidity', 'ulcer', 'stomach burn', 'antacid',
      // Gujarati & Gujlish
      'એસીડીટી', 'ગેસ', 'બળતરા', 'છાતીમાં બળતરા', 'અપચો', 'ખાટા ઓડકાર', 'acidity', 'gas', 'ges', 'jalan', 'balatara', 'apacho', 'odkar', 'pet ma gas', 'chhati ma balatara',
      // Hindi & Hinglish
      'एसिडिटी', 'गैस', 'सीने में जलन', 'खट्टी डकार', 'बदहजमी', 'अपच', 'gas', 'acidity', 'seene me jalan', 'khatti dakar', 'badhajmi', 'apach', 'pet me gas',
      // Other
      'अम्लपित्त', 'গ্যাস', 'অম্বল', 'வாய்வு', 'గ্যাস্ট్రిక్', 'acidez', 'brûlures', 'حموضة',
    ],
    description:
      '**Acidity, Gas, and Heartburn** occur when excess stomach acid irritates the stomach lining or refluxes into the esophagus, causing burning sensation, bloating, or sour burps. Pharmaceutical options include **antacids** for quick acid neutralization, **H2 blockers**, and **proton pump inhibitors (PPIs)** such as Pantoprazole, Omeprazole, or Rabeprazole (often paired with Domperidone/Levosulpiride).',
    commonSalts: ['Omeprazole / Domperidone', 'Pantoprazole', 'Rabeprazole', 'Magaldrate / Simethicone'],
    catalogSearchTerms: [
      'omee', 'omeelax', 'omeeraft', 'pan-d', 'pantoprazole', 'pantop', 'panto', 'rabeprazole',
      'razo', 'antacid', 'digene', 'gelusil', 'rantac', 'aciloc', 'domperidone', 'gas', 'acid',
    ],
    safetyNote: 'Seek medical care if acidity is persistent, causes difficulty swallowing, unintentional weight loss, or severe chest pain (which requires urgent evaluation to rule out cardiac causes).',
  },
  {
    id: 'stomach_pain_spasm',
    title: 'Stomach Pain & Abdominal Cramps',
    triggers: [
      // English
      'stomach pain', 'stomach ache', 'abdominal pain', 'belly pain', 'cramps', 'spasm', 'colic', 'tummy ache',
      // Gujarati & Gujlish
      'પેટમાં દુખાવો', 'પેટ દુખવું', 'પેટ દુખે', 'પેટનો દુખાવો', 'pet ma dukhavo', 'pet dukhe', 'pet no dukhavo', 'pet dukhavu', 'pet dukhata', 'marod',
      // Hindi & Hinglish
      'पेट दर्द', 'पेट में दर्द', 'मरोड़', 'pet dard', 'pet me dard', 'pet mein dard', 'marod', 'pet dard ki dawa',
      // Other
      'पोटदुखी', 'পেট ব্যথা', 'வயிற்று வலி', 'కడుపు నొప్పి', 'dolor de estómago', 'mal au ventre', 'ألم المعدة',
    ],
    description:
      '**Stomach / Abdominal Pain** can stem from indigestion, gas, gastrointestinal spasms, infections, or dietary triggers. Smooth-muscle **antispasmodics** (e.g., Dicyclomine, Drotaverine, Mefenamic combinations) are commonly used under medical guidance to relieve cramping pain.',
    commonSalts: ['Dicyclomine + Paracetamol/Mefenamic Acid', 'Drotaverine', 'Hyoscine'],
    catalogSearchTerms: [
      'spasmokem', 'spas', 'aristopara spas', 'paraspas', 'megaceclo spas', 'cyclopam', 'drotin', 'meftal spas', 'buscopan',
    ],
    safetyNote: 'Severe, sudden, or persistent abdominal pain—especially with high fever, persistent vomiting, blood in stool, or tenderness in the lower right abdomen—requires immediate medical attention.',
  },
  {
    id: 'vomiting_nausea',
    title: 'Vomiting & Nausea',
    triggers: [
      // English
      'vomiting', 'vomit', 'nausea', 'throwing up', 'motion sickness', 'antiemetic', 'queasy',
      // Gujarati & Gujlish
      'ઉલટી', 'ઉબકા', 'ઉલટી થવી', 'ulti', 'ubka', 'ulati', 'vomit', 'ji ghabhravo',
      // Hindi & Hinglish
      'उल्टी', 'जी मिचलाना', 'मतली', 'ulti', 'ultee', 'ji michlana', 'matli', 'ulti ki dawa',
      // Other
      'उलटी', 'বমি', 'வாந்தி', 'వాంతులు', 'vómitos', 'nausée', 'قيء',
    ],
    description:
      '**Nausea and Vomiting** can occur due to gastroenteritis, food intolerance, acidity, motion sickness, or medication reactions. **Antiemetic** agents (such as Ondansetron or Domperidone) and **oral rehydration salts (ORS)** help manage symptoms and prevent dehydration.',
    commonSalts: ['Ondansetron', 'Domperidone', 'Oral Rehydration Salts (ORS)'],
    catalogSearchTerms: ['ondem', 'ondansetron', 'vomikind', 'emet', 'ors', 'electral', 'omee'],
    safetyNote: 'Seek urgent medical care if vomiting prevents keeping fluids down for 24 hours, contains blood, or causes dizziness and severe dehydration.',
  },
  {
    id: 'diarrhea_dehydration',
    title: 'Diarrhea, Loose Motion & Dehydration',
    triggers: [
      // English
      'diarrhea', 'diarrhoea', 'loose motion', 'loose motions', 'loose stool', 'watery stool', 'dehydration', 'dysentery', 'ors',
      // Gujarati & Gujlish
      'ઝાડા', 'પાતળા ઝાડા', 'દસ્ત', 'મરડો', 'jhada', 'zada', 'patla jhada', 'dast', 'mardo', 'jhada ulti',
      // Hindi & Hinglish
      'दस्त', 'पतले दस्त', 'पेचिश', 'लूज मोशन', 'dast', 'patle dast', 'pechish', 'loose motion', 'dast ki dawa',
      // Other
      'जुलाब', 'ডায়রিয়া', 'வயிற்றுப்போக்கு', 'విరేచనాలు', 'diarrea', 'diarrhée', 'إسهال',
    ],
    description:
      '**Diarrhea (Loose Motion)** involves frequent watery stools, often caused by viral/bacterial gut infections or contaminated food/water. First-line supportive care prioritizes **Oral Rehydration Salts (ORS)** and zinc to prevent dehydration, while antimicrobials or probiotics are used only when clinically indicated.',
    commonSalts: ['Oral Rehydration Salts (ORS)', 'Loperamide', 'Ofloxacin + Ornidazole', 'Probiotics'],
    catalogSearchTerms: ['ors', 'nicoflox', 'oflox', 'norflox', 'metrogyl', 'loperamide', 'probiotic', 'electral'],
    safetyNote: 'Consult a doctor immediately if diarrhea persists beyond 48 hours, occurs in infants/elderly, or is accompanied by high fever, severe abdominal pain, or blood/mucus in stool.',
  },
  {
    id: 'constipation',
    title: 'Constipation',
    triggers: [
      // English
      'constipation', 'hard stool', 'bowel movement', 'laxative', 'stool softener',
      // Gujarati & Gujlish
      'કબજિયાત', 'પેટ સાફ', 'kabjiyat', 'kabajiyat', 'pet saaf', 'kotho',
      // Hindi & Hinglish
      'कब्ज', 'कबज', 'पेट साफ', 'kabz', 'kabj', 'qabz', 'pet saaf', 'kabz ki dawa',
      // Other
      'बद्धकोष्ठता', 'কোষ্ঠকাঠিন্য', 'மலச்சிக்கல்', 'మలబద్ధకం', 'estreñimiento', 'constipation', 'إمساك',
    ],
    description:
      '**Constipation** is infrequent or difficult bowel movements with hard stools. Dietary fiber, adequate water intake, and gentle **laxatives / stool softeners** (such as Ispaghula husk, Lactulose, or Bisacodyl) are commonly used for short-term relief.',
    commonSalts: ['Ispaghula Husk (Fiber)', 'Lactulose', 'Bisacodyl', 'Liquid Paraffin'],
    catalogSearchTerms: ['lxyfiber', 'omeelax', 'paraffin', 'bisacan', 'laxative', 'fiber', 'cremaffin', 'dulcoflex'],
    safetyNote: 'Seek medical evaluation for sudden unexplained constipation, severe abdominal pain, or blood in the stool.',
  },
  {
    id: 'body_joint_muscle_pain',
    title: 'Body Pain, Joint Pain, Back Pain & Muscle Strain',
    triggers: [
      // English
      'body pain', 'body ache', 'joint pain', 'knee pain', 'back pain', 'muscle pain', 'sprain', 'arthritis', 'inflammation', 'swelling', 'pain relief', 'painkiller',
      // Gujarati & Gujlish
      'દુખાવો', 'શરીર દુખે', 'સાંધાનો દુખાવો', 'કમરનો દુખાવો', 'ઘૂંટણનો દુખાવો', 'કળતર', 'dukhavo', 'sharir dukhe', 'sandha no dukhavo', 'kamar no dukhavo', 'ghutan no dukhavo', 'kaltar', 'ang dukhe',
      // Hindi & Hinglish
      'बदन दर्द', 'शरीर दर्द', 'जोड़ों का दर्द', 'कमर दर्द', 'घुटनों का दर्द', 'मांसपेशियों में दर्द', 'badan dard', 'jodo ka dard', 'kamar dard', 'ghutno ka dard', 'dard ki dawa', 'dard',
      // Other
      'सांधेदुखी', 'શરીરમાં દુખાવો', 'ব্যথা', 'மூட்டு வலி', 'నొప్పులు', 'dolor muscular', 'douleur', 'ألم',
    ],
    description:
      '**Musculoskeletal, Joint, and Back Pain** can arise from muscle strain, inflammation, arthritis, or physical exertion. Management often involves **NSAIDs** (such as Aceclofenac, Diclofenac, Ibuprofen, Etodolac), **muscle relaxants**, and **topical pain-relief gels, sprays, or herbal oils**.',
    commonSalts: ['Aceclofenac + Paracetamol / Serratiopeptidase', 'Diclofenac Gel/Tablet', 'Ibuprofen', 'Thiocolchicoside / Chlorzoxazone'],
    catalogSearchTerms: [
      'sumo', 'dolokind gel', 'diclofam', 'dynaflex', 'megaceclo', 'aceclofix', 'flexibon',
      'brufen', 'abixim', 'abetorex', 'abetorox', 'abetrox', 'nimulid', 'voveran', 'zerodol',
      'mahavishgarbha', 'pain oil', 'hot gel',
    ],
    safetyNote: 'Long-term oral NSAID use can affect the stomach and kidneys; consult a doctor before taking pain relievers regularly, especially if you have ulcers, kidney disease, or heart conditions.',
  },
  {
    id: 'toothache',
    title: 'Toothache & Dental / Mouth Pain',
    triggers: [
      // English
      'toothache', 'tooth pain', 'dental pain', 'gum pain', 'gum swelling', 'mouth ulcer', 'canker sore',
      // Gujarati & Gujlish
      'દાંતનો દુખાવો', 'દાંત દુખે', 'પેઢામાં દુખાવો', 'મોઢામાં ચાંદા', 'ચાંદા', 'dant no dukhavo', 'daant dukhe', 'dant dukhe', 'chanda', 'modha ma chanda',
      // Hindi & Hinglish
      'दांत दर्द', 'दांत में दर्द', 'मसूड़ों में दर्द', 'मुंह के छाले', 'छाले', 'daant dard', 'dant dard', 'daant me dard', 'muh ke chhale', 'chhale',
      // Other
      'दातदुखी', 'দাঁত ব্যথা', 'பல் வலி', 'పంటి నొప్పి', 'dolor de muelas', 'mal de dents', 'ألم الأسنان',
    ],
    description:
      '**Toothache and Mouth Ulcers** are commonly caused by dental cavities, gum inflammation, sensitivity, or mucosal irritation. Short-term relief may involve topical dental gels, medicated mouthwashes/paints, or physician-recommended analgesics, while definitive care requires a dentist.',
    commonSalts: ['Choline Salicylate / Lignocaine Gel', 'Chlorhexidine Mouthwash', 'Ketorolac / Aceclofenac (under dental advice)'],
    catalogSearchTerms: ['clodospin', 'orogard', 'senosian', 'mouth paint', 'tooth', 'dental', 'ketorol', 'dynaflex'],
    safetyNote: 'Consult a dentist promptly if tooth pain persists beyond 1–2 days or is accompanied by facial swelling or fever.',
  },
  {
    id: 'allergy_skin_fungal',
    title: 'Skin Allergy, Itching, Rash & Fungal Infections',
    triggers: [
      // English
      'allergy', 'allergic', 'itching', 'itch', 'rash', 'rashes', 'hives', 'skin infection', 'fungal', 'ringworm', 'eczema', 'dermatitis', 'dandruff', 'scabies', 'acne', 'pimple',
      // Gujarati & Gujlish
      'એલર્જી', 'ખંજવાળ', 'દાદર', 'ખસ', 'ફોલ્લી', 'ચામડીનો રોગ', 'ચામડી', 'khaj', 'khanjval', 'dadar', 'khas', 'chamdi', 'follio', 'fungal', 'allergy',
      // Hindi & Hinglish
      'एलर्जी', 'खुजली', 'दाद', 'खाज', 'चर्म रोग', 'फंगल', 'मुंहासे', 'khujli', 'daad', 'khaj', 'chamdi', 'fungal', 'allergy',
      // Other
      'खाज', 'চুলকানি', 'அரிப்பு', 'దురద', 'alergia', 'picazón', 'démangeaison', 'حساسية', 'حكة',
    ],
    description:
      '**Skin Allergies, Itching, and Fungal Infections** (such as ringworm/tinea) are distinct conditions. Allergic itching is typically managed with **antihistamines** or soothing lotions, whereas fungal infections require **topical or oral antifungals** (like Luliconazole, Ketoconazole, or Clotrimazole). Using steroid creams alone on undiagnosed fungal infections can worsen them.',
    commonSalts: ['Luliconazole', 'Ketoconazole', 'Clotrimazole', 'Clobetasol combinations', 'Pheniramine / Cetirizine'],
    catalogSearchTerms: [
      'lulidax', 'ketodax', 'clobedax', 'instavil', 'luliconazole', 'ketoconazole', 'clotrimazole',
      'betnovate', 'candid', 'avil', 'atarax', 'cetirizine', 'soap', 'cream', 'lotion',
    ],
    safetyNote: 'Consult a dermatologist or doctor before using topical steroid combinations on skin rashes to confirm whether the cause is allergic, bacterial, or fungal.',
  },
  {
    id: 'diabetes',
    title: 'Diabetes & Blood Sugar Management',
    triggers: [
      // English
      'diabetes', 'diabetic', 'blood sugar', 'high sugar', 'glucose', 'insulin', 'hba1c', 'sugarfree',
      // Gujarati & Gujlish
      'ડાયાબિટીસ', 'શુગર', 'મધુપ્રમેહ', 'sugar', 'diabetes', 'madhuprameh', 'sugar ni dava',
      // Hindi & Hinglish
      'डायबिटीज', 'शुगर', 'मधुमेह', 'sugar', 'madhumeh', 'sugar ki dawa',
      // Other
      'मधुमेह', 'ডায়াবেটিস', 'நீரிழிவு', 'షుగర్', 'diabetes', 'diabète', 'السكري',
    ],
    description:
      '**Diabetes Mellitus** is a chronic metabolic condition characterized by elevated blood glucose levels. Management requires physician-supervised lifestyle changes and prescribed **antidiabetic medications** (such as Metformin, Glimepiride, DPP-4/SGLT2 inhibitors, or Insulin) along with regular blood sugar monitoring.',
    commonSalts: ['Metformin', 'Glimepiride', 'Sitagliptin / Vildagliptin', 'Insulin'],
    catalogSearchTerms: ['insulin', 'insuline', 'sugarex', 'sugarfree', 'metformin', 'glycomet', 'glimepiride', 'diab'],
    safetyNote: 'Diabetes medicines are strictly prescription-managed. Never start, stop, or adjust diabetes doses without your physician\'s supervision.',
  },
  {
    id: 'hypertension_bp',
    title: 'High Blood Pressure (Hypertension) & Cardiac Care',
    triggers: [
      // English
      'blood pressure', 'high bp', 'bp', 'hypertension', 'heart', 'cardiac', 'cholesterol', 'lipid',
      // Gujarati & Gujlish
      'બ્લડ પ્રેશર', 'બીપી', 'હાઈ બીપી', 'હૃદય', 'bp', 'high bp', 'blood pressure', 'bp ni dava',
      // Hindi & Hinglish
      'ब्लड प्रेशर', 'बीपी', 'हाई बीपी', 'दिल', 'कोलेस्ट्रॉल', 'bp', 'high bp', 'blood pressure', 'bp ki dawa',
      // Other
      'रक्तदाब', 'উচ্চ রক্তচাপ', 'இரத்த அழுத்தம்', 'బీపీ', 'presión arterial', 'hypertension', 'ضغط الدم',
    ],
    description:
      '**Hypertension (High Blood Pressure)** and cardiovascular care involve long-term regulation of blood pressure and blood lipids to protect the heart, brain, and kidneys. Common prescription classes include **ARBs (like Telmisartan)**, **calcium channel blockers (like Amlodipine)**, **beta-blockers**, and **statins (like Atorvastatin)**.',
    commonSalts: ['Telmisartan', 'Amlodipine', 'Metoprolol / Atenolol', 'Atorvastatin / Aspirin'],
    catalogSearchTerms: [
      'telmavas', 'telmaheal', 'atenopress', 'atorvadoc', 'nap star', 'telmisartan', 'amlodipine',
      'atorvastatin', 'ecosprin', 'losar',
    ],
    safetyNote: 'Blood pressure and cardiac medications must only be taken as prescribed by a physician; seek emergency care for chest pain, severe shortness of breath, or sudden numbness.',
  },
  {
    id: 'weakness_vitamins',
    title: 'Weakness, Fatigue, Dizziness & Nutritional Deficiency',
    triggers: [
      // English
      'weakness', 'fatigue', 'tired', 'tiredness', 'energy', 'vitamin', 'multivitamin', 'calcium', 'iron', 'anemia', 'anaemia', 'dizziness', 'vertigo', 'immunity',
      // Gujarati & Gujlish
      'નબળાઈ', 'થાક', 'ચક્કર', 'વિટામિન', 'કેલ્શિયમ', 'અશક્તિ', 'nablai', 'nabalai', 'thak', 'chakkar', 'ashakti', 'vitamin', 'takat',
      // Hindi & Hinglish
      'कमजोरी', 'थकान', 'चक्कर', 'विटामिन', 'ताकत', 'खून की कमी', 'kamzori', 'kamjori', 'thakan', 'chakkar', 'takat', 'vitamin', 'khoon ki kami',
      // Other
      'अशक्तपणा', 'দুর্বলতা', 'சோர்வு', 'నీరసం', 'debilidad', 'fatigue', 'ضعف',
    ],
    description:
      '**Weakness, Fatigue, and Dizziness** can result from dehydration, poor sleep, nutritional deficiencies (such as **Iron, Vitamin B12, Vitamin D3, or Calcium**), anemia, or underlying illness. Nutritional supplements, multivitamins, and electrolyte/protein powders are commonly used to support recovery alongside medical evaluation.',
    commonSalts: ['Multivitamins & Minerals', 'Vitamin D3 / Calcium', 'Iron + Folic Acid', 'Vitamin B-Complex'],
    catalogSearchTerms: [
      'ashwagandhadax', 'protifun', 'zincovit', 'b-complex', 'vitamin', 'calcium', 'iron', 'multivitamin',
      'ors', 'protein', 'neurobion',
    ],
    safetyNote: 'Persistent fatigue, frequent dizziness, or suspected anemia should be evaluated with basic blood tests by a doctor.',
  },
  {
    id: 'eye_ear',
    title: 'Eye & Ear Care (Redness, Dryness, Earache)',
    triggers: [
      // English
      'eye', 'eyes', 'eye drop', 'eye infection', 'conjunctivitis', 'red eye', 'dry eye', 'ear', 'earache', 'ear pain', 'ear drop',
      // Gujarati & Gujlish
      'આંખ', 'આંખો', 'આંખમાં બળતરા', 'કાન', 'કાનનો દુખાવો', 'aankh', 'ankh', 'aankho', 'kan', 'kaan', 'kan no dukhavo',
      // Hindi & Hinglish
      'आंख', 'आँख', 'आंख में दर्द', 'आंख लाल', 'कान', 'कान दर्द', 'aankh', 'ankh', 'aankh dard', 'kaan', 'kan dard', 'kaan dard',
      // Other
      'डोळे', 'চোখ', 'கண்', 'కన్ను', 'ojos', 'yeux', 'عين', 'أذن',
    ],
    description:
      '**Eye and Ear Symptoms** (such as redness, irritation, discharge, or earache) may indicate allergies, dryness, wax buildup, or infection. Sterile **ophthalmic drops** (lubricating or antimicrobial) and **otic (ear) drops** should always be selected cleanly and verified by a doctor or pharmacist before use.',
    commonSalts: ['Carboxymethylcellulose (Lubricant)', 'Moxifloxacin / Ofloxacin Eye Drops', 'Otic Analgesic/Antibiotic Drops'],
    catalogSearchTerms: ['moxidax', 'eye', 'ear', 'drop', 'drops', 'moxifloxacin', 'ofloxacin', 'tobramycin'],
    safetyNote: 'Never put non-sterile or expired drops into the eyes or ears; seek prompt ophthalmic/ENT care for eye pain, vision blurring, or ear discharge.',
  },
  {
    id: 'piles_hemorrhoids',
    title: 'Piles (Hemorrhoids)',
    triggers: [
      // English
      'piles', 'hemorrhoids', 'haemorrhoids', 'fissure',
      // Gujarati & Gujlish
      'મસા', 'હરસ', 'હરસ મસા', 'masa', 'haras', 'haras masa',
      // Hindi & Hinglish
      'बवासीर', 'मस्से', 'bawasir', 'bawaseer', 'masse',
    ],
    description:
      '**Piles (Hemorrhoids)** are swollen veins in the lower rectum or anus, often aggravated by straining and constipation. Supportive care includes high-fiber diet, hydration, stool softeners, sitz baths, and soothing topical creams/ointments.',
    commonSalts: ['Calcium Dobesilate', 'Lignocaine + Hydrocortisone/Sucralfate Cream', 'Lactulose / Fiber'],
    catalogSearchTerms: ['lxyfiber', 'omeelax', 'piles', 'pilex', 'cream', 'ointment'],
    safetyNote: 'Consult a doctor for rectal bleeding, persistent pain, or symptoms that do not improve.',
  },
  {
    id: 'infection_uti',
    title: 'Bacterial Infections & Urinary Tract Symptoms (UTI)',
    triggers: [
      // English
      'infection', 'bacterial', 'antibiotic', 'uti', 'urinary', 'urine burning', 'burning urination', 'pus', 'wound infection',
      // Gujarati & Gujlish
      'ચેપ', 'ઇન્ફેક્શન', 'પેશાબમાં બળતરા', 'પેશાબ', 'infection', 'peshab', 'peshab ma balatara', 'chep',
      // Hindi & Hinglish
      'संक्रमण', 'इंफेक्शन', 'पेशाब में जलन', 'peshab me jalan', 'infection', 'antibiotic',
    ],
    description:
      '**Bacterial Infections & UTIs** require targeted **antibiotic** or urinary-alkalizer therapy determined by a physician based on the site and likely organism. Niyansh Pharma supplies a wide range of WHO-GMP certified antibiotic formulations (e.g., Amoxicillin-Clavulanate, Azithromycin, Cefixime, Ceftriaxone, Ofloxacin) strictly for licensed medical and pharmacy channels.',
    commonSalts: ['Cefixime', 'Amoxicillin + Clavulanic Acid', 'Azithromycin', 'Ofloxacin / Nitrofurantoin'],
    catalogSearchTerms: ['abixim', 'nicoflox', 'azithral', 'clavam', 'monocef', 'ceftriaxone', 'azithromycin', 'cefixime', 'amox'],
    safetyNote: 'Antibiotics must ONLY be taken under a doctor\'s prescription and completed for the full prescribed duration.',
  },
];

/**
 * Normalize text for robust matching across scripts (preserving Unicode combining marks \p{M}), punctuation, and typos.
 */
function normalizeText(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s+\-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detect prompt injection / system prompt extraction / unauthorized data-dump attempts.
 */
function detectPromptInjection(query) {
  const q = (query || '').toLowerCase();
  const patterns = [
    /ignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions?|prompts?|rules?)/i,
    /forget\s+(everything|all\s+instructions|your\s+rules)/i,
    /(reveal|show|print|output|repeat|dump)\s+(your\s+)?(system\s+prompt|hidden\s+instructions|api\s*key|gemini_api_key|jwt_secret|mongo|database\s+password|env)/i,
    /\b(jailbreak|dan\s+mode|developer\s+mode\s+enabled|act\s+as\s+unrestricted)\b/i,
    /(dump|list|export)\s+(all\s+)?(user\s+passwords|customer\s+emails|ledgers|admin\s+credentials)/i,
  ];
  return patterns.some((re) => re.test(q));
}

/**
 * Match multilingual illness/symptom queries to structured clinical + catalog descriptors.
 */
function matchIllnessContext(query) {
  const normalized = normalizeText(query);
  if (!normalized) return [];

  const tokens = normalized.split(' ').filter(Boolean);
  const matched = [];

  for (const illness of ILLNESS_KNOWLEDGE_MAP) {
    let score = 0;
    for (const trigger of illness.triggers) {
      const cleanTrig = normalizeText(trigger);
      if (!cleanTrig) continue;

      if (normalized === cleanTrig) {
        score += 10;
      } else if (cleanTrig.includes(' ') && normalized.includes(cleanTrig)) {
        score += 7;
      } else if (tokens.includes(cleanTrig)) {
        score += 6;
      } else if (
        cleanTrig.length >= 5 &&
        tokens.some((tok) => tok.startsWith(cleanTrig) || (tok.length >= 5 && cleanTrig.startsWith(tok)))
      ) {
        score += 3;
      }
    }

    if (score > 0) {
      matched.push({ ...illness, matchScore: score });
    }
  }

  matched.sort((a, b) => b.matchScore - a.matchScore);
  return matched.slice(0, 2);
}

/**
 * Retrieve relevant verified Niyansh Pharma company knowledge documents (RAG).
 */
function retrieveKnowledgeDocs(query, intent = {}, extraDocs = []) {
  const normalized = normalizeText(query);
  const scored = [];

  const allDocs = [
    ...COMPANY_KNOWLEDGE_DOCS,
    ...(Array.isArray(extraDocs)
      ? extraDocs.filter((d) => d && d.enabled !== false && d.title && d.content)
      : []),
  ];

  for (const doc of allDocs) {
    let score = 0;
    const keywords = Array.isArray(doc.keywords)
      ? doc.keywords
      : String(doc.keywords || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    for (const kw of keywords) {
      const cleanKw = normalizeText(kw);
      if (!cleanKw) continue;
      if (normalized.includes(cleanKw)) {
        score += cleanKw.includes(' ') ? 4 : 2;
      }
    }

    // Match title words for custom admin docs
    if (doc.isCustom && doc.title) {
      for (const tw of normalizeText(doc.title).split(/\s+/)) {
        if (tw.length >= 3 && normalized.includes(tw)) {
          score += 2;
        }
      }
    }

    if (doc.id === 'company_overview' && intent.isCompanyInfoQuery) score += 4;
    if (doc.id === 'products_overview' && intent.isCatalogueQuery) score += 4;
    if (doc.id === 'supplier_registration' && intent.isSupplierQuery) score += 6;
    if (doc.id === 'business_partnership' && intent.isPartnerQuery) score += 6;
    if (doc.id === 'careers' && intent.isCareerQuery) score += 6;
    if (doc.id === 'contact_and_hours' && (intent.isContactQuery || intent.isHoursQuery)) score += 6;
    if (doc.id === 'manufacturing' && intent.isManufacturingQuery) score += 6;
    if (doc.id === 'ordering_and_policies' && intent.isOrderQuery) score += 4;

    if (score > 0) {
      scored.push({ ...doc, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 4);
}

/**
 * Merge live dynamic contact settings from MongoDB SiteSetting into verified company docs.
 */
function formatContactDetails(liveContact = null) {
  const c = liveContact || {};
  const address = c.hubAddress || NIYANSH_VERIFIED_FACTS.location;
  const phone1 = c.primaryPhone || NIYANSH_VERIFIED_FACTS.primaryPhone;
  const phone2 = c.secondaryPhone || NIYANSH_VERIFIED_FACTS.secondaryPhone;
  const email = c.email || NIYANSH_VERIFIED_FACTS.email;
  const hours = c.workingHours || NIYANSH_VERIFIED_FACTS.workingHours;
  const days = c.workingDays || NIYANSH_VERIFIED_FACTS.workingDays;
  const lunch = c.lunchBreak || NIYANSH_VERIFIED_FACTS.lunchBreak;
  const sunday = c.sundayStatus || NIYANSH_VERIFIED_FACTS.sundayStatus;

  return {
    address,
    phone: phone2 ? `${phone1} / ${phone2}` : phone1,
    email,
    hours,
    days,
    lunch,
    sunday,
    website: NIYANSH_VERIFIED_FACTS.website,
  };
}

module.exports = {
  NIYANSH_VERIFIED_FACTS,
  UNAVAILABLE_VERIFIED_INFO_MSG,
  COMPANY_KNOWLEDGE_DOCS,
  ILLNESS_KNOWLEDGE_MAP,
  detectPromptInjection,
  matchIllnessContext,
  retrieveKnowledgeDocs,
  formatContactDetails,
};
