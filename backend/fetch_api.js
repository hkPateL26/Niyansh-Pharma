const https = require('https');

https.get('https://niyanshpharma.com/api/products?limit=10&fields=catalog', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    try {
      const json = JSON.parse(data);
      console.log('Success:', json.success);
      console.log('Total:', json.total);
      console.log('Products:', json.products ? json.products.length : 0);
      if (json.products) {
        json.products.forEach(p => console.log(p));
      }
    } catch (e) {
      console.log('Raw:', data.substring(0, 500));
    }
  });
}).on('error', console.error);