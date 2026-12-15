const Product = require('./models/Product');
const mongoose = require('mongoose');
require('dotenv').config();

async function fetchProducts() {
  await mongoose.connect(process.env.MONGODB_URI);
  const products = await Product.find({}, 'name sku company price mrp stockQuantity packing').lean();
  console.log('Total products in DB:', products.length);
  products.slice(0, 10).forEach(p => console.log(p));
  await mongoose.disconnect();
}
fetchProducts().catch(console.error);