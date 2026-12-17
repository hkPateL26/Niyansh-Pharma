const Product = require('./models/Product');

async function fetchProducts() {
  const products = await Product.find({}, { fields: 'name,sku,company,price,mrp,stockQuantity,packing', limit: 20 });
  console.log('Total products:', products.length);
  products.forEach(p => console.log(p));
}
fetchProducts().catch(console.error);