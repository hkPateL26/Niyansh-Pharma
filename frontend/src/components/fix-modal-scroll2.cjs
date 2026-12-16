const fs = require('fs');
let content = fs.readFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', 'utf8');

// Replace the specific lines we need
// 1. Replace the overlay div style
content = content.replace(
  "            display: 'flex',\n            alignItems: 'center',\n            justifyContent: 'center',",
  "            overflow: 'auto',"
);

// 2. Replace the modal shell style - maxHeight and add margin
content = content.replace(
  "              maxHeight: '90vh',",
  "              maxHeight: 'calc(100vh - 32px)',"
);

content = content.replace(
  "              border: '1px solid var(--border-light, #e2e8f0)',\n            }}",
  "              border: '1px solid var(--border-light, #e2e8f0)',\n              margin: '0 auto',\n            }}"
);

fs.writeFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', content, 'utf8');
console.log('Done!');