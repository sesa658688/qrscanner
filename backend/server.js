const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const path = require("path");
// const app = express();
// const PORT = process.env.PORT || 5000;

//const PORT = 3000;

// Bind to all network interfaces (not just localhost)
const app = express();

const PORT = process.env.PORT || 5000;
const HOST = '0.0.0.0';

app.listen(PORT, HOST, () => {
  console.log(`Server running on http://${HOST}:${PORT}`);
});
// Middleware
app.use(cors());
app.use(express.json());

app.use(express.static(path.join(__dirname, "../frontend/build")));

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/build", "index.html"));
});

// MongoDB connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/qr-tracker', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

// Product Schema
const productSchema = new mongoose.Schema({
  productId: { type: String, unique: true, required: true },
  name: { type: String, required: true },
  description: { type: String },
  qrCode: { type: String, unique: true, required: true }, // This will be the QR data
  createdAt: { type: Date, default: Date.now },
  createdBy: { type: String, required: true }
});

// Scan Log Schema
const scanLogSchema = new mongoose.Schema({
  productId: { type: String, required: true },
  scannerName: { type: String, required: true },
  location: {
    latitude: { type: Number },
    longitude: { type: Number },
    address: { type: String }
  },
  timestamp: { type: Date, default: Date.now },
  userAgent: { type: String }, // To track device info
  ipAddress: { type: String }
});

const Product = mongoose.model('Product', productSchema);
const ScanLog = mongoose.model('ScanLog', scanLogSchema);

// Routes

// Create a new product with QR code
app.post('/api/products', async (req, res) => {
  try {
    const { name, description, createdBy } = req.body;
    
    if (!name || !createdBy) {
      return res.status(400).json({ error: 'Name and createdBy are required' });
    }

    const productId = uuidv4();
    const qrCode = `${req.protocol}://${req.get('host')}/scan/${productId}`;
    
    const product = new Product({
      productId,
      name,
      description,
      qrCode,
      createdBy
    });

    await product.save();
    res.status(201).json(product);
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({ error: 'Failed to create product' });
  }
});

// Get all products
app.get('/api/products', async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.json(products);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

// Get product by ID
app.get('/api/products/:productId', async (req, res) => {
  try {
    const product = await Product.findOne({ productId: req.params.productId });
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json(product);
  } catch (error) {
    console.error('Error fetching product:', error);
    res.status(500).json({ error: 'Failed to fetch product' });
  }
});

// Log a scan event
app.post('/api/scan/:productId', async (req, res) => {
  try {
    const { productId } = req.params;
    const { scannerName, location } = req.body;

    if (!scannerName) {
      return res.status(400).json({ error: 'Scanner name is required' });
    }

    // Verify product exists
    const product = await Product.findOne({ productId });
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const scanLog = new ScanLog({
      productId,
      scannerName,
      location,
      userAgent: req.get('User-Agent'),
      ipAddress: req.ip || req.connection.remoteAddress
    });

    await scanLog.save();
    
    // Return product info along with scan confirmation
    res.json({ 
      message: 'Scan logged successfully',
      product,
      scanLog
    });
  } catch (error) {
    console.error('Error logging scan:', error);
    res.status(500).json({ error: 'Failed to log scan' });
  }
});

// Get scan history for a product
app.get('/api/products/:productId/scans', async (req, res) => {
  try {
    const { productId } = req.params;
    const scans = await ScanLog.find({ productId }).sort({ timestamp: -1 });
    res.json(scans);
  } catch (error) {
    console.error('Error fetching scan history:', error);
    res.status(500).json({ error: 'Failed to fetch scan history' });
  }
});

// Scan page route (this would redirect to your frontend)
app.get('/scan/:productId', (req, res) => {
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  res.redirect(`${frontendUrl}/scan/${req.params.productId}`);
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
