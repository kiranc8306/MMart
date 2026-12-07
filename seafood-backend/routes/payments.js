/**
 * MatsyaMart Payment Gateway & Escrow Settlement System (Phase 3)
 * Manages UPI/Card/NetBanking checkout, buyer escrow protection, and direct vendor payouts
 */

const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const db = require('../database/db');

const PLATFORM_FEE_PERCENT = 0.03; // 3% platform commission for ice-packing & quality assurance

// POST /api/payments/checkout - Process order payment and hold funds in escrow
router.post('/checkout', (req, res) => {
    try {
        const {
            buyer_id = 2,
            delivery_address = 'Flat 402, Sea Breeze Apts, Mumbai',
            total_amount,
            items = [],
            payment_method = 'UPI',
            payment_meta = {}
        } = req.body;

        if (!items || items.length === 0 || !total_amount) {
            return res.status(400).json({ success: false, error: 'Cart items and total amount are required for checkout' });
        }

        const validMethods = ['UPI', 'CARD', 'NET_BANKING', 'COD'];
        const method = validMethods.includes(payment_method.toUpperCase()) 
            ? payment_method.toUpperCase() 
            : 'UPI';

        // 1. Create order
        const orderNumber = 'MM-' + Math.floor(1000 + Math.random() * 9000);
        const orderStmt = db.prepare(`
            INSERT INTO orders (order_number, buyer_id, total_amount, delivery_address, order_status)
            VALUES (?, ?, ?, ?, 'packing_with_ice')
        `);
        orderStmt.run(orderNumber, buyer_id, total_amount, delivery_address);
        const order = db.prepare('SELECT id FROM orders WHERE order_number = ?').get(orderNumber);

        // 2. Insert order items
        const itemStmt = db.prepare(`
            INSERT INTO order_items (order_id, product_id, quantity_kg, unit_price, cut_choice, subtotal)
            VALUES (?, ?, ?, ?, ?, ?)
        `);

        let primaryVendorId = 1;
        for (const item of items) {
            const prodId = item.id || 1;
            const qty = item.quantity || 1;
            const price = item.price || 500;
            const cut = item.cut || 'Whole Cleaned';
            itemStmt.run(order.id, prodId, qty, price, cut, price * qty);

            // Fetch vendor_id if possible
            const p = db.prepare('SELECT vendor_id FROM products WHERE id = ?').get(prodId);
            if (p && p.vendor_id) primaryVendorId = p.vendor_id;
        }

        // 3. Compute Escrow Payout & Platform Fee
        const platformFee = Number((total_amount * PLATFORM_FEE_PERCENT).toFixed(2));
        const vendorPayout = Number((total_amount - platformFee).toFixed(2));
        const txRef = `PAY-${orderNumber}-${method}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

        // 4. Record Escrow Transaction (held safely until chilled delivery verified)
        const escrowStmt = db.prepare(`
            INSERT INTO escrow_transactions 
            (order_id, buyer_id, vendor_id, amount, platform_fee, vendor_payout, payment_method, transaction_ref, escrow_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'held_in_escrow')
        `);
        escrowStmt.run(order.id, buyer_id, primaryVendorId, total_amount, platformFee, vendorPayout, method, txRef);

        res.status(201).json({
            success: true,
            order_number: orderNumber,
            transaction_ref: txRef,
            payment_method: method,
            amount: total_amount,
            platform_fee: platformFee,
            vendor_payout: vendorPayout,
            escrow_status: 'held_in_escrow',
            message: `Payment of ₹${total_amount} processed via ${method}. Funds securely locked in MatsyaMart Escrow until chilled arrival!`
        });
    } catch (err) {
        console.error('Checkout error:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// GET /api/payments/escrow-summary - Real-time Escrow pool metrics for Admin & Vendors
router.get('/escrow-summary', (req, res) => {
    try {
        const heldRes = db.prepare(`
            SELECT COALESCE(SUM(amount), 0) AS total_held, COUNT(*) AS count 
            FROM escrow_transactions 
            WHERE escrow_status = 'held_in_escrow'
        `).get();

        const releasedRes = db.prepare(`
            SELECT COALESCE(SUM(vendor_payout), 0) AS total_released, COUNT(*) AS count 
            FROM escrow_transactions 
            WHERE escrow_status = 'released_to_vendor'
        `).get();

        const feesRes = db.prepare(`
            SELECT COALESCE(SUM(platform_fee), 0) AS total_fees 
            FROM escrow_transactions
        `).get();

        // Recent 10 escrow transactions with order, buyer and vendor details
        const txList = db.prepare(`
            SELECT 
                t.*,
                o.order_number,
                o.order_status,
                u.full_name AS buyer_name,
                v.harbor_dock
            FROM escrow_transactions t
            LEFT JOIN orders o ON t.order_id = o.id
            LEFT JOIN users u ON t.buyer_id = u.id
            LEFT JOIN vendors v ON t.vendor_id = v.id
            ORDER BY t.id DESC
            LIMIT 10
        `).all();

        res.json({
            success: true,
            data: {
                total_held_escrow: heldRes.total_held,
                held_orders_count: heldRes.count,
                total_released_payouts: releasedRes.total_released,
                released_orders_count: releasedRes.count,
                total_platform_fees: feesRes.total_fees,
                recent_transactions: txList
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST /api/payments/release/:orderId - Release escrow funds directly to fisherman's account
router.post('/release/:orderId', (req, res) => {
    try {
        const { orderId } = req.params;

        const tx = db.prepare(`
            SELECT t.* 
            FROM escrow_transactions t
            LEFT JOIN orders o ON t.order_id = o.id
            WHERE t.order_id = ? 
               OR t.transaction_ref = ? 
               OR o.order_number = ?
        `).get(orderId, orderId, orderId);

        if (!tx) {
            return res.status(404).json({ success: false, error: 'Escrow transaction not found' });
        }

        if (tx.escrow_status === 'released_to_vendor') {
            return res.json({ success: true, message: 'Escrow already released to vendor.' });
        }

        // Release escrow
        db.prepare(`
            UPDATE escrow_transactions 
            SET escrow_status = 'released_to_vendor', released_at = CURRENT_TIMESTAMP 
            WHERE id = ?
        `).run(tx.id);

        // Update order status to delivered
        db.prepare(`
            UPDATE orders 
            SET order_status = 'delivered' 
            WHERE id = ?
        `).run(tx.order_id);

        // Credit vendor revenue
        db.prepare(`
            UPDATE vendors 
            SET today_revenue = today_revenue + ? 
            WHERE id = ?
        `).run(tx.vendor_payout, tx.vendor_id);

        res.json({
            success: true,
            message: `⚡ ₹${tx.vendor_payout} released from escrow directly into coastal fisherman bank account (Tx Ref: ${tx.transaction_ref}).`,
            payout: tx.vendor_payout
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST /api/payments/settle-all - Admin instant batch settlement for all verified orders
router.post('/settle-all', (req, res) => {
    try {
        const pendingTxs = db.prepare(`
            SELECT * FROM escrow_transactions 
            WHERE escrow_status = 'held_in_escrow'
        `).all();

        if (pendingTxs.length === 0) {
            return res.json({ success: true, message: 'All escrow funds are already settled.', settled_count: 0 });
        }

        let totalSettled = 0;
        const updateTxStmt = db.prepare(`
            UPDATE escrow_transactions 
            SET escrow_status = 'released_to_vendor', released_at = CURRENT_TIMESTAMP 
            WHERE id = ?
        `);
        const updateVendorStmt = db.prepare(`
            UPDATE vendors 
            SET today_revenue = today_revenue + ? 
            WHERE id = ?
        `);
        const updateOrderStmt = db.prepare(`
            UPDATE orders 
            SET order_status = 'delivered' 
            WHERE id = ?
        `);

        for (const tx of pendingTxs) {
            updateTxStmt.run(tx.id);
            updateVendorStmt.run(tx.vendor_payout, tx.vendor_id);
            updateOrderStmt.run(tx.order_id);
            totalSettled += tx.vendor_payout;
        }

        res.json({
            success: true,
            settled_count: pendingTxs.length,
            total_settled_amount: Number(totalSettled.toFixed(2)),
            message: `⚡ Instant Escrow Settlement Complete: ₹${totalSettled.toFixed(2)} transferred across ${pendingTxs.length} seaside vendor accounts!`
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// GET /api/payments/vendor/:vendorId - Vendor's earnings & escrow overview
router.get('/vendor/:vendorId', (req, res) => {
    try {
        const { vendorId } = req.params;

        const summary = db.prepare(`
            SELECT 
                COALESCE(SUM(CASE WHEN escrow_status = 'released_to_vendor' THEN vendor_payout ELSE 0 END), 0) AS settled_payout,
                COALESCE(SUM(CASE WHEN escrow_status = 'held_in_escrow' THEN vendor_payout ELSE 0 END), 0) AS pending_escrow,
                COUNT(*) AS total_orders
            FROM escrow_transactions
            WHERE vendor_id = ?
        `).get(vendorId);

        const txs = db.prepare(`
            SELECT t.*, o.order_number 
            FROM escrow_transactions t
            JOIN orders o ON t.order_id = o.id
            WHERE t.vendor_id = ?
            ORDER BY t.id DESC
            LIMIT 10
        `).all(vendorId);

        res.json({
            success: true,
            data: {
                ...summary,
                transactions: txs
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;
