/**
 * VPNexues Website - Interactivity
 * --------------------------------
 * Handles:
 * 1. Mobile navigation toggle
 * 2. B2B inquiry form: validation + animated farmer character
 * 3. Footer year
 *
 * No external APIs or libraries are used.
 */

const DEMO_MODE = false;

// Paste your Formspree form address here, e.g. https://formspree.io/f/xxxxxxxx
const FORMSPREE_ENDPOINT = 'https://formspree.io/f/mdezdepa';

document.addEventListener('DOMContentLoaded', function () {
  setupMobileNav();
  setupRevealAnimations();
  setupInquiryForm();
  setupFooterYear();
});

/* ===========================
   SCROLL REVEAL (subtle fade/slide-in)
   Adds .is-visible to .reveal elements when they scroll into view.
   On pages without .reveal elements (index.html) this does nothing.
   =========================== */
function setupRevealAnimations() {
  const items = document.querySelectorAll('.reveal');
  if (!items.length) return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // If the user prefers reduced motion (or the browser has no IntersectionObserver),
  // show everything immediately with no animation.
  if (prefersReduced || !('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('is-visible'); });
    return;
  }

  const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target); // animate once only
      }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });

  items.forEach(function (el) { observer.observe(el); });
}

/* ===========================
   1) MOBILE NAVIGATION
   =========================== */
function setupMobileNav() {
  const menuToggle = document.getElementById('menuToggle');
  const mainNav = document.getElementById('mainNav');

  if (!menuToggle || !mainNav) return;

  menuToggle.addEventListener('click', function () {
    const isOpen = mainNav.classList.toggle('is-open');
    menuToggle.setAttribute('aria-expanded', String(isOpen));
    menuToggle.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
  });

  // All links in the menu — on about.html they start with "index.html#",
  // so match every anchor, not just those beginning with "#".
  const navLinks = mainNav.querySelectorAll('a');
  navLinks.forEach(function (link) {
    link.addEventListener('click', function () {
      if (mainNav.classList.contains('is-open')) {
        mainNav.classList.remove('is-open');
        menuToggle.setAttribute('aria-expanded', 'false');
        menuToggle.setAttribute('aria-label', 'Open navigation menu');
      }
    });
  });

  document.addEventListener('click', function (event) {
    const clickedInsideNav = mainNav.contains(event.target);
    const clickedToggle = menuToggle.contains(event.target);
    if (!clickedInsideNav && !clickedToggle && mainNav.classList.contains('is-open')) {
      mainNav.classList.remove('is-open');
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Open navigation menu');
    }
  });
}

/* ===========================
   2) INQUIRY FORM + CHARACTER
   =========================== */
function setupInquiryForm() {
  const form = document.getElementById('inquiryForm');
  if (!form) return;

  const svg = document.getElementById('farmerCharacter');
  const mouth = document.getElementById('characterMouth');
  const pupilLeft = document.getElementById('pupilLeft');
  const pupilRight = document.getElementById('pupilRight');
  const pupilLeftShine = document.getElementById('pupilLeftShine');
  const pupilRightShine = document.getElementById('pupilRightShine');
  const successBadge = document.getElementById('successBadge');
  const characterCaption = document.getElementById('characterCaption');
  const submitBtn = document.getElementById('submitBtn');
  const successPanel = document.getElementById('formSuccess');
  const successText = document.getElementById('formSuccessText');
  const formError = document.getElementById('formError');

  // Existing form fields (kept as requested)
  const fields = {
    fullName: form.elements['fullName'],
    companyName: form.elements['companyName'],
    email: form.elements['email'],
    phone: form.elements['phone'],
    businessType: form.elements['businessType'],
    productInterest: form.elements['productInterest'],
    message: form.elements['message']
  };

  // If the shop page sent a cart (checkout), drop it into the Message box.
  fillPendingEnquiry(fields.message);

  // Demo note visibility is controlled by the DEMO_MODE constant at the top of this file.
  const demoNote = form.querySelector('.form-note');
  if (demoNote) {
    demoNote.style.display = DEMO_MODE ? '' : 'none';
  }
  const successSubtext = document.getElementById('formSuccessSubtext');
  if (successSubtext) {
    successSubtext.textContent = 'Demo only — no backend connected yet.';
    successSubtext.style.display = DEMO_MODE ? '' : 'none';
  }

  // Eye "home" positions in SVG coordinates (center of each eye).
  const eyes = {
    left:  { cx: 112, cy: 138, max: 4.5 },
    right: { cx: 148, cy: 138, max: 4.5 }
  };

  let activeField = null;
  let isSubmitting = false;

  // Attach behavior to each field.
  Object.keys(fields).forEach(function (key) {
    const field = fields[key];
    if (!field) return;

    field.addEventListener('focus', function () {
      activeField = field;
      moveEyesTowardElement(field);
      if (!hasVisibleErrors()) {
        setCharacterMood('neutral');
        updateCaption('I am listening...');
      }
    });

    field.addEventListener('input', function () {
      clearFieldError(field);
      clearFormError();
      moveEyesTowardElement(field);
      handleLiveReactions();
    });

    field.addEventListener('change', function () {
      clearFieldError(field);
      handleLiveReactions();
    });

    field.addEventListener('blur', function () {
      // Delay reset so focus can move to the next field first.
      window.setTimeout(function () {
        if (activeField === field) {
          activeField = null;
          resetEyes();
        }
      }, 80);

      validateField(key, true);
      handleLiveReactions();
    });
  });

  // Keep eyes aligned if the page layout changes while a field is focused.
  window.addEventListener('resize', function () {
    if (activeField) moveEyesTowardElement(activeField);
  });
  window.addEventListener('scroll', function () {
    if (activeField) moveEyesTowardElement(activeField);
  }, { passive: true });

  // Submit handling: sends the form to Formspree with fetch (no page reload).
  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (isSubmitting) return;

    // 1) Validate first — same rules and character reactions as before.
    const errors = validateAll();
    if (errors.length > 0) {
      setCharacterMood('worried');
      updateCaption('Oops! Please fix the highlighted fields.');
      const firstInvalid = fields[errors[0].key];
      if (firstInvalid) {
        moveEyesTowardElement(firstInvalid);
        firstInvalid.focus({ preventScroll: false });
      }
      return;
    }

    // 2) Sending state: disable the button and show "Sending...".
    isSubmitting = true;
    submitBtn.classList.add('is-loading');
    submitBtn.disabled = true;
    const btnLabel = submitBtn.querySelector('.btn-text');
    const originalLabel = btnLabel ? btnLabel.textContent : 'Send Inquiry';
    if (btnLabel) btnLabel.textContent = 'Sending...';
    clearFormError();
    setCharacterMood('neutral');
    updateCaption('Sending your inquiry...');

    // 3) Collect the field values (keys match each field's name attribute).
    const data = {};
    Object.keys(fields).forEach(function (key) {
      data[key] = fields[key].value;
    });
    const fullName = (fields.fullName.value || '').trim();

    try {
      // 4) Send the data to Formspree as JSON.
      const response = await fetch(FORMSPREE_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(data)
      });

      // Formspree replies with JSON; treat an explicit ok:false as a failure too.
      const result = await response.json().catch(function () { return null; });

      if (!response.ok || (result && result.ok === false)) {
        throw new Error('Formspree request failed');
      }

      // 5) Success only now: jump + green check + thank-you replaces the form.
      isSubmitting = false;
      submitBtn.classList.remove('is-loading');
      form.reset();
      clearAllErrors();
      resetEyes();
      triggerSuccessAnimation();
      setCharacterMood('happy');
      showSuccess(fullName);
      updateCaption('Thank you! Our team will contact you within 24 hours.');
    } catch (error) {
      // 6) Failure: worried character, keep the user's text, ask to email us.
      console.error(error);
      isSubmitting = false;
      submitBtn.classList.remove('is-loading');
      submitBtn.disabled = false;
      if (btnLabel) btnLabel.textContent = originalLabel;
      setCharacterMood('worried');
      updateCaption('Sorry, something went wrong while sending.');
      showFormError("We couldn't send your inquiry right now. Your details are still here — please email support@vpnexues.com and we'll help you.");
    }
  });

  /* ---------- Validation ---------- */

  function validateAll() {
    const errors = [];
    Object.keys(fields).forEach(function (key) {
      const message = getFieldError(key);
      if (message) {
        errors.push({ key: key, message: message });
        showFieldError(fields[key], message);
      } else {
        clearFieldError(fields[key]);
      }
    });
    return errors;
  }

  function validateField(key, showError) {
    const message = getFieldError(key);
    const field = fields[key];
    if (!field) return true;
    if (message && showError) {
      showFieldError(field, message);
      return false;
    }
    if (!message) clearFieldError(field);
    return !message;
  }

  function getFieldError(key) {
    const field = fields[key];
    const value = (field.value || '').trim();

    switch (key) {
      case 'fullName':
        if (!value) return 'Full name is required.';
        return '';
      case 'companyName':
        if (!value) return 'Company name is required.';
        return '';
      case 'email':
        if (!value) return 'Email address is required.';
        if (!isValidEmail(value)) return 'Please enter a valid email address (for example: name@company.com).';
        return '';
      case 'phone':
        if (!value) return 'Phone number is required.';
        if (!isValidPhone(value)) return 'Phone number can only contain digits, spaces, + and -.';
        return '';
      case 'businessType':
        if (!value) return 'Please select a business type.';
        return '';
      case 'productInterest':
        if (!value) return 'Please select a product interest.';
        return '';
      case 'message':
        if (!value) return 'Please enter a message about your requirements.';
        return '';
      default:
        return '';
    }
  }

  function showFieldError(field, message) {
    if (!field) return;
    field.classList.add('input-error');
    const errorEl = document.getElementById('error-' + field.id);
    if (errorEl) errorEl.textContent = message;
  }

  function clearFieldError(field) {
    if (!field) return;
    field.classList.remove('input-error');
    const errorEl = document.getElementById('error-' + field.id);
    if (errorEl) errorEl.textContent = '';
  }

  function clearAllErrors() {
    Object.keys(fields).forEach(function (key) {
      clearFieldError(fields[key]);
    });
  }

  function hasVisibleErrors() {
    return Object.keys(fields).some(function (key) {
      const errorEl = document.getElementById('error-' + fields[key].id);
      return errorEl && errorEl.textContent.trim() !== '';
    });
  }

  /* ---------- Character reactions ---------- */

  function handleLiveReactions() {
    if (hasVisibleErrors()) {
      setCharacterMood('worried');
      updateCaption('Hmm, something needs a quick fix.');
      return;
    }

    // Smile wider when the email is valid.
    const emailValue = (fields.email.value || '').trim();
    if (emailValue && isValidEmail(emailValue)) {
      setCharacterMood('happy');
      updateCaption('Nice! That email looks good.');
      return;
    }

    setCharacterMood('neutral');
    updateCaption(activeField ? 'I am listening...' : 'Hi! I’m here to help with your inquiry.');
  }

  function setCharacterMood(mood) {
    if (!svg || !mouth) return;
    svg.classList.remove('is-worried', 'is-happy');

    if (mood === 'worried') {
      svg.classList.add('is-worried');
      // Downward/worried mouth
      mouth.setAttribute('d', 'M112 176 C122 168 138 168 148 176');
    } else if (mood === 'happy') {
      svg.classList.add('is-happy');
      // Bigger smile
      mouth.setAttribute('d', 'M108 166 C120 184 140 184 152 166');
    } else {
      // Neutral friendly smile
      mouth.setAttribute('d', 'M112 168 C122 178 138 178 148 168');
    }
  }

  function updateCaption(text) {
    if (characterCaption) characterCaption.textContent = text;
  }

  function triggerSuccessAnimation() {
    if (successBadge) successBadge.classList.add('is-visible');
    if (!svg) return;

    // Restart the jump animation by removing/re-adding the class.
    svg.classList.remove('is-success');
    void svg.getBoundingClientRect(); // force reflow
    svg.classList.add('is-success');

    if (mouth) {
      mouth.setAttribute('d', 'M108 166 C120 184 140 184 152 166');
    }
  }

  function showSuccess(name) {
    if (!form || !successPanel || !successText) return;
    const safeName = name ? escapeHTML(name) : 'there';
    successText.innerHTML = 'Thank you, <strong>' + safeName + '</strong>! Your inquiry has been received.';
    form.classList.add('is-hidden');
    successPanel.classList.add('is-visible');
  }

  function showFormError(message) {
    if (formError) formError.textContent = message;
  }

  /* Reads the one-shot cart text written by shop.js ("Checkout"),
     puts it in the Message box, then deletes it so later edits survive. */
  function fillPendingEnquiry(messageField) {
    if (!messageField) return;
    let pending = null;
    try {
      pending = window.localStorage.getItem('vpnexues_pending');
      if (pending) window.localStorage.removeItem('vpnexues_pending');
    } catch (err) {
      return; /* storage blocked — nothing to do */
    }
    if (!pending) return;

    const existing = (messageField.value || '').trim();
    messageField.value = existing ? existing + '\n\n' + pending : pending;
  }

  function clearFormError() {
    if (formError) formError.textContent = '';
  }

  /* ---------- Eye tracking ---------- */
  /*
   * HOW EYE TRACKING WORKS
   * ----------------------
   * 1. Each pupil has a "home" position in SVG coordinates (the eye center).
   *    Left eye center: (112, 138), right eye center: (148, 138).
   * 2. When a form field is focused, we get that field's on-screen rectangle
   *    using getBoundingClientRect() (browser pixel coordinates).
   * 3. We pick a target point near the start of the field.
   * 4. We convert that screen point into SVG coordinates using:
   *      point.matrixTransform(svg.getScreenCTM().inverse())
   *    This is important because the SVG scales on different screen sizes.
   * 5. We calculate the direction from the eye center to the target (dx, dy),
   *    then clamp the distance to a small max value so the pupil stays inside the eye.
   * 6. We update the pupil's cx/cy attributes to move it.
   *
   * On blur (or after submit), pupils return to their home positions.
   */
  function moveEyesTowardElement(element) {
    if (!svg || !pupilLeft || !pupilRight || !element) return;

    const rect = element.getBoundingClientRect();
    const targetClientX = rect.left + Math.min(40, rect.width * 0.2);
    const targetClientY = rect.top + rect.height / 2;

    movePupil(pupilLeft, pupilLeftShine, eyes.left, targetClientX, targetClientY);
    movePupil(pupilRight, pupilRightShine, eyes.right, targetClientX, targetClientY);
  }

  function movePupil(pupil, shine, eye, clientX, clientY) {
    const target = clientPointToSvgPoint(svg, clientX, clientY);
    if (!target) return;

    const dx = target.x - eye.cx;
    const dy = target.y - eye.cy;
    const distance = Math.sqrt(dx * dx + dy * dy) || 1;
    const maxOffset = eye.max;
    const moveX = (dx / distance) * Math.min(distance, maxOffset);
    const moveY = (dy / distance) * Math.min(distance, maxOffset);

    pupil.setAttribute('cx', (eye.cx + moveX).toFixed(2));
    pupil.setAttribute('cy', (eye.cy + moveY).toFixed(2));

    if (shine) {
      shine.setAttribute('cx', (eye.cx + moveX + 1.8).toFixed(2));
      shine.setAttribute('cy', (eye.cy + moveY - 2.2).toFixed(2));
    }
  }

  function resetEyes() {
    [
      { pupil: pupilLeft, shine: pupilLeftShine, eye: eyes.left },
      { pupil: pupilRight, shine: pupilRightShine, eye: eyes.right }
    ].forEach(function (item) {
      if (item.pupil) {
        item.pupil.setAttribute('cx', item.eye.cx);
        item.pupil.setAttribute('cy', item.eye.cy);
      }
      if (item.shine) {
        item.shine.setAttribute('cx', item.eye.cx + 1.8);
        item.shine.setAttribute('cy', item.eye.cy - 2.2);
      }
    });
  }

  function clientPointToSvgPoint(svgElement, clientX, clientY) {
    const ctm = svgElement.getScreenCTM();
    if (!ctm) return null;
    const point = svgElement.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    return point.matrixTransform(ctm.inverse());
  }
}

/* ===========================
   3) FOOTER YEAR
   =========================== */
function setupFooterYear() {
  const yearElement = document.getElementById('currentYear');
  if (yearElement) {
    yearElement.textContent = new Date().getFullYear();
  }
}

/* ===========================
   HELPERS
   =========================== */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
  // Allows digits, spaces, plus sign, and hyphens only.
  // Must contain at least one digit.
  return /^[+\-\s\d]+$/.test(phone) && /\d/.test(phone);
}

function escapeHTML(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
