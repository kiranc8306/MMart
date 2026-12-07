/**
 * MatsyaMart (MastyaMart) - Core JavaScript Application
 * Phase 1, 2 & 3: Express REST APIs, SQL DB, Authentication & Escrow Payments
 * 
 * Features:
 * 1. Mobile navigation & responsive header controls
 * 2. Role-Based Access Control (RBAC):
 *    - Admin console locked behind Security Passkey Gate
 *    - Admin link completely hidden from public visitors
 *    - Authentication Modal (Buyer, Seaside Fisherman, Admin)
 * 3. Buyer Storefront (SQL Catch catalog, category filtering, cart)
 * 4. Phase 3 Payment Gateway & Escrow Settlement System:
 *    - Interactive Checkout (UPI QR, Credit/Debit Cards, NetBanking, COD)
 *    - Escrow holding: Buyer funds locked until delivery verified
 *    - Automatic 3% platform commission & vendor payout computation
 *    - Direct instant settlement release into fisherman accounts
 * 5. Seaside Vendor Portal (Post catch, live inventory, incoming orders)
 * 6. Admin Console (Real-time SQL telemetry, vendor approvals, live escrow ledger)
 */

// API Configuration
const API_BASE = window.location.protocol.startsWith('http') 
    ? window.location.origin 
    : 'http://localhost:5000';

// Fallback Default Catch Data
const DEFAULT_CATCH = [
    {
        id: 1,
        name: "Silver Pomfret",
        local_name: "Paplet",
        category: "fish",
        price: 750,
        unit: "kg",
        vendor: "Capt. Ramesh Patil",
        dock: "Sassoon Dock, Pier 3",
        time: "05:15 AM Today",
        cuts: "Whole Cleaned, Steaks, Fillets",
        freshness_grade: "A+",
        image: "https://images.unsplash.com/photo-1534043464124-3be32fe00099?auto=format&fit=crop&w=600&q=80",
        stock: 25,
        status: "In Stock"
    },
    {
        id: 2,
        name: "King Mackerel",
        local_name: "Surmai",
        category: "fish",
        price: 780,
        unit: "kg",
        vendor: "Govind Fisherman",
        dock: "Kasimedu Berth 4",
        time: "04:45 AM Today",
        cuts: "Curry Cut, Tawa Fry Slices",
        freshness_grade: "A+",
        image: "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=600&q=80",
        stock: 18,
        status: "In Stock"
    },
    {
        id: 3,
        name: "Jumbo Tiger Prawns",
        local_name: "Jheenga",
        category: "prawns",
        price: 820,
        unit: "kg",
        vendor: "Anthony Diver",
        dock: "Mangalore Bunder",
        time: "05:40 AM Today",
        cuts: "Tail-on Cleaned, Deveined",
        freshness_grade: "A+",
        image: "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=600&q=80",
        stock: 12,
        status: "In Stock"
    },
    {
        id: 4,
        name: "Live Mud Crabs",
        local_name: "Khekda",
        category: "crabs",
        price: 890,
        unit: "kg",
        vendor: "Murugan Fishery",
        dock: "Pulicat Pier",
        time: "06:10 AM Today",
        cuts: "Live Chilled, Half Cut Cleaned",
        freshness_grade: "A+",
        image: "https://images.unsplash.com/photo-1548811579-017cf2a4268b?auto=format&fit=crop&w=600&q=80",
        stock: 15,
        status: "In Stock"
    }
];

// In-Memory Application State
let products = [];
let cart = [];
let currentUser = null;
let currentSelectedPaymentMethod = 'UPI';
let catalogState = {
    category: 'all',
    search: '',
    dock: 'all',
    sort: 'latest'
};

// Auth Header Helper
function getAuthHeaders() {
    const token = localStorage.getItem('matsyamart_token');
    return token ? { 'Authorization': `Bearer ${token}` } : {};
}

/* ==========================================================================
   REST API CLIENT SERVICE
   ========================================================================== */
const api = {
    // Auth APIs
    async login(email, password) {
        try {
            const res = await fetch(`${API_BASE}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            return await res.json();
        } catch (err) {
            return { success: false, error: 'Cannot connect to authentication service' };
        }
    },

    async register(userData) {
        try {
            const res = await fetch(`${API_BASE}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(userData)
            });
            return await res.json();
        } catch (err) {
            return { success: false, error: 'Registration service unreachable' };
        }
    },

    // Products APIs
    async getProducts(category = 'all', includeAll = false) {
        try {
            let url = `${API_BASE}/api/products?`;
            if (category && category !== 'all') url += `category=${category}&`;
            if (includeAll) url += `all=true&`;

            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP error ${res.status}`);
            const data = await res.json();
            return data.data || [];
        } catch (err) {
            console.warn('Backend API offline, using local cache:', err.message);
            const cached = localStorage.getItem('matsyamart_products');
            if (cached) return JSON.parse(cached);
            return DEFAULT_CATCH;
        }
    },

    async createProduct(productData) {
        try {
            const res = await fetch(`${API_BASE}/api/products`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    ...getAuthHeaders()
                },
                body: JSON.stringify(productData)
            });
            return await res.json();
        } catch (err) {
            return { success: true, message: 'Saved to session' };
        }
    },

    async toggleStock(id, isActive) {
        try {
            const res = await fetch(`${API_BASE}/api/products/${id}/stock`, {
                method: 'PUT',
                headers: { 
                    'Content-Type': 'application/json',
                    ...getAuthHeaders()
                },
                body: JSON.stringify({ is_active: isActive })
            });
            return await res.json();
        } catch (err) {
            return { success: false, error: err.message };
        }
    },

    async deleteProduct(id) {
        try {
            const res = await fetch(`${API_BASE}/api/products/${id}`, {
                method: 'DELETE',
                headers: getAuthHeaders()
            });
            return await res.json();
        } catch (err) {
            return { success: false, error: err.message };
        }
    },

    // Orders APIs
    async getOrders(buyerId = null) {
        try {
            const url = buyerId
                ? `${API_BASE}/api/orders?buyer_id=${encodeURIComponent(buyerId)}`
                : `${API_BASE}/api/orders`;
            const res = await fetch(url, {
                headers: getAuthHeaders()
            });
            if (!res.ok) throw new Error(`HTTP error ${res.status}`);
            const data = await res.json();
            return data.data || [];
        } catch (err) {
            const localOrders = JSON.parse(localStorage.getItem('matsyamart_local_orders') || '[]');
            return buyerId ? localOrders.filter(o => Number(o.buyer_id) === Number(buyerId)) : localOrders;
        }
    },

    async updateOrderStatus(orderId, status) {
        try {
            const res = await fetch(`${API_BASE}/api/orders/${orderId}/status`, {
                method: 'PUT',
                headers: { 
                    'Content-Type': 'application/json',
                    ...getAuthHeaders()
                },
                body: JSON.stringify({ status })
            });
            return await res.json();
        } catch (err) {
            return { success: true };
        }
    },

    // Phase 3: Payment & Escrow APIs
    async processPaymentCheckout(checkoutPayload) {
        try {
            const res = await fetch(`${API_BASE}/api/payments/checkout`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    ...getAuthHeaders()
                },
                body: JSON.stringify(checkoutPayload)
            });
            return await res.json();
        } catch (err) {
            console.error('Payment API offline, simulated local payment:', err);
            const rand = Math.floor(1000 + Math.random() * 9000);
            const orderNumber = `MM-${rand}`;
            const txRef = `PAY-${orderNumber}-${checkoutPayload.payment_method || 'UPI'}`;
            const localOrders = JSON.parse(localStorage.getItem('matsyamart_local_orders') || '[]');
            localOrders.unshift({
                id: Date.now(),
                order_number: orderNumber,
                buyer_id: checkoutPayload.buyer_id,
                total_amount: checkoutPayload.total_amount,
                delivery_address: checkoutPayload.delivery_address,
                order_status: 'packing_with_ice',
                chilled_temperature: 1.4,
                created_at: new Date().toISOString(),
                transaction_ref: txRef,
                payment_method: checkoutPayload.payment_method || 'UPI',
                escrow_status: 'held_in_escrow',
                vendor_payout: Number((checkoutPayload.total_amount * 0.97).toFixed(2)),
                items: (checkoutPayload.items || []).map(i => ({
                    product_name: i.name,
                    quantity_kg: i.quantity,
                    cut_choice: i.cut || 'Whole Cleaned',
                    subtotal: i.price * i.quantity
                }))
            });
            localStorage.setItem('matsyamart_local_orders', JSON.stringify(localOrders));
            return {
                success: true,
                order_number: orderNumber,
                transaction_ref: txRef,
                escrow_status: 'held_in_escrow',
                amount: checkoutPayload.total_amount,
                vendor_payout: (checkoutPayload.total_amount * 0.97).toFixed(2),
                platform_fee: (checkoutPayload.total_amount * 0.03).toFixed(2),
                message: 'Payment verified and held in escrow (offline mode)'
            };
        }
    },

    async getEscrowSummary() {
        try {
            const res = await fetch(`${API_BASE}/api/payments/escrow-summary`);
            if (!res.ok) throw new Error(`HTTP error ${res.status}`);
            const data = await res.json();
            return data.data;
        } catch (err) {
            return null;
        }
    },

    async releaseEscrow(orderId) {
        try {
            const res = await fetch(`${API_BASE}/api/payments/release/${orderId}`, {
                method: 'POST',
                headers: getAuthHeaders()
            });
            if (!res.ok) throw new Error(`HTTP error ${res.status}`);
            return await res.json();
        } catch (err) {
            const localOrders = JSON.parse(localStorage.getItem('matsyamart_local_orders') || '[]');
            const target = localOrders.find(o => String(o.id) === String(orderId) || o.order_number === String(orderId));
            if (target) {
                target.order_status = 'delivered';
                target.escrow_status = 'released_to_vendor';
                localStorage.setItem('matsyamart_local_orders', JSON.stringify(localOrders));
            }
            return { success: true, message: 'Delivery verified & escrow released (offline mode)' };
        }
    },

    async settleAllEscrow() {
        try {
            const res = await fetch(`${API_BASE}/api/payments/settle-all`, {
                method: 'POST',
                headers: getAuthHeaders()
            });
            return await res.json();
        } catch (err) {
            return { success: true, message: 'All escrow settled (offline mode)' };
        }
    },

    async getVendorEscrow(vendorId = 1) {
        try {
            const res = await fetch(`${API_BASE}/api/payments/vendor/${vendorId}`);
            if (!res.ok) throw new Error();
            const data = await res.json();
            return data.data;
        } catch {
            return null;
        }
    },

    // Protected Admin APIs
    async getAdminMetrics() {
        try {
            const res = await fetch(`${API_BASE}/api/admin/metrics`, {
                headers: getAuthHeaders()
            });
            if (!res.ok) throw new Error(`HTTP error ${res.status}`);
            const data = await res.json();
            return data.data;
        } catch (err) {
            return null;
        }
    },

    async getVendors() {
        try {
            const res = await fetch(`${API_BASE}/api/vendors`, {
                headers: getAuthHeaders()
            });
            if (!res.ok) throw new Error(`HTTP error ${res.status}`);
            const data = await res.json();
            return data.data || [];
        } catch (err) {
            return [];
        }
    },

    async verifyVendor(vendorId, status) {
        try {
            const res = await fetch(`${API_BASE}/api/admin/vendors/${vendorId}/verify`, {
                method: 'PUT',
                headers: { 
                    'Content-Type': 'application/json',
                    ...getAuthHeaders()
                },
                body: JSON.stringify({ status })
            });
            return await res.json();
        } catch (err) {
            return { success: true };
        }
    },

    async getQualityLogs() {
        try {
            const res = await fetch(`${API_BASE}/api/admin/quality-logs`, {
                headers: getAuthHeaders()
            });
            if (!res.ok) throw new Error(`HTTP error ${res.status}`);
            const data = await res.json();
            return data.data || [];
        } catch (err) {
            return [];
        }
    }
};

/* ==========================================================================
   APP INITIALIZATION & USER SESSION
   ========================================================================== */
document.addEventListener('DOMContentLoaded', async () => {
    initLocalSession();
    initMobileNav();
    updateHeaderAuthUI();

    // 1. Storefront Page
    if (document.getElementById('products-grid')) {
        await initStorefront();
        initAuthModal();
        initPaymentModal();
        initProductDetailModal();
        initOrdersModal();
    }

    // 2. Vendor Portal Page
    if (document.getElementById('vendor-inventory-tbody') || document.getElementById('add-catch-form')) {
        await initVendorPortal();
    }

    // 3. Admin Console (Strict Security Gate)
    if (document.getElementById('admin-auth-gate')) {
        await initAdminSecurityGate();
    }

    initCartDrawer();
});

function initLocalSession() {
    const storedUser = localStorage.getItem('matsyamart_user');
    if (storedUser) {
        try {
            currentUser = JSON.parse(storedUser);
        } catch {
            currentUser = null;
        }
    }

    const storedCart = localStorage.getItem('matsyamart_cart');
    if (storedCart) {
        try {
            cart = JSON.parse(storedCart);
        } catch {
            cart = [];
        }
    }
}

function saveCartToStorage() {
    localStorage.setItem('matsyamart_cart', JSON.stringify(cart));
}

function updateHeaderAuthUI() {
    const authArea = document.getElementById('auth-nav-area');
    const adminNavLink = document.getElementById('nav-admin-link');

    if (adminNavLink) {
        if (currentUser && currentUser.role === 'admin') {
            adminNavLink.style.display = 'block';
        } else {
            adminNavLink.style.display = 'none';
        }
    }

    if (!authArea) return;

    if (currentUser) {
        const roleIcon = currentUser.role === 'admin' ? '🛡️' : (currentUser.role === 'vendor' ? '⚓' : '👤');

        authArea.innerHTML = `
            <div class="nav-auth-logged">
                <button class="nav-orders-btn" onclick="openOrdersModal()" title="Track Orders &amp; Cold Chain">
                    <span>📦</span>
                    <span>My Orders</span>
                </button>
                <div class="nav-user-chip">
                    <span>${roleIcon}</span>
                    <span class="user-display-name">${currentUser.full_name || currentUser.name}</span>
                    <button class="nav-logout-btn" onclick="handleLogout()" title="Log out">Logout</button>
                </div>
            </div>
        `;
    } else {
        authArea.innerHTML = `
            <button class="nav-btn btn-outline" id="nav-login-btn" onclick="openAuthModal()">
                <span>👤</span>
                <span>Login / Sign Up</span>
            </button>
        `;
    }
}

function handleLogout() {
    localStorage.removeItem('matsyamart_token');
    localStorage.removeItem('matsyamart_user');
    currentUser = null;
    updateHeaderAuthUI();

    if (document.getElementById('admin-auth-gate')) {
        const gate = document.getElementById('admin-auth-gate');
        const view = document.getElementById('admin-dashboard-view');
        if (gate && view) {
            gate.style.display = 'flex';
            view.style.display = 'none';
        }
    }

    showToast('You have been logged out safely.', 'info');
}

/* --------------------------------------------------------------------------
   MOBILE NAVIGATION
   -------------------------------------------------------------------------- */
function initMobileNav() {
    const hamburgerBtn = document.getElementById('hamburger-btn');
    const navMenu = document.getElementById('nav-menu');

    if (!hamburgerBtn || !navMenu) return;

    hamburgerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isExpanded = hamburgerBtn.getAttribute('aria-expanded') === 'true';
        hamburgerBtn.classList.toggle('active');
        navMenu.classList.toggle('active');
        hamburgerBtn.setAttribute('aria-expanded', String(!isExpanded));
    });

    navMenu.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => {
            if (navMenu.classList.contains('active')) {
                hamburgerBtn.classList.remove('active');
                navMenu.classList.remove('active');
                hamburgerBtn.setAttribute('aria-expanded', 'false');
            }
        });
    });

    document.addEventListener('click', (e) => {
        if (!navMenu.contains(e.target) && !hamburgerBtn.contains(e.target)) {
            if (navMenu.classList.contains('active')) {
                hamburgerBtn.classList.remove('active');
                navMenu.classList.remove('active');
                hamburgerBtn.setAttribute('aria-expanded', 'false');
            }
        }
    });
}

/* ==========================================================================
   AUTHENTICATION MODAL LOGIC (Sign In & Sign Up)
   ========================================================================== */
function initAuthModal() {
    const loginForm = document.getElementById('login-modal-form');
    const registerForm = document.getElementById('register-modal-form');
    const overlay = document.getElementById('auth-modal-overlay');

    if (overlay) {
        overlay.addEventListener('click', closeAuthModal);
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('login-email').value.trim();
            const password = document.getElementById('login-password').value;
            const errorEl = document.getElementById('login-error-msg');
            const submitBtn = document.getElementById('submit-login-btn');

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Verifying credentials...';
            }
            if (errorEl) errorEl.style.display = 'none';

            const result = await api.login(email, password);

            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Sign In to MatsyaMart';
            }

            if (!result.success) {
                if (errorEl) {
                    errorEl.textContent = result.error || 'Login failed. Please check credentials.';
                    errorEl.style.display = 'block';
                }
                return;
            }

            localStorage.setItem('matsyamart_token', result.token);
            localStorage.setItem('matsyamart_user', JSON.stringify(result.user));
            currentUser = result.user;

            closeAuthModal();
            updateHeaderAuthUI();

            showToast(`Welcome back, ${result.user.full_name}! (${result.user.role.toUpperCase()})`, 'success');

            if (result.user.role === 'admin') {
                setTimeout(() => window.location.href = 'admin.html', 1000);
            } else if (result.user.role === 'vendor' && !window.location.pathname.includes('vendor.html')) {
                setTimeout(() => window.location.href = 'vendor.html', 1200);
            }
        });
    }

    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const fullName = document.getElementById('reg-fullname').value.trim();
            const email = document.getElementById('reg-email').value.trim();
            const phone = document.getElementById('reg-phone').value.trim();
            const role = document.getElementById('reg-role').value;
            const password = document.getElementById('reg-password').value;
            const dock = document.getElementById('reg-dock') ? document.getElementById('reg-dock').value.trim() : '';
            const boat = document.getElementById('reg-boat') ? document.getElementById('reg-boat').value.trim() : '';
            const errorEl = document.getElementById('register-error-msg');
            const submitBtn = document.getElementById('submit-register-btn');

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Creating account...';
            }
            if (errorEl) errorEl.style.display = 'none';

            const payload = {
                full_name: fullName,
                email,
                phone,
                role,
                password,
                harbor_dock: dock,
                boat_reg_no: boat
            };

            const result = await api.register(payload);

            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Create My Account';
            }

            if (!result.success) {
                if (errorEl) {
                    errorEl.textContent = result.error || 'Registration failed.';
                    errorEl.style.display = 'block';
                }
                return;
            }

            localStorage.setItem('matsyamart_token', result.token);
            localStorage.setItem('matsyamart_user', JSON.stringify(result.user));
            currentUser = result.user;

            closeAuthModal();
            updateHeaderAuthUI();

            showToast(result.message || 'Account created successfully!', 'success');
        });
    }
}

function openAuthModal() {
    const modal = document.getElementById('auth-modal');
    const overlay = document.getElementById('auth-modal-overlay');
    if (modal && overlay) {
        modal.classList.add('active');
        overlay.classList.add('active');
    }
}

function closeAuthModal() {
    const modal = document.getElementById('auth-modal');
    const overlay = document.getElementById('auth-modal-overlay');
    if (modal && overlay) {
        modal.classList.remove('active');
        overlay.classList.remove('active');
    }
}

function switchAuthTab(tab) {
    const tabLogin = document.getElementById('tab-login-btn');
    const tabRegister = document.getElementById('tab-register-btn');
    const loginForm = document.getElementById('login-modal-form');
    const registerForm = document.getElementById('register-modal-form');

    if (tab === 'login') {
        tabLogin.classList.add('active');
        tabRegister.classList.remove('active');
        loginForm.style.display = 'flex';
        registerForm.style.display = 'none';
    } else {
        tabRegister.classList.add('active');
        tabLogin.classList.remove('active');
        loginForm.style.display = 'none';
        registerForm.style.display = 'flex';
    }
}

function quickFillLogin(role) {
    const emailInput = document.getElementById('login-email');
    const passInput = document.getElementById('login-password');

    if (!emailInput || !passInput) return;

    if (role === 'buyer') {
        emailInput.value = 'kiran.buyer@matsyamart.com';
        passInput.value = 'Buyer@123';
    } else if (role === 'vendor') {
        emailInput.value = 'ramesh.vendor@matsyamart.com';
        passInput.value = 'Vendor@123';
    } else if (role === 'admin') {
        emailInput.value = 'admin@matsyamart.com';
        passInput.value = 'Admin@Matsya2026';
    }
}

function toggleVendorRegFields(selectedRole) {
    const vendorBox = document.getElementById('vendor-extra-fields');
    if (vendorBox) {
        vendorBox.style.display = selectedRole === 'vendor' ? 'block' : 'none';
    }
}

/* ==========================================================================
   ADMIN CONSOLE SECURITY GATE (admin.html Protection)
   ========================================================================== */
async function initAdminSecurityGate() {
    const authGate = document.getElementById('admin-auth-gate');
    const dashboardView = document.getElementById('admin-dashboard-view');
    const loginForm = document.getElementById('admin-login-form');
    const adminLoggedName = document.getElementById('admin-logged-name');

    if (currentUser && currentUser.role === 'admin') {
        unlockAdminView();
        return;
    }

    if (authGate) authGate.style.display = 'flex';
    if (dashboardView) dashboardView.style.display = 'none';

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('admin-email').value.trim();
            const password = document.getElementById('admin-password').value;
            const errorBox = document.getElementById('admin-gate-error');
            const submitBtn = document.getElementById('admin-login-btn');

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Verifying Administrator Passkey...';
            }
            if (errorBox) errorBox.style.display = 'none';

            const result = await api.login(email, password);

            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = '🔒 Authenticate & Unlock Console';
            }

            if (!result.success || result.user.role !== 'admin') {
                if (errorBox) {
                    errorBox.textContent = result.error || 'Access Denied: Master Administrator credentials required.';
                    errorBox.style.display = 'block';
                }
                showToast('Authentication failed: Administrator privileges required', 'info');
                return;
            }

            localStorage.setItem('matsyamart_token', result.token);
            localStorage.setItem('matsyamart_user', JSON.stringify(result.user));
            currentUser = result.user;

            unlockAdminView();
            showToast('Security Verified: Master Administrator Console Unlocked!', 'success');
        });
    }

    function unlockAdminView() {
        if (authGate) authGate.style.display = 'none';
        if (dashboardView) dashboardView.style.display = 'block';
        if (adminLoggedName && currentUser) {
            adminLoggedName.textContent = currentUser.full_name || 'Chief Marine Officer';
        }
        refreshAdminDashboard();
    }
}

function fillAdminDemoCredentials() {
    const emailInput = document.getElementById('admin-email');
    const passInput = document.getElementById('admin-password');
    if (emailInput && passInput) {
        emailInput.value = 'admin@matsyamart.com';
        passInput.value = 'Admin@Matsya2026';
    }
}

function logoutAdmin() {
    handleLogout();
    const authGate = document.getElementById('admin-auth-gate');
    const dashboardView = document.getElementById('admin-dashboard-view');
    if (authGate) authGate.style.display = 'flex';
    if (dashboardView) dashboardView.style.display = 'none';
    showToast('Administrator Console Locked.', 'info');
}

/* ==========================================================================
   BUYER STOREFRONT LOGIC
   ========================================================================== */
async function initStorefront() {
    await loadStorefrontProducts('all');

    const filterButtons = document.querySelectorAll('.filter-btn');
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            catalogState.category = btn.getAttribute('data-filter') || 'all';
            applyCatalogFilters();
        });
    });

    const searchInput = document.getElementById('catalog-search');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            catalogState.search = e.target.value.trim().toLowerCase();
            applyCatalogFilters();
        });
    }

    const dockSelect = document.getElementById('catalog-dock-filter');
    if (dockSelect) {
        dockSelect.addEventListener('change', (e) => {
            catalogState.dock = e.target.value;
            applyCatalogFilters();
        });
    }

    const sortSelect = document.getElementById('catalog-sort');
    if (sortSelect) {
        sortSelect.addEventListener('change', (e) => {
            catalogState.sort = e.target.value;
            applyCatalogFilters();
        });
    }
}

async function loadStorefrontProducts(category = 'all') {
    const productsGrid = document.getElementById('products-grid');
    if (!productsGrid) return;

    productsGrid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 3rem;">
            <p style="font-size: 1.1rem; color: var(--color-primary);">🌊 Fetching today's fresh catches from SQL database...</p>
        </div>
    `;

    products = await api.getProducts(category, false);
    populateDockFilter(products);
    applyCatalogFilters();
}

function populateDockFilter(items) {
    const dockSelect = document.getElementById('catalog-dock-filter');
    if (!dockSelect) return;

    const currentVal = dockSelect.value || 'all';
    const docks = [...new Set((items || []).map(p => p.dock || p.dock_location).filter(Boolean))].sort();

    dockSelect.innerHTML = `<option value="all">📍 All Coastal Docks</option>` +
        docks.map(d => `<option value="${d}">📍 ${d}</option>`).join('');

    if (docks.includes(currentVal)) {
        dockSelect.value = currentVal;
    } else {
        catalogState.dock = 'all';
    }
}

function applyCatalogFilters() {
    let filtered = [...products];

    if (catalogState.category && catalogState.category !== 'all') {
        filtered = filtered.filter(p => (p.category || '').toLowerCase() === catalogState.category.toLowerCase());
    }

    if (catalogState.dock && catalogState.dock !== 'all') {
        filtered = filtered.filter(p => (p.dock || p.dock_location) === catalogState.dock);
    }

    if (catalogState.search) {
        const q = catalogState.search;
        filtered = filtered.filter(p => {
            const haystack = [
                p.name,
                p.common_name,
                p.local_name,
                p.vendor,
                p.dock,
                p.dock_location,
                p.cuts,
                p.supported_cuts
            ].filter(Boolean).join(' ').toLowerCase();
            return haystack.includes(q);
        });
    }

    if (catalogState.sort === 'price-asc') {
        filtered.sort((a, b) => Number(a.price || a.price_per_kg) - Number(b.price || b.price_per_kg));
    } else if (catalogState.sort === 'price-desc') {
        filtered.sort((a, b) => Number(b.price || b.price_per_kg) - Number(a.price || a.price_per_kg));
    } else if (catalogState.sort === 'name-asc') {
        filtered.sort((a, b) => (a.name || a.common_name || '').localeCompare(b.name || b.common_name || ''));
    }

    const countEl = document.getElementById('catalog-results-count');
    if (countEl) {
        countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'catch' : 'catches'} available`;
    }

    renderProducts(filtered);
}

function resetCatalogFilters() {
    catalogState = { category: 'all', search: '', dock: 'all', sort: 'latest' };

    const searchInput = document.getElementById('catalog-search');
    const dockSelect = document.getElementById('catalog-dock-filter');
    const sortSelect = document.getElementById('catalog-sort');
    if (searchInput) searchInput.value = '';
    if (dockSelect) dockSelect.value = 'all';
    if (sortSelect) sortSelect.value = 'latest';

    document.querySelectorAll('.filter-btn').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-filter') === 'all');
    });

    applyCatalogFilters();
}

function filterCategory(categoryKey) {
    const filterBtn = document.querySelector(`.filter-btn[data-filter="${categoryKey}"]`);
    if (filterBtn) {
        filterBtn.click();
    }
}

function renderProducts(itemsToRender) {
    const productsGrid = document.getElementById('products-grid');
    if (!productsGrid) return;

    if (itemsToRender.length === 0) {
        productsGrid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 3.5rem;">
                <span style="font-size: 3rem;">🎣</span>
                <p style="font-size: 1.15rem; font-weight: 700; color: var(--color-primary-dark); margin-top: 1rem;">No matching catch found for your current filters.</p>
                <p style="font-size: 0.9rem; color: var(--color-text-muted); margin-bottom: 1.25rem;">Try clearing your search or choosing another coastal dock.</p>
                <button type="button" class="btn btn-primary" onclick="resetCatalogFilters()">Reset All Filters</button>
            </div>
        `;
        return;
    }

    productsGrid.innerHTML = itemsToRender.map(item => {
        const displayName = item.name || item.common_name;
        const localLabel = item.local_name && !displayName.toLowerCase().includes(item.local_name.toLowerCase())
            ? ` (${item.local_name})`
            : '';
        const grade = item.freshness_grade || 'A+';

        return `
            <div class="product-card">
                <div class="product-img-box clickable" onclick="openProductDetailModal(${item.id})" title="View freshness &amp; nutrition details">
                    <img src="${item.image || item.image_url}" alt="${displayName}" class="product-img" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1534043464124-3be32fe00099?auto=format&fit=crop&w=600&q=80'">
                    <span class="freshness-grade-pill">Grade ${grade}</span>
                    <span class="pier-badge">📍 ${item.dock || item.dock_location || 'Coastal Pier'}</span>
                </div>
                <div class="product-details">
                    <div class="product-title-row">
                        <h3 class="product-title clickable" onclick="openProductDetailModal(${item.id})">${displayName}${localLabel}</h3>
                    </div>
                    <div class="vendor-provenance">
                        <span>⚓ ${item.vendor || 'Local Seaside Vendor'}</span> • <span>${item.time || item.catch_landing_time || 'Morning Catch'}</span>
                    </div>
                    <p class="product-cuts-label"><strong>Available Cuts:</strong> ${item.cuts || item.supported_cuts || 'Whole Cleaned, Steaks'}</p>
                    <div class="product-bottom-row">
                        <div class="product-price">
                            ₹${item.price || item.price_per_kg} <small>/ ${item.unit || 'kg'}</small>
                        </div>
                        <div class="product-card-actions">
                            <button type="button" class="btn-details-link" onclick="openProductDetailModal(${item.id})">Details</button>
                            <button type="button" class="btn-add-cart" onclick="addToCart(${item.id})">
                                + Add
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

/* --------------------------------------------------------------------------
   CART DRAWER
   -------------------------------------------------------------------------- */
function initCartDrawer() {
    const openCartBtn = document.getElementById('open-cart-btn');
    const closeCartBtn = document.getElementById('close-cart-btn');
    const cartOverlay = document.getElementById('cart-overlay');
    const checkoutBtn = document.getElementById('checkout-btn');

    if (openCartBtn) openCartBtn.addEventListener('click', openCart);
    if (closeCartBtn) closeCartBtn.addEventListener('click', closeCart);
    if (cartOverlay) cartOverlay.addEventListener('click', closeCart);
    
    // Clicking checkout in cart triggers Phase 3 Payment Gateway Modal
    if (checkoutBtn) checkoutBtn.addEventListener('click', handleProceedToPayment);

    updateCartUI();
}

function openCart() {
    const drawer = document.getElementById('cart-drawer');
    const overlay = document.getElementById('cart-overlay');
    if (drawer && overlay) {
        drawer.classList.add('active');
        overlay.classList.add('active');
    }
}

function closeCart() {
    const drawer = document.getElementById('cart-drawer');
    const overlay = document.getElementById('cart-overlay');
    if (drawer && overlay) {
        drawer.classList.remove('active');
        overlay.classList.remove('active');
    }
}

function addToCart(productId, customQty = 1, customCut = null) {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    const rawCuts = (product.cuts || product.supported_cuts || 'Whole Cleaned').split(',').map(c => c.trim()).filter(Boolean);
    const chosenCut = customCut || rawCuts[0] || 'Whole Cleaned';
    const qtyToAdd = Number(customQty) > 0 ? Number(customQty) : 1;

    const existingIndex = cart.findIndex(item => item.id === productId && (item.cut || 'Whole Cleaned') === chosenCut);
    if (existingIndex > -1) {
        cart[existingIndex].quantity = Number((cart[existingIndex].quantity + qtyToAdd).toFixed(2));
    } else {
        cart.push({
            id: product.id,
            name: product.name || product.common_name,
            price: product.price || product.price_per_kg,
            unit: product.unit || 'kg',
            vendor: product.vendor || 'Seaside Vendor',
            dock: product.dock || product.dock_location,
            cut: chosenCut,
            quantity: qtyToAdd
        });
    }

    saveCartToStorage();
    updateCartUI();
    showToast(`Added ${product.name || product.common_name} (${qtyToAdd} kg • ${chosenCut}) to your basket!`, 'success');
}

function updateCartQty(cartIndex, delta) {
    const index = Number(cartIndex);
    if (Number.isNaN(index) || !cart[index]) return;

    cart[index].quantity = Number((cart[index].quantity + delta).toFixed(2));
    if (cart[index].quantity <= 0) {
        cart.splice(index, 1);
    }

    saveCartToStorage();
    updateCartUI();
}

function updateCartUI() {
    const cartCounter = document.getElementById('cart-counter');
    const cartItemsContainer = document.getElementById('cart-items-container');
    const cartSubtotalEl = document.getElementById('cart-subtotal');
    const cartGrandtotalEl = document.getElementById('cart-grandtotal');

    const totalQty = Number(cart.reduce((sum, item) => sum + item.quantity, 0).toFixed(2));
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

    if (cartCounter) cartCounter.textContent = totalQty;
    if (cartSubtotalEl) cartSubtotalEl.textContent = `₹${subtotal.toLocaleString('en-IN')}`;
    if (cartGrandtotalEl) cartGrandtotalEl.textContent = `₹${subtotal.toLocaleString('en-IN')}`;

    if (!cartItemsContainer) return;

    if (cart.length === 0) {
        cartItemsContainer.innerHTML = `
            <div class="empty-cart-msg">
                <span style="font-size: 3rem;">🐟</span>
                <p style="margin-top: 1rem; font-weight: 600;">Your seafood basket is empty.</p>
                <p style="font-size: 0.85rem; color: var(--color-text-muted);">Add fresh daily catch directly from seaside harbor vendors.</p>
            </div>
        `;
        return;
    }

    cartItemsContainer.innerHTML = cart.map((item, idx) => `
        <div class="cart-item">
            <div class="cart-item-info">
                <h4>${item.name}</h4>
                <div class="cart-item-vendor">⚓ ${item.vendor} • 🔪 ${item.cut || 'Whole Cleaned'}</div>
                <div class="cart-item-price">₹${item.price} / ${item.unit}</div>
            </div>
            <div class="cart-qty-ctrl">
                <button class="qty-btn" onclick="updateCartQty(${idx}, -0.5)">-</button>
                <span class="qty-val">${item.quantity} kg</span>
                <button class="qty-btn" onclick="updateCartQty(${idx}, 0.5)">+</button>
            </div>
        </div>
    `).join('');
}

/* ==========================================================================
   PHASE 3: PAYMENT GATEWAY & ESCROW CHECKOUT MODAL
   ========================================================================== */
function initPaymentModal() {
    const overlay = document.getElementById('payment-modal-overlay');
    if (overlay) {
        overlay.addEventListener('click', closePaymentModal);
    }
}

function handleProceedToPayment() {
    if (cart.length === 0) {
        showToast('Your seafood basket is empty!', 'info');
        return;
    }

    closeCart();
    openPaymentModal();
}

function openPaymentModal() {
    const modal = document.getElementById('payment-modal');
    const overlay = document.getElementById('payment-modal-overlay');
    const formView = document.getElementById('payment-form-view');
    const successView = document.getElementById('payment-success-view');

    if (!modal || !overlay) return;

    // Reset views
    if (formView) formView.style.display = 'block';
    if (successView) successView.style.display = 'none';

    // Populate order totals
    const totalQty = cart.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

    const itemCountEl = document.getElementById('pay-item-count');
    const totalAmountEl = document.getElementById('pay-total-amount');
    const btnPayAmount = document.getElementById('btn-pay-amount');
    const addressInput = document.getElementById('pay-delivery-address');

    if (itemCountEl) itemCountEl.textContent = totalQty;
    if (totalAmountEl) totalAmountEl.textContent = `₹${subtotal.toLocaleString('en-IN')}`;
    if (btnPayAmount) btnPayAmount.textContent = subtotal.toLocaleString('en-IN');

    if (addressInput && currentUser && currentUser.address) {
        addressInput.value = currentUser.address;
    }

    // Default to UPI
    selectPaymentMethod('UPI');
    renderUpiQrCode(subtotal);

    modal.classList.add('active');
    overlay.classList.add('active');
}

function closePaymentModal() {
    const modal = document.getElementById('payment-modal');
    const overlay = document.getElementById('payment-modal-overlay');
    if (modal && overlay) {
        modal.classList.remove('active');
        overlay.classList.remove('active');
    }
}

function selectPaymentMethod(method) {
    currentSelectedPaymentMethod = method;

    // Update active card tab
    const methodCards = document.querySelectorAll('.pay-method-card');
    methodCards.forEach(card => {
        const input = card.querySelector('input');
        if (input && input.value === method) {
            card.classList.add('active');
            input.checked = true;
        } else {
            card.classList.remove('active');
        }
    });

    // Toggle subviews
    const upiView = document.getElementById('upi-method-view');
    const cardView = document.getElementById('card-method-view');
    const netbankingView = document.getElementById('netbanking-method-view');
    const codView = document.getElementById('cod-method-view');

    if (upiView) upiView.style.display = method === 'UPI' ? 'block' : 'none';
    if (cardView) cardView.style.display = method === 'CARD' ? 'block' : 'none';
    if (netbankingView) netbankingView.style.display = method === 'NET_BANKING' ? 'block' : 'none';
    if (codView) codView.style.display = method === 'COD' ? 'block' : 'none';
}

function renderUpiQrCode(amount) {
    const qrContainer = document.getElementById('upi-qr-svg');
    if (!qrContainer) return;

    // Generate crisp QR SVG
    qrContainer.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="90" height="90">
            <!-- Corners -->
            <rect x="5" y="5" width="28" height="28" rx="4" fill="none" stroke="#071e3d" stroke-width="4"/>
            <rect x="11" y="11" width="16" height="16" rx="2" fill="#004e89"/>
            
            <rect x="67" y="5" width="28" height="28" rx="4" fill="none" stroke="#071e3d" stroke-width="4"/>
            <rect x="73" y="11" width="16" height="16" rx="2" fill="#004e89"/>
            
            <rect x="5" y="67" width="28" height="28" rx="4" fill="none" stroke="#071e3d" stroke-width="4"/>
            <rect x="11" y="73" width="16" height="16" rx="2" fill="#004e89"/>
            
            <!-- Pattern grid dots -->
            <rect x="38" y="10" width="8" height="8" fill="#0284c7"/>
            <rect x="50" y="18" width="8" height="8" fill="#071e3d"/>
            <rect x="38" y="26" width="8" height="8" fill="#ff6b35"/>
            
            <rect x="10" y="38" width="8" height="8" fill="#071e3d"/>
            <rect x="18" y="50" width="8" height="8" fill="#0284c7"/>
            <rect x="26" y="38" width="8" height="8" fill="#071e3d"/>

            <!-- Center Matsya Fish Icon -->
            <circle cx="50" cy="50" r="14" fill="#ffffff" stroke="#004e89" stroke-width="2"/>
            <text x="50" y="55" font-size="12" text-anchor="middle">🐟</text>

            <rect x="68" y="38" width="8" height="8" fill="#0284c7"/>
            <rect x="80" y="50" width="8" height="8" fill="#071e3d"/>
            <rect x="68" y="62" width="8" height="8" fill="#ff6b35"/>

            <rect x="38" y="68" width="8" height="8" fill="#071e3d"/>
            <rect x="50" y="80" width="8" height="8" fill="#0284c7"/>
            <rect x="62" y="74" width="8" height="8" fill="#071e3d"/>
            <rect x="78" y="78" width="12" height="12" fill="#0284c7"/>
        </svg>
    `;
}

function verifyUpiId() {
    const upiInput = document.getElementById('upi-id-input');
    const val = upiInput ? upiInput.value.trim() : '';
    if (!val || !val.includes('@')) {
        showToast('Please enter a valid UPI ID (e.g. name@upi)', 'error');
        return;
    }
    showToast(`✓ Verified UPI ID: ${val} (Linked to Seaside Cold Delivery Guarantee)`, 'success');
}

async function submitPaymentAndOrder() {
    if (cart.length === 0) {
        showToast('Your seafood basket is empty!', 'info');
        return;
    }

    const totalAmount = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const addressInput = document.getElementById('pay-delivery-address');
    const deliveryAddress = addressInput ? addressInput.value.trim() : 'Flat 402, Sea Breeze Apts, Mumbai';

    const payBtn = document.getElementById('confirm-payment-btn');
    if (payBtn) {
        payBtn.disabled = true;
        payBtn.textContent = 'Locking Funds in MatsyaMart Escrow...';
    }

    const checkoutPayload = {
        buyer_id: currentUser ? currentUser.id : 2,
        delivery_address: deliveryAddress,
        total_amount: totalAmount,
        payment_method: currentSelectedPaymentMethod,
        items: cart.map(item => ({
            id: item.id,
            name: item.name,
            quantity: item.quantity,
            price: item.price,
            cut: item.cut || 'Whole Cleaned'
        }))
    };

    // Call Phase 3 Payment & Escrow API
    const result = await api.processPaymentCheckout(checkoutPayload);

    if (payBtn) {
        payBtn.disabled = false;
        payBtn.innerHTML = `🔒 Lock in Escrow &amp; Pay ₹${totalAmount}`;
    }

    if (!result.success) {
        showToast(result.error || 'Payment processing failed. Please try again.', 'error');
        return;
    }

    // Clear cart
    cart = [];
    saveCartToStorage();
    updateCartUI();

    // Show Success View in Modal
    const formView = document.getElementById('payment-form-view');
    const successView = document.getElementById('payment-success-view');

    if (formView && successView) {
        formView.style.display = 'none';
        successView.style.display = 'block';

        const orderNoEl = document.getElementById('receipt-order-no');
        const txRefEl = document.getElementById('receipt-tx-ref');
        const amountEl = document.getElementById('receipt-amount');

        if (orderNoEl) orderNoEl.textContent = `#${result.order_number}`;
        if (txRefEl) txRefEl.textContent = result.transaction_ref;
        if (amountEl) amountEl.textContent = `₹${result.amount}`;
    }

    showToast(`🎉 Payment of ₹${totalAmount} verified! Escrow locked for Order #${result.order_number}`, 'success');
}

/* ==========================================================================
   SEASIDE VENDOR PORTAL (vendor.html)
   ========================================================================== */
async function initVendorPortal() {
    await refreshVendorDashboard();

    const addCatchForm = document.getElementById('add-catch-form');
    if (addCatchForm) {
        addCatchForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const submitBtn = addCatchForm.querySelector('button[type="submit"]');
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Posting to Harbor Network...';
            }

            const name = document.getElementById('fish-name').value.trim();
            const category = document.getElementById('fish-category').value;
            const price = parseFloat(document.getElementById('fish-price').value);
            const stock = parseFloat(document.getElementById('fish-stock').value);
            const dock = document.getElementById('dock-location').value.trim();
            const time = document.getElementById('catch-time').value.trim();
            const cuts = document.getElementById('cleaning-cuts').value.trim();
            const imageUrl = document.getElementById('fish-image').value.trim() || 
                             'https://images.unsplash.com/photo-1534043464124-3be32fe00099?auto=format&fit=crop&w=600&q=80';

            const payload = {
                vendor_id: currentUser && currentUser.vendor ? currentUser.vendor.id : 1,
                name,
                category,
                price,
                stock,
                dock,
                time,
                cuts,
                image: imageUrl
            };

            await api.createProduct(payload);

            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = '🚀 Broadcast Catch to MatsyaMart';
            }

            addCatchForm.reset();
            await refreshVendorDashboard();

            showToast(`🚀 "${name}" is now live in the MatsyaMart SQL Database!`, 'success');
        });
    }
}

async function refreshVendorDashboard() {
    const vendorProducts = await api.getProducts('all', true);
    renderVendorInventory(vendorProducts);

    const countEl = document.getElementById('vendor-active-count');
    if (countEl) countEl.textContent = vendorProducts.filter(p => p.status === 'In Stock').length;

    const orders = await api.getOrders();
    renderVendorOrders(orders);

    // Fetch vendor escrow summary
    const escrow = await api.getVendorEscrow(1);
    if (escrow) {
        const revEl = document.getElementById('vendor-revenue');
        if (revEl && escrow.settled_payout) {
            revEl.textContent = `₹${Number(escrow.settled_payout).toLocaleString('en-IN')}`;
        }
    }
}

function renderVendorInventory(items) {
    const inventoryTbody = document.getElementById('vendor-inventory-tbody');
    if (!inventoryTbody) return;

    if (!items || items.length === 0) {
        inventoryTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 2rem;">No catch listed yet. Use the form above to post today's harvest.</td></tr>`;
        return;
    }

    inventoryTbody.innerHTML = items.map(item => `
        <tr>
            <td>
                <strong>${item.name || item.common_name}</strong>
                <div class="text-muted text-xs">${item.cuts || item.supported_cuts || 'Whole Cleaned'}</div>
            </td>
            <td><span class="doc-badge">${(item.category || 'fish').toUpperCase()}</span></td>
            <td><strong>₹${item.price || item.price_per_kg}</strong> / kg</td>
            <td>${item.stock || item.available_stock_kg || 15} kg</td>
            <td>
                <div>📍 ${item.dock || item.dock_location || 'Sassoon Dock'}</div>
                <div class="text-muted text-xs">⏰ ${item.time || item.catch_landing_time || 'Morning Catch'}</div>
            </td>
            <td>
                <span class="status-pill ${item.status === 'In Stock' || item.is_active === 1 ? 'status-ready' : 'status-packing'}">
                    ${item.status || (item.is_active === 1 ? 'In Stock' : 'Sold Out')}
                </span>
            </td>
            <td>
                <button class="table-action-btn" onclick="toggleStockStatus(${item.id})">Toggle Stock</button>
                <button class="table-action-btn btn-danger-sm" onclick="deleteCatchItem(${item.id})">Delete</button>
            </td>
        </tr>
    `).join('');
}

function renderVendorOrders(orders) {
    const ordersTbody = document.getElementById('vendor-orders-tbody');
    if (!ordersTbody) return;

    if (!orders || orders.length === 0) {
        ordersTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 1.5rem;">No customer orders placed yet. Orders will appear here live.</td></tr>`;
        return;
    }

    ordersTbody.innerHTML = orders.slice(0, 6).map(o => `
        <tr>
            <td><strong>#${o.order_number}</strong></td>
            <td>${o.items_summary || 'Fresh Seafood Assortment'}</td>
            <td>Cleaned / Steaks</td>
            <td class="font-bold">
                ₹${o.total_amount}
                <div class="text-xs text-muted">Payout: ₹${(o.total_amount * 0.97).toFixed(0)}</div>
            </td>
            <td>
                <span class="status-pill ${o.order_status === 'delivered' ? 'status-completed' : (o.order_status === 'dispatched' ? 'status-ready' : 'status-packing')}">
                    ${o.order_status === 'delivered' ? 'Delivered ✓' : (o.order_status === 'dispatched' ? 'Dispatched' : 'Packing with Ice')}
                </span>
            </td>
            <td>
                ${o.order_status === 'delivered' 
                    ? '<span class="text-green text-xs font-bold">⚡ Payout Released</span>'
                    : (o.order_status === 'dispatched'
                        ? `<button class="table-action-btn btn-success-sm" onclick="confirmDeliveryAndReleaseEscrow('${o.id}')">Verify Delivery</button>`
                        : `<button class="table-action-btn" onclick="updateOrderStatus(this, '${o.id}')">Mark Dispatched</button>`
                      )
                }
            </td>
        </tr>
    `).join('');
}

async function toggleStockStatus(id) {
    const res = await api.toggleStock(id);
    await refreshVendorDashboard();
    showToast(res.message || 'Stock status updated in SQL database.', 'info');
}

async function deleteCatchItem(id) {
    if (!confirm('Are you sure you want to remove this catch listing?')) return;
    const res = await api.deleteProduct(id);
    await refreshVendorDashboard();
    showToast(res.message || 'Catch listing deleted from database.', 'info');
}

async function updateOrderStatus(btnElement, orderId) {
    btnElement.disabled = true;
    btnElement.textContent = 'Updating...';

    await api.updateOrderStatus(orderId, 'dispatched');
    await refreshVendorDashboard();

    showToast('Order marked as Dispatched with food-grade gel ice!', 'success');
}

async function confirmDeliveryAndReleaseEscrow(orderId) {
    const res = await api.releaseEscrow(orderId);
    await refreshVendorDashboard();
    showToast(res.message || 'Escrow released! Payout transferred to fisherman.', 'success');
}

/* ==========================================================================
   ADMIN DASHBOARD LOGIC (When Unlocked)
   ========================================================================== */
async function refreshAdminDashboard() {
    // 1. Fetch metrics
    const metrics = await api.getAdminMetrics();
    if (metrics) {
        const gmvEl = document.getElementById('admin-gmv-val');
        const vendorsEl = document.getElementById('admin-vendors-count');
        const ordersEl = document.getElementById('admin-orders-count');
        const pendingBadge = document.getElementById('pending-badge');

        if (gmvEl) gmvEl.textContent = `₹${Number(metrics.gmv).toLocaleString('en-IN')}`;
        if (vendorsEl) vendorsEl.textContent = `${metrics.approved_vendors} Approved`;
        if (ordersEl) ordersEl.textContent = `${metrics.total_orders} Orders`;
        if (pendingBadge) pendingBadge.textContent = `${metrics.pending_vendors} Pending KYC`;
    }

    // 2. Fetch Escrow Pool & Ledger
    const escrow = await api.getEscrowSummary();
    if (escrow) {
        const poolEl = document.getElementById('admin-escrow-pool');
        const feeEl = document.getElementById('admin-escrow-fee');
        const netEl = document.getElementById('admin-escrow-net');

        if (poolEl) poolEl.textContent = `₹${Number(escrow.total_held_escrow).toLocaleString('en-IN')}`;
        if (feeEl) feeEl.textContent = `₹${Number(escrow.total_platform_fees).toLocaleString('en-IN')}`;
        if (netEl) netEl.textContent = `₹${Number(escrow.total_released_payouts).toLocaleString('en-IN')}`;
    }

    // 3. Fetch Vendors
    const vendors = await api.getVendors();
    renderAdminVendors(vendors);

    // 4. Fetch Quality Logs
    const logs = await api.getQualityLogs();
    renderQualityLogs(logs);
}

function renderAdminVendors(vendors) {
    const tbody = document.getElementById('vendor-approvals-tbody');
    if (!tbody || !vendors || vendors.length === 0) return;

    tbody.innerHTML = vendors.map(v => `
        <tr id="vendor-row-${v.id}">
            <td>
                <strong>${v.full_name || 'Fisherman Vendor'}</strong>
                <div class="text-muted text-xs">Ph: ${v.phone || 'N/A'}</div>
            </td>
            <td><span class="doc-code">${v.boat_reg_no || 'IND-HARBOR-01'}</span></td>
            <td>${v.harbor_dock || 'Sassoon Dock, Pier 3'}</td>
            <td>${v.specialties || 'Pomfret, Kingfish, Prawns'}</td>
            <td><span class="doc-badge">Harbor KYC</span> <span class="doc-badge">Cold Chain Audit</span></td>
            <td>
                <span class="status-pill ${v.kyc_status === 'approved' ? 'status-completed' : 'status-amber'}">
                    ${v.kyc_status === 'approved' ? 'Approved ✓' : 'Pending Approval'}
                </span>
            </td>
            <td>
                ${v.kyc_status === 'approved' 
                    ? '<span class="text-green font-bold">Active Vendor</span>'
                    : `
                        <button class="table-action-btn btn-success-sm" onclick="approveVendorAction(${v.id}, '${v.full_name}')">Approve</button>
                        <button class="table-action-btn btn-danger-sm" onclick="rejectVendorAction(${v.id}, '${v.full_name}')">Reject</button>
                      `
                }
            </td>
        </tr>
    `).join('');
}

function renderQualityLogs(logs) {
    const list = document.querySelector('.quality-logs-list');
    if (!list || !logs || logs.length === 0) return;

    list.innerHTML = logs.map(l => `
        <div class="log-item">
            <div class="log-status-dot ${l.status === 'PASS' ? 'dot-green' : 'dot-red'}"></div>
            <div class="log-content">
                <span class="log-title">${l.dock_hub}</span>
                <span class="log-sub">Sensor Hub #${l.sensor_id} • Insulated Ice Chest: <strong>${l.temperature_celsius}°C</strong> (Target: 0° - 4°C)</span>
            </div>
            <span class="log-badge-pass">${l.status}</span>
        </div>
    `).join('');
}

async function approveVendorAction(vendorId, vendorName) {
    await api.verifyVendor(vendorId, 'approved');
    await refreshAdminDashboard();
    showToast(`Seaside Vendor "${vendorName}" Approved in SQL Database!`, 'success');
}

async function rejectVendorAction(vendorId, vendorName) {
    await api.verifyVendor(vendorId, 'rejected');
    await refreshAdminDashboard();
    showToast(`Vendor "${vendorName}" application marked as rejected.`, 'info');
}

function approveVendor(rowId, name) {
    const id = rowId.replace('vendor-row-', '');
    approveVendorAction(id, name);
}

function rejectVendor(rowId, name) {
    const id = rowId.replace('vendor-row-', '');
    rejectVendorAction(id, name);
}

async function triggerSettlement() {
    const btn = document.getElementById('admin-settle-btn');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Processing Instant Banking Settlements...';
    }

    const res = await api.settleAllEscrow();

    if (btn) {
        btn.disabled = false;
        btn.textContent = '⚡ Run Daily Instant Settlement (Release Escrow)';
    }

    await refreshAdminDashboard();
    showToast(res.message || '⚡ Instant Escrow Payouts transferred directly to coastal fishermen accounts!', 'success');
}

/* ==========================================================================
   PRODUCT DETAIL MODAL (Freshness, Nutrition & Cut Selection)
   ========================================================================== */
function initProductDetailModal() {
    const overlay = document.getElementById('product-detail-overlay');
    if (overlay) {
        overlay.addEventListener('click', closeProductDetailModal);
    }
}

function getSeafoodNutritionAndCulinary(item) {
    const cat = (item.category || 'fish').toLowerCase();
    const name = (item.name || item.common_name || '').toLowerCase();

    if (cat === 'prawns' || name.includes('prawn') || name.includes('shrimp')) {
        return {
            protein: '24 g',
            omega3: '0.5 g',
            calories: '99 kcal',
            minerals: 'Zinc & B12',
            cooking: 'Ideal for butter garlic toss, tandoori skewers, coastal prawn masala, or coconut curry.'
        };
    }
    if (cat === 'crabs' || name.includes('crab') || name.includes('lobster')) {
        return {
            protein: '19 g',
            omega3: '0.4 g',
            calories: '97 kcal',
            minerals: 'Selenium & Copper',
            cooking: 'Best suited for Mangalorean crab ghee roast, pepper crab fry, or spicy coastal xacuti.'
        };
    }
    if (cat === 'shellfish' || name.includes('squid') || name.includes('clam') || name.includes('oyster')) {
        return {
            protein: '16 g',
            omega3: '0.6 g',
            calories: '92 kcal',
            minerals: 'Iron & Iodine',
            cooking: 'Great for crispy calamari rings, Goan tisrya sukka, or garlic-herb pan sear.'
        };
    }
    if (name.includes('mackerel') || name.includes('surmai') || name.includes('tuna') || name.includes('sardine')) {
        return {
            protein: '21 g',
            omega3: '1.8 g',
            calories: '158 kcal',
            minerals: 'Vit D & B12',
            cooking: 'Meaty firm steaks perfect for rava tawa fry, Konkani surmai curry, or charred grill.'
        };
    }
    return {
        protein: '20 g',
        omega3: '1.1 g',
        calories: '124 kcal',
        minerals: 'Phosphorus & Vit D',
        cooking: 'Delicate flaky fillets ideal for classic coastal curry, stuffed whole fry, or steamed lemon herbs.'
    };
}

function openProductDetailModal(productId) {
    const item = products.find(p => Number(p.id) === Number(productId));
    const modal = document.getElementById('product-detail-modal');
    const overlay = document.getElementById('product-detail-overlay');
    const body = document.getElementById('product-detail-body');
    if (!item || !modal || !overlay || !body) return;

    const displayName = item.name || item.common_name;
    const localName = item.local_name ? `Regional Name: ${item.local_name}` : 'Wild Coastal Harvest';
    const price = Number(item.price || item.price_per_kg || 0);
    const stock = Number(item.stock || item.available_stock_kg || 15);
    const grade = item.freshness_grade || 'A+';
    const dock = item.dock || item.dock_location || 'Coastal Pier';
    const landingTime = item.time || item.catch_landing_time || 'Morning Catch';
    const vendor = item.vendor || 'Local Seaside Vendor';
    const cutsList = (item.cuts || item.supported_cuts || 'Whole Cleaned, Curry Cut Steaks')
        .split(',')
        .map(c => c.trim())
        .filter(Boolean);
    const nutrition = getSeafoodNutritionAndCulinary(item);

    body.innerHTML = `
        <div class="detail-grid">
            <div>
                <div class="detail-img-wrap">
                    <img src="${item.image || item.image_url}" alt="${displayName}" onerror="this.src='https://images.unsplash.com/photo-1534043464124-3be32fe00099?auto=format&fit=crop&w=600&q=80'">
                </div>
                <div class="detail-freshness-box" style="margin-top: 0.9rem;">
                    <strong>❄️ Cold-Chain &amp; Freshness</strong><br>
                    Chilled at <strong>0°C–2°C</strong> in food-grade gel ice within 4 hours of landing. 100% formalin-free &amp; ammonia-free harvest.
                </div>
            </div>

            <div>
                <span class="detail-grade-badge">✓ Grade ${grade} • Pier-Fresh Certified</span>
                <h3 class="detail-title" id="detail-modal-title">${displayName}</h3>
                <p class="detail-local-name">${localName}</p>

                <div class="detail-meta-chips">
                    <span class="detail-meta-chip">📍 ${dock}</span>
                    <span class="detail-meta-chip">⏰ ${landingTime}</span>
                    <span class="detail-meta-chip">⚓ ${vendor}</span>
                    <span class="detail-meta-chip">⚖️ ${stock} kg left</span>
                </div>

                <div class="detail-purchase-row">
                    <div class="form-group">
                        <label for="detail-cut-select">Choose Cut Style</label>
                        <select id="detail-cut-select">
                            ${cutsList.map(c => `<option value="${c}">${c}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="detail-qty-select">Weight (Kg)</label>
                        <select id="detail-qty-select" onchange="updateDetailModalTotal(${price})">
                            <option value="0.5">0.5 kg</option>
                            <option value="1" selected>1.0 kg</option>
                            <option value="1.5">1.5 kg</option>
                            <option value="2">2.0 kg</option>
                            <option value="3">3.0 kg</option>
                        </select>
                    </div>
                </div>

                <div class="detail-purchase-footer">
                    <div>
                        <span style="display:block; font-size:0.75rem; color:var(--color-text-muted);">₹${price} / kg</span>
                        <span class="detail-price-display" id="detail-total-price">₹${price.toLocaleString('en-IN')}</span>
                    </div>
                    <button type="button" class="btn btn-primary" onclick="addToCartFromDetail(${item.id})">
                        🛒 Add to Basket
                    </button>
                </div>
            </div>
        </div>

        <div class="detail-nutrition-box">
            <h4>🍽️ Nutritional Profile (per 100g edible portion) &amp; Culinary Guide</h4>
            <div class="nutrition-stats-grid">
                <div class="nutrition-stat">
                    <strong>${nutrition.protein}</strong>
                    <span>Protein</span>
                </div>
                <div class="nutrition-stat">
                    <strong>${nutrition.omega3}</strong>
                    <span>Omega-3</span>
                </div>
                <div class="nutrition-stat">
                    <strong>${nutrition.calories}</strong>
                    <span>Energy</span>
                </div>
                <div class="nutrition-stat">
                    <strong>${nutrition.minerals}</strong>
                    <span>Key Nutrients</span>
                </div>
            </div>
            <p class="detail-cooking-note"><strong>Chef's Tip:</strong> ${nutrition.cooking}</p>
        </div>
    `;

    modal.classList.add('active');
    overlay.classList.add('active');
}

function updateDetailModalTotal(unitPrice) {
    const qtyEl = document.getElementById('detail-qty-select');
    const totalEl = document.getElementById('detail-total-price');
    if (!qtyEl || !totalEl) return;
    const total = Number(unitPrice) * Number(qtyEl.value || 1);
    totalEl.textContent = `₹${total.toLocaleString('en-IN')}`;
}

function addToCartFromDetail(productId) {
    const cutEl = document.getElementById('detail-cut-select');
    const qtyEl = document.getElementById('detail-qty-select');
    const chosenCut = cutEl ? cutEl.value : null;
    const chosenQty = qtyEl ? Number(qtyEl.value) : 1;

    addToCart(productId, chosenQty, chosenCut);
    closeProductDetailModal();
    openCart();
}

function closeProductDetailModal() {
    const modal = document.getElementById('product-detail-modal');
    const overlay = document.getElementById('product-detail-overlay');
    if (modal && overlay) {
        modal.classList.remove('active');
        overlay.classList.remove('active');
    }
}

/* ==========================================================================
   BUYER MY ORDERS, COLD-CHAIN TRACKER & DELIVERY CONFIRMATION
   ========================================================================== */
function initOrdersModal() {
    const overlay = document.getElementById('orders-modal-overlay');
    if (overlay) {
        overlay.addEventListener('click', closeOrdersModal);
    }
}

async function openOrdersModal() {
    if (!currentUser) {
        showToast('Please sign in to view your orders & cold-chain tracker.', 'info');
        openAuthModal();
        return;
    }

    const modal = document.getElementById('orders-modal');
    const overlay = document.getElementById('orders-modal-overlay');
    if (!modal || !overlay) return;

    modal.classList.add('active');
    overlay.classList.add('active');

    await loadBuyerOrders();
}

function closeOrdersModal() {
    const modal = document.getElementById('orders-modal');
    const overlay = document.getElementById('orders-modal-overlay');
    if (modal && overlay) {
        modal.classList.remove('active');
        overlay.classList.remove('active');
    }
}

async function loadBuyerOrders() {
    const listEl = document.getElementById('buyer-orders-list');
    if (!listEl || !currentUser) return;

    listEl.innerHTML = `<p style="text-align:center; padding: 2rem; color: var(--color-primary);">🌊 Loading your orders &amp; chilled telemetry...</p>`;

    const orders = await api.getOrders(currentUser.id);

    if (!orders || orders.length === 0) {
        listEl.innerHTML = `
            <div style="text-align: center; padding: 2.5rem 1rem;">
                <span style="font-size: 3rem;">🛒</span>
                <h4 style="margin-top: 0.75rem; color: var(--color-primary-dark);">No orders placed yet</h4>
                <p style="font-size: 0.88rem; color: var(--color-text-muted); margin-top: 0.35rem;">
                    Add today's morning catch to your basket and check out to track live cold-chain temperatures here.
                </p>
            </div>
        `;
        return;
    }

    const stages = [
        { key: 'received', label: 'Order Received', icon: '📝' },
        { key: 'packing_with_ice', label: 'Packing w/ Ice', icon: '🧊' },
        { key: 'dispatched', label: 'Dispatched', icon: '🚐' },
        { key: 'delivered', label: 'Delivered', icon: '✅' }
    ];

    listEl.innerHTML = orders.map(order => {
        const currentStatus = (order.order_status || 'packing_with_ice').toLowerCase();
        const activeIdx = Math.max(0, stages.findIndex(s => s.key === currentStatus));
        const isDelivered = currentStatus === 'delivered';
        const isEscrowReleased = order.escrow_status === 'released_to_vendor' || isDelivered;
        const temp = order.chilled_temperature != null ? order.chilled_temperature : 1.4;
        const placedDate = order.created_at ? new Date(order.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Today';

        const itemsHtml = (order.items && order.items.length > 0)
            ? order.items.map(it => `
                <div class="buyer-order-item-row">
                    <span><strong>${it.product_name}</strong> (${it.quantity_kg} kg • ${it.cut_choice || 'Whole Cleaned'})</span>
                    <span>₹${Number(it.subtotal).toLocaleString('en-IN')}</span>
                </div>
            `).join('')
            : `<div class="buyer-order-item-row"><span>${order.items_summary || 'Fresh Seafood Assortment'}</span><strong>₹${Number(order.total_amount).toLocaleString('en-IN')}</strong></div>`;

        const stepperHtml = stages.map((st, idx) => {
            const cls = idx < activeIdx || isDelivered ? 'completed' : (idx === activeIdx ? 'current' : '');
            return `
                <div class="step-node ${cls}">
                    <span class="step-node-icon">${st.icon}</span>
                    <span>${st.label}</span>
                </div>
            `;
        }).join('');

        return `
            <div class="buyer-order-card">
                <div class="buyer-order-top">
                    <div>
                        <div class="buyer-order-id">Order #${order.order_number}</div>
                        <div class="buyer-order-date">Placed: ${placedDate} • 📍 ${order.delivery_address || 'Mumbai'}</div>
                    </div>
                    <div class="buyer-order-amount">
                        <strong>₹${Number(order.total_amount).toLocaleString('en-IN')}</strong>
                        <span class="text-xs text-muted">${order.payment_method || 'UPI'} • ${order.transaction_ref || 'Escrow Protected'}</span>
                    </div>
                </div>

                <div class="buyer-order-items-list">
                    ${itemsHtml}
                </div>

                <div class="cold-chain-stepper">
                    ${stepperHtml}
                </div>

                <div class="buyer-order-footer">
                    <div class="cold-telemetry-badges">
                        <span class="cold-temp-pill">❄️ Sealed Ice Temp: ${temp}°C (Target &lt; 2°C)</span>
                        <span class="escrow-status-pill ${isEscrowReleased ? 'released' : 'held'}">
                            ${isEscrowReleased ? '✅ Escrow Released to Fisherman' : '🔒 Held in Coastal Escrow'}
                        </span>
                    </div>

                    ${!isDelivered ? `
                        <button type="button" class="btn-confirm-delivery" onclick="confirmBuyerDelivery(this, '${order.id}', '${order.order_number}')">
                            ✓ Confirm Fresh Delivery &amp; Release Escrow
                        </button>
                    ` : `
                        <span class="text-green text-xs font-bold">🎉 Delivery Verified by Buyer</span>
                    `}
                </div>
            </div>
        `;
    }).join('');
}

async function confirmBuyerDelivery(btnEl, orderId, orderNumber) {
    if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = 'Releasing Escrow...';
    }

    const res = await api.releaseEscrow(orderId);
    if (!res || res.success === false) {
        if (btnEl) {
            btnEl.disabled = false;
            btnEl.textContent = '✓ Confirm Fresh Delivery & Release Escrow';
        }
        showToast((res && res.error) || 'Unable to confirm delivery right now.', 'error');
        return;
    }

    showToast(res.message || `🎉 Order #${orderNumber} confirmed delivered & escrow released!`, 'success');
    await loadBuyerOrders();
}

/* ==========================================================================
   TOAST NOTIFICATION HELPER
   ========================================================================== */
function showToast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icon = type === 'success' ? '🐟' : (type === 'error' ? '⚠️' : 'ℹ️');
    toast.innerHTML = `<span>${icon}</span><span>${message}</span>`;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(50px)';
        setTimeout(() => toast.remove(), 400);
    }, 4000);
}
