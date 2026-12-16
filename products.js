/* ============================================================
   products.js — product catalogue for shop.html
   ------------------------------------------------------------
   Loaded BEFORE shop.js, which reads the PRODUCTS array.

   Shape of one entry (do not change the field names):
     id        - unique number
     name      - product name shown on the card
     unit      - how it is sold (e.g. "5 kg box")
     category  - "Vegetables" | "Fruits" | "Groceries"
     inStock   - true  -> "Add to cart" is usable
                 false -> card shows "Out of stock", button disabled

   NOTE: These are SAMPLE entries. Replace the data below with your
   real products — shop.html / shop.js do not need any changes.
   Prices are never stored here: the shop always shows
   "Price on request".
   ============================================================ */

const PRODUCTS = [
  /* ---------- Vegetables ---------- */
  { id: 1,  name: "Organic Tomato",        unit: "5 kg box",    category: "Vegetables", inStock: true },
  { id: 2,  name: "Organic Carrot",        unit: "10 kg bag",   category: "Vegetables", inStock: true },
  { id: 3,  name: "Organic Onion",         unit: "10 kg bag",   category: "Vegetables", inStock: true },
  { id: 4,  name: "Organic Potato",        unit: "20 kg sack",  category: "Vegetables", inStock: true },
  { id: 5,  name: "Organic Spinach",       unit: "1 kg bunch",  category: "Vegetables", inStock: true },
  { id: 6,  name: "Organic Cauliflower",   unit: "5 kg crate",  category: "Vegetables", inStock: false },
  { id: 7,  name: "Organic Green Chilli",  unit: "1 kg pack",   category: "Vegetables", inStock: true },
  { id: 8,  name: "Organic Beetroot",      unit: "10 kg bag",   category: "Vegetables", inStock: true },
  { id: 9,  name: "Organic Cucumber",      unit: "5 kg crate",  category: "Vegetables", inStock: true },
  { id: 10, name: "Organic Okra",          unit: "1 kg pack",   category: "Vegetables", inStock: false },

  /* ---------- Fruits ---------- */
  { id: 11, name: "Organic Banana",        unit: "13 kg box",   category: "Fruits", inStock: true },
  { id: 12, name: "Organic Mango",         unit: "5 kg crate",  category: "Fruits", inStock: true },
  { id: 13, name: "Organic Apple",         unit: "10 kg box",   category: "Fruits", inStock: true },
  { id: 14, name: "Organic Pineapple",     unit: "10 pcs crate", category: "Fruits", inStock: true },
  { id: 15, name: "Organic Pomegranate",   unit: "5 kg box",    category: "Fruits", inStock: true },
  { id: 16, name: "Organic Grapes",        unit: "5 kg carton", category: "Fruits", inStock: false },
  { id: 17, name: "Organic Sweet Lime",    unit: "10 kg box",   category: "Fruits", inStock: true },
  { id: 18, name: "Organic Papaya",        unit: "10 pcs crate", category: "Fruits", inStock: true },
  { id: 19, name: "Organic Guava",         unit: "5 kg box",    category: "Fruits", inStock: true },
  { id: 20, name: "Organic Strawberry",    unit: "1 kg punnet", category: "Fruits", inStock: false },

  /* ---------- Groceries ---------- */
  { id: 21, name: "Organic Rice",          unit: "25 kg sack",  category: "Groceries", inStock: true },
  { id: 22, name: "Organic Toor Dal",      unit: "5 kg bag",    category: "Groceries", inStock: true },
  { id: 23, name: "Organic Urad Dal",      unit: "5 kg bag",    category: "Groceries", inStock: true },
  { id: 24, name: "Organic Wheat",         unit: "25 kg sack",  category: "Groceries", inStock: true },
  { id: 25, name: "Organic Groundnut Oil", unit: "1 L bottle",  category: "Groceries", inStock: true },
  { id: 26, name: "Organic Turmeric",      unit: "500 g pack",  category: "Groceries", inStock: true },
  { id: 27, name: "Organic Chilli Powder", unit: "500 g pack",  category: "Groceries", inStock: false },
  { id: 28, name: "Organic Jaggery",       unit: "1 kg block",  category: "Groceries", inStock: true },
  { id: 29, name: "Organic Honey",         unit: "500 g jar",   category: "Groceries", inStock: true },
  { id: 30, name: "Organic Ragi Flour",    unit: "5 kg bag",    category: "Groceries", inStock: true }
];
