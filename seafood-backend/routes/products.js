const express = require('express');
const router = express.Router();
const db = require('../database/db');

// GET /api/products - Get all catch listings (with optional ?category= and ?all=true)
router.get('/', (req, res) => {
    try {
        const { category, all } = req.query;
        let query = `
            SELECT 
                p.id,
                p.common_name AS name,
                p.local_name,
                p.category,
                p.price_per_kg AS price,
                p.available_stock_kg AS stock,
                p.dock_location AS dock,
                p.catch_landing_time AS time,
                p.supported_cuts AS cuts,
                p.image_url AS image,
                p.is_active,
                p.freshness_grade,
                CASE WHEN p.is_active = 1 THEN 'In Stock' ELSE 'Sold Out' END AS status,
                COALESCE(u.full_name, 'Capt. Ramesh Patil') AS vendor
            FROM products p
            LEFT JOIN vendors v ON p.vendor_id = v.id
            LEFT JOIN users u ON v.user_id = u.id
            WHERE 1=1
        `;
        let params = [];

        // Buyer storefront only wants active stock unless explicitly asking for all
        if (all !== 'true') {
            query += ' AND p.is_active = 1';
        }

        if (category && category !== 'all') {
            query += ' AND p.category = ?';
            params.push(category);
        }

        query += ' ORDER BY p.id DESC';
        const stmt = db.prepare(query);
        const rows = stmt.all(...params);

        res.json({ success: true, count: rows.length, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST /api/products - Vendor creates new fresh catch listing
router.post('/', (req, res) => {
    try {
        const {
            vendor_id = 1,
            name,
            common_name,
            local_name = '',
            category,
            price,
            price_per_kg,
            stock,
            available_stock_kg,
            dock,
            dock_location,
            time,
            catch_landing_time,
            cuts,
            supported_cuts = 'Whole Cleaned, Steaks',
            image,
            image_url = 'https://images.unsplash.com/photo-1534043464124-3be32fe00099?auto=format&fit=crop&w=600&q=80'
        } = req.body;

        const resolvedName = common_name || name;
        const resolvedPrice = price_per_kg || price;
        const resolvedStock = available_stock_kg || stock;
        const resolvedDock = dock_location || dock || 'Sassoon Dock, Pier 3';
        const resolvedTime = catch_landing_time || time || '05:30 AM Morning Tide';
        const resolvedCuts = supported_cuts || cuts || 'Whole Cleaned, Steaks';
        const resolvedImage = image_url || image || 'https://images.unsplash.com/photo-1534043464124-3be32fe00099?auto=format&fit=crop&w=600&q=80';

        if (!resolvedName || !category || !resolvedPrice || !resolvedStock) {
            return res.status(400).json({ success: false, error: 'Missing mandatory catch details (name, category, price, stock)' });
        }

        const stmt = db.prepare(`
            INSERT INTO products 
            (vendor_id, common_name, local_name, category, price_per_kg, available_stock_kg, dock_location, catch_landing_time, supported_cuts, image_url, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        `);

        stmt.run(
            vendor_id,
            resolvedName,
            local_name,
            category,
            resolvedPrice,
            resolvedStock,
            resolvedDock,
            resolvedTime,
            resolvedCuts,
            resolvedImage
        );

        res.status(201).json({ success: true, message: `Catch "${resolvedName}" listed successfully in MatsyaMart database` });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// PUT /api/products/:id/stock - Toggle in-stock or sold-out status
router.put('/:id/stock', (req, res) => {
    try {
        const { id } = req.params;
        const { is_active } = req.body;

        const current = db.prepare('SELECT is_active FROM products WHERE id = ?').get(id);
        if (!current) {
            return res.status(404).json({ success: false, error: 'Product not found' });
        }

        const newStatus = is_active !== undefined ? (is_active ? 1 : 0) : (current.is_active ? 0 : 1);
        const stmt = db.prepare('UPDATE products SET is_active = ? WHERE id = ?');
        stmt.run(newStatus, id);

        res.json({ 
            success: true, 
            message: `Catch status toggled to ${newStatus === 1 ? 'In Stock' : 'Sold Out'}`,
            is_active: newStatus 
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// DELETE /api/products/:id - Delete catch listing
router.delete('/:id', (req, res) => {
    try {
        const { id } = req.params;
        const stmt = db.prepare('DELETE FROM products WHERE id = ?');
        stmt.run(id);

        res.json({ success: true, message: 'Catch listing deleted from database' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;
