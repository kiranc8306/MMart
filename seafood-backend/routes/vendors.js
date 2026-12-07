const express = require('express');
const router = express.Router();
const db = require('../database/db');

// GET /api/vendors - List all registered seaside vendors
router.get('/', (req, res) => {
    try {
        const stmt = db.prepare(`
            SELECT v.*, u.full_name, u.email, u.phone 
            FROM vendors v
            JOIN users u ON v.user_id = u.id
            ORDER BY v.id DESC
        `);
        const rows = stmt.all();
        res.json({ success: true, count: rows.length, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST /api/vendors/register - Register a new seaside fisherman / vendor
router.post('/register', (req, res) => {
    try {
        const {
            full_name,
            email,
            phone,
            harbor_dock,
            boat_reg_no,
            specialties = 'Fresh Sea Fish'
        } = req.body;

        if (!full_name || !email || !phone || !harbor_dock || !boat_reg_no) {
            return res.status(400).json({ success: false, error: 'All registration fields are required' });
        }

        // Insert user record first
        const userStmt = db.prepare(`
            INSERT INTO users (full_name, email, password_hash, role, phone, address)
            VALUES (?, ?, 'default_hash', 'vendor', ?, ?)
        `);
        userStmt.run(full_name, email, phone, harbor_dock);

        // Fetch inserted user id
        const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);

        // Insert vendor record
        const vendorStmt = db.prepare(`
            INSERT INTO vendors (user_id, harbor_dock, boat_reg_no, specialties, kyc_status)
            VALUES (?, ?, ?, ?, 'pending')
        `);
        vendorStmt.run(user.id, harbor_dock, boat_reg_no, specialties);

        res.status(201).json({ success: true, message: 'Vendor registration submitted for admin approval' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;
