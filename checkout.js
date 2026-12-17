/* ============================================================
   checkout.js — Checkout page (checkout.html)
   ------------------------------------------------------------
   Reads the cart saved by shop.js (localStorage key
   "vpnexues_enquiry" = [{ id, qty }, ...]) and provides:

     Step 1  Delivery details (name, email, phone, address,
             city, country, postal code) with validation
     Step 2  Payment method: Cash on Delivery | Bank Transfer
             (no card fields, no bank account numbers)
     Step 3  Review + "Place Order"

   The order is POSTed to the same Formspree endpoint as the
   B2B inquiry form (FORMSPREE_ENDPOINT from script.js).

   Prices are only ever READ from products.js. A product with
   no price shows "Price on request" — no prices, tax or
   delivery charges are ever invented here.

   The product data is only ever READ, never changed.
   ============================================================ */

(function () {
  'use strict';

  var CART_KEY = 'vpnexues_enquiry';   /* same key shop.js writes */
  var STEP_IDS = ['step1', 'step2', 'step3'];
  var FIELD_KEYS = ['fullName', 'email', 'phone', 'address', 'city', 'country', 'postalCode'];

  /* Memory fallback if localStorage is blocked (e.g. private mode). */
  var memory = { cart: [] };

  document.addEventListener('DOMContentLoaded', function () {
    if (typeof PRODUCTS === 'undefined') {
      /* products.js missing or loaded after checkout.js — nothing to render. */
      return;
    }
    setupCheckout();
  });

  function setupCheckout() {
    var form = document.getElementById('checkoutForm');
    if (!form) return; /* not on the checkout page */

    var stepsEl = document.getElementById('checkoutSteps');
    var layoutEl = document.getElementById('checkoutLayout');
    var emptyEl = document.getElementById('checkoutEmpty');
    var successEl = document.getElementById('checkoutSuccess');
    var successRef = document.getElementById('successOrderRef');
    var errorEl = document.getElementById('checkoutError');
    var paymentError = document.getElementById('paymentError');

    var summaryList = document.getElementById('summaryList');
    var summaryCount = document.getElementById('summaryCount');
    var summarySubtotal = document.getElementById('summarySubtotal');
    var summaryTotal = document.getElementById('summaryTotal');
    var summaryNote = document.getElementById('summaryNote');

    var reviewDelivery = document.getElementById('reviewDelivery');
    var reviewPayment = document.getElementById('reviewPayment');
    var reviewItems = document.getElementById('reviewItems');
    var reviewSubtotal = document.getElementById('reviewSubtotal');
    var reviewTotal = document.getElementById('reviewTotal');
    var reviewNote = document.getElementById('reviewNote');

    var toPaymentBtn = document.getElementById('toPaymentBtn');
    var backToDeliveryBtn = document.getElementById('backToDeliveryBtn');
    var toReviewBtn = document.getElementById('toReviewBtn');
    var backToPaymentBtn = document.getElementById('backToPaymentBtn');
    var placeBtn = document.getElementById('placeOrderBtn');
    var btnLabel = placeBtn ? placeBtn.querySelector('.btn-text') : null;

    var fields = {};
    FIELD_KEYS.forEach(function (key) { fields[key] = form.elements[key]; });

    var stepItems = stepsEl ? stepsEl.querySelectorAll('.step-item') : [];
    var panels = STEP_IDS.map(function (id) { return document.getElementById(id); });

    var cart = readCart();
    var currentStep = 1;
    var isSubmitting = false;

    /* ---------------- Products + money ---------------- */

    function findProduct(id) {
      for (var i = 0; i < PRODUCTS.length; i++) {
        if (PRODUCTS[i].id === id) return PRODUCTS[i];
      }
      return null;
    }

    /* A price only counts if the product data actually has one. */
    function priceOf(product) {
      if (!product) return null;
      var value = Number(product.price);
      if (product.price === undefined || product.price === null || product.price === '') return null;
      if (!isFinite(value) || value <= 0) return null;
      return value;
    }

    /* products.js stores plain numbers; a product may add its own
       currency label (e.g. currency: "USD"). Nothing is assumed. */
    function formatPrice(value, product) {
      var amount = Number(value).toFixed(2);
      if (product && typeof product.currency === 'string' && product.currency.trim()) {
        return product.currency.trim() + ' ' + amount;
      }
      return amount;
    }

    function linePriceText(product) {
      var price = priceOf(product);
      return price === null ? 'Price on request' : formatPrice(price, product);
    }

    /* Subtotal / total are numbers only when EVERY item has a price.
       Otherwise both read "Price on request". No tax, no delivery. */
    function computeTotals() {
      var allPriced = cart.length > 0;
      var sum = 0;
      cart.forEach(function (it) {
        var price = priceOf(findProduct(it.id));
        if (price === null) { allPriced = false; return; }
        sum += price * it.qty;
      });
      return {
        allPriced: allPriced,
        subtotalText: allPriced ? formatPrice(sum, null) : 'Price on request',
        totalText: allPriced ? formatPrice(sum, null) : 'Price on request'
      };
    }

    /* ---------------- Cart (localStorage) ---------------- */

    /* Reads the shared cart and repairs anything empty or corrupted:
       not JSON, not an array, bad ids, bad quantities, duplicates. */
    function readCart() {
      var raw = null;
      try {
        raw = window.localStorage.getItem(CART_KEY);
      } catch (err) {
        return memory.cart.slice(); /* storage blocked */
      }

      if (raw === null || raw === undefined || raw === '') return [];

      var list;
      try {
        list = JSON.parse(raw);
      } catch (err) {
        list = []; /* corrupted JSON -> treat as empty */
      }
      if (!Array.isArray(list)) list = [];

      var cleaned = [];
      list.forEach(function (it) {
        if (!it || typeof it !== 'object') return;
        var id = Number(it.id);
        var qty = Math.floor(Number(it.qty));
        if (!isFinite(id) || !isFinite(qty) || qty <= 0) return;
        if (!findProduct(id)) return; /* product no longer exists */

        var existing = null;
        cleaned.forEach(function (c) { if (c.id === id) existing = c; });
        if (existing) existing.qty += qty;   /* merge duplicates */
        else cleaned.push({ id: id, qty: qty });
      });

      /* Write the repaired list back so a corrupt value cannot linger. */
      try {
        if (JSON.stringify(cleaned) !== raw) {
          window.localStorage.setItem(CART_KEY, JSON.stringify(cleaned));
        }
      } catch (err) { /* ignore */ }

      memory.cart = cleaned;
      return cleaned;
    }

    function clearCart() {
      cart = [];
      memory.cart = [];
      try {
        window.localStorage.removeItem(CART_KEY);
      } catch (err) { /* ignore */ }
    }

    /* Another tab changed the cart — keep this page in sync. */
    window.addEventListener('storage', function (event) {
      if (event.key !== null && event.key !== CART_KEY) return;
      if (isSubmitting || currentStep === 3) return; /* never yank data mid-order */
      cart = readCart();
      renderSummary();
      renderEmptyState();
    });

    /* ---------------- Rendering ---------------- */

    function itemHTML(it) {
      var p = findProduct(it.id);
      if (!p) return '';
      return '<li class="summary-item">' +
          '<p class="summary-item-name">' + esc(p.name) + '</p>' +
          '<p class="summary-item-unit">' + esc(p.unit) + '</p>' +
          '<div class="summary-item-meta">' +
            '<span class="summary-qty">Qty ' + it.qty + '</span>' +
            '<span class="summary-price">' + esc(linePriceText(p)) + '</span>' +
          '</div>' +
        '</li>';
    }

    function renderSummary() {
      var totals = computeTotals();
      var count = 0;
      cart.forEach(function (it) { count += it.qty; });

      if (summaryCount) summaryCount.textContent = String(count);

      if (summaryList) {
        summaryList.innerHTML = cart.length
          ? cart.map(itemHTML).join('')
          : '<li class="summary-empty">Your cart is empty.</li>';
      }

      if (summarySubtotal) summarySubtotal.textContent = cart.length ? totals.subtotalText : '—';
      if (summaryTotal) summaryTotal.textContent = cart.length ? totals.totalText : '—';
      if (summaryNote) {
        summaryNote.textContent = (!cart.length || totals.allPriced)
          ? ''
          : 'Our team confirms pricing before dispatch. No tax or delivery charges are added here.';
      }
    }

    function renderEmptyState() {
      var isEmpty = cart.length === 0;
      if (emptyEl) emptyEl.hidden = !isEmpty;
      if (form) form.hidden = isEmpty;
      if (stepsEl) stepsEl.hidden = isEmpty;
      if (placeBtn) placeBtn.disabled = isEmpty;
    }

    function renderReview() {
      var totals = computeTotals();

      if (reviewDelivery) {
        reviewDelivery.innerHTML =
          reviewRow('Name', fields.fullName.value) +
          reviewRow('Email', fields.email.value) +
          reviewRow('Phone', fields.phone.value) +
          reviewRow('Address', fields.address.value) +
          reviewRow('City', fields.city.value) +
          reviewRow('Country', fields.country.value) +
          reviewRow('Postal code', fields.postalCode.value);
      }

      if (reviewPayment) {
        var selected = form.querySelector('input[name="paymentMethod"]:checked');
        reviewPayment.textContent = selected ? selected.value : '';
      }

      if (reviewItems) reviewItems.innerHTML = cart.map(itemHTML).join('');
      if (reviewSubtotal) reviewSubtotal.textContent = totals.subtotalText;
      if (reviewTotal) reviewTotal.textContent = totals.totalText;
      if (reviewNote) {
        reviewNote.textContent = totals.allPriced
          ? ''
          : 'Our team confirms pricing before dispatch. No tax or delivery charges are added here.';
      }
    }

    function reviewRow(label, value) {
      return '<div class="review-row">' +
          '<dt>' + esc(label) + '</dt>' +
          '<dd>' + esc((value || '').trim() || '—') + '</dd>' +
        '</div>';
    }

    /* ---------------- Validation ---------------- */

    function looksLikeEmail(value) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    }

    function looksLikePhone(value) {
      /* digits, spaces, + and - only, at least one digit */
      return /^[+\-\s\d]+$/.test(value) && /\d/.test(value);
    }

    function fieldError(key) {
      var field = fields[key];
      if (!field) return '';
      var value = (field.value || '').trim();

      switch (key) {
        case 'fullName':
          if (!value) return 'Full name is required.';
          if (value.length < 2) return 'Please enter your full name.';
          return '';
        case 'email':
          if (!value) return 'Email address is required.';
          if (!looksLikeEmail(value)) {
            return 'Please enter a valid email address (for example: name@company.com).';
          }
          return '';
        case 'phone':
          if (!value) return 'Phone number is required.';
          if (!looksLikePhone(value)) {
            return 'Phone number can only contain digits, spaces, + and -.';
          }
          return '';
        case 'address':
          if (!value) return 'Delivery address is required.';
          if (value.length < 5) return 'Please enter a complete street address.';
          return '';
        case 'city':
          if (!value) return 'City is required.';
          return '';
        case 'country':
          if (!value) return 'Country is required.';
          return '';
        case 'postalCode':
          if (!value) return 'Postal code is required.';
          if (!/^[A-Za-z0-9][A-Za-z0-9 -]{2,}$/.test(value)) {
            return 'Postal code can only contain letters, numbers, spaces and hyphens.';
          }
          return '';
        default:
          return '';
      }
    }

    function showFieldError(key, message) {
      var field = fields[key];
      if (!field) return;
      field.classList.add('input-error');
      field.setAttribute('aria-invalid', 'true');
      var errorEl = document.getElementById('error-' + field.id);
      if (errorEl) {
        errorEl.textContent = message;
        field.setAttribute('aria-describedby', 'error-' + field.id);
      }
    }

    function clearFieldError(key) {
      var field = fields[key];
      if (!field) return;
      field.classList.remove('input-error');
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
      var errorEl = document.getElementById('error-' + field.id);
      if (errorEl) errorEl.textContent = '';
    }

    /* Validates the delivery step. Returns the keys that failed. */
    function validateDelivery(showErrors) {
      var bad = [];
      FIELD_KEYS.forEach(function (key) {
        var message = fieldError(key);
        if (message) {
          bad.push(key);
          if (showErrors) showFieldError(key, message);
        } else if (showErrors) {
          clearFieldError(key);
        }
      });
      return bad;
    }

    function validatePayment(showErrors) {
      var selected = form.querySelector('input[name="paymentMethod"]:checked');
      if (selected) {
        if (paymentError) paymentError.textContent = '';
        return true;
      }
      if (showErrors && paymentError) {
        paymentError.textContent = 'Please choose a payment method.';
      }
      return false;
    }

    function focusFirstInvalid(bad) {
      if (!bad.length) return;
      var field = fields[bad[0]];
      if (field) field.focus();
    }

    FIELD_KEYS.forEach(function (key) {
      var field = fields[key];
      if (!field) return;

      field.addEventListener('blur', function () {
        var message = fieldError(key);
        if (message) showFieldError(key, message);
        else clearFieldError(key);
      });

      /* Re-check only while an error is on screen, so the message
         clears the moment the field becomes valid (no error spam
         while the user is still typing). */
      field.addEventListener('input', function () {
        if (!field.classList.contains('input-error')) return;
        var message = fieldError(key);
        if (message) showFieldError(key, message);
        else clearFieldError(key);
      });
    });

    Array.prototype.forEach.call(
      form.querySelectorAll('input[name="paymentMethod"]'),
      function (radio) {
        radio.addEventListener('change', function () {
          var option = radio.closest('.payment-option');
          Array.prototype.forEach.call(
            form.querySelectorAll('.payment-option'),
            function (el) { el.classList.toggle('is-selected', el === option); }
          );
          if (paymentError) paymentError.textContent = '';
        });
      }
    );

    /* ---------------- Steps ---------------- */

    /* moveFocus = false only on first paint, so the page does not
       steal focus or scroll away from the hero on load. */
    function goToStep(n, moveFocus) {
      if (isSubmitting) return;
      currentStep = n;

      panels.forEach(function (panel, i) {
        if (panel) panel.hidden = (i + 1) !== n;
      });

      Array.prototype.forEach.call(stepItems, function (el, i) {
        var step = i + 1;
        el.classList.toggle('is-active', step === n);
        el.classList.toggle('is-done', step < n);
        if (step === n) el.setAttribute('aria-current', 'step');
        else el.removeAttribute('aria-current');
      });

      if (n === 3) renderReview();

      var heading = document.getElementById(STEP_IDS[n - 1] + 'Heading');
      if (heading && moveFocus !== false) {
        heading.focus();
        if (heading.scrollIntoView) heading.scrollIntoView({ block: 'nearest' });
      }
    }

    function goFromDelivery() {
      var bad = validateDelivery(true);
      if (bad.length) {
        focusFirstInvalid(bad);
        return false;
      }
      goToStep(2);
      return true;
    }

    function goFromPayment() {
      if (!validatePayment(true)) {
        var first = form.querySelector('input[name="paymentMethod"]');
        if (first) first.focus();
        return false;
      }
      goToStep(3);
      return true;
    }

    if (toPaymentBtn) toPaymentBtn.addEventListener('click', goFromDelivery);
    if (backToDeliveryBtn) {
      backToDeliveryBtn.addEventListener('click', function () { goToStep(1); });
    }
    if (toReviewBtn) toReviewBtn.addEventListener('click', goFromPayment);
    if (backToPaymentBtn) {
      backToPaymentBtn.addEventListener('click', function () { goToStep(2); });
    }

    /* "Edit" links in the review step */
    form.addEventListener('click', function (event) {
      if (!event.target || !event.target.closest) return;
      var target = event.target.closest('[data-goto]');
      if (!target) return;
      event.preventDefault();
      goToStep(Number(target.getAttribute('data-goto')));
    });

    /* Enter inside a field advances the step (or places the order on step 3). */
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (isSubmitting) return;

      if (currentStep === 1) { goFromDelivery(); return; }
      if (currentStep === 2) { goFromPayment(); return; }
      submitOrder();
    });

    /* ---------------- Place order (Formspree) ---------------- */

    function makeOrderRef() {
      var d = new Date();
      var pad = function (n) { return (n < 10 ? '0' : '') + n; };
      var stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
      var rand = Math.random().toString(36).slice(2, 7).toUpperCase();
      return 'VPN-' + stamp + '-' + rand;
    }

    function buildPayload(orderRef) {
      var totals = computeTotals();

      var items = cart.map(function (it) {
        var p = findProduct(it.id);
        return {
          name: p.name,
          unit: p.unit,
          qty: it.qty,
          price: priceOf(p) === null ? 'Price on request' : formatPrice(priceOf(p), p)
        };
      });

      var lines = items.map(function (item) {
        return '- ' + item.name + ' (' + item.unit + ') x ' + item.qty + ' — ' + item.price;
      });

      var orderList = [
        'Order ' + orderRef,
        '',
        'Delivery:',
        '- ' + fields.fullName.value.trim(),
        '- ' + fields.address.value.trim(),
        '- ' + fields.city.value.trim() + ', ' + fields.country.value.trim() + ' ' + fields.postalCode.value.trim(),
        '- Phone: ' + fields.phone.value.trim(),
        '- Email: ' + fields.email.value.trim(),
        '',
        'Payment: ' + (form.querySelector('input[name="paymentMethod"]:checked') || {}).value,
        '',
        'Items:',
        lines.join('\n'),
        '',
        'Subtotal: ' + totals.subtotalText,
        'Total: ' + totals.totalText
      ].join('\n');

      return {
        orderRef: orderRef,
        fullName: fields.fullName.value.trim(),
        email: fields.email.value.trim(),
        phone: fields.phone.value.trim(),
        address: fields.address.value.trim(),
        city: fields.city.value.trim(),
        country: fields.country.value.trim(),
        postalCode: fields.postalCode.value.trim(),
        paymentMethod: (form.querySelector('input[name="paymentMethod"]:checked') || {}).value,
        items: items,
        subtotal: totals.subtotalText,
        total: totals.totalText,
        orderList: orderList
      };
    }

    function setSending(on) {
      isSubmitting = on;
      if (placeBtn) {
        placeBtn.disabled = on;
        placeBtn.classList.toggle('is-loading', on);
      }
      if (btnLabel) btnLabel.textContent = on ? 'Sending...' : 'Place Order';
      if (backToPaymentBtn) backToPaymentBtn.disabled = on;
      if (backToDeliveryBtn) backToDeliveryBtn.disabled = on;
    }

    function showFormError(message) {
      if (errorEl) errorEl.textContent = message;
    }

    function clearFormError() {
      if (errorEl) errorEl.textContent = '';
    }

    function submitOrder() {
      if (isSubmitting || !cart.length) return;

      /* Final safety check: the data must still be valid. */
      var bad = validateDelivery(true);
      if (bad.length) {
        goToStep(1);
        focusFirstInvalid(bad);
        return;
      }
      if (!validatePayment(true)) {
        goToStep(2);
        return;
      }

      var orderRef = makeOrderRef();
      var payload = buildPayload(orderRef);
      var endpoint = (typeof FORMSPREE_ENDPOINT !== 'undefined') ? FORMSPREE_ENDPOINT : '';

      clearFormError();
      setSending(true);

      if (!endpoint) {
        setSending(false);
        showFormError('Checkout is not configured. Please email support@vpnexues.com and we will help you.');
        return;
      }

      fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload)
      })
        .then(function (response) {
          return response.json().catch(function () { return null; }).then(function (result) {
            if (!response.ok || (result && result.ok === false)) {
              throw new Error('Formspree request failed');
            }
            return result;
          });
        })
        .then(function () {
          /* Success: clear the cart, then confirm. */
          setSending(false);
          clearCart();
          renderSummary();
          showSuccess(orderRef);
        })
        .catch(function (err) {
          /* Failure: keep the cart AND every detail the user typed. */
          console.error(err);
          setSending(false);
          showFormError(
            "We couldn't send your order right now. Your cart and details are still here — " +
            'please email support@vpnexues.com and we\'ll help you.'
          );
          if (errorEl && errorEl.scrollIntoView) {
            errorEl.scrollIntoView({ block: 'nearest' });
          }
        });
    }

    function showSuccess(orderRef) {
      if (stepsEl) stepsEl.hidden = true;
      if (layoutEl) layoutEl.hidden = true;
      if (successRef) successRef.textContent = orderRef;
      if (successEl) {
        successEl.classList.add('is-visible');
        successEl.focus();
      }
    }

    /* ---------------- Escape text before using it as HTML ---------------- */
    function esc(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    /* ---------------- Start ---------------- */

    renderSummary();
    renderEmptyState();
    goToStep(1, false);
  }
})();
