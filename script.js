/* =====================================================================
   1. FIREBASE INITIALIZATION & CONFIGURATION
   ===================================================================== */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
    getFirestore, collection, doc, getDocs, getDoc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, query, where 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// ⚠️⚠️⚠️ GANTI DENGAN KONFIGURASI FIREBASE MILIK ANDA ⚠️⚠️⚠️
// Cara mendapatkan: Buka console.firebase.google.com -> Project Settings -> General -> Your apps
const firebaseConfig = {
    apiKey: "AIzaSy...", 
    authDomain: "warkop-seruput.firebaseapp.com",
    projectId: "warkop-seruput",
    storageBucket: "warkop-seruput.appspot.com",
    messagingSenderId: "123456789",
    appId: "1:123456789:web:abcdef"
};

// Deteksi apakah user masih menggunakan config palsu
const isFirebaseConfigured = firebaseConfig.apiKey !== "AIzaSy...";

let db = null;
let app = null;

if (isFirebaseConfigured) {
    try {
        app = initializeApp(firebaseConfig);
        db = getFirestore(app);
    } catch (error) {
        console.error("Gagal inisialisasi Firebase:", error);
    }
} else {
    console.warn("⚠️ Firebase belum dikonfigurasi! Website berjalan dalam Mode Offline (Local).");
}

/* =====================================================================
   2. DATA LAYER & FALLBACK
   ===================================================================== */
const fmt = n => 'Rp ' + Number(n || 0).toLocaleString('id-ID');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const fmtDate = iso => {
    try { return new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }); }
    catch (e) { return '-'; }
};

const DEFAULT_MENUS = [
    { id:'m1',  name:'Toraja Sesean Sapan',        desc:'Aroma rempah & coklat, dari ketinggian Sesean.', price:25000, image:'01_toraja_sesean_sapan.jpg' },
    { id:'m2',  name:'Kopi Palopo Malino',         desc:'Sejuknya Malino, rasanya bold dan bersih.',      price:22000, image:'02_kopi_palopo_malino.jpg' },
    { id:'m3',  name:'Luwak Toraja Himalaya',      desc:'Premium, smooth, tidak asam. Langka.',          price:45000, image:'03_luwak_toraja_himalaya.jpg' },
    { id:'m4',  name:'Arabika Enrekang Daeng',     desc:'Signature Daeng, manis gula aren & fruity.',    price:28000, image:'04_arabika_enrekang_daeng.jpg' },
    { id:'m5',  name:'Sulotco Sulawesi Espresso',  desc:'Espresso khas Sulawesi, kental dan pekat.',     price:20000, image:'05_sulotco_sulawesi_espresso.jpg' },
    { id:'m6',  name:'Robusta Pinrang Highlander', desc:'Pahitnya pas, untuk yang suka kopi kuat.',      price:18000, image:'06_robusta_pinrang_highlander.jpg' },
    { id:'m7',  name:"Kopi Balla Etnik Toraja",    desc:'Diseduh di rumah adat, rasa budaya Toraja.',    price:30000, image:'07_kopi_balla_etnik_toraja.jpg' },
    { id:'m8',  name:'Mamasa Honey Process',       desc:'Manis alami madu, proses honey yang langka.',   price:32000, image:'08_mamasa_honey_process.jpg' },
    { id:'m9',  name:'Tana Toraja Saluka',         desc:'Rasa cokelat pekat',                            price:23000, image:'09_tana_toraja_saluka.jpg' },
    { id:'m10', name:'Kapal Phinisi Ice Blend',    desc:'Es kopi segar vanilla',                         price:24000, image:'10_kapal_phinisi_ice_blend.jpg' },
    { id:'m11', name:'Kopi Selayar Oceanic',       desc:'Biji kopi pesisir Pulau Selayar',               price:26000, image:'11_kopi_selayar_oceanic.jpg' },
    { id:'m12', name:'Kaledupa Robusta',           desc:'Robusta dari Kepulauan Wakatobi',               price:21000, image:'12_kaledupa_robusta.jpg' }
];

const DEFAULT_USERS = [
    { username:'admin',     password:'admin123',     name:'Admin Warkop',    role:'admin' },
    { username:'pelanggan', password:'pelanggan123', name:'Pelanggan Setia', role:'customer' }
];

const DEFAULT_SETTINGS = {
    bsiName: 'BSI', bsiAccount: '7331717163', bsiHolder: 'Warkop Seruput',
    bankName: 'BRI', bankAccount: '760301019913538', bankHolder: 'Warkop Seruput',
    waNumber: '6282355551946'
};

// Variabel Global Data
let session = JSON.parse(localStorage.getItem('ws_session')) || null;
let globalMenus = [];
let globalOrders = [];
let globalSettings = DEFAULT_SETTINGS;

/* =====================================================================
   3. INISIALISASI DATA & REAL-TIME LISTENERS
   ===================================================================== */
// Fungsi untuk menjalankan aplikasi jika Firebase TIDAK dikonfigurasi (Mode Offline)
function runOfflineMode() {
    globalMenus = DEFAULT_MENUS;
    globalSettings = DEFAULT_SETTINGS;
    globalOrders = JSON.parse(localStorage.getItem('ws_orders_local')) || [];
    
    renderMenuCards();
    syncInfoCards();
    
    // Sinkronisasi lokal untuk pesanan
    window.addEventListener('storage', (e) => {
        if (e.key === 'ws_orders_local') {
            globalOrders = JSON.parse(e.newValue) || [];
            if (document.getElementById('ordersModal').classList.contains('open')) renderMyOrders();
            if (adminOverlay.classList.contains('open') && !panelOrders.hidden) renderAdminOrders();
        }
    });
}

// Jika Firebase dikonfigurasi, jalankan sistem online
if (db) {
    async function initFirebaseDB() {
        try {
            const usersSnap = await getDocs(collection(db, "users"));
            if (usersSnap.empty) {
                for (let u of DEFAULT_USERS) await setDoc(doc(db, "users", u.username), u);
            }

            const menusSnap = await getDocs(collection(db, "menus"));
            if (menusSnap.empty) {
                for (let m of DEFAULT_MENUS) await setDoc(doc(db, "menus", m.id), m);
            }

            const settingsRef = doc(db, "settings", "warkop_config");
            const settingsSnap = await getDoc(settingsRef);
            if (!settingsSnap.exists()) {
                await setDoc(settingsRef, DEFAULT_SETTINGS);
            }
        } catch (error) {
            console.error("Gagal inisialisasi database. Beralih ke Mode Offline.", error);
            runOfflineMode();
        }
    }
    initFirebaseDB();

    // Sinkronisasi Menu
    onSnapshot(collection(db, "menus"), (snapshot) => {
        if (!snapshot.empty) {
            globalMenus = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            renderMenuCards();
            if (session && session.role === 'admin' && !panelMenu.hidden) renderAdminMenu();
        }
    }, (error) => {
        console.error("Gagal memuat menu:", error);
        if (globalMenus.length === 0) runOfflineMode();
    });

    // Sinkronisasi Pengaturan
    onSnapshot(doc(db, "settings", "warkop_config"), (doc) => {
        if (doc.exists()) {
            globalSettings = doc.data();
            syncInfoCards();
            if (payInstrOrderId) {
                const order = globalOrders.find(o => o.id === payInstrOrderId);
                if (order) renderPayInstructions(order);
            }
        }
    });

    // Sinkronisasi Pesanan
    onSnapshot(collection(db, "orders"), (snapshot) => {
        globalOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        globalOrders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        if (session) {
            if (session.role === 'admin' && adminOverlay.classList.contains('open')) {
                if (!panelOrders.hidden) renderAdminOrders();
                if (!panelReport.hidden) renderAdminReport();
            }
            if (session.role === 'customer' && document.getElementById('ordersModal').classList.contains('open')) {
                renderMyOrders();
            }
        }
        if (payInstrOrderId) {
            const updatedOrder = globalOrders.find(o => o.id === payInstrOrderId);
            if (updatedOrder) renderPayInstructions(updatedOrder);
        }
    });
} else {
    // Jalankan mode offline jika config palsu
    runOfflineMode();
}

/* =====================================================================
   4. UTIL UI
   ===================================================================== */
let toastTimer = null;
function showToast(msg) {
    const toast = document.getElementById('toastMsg');
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2300);
}

function openModal(id)  { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

document.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', () => closeModal(btn.dataset.close)));
document.querySelectorAll('.modal-backdrop').forEach(bd => bd.addEventListener('click', e => { if (e.target === bd) bd.classList.remove('open'); }));
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
        document.getElementById('userMenu').classList.remove('open');
    }
});

function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast('📋 Nomor berhasil disalin')).catch(() => showToast('Salin manual: ' + text));
    } else { showToast('Salin manual: ' + text); }
}
document.addEventListener('click', e => {
    const btn = e.target.closest('[data-copy]');
    if (btn) copyText(btn.dataset.copy);
});

function syncInfoCards() {
    const s = globalSettings;
    const bsiNum = document.getElementById('infoRekBsi');
    const briNum = document.getElementById('infoRek');
    const cbsi = document.getElementById('copyBsi');
    const cbri = document.getElementById('copyBri');
    if (bsiNum) bsiNum.textContent = s.bsiAccount;
    if (briNum) briNum.textContent = s.bankAccount;
    if (cbsi) cbsi.dataset.copy = s.bsiAccount;
    if (cbri) cbri.dataset.copy = s.bankAccount;
}

/* =====================================================================
   5. AUTHENTICATION
   ===================================================================== */
let authMode = 'login';
const authBtn    = document.getElementById('authBtn');
const userMenu   = document.getElementById('userMenu');
const authForm   = document.getElementById('authForm');
const authUser   = document.getElementById('authUser');
const authPass   = document.getElementById('authPass');
const regName    = document.getElementById('regName');
const fieldName  = document.getElementById('fieldName');
const authSubmit = document.getElementById('authSubmit');
const loginTitle = document.getElementById('loginTitle');

function updateAuthUI() {
    if (session) {
        const first = String(session.name || session.username).split(' ')[0];
        authBtn.innerHTML = `<i class="fas fa-user-circle"></i> ${esc(first)} <i class="fas fa-caret-down" style="font-size:.7rem"></i>`;
        document.getElementById('umName').textContent = session.name;
        document.getElementById('umRole').textContent = session.role === 'admin' ? 'Admin Warkop' : 'Pelanggan';
        document.getElementById('umAdmin').style.display = session.role === 'admin' ? 'flex' : 'none';
    } else {
        authBtn.innerHTML = 'Masuk';
        userMenu.classList.remove('open');
    }
}

function openLogin() {
    authMode = 'login';
    setAuthMode('login');
    authForm.reset();
    openModal('loginModal');
    setTimeout(() => authUser.focus(), 120);
}

function setAuthMode(mode) {
    authMode = mode;
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.mode === mode));
    fieldName.hidden = mode !== 'register';
    loginTitle.textContent = mode === 'register' ? 'Daftar Akun' : 'Masuk';
    authSubmit.innerHTML = mode === 'register' ? '<i class="fas fa-user-plus"></i> Daftar Sekarang' : '<i class="fas fa-right-to-bracket"></i> Masuk';
    authPass.setAttribute('autocomplete', mode === 'register' ? 'new-password' : 'current-password');
}

document.querySelectorAll('.auth-tab').forEach(tab => tab.addEventListener('click', () => setAuthMode(tab.dataset.mode)));
authBtn.addEventListener('click', e => { e.stopPropagation(); if (!session) openLogin(); else userMenu.classList.toggle('open'); });
document.addEventListener('click', () => userMenu.classList.remove('open'));
userMenu.addEventListener('click', e => e.stopPropagation());

userMenu.querySelectorAll('button[data-act]').forEach(btn => {
    btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        userMenu.classList.remove('open');
        if (act === 'orders') openMyOrders();
        if (act === 'admin')  openAdmin();
        if (act === 'logout') logout();
    });
});

authForm.addEventListener('submit', async e => {
    e.preventDefault();
    const username = authUser.value.trim().toLowerCase();
    const password = authPass.value;
    
    if (!username || !password) { showToast('⚠️ Username dan password wajib diisi'); return; }
    authSubmit.disabled = true;
    authSubmit.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memproses...';

    try {
        if (db) {
            // Login via Firebase
            if (authMode === 'login') {
                const q = query(collection(db, "users"), where("username", "==", username), where("password", "==", password));
                const snap = await getDocs(q);
                if (snap.empty) throw new Error('Username atau password salah');
                loginAs(snap.docs[0].data());
            } else {
                const name = regName.value.trim();
                if (!name) throw new Error('Nama lengkap wajib diisi');
                if (password.length < 6) throw new Error('Password minimal 6 karakter');
                const q = query(collection(db, "users"), where("username", "==", username));
                const snap = await getDocs(q);
                if (!snap.empty) throw new Error('Username sudah dipakai');

                const newUser = { username, password, name, role: 'customer' };
                await setDoc(doc(db, "users", username), newUser);
                loginAs(newUser);
            }
        } else {
            // Login via LocalStorage (Mode Offline)
            let localUsers = JSON.parse(localStorage.getItem('ws_users_local')) || DEFAULT_USERS;
            if (authMode === 'login') {
                const found = localUsers.find(u => u.username === username && u.password === password);
                if (!found) throw new Error('Username atau password salah');
                loginAs(found);
            } else {
                const name = regName.value.trim();
                if (!name) throw new Error('Nama lengkap wajib diisi');
                if (password.length < 6) throw new Error('Password minimal 6 karakter');
                if (localUsers.some(u => u.username === username)) throw new Error('Username sudah dipakai');
                
                const newUser = { username, password, name, role: 'customer' };
                localUsers.push(newUser);
                localStorage.setItem('ws_users_local', JSON.stringify(localUsers));
                loginAs(newUser);
            }
        }
    } catch (err) {
        showToast(`❌ ${err.message}`);
    } finally {
        authSubmit.disabled = false;
        authSubmit.innerHTML = authMode === 'register' ? '<i class="fas fa-user-plus"></i> Daftar Sekarang' : '<i class="fas fa-right-to-bracket"></i> Masuk';
    }
});

function loginAs(user) {
    session = { username: user.username, name: user.name, role: user.role };
    localStorage.setItem('ws_session', JSON.stringify(session));
    updateAuthUI();
    closeModal('loginModal');
    showToast(`☕ Selamat datang, ${user.name.split(' ')[0]}!`);
}

function logout() {
    session = null;
    localStorage.removeItem('ws_session');
    updateAuthUI();
    showToast('👋 Kamu sudah keluar');
}

/* =====================================================================
   6. MENU PELANGGAN
   ===================================================================== */
const menuContainer = document.getElementById('menuContainer');

function renderMenuCards() {
    if (globalMenus.length === 0) {
        menuContainer.innerHTML = `<div style="text-align:center; grid-column:1/-1; color:#EBD6B5; padding:2rem;">Memuat menu...</div>`;
        return;
    }
    
    menuContainer.innerHTML = globalMenus.map(item => {
        const bgImage = item.image || 'https://placehold.co/400x300/235B4F/D6B17E?text=Kopi';
        return `
        <div class="menu-card" data-id="${esc(item.id)}" style="background-image: url('${esc(bgImage)}')">
            <div class="menu-info">
                <h3>${esc(item.name)}</h3>
                <div class="menu-desc">${esc(item.desc)}</div>
                <div class="harga">${fmt(item.price)}</div>
                <div class="order-badge"><i class="fas fa-cart-plus"></i> Tambah ke Keranjang</div>
            </div>
        </div>
        `;
    }).join('');
    menuContainer.querySelectorAll('.menu-card').forEach(card => card.addEventListener('click', () => addToCart(card.dataset.id)));
}

/* =====================================================================
   7. KERANJANG (LOCALSTORAGE)
   ===================================================================== */
const cartBtn      = document.getElementById('cartBtn');
const cartCountEl  = document.getElementById('cartCount');
const cartItemsEl  = document.getElementById('cartItems');
const cartTotalEl  = document.getElementById('cartTotal');
const cartSummary  = document.getElementById('cartSummary');
const checkoutBtn  = document.getElementById('checkoutBtn');
const checkoutHint = document.getElementById('checkoutHint');
const orderNoteEl  = document.getElementById('orderNote');

const getCart = () => JSON.parse(localStorage.getItem('ws_cart')) || [];
const setCart = (cart) => localStorage.setItem('ws_cart', JSON.stringify(cart));

function addToCart(id) {
    const menu = globalMenus.find(m => m.id === id);
    if (!menu) return;
    const cart = getCart();
    const found = cart.find(c => c.id === id);
    if (found) found.qty += 1;
    else cart.push({ id: menu.id, name: menu.name, price: menu.price, image: menu.image, qty: 1 });
    setCart(cart);
    updateCartUI();
    showToast(`🛒 ${menu.name} ditambahkan`);
}

function changeQty(id, delta) {
    const cart = getCart();
    const item = cart.find(c => c.id === id);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) cart.splice(cart.indexOf(item), 1);
    setCart(cart);
    renderCart();
    updateCartUI();
}

function removeFromCart(id) {
    setCart(getCart().filter(c => c.id !== id));
    renderCart();
    updateCartUI();
}

function cartTotalValue() { return getCart().reduce((sum, c) => sum + c.price * c.qty, 0); }

function updateCartUI() {
    const totalQty = getCart().reduce((s, c) => s + c.qty, 0);
    cartCountEl.textContent = totalQty;
    cartCountEl.style.display = totalQty > 0 ? 'flex' : 'none';
}

function renderCart() {
    const cart = getCart();
    if (!cart.length) {
        cartItemsEl.innerHTML = `<div class="empty-state"><i class="fas fa-mug-hot"></i>Keranjangmu masih kosong.<br>Yuk pilih kopi dulu di menu!</div>`;
        cartSummary.style.display = 'none';
        return;
    }
    cartSummary.style.display = 'block';
    cartItemsEl.innerHTML = cart.map(item => `
        <div class="cart-item">
            <div class="ci-icon"><img src="${esc(item.image || 'https://placehold.co/100x100/235B4F/D6B17E?text=Kopi')}" alt="${esc(item.name)}"></div>
            <div class="ci-info"><strong>${esc(item.name)}</strong><small>${fmt(item.price)}</small></div>
            <div class="qty-ctrl">
                <button data-act="minus" data-id="${esc(item.id)}">−</button>
                <span>${item.qty}</span>
                <button data-act="plus" data-id="${esc(item.id)}">+</button>
            </div>
            <button class="ci-remove" data-act="remove" data-id="${esc(item.id)}" title="Hapus"><i class="fas fa-trash"></i></button>
        </div>
    `).join('');

    cartTotalEl.textContent = fmt(cartTotalValue());
    if (session) {
        checkoutBtn.innerHTML = '<i class="fas fa-arrow-right"></i> Lanjut ke Pembayaran';
        checkoutHint.textContent = `Pesanan atas nama ${session.name}.`;
    } else {
        checkoutBtn.innerHTML = '<i class="fas fa-right-to-bracket"></i> Masuk untuk Memesan';
        checkoutHint.textContent = 'Masuk dulu supaya pesanan & pembayaran bisa dipantau.';
    }
}

cartItemsEl.addEventListener('click', e => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (btn.dataset.act === 'plus')   changeQty(id, 1);
    if (btn.dataset.act === 'minus')  changeQty(id, -1);
    if (btn.dataset.act === 'remove') removeFromCart(id);
});

cartBtn.addEventListener('click', () => { renderCart(); openModal('cartModal'); });

/* =====================================================================
   8. PEMBAYARAN
   ===================================================================== */
const payOpts       = document.getElementById('payOpts');
const payTotalEl    = document.getElementById('payTotal');
const payItemCount  = document.getElementById('payItemCount');
const payBriHint    = document.getElementById('payBriHint');
const payInstrBody  = document.getElementById('payInstrBody');

let selectedMethod  = 'bsi';
let payInstrOrderId = null;
let pendingProof    = null;

function openPaymentModal() {
    if (!session) { closeModal('cartModal'); openLogin(); showToast('🔐 Silakan masuk dulu untuk memesan'); return; }
    const cart = getCart();
    if (!cart.length) { showToast('🛒 Keranjang masih kosong'); return; }

    const count = cart.reduce((s, c) => s + c.qty, 0);
    payItemCount.textContent = `${count} item`;
    payTotalEl.textContent = fmt(cartTotalValue());

    const s = globalSettings;
    const bsiHint = document.getElementById('payBsiHint');
    if (bsiHint) bsiHint.textContent = `${s.bsiAccount} • a.n. ${s.bsiHolder}`;
    payBriHint.textContent = `${s.bankAccount} • a.n. ${s.bankHolder}`;

    selectMethod(selectedMethod);
    closeModal('cartModal');
    openModal('paymentModal');
}

function selectMethod(method) {
    selectedMethod = method;
    payOpts.querySelectorAll('.pay-opt').forEach(el => el.classList.toggle('sel', el.dataset.method === method));
}

payOpts.addEventListener('click', e => { const opt = e.target.closest('.pay-opt'); if (opt) selectMethod(opt.dataset.method); });
checkoutBtn.addEventListener('click', openPaymentModal);

document.getElementById('createOrderBtn').addEventListener('click', async () => {
    if (!session) { closeModal('paymentModal'); openLogin(); return; }
    const cart = getCart();
    if (!cart.length) { showToast('🛒 Keranjang masih kosong'); return; }

    const btn = document.getElementById('createOrderBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Membuat Pesanan...';

    const orderData = {
        user: session.username,
        name: session.name,
        items: cart.map(c => ({ id: c.id, name: c.name, price: c.price, qty: c.qty })),
        total: cartTotalValue(),
        note: orderNoteEl.value.trim(),
        payment: { method: selectedMethod, status: 'belum', proof: null, paidAt: null },
        status: 'menunggu_bayar',
        createdAt: new Date().toISOString()
    };

    try {
        if (db) {
            const docRef = await addDoc(collection(db, "orders"), orderData);
            const customId = 'WS-' + docRef.id.slice(-4).toUpperCase();
            await updateDoc(doc(db, "orders", docRef.id), { displayId: customId });
            setCart([]);
            orderNoteEl.value = '';
            updateCartUI();
            closeModal('paymentModal');
            showToast(`🧾 Pesanan ${customId} dibuat — lanjut bayar`);
            openPayInstructions(docRef.id);
        } else {
            // Simpan lokal (Mode Offline)
            orderData.id = 'WS-' + Date.now().toString().slice(-4);
            orderData.displayId = orderData.id;
            globalOrders.push(orderData);
            localStorage.setItem('ws_orders_local', JSON.stringify(globalOrders));
            setCart([]);
            orderNoteEl.value = '';
            updateCartUI();
            closeModal('paymentModal');
            showToast(`🧾 Pesanan ${orderData.id} dibuat — lanjut bayar`);
            openPayInstructions(orderData.id);
        }
    } catch (error) {
        showToast('❌ Gagal membuat pesanan: ' + error.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-receipt"></i> Buat Pesanan';
    }
});

function openPayInstructions(firebaseDocId) {
    const order = globalOrders.find(o => o.id === firebaseDocId);
    if (!order) return;
    payInstrOrderId = firebaseDocId;
    pendingProof = null;
    renderPayInstructions(order);
    openModal('payInstrModal');
}

function renderPayInstructions(order) {
    const s = globalSettings;
    const isBsi = order.payment.method !== 'bri';
    const paid = order.payment.status === 'lunas';
    const waiting = order.payment.status === 'menunggu';
    const displayId = order.displayId || ('WS-' + order.id.slice(-4).toUpperCase());

    const bankShort = isBsi ? (s.bsiName || 'BSI') : s.bankName;
    const acc       = isBsi ? s.bsiAccount : s.bankAccount;
    const holder    = isBsi ? s.bsiHolder : s.bankHolder;

    const header = `
        <div class="sum-row" style="margin-bottom:.5rem">
            <span>Pesanan <strong style="color:#E8C996">${esc(displayId)}</strong></span>
            <strong style="font-size:1.25rem">${fmt(order.total)}</strong>
        </div>
        <p class="modal-sub" style="margin-bottom:.9rem">
            Metode: <strong style="color:#F3E5D2">Transfer Bank ${esc(bankShort)}</strong>
            &nbsp;•&nbsp; Status:
            <span class="pay-badge ${order.payment.status}">${PAY_LABEL[order.payment.status]}</span>
        </p>`;

    const body = `
        <div class="bank-visual ${isBsi ? 'bsi' : 'bri'}">
            <div class="bv-top">
                <span class="bv-bank">${esc(bankShort)}</span>
                <span class="bv-chip"><i class="fas fa-sim-card"></i></span>
            </div>
            <div class="bv-label">Nomor Rekening</div>
            <div class="bv-number">${esc(acc)}</div>
            <div class="bv-bottom">
                <div><small>Atas Nama</small><strong>${esc(holder)}</strong></div>
                <button class="copy-btn" data-copy="${esc(acc)}"><i class="fas fa-copy"></i> Salin</button>
            </div>
        </div>
        <div class="bank-row">
            <div><small>Nominal Transfer</small><strong>${fmt(order.total)}</strong></div>
            <button class="copy-btn" data-copy="${order.total}"><i class="fas fa-copy"></i> Salin</button>
        </div>
        <div class="pay-note">
            <i class="fas fa-circle-info"></i>
            Transfer tepat sebesar <strong>${fmt(order.total)}</strong> ke rekening ${esc(bankShort)} di atas. Setelah itu unggah bukti bayar dan tekan tombol <strong>Saya Sudah Bayar</strong>.
        </div>`;

    const actions = paid
        ? `<div class="pay-note" style="border-color:#25D36670;background:#25D36618;color:#9BE7BC">
                <i class="fas fa-circle-check"></i> Pembayaran sudah <strong>LUNAS</strong>. Pesananmu sedang disiapkan!
           </div>`
        : `
            <label class="upload-btn" for="proofFile">
                <i class="fas fa-camera"></i> ${pendingProof ? 'Ganti Bukti Bayar' : 'Unggah Bukti Bayar (opsional)'}
            </label>
            <input type="file" id="proofFile" accept="image/*" hidden>
            <div id="proofPreview">${pendingProof ? `<img src="${pendingProof}" class="proof-thumb" style="width:80px;height:80px" alt="Bukti">` : ''}</div>
            <button class="btn-main" id="alreadyPaidBtn" ${waiting ? 'disabled' : ''} style="margin-top:.4rem">
                <i class="fas fa-check"></i> ${waiting ? 'Menunggu Konfirmasi Admin' : 'Saya Sudah Bayar'}
            </button>
            <p class="hint">Admin akan memverifikasi pembayaranmu, lalu pesanan diproses.</p>`;

    payInstrBody.innerHTML = header + body + actions;

    const proofInput = document.getElementById('proofFile');
    if (proofInput) {
        proofInput.addEventListener('change', async ev => {
            const file = ev.target.files && ev.target.files[0];
            if (!file) return;
            if (!file.type.startsWith('image/')) { showToast('⚠️ File harus berupa gambar'); return; }
            try {
                pendingProof = await compressImage(file, 700, .65);
                const prev = document.getElementById('proofPreview');
                if (prev) prev.innerHTML = `<img src="${pendingProof}" class="proof-thumb" style="width:80px;height:80px" alt="Bukti">`;
                showToast('🖼️ Bukti bayar siap dikirim');
            } catch (e) { showToast('❌ Gagal membaca gambar'); }
        });
    }

    const paidBtn = document.getElementById('alreadyPaidBtn');
    if (paidBtn) paidBtn.addEventListener('click', () => markAsPaid(payInstrOrderId));
}

async function markAsPaid(id) {
    const order = globalOrders.find(o => o.id === id);
    if (!order) return;

    const btn = document.getElementById('alreadyPaidBtn');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Mengirim...'; }

    try {
        if (db) {
            await updateDoc(doc(db, "orders", id), {
                'payment.status': 'menunggu',
                'payment.proof': pendingProof || order.payment.proof || null,
                'payment.paidAt': new Date().toISOString(),
                'updatedAt': new Date().toISOString()
            });
        } else {
            order.payment.status = 'menunggu';
            order.payment.proof = pendingProof || order.payment.proof || null;
            order.payment.paidAt = new Date().toISOString();
            localStorage.setItem('ws_orders_local', JSON.stringify(globalOrders));
            renderPayInstructions(order);
        }
        pendingProof = null;
        showToast('✅ Terima kasih! Menunggu konfirmasi admin');
    } catch (e) {
        showToast('❌ Gagal mengirim bukti: ' + e.message);
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check"></i> Saya Sudah Bayar'; }
    }
}

function compressImage(file, maxW = 700, quality = .65) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => {
            const img = new Image();
            img.onload = () => {
                const scale = Math.min(1, maxW / img.width);
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.width * scale));
                canvas.height = Math.max(1, Math.round(img.height * scale));
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.onerror = reject;
            img.src = e.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

/* =====================================================================
   9. STATUS PESANAN PELANGGAN
   ===================================================================== */
const myOrdersEl = document.getElementById('myOrders');

const STATUS_LABEL = {
    menunggu_bayar: 'Menunggu Pembayaran',
    diproses:       'Sedang Dibuat',
    selesai:        'Selesai',
    batal:          'Dibatalkan'
};
const PAY_LABEL = {
    belum:    'Belum Bayar',
    menunggu: 'Menunggu Konfirmasi',
    lunas:    'Lunas'
};
const PAY_METHOD = { bsi: 'Transfer BSI', bri: 'Transfer BRI', qris: 'Transfer BSI' };

function trackHTML(o) {
    if (o.status === 'batal') return `<div class="cancel-note"><i class="fas fa-circle-xmark"></i> Pesanan ini dibatalkan oleh warkop.</div>`;
    
    let idx = 0;
    if (o.status === 'diproses') idx = 1;
    if (o.status === 'selesai') idx = 2;
    
    const labels = ['Bayar', 'Dibuat', 'Selesai'];
    return `
        <div class="track">
            ${labels.map((label, i) => {
                let cls = '';
                if (i < idx) cls = 'done';
                if (i === idx) cls = (idx === 2) ? 'done active' : 'active';
                const icon = i < idx ? '<i class="fas fa-check"></i> ' : '';
                return `<div class="track-step ${cls}">${icon}${label}</div>`;
            }).join('')}
        </div>`;
}

function openMyOrders() {
    if (!session) { openLogin(); return; }
    renderMyOrders();
    openModal('ordersModal');
}

function renderMyOrders() {
    if (!session) return;
    const myOrders = globalOrders.filter(o => o.user === session.username);

    if (!myOrders.length) {
        myOrdersEl.innerHTML = `<div class="empty-state"><i class="fas fa-receipt"></i>Belum ada pesanan.<br>Yuk pesan kopi pertamamu!</div>`;
        return;
    }

    myOrdersEl.innerHTML = myOrders.map(o => {
        const displayId = o.displayId || ('WS-' + o.id.slice(-4).toUpperCase());
        return `
        <div class="order-card">
            <div class="oc-head">
                <div>
                    <strong>${esc(displayId)}</strong>
                    <div class="oc-date">${fmtDate(o.createdAt)}</div>
                </div>
                <span class="status ${esc(o.status)}">${STATUS_LABEL[o.status] || o.status}</span>
            </div>
            <div class="oc-items">
                ${o.items.map(i => `${esc(i.name)} × ${i.qty} — ${fmt(i.price * i.qty)}`).join('<br>')}
                ${o.note ? `<br><em style="color:#9FBDB2">📝 ${esc(o.note)}</em>` : ''}
            </div>
            <div class="oc-total" style="margin-bottom:.45rem">
                <span>Total</span><span>${fmt(o.total)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:.6rem;flex-wrap:wrap">
                <span class="muted" style="font-size:.76rem">
                    ${PAY_METHOD[o.payment.method] || '-'} • 
                    <span class="pay-badge ${o.payment.status}">${PAY_LABEL[o.payment.status]}</span>
                </span>
                ${o.payment.status !== 'lunas' && o.status !== 'batal' 
                    ? `<button class="btn-mini" data-paynow="${esc(o.id)}"><i class="fas fa-wallet"></i> Bayar Sekarang</button>` 
                    : ''}
            </div>
            ${trackHTML(o)}
        </div>
    `}).join('');
}

myOrdersEl.addEventListener('click', e => {
    const btn = e.target.closest('[data-paynow]');
    if (!btn) return;
    closeModal('ordersModal');
    openPayInstructions(btn.dataset.paynow);
});

/* =====================================================================
   10. DASHBOARD ADMIN
   ===================================================================== */
const adminOverlay  = document.getElementById('adminOverlay');
const panelOrders   = document.getElementById('panel-orders');
const panelMenu     = document.getElementById('panel-menu');
const panelReport   = document.getElementById('panel-report');
const panelSettings = document.getElementById('panel-settings');

function openAdmin() {
    if (!session || session.role !== 'admin') { showToast('🔒 Hanya admin yang bisa mengakses dashboard'); return; }
    adminOverlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    switchAdminTab('orders');
}

document.getElementById('adminClose').addEventListener('click', () => { adminOverlay.classList.remove('open'); document.body.style.overflow = ''; });
document.querySelectorAll('.admin-tab').forEach(tab => tab.addEventListener('click', () => switchAdminTab(tab.dataset.tab)));

function switchAdminTab(tab) {
    document.querySelectorAll('.admin-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    panelOrders.hidden   = tab !== 'orders';
    panelMenu.hidden     = tab !== 'menu';
    panelReport.hidden   = tab !== 'report';
    panelSettings.hidden = tab !== 'settings';

    if (tab === 'orders')   renderAdminOrders();
    if (tab === 'menu')     renderAdminMenu();
    if (tab === 'report')   renderAdminReport();
    if (tab === 'settings') renderAdminSettings();
}

/* ---------- 10a. Kelola Pesanan ---------- */
function renderAdminOrders() {
    if (!globalOrders.length) {
        panelOrders.innerHTML = `<div class="admin-card"><div class="empty-state"><i class="fas fa-receipt"></i>Belum ada pesanan masuk.</div></div>`;
        return;
    }

    const counts = {
        belum: globalOrders.filter(o => o.payment.status === 'belum').length,
        menunggu: globalOrders.filter(o => o.payment.status === 'menunggu').length,
        lunas: globalOrders.filter(o => o.payment.status === 'lunas').length
    };

    panelOrders.innerHTML = `
        <div class="stat-grid">
            <div class="stat-card"><i class="fas fa-hourglass-half"></i><small>Belum Bayar</small><strong>${counts.belum}</strong></div>
            <div class="stat-card"><i class="fas fa-money-check-dollar"></i><small>Menunggu Konfirmasi</small><strong>${counts.menunggu}</strong></div>
            <div class="stat-card"><i class="fas fa-circle-check"></i><small>Lunas</small><strong>${counts.lunas}</strong></div>
        </div>

        <div class="admin-card">
            <h4>Daftar Pesanan Pelanggan <span style="font-size:0.8rem; font-weight:normal; color:#9FBDB2">(Ubah status di kolom paling kanan)</span></h4>
            <div class="table-scroll">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>ID / Waktu</th>
                            <th>Pelanggan</th>
                            <th>Pesanan</th>
                            <th>Total</th>
                            <th>Pembayaran</th>
                            <th>Status Pesanan</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${globalOrders.map(o => {
                            const displayId = o.displayId || ('WS-' + o.id.slice(-4).toUpperCase());
                            return `
                            <tr>
                                <td><strong>${esc(displayId)}</strong><br><span class="muted">${fmtDate(o.createdAt)}</span></td>
                                <td>${esc(o.name)}<br><span class="muted">@${esc(o.user)}</span></td>
                                <td>
                                    ${o.items.map(i => `${esc(i.name)} × ${i.qty}`).join('<br>')}
                                    ${o.note ? `<br><span class="muted">📝 ${esc(o.note)}</span>` : ''}
                                </td>
                                <td><strong style="color:#EBD6B5">${fmt(o.total)}</strong></td>
                                <td>
                                    <div class="muted" style="margin-bottom:.25rem">${PAY_METHOD[o.payment.method] || '-'}</div>
                                    <span class="pay-badge ${o.payment.status}">${PAY_LABEL[o.payment.status]}</span>
                                    ${o.payment.proof ? `<br><img class="proof-thumb" src="${o.payment.proof}" data-proof="${esc(o.id)}" alt="Bukti">` : ''}
                                    ${o.payment.status !== 'lunas' 
                                        ? `<br><button class="btn-mini" data-markpaid="${esc(o.id)}" style="margin-top:.35rem"><i class="fas fa-check"></i> Tandai Lunas</button>` 
                                        : ''}
                                </td>
                                <td>
                                    <select class="field-select status-select" data-id="${esc(o.id)}" style="padding:.4rem .6rem;font-size:.78rem">
                                        ${Object.entries(STATUS_LABEL).map(([val, label]) => 
                                            `<option value="${val}" ${o.status === val ? 'selected' : ''}>${label}</option>`
                                        ).join('')}
                                    </select>
                                </td>
                            </tr>
                        `}).join('')}
                    </tbody>
                </table>
            </div>
            <p class="muted" style="margin-top:.8rem">
                💡 Klik <strong>Tandai Lunas</strong> setelah dana transfer masuk. Status pesanan akan otomatis berubah ke <em>Sedang Dibuat</em>.
            </p>
        </div>
    `;
}

panelOrders.addEventListener('change', async e => {
    if (!e.target.classList.contains('status-select')) return;
    const id = e.target.dataset.id;
    const newStatus = e.target.value;
    
    try {
        if (db) {
            await updateDoc(doc(db, "orders", id), {
                status: newStatus,
                updatedAt: new Date().toISOString()
            });
        } else {
            const order = globalOrders.find(o => o.id === id);
            order.status = newStatus;
            localStorage.setItem('ws_orders_local', JSON.stringify(globalOrders));
            renderAdminOrders();
        }
        showToast(`✅ Status diperbarui → ${STATUS_LABEL[newStatus]}`);
    } catch (error) {
        showToast('❌ Gagal update status: ' + error.message);
    }
});

panelOrders.addEventListener('click', async e => {
    const payBtn = e.target.closest('[data-markpaid]');
    if (payBtn) {
        const id = payBtn.dataset.markpaid;
        payBtn.disabled = true;
        payBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        try {
            const order = globalOrders.find(o => o.id === id);
            if (db) {
                const updates = {
                    'payment.status': 'lunas',
                    'payment.paidAt': new Date().toISOString(),
                    'updatedAt': new Date().toISOString()
                };
                if (order.status === 'menunggu_bayar') updates.status = 'diproses';
                await updateDoc(doc(db, "orders", id), updates);
            } else {
                order.payment.status = 'lunas';
                order.payment.paidAt = new Date().toISOString();
                if (order.status === 'menunggu_bayar') order.status = 'diproses';
                localStorage.setItem('ws_orders_local', JSON.stringify(globalOrders));
                renderAdminOrders();
            }
            showToast(`💰 Pesanan ditandai LUNAS & Sedang Dibuat`);
        } catch (error) {
            showToast('❌ Gagal: ' + error.message);
            payBtn.disabled = false;
            payBtn.innerHTML = '<i class="fas fa-check"></i> Tandai Lunas';
        }
        return;
    }

    const thumb = e.target.closest('[data-proof]');
    if (thumb) {
        const order = globalOrders.find(o => o.id === thumb.dataset.proof);
        if (order && order.payment.proof) {
            document.getElementById('imgModalSrc').src = order.payment.proof;
            openModal('imgModal');
        }
    }
});

/* ---------- 10b. Kelola Menu ---------- */
const mName  = document.getElementById('mName');
const mDesc  = document.getElementById('mDesc');
const mPrice = document.getElementById('mPrice');
const mImage = document.getElementById('mImage');
const mId    = document.getElementById('mId');
const menuFormTitle = document.getElementById('menuFormTitle');

function renderAdminMenu() {
    const table = document.getElementById('menuTable');
    table.innerHTML = `
        <thead><tr><th>Menu</th><th>Deskripsi</th><th>Harga</th><th style="text-align:right">Aksi</th></tr></thead>
        <tbody>
            ${globalMenus.map(m => `
                <tr>
                    <td>
                        <img src="${esc(m.image || 'https://placehold.co/50x50/235B4F/D6B17E?text=Kopi')}" style="width:40px;height:40px;object-fit:cover;border-radius:8px;margin-right:.5rem;vertical-align:middle">
                        <strong>${esc(m.name)}</strong>
                    </td>
                    <td class="muted">${esc(m.desc)}</td>
                    <td style="color:#EBD6B5;font-weight:700">${fmt(m.price)}</td>
                    <td style="text-align:right;white-space:nowrap">
                        <button class="btn-mini" data-act="edit" data-id="${esc(m.id)}"><i class="fas fa-pen"></i> Edit</button>
                        <button class="btn-mini danger" data-act="del" data-id="${esc(m.id)}"><i class="fas fa-trash"></i></button>
                    </td>
                </tr>
            `).join('')}
        </tbody>
    `;

    table.querySelectorAll('button[data-act]').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.dataset.act === 'edit') startEditMenu(btn.dataset.id);
            else deleteMenu(btn.dataset.id);
        });
    });
}

function startEditMenu(id) {
    const menu = globalMenus.find(m => m.id === id);
    if (!menu) return;
    mId.value = menu.id;
    mName.value = menu.name;
    mDesc.value = menu.desc;
    mPrice.value = menu.price;
    mImage.value = menu.image || '';
    menuFormTitle.textContent = `Edit Menu: ${menu.name}`;
    mName.focus();
}

function resetMenuForm() {
    mId.value = ''; mName.value = ''; mDesc.value = ''; mPrice.value = ''; mImage.value = '';
    menuFormTitle.textContent = 'Tambah Menu Baru';
}

document.getElementById('resetMenuBtn').addEventListener('click', resetMenuForm);

document.getElementById('saveMenuBtn').addEventListener('click', async () => {
    const name = mName.value.trim();
    const desc = mDesc.value.trim();
    const price = Number(mPrice.value);
    const image = mImage.value.trim() || 'https://placehold.co/400x300/235B4F/D6B17E?text=Kopi';

    if (!name) { showToast('⚠️ Nama menu wajib diisi'); return; }
    if (!price || price <= 0) { showToast('⚠️ Harga harus lebih dari 0'); return; }

    const btn = document.getElementById('saveMenuBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Menyimpan...';

    try {
        const editId = mId.value;
        if (db) {
            if (editId) {
                await updateDoc(doc(db, "menus", editId), { name, desc, price, image });
            } else {
                const newId = 'm' + Date.now().toString(36);
                await setDoc(doc(db, "menus", newId), { name, desc, price, image });
            }
        } else {
            if (editId) {
                const menu = globalMenus.find(m => m.id === editId);
                Object.assign(menu, { name, desc, price, image });
            } else {
                globalMenus.push({ id: 'm' + Date.now().toString(36), name, desc, price, image });
            }
            renderMenuCards();
            renderAdminMenu();
        }
        resetMenuForm();
        showToast('✅ Menu disimpan');
    } catch (error) {
        showToast('❌ Gagal menyimpan menu: ' + error.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Simpan Menu';
    }
});

async function deleteMenu(id) {
    const menu = globalMenus.find(m => m.id === id);
    if (!menu) return;
    if (!confirm(`Hapus menu "${menu.name}"?`)) return;
    
    try {
        if (db) {
            await deleteDoc(doc(db, "menus", id));
        } else {
            globalMenus = globalMenus.filter(m => m.id !== id);
            setCart(getCart().filter(c => c.id !== id));
            updateCartUI();
            renderMenuCards();
            renderAdminMenu();
        }
        showToast('🗑️ Menu dihapus');
    } catch (error) {
        showToast('❌ Gagal menghapus: ' + error.message);
    }
}

/* ---------- 10c. Laporan Penjualan ---------- */
function renderAdminReport() {
    const valid = globalOrders.filter(o => o.status !== 'batal');
    const lunas = globalOrders.filter(o => o.payment.status === 'lunas');
    const belum = globalOrders.filter(o => o.payment.status === 'belum');
    const menunggu = globalOrders.filter(o => o.payment.status === 'menunggu');

    const pendapatan = lunas.reduce((s, o) => s + o.total, 0);
    const nilaiPending = menunggu.reduce((s, o) => s + o.total, 0);
    const nilaiBelum = belum.filter(o => o.status !== 'batal').reduce((s, o) => s + o.total, 0);

    const byMethod = { bsi: { count: 0, total: 0 }, bri: { count: 0, total: 0 } };
    lunas.forEach(o => {
        const m = o.payment.method === 'bri' ? 'bri' : 'bsi';
        byMethod[m].count += 1;
        byMethod[m].total += o.total;
    });

    const map = new Map();
    valid.forEach(o => o.items.forEach(i => {
        const cur = map.get(i.name) || { name: i.name, qty: 0, total: 0 };
        cur.qty += i.qty; cur.total += i.qty * i.price;
        map.set(i.name, cur);
    }));
    const items = [...map.values()].sort((a, b) => b.qty - a.qty);
    const maxQty = items.length ? items[0].qty : 1;
    const totalQty = items.reduce((s, i) => s + i.qty, 0);

    if (!globalOrders.length) {
        panelReport.innerHTML = `<div class="admin-card"><div class="empty-state"><i class="fas fa-chart-simple"></i>Belum ada data penjualan.<br>Laporan muncul setelah ada pesanan.</div></div>`;
        return;
    }

    panelReport.innerHTML = `
        <div class="stat-grid">
            <div class="stat-card"><i class="fas fa-receipt"></i><small>Total Pesanan</small><strong>${globalOrders.length}</strong></div>
            <div class="stat-card"><i class="fas fa-circle-check"></i><small>Lunas</small><strong>${lunas.length}</strong></div>
            <div class="stat-card"><i class="fas fa-sack-dollar"></i><small>Pendapatan (Lunas)</small><strong>${fmt(pendapatan)}</strong></div>
            <div class="stat-card"><i class="fas fa-hourglass-half"></i><small>Menunggu Konfirmasi</small><strong>${fmt(nilaiPending)}</strong></div>
            <div class="stat-card"><i class="fas fa-money-bill-wave"></i><small>Belum Dibayar</small><strong>${fmt(nilaiBelum)}</strong></div>
            <div class="stat-card"><i class="fas fa-mug-hot"></i><small>Total Cup Terjual</small><strong>${totalQty}</strong></div>
        </div>

        <div class="admin-card">
            <h4>Pendapatan per Metode Pembayaran</h4>
            <div class="table-scroll">
                <table class="admin-table">
                    <thead><tr><th>Metode</th><th>Jumlah Pesanan</th><th>Total</th></tr></thead>
                    <tbody>
                        <tr>
                            <td><i class="fas fa-building-columns" style="color:#5EEAD4;margin-right:.4rem"></i> Transfer BSI</td>
                            <td>${byMethod.bsi.count}</td>
                            <td style="color:#EBD6B5;font-weight:700">${fmt(byMethod.bsi.total)}</td>
                        </tr>
                        <tr>
                            <td><i class="fas fa-building-columns" style="color:#93C5FD;margin-right:.4rem"></i> Transfer BRI</td>
                            <td>${byMethod.bri.count}</td>
                            <td style="color:#EBD6B5;font-weight:700">${fmt(byMethod.bri.total)}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>

        <div class="admin-card">
            <h4>Menu Terlaris</h4>
            <div class="table-scroll">
                <table class="admin-table">
                    <thead><tr><th>Menu</th><th>Terjual</th><th>Subtotal</th><th style="width:150px">Proporsi</th></tr></thead>
                    <tbody>
                        ${items.map(i => `
                            <tr>
                                <td>${esc(i.name)}</td>
                                <td><strong>${i.qty}</strong> cup</td>
                                <td style="color:#EBD6B5;font-weight:700">${fmt(i.total)}</td>
                                <td><div class="bar"><span style="width:${Math.max(6, Math.round(i.qty / maxQty * 100))}%"></span></div></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
            <p class="muted" style="margin-top:.8rem">📌 Pendapatan dihitung dari pesanan berstatus pembayaran <strong>Lunas</strong>. Pesanan yang dibatalkan tidak dihitung.</p>
        </div>
    `;
}

/* ---------- 10d. Pengaturan Admin ---------- */
function renderAdminSettings() {
    const s = globalSettings;
    panelSettings.innerHTML = `
        <div class="admin-card">
            <h4>Pengaturan Transfer Bank</h4>
            <p class="muted" style="margin-bottom:1rem">Atur nomor rekening &amp; atas nama untuk masing-masing bank.</p>

            <div class="settings-group">
                <div class="settings-group-head"><span class="bank-badge bsi">BSI</span><strong>Bank Syariah Indonesia</strong></div>
                <div class="admin-grid">
                    <div class="field"><label>Nomor Rekening BSI</label><input class="field-input" id="setBsiAccount" value="${esc(s.bsiAccount)}" placeholder="7331717163"></div>
                    <div class="field"><label>Atas Nama BSI</label><input class="field-input" id="setBsiHolder" value="${esc(s.bsiHolder)}"></div>
                </div>
            </div>

            <div class="settings-group">
                <div class="settings-group-head"><span class="bank-badge bri">BRI</span><strong>Bank Rakyat Indonesia</strong></div>
                <div class="admin-grid">
                    <div class="field"><label>Nomor Rekening BRI</label><input class="field-input" id="setBankAccount" value="${esc(s.bankAccount)}" placeholder="760301019913538"></div>
                    <div class="field"><label>Atas Nama BRI</label><input class="field-input" id="setBankHolder" value="${esc(s.bankHolder)}"></div>
                </div>
            </div>

            <button class="btn-main" style="width:auto;padding:.7rem 1.6rem" id="savePaymentSettings">
                <i class="fas fa-floppy-disk"></i> Simpan Pengaturan Bank
            </button>
        </div>
    `;

    const bsiAcc  = document.getElementById('setBsiAccount');
    const bsiHold = document.getElementById('setBsiHolder');
    const briAcc  = document.getElementById('setBankAccount');
    const briHold = document.getElementById('setBankHolder');

    document.getElementById('savePaymentSettings').addEventListener('click', async () => {
        if (!bsiAcc.value.trim() || !bsiHold.value.trim() || !briAcc.value.trim() || !briHold.value.trim()) {
            showToast('⚠️ Semua data bank wajib diisi'); return;
        }
        
        const btn = document.getElementById('savePaymentSettings');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Menyimpan...';

        const newSettings = {
            bsiAccount: bsiAcc.value.trim(),
            bsiHolder: bsiHold.value.trim(),
            bankAccount: briAcc.value.trim(),
            bankHolder: briHold.value.trim(),
            bsiName: 'BSI',
            bankName: 'BRI',
            waNumber: '6282355551946'
        };

        try {
            if (db) {
                await setDoc(doc(db, "settings", "warkop_config"), newSettings, { merge: true });
            } else {
                globalSettings = { ...globalSettings, ...newSettings };
                syncInfoCards();
                if (payInstrOrderId) {
                    const order = globalOrders.find(o => o.id === payInstrOrderId);
                    if (order) renderPayInstructions(order);
                }
            }
            showToast('✅ Pengaturan bank disimpan');
        } catch (error) {
            showToast('❌ Gagal menyimpan: ' + error.message);
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Simpan Pengaturan Bank';
        }
    });
}

/* =====================================================================
   11. NAVIGASI MOBILE
   ===================================================================== */
const menuToggle = document.getElementById('menuToggle');
const navLinks   = document.getElementById('navLinks');

menuToggle.addEventListener('click', e => { e.stopPropagation(); navLinks.classList.toggle('active'); });
navLinks.querySelectorAll('a').forEach(link => link.addEventListener('click', () => navLinks.classList.remove('active')));

/* =====================================================================
   12. INISIALISASI AWAL UI
   ===================================================================== */
renderCart();
updateCartUI();
updateAuthUI();