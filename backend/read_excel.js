const XLSX = require('xlsx');
const workbook = XLSX.readFile('C:/temp/excel_import.xlsx');
console.log('Sheets:', workbook.SheetNames);
workbook.SheetNames.forEach(sheetName => {
  const worksheet = workbook.Sheets[sheetName];
  const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
  console.log('=== Sheet:', sheetName, '===');
  console.log('Rows:', jsonData.length);
  console.log('Headers:', jsonData[0]);
  jsonData.slice(1, 6).forEach((row, i) => console.log('Row', i+1, ':', row));
  console.log();
});