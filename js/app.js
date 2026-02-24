/**
 * Flower Pot — Application Logic
 * Routing, rendering, cart, search, modals, interactions
 */
(function () {
  'use strict';

  const D = window.FlowerPotData;
  const $ = (s, ctx) => (ctx || document).querySelector(s);
  const $$ = (s, ctx) => [...(ctx || document).querySelectorAll(s)];

  /* ─── State ─── */
  let cart = [];
  let activeCollection = 'sun-lovers';
  let shopCategory = null;

  /* ─── Helpers ─── */
  function escHtml(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function formatPrice(n) {
    return '$' + n.toFixed(2);
  }

  function stars(rating) {
    const full = Math.floor(rating);
    const half = rating - full >= 0.3;
    return '\u2605'.repeat(full) + (half ? '\u00BD' : '') + '\u2606'.repeat(5 - full - (half ? 1 : 0));
  }

  function formatDate(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  /* ─── Toast ─── */
  function toast(message, type = 'success') {
    const c = $('#toast-container');
    const icons = { success: '\u2705', error: '\u274C', info: '\u2139\uFE0F' };
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `
      <span class="toast-icon">${icons[type] || icons.info}</span>
      <span class="toast-message">${escHtml(message)}</span>
      <button class="toast-close" aria-label="Dismiss">&times;</button>
    `;
    c.appendChild(el);
    el.querySelector('.toast-close').onclick = () => removeToast(el);
    setTimeout(() => removeToast(el), 3500);
  }

  function removeToast(el) {
    if (!el.parentNode) return;
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 260);
  }

  /* ─── Modal / Drawer Helpers ─── */
  function openOverlay(overlayId, panelId) {
    const o = $(`#${overlayId}`);
    const p = panelId ? $(`#${panelId}`) : null;
    if (o) o.classList.add('open');
    if (p) p.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeOverlay(overlayId, panelId) {
    const o = $(`#${overlayId}`);
    const p = panelId ? $(`#${panelId}`) : null;
    if (o) o.classList.remove('open');
    if (p) p.classList.remove('open');
    document.body.style.overflow = '';
  }

  /* ─── Cart ─── */
  function addToCart(productId, sizeLabel, qty = 1) {
    const product = D.products.find(p => p.id === productId);
    if (!product) return;
    const size = sizeLabel
      ? product.sizes.find(s => s.label === sizeLabel)
      : product.sizes[0];
    if (!size) return;
    const existing = cart.find(
      c => c.productId === productId && c.size === size.label
    );
    if (existing) {
      existing.qty += qty;
    } else {
      cart.push({ productId, name: product.name, size: size.label, price: product.salePrice || size.price, qty, image: product.image });
    }
    renderCart();
    updateCartBadge();
    toast(`${product.name} added to cart`);
  }

  function removeFromCart(idx) {
    cart.splice(idx, 1);
    renderCart();
    updateCartBadge();
  }

  function updateCartBadge() {
    const count = cart.reduce((s, c) => s + c.qty, 0);
    const el = $('#cart-count');
    if (count > 0) {
      el.textContent = count;
      el.style.display = 'flex';
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
    } else {
      el.style.display = 'none';
    }
  }

  function renderCart() {
    const items = $('#cart-items');
    const footer = $('#cart-footer');

    if (cart.length === 0) {
      items.innerHTML = `
        <div class="cart-empty">
          <div class="cart-empty-icon">\u{1F6D2}</div>
          <p>Your cart is empty</p>
          <a href="#/shop" class="btn btn-primary btn-sm" style="margin-top:var(--sp-4);" data-link>Start Shopping</a>
        </div>`;
      footer.innerHTML = '';
      return;
    }

    items.innerHTML = cart.map((item, i) => `
      <div class="cart-item">
        <div class="cart-item-image" style="background:${item.image.gradient};">${item.image.emoji}</div>
        <div class="cart-item-details">
          <div class="cart-item-name">${escHtml(item.name)}</div>
          <div class="cart-item-variant">${escHtml(item.size)} &middot; Qty: ${item.qty}</div>
          <div class="cart-item-bottom">
            <span class="price">${formatPrice(item.price * item.qty)}</span>
            <button class="cart-item-remove" data-remove="${i}">Remove</button>
          </div>
        </div>
      </div>
    `).join('');

    const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
    const threshold = D.site.freeShippingThreshold;
    const remaining = threshold - total;
    footer.innerHTML = `
      <div class="cart-total"><span>Total</span><span>${formatPrice(total)}</span></div>
      ${remaining > 0
        ? `<div class="cart-shipping">${formatPrice(remaining)} away from free shipping!</div>`
        : `<div class="cart-shipping" style="color:var(--success);font-weight:600;">\u2705 You qualify for free shipping!</div>`}
      <button class="btn btn-primary" style="width:100%;">Checkout</button>
    `;

    // Bind remove buttons
    $$('[data-remove]', items).forEach(btn => {
      btn.addEventListener('click', () => removeFromCart(parseInt(btn.dataset.remove)));
    });
  }

  /* ─── Product Card Component ─── */
  function productCardHtml(p) {
    const priceHtml = p.salePrice
      ? `<span class="price price-sale">${formatPrice(p.salePrice)}</span><span class="price-original">${formatPrice(p.price)}</span>`
      : `<span class="price">${formatPrice(p.price)}</span>`;

    const badges = p.badges.map(b =>
      `<span class="badge badge-${b}">${b === 'low-stock' ? 'Low Stock' : b.charAt(0).toUpperCase() + b.slice(1)}</span>`
    ).join('');

    const careChips = p.care
      ? `<div style="display:flex;flex-wrap:wrap;gap:var(--sp-1);margin-top:var(--sp-2);">
           <span class="chip chip-light">\u2600\uFE0F ${escHtml(p.care.light)}</span>
           <span class="chip chip-water">\u{1F4A7} ${escHtml(p.care.water)}</span>
         </div>`
      : '';

    return `
      <div class="card" data-product-id="${p.id}">
        <div class="card-image">
          <div class="card-image-placeholder" style="background:${p.image.gradient};">${p.image.emoji}</div>
          ${badges ? `<div class="card-badges">${badges}</div>` : ''}
          <div class="card-actions">
            <button class="btn btn-icon btn-secondary" data-quick-view="${p.id}" title="Quick view" aria-label="Quick view">\u{1F441}</button>
            <button class="btn btn-icon btn-secondary" data-wishlist="${p.id}" title="Save" aria-label="Save to wishlist">\u2661</button>
          </div>
        </div>
        <div class="card-body">
          <div class="card-title"><a href="#/product/${p.slug}" data-link>${escHtml(p.name)}</a></div>
          <div class="rating">
            <span class="rating-stars">${stars(p.rating)}</span>
            <span class="rating-count">(${p.reviewCount})</span>
          </div>
          ${careChips}
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:var(--sp-3);">
            ${priceHtml}
          </div>
        </div>
        <button class="card-quick-add" data-add-to-cart="${p.id}">\u{1F6D2} Add to Cart</button>
      </div>`;
  }

  /* ─── Article Card Component ─── */
  function articleCardHtml(a) {
    return `
      <div class="card article-card">
        <div class="card-image" style="aspect-ratio:16/10;">
          <div class="card-image-placeholder" style="background:${a.image.gradient};">${a.image.emoji}</div>
        </div>
        <div class="card-body">
          <div class="article-meta">
            <span class="chip chip-difficulty">${escHtml(a.difficulty)}</span>
            <span class="dot"></span>
            <span>${a.readingTime} min read</span>
          </div>
          <div class="card-title"><a href="#/care/${a.slug}" data-link>${escHtml(a.title)}</a></div>
          <p class="article-summary">${escHtml(a.summary)}</p>
        </div>
      </div>`;
  }

  /* ─── Workshop Card (teaser) ─── */
  function workshopTeaserHtml(w) {
    const seatsClass = w.seatsLeft <= 3 ? 'low' : '';
    return `
      <div class="card workshop-card">
        <div class="card-image" style="aspect-ratio:16/10;">
          <div class="card-image-placeholder" style="background:${w.image.gradient};">${w.image.emoji}</div>
        </div>
        <div class="card-body">
          <div class="workshop-meta">
            <span class="date-pill">\u{1F4C5} ${formatDate(w.date)}</span>
            <span class="chip">${escHtml(w.time)}</span>
            <span class="chip">${escHtml(w.difficulty)}</span>
          </div>
          <div class="card-title">${escHtml(w.title)}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:var(--sp-2);">
            <span class="workshop-price">${formatPrice(w.price)}</span>
            <span class="seats-left ${seatsClass}">${w.seatsLeft} seats left</span>
          </div>
          <button class="btn btn-primary btn-sm" style="width:100%;margin-top:var(--sp-3);" data-book-workshop="${w.id}">Book Now</button>
        </div>
      </div>`;
  }

  /* ═══════════════════════════════
     PAGE RENDERERS
     ═══════════════════════════════ */

  function renderHome() {
    // Top bar
    $('#top-bar-message').textContent = D.site.seasonMessage;

    // Hero featured trio (top 3 by rating)
    const featured = [...D.products]
      .filter(p => p.category === 'plants')
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 3);
    $('#hero-featured').innerHTML = featured.map(p => `
      <div class="card">
        <div class="card-image" style="aspect-ratio:4/3;">
          <div class="card-image-placeholder" style="background:${p.image.gradient};font-size:2.5rem;">${p.image.emoji}</div>
        </div>
        <div class="card-body">
          <div class="card-title"><a href="#/product/${p.slug}" data-link style="color:var(--white);">${escHtml(p.name)}</a></div>
          <span class="price" style="color:var(--marigold-light);">${formatPrice(p.salePrice || p.price)}</span>
        </div>
      </div>
    `).join('');

    // Categories
    $('#category-grid').innerHTML = D.categories.map(c => `
      <a href="#/shop/${c.id}" class="category-tile" data-link>
        <div class="category-icon" style="background:${c.color}20;">${c.icon}</div>
        <div class="category-name">${escHtml(c.name)}</div>
        <div class="category-count">${c.count} items</div>
      </a>
    `).join('');

    // Collections tabs
    renderCollectionTabs();
    renderCollectionProducts();

    // Best sellers carousel
    const bestSellers = [...D.products].sort((a, b) => b.reviewCount - a.reviewCount);
    $('#best-sellers-carousel').innerHTML = bestSellers.map(p => productCardHtml(p)).join('');

    // Plant Care Spotlight (3 recent articles)
    const spotlightArticles = [...D.articles].sort((a, b) => b.publishDate.localeCompare(a.publishDate)).slice(0, 3);
    $('#care-spotlight').innerHTML = spotlightArticles.map(a => articleCardHtml(a)).join('');

    // Workshops teaser (next 3)
    const upcoming = [...D.workshops].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
    $('#workshops-teaser').innerHTML = upcoming.map(w => workshopTeaserHtml(w)).join('');

    // Testimonials
    $('#testimonials').innerHTML = D.testimonials.map(t => `
      <div class="testimonial-card">
        <div class="testimonial-stars">${'\u2605'.repeat(t.rating)}</div>
        <p class="testimonial-quote">\u201C${escHtml(t.quote)}\u201D</p>
        <div class="testimonial-author">${escHtml(t.name)}</div>
        ${t.product ? `<div class="testimonial-product">Purchased: ${escHtml(t.product)}</div>` : ''}
      </div>
    `).join('');
  }

  function renderCollectionTabs() {
    $('#collection-tabs').innerHTML = D.collections.map(c => `
      <button class="collection-tab ${c.id === activeCollection ? 'active' : ''}" data-collection="${c.id}">${escHtml(c.name)}</button>
    `).join('');
  }

  function renderCollectionProducts() {
    const col = D.collections.find(c => c.id === activeCollection);
    if (!col) return;
    const prods = col.productIds.map(id => D.products.find(p => p.id === id)).filter(Boolean);
    $('#collection-products').innerHTML = prods.map(p => productCardHtml(p)).join('');
  }

  /* ─── Shop ─── */
  function renderShop(category) {
    shopCategory = category || null;

    // Build category filters
    $('#filter-category').innerHTML = D.categories.map(c => `
      <label class="filter-option">
        <input type="checkbox" value="${c.id}" ${shopCategory === c.id ? 'checked' : ''}>
        ${escHtml(c.name)}
        <span class="count">${c.count}</span>
      </label>
    `).join('');

    applyShopFilters();
  }

  function applyShopFilters() {
    const sort = $('#shop-sort-select').value;

    // Category filters
    const checkedCats = $$('#filter-category input:checked').map(i => i.value);
    // If a category was set via URL, include it
    const cats = checkedCats.length > 0 ? checkedCats : null;

    // Difficulty (4th child: filter-header=1, category=2, light=3, difficulty=4)
    const diffs = $$('#filter-sidebar .filter-group:nth-child(4) input:checked').map(i => i.value);
    // Pet safe (5th child)
    const petSafe = $$('#filter-sidebar .filter-group:nth-child(5) input:checked').length > 0;
    // Price
    const pmin = parseFloat($('#price-min').value) || 0;
    const pmax = parseFloat($('#price-max').value) || Infinity;

    let filtered = D.products.filter(p => {
      if (cats && !cats.includes(p.category)) return false;
      if (diffs.length > 0 && p.care && !diffs.includes(p.care.difficulty)) return false;
      if (petSafe && p.care && !p.care.petSafe) return false;
      const price = p.salePrice || p.price;
      if (price < pmin || price > pmax) return false;
      return true;
    });

    // Sort
    switch (sort) {
      case 'price-low': filtered.sort((a, b) => (a.salePrice || a.price) - (b.salePrice || b.price)); break;
      case 'price-high': filtered.sort((a, b) => (b.salePrice || b.price) - (a.salePrice || a.price)); break;
      case 'rating': filtered.sort((a, b) => b.rating - a.rating); break;
      case 'name': filtered.sort((a, b) => a.name.localeCompare(b.name)); break;
      default: break; // featured = default order
    }

    $('#shop-results').textContent = `${filtered.length} product${filtered.length !== 1 ? 's' : ''}`;
    const grid = $('#shop-grid');
    const empty = $('#shop-empty');

    if (filtered.length === 0) {
      grid.style.display = 'none';
      empty.style.display = 'block';
    } else {
      grid.style.display = '';
      empty.style.display = 'none';
      grid.innerHTML = filtered.map(p => productCardHtml(p)).join('');
    }
  }

  /* ─── Product Detail ─── */
  function renderProduct(slug) {
    const p = D.products.find(pr => pr.slug === slug);
    if (!p) {
      $('#product-detail').innerHTML = '<div class="empty-state"><h3>Product not found</h3></div>';
      return;
    }

    $('#product-breadcrumb').textContent = p.name;

    const priceHtml = p.salePrice
      ? `<span class="price price-sale" style="font-size:1.6rem;">${formatPrice(p.salePrice)}</span><span class="price-original" style="font-size:1.1rem;">${formatPrice(p.price)}</span>`
      : `<span class="price" style="font-size:1.6rem;">${formatPrice(p.price)}</span>`;

    const careHtml = p.care ? `
      <div class="care-grid">
        <div class="care-item"><div class="care-item-icon">\u2600\uFE0F</div><div class="care-item-label">Light</div><div class="care-item-value">${escHtml(p.care.light)}</div></div>
        <div class="care-item"><div class="care-item-icon">\u{1F4A7}</div><div class="care-item-label">Water</div><div class="care-item-value">${escHtml(p.care.water)}</div></div>
        <div class="care-item"><div class="care-item-icon">\u{1F4A8}</div><div class="care-item-label">Humidity</div><div class="care-item-value">${escHtml(p.care.humidity)}</div></div>
        <div class="care-item"><div class="care-item-icon">\u{1F321}\uFE0F</div><div class="care-item-label">Temp</div><div class="care-item-value">${escHtml(p.care.temp)}</div></div>
        <div class="care-item"><div class="care-item-icon">${p.care.petSafe ? '\u2705' : '\u26A0\uFE0F'}</div><div class="care-item-label">Pet Safe</div><div class="care-item-value">${p.care.petSafe ? 'Yes' : 'No'}</div></div>
        <div class="care-item"><div class="care-item-icon">\u{1F331}</div><div class="care-item-label">Difficulty</div><div class="care-item-value">${escHtml(p.care.difficulty)}</div></div>
      </div>` : '';

    const crossSells = p.pairsWellWith.map(id => D.products.find(pr => pr.id === id)).filter(Boolean);
    const crossHtml = crossSells.length > 0 ? `
      <div class="cross-sells">
        <h3>Pairs Well With</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:var(--sp-4);">
          ${crossSells.map(c => productCardHtml(c)).join('')}
        </div>
      </div>` : '';

    // Mock reviews
    const reviews = [
      { author: 'PlantMom88', date: 'Feb 15, 2026', rating: 5, text: 'Arrived in perfect condition and is already putting out new growth! Very happy with the size.' },
      { author: 'GardenNewbie', date: 'Feb 2, 2026', rating: 5, text: 'My first plant from Flower Pot and it\u2019s thriving. The care card that came with it is super helpful.' },
      { author: 'UrbanJungle', date: 'Jan 20, 2026', rating: 4, text: 'Beautiful plant. Took a couple of weeks to adjust to my lighting but now it\u2019s doing great.' },
    ];

    $('#product-detail').innerHTML = `
      <div class="product-gallery">
        <div class="product-main-image" style="background:${p.image.gradient};font-size:7rem;">${p.image.emoji}</div>
        <div class="product-thumbnails">
          <div class="product-thumb active" style="background:${p.image.gradient};">${p.image.emoji}</div>
          <div class="product-thumb" style="background:var(--green-light);">\u{1FAB4}</div>
          <div class="product-thumb" style="background:var(--parchment);">\u{1F4E6}</div>
        </div>
      </div>
      <div class="product-info">
        <h1>${escHtml(p.name)}</h1>
        <div class="rating" style="font-size:1rem;">
          <span class="rating-stars">${stars(p.rating)}</span>
          <span class="rating-count">${p.rating} (${p.reviewCount} reviews)</span>
        </div>
        <div style="margin:var(--sp-4) 0;">${priceHtml}</div>
        <p style="color:var(--text-secondary);line-height:1.8;margin-bottom:var(--sp-6);">${escHtml(p.description)}</p>

        ${p.badges.map(b => `<span class="badge badge-${b}" style="margin-right:var(--sp-2);">${b === 'low-stock' ? 'Low Stock' : b.charAt(0).toUpperCase() + b.slice(1)}</span>`).join('')}

        ${p.sizes.length > 1 ? `
          <div class="product-variants" style="margin-top:var(--sp-5);">
            <div class="variant-label">Size</div>
            <div class="variant-options">
              ${p.sizes.map((s, i) => `<button class="variant-btn ${i === 0 ? 'active' : ''}" data-size="${escHtml(s.label)}" data-price="${s.price}">${escHtml(s.label)} \u2014 ${formatPrice(s.price)}</button>`).join('')}
            </div>
          </div>` : ''}

        ${p.potStyles.length > 0 ? `
          <div class="product-variants">
            <div class="variant-label">Pot Style</div>
            <div class="variant-options">
              ${p.potStyles.map((s, i) => `<button class="variant-btn ${i === 0 ? 'active' : ''}">${escHtml(s)}</button>`).join('')}
            </div>
          </div>` : ''}

        <div class="stock-indicator">
          <span class="stock-dot ${p.badges.includes('low-stock') ? 'low-stock' : 'in-stock'}"></span>
          <span>${p.badges.includes('low-stock') ? 'Low stock \u2014 order soon' : 'In stock \u2014 ships in 1\u20132 days'}</span>
        </div>

        <div style="display:flex;align-items:center;gap:var(--sp-4);margin-bottom:var(--sp-6);">
          <div class="qty-stepper">
            <button class="qty-dec" aria-label="Decrease">&minus;</button>
            <input type="number" class="qty-input" value="1" min="1" max="10" aria-label="Quantity">
            <button class="qty-inc" aria-label="Increase">&plus;</button>
          </div>
        </div>

        <div class="product-actions">
          <button class="btn btn-primary btn-lg" id="product-add-to-cart" data-product-id="${p.id}">\u{1F6D2} Add to Cart</button>
          <button class="btn btn-secondary btn-lg wishlist-btn" aria-label="Save to wishlist">&hearts;</button>
        </div>

        <!-- Tabs -->
        <div class="product-tabs">
          <div class="tab-nav">
            <button class="tab-btn active" data-tab="details">Details</button>
            <button class="tab-btn" data-tab="care">Care Guide</button>
            <button class="tab-btn" data-tab="shipping">Shipping</button>
            <button class="tab-btn" data-tab="reviews">Reviews (${p.reviewCount})</button>
          </div>
          <div class="tab-panel active" id="tab-details">
            <p style="color:var(--text-secondary);line-height:1.8;">${escHtml(p.description)}</p>
            <div style="margin-top:var(--sp-4);">
              ${p.tags.map(t => `<span class="chip" style="margin-right:var(--sp-1);">${escHtml(t)}</span>`).join('')}
            </div>
          </div>
          <div class="tab-panel" id="tab-care">
            ${careHtml || '<p style="color:var(--text-muted);">No specific care instructions for this product.</p>'}
            <div style="margin-top:var(--sp-4);">
              <button class="btn btn-secondary btn-sm">\u{1F4E5} Download Care Card (PDF)</button>
            </div>
          </div>
          <div class="tab-panel" id="tab-shipping">
            <div class="accordion-item open">
              <button class="accordion-trigger">Shipping <span class="icon">\u25BC</span></button>
              <div class="accordion-content"><p>Free local delivery in Portland on orders over $75. Nationwide shipping via USPS Priority Mail, typically 2\u20135 business days. Plants are carefully packaged with custom inserts.</p></div>
            </div>
            <div class="accordion-item">
              <button class="accordion-trigger">Returns <span class="icon">\u25BC</span></button>
              <div class="accordion-content"><p>We accept returns within 14 days with a receipt. Plants must be in original condition. If your plant arrives damaged, contact us within 48 hours for a replacement.</p></div>
            </div>
          </div>
          <div class="tab-panel" id="tab-reviews">
            ${reviews.map(r => `
              <div class="review-item">
                <div class="review-header">
                  <div><span class="review-author">${escHtml(r.author)}</span> <span class="rating-stars" style="font-size:0.85rem;">${stars(r.rating)}</span></div>
                  <span class="review-date">${r.date}</span>
                </div>
                <p class="review-text">${escHtml(r.text)}</p>
              </div>
            `).join('')}
          </div>
        </div>

        ${crossHtml}
      </div>
    `;

    // Bind variant buttons
    $$('.variant-options', $('#product-detail')).forEach(group => {
      group.addEventListener('click', (e) => {
        const btn = e.target.closest('.variant-btn');
        if (!btn) return;
        $$('.variant-btn', group).forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Bind qty stepper
    bindQtyStepper($('#product-detail'));

    // Bind add to cart
    $('#product-add-to-cart').addEventListener('click', () => {
      const sizeBtn = $('.variant-options .variant-btn.active[data-size]', $('#product-detail'));
      const size = sizeBtn ? sizeBtn.dataset.size : p.sizes[0].label;
      const qty = parseInt($('.qty-input', $('#product-detail')).value) || 1;
      addToCart(p.id, size, qty);
    });

    // Bind tabs
    $$('.tab-btn', $('#product-detail')).forEach(btn => {
      btn.addEventListener('click', () => {
        $$('.tab-btn', $('#product-detail')).forEach(b => b.classList.remove('active'));
        $$('.tab-panel', $('#product-detail')).forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        $(`#tab-${btn.dataset.tab}`).classList.add('active');
      });
    });

    // Bind accordions
    bindAccordions($('#product-detail'));

    // Thumbnail clicks
    $$('.product-thumb', $('#product-detail')).forEach(t => {
      t.addEventListener('click', () => {
        $$('.product-thumb', $('#product-detail')).forEach(th => th.classList.remove('active'));
        t.classList.add('active');
      });
    });
  }

  /* ─── Plant Care Library ─── */
  let activeCareTag = 'All';

  function renderCare() {
    const tags = ['All', ...new Set(D.articles.map(a => a.category))];
    $('#care-tags').innerHTML = tags.map(t =>
      `<button class="care-tag ${t === activeCareTag ? 'active' : ''}" data-care-tag="${escHtml(t)}">${escHtml(t)}</button>`
    ).join('');
    applyCareFilters();
  }

  function applyCareFilters() {
    const search = ($('#care-search').value || '').toLowerCase();
    let filtered = D.articles;

    if (activeCareTag !== 'All') {
      filtered = filtered.filter(a => a.category === activeCareTag);
    }

    if (search) {
      filtered = filtered.filter(a =>
        a.title.toLowerCase().includes(search) ||
        a.summary.toLowerCase().includes(search) ||
        a.tags.some(t => t.includes(search))
      );
    }

    const grid = $('#care-grid');
    const empty = $('#care-empty');

    if (filtered.length === 0) {
      grid.style.display = 'none';
      empty.style.display = 'block';
    } else {
      grid.style.display = '';
      empty.style.display = 'none';
      grid.innerHTML = filtered.map(a => articleCardHtml(a)).join('');
    }
  }

  /* ─── Article Detail ─── */
  function renderArticle(slug) {
    const a = D.articles.find(ar => ar.slug === slug);
    if (!a) {
      $('#article-detail').innerHTML = '<div class="empty-state"><h3>Article not found</h3></div>';
      return;
    }

    // Generate some body content for the article
    const bodyContent = generateArticleContent(a);

    $('#article-detail').innerHTML = `
      <nav aria-label="Breadcrumb" style="margin-bottom:var(--sp-4);font-size:0.85rem;color:var(--text-muted);">
        <a href="#/care" data-link>Plant Care</a> <span style="margin:0 var(--sp-2);">/</span> <span>${escHtml(a.title)}</span>
      </nav>
      <div class="article-detail-header">
        <div class="article-meta" style="font-size:0.9rem;margin-bottom:var(--sp-3);">
          <span class="chip chip-difficulty">${escHtml(a.difficulty)}</span>
          <span class="dot"></span>
          <span>${a.readingTime} min read</span>
          <span class="dot"></span>
          <span>${formatDate(a.publishDate)}</span>
        </div>
        <h1>${escHtml(a.title)}</h1>
      </div>
      <div class="article-detail-image" style="background:${a.image.gradient};">${a.image.emoji}</div>

      <div class="seasonal-note">
        <span class="seasonal-note-icon">\u{1F4C5}</span>
        <div><strong>Seasonal Tip:</strong> ${escHtml(a.seasonalTip)}</div>
      </div>

      <div class="article-toc">
        <h4>Table of Contents</h4>
        <ul>
          <li><a href="javascript:void(0)">Introduction</a></li>
          <li><a href="javascript:void(0)">Getting Started</a></li>
          <li><a href="javascript:void(0)">Step-by-Step Guide</a></li>
          <li><a href="javascript:void(0)">Pro Tips</a></li>
          <li><a href="javascript:void(0)">Common Mistakes</a></li>
        </ul>
      </div>

      <div class="article-body">
        ${bodyContent}
      </div>

      <div style="text-align:center;margin-top:var(--sp-8);">
        <a href="#/care" class="btn btn-secondary" data-link>\u2190 Back to Plant Care Library</a>
      </div>
    `;
  }

  function generateArticleContent(a) {
    return `
      <h2>Introduction</h2>
      <p>${escHtml(a.summary)} Whether you're a seasoned gardener or just getting started, this guide will walk you through everything you need to know.</p>

      <h2>Getting Started</h2>
      <p>Before you begin, gather your supplies. You'll want clean tools, fresh soil, and a workspace where a little mess is welcome. Good preparation makes the whole process smoother and more enjoyable.</p>

      <div class="article-callout tip">
        <div class="article-callout-title">\u{1F4A1} Pro Tip</div>
        <p>The best time to work with your plants is in the morning when they're fully hydrated from overnight. Avoid working during the hottest part of the day.</p>
      </div>

      <h2>Step-by-Step Guide</h2>
      <ol>
        <li><strong>Assess your current situation.</strong> Look at what you have and identify what needs to change. Healthy roots? Good drainage? Take stock before making moves.</li>
        <li><strong>Prepare your materials.</strong> Lay everything out so you can work efficiently. Having to stop mid-process to find a tool is a recipe for plant stress.</li>
        <li><strong>Make your changes carefully.</strong> Plants are more resilient than you think, but gentle handling always helps. Work slowly and pay attention to what you see.</li>
        <li><strong>Water and settle.</strong> After any change, give your plant a good drink and place it in appropriate light. The first week is recovery time.</li>
      </ol>

      <div class="article-callout warning">
        <div class="article-callout-title">\u26A0\uFE0F Common Mistake</div>
        <p>Don't fertilize immediately after repotting or major changes. Wait 2\u20134 weeks for roots to recover before adding nutrients. Fresh potting mix has enough to start.</p>
      </div>

      <h2>Pro Tips</h2>
      <ul>
        <li>Keep a plant journal to track what works and what doesn't across seasons.</li>
        <li>When in doubt, underwater rather than overwater. Most plants recover from drought faster than from root rot.</li>
        <li>Group plants with similar needs together \u2014 it makes care routines simpler and creates beneficial humidity microclimates.</li>
      </ul>

      <h2>Common Mistakes</h2>
      <p>The most common issues we see at Flower Pot come down to three things: too much water, too little light, and moving plants around too often. Pick a good spot, establish a routine, and resist the urge to fuss. Your plants will thank you with steady, healthy growth.</p>

      <p>Have questions? Swing by the shop for a free consultation with Tom, or check out our related guides below.</p>
    `;
  }

  /* ─── Workshops ─── */
  function renderWorkshops() {
    const sorted = [...D.workshops].sort((a, b) => a.date.localeCompare(b.date));
    $('#workshops-list').innerHTML = sorted.map(w => {
      const seatsClass = w.seatsLeft <= 3 ? 'low' : '';
      return `
        <div class="workshop-full-card">
          <div class="workshop-full-image" style="background:${w.image.gradient};">${w.image.emoji}</div>
          <div class="workshop-full-body">
            <div class="workshop-meta">
              <span class="date-pill">\u{1F4C5} ${formatDate(w.date)}</span>
              <span class="chip">${escHtml(w.time)} \u00B7 ${escHtml(w.duration)}</span>
              <span class="chip chip-difficulty">${escHtml(w.difficulty)}</span>
            </div>
            <h3>${escHtml(w.title)}</h3>
            <p>${escHtml(w.description)}</p>
            <div style="margin-top:var(--sp-3);">
              <strong style="font-size:0.85rem;">What you'll learn:</strong>
              <ul class="workshop-bullets">
                ${w.whatYoullLearn.map(item => `<li>${escHtml(item)}</li>`).join('')}
              </ul>
            </div>
            <div class="workshop-instructor">\u{1F9D1}\u200D\u{1F3EB} ${escHtml(w.instructor)} \u2014 ${escHtml(w.instructorBio)}</div>
          </div>
          <div class="workshop-full-aside">
            <div class="workshop-price">${formatPrice(w.price)}</div>
            <div class="seats-left ${seatsClass}">${w.seatsLeft} of ${w.seatsTotal} seats left</div>
            <button class="btn btn-primary" style="width:100%;margin-top:var(--sp-3);" data-book-workshop="${w.id}">Book Now</button>
            <a href="javascript:void(0)" class="gift-workshop">\u{1F381} Gift this workshop</a>
          </div>
        </div>
      `;
    }).join('');
  }

  /* ─── About ─── */
  function renderAbout() {
    // Timeline
    $('#timeline').innerHTML = D.timeline.map(t => `
      <div class="timeline-item">
        <div class="timeline-dot"></div>
        <div class="timeline-year">${t.year}</div>
        <div class="timeline-text">${escHtml(t.text)}</div>
      </div>
    `).join('');

    // Team
    $('#team-grid').innerHTML = D.team.map(t => `
      <div class="team-card">
        <div class="team-avatar" style="background:${t.image.gradient};">${t.image.emoji}</div>
        <h3>${escHtml(t.name)}</h3>
        <div class="role">${escHtml(t.role)}</div>
        <p>${escHtml(t.bio)}</p>
      </div>
    `).join('');

    // Values
    $('#values-grid').innerHTML = D.values.map(v => `
      <div class="value-card">
        <div class="value-icon">${v.icon}</div>
        <div>
          <h4>${escHtml(v.title)}</h4>
          <p>${escHtml(v.desc)}</p>
        </div>
      </div>
    `).join('');

    // Visit
    $('#visit-address').textContent = D.site.address;
    $('#visit-hours').innerHTML = `
      <div class="footer-hours">
        <div>${D.site.hours.weekday}</div>
        <div>${D.site.hours.saturday}</div>
        <div>${D.site.hours.sunday}</div>
      </div>
    `;
  }

  /* ─── Contact ─── */
  function renderContact() {
    // Info cards
    $('#contact-info-cards').innerHTML = `
      <div class="contact-info-card"><div class="icon">\u{1F4DE}</div><h4>Phone</h4><p>${D.site.phone}</p></div>
      <div class="contact-info-card"><div class="icon">\u{1F4E7}</div><h4>Email</h4><p>${D.site.email}</p></div>
      <div class="contact-info-card"><div class="icon">\u{1F4CD}</div><h4>Address</h4><p>${D.site.address}</p></div>
      <div class="contact-info-card"><div class="icon">\u{1F552}</div><h4>Hours</h4><p>${D.site.hours.weekday}</p></div>
    `;

    // FAQs
    $('#contact-faqs').innerHTML = D.faqs.map(f => `
      <div class="accordion-item">
        <button class="accordion-trigger">${escHtml(f.question)} <span class="icon">\u25BC</span></button>
        <div class="accordion-content"><p>${escHtml(f.answer)}</p></div>
      </div>
    `).join('');

    bindAccordions($('#contact-faqs'));
  }

  /* ─── Footer ─── */
  function renderFooter() {
    $('#footer-address').innerHTML = `${D.site.address}<br>${D.site.phone}<br>${D.site.email}`;
    $('#footer-hours').innerHTML = `
      <div>${D.site.hours.weekday}</div>
      <div>${D.site.hours.saturday}</div>
      <div>${D.site.hours.sunday}</div>
    `;
    $('#footer-wisdom').textContent = D.site.gardenWisdom;
  }

  /* ═══════════════════════════════
     ROUTER
     ═══════════════════════════════ */
  function route() {
    const hash = location.hash.slice(1) || '/';
    const parts = hash.split('/').filter(Boolean);
    const page = parts[0] || 'home';
    const param = parts[1] || null;

    // Hide all pages
    $$('.page').forEach(p => p.classList.remove('active'));

    // Update nav
    $$('.nav-link').forEach(l => {
      l.classList.remove('active');
      const href = (l.getAttribute('href') || '').replace('#/', '');
      if (href === hash.slice(1) || (page === 'home' && (href === '' || href === '/'))) {
        l.classList.add('active');
      }
    });

    // Scroll to top
    window.scrollTo(0, 0);

    switch (page) {
      case 'home':
      case '':
        $('#page-home').classList.add('active');
        renderHome();
        break;

      case 'shop':
        $('#page-shop').classList.add('active');
        renderShop(param);
        break;

      case 'product':
        $('#page-product').classList.add('active');
        renderProduct(param);
        break;

      case 'care':
        if (param) {
          $('#page-article').classList.add('active');
          renderArticle(param);
        } else {
          $('#page-care').classList.add('active');
          renderCare();
        }
        break;

      case 'workshops':
        $('#page-workshops').classList.add('active');
        renderWorkshops();
        break;

      case 'about':
        $('#page-about').classList.add('active');
        renderAbout();
        break;

      case 'contact':
        $('#page-contact').classList.add('active');
        renderContact();
        break;

      case 'design-system':
        $('#page-design-system').classList.add('active');
        break;

      default:
        $('#page-home').classList.add('active');
        renderHome();
    }
  }

  /* ═══════════════════════════════
     UTILITY BINDERS
     ═══════════════════════════════ */
  function bindQtyStepper(ctx) {
    const dec = $('.qty-dec', ctx);
    const inc = $('.qty-inc', ctx);
    const inp = $('.qty-input', ctx);
    if (!dec || !inc || !inp) return;

    dec.addEventListener('click', () => {
      const v = parseInt(inp.value) || 1;
      inp.value = Math.max(1, v - 1);
    });
    inc.addEventListener('click', () => {
      const v = parseInt(inp.value) || 1;
      inp.value = Math.min(10, v + 1);
    });
  }

  function bindAccordions(ctx) {
    $$('.accordion-trigger', ctx).forEach(trigger => {
      trigger.addEventListener('click', () => {
        const item = trigger.closest('.accordion-item');
        item.classList.toggle('open');
      });
    });
  }

  /* ═══════════════════════════════
     SEARCH
     ═══════════════════════════════ */
  function setupSearch() {
    const input = $('#search-input');
    const suggestions = $('#search-suggestions');
    if (!input) return;

    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      if (q.length < 2) {
        suggestions.classList.remove('open');
        return;
      }

      const matchedProducts = D.products.filter(p => p.name.toLowerCase().includes(q)).slice(0, 4);
      const matchedArticles = D.articles.filter(a => a.title.toLowerCase().includes(q)).slice(0, 3);
      const matchedCategories = D.categories.filter(c => c.name.toLowerCase().includes(q));

      if (matchedProducts.length === 0 && matchedArticles.length === 0 && matchedCategories.length === 0) {
        suggestions.classList.remove('open');
        return;
      }

      let html = '';

      if (matchedProducts.length > 0) {
        html += `<div class="search-suggestion-group">
          <div class="search-suggestion-label">Products</div>
          ${matchedProducts.map(p => `
            <a href="#/product/${p.slug}" class="search-suggestion-item" data-link>
              <span>${p.image.emoji}</span>
              <span>${escHtml(p.name)}</span>
              <span style="margin-left:auto;color:var(--text-muted);font-size:0.85rem;">${formatPrice(p.salePrice || p.price)}</span>
            </a>
          `).join('')}
        </div>`;
      }

      if (matchedArticles.length > 0) {
        html += `<div class="search-suggestion-group">
          <div class="search-suggestion-label">Articles</div>
          ${matchedArticles.map(a => `
            <a href="#/care/${a.slug}" class="search-suggestion-item" data-link>
              <span>${a.image.emoji}</span>
              <span>${escHtml(a.title)}</span>
            </a>
          `).join('')}
        </div>`;
      }

      if (matchedCategories.length > 0) {
        html += `<div class="search-suggestion-group">
          <div class="search-suggestion-label">Categories</div>
          ${matchedCategories.map(c => `
            <a href="#/shop/${c.id}" class="search-suggestion-item" data-link>
              <span>${c.icon}</span>
              <span>${escHtml(c.name)}</span>
            </a>
          `).join('')}
        </div>`;
      }

      suggestions.innerHTML = html;
      suggestions.classList.add('open');
    });

    input.addEventListener('blur', () => {
      setTimeout(() => suggestions.classList.remove('open'), 200);
    });

    input.addEventListener('focus', () => {
      if (input.value.trim().length >= 2) {
        input.dispatchEvent(new Event('input'));
      }
    });
  }

  /* ═══════════════════════════════
     QUICK VIEW MODAL
     ═══════════════════════════════ */
  function openQuickView(productId) {
    const p = D.products.find(pr => pr.id === productId);
    if (!p) return;

    $('#qv-title').textContent = p.name;

    const priceHtml = p.salePrice
      ? `<span class="price price-sale">${formatPrice(p.salePrice)}</span><span class="price-original">${formatPrice(p.price)}</span>`
      : `<span class="price">${formatPrice(p.price)}</span>`;

    const careChips = p.care ? `
      <div style="display:flex;flex-wrap:wrap;gap:var(--sp-2);margin:var(--sp-4) 0;">
        <span class="chip chip-light">\u2600\uFE0F ${escHtml(p.care.light)}</span>
        <span class="chip chip-water">\u{1F4A7} ${escHtml(p.care.water)}</span>
        <span class="chip chip-difficulty">\u{1F331} ${escHtml(p.care.difficulty)}</span>
        <span class="chip chip-pet">${p.care.petSafe ? '\u2705 Pet-safe' : '\u26A0\uFE0F Not pet-safe'}</span>
      </div>` : '';

    $('#qv-body').innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--sp-6);">
        <div class="product-main-image" style="background:${p.image.gradient};font-size:4rem;aspect-ratio:1;border-radius:var(--radius-lg);">${p.image.emoji}</div>
        <div>
          <div class="rating" style="margin-bottom:var(--sp-3);">
            <span class="rating-stars">${stars(p.rating)}</span>
            <span class="rating-count">(${p.reviewCount})</span>
          </div>
          <div style="margin-bottom:var(--sp-3);">${priceHtml}</div>
          <p style="color:var(--text-secondary);font-size:0.9rem;line-height:1.7;margin-bottom:var(--sp-3);">${escHtml(p.shortDesc)}</p>
          ${careChips}
          ${p.sizes.length > 1 ? `
            <div class="variant-options" style="margin-bottom:var(--sp-4);">
              ${p.sizes.map((s, i) => `<button class="variant-btn ${i === 0 ? 'active' : ''}" data-size="${escHtml(s.label)}">${escHtml(s.label)}</button>`).join('')}
            </div>` : ''}
        </div>
      </div>
    `;

    $('#qv-footer').innerHTML = `
      <a href="#/product/${p.slug}" class="btn btn-ghost" data-link>View Full Details</a>
      <button class="btn btn-primary" id="qv-add-to-cart">\u{1F6D2} Add to Cart</button>
    `;

    // Bind variant buttons in QV
    $$('.variant-btn', $('#qv-body')).forEach(btn => {
      btn.addEventListener('click', () => {
        $$('.variant-btn', $('#qv-body')).forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    $('#qv-add-to-cart').addEventListener('click', () => {
      const sizeBtn = $('.variant-btn.active[data-size]', $('#qv-body'));
      addToCart(p.id, sizeBtn ? sizeBtn.dataset.size : null);
      closeOverlay('quick-view-overlay');
    });

    // Close link navigates away
    $$('[data-link]', $('#quick-view-modal')).forEach(l => {
      l.addEventListener('click', () => closeOverlay('quick-view-overlay'));
    });

    openOverlay('quick-view-overlay');
  }

  /* ─── Booking Modal ─── */
  function openBooking(workshopId) {
    const w = D.workshops.find(ws => ws.id === workshopId);
    if (!w) return;

    const seatsClass = w.seatsLeft <= 3 ? 'low' : '';
    $('#booking-body').innerHTML = `
      <div style="margin-bottom:var(--sp-6);">
        <h2 style="margin-bottom:var(--sp-2);">${escHtml(w.title)}</h2>
        <div class="workshop-meta" style="margin-bottom:var(--sp-3);">
          <span class="date-pill">\u{1F4C5} ${formatDate(w.date)}</span>
          <span class="chip">${escHtml(w.time)} \u00B7 ${escHtml(w.duration)}</span>
        </div>
        <p style="color:var(--text-secondary);">${escHtml(w.description)}</p>
      </div>
      <div class="form-group">
        <label class="form-label">Number of Attendees</label>
        <div class="qty-stepper">
          <button class="qty-dec" aria-label="Decrease">&minus;</button>
          <input type="number" class="qty-input" value="1" min="1" max="${w.seatsLeft}" aria-label="Attendees">
          <button class="qty-inc" aria-label="Increase">&plus;</button>
        </div>
        <div class="form-hint seats-left ${seatsClass}" style="margin-top:var(--sp-2);">${w.seatsLeft} seats remaining</div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin:var(--sp-6) 0 var(--sp-4);">
        <span style="font-size:0.9rem;color:var(--text-muted);">Total</span>
        <span class="price" id="booking-total">${formatPrice(w.price)}</span>
      </div>
      <button class="btn btn-primary btn-lg" style="width:100%;" id="booking-confirm">Confirm Booking</button>
    `;

    bindQtyStepper($('#booking-body'));

    // Update total when qty changes
    const qtyInput = $('.qty-input', $('#booking-body'));
    const updateTotal = () => {
      const qty = parseInt(qtyInput.value) || 1;
      $('#booking-total').textContent = formatPrice(w.price * qty);
    };
    qtyInput.addEventListener('change', updateTotal);
    $('.qty-dec', $('#booking-body')).addEventListener('click', () => setTimeout(updateTotal, 10));
    $('.qty-inc', $('#booking-body')).addEventListener('click', () => setTimeout(updateTotal, 10));

    $('#booking-confirm').addEventListener('click', () => {
      closeOverlay('booking-overlay');
      toast(`Booked: ${w.title} \u2014 ${formatDate(w.date)}`, 'success');
    });

    openOverlay('booking-overlay');
  }

  /* ═══════════════════════════════
     EVENT SETUP
     ═══════════════════════════════ */
  function setupEvents() {
    // Sticky header
    window.addEventListener('scroll', () => {
      $('#header').classList.toggle('scrolled', window.scrollY > 10);
    });

    // Cart toggle
    $('#cart-toggle').addEventListener('click', () => {
      openOverlay('cart-overlay', 'cart-drawer');
    });
    $('#cart-close').addEventListener('click', () => {
      closeOverlay('cart-overlay', 'cart-drawer');
    });
    $('#cart-overlay').addEventListener('click', () => {
      closeOverlay('cart-overlay', 'cart-drawer');
    });

    // Quick view close
    $('#qv-close').addEventListener('click', () => closeOverlay('quick-view-overlay'));
    $('#quick-view-overlay').addEventListener('click', (e) => {
      if (e.target === $('#quick-view-overlay')) closeOverlay('quick-view-overlay');
    });

    // Booking close
    $('#booking-close').addEventListener('click', () => closeOverlay('booking-overlay'));
    $('#booking-overlay').addEventListener('click', (e) => {
      if (e.target === $('#booking-overlay')) closeOverlay('booking-overlay');
    });

    // Mobile menu
    $('#mobile-menu-toggle').addEventListener('click', () => {
      $('#mobile-nav').classList.add('open');
      $('#mobile-overlay').classList.add('open');
      document.body.style.overflow = 'hidden';
    });

    const closeMobile = () => {
      $('#mobile-nav').classList.remove('open');
      $('#mobile-overlay').classList.remove('open');
      document.body.style.overflow = '';
    };

    $('#mobile-nav-close').addEventListener('click', closeMobile);
    $('#mobile-overlay').addEventListener('click', closeMobile);
    $$('[data-mobile-link]').forEach(l => l.addEventListener('click', closeMobile));

    // Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeOverlay('cart-overlay', 'cart-drawer');
        closeOverlay('quick-view-overlay');
        closeOverlay('booking-overlay');
        closeMobile();
      }
    });

    // Delegated click events
    document.addEventListener('click', (e) => {
      // Add to cart (card button)
      const addBtn = e.target.closest('[data-add-to-cart]');
      if (addBtn) {
        e.preventDefault();
        addToCart(parseInt(addBtn.dataset.addToCart));
        return;
      }

      // Quick view
      const qvBtn = e.target.closest('[data-quick-view]');
      if (qvBtn) {
        e.preventDefault();
        openQuickView(parseInt(qvBtn.dataset.quickView));
        return;
      }

      // Wishlist
      const wlBtn = e.target.closest('[data-wishlist]');
      if (wlBtn) {
        e.preventDefault();
        toast('Saved to wishlist', 'info');
        return;
      }

      // Book workshop
      const bookBtn = e.target.closest('[data-book-workshop]');
      if (bookBtn) {
        e.preventDefault();
        openBooking(parseInt(bookBtn.dataset.bookWorkshop));
        return;
      }

      // Collection tabs
      const colTab = e.target.closest('[data-collection]');
      if (colTab) {
        activeCollection = colTab.dataset.collection;
        renderCollectionTabs();
        renderCollectionProducts();
        return;
      }

      // Care tags
      const careTag = e.target.closest('[data-care-tag]');
      if (careTag) {
        activeCareTag = careTag.dataset.careTag;
        $$('.care-tag').forEach(t => t.classList.toggle('active', t.dataset.careTag === activeCareTag));
        applyCareFilters();
        return;
      }

      // Workshop view toggle
      const viewBtn = e.target.closest('[data-view]');
      if (viewBtn) {
        $$('.workshop-toggle .collection-tab').forEach(b => b.classList.remove('active'));
        viewBtn.classList.add('active');
        if (viewBtn.dataset.view === 'calendar') {
          toast('Calendar view coming soon!', 'info');
        }
        return;
      }
    });

    // Carousel
    const carousel = $('#best-sellers-carousel');
    if (carousel) {
      $('#carousel-prev').addEventListener('click', () => {
        carousel.scrollBy({ left: -300, behavior: 'smooth' });
      });
      $('#carousel-next').addEventListener('click', () => {
        carousel.scrollBy({ left: 300, behavior: 'smooth' });
      });
    }

    // Shop filters
    const sidebar = $('#filter-sidebar');
    if (sidebar) {
      sidebar.addEventListener('change', () => applyShopFilters());
    }
    $('#shop-sort-select').addEventListener('change', () => applyShopFilters());
    $('#filter-clear').addEventListener('click', clearFilters);
    $('#filter-clear-2').addEventListener('click', clearFilters);

    // Price range
    ['#price-min', '#price-max'].forEach(sel => {
      const el = $(sel);
      if (el) el.addEventListener('input', () => applyShopFilters());
    });

    // Care search
    const careSearch = $('#care-search');
    if (careSearch) {
      careSearch.addEventListener('input', () => applyCareFilters());
    }

    // Newsletter form
    $('#newsletter-form').addEventListener('submit', (e) => {
      e.preventDefault();
      toast('Thanks for subscribing! Check your inbox for a welcome note.', 'success');
      e.target.reset();
    });

    // Contact form
    $('#contact-form').addEventListener('submit', (e) => {
      e.preventDefault();
      let valid = true;

      // Simple validation
      const fields = [
        { id: 'contact-name', error: 'contact-name-error', msg: 'Please enter your name.' },
        { id: 'contact-email', error: 'contact-email-error', msg: 'Please enter a valid email.' },
        { id: 'contact-message', error: 'contact-message-error', msg: 'Please enter a message.' },
      ];

      fields.forEach(f => {
        const el = $(`#${f.id}`);
        const err = $(`#${f.error}`);
        el.classList.remove('error');
        err.textContent = '';
        if (!el.value.trim()) {
          el.classList.add('error');
          err.textContent = f.msg;
          valid = false;
        }
        if (f.id === 'contact-email' && el.value.trim() && !el.value.includes('@')) {
          el.classList.add('error');
          err.textContent = f.msg;
          valid = false;
        }
      });

      if (valid) {
        toast('Message sent! We\'ll get back to you within 24 hours.', 'success');
        e.target.reset();
      } else {
        toast('Please fix the errors above.', 'error');
      }
    });

    // Search setup
    setupSearch();

    // Hash change
    window.addEventListener('hashchange', route);
  }

  function clearFilters() {
    $$('#filter-sidebar input[type="checkbox"]').forEach(c => { c.checked = false; });
    $('#price-min').value = '';
    $('#price-max').value = '';
    shopCategory = null;
    applyShopFilters();
  }

  /* ═══════════════════════════════
     INIT
     ═══════════════════════════════ */
  function init() {
    renderFooter();
    renderCart();
    setupEvents();
    route();
  }

  // Go
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
