/* ============================================================
   shop.js — Farm Fresh Products page (shop.html)
   ------------------------------------------------------------
   Reads PRODUCTS (from products.js, loaded first) and provides:
     - search box + category filters (All / Vegetables / Fruits / Groceries)
     - 24 products at a time with a "Load more" button
     - "Add to cart" with quantity change + remove
     - cart saved in localStorage (survives refresh)
     - "Checkout" hands the items to index.html#inquiry

   The product data is only ever READ, never changed.
   ============================================================ */

(function () {
  'use strict';

  var PAGE_SIZE = 24;                    /* how many cards per click */
  var ENQUIRY_KEY = 'vpnexues_enquiry';  /* saved list (persists) */
  var PENDING_KEY = 'vpnexues_pending';  /* one-shot handoff to index.html */

  /* Memory fallback if localStorage is blocked (e.g. private mode). */
  var memory = { enquiry: [], pending: null };

  document.addEventListener('DOMContentLoaded', function () {
    if (typeof PRODUCTS === 'undefined') {
      /* products.js missing or loaded after shop.js — nothing to render. */
      return;
    }
    setupShop();
  });

  function setupShop() {
    var grid = document.getElementById('productGrid');
    if (!grid) return; /* not on the shop page */

    var searchInput = document.getElementById('shopSearch');
    var filterList = document.getElementById('filterList');
    var results = document.getElementById('shopResults');
    var emptyState = document.getElementById('shopEmpty');
    var loadMoreWrap = document.getElementById('loadMoreWrap');
    var loadMoreBtn = document.getElementById('loadMoreBtn');
    var enquiryList = document.getElementById('enquiryList');
    var enquiryEmpty = document.getElementById('enquiryEmpty');
    var enquiryCount = document.getElementById('enquiryCount');
    var sendBtn = document.getElementById('sendEnquiryBtn');
    var clearBtn = document.getElementById('clearEnquiryBtn');

    var activeFilter = 'All';
    var query = '';
    var visibleCount = PAGE_SIZE; /* target number of cards shown */
    var renderedCount = 0;         /* cards currently in the grid */

    var enquiry = readEnquiry();

    /* ---------------- Filtering + rendering ---------------- */

    function getFiltered() {
      var q = query.trim().toLowerCase();
      return PRODUCTS.filter(function (p) {
        var catOk = activeFilter === 'All' || p.category === activeFilter;
        var text = (p.name + ' ' + p.category + ' ' + p.unit).toLowerCase();
        var qOk = !q || text.indexOf(q) !== -1;
        return catOk && qOk;
      });
    }

    function renderProducts(reset) {
      var list = getFiltered();

      if (reset) {
        grid.innerHTML = '';
        renderedCount = 0;
        visibleCount = Math.min(PAGE_SIZE, list.length);
      }

      var next = list.slice(renderedCount, visibleCount);
      var fresh = [];
      next.forEach(function (p) {
        var card = makeCard(p);
        grid.appendChild(card);
        fresh.push(card);
      });
      renderedCount += next.length;
      animateIn(fresh);

      if (results) {
        results.textContent = list.length
          ? 'Showing ' + Math.min(renderedCount, list.length) + ' of ' + list.length + ' products'
          : '';
      }
      if (emptyState) emptyState.hidden = list.length !== 0;
      if (loadMoreWrap) loadMoreWrap.hidden = renderedCount >= list.length;
    }

    /* Gentle fade-in for freshly added cards (uses the shared .reveal CSS). */
    function animateIn(cards) {
      var maxDelay = 0;
      cards.forEach(function (el, i) {
        var d = Math.min(i, 11) * 0.05;
        maxDelay = Math.max(maxDelay, d);
        el.style.setProperty('--reveal-delay', d + 's');
      });
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          cards.forEach(function (el) { el.classList.add('is-visible'); });
        });
      });
      /* Once the entrance is done, drop the stagger delay so the
         hover lift on the cards responds instantly. */
      window.setTimeout(function () {
        cards.forEach(function (el) { el.style.removeProperty('--reveal-delay'); });
      }, (maxDelay + 0.7) * 1000);
    }

    function makeCard(p) {
      var card = document.createElement('article');
      card.className = 'card product-card shop-card reveal' + (p.inStock ? '' : ' is-out');

      var action = p.inStock
        ? '<div class="card-action" data-id="' + p.id + '">' + cardActionHTML(p) + '</div>'
        : '<button type="button" class="btn btn-primary btn-small add-btn" data-id="' + p.id + '" disabled>Out of stock</button>' +
          '<span class="stock-badge out">Out of stock</span>';

      card.innerHTML =
        '<div class="shop-card-art" aria-hidden="true">' + categoryArt(p.category) + '</div>' +
        '<span class="shop-category">' + esc(p.category) + '</span>' +
        '<h3>' + esc(p.name) + '</h3>' +
        '<p class="shop-unit">Unit: ' + esc(p.unit) + '</p>' +
        '<p class="shop-price">Price on request</p>' +
        '<div class="shop-card-footer">' + action + '</div>';

      return card;
    }

    /* One hand-drawn SVG per category — no emoji, no images. */
    function categoryArt(category) {
      var head = '<svg viewBox="0 0 120 90" xmlns="http://www.w3.org/2000/svg">';

      if (category === 'Vegetables') {
        return head +
          '<rect x="2" y="2" width="116" height="86" rx="14" fill="#EEF6EA"/>' +
          /* leafy greens behind */
          '<path d="M74 60 C74 44 84 36 98 36 C98 52 88 62 74 60 Z" fill="#6FA35D"/>' +
          '<path d="M76 58 C82 52 90 44 96 39" stroke="#3F7A4A" stroke-width="2" fill="none" stroke-linecap="round"/>' +
          /* carrot */
          '<path d="M34 44 C36 40 60 40 62 44 L50 80 C49 82 47 82 46 80 Z" fill="#E89B5A"/>' +
          '<path d="M38 52 H58 M40 62 H55 M43 71 H52" stroke="#D97F3D" stroke-width="2" stroke-linecap="round"/>' +
          /* carrot greens */
          '<path d="M44 40 C40 30 44 22 54 20 C55 30 52 38 47 40 Z" fill="#7FB06F"/>' +
          '<path d="M52 40 C54 30 62 25 70 26 C67 35 60 41 54 41 Z" fill="#5F8F5B"/>' +
          '</svg>';
      }

      if (category === 'Fruits') {
        return head +
          '<rect x="2" y="2" width="116" height="86" rx="14" fill="#F6F1E3"/>' +
          /* apple behind the crate */
          '<circle cx="52" cy="42" r="15" fill="#E86A5A"/>' +
          '<circle cx="68" cy="42" r="15" fill="#E86A5A"/>' +
          '<path d="M60 30 V20" stroke="#8A5A4A" stroke-width="3" stroke-linecap="round"/>' +
          '<path d="M60 24 C64 17 73 17 76 23 C69 28 62 28 60 24 Z" fill="#6FA35D"/>' +
          /* crate in front */
          '<rect x="28" y="54" width="64" height="26" rx="4" fill="#D8C29A"/>' +
          '<path d="M28 64 H92 M60 54 V80" stroke="#B89F72" stroke-width="3"/>' +
          '</svg>';
      }

      /* Groceries: tied grain sack */
      return head +
        '<rect x="2" y="2" width="116" height="86" rx="14" fill="#EEF6EA"/>' +
        '<path d="M40 36 C32 48 30 66 34 78 H86 C90 66 88 48 80 36 Z" fill="#D8C29A"/>' +
        '<path d="M42 38 C50 32 70 32 78 38" stroke="#B89F72" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<rect x="48" y="52" width="24" height="16" rx="3" fill="#FBF7F0"/>' +
        '<path d="M54 60 H66" stroke="#5F8F5B" stroke-width="3" stroke-linecap="round"/>' +
        /* grain spill */
        '<circle cx="94" cy="76" r="3" fill="#C9A97A"/>' +
        '<circle cx="86" cy="78" r="3" fill="#C9A97A"/>' +
        '<circle cx="98" cy="70" r="2.5" fill="#C9A97A"/>' +
        '</svg>';
    }

    /* ---------------- Toolbar events ---------------- */

    if (searchInput) {
      searchInput.addEventListener('input', function () {
        query = searchInput.value;
        renderProducts(true);
      });
    }

    if (filterList) {
      filterList.addEventListener('click', function (event) {
        var btn = event.target.closest('.filter-btn');
        if (!btn) return;
        activeFilter = btn.getAttribute('data-filter') || 'All';
        Array.prototype.forEach.call(filterList.querySelectorAll('.filter-btn'), function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        renderProducts(true);
      });
    }

    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', function () {
        visibleCount += PAGE_SIZE;
        renderProducts(false);
      });
    }

    /* ---------------- Add to cart ---------------- */

    if (grid) {
      grid.addEventListener('click', function (event) {
        /* [ - ] / [ + ] on a card: change the quantity right there */
        var stepBtn = event.target.closest('[data-step]');
        if (stepBtn) {
          var stepId = Number(stepBtn.getAttribute('data-id'));
          var step = Number(stepBtn.getAttribute('data-step'));
          changeQty(stepId, step);
          /* the control is rebuilt, so put focus back on the same side
             (or on "Add to cart" if the quantity dropped back to 0) */
          var again = grid.querySelector('[data-step="' + step + '"][data-id="' + stepId + '"]') ||
            grid.querySelector('.add-btn[data-id="' + stepId + '"]');
          if (again) again.focus();
          return;
        }

        var btn = event.target.closest('.add-btn');
        if (!btn || btn.disabled) return;

        var id = Number(btn.getAttribute('data-id'));
        var product = findProduct(id);
        if (!product || !product.inStock) return;

        /* Adds one, then the card turns into the [ - ] N [ + ] stepper. */
        addToEnquiry(id);
        var plus = grid.querySelector('[data-step="1"][data-id="' + id + '"]');
        if (plus) plus.focus();
      });
    }

    /* ---------------- Cart items ---------------- */

    function findProduct(id) {
      for (var i = 0; i < PRODUCTS.length; i++) {
        if (PRODUCTS[i].id === id) return PRODUCTS[i];
      }
      return null;
    }

    function addToEnquiry(id) {
      var found = null;
      enquiry.forEach(function (it) { if (it.id === id) found = it; });
      if (found) {
        found.qty += 1;
      } else {
        enquiry.push({ id: id, qty: 1 });
      }
      saveEnquiry();
      renderEnquiry();
    }

    /* How many of one product are currently in the cart. */
    function qtyInCart(id) {
      var q = 0;
      enquiry.forEach(function (it) { if (it.id === id) q += it.qty; });
      return q;
    }

    /* The card's one control:
         - quantity 0  -> "Add to cart" button
         - quantity N  -> [ - ]  N  [ + ]  (add and subtract in place) */
    function cardActionHTML(p) {
      var n = qtyInCart(p.id);
      if (n === 0) {
        return '<button type="button" class="btn btn-primary btn-small add-btn" data-id="' + p.id + '">Add to cart</button>';
      }
      var name = esc(p.name);
      return '<div class="qty-stepper" role="group" aria-label="Quantity of ' + name + '">' +
          '<button type="button" class="qty-btn" data-step="-1" data-id="' + p.id + '" aria-label="Decrease quantity of ' + name + '">&minus;</button>' +
          '<span class="step-count">' + n + '</span>' +
          '<button type="button" class="qty-btn" data-step="1" data-id="' + p.id + '" aria-label="Increase quantity of ' + name + '">+</button>' +
        '</div>';
    }

    /* Rebuilds every visible card's control so the count is always right. */
    function updateCardActions() {
      if (!grid) return;
      Array.prototype.forEach.call(grid.querySelectorAll('.card-action'), function (box) {
        var p = findProduct(Number(box.getAttribute('data-id')));
        if (p) box.innerHTML = cardActionHTML(p);
      });
    }

    function changeQty(id, delta) {
      enquiry.forEach(function (it) {
        if (it.id === id) it.qty += delta;
      });
      enquiry = enquiry.filter(function (it) {
        if (it.qty <= 0) return false;
        return !!findProduct(it.id);
      });
      saveEnquiry();
      renderEnquiry();
    }

    function removeItem(id) {
      enquiry = enquiry.filter(function (it) { return it.id !== id; });
      saveEnquiry();
      renderEnquiry();
    }

    function renderEnquiry() {
      var total = 0;
      enquiry.forEach(function (it) { total += it.qty; });

      updateCardActions(); /* keeps the card steppers in sync with the cart */

      if (enquiryCount) enquiryCount.textContent = String(total);
      if (enquiryEmpty) enquiryEmpty.hidden = enquiry.length !== 0;
      if (sendBtn) sendBtn.disabled = enquiry.length === 0;
      if (clearBtn) clearBtn.hidden = enquiry.length === 0;

      if (!enquiryList) return;
      enquiryList.innerHTML = '';

      enquiry.forEach(function (it) {
        var p = findProduct(it.id);
        if (!p) return;

        var li = document.createElement('li');
        li.className = 'enquiry-item';
        li.setAttribute('data-id', String(it.id));
        li.innerHTML =
          '<p class="enquiry-item-name">' + esc(p.name) + '</p>' +
          '<p class="enquiry-item-unit">' + esc(p.unit) + '</p>' +
          '<div class="qty-row">' +
            '<div class="qty-stepper" role="group" aria-label="Quantity of ' + esc(p.name) + '">' +
              '<button type="button" class="qty-btn" data-action="dec" aria-label="Decrease quantity of ' + esc(p.name) + '">&minus;</button>' +
              '<span class="step-count">' + it.qty + '</span>' +
              '<button type="button" class="qty-btn" data-action="inc" aria-label="Increase quantity of ' + esc(p.name) + '">+</button>' +
            '</div>' +
            '<button type="button" class="remove-btn" data-action="remove">Remove</button>' +
          '</div>';
        enquiryList.appendChild(li);
      });
    }

    if (enquiryList) {
      enquiryList.addEventListener('click', function (event) {
        var btn = event.target.closest('button[data-action]');
        if (!btn) return;
        var item = btn.closest('.enquiry-item');
        if (!item) return;
        var id = Number(item.getAttribute('data-id'));
        var action = btn.getAttribute('data-action');

        if (action === 'inc') changeQty(id, 1);
        else if (action === 'dec') changeQty(id, -1);
        else if (action === 'remove') removeItem(id);
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        enquiry = [];
        saveEnquiry();
        renderEnquiry();
      });
    }

    if (sendBtn) {
      sendBtn.addEventListener('click', function () {
        if (!enquiry.length) return;

        var lines = enquiry.map(function (it) {
          var p = findProduct(it.id);
          if (!p) return '';
          return '- ' + p.name + ' (' + p.unit + ')' + (it.qty > 1 ? ' x ' + it.qty : '');
        }).filter(Boolean);

        var text = 'Order list:\n' + lines.join('\n');

        /* Hand the cart over to index.html#inquiry (read once, then cleared). */
        try {
          window.localStorage.setItem(PENDING_KEY, text);
        } catch (err) {
          memory.pending = text;
        }
        window.location.href = 'index.html#inquiry';
      });
    }

    /* ---------------- localStorage helpers ---------------- */

    function readEnquiry() {
      try {
        var raw = window.localStorage.getItem(ENQUIRY_KEY);
        var list = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(list)) list = [];
        return list.filter(function (it) {
          return it && typeof it.id === 'number' && typeof it.qty === 'number' &&
            it.qty > 0 && findProductSafe(it.id);
        });
      } catch (err) {
        return memory.enquiry.slice();
      }
    }

    function saveEnquiry() {
      memory.enquiry = enquiry;
      try {
        window.localStorage.setItem(ENQUIRY_KEY, JSON.stringify(enquiry));
      } catch (err) { /* memory copy keeps the page working */ }
    }

    function findProductSafe(id) {
      for (var i = 0; i < PRODUCTS.length; i++) {
        if (PRODUCTS[i].id === id) return true;
      }
      return false;
    }

    /* ---------------- Start ---------------- */

    renderProducts(true);
    renderEnquiry();
  }

  /* Escape text before inserting it as HTML. */
  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
})();
