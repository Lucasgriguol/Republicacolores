// ============ CONFIGURACIÓN Y VARIABLES GLOBALES ============

const FIREBASE_CONFIG = {
    apiKey: "AIzaSyDPVbxfvJO-w-j6lGL-TEFeHNJRV7G1UTo",
    authDomain: "inventario-b8fc2.firebaseapp.com",
    projectId: "inventario-b8fc2",
    storageBucket: "inventario-b8fc2.firebasestorage.app",
    messagingSenderId: "184222469977",
    appId: "1:184222469977:web:83cc7bcc7116eb43494648"
};

const COLLECTIONS = ['productos', 'products', 'items', 'inventario', 'productosListado'];
const PIN_OFFSET = 11;
const ENCODED_PIN = [60, 68, 65, 64];

// ============ FUNCIONES DE UTILIDAD (GLOBALES) ============

// ============ FUNCIÓN MEJORADA PARA EL MENÚ RESPONSIVE ============

function toggleSiteMenu() {
    const menu = document.getElementById('site-menu');
    const btn = document.querySelector('.site-menu-toggle');

    if (!menu || !btn) return;

    const isOpen = !menu.hasAttribute('hidden');

    if (isOpen) {
        // Cerrar menú
        menu.setAttribute('hidden', '');
        btn.setAttribute('aria-expanded', 'false');
        btn.innerHTML = '☰'; // 3 rayitas
        btn.setAttribute('aria-label', 'Abrir menú');
    } else {
        // Abrir menú
        menu.removeAttribute('hidden');
        btn.setAttribute('aria-expanded', 'true');
        btn.innerHTML = '✕'; // Cruz para cerrar
        btn.setAttribute('aria-label', 'Cerrar menú');
    }
}

function updateFooterYear() {
    const footerYear = document.getElementById('footerYear');
    if (footerYear) {
        footerYear.textContent = new Date().getFullYear();
    }
}

function escapeHtml(s) {
    return String(s || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function escapeJs(s) {
    return String(s || '').replace(/'/g, "\\\\'").replace(/"/g, '\\"');
}

function formatPrice(v) {
    if (v == null || v === '') return 'Consultar';
    const n = Number(v);
    if (isNaN(n)) return 'Consultar';
    return '$' + n.toLocaleString('es-AR');
}

function decodePin() {
    return ENCODED_PIN.map(c => String.fromCharCode(c - PIN_OFFSET)).join('');
}

function verifyPinInput(value) {
    return String(value || '').trim() === decodePin();
}

// ============ FUNCIONES DE FIREBASE (COMPARTIDAS) ============

let firebaseApp = null;
let firestoreDb = null;

async function initializeFirebase() {
    if (firebaseApp) return firestoreDb;

    const { initializeApp } = await import("https://www.gstatic.com/firebasejs/9.22.2/firebase-app.js");
    const { getFirestore } = await import("https://www.gstatic.com/firebasejs/9.22.2/firebase-firestore.js");

    firebaseApp = initializeApp(FIREBASE_CONFIG);
    firestoreDb = getFirestore(firebaseApp);
    return firestoreDb;
}

async function findProductById(db, id) {
    const { doc, getDoc, collection, getDocs } = await import("https://www.gstatic.com/firebasejs/9.22.2/firebase-firestore.js");

    for (const name of COLLECTIONS) {
        try {
            const docRef = doc(db, name, id);
            const snap = await getDoc(docRef);
            if (snap && snap.exists()) return { id: snap.id, ...snap.data(), _collection: name };
        } catch (e) {
            console.warn('err find in', name, e);
        }
    }

    for (const name of COLLECTIONS) {
        try {
            const colRef = collection(db, name);
            const snap = await getDocs(colRef);
            if (!snap.empty) {
                for (const d of snap.docs) {
                    const data = d.data();
                    if (data.slug === id || d.id === id || (data.code && data.code === id)) {
                        return { id: d.id, ...data, _collection: name };
                    }
                }
            }
        } catch (e) {
            console.warn('err search in', name, e);
        }
    }
    return null;
}

function extractImageUrl(p) {
    if (!p) return null;
    const candidates = [
        p.image, p.img, p.foto, p.imageUrl, p.picture, p.thumbnail, p.src, p.photo
    ];
    for (const c of candidates) {
        if (c && typeof c === 'string' && c.trim()) return c.trim();
    }
    if (Array.isArray(p.images) && p.images.length) {
        const first = p.images[0];
        if (typeof first === 'string' && first.trim()) return first.trim();
        if (first && typeof first === 'object') {
            if (first.url) return first.url;
            if (first.src) return first.src;
        }
    }
    if (p.media && p.media.length) {
        const m = p.media[0];
        if (m && (m.url || m.src)) return m.url || m.src;
    }
    return null;
}

function extractCategory(p) {
    if (!p) return '';
    const cand = (p.category || p.categoria || p.cat || p.categoryId || p.categoría || p.tipo || '').toString().trim();
    return cand;
}

function extractName(p) {
    return (p.name || p.nombre || p.title || p.producto || '').toString().trim() || 'Producto';
}

// ============ FUNCIONES PARA PÁGINA DE PRODUCTOS ============

async function loadProductsPage() {
    if (!document.getElementById('productsGrid')) return;

    const db = await initializeFirebase();
    const { collection, getDocs } = await import("https://www.gstatic.com/firebasejs/9.22.2/firebase-firestore.js");

    const productsGrid = document.getElementById('productsGrid');
    const filterName = document.getElementById('filterName');
    const filterCategory = document.getElementById('filterCategory');
    const clearFilters = document.getElementById('clearFilters');

    let ALL_PRODUCTS = [];

    async function loadProducts() {
        productsGrid.innerHTML = '<div class="loading-center">Cargando productos…</div>';
        ALL_PRODUCTS = [];

        try {
            for (const name of COLLECTIONS) {
                try {
                    const col = collection(db, name);
                    const snap = await getDocs(col);
                    if (!snap.empty) {
                        const items = snap.docs.map(d => ({ id: d.id, _collection: name, ...d.data() }));
                        ALL_PRODUCTS = ALL_PRODUCTS.concat(items);
                    }
                } catch (e) {
                    console.warn('err loading collection', name, e);
                }
            }

            if (ALL_PRODUCTS.length === 0) {
                productsGrid.innerHTML = '<div class="empty-msg">No se encontraron productos.</div>';
                filterCategory.innerHTML = '<option value="">Todas las categorías</option>';
                return;
            }

            populateCategories(ALL_PRODUCTS);
            renderProducts(ALL_PRODUCTS);
        } catch (e) {
            console.error(e);
            productsGrid.innerHTML = '<div class="empty-msg">Error cargando productos.</div>';
        }
    }

    function populateCategories(items) {
        const cats = new Set();
        items.forEach(i => {
            const c = extractCategory(i);
            if (c) cats.add(c);
        });

        filterCategory.innerHTML = '<option value="">Todas las categorías</option>';
        Array.from(cats).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' })).forEach(c => {
            const o = document.createElement('option');
            o.value = c;
            o.textContent = c;
            filterCategory.appendChild(o);
        });
    }

    function renderProducts(items) {
        productsGrid.innerHTML = '';

        if (!items || items.length === 0) {
            productsGrid.innerHTML = '<div class="empty-msg">No hay productos.</div>';
            return;
        }

        const fragment = document.createDocumentFragment();

        items.forEach(p => {
            const card = document.createElement('div');
            card.className = 'product-card';

            const name = extractName(p);
            const priceNum = p.price ?? p.precio ?? null;
            const priceText = priceNum ? ('$ ' + Number(priceNum).toLocaleString('es-AR')) : 'Consultar';
            const imageUrl = extractImageUrl(p) || 'https://via.placeholder.com/400x300?text=Sin+imagen';

            const imgBox = document.createElement('div');
            imgBox.className = 'img-box';
            const img = document.createElement('img');
            img.src = imageUrl;
            img.alt = name;
            imgBox.appendChild(img);

            const h3 = document.createElement('h3');
            h3.textContent = name;

            const brandDiv = document.createElement('div');
            brandDiv.className = 'small muted';
            brandDiv.textContent = p.brand || p.marca || '';

            const catSpan = document.createElement('div');
            catSpan.className = 'small category muted';
            catSpan.textContent = extractCategory(p);

            const priceDiv = document.createElement('div');
            priceDiv.className = 'price';
            priceDiv.textContent = priceText;

            const actions = document.createElement('div');
            actions.className = 'product-actions';

            const btnVer = document.createElement('button');
            btnVer.className = 'btn btn-ghost';
            btnVer.textContent = 'Ver';
            btnVer.addEventListener('click', () => {
                window.location.href = 'producto.html?id=' + encodeURIComponent(p.id);
            });

            const btnReservar = document.createElement('button');
            btnReservar.className = 'btn btn-primary';
            btnReservar.textContent = 'Reservar';
            btnReservar.addEventListener('click', () => {
                try {
                    const storedRaw = localStorage.getItem('rc_cart');
                    let cart = [];
                    try {
                        cart = storedRaw ? JSON.parse(storedRaw) : [];
                    } catch (e) {
                        cart = [];
                    }

                    const existing = cart.find(c => c.id === p.id);
                    if (existing) {
                        existing.qty = (existing.qty || 1) + 1;
                    } else {
                        cart.push({
                            id: p.id,
                            name: name,
                            price: priceNum || null,
                            image: extractImageUrl(p) || null,
                            qty: 1,
                            _collection: p._collection || null
                        });
                    }

                    localStorage.setItem('rc_cart', JSON.stringify(cart));
                } catch (e) {
                    console.warn('err add to cart', e);
                }

                window.location.href = 'reservas.html';
            });

            actions.appendChild(btnVer);
            actions.appendChild(btnReservar);

            card.appendChild(imgBox);
            card.appendChild(h3);
            card.appendChild(brandDiv);
            card.appendChild(catSpan);
            card.appendChild(priceDiv);
            card.appendChild(actions);

            fragment.appendChild(card);
        });

        productsGrid.appendChild(fragment);
    }

    function applyFiltersImmediate() {
        const name = (filterName.value || '').toLowerCase().trim();
        const cat = (filterCategory.value || '').toLowerCase().trim();

        const filtered = ALL_PRODUCTS.filter(p => {
            const pname = (extractName(p) + ' ' + (p.brand || p.marca || '') + ' ' + extractCategory(p)).toLowerCase();
            const matchesName = !name || pname.includes(name);
            const matchesCat = !cat || extractCategory(p).toLowerCase() === cat;
            return matchesName && matchesCat;
        });

        renderProducts(filtered);
    }

    let debounceTimer = null;
    function applyFilters() {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(applyFiltersImmediate, 180);
    }

    if (filterName) filterName.addEventListener('input', applyFilters);
    if (filterCategory) filterCategory.addEventListener('change', applyFilters);
    if (clearFilters) clearFilters.addEventListener('click', () => {
        if (filterName) filterName.value = '';
        if (filterCategory) filterCategory.value = '';
        applyFiltersImmediate();
    });

    loadProducts();
}

// ============ FUNCIONES PARA PÁGINA DE DETALLE DE PRODUCTO ============

async function loadProductoPage() {
    if (!document.getElementById('productGrid')) return;

    const db = await initializeFirebase();

    const productGrid = document.getElementById('productGrid');
    const loader = document.getElementById('productLoader');
    const reserveBtn = document.getElementById('reserveBtn');

    function populateProductUI(p) {
        if (!p) return;

        document.getElementById('productTitle').textContent = extractName(p);
        document.getElementById('productPrice').textContent = (p.price || p.precio) == null ? 'Consultar' : ('$' + Number(p.price || p.precio).toLocaleString('es-AR'));
        document.getElementById('productMeta').textContent = (p.brand || p.marca ? 'Marca: ' + (p.brand || p.marca) : '') + (p.presentation ? ' · ' + p.presentation : '');

        const imageSrc = extractImageUrl(p) || 'https://via.placeholder.com/800x600?text=Sin+imagen';
        const img = document.getElementById('productImage');
        img.src = imageSrc;
        img.alt = document.getElementById('productTitle').textContent;

        const descElement = document.querySelector('#productDesc p');
        if (descElement) {
            descElement.textContent = p.description || p.desc || p.descripcion || 'Descripción no disponible.';
        }
    }

    function goToReserveWithId(id) {
        if (!id) return;
        location.href = 'reservas.html?id=' + encodeURIComponent(id);
    }

    // Cargar producto
    const params = new URLSearchParams(location.search);
    const id = params.get('id') || params.get('product') || params.get('sku');

    if (!id) {
        if (loader) loader.textContent = 'No se indicó producto (parámetro ?id=).';
        return;
    }

    if (loader) loader.textContent = 'Buscando producto…';

    const product = await findProductById(db, id);

    if (product) {
        populateProductUI(product);

        if (reserveBtn) {
            reserveBtn.addEventListener('click', () => goToReserveWithId(product.id || id));
        }

        if (loader) loader.style.display = 'none';
        if (productGrid) productGrid.style.display = '';
    } else {
        if (loader) loader.innerHTML = '<div>No se encontró el producto.</div>';
    }

    if (reserveBtn) {
        reserveBtn.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                reserveBtn.click();
            }
        });
    }
}

// ============ FUNCIONES PARA PÁGINA DE PROMOCIONES ============

async function loadPromocionesPage() {
    if (!document.getElementById('promosSection')) return;

    const db = await initializeFirebase();
    const { collection, getDocs } = await import("https://www.gstatic.com/firebasejs/9.22.2/firebase-firestore.js");

    const globalPromo = {
        id: 'global-3cuotas',
        title: '3 cuotas sin interés con todas las tarjetas',
        description: '3 cuotas sin interés con todas las tarjetas a determinadas promociones. Sujeto a verificación de entidad emisora. No acumulable. Monto mínimo: consultar en local.',
        terms: '3 cuotas sin interés con todas las tarjetas adheridas. Sujeto a verificación de entidad emisora. No acumulable.',
        acceptedPayments: 'Tarjetas, Efectivo y Transferencia Bancaria'
    };

    const secondPromo = {
        id: 'efectivo-transferencia',
        title: 'Pagos en efectivo y transferencias bancarias',
        description: 'Aceptamos pagos en efectivo y transferencias bancarias. Consultá condiciones y plazos en local.',
        terms: 'Pagos en efectivo y transferencias bancarias aceptados. Confirmar disponibilidad y montos mínimos en local.'
    };

    async function tryLoadCollections(names) {
        for (const name of names) {
            try {
                const col = collection(db, name);
                const snap = await getDocs(col);
                if (!snap.empty) return snap.docs.map(d => ({ id: d.id, ...d.data() }));
            } catch (e) {
                console.warn('err', name, e);
            }
        }
        return [];
    }

    function openModal(title, body) {
        const back = document.getElementById('promoModalBack');
        if (!back) return;

        const modalTitle = document.getElementById('modalTitle');
        const modalBody = document.getElementById('modalBody');

        if (modalTitle) modalTitle.textContent = title;
        if (modalBody) {
            modalBody.textContent = (typeof body === 'string') ? body : (body.terms || body.description || JSON.stringify(body));
        }

        back.style.display = 'flex';
    }

    function closeModal() {
        const back = document.getElementById('promoModalBack');
        if (back) back.style.display = 'none';
    }

    function renderPromos(list) {
        const root = document.getElementById('promosSection');
        if (!root) return;

        root.innerHTML = '';

        const showPromo = (p) => {
            const card = document.createElement('div');
            card.className = 'promo-card';
            const title = p.title || p.name || 'Promoción';
            const desc = p.description || p.desc || '';
            const terms = p.terms || p.condiciones || '';
            const accepted = p.acceptedPayments || p.accepted || '';

            card.innerHTML = `
                <div>
                    <div class="promo-title">${escapeHtml(title)}</div>
                    <div class="promo-desc">${escapeHtml(desc)}</div>
                    <div class="note-muted">${escapeHtml(accepted)}</div>
                </div>
                <div class="promo-actions">
                    <button class="btn btn-primary" type="button" onclick="openPromoModal_inline('${escapeJs(title)}','${escapeJs(terms || desc)}')">Ver condiciones</button>
                </div>
            `;
            root.appendChild(card);
        };

        showPromo(globalPromo);
        showPromo(secondPromo);

        if (list && list.length) {
            const note = document.createElement('div');
            note.className = 'note-muted';
            note.textContent = 'Promociones extra desde la base de datos:';
            root.appendChild(note);
            list.forEach(p => showPromo(p));
        }
    }

    window.openPromoModal_inline = function (title, body) {
        openModal(title, body);
    };

    // Inicializar
    const loaded = await tryLoadCollections(['promos', 'promotions', 'promociones']);
    renderPromos(loaded);

    const modalClose = document.getElementById('modalClose');
    const modalBack = document.getElementById('promoModalBack');

    if (modalClose) modalClose.addEventListener('click', closeModal);
    if (modalBack) modalBack.addEventListener('click', e => { if (e.target === modalBack) closeModal(); });

    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
}

// ============ FUNCIONES PARA PÁGINA DE RESERVAS (MODIFICADA - SOLO WHATSAPP) ============

async function loadReservasPage() {
    if (!document.getElementById('cartList')) return;

    // Elementos del DOM
    const addInput = document.getElementById('addProductId');
    const btnAdd = document.getElementById('btnAdd');
    const cartList = document.getElementById('cartList');
    const clearCartBtn = document.getElementById('clearCart');
    const summaryRows = document.getElementById('summaryRows');
    const totalAmount = document.getElementById('totalAmount');
    const btnReserve = document.getElementById('btnReserve');
    const btnDownload = document.getElementById('btnDownload');
    const resultMessage = document.getElementById('resultMessage');
    const nameInput = document.getElementById('resName');
    const dniInput = document.getElementById('resDni');

    let CART = [];

    function loadCartFromStorage() {
        try {
            const raw = localStorage.getItem('rc_cart');
            if (!raw) return [];
            return JSON.parse(raw);
        } catch (e) {
            console.warn('loadCart err', e);
            return [];
        }
    }

    function saveCartToStorage() {
        try {
            localStorage.setItem('rc_cart', JSON.stringify(CART));
        } catch (e) {
            console.warn('saveCart err', e);
        }
    }

    async function addProductById(id) {
        if (!id) return;

        if (resultMessage) resultMessage.textContent = '';
        id = String(id).trim();

        const existing = CART.find(c => c.id === id);
        if (existing) {
            existing.qty = (existing.qty || 1) + 1;
            renderCart();
            saveCartToStorage();
            return;
        }

        // Intentar obtener el producto de Firebase si está disponible
        try {
            const db = await initializeFirebase();
            const p = await findProductById(db, id);

            if (p) {
                const item = {
                    id: p.id,
                    name: extractName(p),
                    price: p.price || p.precio || p.valor || p.cost || null,
                    qty: 1,
                    image: extractImageUrl(p),
                    _collection: p._collection || null
                };
                CART.push(item);
            } else {
                CART.push({ id, name: 'Producto: ' + id, price: null, image: null, qty: 1, _collection: null });
            }
        } catch (e) {
            console.warn('Error al buscar producto en Firebase, usando datos básicos', e);
            CART.push({ id, name: 'Producto: ' + id, price: null, image: null, qty: 1, _collection: null });
        }

        renderCart();
        saveCartToStorage();
    }

    function renderCart() {
        if (!cartList) return;

        cartList.innerHTML = '';

        if (!CART || CART.length === 0) {
            cartList.innerHTML = '<div class="empty-msg">No hay productos en la reserva. Agregá el ID de un producto para comenzar.</div>';
            if (summaryRows) summaryRows.innerHTML = '';
            if (totalAmount) totalAmount.textContent = '$ 0';
            return;
        }

        CART.forEach((item, idx) => {
            const div = document.createElement('div');
            div.className = 'cart-item';
            const imageUrl = item.image || 'https://via.placeholder.com/400x300?text=Sin+imagen';

            div.innerHTML = `
                <div class="thumb"><img src="${imageUrl}" alt="${escapeHtml(item.name)}"></div>
                <div class="meta">
                    <h4>${escapeHtml(item.name)}</h4>
                    <div class="price">${formatPrice(item.price)}</div>
                    <div class="note-small">ID: ${escapeHtml(item.id)}</div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px">
                    <div class="qty-controls">
                        <button data-action="dec" data-idx="${idx}">−</button>
                        <div style="min-width:28px;text-align:center">${item.qty}</div>
                        <button data-action="inc" data-idx="${idx}">+</button>
                    </div>
                    <button data-action="remove" data-idx="${idx}" class="btn" style="font-size:12px;padding:6px 8px">Eliminar</button>
                </div>
            `;

            cartList.appendChild(div);

            div.querySelectorAll('button[data-action]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const action = btn.getAttribute('data-action');
                    const i = Number(btn.getAttribute('data-idx'));

                    if (action === 'inc') {
                        CART[i].qty = (CART[i].qty || 1) + 1;
                    } else if (action === 'dec') {
                        CART[i].qty = Math.max(1, (CART[i].qty || 1) - 1);
                    } else if (action === 'remove') {
                        CART.splice(i, 1);
                    }

                    renderCart();
                    saveCartToStorage();
                });
            });
        });

        if (summaryRows) {
            summaryRows.innerHTML = '';
            let total = 0;

            CART.forEach(it => {
                const row = document.createElement('div');
                row.className = 'summary-row';
                const subtotal = (Number(it.price) || 0) * it.qty;
                row.innerHTML = `<div>${escapeHtml(it.name)} x${it.qty}</div><div>${formatPrice(subtotal)}</div>`;
                summaryRows.appendChild(row);
                total += subtotal;
            });

            if (totalAmount) totalAmount.textContent = '$ ' + total.toLocaleString('es-AR');
        }
    }

    function clearCart() {
        CART = [];
        renderCart();
        saveCartToStorage();
        if (resultMessage) resultMessage.textContent = 'Carrito vaciado.';
    }

    function sendToWhatsApp() {
        const name = nameInput ? nameInput.value.trim() : '';
        const dni = dniInput ? dniInput.value.trim() : '';

        if (!name) {
            if (resultMessage) resultMessage.innerHTML = '<span class="danger">Ingresá un nombre</span>';
            return;
        }

        if (!dni) {
            if (resultMessage) resultMessage.innerHTML = '<span class="danger">Ingresá un DNI</span>';
            return;
        }

        if (!CART || CART.length === 0) {
            if (resultMessage) resultMessage.innerHTML = '<span class="danger">El carrito está vacío</span>';
            return;
        }

        // Construir mensaje para WhatsApp
        let mensaje = `*Nueva Reserva - República Colores*\n\n`;
        mensaje += `*Nombre:* ${name}\n`;
        mensaje += `*DNI:* ${dni}\n\n`;
        mensaje += `*Productos:*\n`;

        let total = 0;
        CART.forEach(item => {
            const precio = item.price ? `$${Number(item.price).toLocaleString('es-AR')}` : 'Consultar';
            mensaje += `- ${item.name} (ID: ${item.id}) x${item.qty} — ${precio}\n`;
            total += (Number(item.price) || 0) * item.qty;
        });

        mensaje += `\n*Total:* $${total.toLocaleString('es-AR')}`;

        // Codificar mensaje para URL
        const mensajeCodificado = encodeURIComponent(mensaje);
        const numeroWhatsApp = '543516185138'; // Número sin el +
        const url = `https://wa.me/${numeroWhatsApp}?text=${mensajeCodificado}`;

        // Abrir WhatsApp en nueva pestaña
        window.open(url, '_blank');

        // Opcional: limpiar carrito después de enviar
        if (confirm('¿Desea vaciar el carrito después de enviar la reserva?')) {
            clearCart();
            if (nameInput) nameInput.value = '';
            if (dniInput) dniInput.value = '';
        }

        if (resultMessage) resultMessage.innerHTML = '<span class="success">Mensaje enviado a WhatsApp</span>';
    }

    function downloadSummary() {
        const lines = [];
        lines.push('Reserva — República Colores');
        lines.push('---------------------------');

        const name = nameInput ? nameInput.value.trim() : '';
        const dni = dniInput ? dniInput.value.trim() : '';

        lines.push('Nombre: ' + name);
        lines.push('DNI: ' + dni);
        lines.push('');
        lines.push('Items:');

        CART.forEach(it => lines.push(`- ${it.name} (ID: ${it.id}) x${it.qty} — ${formatPrice(it.price)}`));

        let total = 0;
        CART.forEach(it => total += (Number(it.price) || 0) * it.qty);
        lines.push('');
        lines.push('Total: $' + total.toLocaleString('es-AR'));

        const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'reserva.txt';
        a.click();
        URL.revokeObjectURL(url);
    }

    // Event listeners
    if (btnAdd) btnAdd.addEventListener('click', async () => {
        const raw = (addInput ? addInput.value : "").trim();
        if (!raw) return;

        const ids = raw.split(",").map(x => x.trim()).filter(Boolean);
        btnAdd.disabled = true;

        for (const id of ids) await addProductById(id);

        if (addInput) addInput.value = "";
        btnAdd.disabled = false;
    });

    if (addInput) addInput.addEventListener('keydown', async (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (btnAdd) btnAdd.click();
        }
    });

    if (clearCartBtn) clearCartBtn.addEventListener('click', clearCart);
    if (btnReserve) btnReserve.addEventListener('click', sendToWhatsApp);
    if (btnDownload) btnDownload.addEventListener('click', downloadSummary);

    // Inicializar carrito
    function initCartFromStorageAndUrl() {
        try {
            const stored = loadCartFromStorage();
            if (stored && stored.length) {
                CART = stored.map(s => Object.assign({ qty: (s.qty || 1) }, s));
                renderCart();
            }
        } catch (e) {
            console.warn('init load err', e);
        }

        // Manejar parámetros de URL
        (async function handleUrlAdds() {
            try {
                const params = new URLSearchParams(window.location.search);
                if (!params.has('add') && !params.has('id')) return;

                let ids = [];

                if (params.has('add')) {
                    const raw = params.get('add') || '';
                    ids = raw.split(',').map(x => x.trim()).filter(Boolean);
                } else if (params.has('id')) {
                    ids = [params.get('id')];
                }

                if (ids.length === 0) return;

                for (const id of ids) await addProductById(id);

                // Limpiar parámetros de la URL
                const url = new URL(window.location.href);
                url.searchParams.delete('add');
                url.searchParams.delete('id');
                window.history.replaceState({}, document.title, url.toString());
            } catch (e) {
                console.warn('Error procesando parámetros URL:', e);
            }
        })();
    }

    initCartFromStorageAndUrl();
}

// ============ INICIALIZACIÓN GLOBAL ============

document.addEventListener('DOMContentLoaded', function () {
    updateFooterYear();

    // Inicializar menú móvil
    const menuToggle = document.querySelector('.site-menu-toggle');
    if (menuToggle) {
        // Eliminar onclick del HTML si existe para evitar doble ejecución
        menuToggle.removeAttribute('onclick');
        menuToggle.addEventListener('click', toggleSiteMenu);
    }

    // Cerrar menú al hacer clic fuera
    document.addEventListener('click', function (e) {
        const menu = document.getElementById('site-menu');
        const btn = document.querySelector('.site-menu-toggle');

        if (!menu || !btn) return;

        const isOpen = !menu.hasAttribute('hidden');

        if (isOpen && !menu.contains(e.target) && !btn.contains(e.target)) {
            toggleSiteMenu();
        }
    });

    // Detectar página actual
    const path = window.location.pathname;

    if (path.includes('productos.html') || path.endsWith('productos')) {
        loadProductsPage();
    } else if (path.includes('producto.html') || path.endsWith('producto')) {
        loadProductoPage();
    } else if (path.includes('promociones.html') || path.endsWith('promociones')) {
        loadPromocionesPage();
    } else if (path.includes('reservas.html') || path.endsWith('reservas')) {
        loadReservasPage();
    }
});

// Exponer funciones globales
window.toggleSiteMenu = toggleSiteMenu;