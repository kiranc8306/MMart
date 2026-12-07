/**
 * MatsyaMart (MastyaMart) Backend Server
 * Express.js & Node.js REST API with SQL Database Management
 */

const express = require('express');
const cors = require('cors');
const path = require('path');

// Initialize database schema
require('./database/db');

// Route Handlers
const authRouter = require('./routes/auth');
const productsRouter = require('./routes/products');
const vendorsRouter = require('./routes/vendors');
const ordersRouter = require('./routes/orders');
const adminRouter = require('./routes/admin');
const paymentsRouter = require('./routes/payments');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve Frontend Static Assets Directly
const frontendPath = path.join(__dirname, '../seafood-frontend');
app.use(express.static(frontendPath));

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/products', productsRouter);
app.use('/api/vendors', vendorsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/admin', adminRouter);
app.use('/api/payments', paymentsRouter);

// Health Check API
app.get('/api/health', (req, res) => {
    res.json({
        status: 'UP',
        system: 'MatsyaMart Pier-to-Door Seafood Platform',
        timestamp: new Date().toISOString()
    });
});

// Fallback to frontend index.html for buyer storefront
app.get('*', (req, res) => {
    res.sendFile(path.join(frontendPath, 'index.html'));
});

// Start Server only when executed directly
if (require.main === module) {
    const server = app.listen(PORT, () => {
        console.log(`=======================================================`);
        console.log(`🌊 MatsyaMart Express API & Web Server is Live!`);
        console.log(`📍 Port: http://localhost:${PORT}`);
        console.log(`🛒 Buyer Storefront:  http://localhost:${PORT}/index.html`);
        console.log(`⚓ Vendor Portal:     http://localhost:${PORT}/vendor.html`);
        console.log(`🛡️ Admin Console:     http://localhost:${PORT}/admin.html`);
        console.log(`🗄️ SQL Database:      Initialized via node:sqlite`);
        console.log(`=======================================================`);
    });

    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            const ALT_PORT = 5001;
            console.log(`⚠️ Port ${PORT} busy, starting on backup port http://localhost:${ALT_PORT}...`);
            app.listen(ALT_PORT, () => {
                console.log(`🌊 MatsyaMart Server running on http://localhost:${ALT_PORT}`);
            });
        } else {
            console.error('Server error:', err);
        }
    });
}

module.exports = app;
