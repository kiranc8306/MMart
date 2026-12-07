-- ============================================================================
-- MATSYAMART (MASTYAMART) RELATIONAL DATABASE SCHEMA (SQL)
-- Pier-to-Door Seafood Marketplace Architecture
-- Supports: 1. Buyer / Consumer, 2. Seaside Vendor, 3. Platform Admin
-- ============================================================================

-- 1. USERS TABLE
-- Handles authentication & role-based access for Buyers, Seaside Vendors, and Admins
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK(role IN ('buyer', 'vendor', 'admin')),
    phone VARCHAR(20) NOT NULL,
    address TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. SEASIDE VENDORS TABLE
-- Profiles of coastal fishermen, dockside vendors, and harbor cooperatives
CREATE TABLE IF NOT EXISTS vendors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    harbor_dock VARCHAR(150) NOT NULL,
    boat_reg_no VARCHAR(60) NOT NULL,
    fishery_license VARCHAR(80),
    specialties TEXT,
    kyc_status VARCHAR(20) DEFAULT 'pending' CHECK(kyc_status IN ('pending', 'approved', 'rejected')),
    today_revenue DECIMAL(10, 2) DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 3. SEAFOOD PRODUCTS / CATCH TABLE
-- Daily morning catches landed by vendors directly at coastal piers
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id INTEGER NOT NULL,
    common_name VARCHAR(120) NOT NULL,
    local_name VARCHAR(120),
    category VARCHAR(40) NOT NULL CHECK(category IN ('fish', 'prawns', 'crabs', 'shellfish')),
    price_per_kg DECIMAL(10, 2) NOT NULL,
    available_stock_kg DECIMAL(8, 2) NOT NULL,
    dock_location VARCHAR(150) NOT NULL,
    catch_landing_time VARCHAR(80) NOT NULL,
    supported_cuts TEXT DEFAULT 'Whole Cleaned, Steaks, Fillets',
    image_url TEXT,
    is_active BOOLEAN DEFAULT 1,
    freshness_grade VARCHAR(10) DEFAULT 'A+',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
);

-- 4. ORDERS TABLE
-- Buyer purchases with cold-chain packaging status
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number VARCHAR(30) UNIQUE NOT NULL,
    buyer_id INTEGER NOT NULL,
    total_amount DECIMAL(10, 2) NOT NULL,
    delivery_address TEXT NOT NULL,
    order_status VARCHAR(30) DEFAULT 'received' 
        CHECK(order_status IN ('received', 'packing_with_ice', 'dispatched', 'delivered', 'cancelled')),
    chilled_temperature DECIMAL(4, 1) DEFAULT 1.5,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (buyer_id) REFERENCES users(id)
);

-- 5. ORDER ITEMS TABLE
-- Line items for individual fish/seafood items in an order
CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity_kg DECIMAL(6, 2) NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    cut_choice VARCHAR(60) DEFAULT 'Whole Cleaned',
    subtotal DECIMAL(10, 2) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id)
);

-- 6. COLD-CHAIN & QUALITY AUDITS TABLE
-- Real-time telemetry monitoring for pier-level ice storage compliance (0°C - 4°C)
CREATE TABLE IF NOT EXISTS quality_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dock_hub VARCHAR(120) NOT NULL,
    sensor_id VARCHAR(50) NOT NULL,
    temperature_celsius DECIMAL(4, 1) NOT NULL,
    status VARCHAR(20) DEFAULT 'PASS' CHECK(status IN ('PASS', 'WARNING', 'FAIL')),
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 7. ESCROW TRANSACTIONS & VENDOR PAYOUTS TABLE (Phase 3)
-- Buyer funds are securely held in escrow until chilled seafood delivery is verified
CREATE TABLE IF NOT EXISTS escrow_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    buyer_id INTEGER NOT NULL,
    vendor_id INTEGER NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    platform_fee DECIMAL(10, 2) NOT NULL,
    vendor_payout DECIMAL(10, 2) NOT NULL,
    payment_method VARCHAR(40) NOT NULL CHECK(payment_method IN ('UPI', 'CARD', 'NET_BANKING', 'COD')),
    transaction_ref VARCHAR(80) UNIQUE NOT NULL,
    escrow_status VARCHAR(30) DEFAULT 'held_in_escrow' CHECK(escrow_status IN ('held_in_escrow', 'released_to_vendor', 'refunded')),
    released_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (buyer_id) REFERENCES users(id),
    FOREIGN KEY (vendor_id) REFERENCES vendors(id)
);

-- ----------------------------------------------------------------------------
-- INITIAL SEED DATA FOR MATSYAMART
-- ----------------------------------------------------------------------------

-- Seed Users
INSERT OR IGNORE INTO users (id, full_name, email, password_hash, role, phone, address) VALUES
(1, 'Ramesh Patil (Capt)', 'ramesh.vendor@matsyamart.com', 'vendor_secret_hash', 'vendor', '+91 98200 11111', 'Sassoon Dock, Pier 3, Colaba, Mumbai'),
(2, 'Kiran Kumar', 'kiran.buyer@matsyamart.com', 'buyer_secret_hash', 'buyer', '+91 98200 22222', 'Flat 402, Sea Breeze Apts, Mumbai'),
(3, 'Chief Marine Officer', 'admin@matsyamart.com', 'admin_secret_hash', 'admin', '+91 98200 33333', 'Coastal Operations HQ, Marine Drive');

-- Seed Vendors
INSERT OR IGNORE INTO vendors (id, user_id, harbor_dock, boat_reg_no, fishery_license, specialties, kyc_status, today_revenue) VALUES
(1, 1, 'Sassoon Dock, Pier 3', 'IND-MH-01-F-1029', 'FISH-MAH-2024-88', 'Pomfret, Surmai, Tiger Prawns', 'approved', 18450.00);

-- Seed Products
INSERT OR IGNORE INTO products (id, vendor_id, common_name, local_name, category, price_per_kg, available_stock_kg, dock_location, catch_landing_time, supported_cuts, image_url, is_active) VALUES
(1, 1, 'Silver Pomfret', 'Paplet', 'fish', 750.00, 25.00, 'Sassoon Dock, Pier 3', '05:15 AM Today', 'Whole Cleaned, Steaks, Fillets', 'https://images.unsplash.com/photo-1534043464124-3be32fe00099?auto=format&fit=crop&w=600&q=80', 1),
(2, 1, 'King Mackerel', 'Surmai', 'fish', 780.00, 18.00, 'Kasimedu Berth 4', '04:45 AM Today', 'Curry Cut, Tawa Fry Slices', 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=600&q=80', 1),
(3, 1, 'Jumbo Tiger Prawns', 'Jheenga', 'prawns', 820.00, 12.00, 'Mangalore Bunder', '05:40 AM Today', 'Tail-on Cleaned, Deveined', 'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=600&q=80', 1),
(4, 1, 'Live Mud Crabs', 'Khekda', 'crabs', 890.00, 15.00, 'Pulicat Pier', '06:10 AM Today', 'Live Chilled, Half Cut Cleaned', 'https://images.unsplash.com/photo-1548811579-017cf2a4268b?auto=format&fit=crop&w=600&q=80', 1);

-- Seed Quality Logs
INSERT OR IGNORE INTO quality_logs (id, dock_hub, sensor_id, temperature_celsius, status) VALUES
(1, 'Sassoon Dock Collection Center', 'SENS-01', 1.4, 'PASS'),
(2, 'Kasimedu Coastal Chilling Unit', 'SENS-03', 1.8, 'PASS'),
(3, 'Malpe Harbor Dispatch Deck', 'SENS-05', 2.1, 'PASS');

-- Seed Orders for Escrow Demonstration
INSERT OR IGNORE INTO orders (id, order_number, buyer_id, total_amount, delivery_address, order_status, chilled_temperature) VALUES
(1, 'MM-8921', 2, 1125.00, 'Flat 402, Sea Breeze Apts, Mumbai', 'packing_with_ice', 1.4),
(2, 'MM-8919', 2, 1560.00, 'Flat 402, Sea Breeze Apts, Mumbai', 'packing_with_ice', 1.8),
(3, 'MM-8914', 2, 780.00, 'Villa 12, Coastal Palms, Mumbai', 'delivered', 1.2);

-- Seed Escrow Transactions
INSERT OR IGNORE INTO escrow_transactions (id, order_id, buyer_id, vendor_id, amount, platform_fee, vendor_payout, payment_method, transaction_ref, escrow_status, released_at) VALUES
(1, 1, 2, 1, 1125.00, 33.75, 1091.25, 'UPI', 'PAY-MM-8921-UPI', 'held_in_escrow', NULL),
(2, 2, 2, 1, 1560.00, 46.80, 1513.20, 'CARD', 'PAY-MM-8919-CARD', 'held_in_escrow', NULL),
(3, 3, 2, 1, 780.00, 23.40, 756.60, 'UPI', 'PAY-MM-8914-UPI', 'released_to_vendor', CURRENT_TIMESTAMP);
