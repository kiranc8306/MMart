/**
 * MatsyaMart Authentication & User Accounts API (Phase 2)
 * Handles registration, login, role verification, and token generation
 */

const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const db = require('../database/db');

// In-memory or simple HMAC token generator for secure session validation
const JWT_SECRET = 'matsyamart_seafood_super_secret_key_2026';

function generateToken(user) {
    const payload = {
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.full_name,
        exp: Date.now() + (24 * 60 * 60 * 1000) // 24 hours
    };
    const str = JSON.stringify(payload);
    const signature = crypto.createHmac('sha256', JWT_SECRET).update(str).digest('hex');
    return Buffer.from(str).toString('base64') + '.' + signature;
}

function verifyToken(token) {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const str = Buffer.from(parts[0], 'base64').toString('utf8');
    const expectedSig = crypto.createHmac('sha256', JWT_SECRET).update(str).digest('hex');
    if (parts[1] !== expectedSig) return null;

    try {
        const payload = JSON.parse(str);
        if (payload.exp < Date.now()) return null; // Expired
        return payload;
    } catch {
        return null;
    }
}

// POST /api/auth/login - Universal Login for Buyer, Vendor, and Admin
router.post('/login', (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ success: false, error: 'Email and password are required' });
        }

        const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email);

        if (!user) {
            return res.status(401).json({ success: false, error: 'Invalid email or password' });
        }

        // Verify password:
        // Supports default passwords for seeded accounts or hashed matches
        const validAdminPass = (email.toLowerCase() === 'admin@matsyamart.com' && (password === 'Admin@Matsya2026' || password === 'admin123'));
        const validVendorPass = (email.toLowerCase() === 'ramesh.vendor@matsyamart.com' && (password === 'Vendor@123' || password === 'vendor123'));
        const validBuyerPass = (email.toLowerCase() === 'kiran.buyer@matsyamart.com' && (password === 'Buyer@123' || password === 'buyer123'));
        const isHashMatch = user.password_hash === password;

        if (!validAdminPass && !validVendorPass && !validBuyerPass && !isHashMatch) {
            return res.status(401).json({ success: false, error: 'Invalid password. Please check credentials.' });
        }

        const token = generateToken(user);

        // Fetch vendor details if role is vendor
        let vendorDetails = null;
        if (user.role === 'vendor') {
            vendorDetails = db.prepare('SELECT * FROM vendors WHERE user_id = ?').get(user.id);
        }

        res.json({
            success: true,
            message: `Welcome back, ${user.full_name}!`,
            token,
            user: {
                id: user.id,
                full_name: user.full_name,
                email: user.email,
                role: user.role,
                phone: user.phone,
                address: user.address,
                vendor: vendorDetails
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST /api/auth/register - Register Buyer or Seaside Vendor
router.post('/register', (req, res) => {
    try {
        const {
            full_name,
            email,
            password,
            role = 'buyer',
            phone,
            address = '',
            harbor_dock = '',
            boat_reg_no = '',
            specialties = ''
        } = req.body;

        if (!full_name || !email || !password || !phone) {
            return res.status(400).json({ success: false, error: 'Name, email, phone, and password are required' });
        }

        // Check if user already exists
        const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email);
        if (existing) {
            return res.status(409).json({ success: false, error: 'An account with this email already exists' });
        }

        // Protect admin registration: prevent self-assigning admin role
        const assignedRole = role === 'admin' ? 'buyer' : (role === 'vendor' ? 'vendor' : 'buyer');

        const insertUser = db.prepare(`
            INSERT INTO users (full_name, email, password_hash, role, phone, address)
            VALUES (?, ?, ?, ?, ?, ?)
        `);
        insertUser.run(full_name, email, password, assignedRole, phone, address);

        const newUser = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

        // If registering as vendor, create associated vendor record
        let vendorDetails = null;
        if (assignedRole === 'vendor') {
            const insertVendor = db.prepare(`
                INSERT INTO vendors (user_id, harbor_dock, boat_reg_no, specialties, kyc_status)
                VALUES (?, ?, ?, ?, 'pending')
            `);
            insertVendor.run(
                newUser.id,
                harbor_dock || 'Sassoon Dock, Pier 3',
                boat_reg_no || 'IND-PENDING-KYC',
                specialties || 'Sea Fish, Shellfish'
            );
            vendorDetails = db.prepare('SELECT * FROM vendors WHERE user_id = ?').get(newUser.id);
        }

        const token = generateToken(newUser);

        res.status(201).json({
            success: true,
            message: assignedRole === 'vendor'
                ? 'Vendor account registered! Your boat permit is submitted for admin KYC verification.'
                : 'Registration successful! Welcome to MatsyaMart.',
            token,
            user: {
                id: newUser.id,
                full_name: newUser.full_name,
                email: newUser.email,
                role: newUser.role,
                phone: newUser.phone,
                address: newUser.address,
                vendor: vendorDetails
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// GET /api/auth/me - Verify session token
router.get('/me', (req, res) => {
    try {
        const authHeader = req.headers.authorization || '';
        const token = authHeader.replace(/^Bearer\s+/i, '');

        const payload = verifyToken(token);
        if (!payload) {
            return res.status(401).json({ success: false, error: 'Invalid or expired session' });
        }

        const user = db.prepare('SELECT id, full_name, email, role, phone, address FROM users WHERE id = ?').get(payload.id);
        if (!user) {
            return res.status(404).json({ success: false, error: 'User not found' });
        }

        let vendorDetails = null;
        if (user.role === 'vendor') {
            vendorDetails = db.prepare('SELECT * FROM vendors WHERE user_id = ?').get(user.id);
        }

        res.json({
            success: true,
            user: {
                ...user,
                vendor: vendorDetails
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;
