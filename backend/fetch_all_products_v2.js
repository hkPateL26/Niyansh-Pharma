const https = require('https');
const fs = require('fs');

const BASE_URL = 'https://niyanshpharma.com/api/products';
const LIMIT = 1000;
const FIELDS = 'catalog';

async function fetchPage(skip) {
  return new Promise((resolve, reject) => {
    const url = `${BASE_URL}?limit=${LIMIT}&skip=${skip}&fields=${FIELDS}`;
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json);
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

async function fetchAllProducts() {
  console.log('Fetching all products...');
  let allProducts = [];
  let skip = 0;
  let hasMore = true;
  let total = 0;
  
  while (hasMore) {
    console.log(`Fetching skip=${skip}...`);
    const result = await fetchPage(skip);
    
    if (!result.success) {
      console.error('API error:', result);
      break;
    }
    
    if (total === 0) {
      total = result.total;
      console.log(`Total products: ${total}`);
    }
    
    if (result.products && result.products.length > 0) {
      allProducts = allProducts.concat(result.products);
      console.log(`Fetched ${result.products.length} products (total so far: ${allProducts.length})`);
      skip += LIMIT;
      
      // Stop when we've fetched enough products
      if (allProducts.length >= total) {
        allProducts = allProducts.slice(0, total);
        hasMore = false;
      } else if (result.products.length < LIMIT) {
        hasMore = false;
      }
    } else {
      hasMore = false;
    }
    
    await new Promise(r => setTimeout(r, 100));
  }
  
  console.log(`\n✅ Done! Total fetched: ${allProducts.length}`);
  return allProducts;
}

fetchAllProducts()
  .then(products => {
    fs.writeFileSync('website_products.json', JSON.stringify(products, null, 2));
    console.log('Saved to website_products.json');
    
    if (products.length > 0) {
      console.log('\nSample product:');
      console.log(JSON.stringify(products[0], null, 2));
    }
  })
  .catch(err => {
    console.error('Error:', err);
    process.exit(1);
  });