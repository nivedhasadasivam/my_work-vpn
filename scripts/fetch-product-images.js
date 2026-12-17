#!/usr/bin/env node
/* ============================================================
   scripts/fetch-product-images.js
   ------------------------------------------------------------
   Finds a freely-licensed photo on Wikimedia Commons for every
   product in products.js, downloads a ~600px copy into
   images/products/, records the attribution, writes
   image-credits.html and adds the "image" field to products.js.

   Licences accepted: CC0, Public domain, CC BY, CC BY-SA.
   Everything else (CC BY-NC, CC BY-ND, GFDL, "Copyrighted"...)
   is rejected.

   Rules:
     - RAW PRODUCT ONLY: prepared food, drinks, fields, plants
       and packaging shots are rejected (bottle/jar photos are
       allowed for liquid products - see isLiquid()).
     - "brand" and "label" are junk words for EVERY product.
     - No hotlinking: the bytes are saved locally.

   Usage:
     node scripts/fetch-product-images.js            # fill in the gaps
     node scripts/fetch-product-images.js --force    # redo every product
     node scripts/fetch-product-images.js --only 25  # redo one product
     node scripts/fetch-product-images.js --dry-run  # search, download nothing

   Node 18+ (uses the built-in fetch). No npm dependencies.
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'images', 'products');
const CREDITS_JSON = path.join(OUT_DIR, 'credits.json');
const PRODUCTS_FILE = path.join(ROOT, 'products.js');
const CREDITS_HTML = path.join(ROOT, 'image-credits.html');

/* Wikimedia asks for a descriptive User-Agent with contact details. */
const UA = 'VPNexuesProductImages/1.0 (https://vpnexues.com; support@vpnexues.com)';
const API = 'https://commons.wikimedia.org/w/api.php';
const FILE_PATH = 'https://commons.wikimedia.org/wiki/Special:FilePath/';

const DELAY_MS = 700;        /* pause between products - be polite */
const SEARCH_LIMIT = 15;     /* candidates considered per product */
const MIN_WIDTH = 800;       /* originals smaller than this are rejected */
const MIN_HEIGHT = 600;
const THUMB_WIDTH = 600;

/* ------------------------------------------------------------
   Search queries and the words that must appear in the result.
   Commons search is noisy, so each product gets a tuned query
   and its own list of acceptable key words.
   ------------------------------------------------------------ */
const QUERIES = {
  1: ['tomato fresh red', 'fresh tomatoes', 'tomatoes'],
  2: ['carrot fresh', 'fresh carrots'],
  3: ['onion bulb', 'onions fresh'],
  4: ['potato fresh', 'fresh potatoes'],
  5: ['spinach leaves', 'spinach vegetable', 'spinach bunch'],
  6: ['cauliflower fresh', 'cauliflower head'],
  7: ['green chilli pepper', 'green chilies', 'fresh chillies'],
  8: ['beetroot', 'beet root fresh'],
  9: ['cucumber fresh', 'fresh cucumbers'],
  10: ['okra lady finger', 'okra fresh', 'bhindi'],
  11: ['banana bunch', 'bananas fresh'],
  12: ['mango fruit', 'fresh mangoes'],
  13: ['apple fruit', 'fresh apples'],
  14: ['pineapple fruit', 'pineapples fresh'],
  15: ['pomegranate', 'pomegranate fruit'],
  16: ['grapes bunch', 'fresh grapes'],
  17: ['sweet lime mosambi', 'sweet lime citrus', 'mosambi fruit'],
  18: ['papaya fruit', 'fresh papaya'],
  19: ['guava fruit', 'fresh guava'],
  20: ['strawberry fresh', 'fresh strawberries'],
  21: ['rice grains', 'uncooked rice', 'rice grain'],
  22: ['toor dal pigeon pea', 'pigeon pea seeds', 'toor dal'],
  23: ['urad dal black gram', 'black gram seeds', 'urad dal'],
  24: ['wheat grains', 'wheat grain', 'wheat seeds'],
  25: ['groundnut peanut oil', 'peanut oil bottle', 'groundnut oil'],
  26: ['turmeric powder', 'ground turmeric', 'turmeric spice powder'],
  27: ['chilli powder', 'chili powder ground', 'red chilli powder'],
  28: ['jaggery', 'jaggery blocks', 'gur jaggery'],
  29: ['honey', 'honey jar', 'honey glass jar'],
  30: ['ragi finger millet flour', 'finger millet flour', 'ragi flour']
};

const KEYS = {
  1: ['tomato'],
  2: ['carrot'],
  3: ['onion'],
  4: ['potato'],
  5: ['spinach'],
  6: ['cauliflower'],
  7: ['chilli', 'chili'],
  8: ['beetroot', 'beet root', 'beet'],
  9: ['cucumber'],
  10: ['okra', 'lady finger', 'ladies finger', 'bhindi'],
  11: ['banana'],
  12: ['mango'],
  13: ['apple'],
  14: ['pineapple'],
  15: ['pomegranate'],
  16: ['grape'],
  17: ['sweet lime', 'mosambi', 'lime'],
  18: ['papaya'],
  19: ['guava'],
  20: ['strawberry'],
  21: ['rice'],
  22: ['toor', 'pigeon pea', 'arhar', 'dal', 'daal'],
  23: ['urad', 'black gram', 'maash', 'urd'],
  24: ['wheat'],
  25: ['groundnut', 'peanut', 'oil'],
  26: ['turmeric'],
  27: ['chilli', 'chili'],
  28: ['jaggery', 'gur', 'gurh', 'jaggery block'],
  29: ['honey'],
  30: ['ragi', 'finger millet', 'millet']
};

/* ------------------------------------------------------------
   Filter word lists. All matching is case-insensitive and uses
   word boundaries, so "iconic" does not match "icon" and
   "cauliflower" does not match "flower".
   ------------------------------------------------------------ */

/* Rejected for EVERY product. "brand" and "label" are here on purpose. */
const JUNK = [
  'icon', 'logo', 'diagram', 'map', 'chart', 'drawing', 'illustration',
  'clipart', 'seal', 'stamp', 'screenshot', 'silhouette', 'pattern',
  'brand', 'label'
];

/* Raw product only: prepared food and drinks. */
const PREPARED = [
  'cooked', 'cooking', 'recipe', 'dish', 'curry', 'soup', 'stew', 'sauce',
  'gravy', 'cake', 'pie', 'tart', 'bread', 'roti', 'dosa', 'idli', 'uttapam',
  'puttu', 'mudde', 'juice', 'smoothie', 'baked', 'baking', 'fried', 'frying',
  'steamed', 'steaming', 'boiled', 'boiling', 'roasted', 'roasting',
  'simmering', 'plate', 'platter', 'bowl', 'serving', 'meal', 'breakfast',
  'lunch', 'dinner', 'pickle', 'pickled', 'chutney', 'powdered', 'dough',
  'batter', 'jam', 'vinegar', 'wine', 'kitchen', 'fork', 'knife', 'spoon',
  'preparation', 'preparing', 'making', 'dhokali', 'sambar', 'dal tadka'
];

/* Raw product only: the crop in the ground rather than the product. */
const IN_FIELD = [
  'field', 'farm', 'plantation', 'plant', 'tree', 'flower', 'harvest',
  'crop', 'garden', 'grove', 'orchard', 'paddy', 'sowing', 'seedling'
];

/* Packaging shots. For liquids, bottle/jar are allowed (the product is sold
   that way) but other packaging words are still rejected. */
const PACKAGING = [
  'pack', 'package', 'packaging', 'bottle', 'jar', 'box', 'carton',
  'container', 'wrapper', 'canned', 'tinned', 'sealed', 'sachet', 'pouch'
];

/* Extra brand signals, only applied to liquid (bottle/jar) products. */
const LIQUID_BRAND = ['trademark', 'ltd', 'pvt', 'gmbh', 'company', 'tm', 'reg'];

/* Products sold in a bottle or jar may show their bottle/jar. */
const LIQUID_IDS = new Set([25, 29]);

/* ============================================================
   Small helpers
   ============================================================ */

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function stripHTML(value) {
  return String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/* Word-boundary match: "iconic" will not match "icon". */
function hasWord(text, word) {
  if (/^[a-z]+$/.test(word)) {
    return new RegExp('\\b' + word + '\\b').test(text);
  }
  return text.indexOf(word) !== -1; /* multi-word / symbol phrases */
}

function matchesAny(text, words) {
  for (let i = 0; i < words.length; i++) {
    if (hasWord(text, words[i])) return words[i];
  }
  return null;
}

function slug(name) {
  return String(name)
    .toLowerCase()
    .replace(/^organic\s+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/* Licence check: token based, so CC BY-NC / CC BY-ND / CC BY-SA-NC
   are rejected while CC BY, CC BY-SA, CC0 and Public domain pass. */
function licenceAllowed(shortName) {
  const raw = String(shortName || '').trim();
  const normalised = raw.toUpperCase().replace(/[.,]+/g, '');
  if (!normalised) return false;
  if (normalised.indexOf('CC0') === 0) return true;
  if (normalised.indexOf('PUBLIC DOMAIN') === 0) return true;
  if (/^PD[\s-]/.test(normalised) || normalised === 'PD') return true;

  const tokens = normalised.split(/[\s/]+/).filter(Boolean);
  if (tokens[0] !== 'CC') return false;
  const kind = (tokens[1] || '').replace(/[^A-Z-]/g, '');
  return kind === 'BY' || kind === 'BY-SA';
}

/* Actual pixel size of a JPEG or PNG buffer (for the credits table). */
function imageSize(buf) {
  if (buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length > 4 && buf[0] === 0xFF && buf[1] === 0xD8) {
    let offset = 2;
    while (offset + 4 <= buf.length) {
      if (buf[offset] !== 0xFF) { offset += 1; continue; }
      const marker = buf[offset + 1];
      if (marker === 0xD8 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) {
        offset += 2;
        continue;
      }
      if (marker === 0xC4 || marker === 0xC8 || marker === 0xCC) { offset += 2; continue; }
      if (marker >= 0xC0 && marker <= 0xCF) {
        return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
      }
      offset += 2 + buf.readUInt16BE(offset + 2);
    }
  }
  return null;
}

/* ============================================================
   products.js access
   ============================================================ */

function loadProducts() {
  const source = fs.readFileSync(PRODUCTS_FILE, 'utf8');
  const sandbox = { console: console };
  vm.createContext(sandbox);
  vm.runInContext(source + '\n;globalThis.__PRODUCTS = PRODUCTS;', sandbox, {
    filename: 'products.js'
  });
  return sandbox.__PRODUCTS;
}

/* Adds / updates the "image" field on each product line, and removes it
   from products that no longer have a photo. Only touched lines change. */
function patchProducts(images, misses) {
  let source = fs.readFileSync(PRODUCTS_FILE, 'utf8');
  let changed = 0;

  Object.keys(images).forEach(function (id) {
    const file = images[id].file;
    const lineRe = new RegExp('(\\{\\s*id:\\s*' + Number(id) + ',[^\\n]*?)(,?\\s*inStock:)');
    if (lineRe.test(source)) {
      source = source.replace(lineRe, function (all, head, tail) {
        if (/image:\s*"[^"]*"/.test(head)) {
          return head.replace(/image:\s*"[^"]*"/, 'image: "' + file + '"') + tail;
        }
        return head + ', image: "' + file + '"' + tail;
      });
      changed += 1;
    }
  });

  Object.keys(misses || {}).forEach(function (id) {
    const lineRe = new RegExp('(\\{\\s*id:\\s*' + Number(id) + ',[^\\n]*?)\\s*,\\s*image:\\s*"[^"]*"');
    if (lineRe.test(source)) {
      source = source.replace(lineRe, '$1');
      changed += 1;
    }
  });

  if (changed) fs.writeFileSync(PRODUCTS_FILE, source, 'utf8');
  return changed;
}

/* ============================================================
   Wikimedia Commons
   ============================================================ */

async function apiQuery(params) {
  const url = API + '?' + new URLSearchParams(params).toString();
  let lastError = null;

  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Accept': 'application/json' }
      });
      if (res.status === 429 || res.status >= 500) {
        throw new Error('HTTP ' + res.status);
      }
      const data = await res.json();
      if (data.error) throw new Error(data.error.code || 'api-error');
      return data;
    } catch (err) {
      lastError = err;
      /* 2s, 4s, 8s, 16s, 20s - the search API is often "too busy" */
      await sleep(Math.min(2000 * Math.pow(2, attempt), 20000));
    }
  }
  throw lastError;
}

/* A product may have several queries; they are tried in order until one
   yields an acceptable photo. */
function queriesFor(product) {
  const q = QUERIES[product.id];
  if (Array.isArray(q)) return q;
  if (q) return [q];
  return [String(product.name).replace(/^Organic\s+/i, '').toLowerCase()];
}

async function searchQuery(query) {
  const data = await apiQuery({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrsearch: 'filetype:bitmap ' + query,
    gsrnamespace: '6',
    gsrlimit: String(SEARCH_LIMIT),
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|size',
    iiextmetadatafilter: 'Artist|Credit|LicenseShortName|LicenseUrl|ImageDescription|Restrictions'
  });
  const pages = data.query && data.query.pages ? data.query.pages : [];
  return Object.keys(pages)
    .map(function (key) { return pages[key]; })
    .sort(function (a, b) { return (a.index || 0) - (b.index || 0); });
}

function isLiquid(product) {
  if (LIQUID_IDS.has(product.id)) return true;
  return /\b(bottle|jar)\b/i.test(String(product.unit || ''));
}

/* Returns { ok: true, ... } or { ok: false, reason } */
function classify(product, page, usedTitles) {
  const info = page.imageinfo && page.imageinfo[0];
  if (!info) return { ok: false, reason: 'no image data' };

  const meta = info.extmetadata || {};
  const title = String(page.title || '');
  const description = stripHTML(meta.ImageDescription && meta.ImageDescription.value);
  const text = (title + ' ' + description).toLowerCase();
  const titleLower = title.toLowerCase();

  /* 1. Must actually depict the product. */
  const keys = KEYS[product.id] || [];
  if (keys.length && !keys.some(function (k) { return text.indexOf(k) !== -1; })) {
    return { ok: false, reason: 'does not mention the product' };
  }

  /* 2. Licence allowlist. */
  const licence = meta.LicenseShortName ? meta.LicenseShortName.value : '';
  if (!licenceAllowed(licence)) {
    return { ok: false, reason: 'licence not allowed (' + (licence || 'none') + ')' };
  }
  const restrictions = meta.Restrictions ? stripHTML(meta.Restrictions.value) : '';
  if (restrictions) return { ok: false, reason: 'file has restrictions' };

  /* 3. Big enough to be worth downloading. */
  if ((info.width || 0) < MIN_WIDTH || (info.height || 0) < MIN_HEIGHT) {
    return { ok: false, reason: 'too small' };
  }

  /* 4. Never use the same photo twice. */
  if (usedTitles && usedTitles[title]) {
    return { ok: false, reason: 'already used by another product' };
  }

  /* 5. Junk words - "brand" and "label" apply to every product. */
  const junk = matchesAny(text, JUNK);
  if (junk) return { ok: false, reason: 'junk word "' + junk + '"' };

  /* 6. Raw product only. */
  const prepared = matchesAny(text, PREPARED);
  if (prepared) return { ok: false, reason: 'prepared food ("' + prepared + '")' };

  const inField = matchesAny(text, IN_FIELD);
  if (inField) return { ok: false, reason: 'crop in the field ("' + inField + '")' };

  /* 7. Packaging. "brand" and "label" are already rejected above for every
        product. Bottle/jar photos are allowed only for liquid products (oil,
        honey, etc.) and only when there is no visible brand signal. */
  const liquid = isLiquid(product);
  const packed = matchesAny(text, PACKAGING);
  if (packed) {
    const allowedContainer = liquid && (packed === 'bottle' || packed === 'jar');
    if (!allowedContainer) {
      return { ok: false, reason: 'packaging shot ("' + packed + '")' };
    }
  }
  if (liquid) {
    const branded = matchesAny(text, LIQUID_BRAND);
    if (branded) return { ok: false, reason: 'brand on the bottle ("' + branded + '")' };
  }

  return { ok: true, licence: licence, title: title, description: description, info: info, meta: meta };
}

function score(product, page, verdict) {
  const info = verdict.info;
  const titleLower = String(page.title || '').toLowerCase()
    .replace(/^file:/, '')
    .replace(/\.(jpg|jpeg|png|webp)$/, '');
  const keys = KEYS[product.id] || [];
  let value = 0;

  if (keys.some(function (k) { return titleLower.indexOf(k) !== -1; })) value += 4;
  const words = titleLower.split(/[^a-z]+/).filter(Boolean);
  if (words.length <= 3) value += 2;          /* simple product shot */
  if (words.length > 6) value -= 1;
  const ratio = info.width / info.height;
  if (ratio >= 0.75 && ratio <= 1.7) value += 1;
  if (info.width >= 1600) value += 0.5;
  value += Math.max(0, 4 - (page.index || 0)) * 0.2; /* search rank */
  return value;
}

async function download(title) {
  const name = String(title).replace(/^File:/, '');
  const url = FILE_PATH + encodeURIComponent(name) + '?width=' + THUMB_WIDTH;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error('download HTTP ' + res.status);

  const type = String(res.headers.get('content-type') || '').toLowerCase();
  if (type.indexOf('image/') !== 0) throw new Error('not an image: ' + type);

  const buffer = Buffer.from(await res.arrayBuffer());
  const ext = type.indexOf('png') !== -1 ? 'png'
    : type.indexOf('webp') !== -1 ? 'webp'
    : 'jpg';
  return { buffer: buffer, ext: ext };
}

/* ============================================================
   Output: credits.json + image-credits.html
   ============================================================ */

function loadState() {
  try {
    const state = JSON.parse(fs.readFileSync(CREDITS_JSON, 'utf8'));
    if (!state || typeof state !== 'object') throw new Error('bad state');
    state.images = state.images || {};
    state.misses = state.misses || {};
    return state;
  } catch (err) {
    return { images: {}, misses: {} };
  }
}

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function writeCreditsHtml(state) {
  const rows = Object.keys(state.images)
    .map(Number)
    .sort(function (a, b) { return a - b; })
    .map(function (id) {
      const entry = state.images[id];
      const licence = entry.licenseUrl
        ? '<a href="' + esc(entry.licenseUrl) + '" rel="license noopener" target="_blank">' + esc(entry.license) + '</a>'
        : esc(entry.license);
      return '            <tr>' +
        '\n              <td data-label="Product">' + esc(entry.name) + '</td>' +
        '\n              <td data-label="Photo"><img class="credits-thumb" src="' + esc(entry.file) +
        '" alt="Photo used for ' + esc(entry.name) + '" width="96" height="72" loading="lazy"></td>' +
        '\n              <td data-label="Author">' + esc(entry.author || 'Unknown') + '</td>' +
        '\n              <td data-label="Source"><a href="' + esc(entry.source) +
        '" rel="noopener" target="_blank">Wikimedia Commons</a></td>' +
        '\n              <td data-label="Licence">' + licence + '</td>' +
        '\n            </tr>';
    });

  const misses = Object.keys(state.misses).map(Number).sort(function (a, b) { return a - b; });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="Attribution for the product photographs used on the VPNexues shop - source, author and licence.">
  <title>Image Credits | VPNexues</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <!-- ==================== HEADER / NAVIGATION ==================== -->
  <header class="site-header">
    <div class="container nav-wrapper">
      <a class="brand" href="index.html#home" aria-label="VPNexues home">
        <span class="brand-mark" aria-hidden="true">V</span>
        <span class="brand-name">VPNexues</span>
      </a>

      <button class="menu-toggle" id="menuToggle" aria-expanded="false" aria-controls="mainNav" aria-label="Open navigation menu">
        <span class="menu-toggle-bar"></span>
        <span class="menu-toggle-bar"></span>
        <span class="menu-toggle-bar"></span>
      </button>

      <nav class="main-nav" id="mainNav" aria-label="Primary navigation">
        <ul class="nav-list">
          <li><a class="nav-link" href="index.html#home">Home</a></li>
          <li><a class="nav-link" href="index.html#products">Products</a></li>
          <li><a class="nav-link" href="index.html#why-choose-us">Why Choose Us</a></li>
          <li><a class="nav-link" href="about.html">About Us</a></li>
          <li><a class="nav-link nav-link-active" href="shop.html">Shop</a></li>
          <li><a class="nav-link" href="index.html#inquiry">B2B Inquiry</a></li>
          <li><a class="nav-link nav-link-button" href="index.html#inquiry">Get a Quote</a></li>
        </ul>
      </nav>
    </div>
  </header>

  <main>
    <section class="hero about-hero">
      <div class="container about-hero-content">
        <p class="eyebrow hero-animate" style="--delay: 0s;">Attribution</p>
        <h1 class="hero-animate" style="--delay: 0.12s;">Image Credits</h1>
        <p class="about-tagline hero-animate" style="--delay: 0.24s;">
          Every product photograph on this site, with its author, source and licence.
        </p>
      </div>
    </section>

    <section class="section" id="credits">
      <div class="container">
        <div class="section-heading">
          <p class="section-intro">
            Product photographs are downloaded from Wikimedia Commons and stored on
            this server (they are not hotlinked). They are used under the licences
            listed below: CC0, public domain, CC BY or CC BY-SA only.
          </p>
        </div>

        <div class="credits-wrap">
          <table class="credits-table">
            <caption class="visually-hidden">Product photograph credits</caption>
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Photo</th>
                <th scope="col">Author</th>
                <th scope="col">Source</th>
                <th scope="col">Licence</th>
              </tr>
            </thead>
            <tbody>
${rows.length ? rows.join('\n') : '              <tr><td colspan="5">No photographs yet.</td></tr>'}
            </tbody>
          </table>
        </div>

${misses.length ? `        <div class="credits-missing">
          <h2>Products with no photo</h2>
          <p class="section-intro">No suitable freely-licensed photograph of the raw product was
          found on Wikimedia Commons for these, so a standard black-and-white “No image” placeholder is used instead.</p>
          <ul class="credits-missing-list">
${misses.map(function (id) {
  const entry = state.misses[id];
  return '            <li><strong>' + esc(entry.name) + '</strong> &mdash; ' + esc(entry.reason) + '</li>';
}).join('\n')}
          </ul>
        </div>
` : ''}      </div>
    </section>
  </main>

  <!-- ==================== FOOTER ==================== -->
  <footer class="site-footer">
    <div class="container footer-layout">
      <div class="footer-brand">
        <p class="footer-logo">VPNexues</p>
        <p class="footer-text">
          Importing and exporting organic fruits and vegetables with care,
          quality, and global reach.
        </p>
      </div>

      <div class="footer-links">
        <h3>Quick Links</h3>
        <ul>
          <li><a href="index.html#home">Home</a></li>
          <li><a href="index.html#products">Products</a></li>
          <li><a href="index.html#why-choose-us">Why Choose Us</a></li>
          <li><a href="about.html">About Us</a></li>
          <li><a href="shop.html">Shop</a></li>
          <li><a href="index.html#inquiry">B2B Inquiry</a></li>
          <li><a href="image-credits.html" aria-current="page">Image Credits</a></li>
        </ul>
      </div>

      <div class="footer-contact">
        <h3>Contact</h3>
        <p>Email: <a href="mailto:support@vpnexues.com">support@vpnexues.com</a></p>
        <p><span class="footer-label">Singapore:</span> <a href="tel:+6588040901">+65 8804 0901</a></p>
        <p><span class="footer-label">Sri Lanka:</span> <a href="tel:+94742613735">+94 74 261 3735</a></p>
        <p><span class="footer-label">India:</span> <a href="tel:+917810077636">+91 78100 77636</a></p>
        <p>Worldwide Import &amp; Export</p>
      </div>
    </div>

    <div class="container footer-bottom">
      <p>&copy; <span id="currentYear"></span> VPNexues. All rights reserved.</p>
      <p class="footer-small">Organic fruits and vegetables for retail, wholesale, and export.</p>
    </div>
  </footer>

  <script src="script.js"></script>
</body>
</html>
`;

  fs.writeFileSync(CREDITS_HTML, html, 'utf8');
}

/* ============================================================
   Main
   ============================================================ */

async function main() {
  const args = process.argv.slice(2);
  const force = args.indexOf('--force') !== -1;
  const dryRun = args.indexOf('--dry-run') !== -1;
  const onlyAt = args.indexOf('--only');
  const only = onlyAt !== -1 ? Number(args[onlyAt + 1]) : null;

  const products = loadProducts();
  const state = loadState();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  /* Photos already used by another product must stay unique. */
  const usedTitles = {};
  Object.keys(state.images).forEach(function (id) {
    if (only !== null && Number(id) === only) return;
    if (state.images[id].title) usedTitles[state.images[id].title] = true;
  });

  const okList = [];
  const missList = [];

  function note(list, entry) {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === entry.id) { list[i] = entry; return; }
    }
    list.push(entry);
  }

  /* Searches every query for one product and records the outcome.
     Returns 'ok', 'miss' or 'error'. */
  async function processProduct(product) {
    const current = state.images[product.id];
    const currentFile = current ? path.join(ROOT, current.file) : null;

    try {
      const queries = queriesFor(product);
      let pages = [];
      let best = null;

      for (let qi = 0; qi < queries.length; qi++) {
        pages = await searchQuery(queries[qi]);
        for (let c = 0; c < pages.length; c++) {
          const verdict = classify(product, pages[c], usedTitles);
          if (!verdict.ok) continue;
          const value = score(product, pages[c], verdict);
          if (!best || value > best.value) best = { page: pages[c], verdict: verdict, value: value };
        }
        if (best) break;
        if (qi < queries.length - 1) await sleep(DELAY_MS);
      }

      if (!best) {
        /* Report the most common reason so the list is useful. */
        const counts = {};
        pages.forEach(function (page) {
          const reason = classify(product, page, usedTitles).reason;
          counts[reason] = (counts[reason] || 0) + 1;
        });
        const top = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0];
        const reason = pages.length
          ? (top || 'no suitable photo') + ' (' + pages.length + ' results checked)'
          : 'no results on Wikimedia Commons';

        delete state.images[product.id];
        state.misses[product.id] = { name: product.name, reason: reason };
        if (current && fs.existsSync(currentFile)) fs.unlinkSync(currentFile);
        if (current && current.title) delete usedTitles[current.title];

        note(missList, { id: product.id, name: product.name, reason: reason });
        console.log('NO PHOTO - ' + reason);
        return 'miss';
      }

      const verdict = best.verdict;

      if (dryRun) {
        console.log('WOULD USE: ' + verdict.title + '  [' + verdict.licence + ']');
        return 'ok';
      }

      const downloaded = await download(verdict.title);
      const filename = product.id + '-' + slug(product.name) + '.' + downloaded.ext;
      const relative = 'images/products/' + filename;
      fs.writeFileSync(path.join(OUT_DIR, filename), downloaded.buffer);

      const size = imageSize(downloaded.buffer) || { width: null, height: null };
      const author = stripHTML(verdict.meta.Artist && verdict.meta.Artist.value) ||
        stripHTML(verdict.meta.Credit && verdict.meta.Credit.value) ||
        'Unknown';

      state.images[product.id] = {
        name: product.name,
        file: relative,
        title: verdict.title,
        source: 'https://commons.wikimedia.org/wiki/' +
          verdict.title.replace(/ /g, '_'),
        author: author,
        license: stripHTML(verdict.licence),
        licenseUrl: stripHTML(verdict.meta.LicenseUrl && verdict.meta.LicenseUrl.value),
        width: size.width,
        height: size.height
      };
      delete state.misses[product.id];
      usedTitles[verdict.title] = true;

      if (current && current.file !== relative) {
        const oldPath = path.join(ROOT, current.file);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }

      note(okList, { id: product.id, name: product.name, file: relative, licence: state.images[product.id].license });
      for (let i = missList.length - 1; i >= 0; i--) {
        if (missList[i] && missList[i].id === product.id) missList.splice(i, 1);
      }
      console.log('OK (' + state.images[product.id].license + ', ' + size.width + 'x' + size.height + ')');
      return 'ok';
    } catch (err) {
      state.misses[product.id] = { name: product.name, reason: 'error: ' + err.message };
      note(missList, { id: product.id, name: product.name, reason: 'error: ' + err.message });
      console.log('ERROR - ' + err.message);
      return 'error';
    }
  }

  const errored = [];

  for (let i = 0; i < products.length; i++) {
    const product = products[i];

    if (only !== null && product.id !== only) continue;

    const current = state.images[product.id];
    const currentFile = current ? path.join(ROOT, current.file) : null;
    if (!force && only === null && current && fs.existsSync(currentFile)) {
      continue; /* already have it */
    }

    process.stdout.write(
      '[' + (i + 1) + '/' + products.length + '] ' + product.name + ' ... '
    );

    const result = await processProduct(product);
    if (result === 'error') errored.push(product);

    await sleep(DELAY_MS);
  }

  /* Second chance for products that hit a transient API error. */
  if (errored.length) {
    console.log('\nRetrying ' + errored.length + ' product(s) that hit an API error...');
    await sleep(5000);
    for (let r = 0; r < errored.length; r++) {
      process.stdout.write('[retry ' + (r + 1) + '/' + errored.length + '] ' +
        errored[r].name + ' ... ');
      const result = await processProduct(errored[r]);
      if (result === 'error') console.log('STILL FAILED');
      await sleep(DELAY_MS);
    }
  }

  if (!dryRun) {
    fs.writeFileSync(CREDITS_JSON, JSON.stringify(state, null, 2) + '\n', 'utf8');
    writeCreditsHtml(state);
    patchProducts(state.images, state.misses);
  }

  /* ---------------- Report ---------------- */

  const allMisses = Object.keys(state.misses).map(Number).sort(function (a, b) { return a - b; });

  console.log('\n============================================================');
  console.log('Photographs: ' + Object.keys(state.images).length + ' of ' + products.length +
    ' products   |   no photo: ' + allMisses.length);
  console.log('============================================================');

  if (missList.length) {
    console.log('\nNo photo found for:');
    missList.forEach(function (m) {
      console.log('  - ' + m.name + ' (id ' + m.id + '): ' + m.reason);
    });
  }

  if (allMisses.length) {
    console.log('\nProducts still using the artwork:');
    allMisses.forEach(function (id) {
      console.log('  - ' + state.misses[id].name + ' (id ' + id + '): ' + state.misses[id].reason);
    });
  }

  if (dryRun) console.log('\n(dry run: nothing written)');
}

/* Only run when executed directly, so tests can require() this file. */
if (require.main === module) {
  main().catch(function (err) {
    console.error('\nFailed: ' + (err && err.stack || err));
    process.exit(1);
  });
}

module.exports = {
  classify: classify,
  hasWord: hasWord,
  licenceAllowed: licenceAllowed,
  writeCreditsHtml: writeCreditsHtml,
  patchProducts: patchProducts,
  QUERIES: QUERIES,
  KEYS: KEYS,
  PREPARED: PREPARED,
  JUNK: JUNK,
  IN_FIELD: IN_FIELD,
  PACKAGING: PACKAGING
};
