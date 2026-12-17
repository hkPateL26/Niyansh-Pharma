const fs = require('fs');
let content = fs.readFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', 'utf8');

// Use regex to handle any whitespace variations
content = content.replace(
  /display: 'flex',\s*alignItems: 'center',\s*justifyContent: 'center',/g,
  "overflow: 'auto',"
);

content = content.replace(
  /border: '1px solid var\(--border-light, #e2e8f0\)',\s*\}\}/g,
  "border: '1px solid var(--border-light, #e2e8f0)',\n              margin: '0 auto',\n            }}"
);

fs.writeFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', content, 'utf8');
console.log('Done!');