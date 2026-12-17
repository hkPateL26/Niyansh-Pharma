const fs = require('fs');
let content = fs.readFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', 'utf8');

// Fix duplicate overflow keys - remove the second occurrence in each case
content = content.replace(
  /overflow: 'auto',\s*padding: '20px',\s*overflow: 'hidden',/g,
  "overflow: 'hidden',\n            padding: '20px',"
);

content = content.replace(
  /overflow: 'auto',\s*padding: '16px',\s*overflow: 'hidden',/g,
  "overflow: 'hidden',\n            padding: '16px',"
);

fs.writeFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', content, 'utf8');
console.log('Fixed duplicate overflow keys!');