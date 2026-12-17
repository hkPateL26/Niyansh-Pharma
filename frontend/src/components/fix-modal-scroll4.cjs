const fs = require('fs');
let content = fs.readFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', 'utf8');

// Replace the specific lines we need
// 1. Replace the overlay div style - change from flex center to overflow auto
content = content.replace(
  "            display: 'flex',\r            alignItems: 'center',\r            justifyContent: 'center',",
  "            overflow: 'auto',"
);

// 2. Add margin to modal shell style
content = content.replace(
  "              border: '1px solid var(--border-light, #e2e8f0)',\r            }}",
  "              border: '1px solid var(--border-light, #e2e8f0)',\r              margin: '0 auto',\r            }}"
);

fs.writeFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', content, 'utf8');
console.log('Done!');