const express = require('express');
const router = express.Router();
const db = require('../database/db');

// GET /api/orders - Get orders list with buyer info, items summary, line items & escrow status
router.get('/', (req, res) => {
    try {
        const { buyer_id } = req.query;
        let query = `
            SELECT 
                o.id,
                o.order_number,
                o.buyer_id,
                o.total_amount,
                o.delivery_address,
                o.order_status,
                o.chilled_temperature,
                o.created_at,
                u.full_name AS buyer_name, 
                u.phone AS buyer_phone,
                t.transaction_ref,
                t.payment_method,
                t.escrow_status,
                t.vendor_payout,
                t.released_at,
                COALESCE(
                    (SELECT GROUP_CONCAT(p.common_name || ' (' || oi.quantity_kg || ' kg)', ', ') 
                     FROM order_items oi 
                     LEFT JOIN products p ON oi.product_id = p.id 
                     WHERE oi.order_id = o.id),
                    'Fresh Seafood Assortment'
                ) AS items_summary
            FROM orders o
            LEFT JOIN users u ON o.buyer_id = u.id
            LEFT JOIN escrow_transactions t ON t.order_id = o.id
            WHERE 1=1
        `;
        const params = [];

        if (buyer_id) {
            query += ' AND o.buyer_id = ?';
            params.push(buyer_id);
        }

        query += ' ORDER BY o.id DESC';
        const rows = db.prepare(query).all(...params);

        const itemStmt = db.prepare(`
            SELECT 
                oi.id,
                oi.product_id,
                oi.quantity_kg,
                oi.unit_price,
                oi.cut_choice,
                oi.subtotal,
                COALESCE(p.common_name, 'Fresh Seafood') AS product_name,
                p.dock_location AS dock
            FROM order_items oi
            LEFT JOIN products p ON oi.product_id = p.id
            WHERE oi.order_id = ?
        `);

        const enriched = rows.map(row => ({
            ...row,
            items: itemStmt.all(row.id)
        }));

        res.json({ success: true, count: enriched.length, data: enriched });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST /api/orders - Create a new order with items
router.post('/', (req, res) => {
    try {
        const { buyer_id = 2, delivery_address = '402 Sea Breeze Apts, Mumbai', items = [], total_amount } = req.body;

        if (!items || items.length === 0 || !total_amount) {
            return res.status(400).json({ success: false, error: 'Order must contain items and total amount' });
        }

        const orderNumber = 'MM-' + Math.floor(1000 + Math.random() * 9000);

        const orderStmt = db.prepare(`
            INSERT INTO orders (order_number, buyer_id, total_amount, delivery_address, order_status)
            VALUES (?, ?, ?, ?, 'packing_with_ice')
        `);
        orderStmt.run(orderNumber, buyer_id, total_amount, delivery_address);

        const order = db.prepare('SELECT id FROM orders WHERE order_number = ?').get(orderNumber);

        // Insert order items
        const itemStmt = db.prepare(`
            INSERT INTO order_items (order_id, product_id, quantity_kg, unit_price, cut_choice, subtotal)
            VALUES (?, ?, ?, ?, ?, ?)
        `);

        for (const item of items) {
            // Find or fallback valid product_id
            const productId = item.id || 1;
            const quantity = item.quantity || 1;
            const price = item.price || 500;
            const cut = item.cut || 'Whole Cleaned';
            itemStmt.run(order.id, productId, quantity, price, cut, price * quantity);
        }

        res.status(201).json({
            success: true,
            order_number: orderNumber,
            order_id: order.id,
            total_amount,
            message: `Order #${orderNumber} placed successfully. Packing with ice!`
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// PUT /api/orders/:id/status - Update order dispatch status
router.put('/:id/status', (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        const stmt = db.prepare('UPDATE orders SET order_status = ? WHERE id = ? OR order_number = ?');
        stmt.run(status, id, id);

        res.json({ success: true, message: `Order #${id} status updated to ${status}` });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;
