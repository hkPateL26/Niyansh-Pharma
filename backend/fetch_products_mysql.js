const mysqlModel = require('./config/mysqlModel');
const Product = mysqlModel.getModel('Product');

async function fetchProducts() {
  const products = await Product.find({}, { fields: 'name,sku,company,price,mrp,stockQuantity,packing', limit: 10 });
  console.log('Total products:', products.length);
  products.forEach(p => console.log(p));
}
fetchProducts().catch(console.error);