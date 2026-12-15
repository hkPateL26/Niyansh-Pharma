const XLSX = require('xlsx');
const fs = require('fs');

// Load Excel data (Sheet1 - more complete)
const workbook = XLSX.readFile('C:/temp/excel_import.xlsx');
const sheet1 = workbook.Sheets['Sheet1'];
const excelRows = XLSX.utils.sheet_to_json(sheet1);

console.log(`Excel rows (Sheet1): ${excelRows.length}`);

// Load website products
const websiteProducts = JSON.parse(fs.readFileSync('website_products.json', 'utf8'));
console.log(`Website products: ${websiteProducts.length}`);

// Normalize function for matching
function normalizeName(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function normalizeCompany(company) {
  return company
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

// Build website index by normalized name+company
const websiteIndex = new Map();
const websiteDuplicates = [];

websiteProducts.forEach((p, idx) => {
  const key = normalizeName(p.name) + '|' + normalizeCompany(p.company || '');
  if (websiteIndex.has(key)) {
    websiteDuplicates.push({ key, existing: websiteIndex.get(key), new: idx });
  } else {
    websiteIndex.set(key, idx);
  }
});

console.log(`Website unique keys: ${websiteIndex.size}`);
console.log(`Website duplicates: ${websiteDuplicates.length}`);

// Build excel index by normalized name+company
const excelIndex = new Map();
const excelDuplicates = [];

excelRows.forEach((row, idx) => {
  const name = row['product name'] || '';
  const company = row['company'] || '';
  const key = normalizeName(name) + '|' + normalizeCompany(company);
  if (!excelIndex.has(key)) {
    excelIndex.set(key, []);
  }
  excelIndex.get(key).push({ row, idx });
});

console.log(`Excel unique keys: ${excelIndex.size}`);

// Count total duplicates in excel
let totalExcelDuplicates = 0;
excelIndex.forEach((arr, key) => {
  if (arr.length > 1) {
    totalExcelDuplicates += arr.length - 1;
    excelDuplicates.push({ key, count: arr.length, rows: arr.map(r => r.idx) });
  }
});
console.log(`Excel duplicate entries: ${totalExcelDuplicates}`);

// Now compare
const matched = [];
const excelOnly = [];
const websiteOnly = [];
const priceMismatches = [];
const mrpMismatches = [];
const stockMismatches = [];

excelIndex.forEach((excelEntries, key) => {
  const websiteIdx = websiteIndex.get(key);
  
  if (websiteIdx !== undefined) {
    // Matched - compare first excel entry with website
    const excelEntry = excelEntries[0]; // Use first entry for comparison
    const websiteProduct = websiteProducts[websiteIdx];
    
    const excelPtr = Number(excelEntry.row.ptr) || 0;
    const excelMrp = Number(excelEntry.row.mrp) || 0;
    const excelStock = Number(excelEntry.row.stock) || 0;
    
    const websitePrice = websiteProduct.price !== null ? Number(websiteProduct.price) : (websiteProduct.rate ? Number(websiteProduct.rate) : 0);
    const websiteMrp = Number(websiteProduct.mrp) || 0;
    const websiteStock = websiteProduct.stockQuantity !== null ? Number(websiteProduct.stockQuantity) : (websiteProduct.stock ? Number(websiteProduct.stock) : 0);
    
    const priceDiff = Math.abs(excelPtr - websitePrice);
    const mrpDiff = Math.abs(excelMrp - websiteMrp);
    const stockDiff = Math.abs(excelStock - websiteStock);
    
    matched.push({
      key,
      excel: {
        name: excelEntry.row['product name'],
        company: excelEntry.row.company,
        ptr: excelPtr,
        mrp: excelMrp,
        stock: excelStock,
        batch: excelEntry.row.batch,
        entries: excelEntries.length
      },
      website: {
        name: websiteProduct.name,
        company: websiteProduct.company,
        price: websitePrice,
        mrp: websiteMrp,
        stock: websiteStock,
        sku: websiteProduct.sku,
        rate: websiteProduct.rate,
        ptr: websiteProduct.ptr
      },
      diff: {
        price: priceDiff,
        mrp: mrpDiff,
        stock: stockDiff
      }
    });
    
    if (priceDiff > 0.01) {
      priceMismatches.push(matched[matched.length - 1]);
    }
    if (mrpDiff > 0.01) {
      mrpMismatches.push(matched[matched.length - 1]);
    }
    if (stockDiff > 0) {
      stockMismatches.push(matched[matched.length - 1]);
    }
  } else {
    // Excel only
    excelOnly.push({
      key,
      entries: excelEntries.map(e => ({
        name: e.row['product name'],
        company: e.row.company,
        ptr: Number(e.row.ptr) || 0,
        mrp: Number(e.row.mrp) || 0,
        stock: Number(e.row.stock) || 0,
        batch: e.row.batch
      }))
    });
  }
});

// Website only
websiteIndex.forEach((idx, key) => {
  if (!excelIndex.has(key)) {
    const p = websiteProducts[idx];
    websiteOnly.push({
      key,
      name: p.name,
      company: p.company,
      price: p.price !== null ? Number(p.price) : (p.rate ? Number(p.rate) : 0),
      mrp: Number(p.mrp) || 0,
      stock: p.stockQuantity !== null ? Number(p.stockQuantity) : (p.stock ? Number(p.stock) : 0),
      sku: p.sku
    });
  }
});

console.log('\n=== COMPARISON RESULTS ===');
console.log(`Matched products: ${matched.length}`);
console.log(`Excel only (not on website): ${excelOnly.length}`);
console.log(`Website only (not in Excel): ${websiteOnly.length}`);
console.log(`Price mismatches (>0.01): ${priceMismatches.length}`);
console.log(`MRP mismatches (>0.01): ${mrpMismatches.length}`);
console.log(`Stock mismatches (>0): ${stockMismatches.length}`);

// Detailed analysis
console.log('\n=== TOP 20 PRICE MISMATCHES ===');
priceMismatches
  .sort((a, b) => b.diff.price - a.diff.price)
  .slice(0, 20)
  .forEach(m => {
    console.log(`${m.excel.name} | ${m.excel.company}`);
    console.log(`  Excel PTR: ${m.excel.ptr} | Website Price: ${m.website.price} | Rate: ${m.website.rate} | Ptr: ${m.website.ptr} | Diff: ${m.diff.price}`);
  });

console.log('\n=== TOP 20 MRP MISMATCHES ===');
mrpMismatches
  .sort((a, b) => b.diff.mrp - a.diff.mrp)
  .slice(0, 20)
  .forEach(m => {
    console.log(`${m.excel.name} | ${m.excel.company}`);
    console.log(`  Excel MRP: ${m.excel.mrp} | Website MRP: ${m.website.mrp} | Diff: ${m.diff.mrp}`);
  });

console.log('\n=== TOP 20 STOCK MISMATCHES ===');
stockMismatches
  .sort((a, b) => b.diff.stock - a.diff.stock)
  .slice(0, 20)
  .forEach(m => {
    console.log(`${m.excel.name} | ${m.excel.company}`);
    console.log(`  Excel Stock: ${m.excel.stock} | Website Stock: ${m.website.stock} | Diff: ${m.diff.stock}`);
  });

// Save detailed report
const report = {
  summary: {
    excelTotalRows: excelRows.length,
    excelUniqueProducts: excelIndex.size,
    excelDuplicateEntries: totalExcelDuplicates,
    websiteTotalProducts: websiteProducts.length,
    websiteUniqueProducts: websiteIndex.size,
    matchedProducts: matched.length,
    excelOnlyProducts: excelOnly.length,
    websiteOnlyProducts: websiteOnly.length,
    priceMismatches: priceMismatches.length,
    mrpMismatches: mrpMismatches.length,
    stockMismatches: stockMismatches.length
  },
  matched,
  excelOnly,
  websiteOnly,
  priceMismatches,
  mrpMismatches,
  stockMismatches,
  excelDuplicates: excelDuplicates.slice(0, 50)
};

fs.writeFileSync('comparison_report.json', JSON.stringify(report, null, 2));
console.log('\n✅ Detailed report saved to comparison_report.json');

// Also save CSV for easy viewing
function toCSV(data, fields) {
  const header = fields.join(',');
  const rows = data.map(d => fields.map(f => {
    const val = f.split('.').reduce((o, k) => o?.[k], d);
    return val !== undefined ? `"${String(val).replace(/"/g, '""')}"` : '';
  }).join(','));
  return [header, ...rows].join('\n');
}

const csvFields = [
  'excel.name', 'excel.company', 'excel.ptr', 'excel.mrp', 'excel.stock', 'excel.batch',
  'website.name', 'website.company', 'website.price', 'website.mrp', 'website.stock', 'website.sku',
  'diff.price', 'diff.mrp', 'diff.stock'
];

const csvData = matched.map(m => ({
  'excel.name': m.excel.name,
  'excel.company': m.excel.company,
  'excel.ptr': m.excel.ptr,
  'excel.mrp': m.excel.mrp,
  'excel.stock': m.excel.stock,
  'excel.batch': m.excel.batch,
  'website.name': m.website.name,
  'website.company': m.website.company,
  'website.price': m.website.price,
  'website.mrp': m.website.mrp,
  'website.stock': m.website.stock,
  'website.sku': m.website.sku,
  'diff.price': m.diff.price,
  'diff.mrp': m.diff.mrp,
  'diff.stock': m.diff.stock
}));

fs.writeFileSync('comparison_matched.csv', toCSV(csvData, csvFields));
console.log('✅ Matched CSV saved to comparison_matched.csv');

const excelOnlyCsv = excelOnly.map(e => ({
  name: e.entries[0].name,
  company: e.entries[0].company,
  ptr: e.entries[0].ptr,
  mrp: e.entries[0].mrp,
  stock: e.entries[0].stock,
  batch: e.entries[0].batch,
  duplicateCount: e.entries.length
}));
fs.writeFileSync('comparison_excel_only.csv', toCSV(excelOnlyCsv, ['name', 'company', 'ptr', 'mrp', 'stock', 'batch', 'duplicateCount']));
console.log('✅ Excel-only CSV saved to comparison_excel_only.csv');

const websiteOnlyCsv = websiteOnly.map(w => ({
  name: w.name,
  company: w.company,
  price: w.price,
  mrp: w.mrp,
  stock: w.stock,
  sku: w.sku
}));
fs.writeFileSync('comparison_website_only.csv', toCSV(websiteOnlyCsv, ['name', 'company', 'price', 'mrp', 'stock', 'sku']));
console.log('✅ Website-only CSV saved to comparison_website_only.csv');