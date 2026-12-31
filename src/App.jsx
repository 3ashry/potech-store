import { useState, useEffect, useRef, Fragment } from "react";
import { RD_CSS, RHeader, BottomNav, MenuDrawer, RHome, RFooter, RShop, rdCatLabel } from "./redesign.jsx";
import { RProduct } from "./redesign-product.jsx";
import { RCart } from "./redesign-cart.jsx";

const SB_URL = "https://wljxplbcfoorqpoflcdz.supabase.co";
const SB_KEY = "sb_publishable_zsHh-eOarHI7BSGtuP6WWQ_PQ4ACoHG";
const WHATSAPP_NUMBER = "201034482071";
// Courier tracking page (Aramex). With a tracking number it opens that parcel.
const TRACK_URL = (awb) => awb
  ? `https://www.aramex.com/eg/ar/track/results?ShipmentNumber=${encodeURIComponent(awb)}`
  : "https://www.aramex.com/eg/ar/track/shipments";
const WHATSAPP_LINK = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("مرحبا اريد الاستفسار عن منتج")}`;
// WhatsApp message for the page the customer is on. On a product page it names
// the product, its code, price and link, so we know what they're asking about.
const whatsappLinkFor = (product) => {
  if (!product || !product.code) return WHATSAPP_LINK;
  const price = product.is_offer && product.offer_price ? product.offer_price : product.price;
  const url = `${window.location.origin}/products/${encodeURIComponent(String(product.code).toLowerCase())}`;
  const msg = [
    "مرحبا، عايز أستفسر عن المنتج ده:",
    product.name,
    `كود المنتج: ${product.code}`,
    price ? `السعر: ${Number(price).toLocaleString("en-US")} ج.م` : null,
    url,
  ].filter(Boolean).join("\n");
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
};
// Contact page details. Leave CONTACT_EMAIL empty to hide the email card.
const CONTACT_EMAIL = "support@protechstores.com";
// ─── Aramex shipping price (E-commerce Domestic price list, CAI) ──────────
// Zone per governorate.
const ARAMEX_ZONE = {
  'القاهرة':1,'القاهره':1,'الجيزة':1,'الجيزه':1,
  'الإسكندرية':2,'الاسكندريه':2,'الإسكندريه':2,'الاسكندرية':2,'بورسعيد':2,'بور سعيد':2,
  'الإسماعيلية':2,'الاسماعيليه':2,'الإسماعيليه':2,'الاسماعيلية':2,'السويس':2,
  'القليوبية':3,'القليوبيه':3,'المنوفية':3,'المنوفيه':3,'الشرقية':3,'الشرقيه':3,'الغربية':3,'الغربيه':3,
  'الدقهلية':3,'الدقهليه':3,'البحيرة':3,'البحيره':3,'دمياط':3,'كفر الشيخ':3,
  'الفيوم':4,'بني سويف':4,'المنيا':4,'أسيوط':4,'اسيوط':4,'سوهاج':4,
  'قنا':5,'الأقصر':5,'الاقصر':5,'أسوان':5,'اسوان':5,'البحر الأحمر':5,'البحر الاحمر':5,
  'جنوب سيناء':5,'الساحل الشمالي':5,'مرسي مطروح':5,'مطروح':5,
  'الوادي الجديد':6,
};
// EGP before fuel and VAT: [≤5kg, ≤10kg, ≤15kg, ≤25kg, each kg over 25].
const ARAMEX_RATES = {1:[55,65,75,85,4],2:[60,70,80,90,4],3:[65,75,85,95,4],4:[75,85,95,105,5],5:[85,95,105,115,5],6:[110,120,130,140,5]};
const ARAMEX_FUEL = 0.38, ARAMEX_VAT = 0.14, ARAMEX_COD_PCT = 0.005, ARAMEX_COD_FROM = 4000;
// "Open the shipment upon delivery" service: 5 EGP per shipment, subject to
// fuel and VAT like the rate itself. Every order allows opening.
const ARAMEX_OPEN_FEE = 5;
// Chargeable weight of a cart: the higher of total real weight and total
// volumetric weight (total cm³ ÷ 3000), rounded up to the next whole kg.
const cartChargeableKg = (cart, products) => {
  let kg = 0, cm3 = 0;
  for (const it of cart) {
    const p = products.find(x => x.id === it.id) || it;
    kg += (parseFloat(p.unit_weight_kg) || 0) * (it.qty || 1);
    cm3 += (parseFloat(p.unit_volume_cm3) || 0) * (it.qty || 1);
  }
  return Math.max(1, Math.ceil(Math.max(kg, cm3 / 3000)));
};
// Aramex price for one COD shipment: zone rate by weight + 5 EGP open-shipment
// fee, + 38% fuel, a 0.5%
// COD fee when the collected amount (subtotal + shipping) is over 4,000, all
// + 14% VAT. Solved for shipping so the COD fee includes the shipping itself.
const aramexShipping = (city, kg, subtotal) => {
  const r = ARAMEX_RATES[ARAMEX_ZONE[city] || 3];
  const base = kg <= 5 ? r[0] : kg <= 10 ? r[1] : kg <= 15 ? r[2] : kg <= 25 ? r[3] : r[3] + (kg - 25) * r[4];
  const noCod = (base + ARAMEX_OPEN_FEE) * (1 + ARAMEX_FUEL) * (1 + ARAMEX_VAT);
  if (subtotal + noCod <= ARAMEX_COD_FROM) return Math.ceil(noCod);
  const k = ARAMEX_COD_PCT * (1 + ARAMEX_VAT);
  return Math.ceil((noCod + k * subtotal) / (1 - k));
};
// Admin's Supabase Auth access token (set after login). Public reads/inserts use the
// publishable key; admin writes use this JWT so RLS can require an authenticated user.
let adminToken = null;

const adminSignIn = async (email, password) => {
  const res = await fetch(`${SB_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: SB_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !d.access_token) throw new Error("bad credentials");
  adminToken = d.access_token;
  try { localStorage.setItem("protech_admin_refresh", d.refresh_token); sessionStorage.setItem("protech_admin_unlocked", "1"); } catch {}
  return true;
};

const adminRefresh = async () => {
  let rt = null;
  try { rt = localStorage.getItem("protech_admin_refresh"); } catch {}
  if (!rt) return false;
  const res = await fetch(`${SB_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: SB_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: rt }),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !d.access_token) {
    adminToken = null;
    try { localStorage.removeItem("protech_admin_refresh"); sessionStorage.removeItem("protech_admin_unlocked"); } catch {}
    return false;
  }
  adminToken = d.access_token;
  try { localStorage.setItem("protech_admin_refresh", d.refresh_token); } catch {}
  return true;
};

const adminSignOut = () => {
  adminToken = null;
  try { localStorage.removeItem("protech_admin_refresh"); sessionStorage.removeItem("protech_admin_unlocked"); } catch {}
};

// Every request gets a time limit: the Facebook/Instagram in-app browser
// sometimes stalls a request forever, which left customers on an endless
// spinner. A stalled request is aborted and reported as an error instead.
const sb = async (path, opts = {}) => {
  const { prefer, timeout = 25000, ...fetchOpts } = opts;
  const doFetch = async (token) => {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeout) : null;
    try {
      return await fetch(`${SB_URL}/rest/v1/${path}`, {
        headers: {
          apikey: SB_KEY,
          Authorization: `Bearer ${token || SB_KEY}`,
          "Content-Type": "application/json",
          Prefer: prefer || "return=representation",
          ...opts.headers,
        },
        ...(ctrl ? { signal: ctrl.signal } : {}),
        ...fetchOpts,
      });
    } catch (e) {
      if (e?.name === "AbortError") throw new Error("SB_TIMEOUT");
      throw e;
    } finally { if (timer) clearTimeout(timer); }
  };
  let res = await doFetch(adminToken);
  // If the admin JWT has expired (401 / PGRST303), refresh it once and retry — and if
  // the refresh fails, retry with the public key so customer actions (like ordering)
  // never break just because an admin session expired.
  if (res.status === 401 && adminToken) {
    const ok = await adminRefresh();
    res = await doFetch(ok ? adminToken : null);
  }
  if (!res.ok) { const t = await res.text(); const err = new Error(t); err.status = res.status; throw err; }
  return res.json().catch(() => null);
};

// Uploads are admin-only (storage RLS checks is_admin()), so they need the admin
// session from edit mode. If it has expired, refresh it once and retry.
const sbUpload = async (bucket, path, file) => {
  const send = () => fetch(`${SB_URL}/storage/v1/object/${bucket}/${path}`, {
    method: "POST",
    headers: { apikey: SB_KEY, Authorization: `Bearer ${adminToken || SB_KEY}`, "Content-Type": file.type, "x-upsert": "true" },
    body: file,
  });
  let res = await send();
  if (!res.ok && [400, 401, 403].includes(res.status)) {
    const txt = await res.clone().text().catch(() => "");
    if (/jwt|expired|unauthori|invalid.*token/i.test(txt) && await adminRefresh()) res = await send();
  }
  if (!res.ok) throw new Error(await res.text());
  return `${SB_URL}/storage/v1/object/public/${bucket}/${path}`;
};

const mkCode = () => "ORD-" + Math.random().toString(36).substring(2, 7).toUpperCase();
const fmtEGP = (n) => new Intl.NumberFormat("ar-EG").format(Math.round(n));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const optimizeImg = (url, width = 600) => {
  if (!url || !url.includes('supabase.co')) return url;
  return `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=${width}&output=webp&q=80`;
};
// Resize + re-encode an image File in the browser so uploads stay small (avoids the
// storage "Payload too large" limit and keeps the store fast). Returns a JPEG Blob.
const compressImage = (file, maxW = 1600, quality = 0.82) => new Promise((resolve, reject) => {
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    URL.revokeObjectURL(url);
    const scale = Math.min(1, maxW / (img.width || maxW));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    canvas.toBlob(b => b ? resolve(b) : reject(new Error("compress failed")), "image/jpeg", quality);
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image load failed")); };
  img.src = url;
});

const getSessionId = () => {
  let sid = sessionStorage.getItem('protech_session');
  if (!sid) {
    sid = crypto.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2));
    sessionStorage.setItem('protech_session', sid);
  }
  return sid;
};
const logAnalytics = (eventType, extra = {}) => {
  try {
    fetch(`${SB_URL}/rest/v1/analytics_events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, Prefer: 'return=minimal' },
      body: JSON.stringify({ event_type: eventType, session_id: getSessionId(), ...extra })
    }).catch(() => {});
  } catch (e) {}
};

const PRODUCTS_CACHE_KEY = "protech_products_cache_v1";

// Phone input helpers: customers type Arabic digits (٠١٢…), spaces, dashes or
// +20. phoneDigits() runs while typing (digits only, Arabic → Latin);
// normEgMobile() runs on blur and turns +20 / 0020 / missing leading 0 into 01XXXXXXXXX.
const phoneDigits = (v) => String(v || "")
  .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
  .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
  .replace(/[^0-9]/g, "");
const normEgMobile = (v) => {
  let d = phoneDigits(v);
  if (d.startsWith("0020") && d.length === 14) d = "0" + d.slice(4);
  else if (d.startsWith("20") && d.length === 12) d = "0" + d.slice(2);
  else if (d.startsWith("1") && d.length === 10) d = "0" + d;
  return d;
};

const CATS = [
  { id: "electric",  ar: "أدوات كهربائية",    en: "Electric Tools",      icon: "bolt" },
  { id: "battery",   ar: "أدوات بطارية",      en: "Battery Tools",       icon: "battery" },
  { id: "hand",      ar: "عدد يدوية",         en: "Hand Tools",          icon: "wrench" },
  { id: "measuring", ar: "أدوات قياس",        en: "Measuring Tools",     icon: "ruler" },
  { id: "safety",    ar: "أدوات السلامة",     en: "Safety Tools",        icon: "helmet" },
  { id: "car",       ar: "أدوات السيارات",    en: "Car Tools",           icon: "car" },
  { id: "garden",    ar: "أدوات الحدائق",     en: "Gardening Tools",     icon: "leaf" },
  { id: "sets",      ar: "اطقم أدوات وكومبو", en: "Tool Sets & Combos",  icon: "case" },
  { id: "accessories", ar: "اكسسوارات ولقم",   en: "Accessories & Bits",  icon: "case" },
  { id: "new",       ar: "وصل حديثاً",        en: "New Arrivals",        icon: "star" },
  { id: "offers",    ar: "عروض اليوم",        en: "Daily Offers",        icon: "tag" },
];
// "Top selling this month": these always come first, in this order; the rest
// follow by pieces sold (ranking from the top_selling_codes() DB function).
const PINNED_TOP_SELLING = ['thkthp41667','tckli20595','tckli202598','tckli20358','tckli20273','tckli20256','tidli20558','tidli20668','tdli12456'];
const PINNED_BATTERY = ['tagli271532','trhli202689','th2130016','wcdp522'];
const PINNED_ELECTRIC = ['td45658','tg10711556','tg10911576','tws10501','th118366'];
// Featured combos — appear first in the Home Combos carousel AND at the top
// of the "Tool Sets & Combos" (sets) category on the shop page.
const PINNED_SETS = ['tg1091366+tg10911576','tckli202598','thkthp41677','thkthp41667','tckli20358','tckli20286','tckli20256'];

/* ─── Accessory rules ─────────────────────────────────────────────────────────
   Category-aware complementary suggestions. If a customer's cart contains a
   drill, we suggest drill bits; angle grinder → cutting/grinding discs; car
   tool → other car/garden tools. Rules are checked in order — first match's
   suggestions land at the top of the strip.

   Add more rules here as the catalogue grows (e.g. chainsaws → chains). */
const _prodCats = (p) => Array.isArray(p?.categories) ? p.categories : (p?.category ? [p.category] : []);
const _prodPrice = (p) => Number(p?.is_offer && p?.offer_price ? p.offer_price : p?.price) || 0;
const _hasWord = (name, patterns) => {
  const s = String(name || '');
  return patterns.some(re => re.test(s));
};

// Names commonly used for the accessory types.
const _BIT_WORDS  = [/بنطه/, /بنط/, /بيت/, /\bbit\b/i, /\bbits\b/i, /دريل/, /رأس/];
const _DISC_WORDS = [/قرص/, /اقراص/, /أقراص/, /\bdisc\b/i, /\bdiscs\b/i, /صنفره/, /قطع/, /تلميع/, /حجر/, /اسطوانه/, /أسطوانه/, /\bstone\b/i, /\bwheel\b/i];

const ACCESSORY_RULES = [
  {
    // Drills — matches individual drills, drill sets (طقم شنيور), and combos
    // that contain a drill. We check both the code prefix AND the product name
    // so sets/combos like THKTHP41667 ("طقم شنيور 166ق") and TCKLI (combo kits)
    // trigger too. TDSLI (screwdrivers) is intentionally excluded from the
    // code-prefix path — but a "شنيور" in the name still counts.
    name: 'drill→bits',
    match: (p) => {
      const c = String(p.code || '').toUpperCase();
      const codeIsDrill = /^T[I]?DLI/.test(c) || (/^TD\d/.test(c) && !/^TDSLI/.test(c)) || /^TID/.test(c);
      const nameIsDrill = _hasWord(p.name, [/شنيور/, /دريل/, /\bdrill\b/i, /هلتى/, /هلتي/]);
      return codeIsDrill || nameIsDrill;
    },
    pick: (p, all) => all
      .filter(x => x.id !== p.id && /^TAC/i.test(x.code || '') && _hasWord(x.name, _BIT_WORDS))
      .sort((a, b) => _prodPrice(a) - _prodPrice(b)),
  },
  {
    // Angle grinders — matches individual grinders, grinder sets, and combos.
    // Same principle: code prefix OR "صاروخ" in the name catches everything.
    name: 'grinder→discs',
    match: (p) => {
      const c = String(p.code || '').toUpperCase();
      const codeIsGrinder = /^TAG/.test(c) || /^TG\d/.test(c);
      const nameIsGrinder = _hasWord(p.name, [/صاروخ/, /\bgrinder\b/i]);
      return codeIsGrinder || nameIsGrinder;
    },
    pick: (p, all) => all
      .filter(x => x.id !== p.id && /^TAC/i.test(x.code || '') && _hasWord(x.name, _DISC_WORDS))
      .sort((a, b) => _prodPrice(a) - _prodPrice(b)),
  },
  {
    // Car tools — suggest cheaper car tools, then garden tools.
    name: 'car→more-car-or-garden',
    match: (p) => _prodCats(p).includes('car'),
    pick: (p, all) => {
      const same = all.filter(x => x.id !== p.id && _prodCats(x).includes('car'));
      const cross = all.filter(x => x.id !== p.id && !_prodCats(x).includes('car') && _prodCats(x).includes('garden'));
      const myPrice = _prodPrice(p);
      const cheapFirst = arr => arr.sort((a, b) => _prodPrice(a) - _prodPrice(b));
      // Prefer items strictly cheaper than the anchor product — easier add-ons.
      const cheaperSame = cheapFirst(same.filter(x => _prodPrice(x) < myPrice));
      const restSame = cheapFirst(same.filter(x => _prodPrice(x) >= myPrice));
      return [...cheaperSame, ...restSame, ...cheapFirst(cross)];
    },
  },
  {
    // Garden tools — mirror of the car rule.
    name: 'garden→more-garden-or-car',
    match: (p) => _prodCats(p).includes('garden'),
    pick: (p, all) => {
      const same = all.filter(x => x.id !== p.id && _prodCats(x).includes('garden'));
      const cross = all.filter(x => x.id !== p.id && !_prodCats(x).includes('garden') && _prodCats(x).includes('car'));
      const cheapFirst = arr => arr.sort((a, b) => _prodPrice(a) - _prodPrice(b));
      return [...cheapFirst(same), ...cheapFirst(cross)];
    },
  },
];

function accessoriesFor(items, allProducts) {
  const ctx = Array.isArray(items) ? items : [items];
  const out = [];
  const seen = new Set();
  for (const it of ctx) {
    if (!it) continue;
    for (const rule of ACCESSORY_RULES) {
      if (!rule.match(it)) continue;
      for (const p of rule.pick(it, allProducts)) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        out.push(p);
      }
    }
  }
  return out;
}

/* ─── Smart cross-sell suggestions ────────────────────────────────────────────
   Given cart items (or the currently-viewed product) and the full product
   catalogue, return up to `limit` products to suggest. Priority order:
     1. Admin-marked "suggested" products (⭐)
     2. Accessory rules (drill→bits, grinder→discs, car→more-car/garden…)
     3. Same brand as context items
     4. Same category as context items
   Filters out: out-of-stock, unpublished, current product, already-in-cart.
   Within each tier, cheaper products come first (easier add-on). */
/* A product is available when it's in stock, or when the admin switched on
   "available on order" for it (kept at Elashry's warehouse). Customers see
   both exactly the same; only the dashboard tells them apart. Every other
   product at 0 stock stays out of stock. */
const canOrder = p => !!p && (Number(p.qty || 0) > 0 || p.on_order === true);

function smartSuggestions(contextItems, allProducts, { limit = 4, excludeIds = [] } = {}) {
  if (!Array.isArray(allProducts) || !allProducts.length) return [];
  const ctx = Array.isArray(contextItems) ? contextItems : [contextItems];
  const excl = new Set([...excludeIds, ...ctx.map(i => i?.id).filter(Boolean)]);
  const brands = new Set(ctx.map(i => (i?.brand || '').toLowerCase()).filter(Boolean));
  const cats = new Set();
  for (const it of ctx) {
    const c = Array.isArray(it?.categories) ? it.categories : (it?.category ? [it.category] : []);
    c.forEach(x => cats.add(x));
  }
  const eligible = allProducts.filter(p =>
    p && !excl.has(p.id)
    && (p.is_published !== false)
    && canOrder(p)
  );
  const priceOf = p => Number(p.is_offer && p.offer_price ? p.offer_price : p.price) || 0;
  const cheapFirst = arr => arr.sort((a, b) => priceOf(a) - priceOf(b));
  const seen = new Set();
  const take = (list) => list.filter(p => { if (seen.has(p.id)) return false; seen.add(p.id); return true; });

  const tier1 = cheapFirst(eligible.filter(p => p.is_suggested === true));
  // Accessory tier: rule-based (drill→bits, grinder→discs, car→more-car/garden).
  // Filter through `eligible` to keep the out-of-stock / already-in-cart guarantees.
  const eligibleIds = new Set(eligible.map(p => p.id));
  const tier2 = accessoriesFor(ctx, allProducts).filter(p => eligibleIds.has(p.id));
  const tier3 = cheapFirst(eligible.filter(p => (p.brand || '').toLowerCase() && brands.has((p.brand || '').toLowerCase())));
  const tier4 = cheapFirst(eligible.filter(p => {
    const c = Array.isArray(p.categories) ? p.categories : (p.category ? [p.category] : []);
    return c.some(x => cats.has(x));
  }));
  return take([...tier1, ...tier2, ...tier3, ...tier4]).slice(0, limit);
}

/* ─── "Frequently bought together" bundle for a product ───────────────────
   Admin sets `bundle_with` on a product: an array of companion product codes.
   We resolve those codes to product objects, filtering out anything missing,
   out-of-stock, unpublished, or the product itself. */
function bundleCompanions(product, allProducts) {
  if (!product || !Array.isArray(allProducts)) return [];
  const raw = product.bundle_with;
  const codes = Array.isArray(raw) ? raw : (typeof raw === 'string' ? raw.split(/[,\s]+/) : []);
  const clean = codes.map(c => String(c || '').trim().toUpperCase()).filter(Boolean);
  if (!clean.length) return [];
  const byCode = new Map(allProducts.map(p => [String(p.code || '').toUpperCase(), p]));
  const out = [];
  for (const c of clean) {
    const p = byCode.get(c);
    if (!p) continue;
    if (p.id === product.id) continue;
    if (p.is_published === false) continue;
    if (!canOrder(p)) continue;
    out.push(p);
  }
  return out.slice(0, 3);
}

/* ─── Related accessories rail — admin-set list ──────────────────────────────
   Admin sets `accessories_with` on a product: comma-separated codes.
   Storefront resolves them into products (any number). If the field is empty
   or the admin hasn't populated it, we fall back to rule-based accessories
   detection (drill → bits, grinder → discs, …). */
function relatedAccessories(product, allProducts) {
  if (!product || !Array.isArray(allProducts)) return [];
  const raw = product.accessories_with;
  const codes = Array.isArray(raw) ? raw : (typeof raw === 'string' ? raw.split(/[,\s]+/) : []);
  const clean = codes.map(c => String(c || '').trim().toUpperCase()).filter(Boolean);
  const byCode = new Map(allProducts.map(p => [String(p.code || '').toUpperCase(), p]));
  const isEligible = p => p && p.id !== product.id && (p.is_published !== false) && canOrder(p);
  if (clean.length) {
    const out = [];
    const seen = new Set();
    for (const c of clean) {
      const p = byCode.get(c);
      if (!p || seen.has(p.id)) continue;
      if (!isEligible(p)) continue;
      seen.add(p.id);
      out.push(p);
    }
    if (out.length) return out;
  }
  // Fallback — rule-based accessories detection.
  return accessoriesFor(product, allProducts).filter(isEligible);
}

/* ─── Compact suggestion strip UI ─────────────────────────────────────────── */
const SuggestionStrip = ({ items, onAdd, navigate, title = 'قد يعجبك أيضاً', dense = false }) => {
  if (!items || !items.length) return null;
  return (
    <div style={{margin:'12px 0', padding: dense ? '10px 12px' : '14px 16px', background:'var(--bg-2)', border:'1px solid var(--line)', borderRadius:'var(--radius)'}}>
      <div style={{fontWeight:800, fontSize:'0.85rem', marginBottom:8, display:'flex', alignItems:'center', gap:6}}>
        <span>💡</span><span>{title}</span>
      </div>
      <div style={{display:'flex', gap:8, overflowX:'auto', paddingBottom:4, scrollSnapType:'x mandatory'}}>
        {items.map(p => {
          const thumb = Array.isArray(p.images) ? p.images[0] : null;
          const price = Number(p.is_offer && p.offer_price ? p.offer_price : p.price) || 0;
          return (
            <div key={p.id} style={{flex:'0 0 140px', scrollSnapAlign:'start', background:'var(--bg)', border:'1px solid var(--line)', borderRadius:'var(--radius)', overflow:'hidden', display:'flex', flexDirection:'column', cursor:'pointer'}}
                 onClick={()=>navigate?.('product', { product: p })}>
              <div style={{width:'100%', aspectRatio:'1/1', background:'var(--bg-2)', position:'relative'}}>
                {thumb ? <img src={optimizeImg(thumb, 200)} alt={p.name} style={{position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'contain', padding:4}}/> : null}
              </div>
              <div style={{padding:'6px 8px', display:'flex', flexDirection:'column', gap:4}}>
                <div style={{fontSize:'0.7rem', fontWeight:700, lineHeight:1.3, height:'2.5em', overflow:'hidden'}}>{p.name}</div>
                <div style={{fontWeight:900, fontSize:'0.8rem', fontFamily:'var(--f-mono)', color:'var(--brand)'}}>{fmtEGP(price)} ج.م</div>
                <button className="btn btn-primary" style={{border:0, padding:'5px 8px', fontSize:'0.72rem'}} onClick={(e)=>{e.stopPropagation(); onAdd?.(p);}}>+ أضف</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ─── "Buy it with" (frequently bought together) — bundle row ────────────── */
const BundleRow = ({ product, companions, onAdd }) => {
  if (!companions || !companions.length) return null;
  const priceOf = p => Number(p.is_offer && p.offer_price ? p.offer_price : p.price) || 0;
  const bundleTotal = priceOf(product) + companions.reduce((s,p)=>s+priceOf(p), 0);
  const addAll = () => { onAdd?.(product); companions.forEach(p => onAdd?.(p)); };
  return (
    <div style={{margin:'20px 0', padding:'16px', background:'var(--brand-soft)', border:`1.5px solid var(--brand)`, borderRadius:'var(--radius)'}}>
      <div style={{fontWeight:900, fontSize:'0.95rem', marginBottom:12, display:'flex', alignItems:'center', gap:6}}>
        <span>🎁</span><span>اشتريها مع</span>
      </div>
      <div style={{display:'flex', gap:10, flexWrap:'wrap', alignItems:'stretch'}}>
        {[product, ...companions].map((p, idx) => {
          const thumb = Array.isArray(p.images) ? p.images[0] : null;
          return (
            <Fragment key={p.id}>
              {idx > 0 && <div style={{alignSelf:'center', fontSize:'1.5rem', fontWeight:900, color:'var(--brand)'}}>+</div>}
              <div style={{flex:'1 1 120px', minWidth:120, background:'var(--bg)', border:'1px solid var(--line)', borderRadius:'var(--radius)', overflow:'hidden', display:'flex', flexDirection:'column'}}>
                <div style={{width:'100%', aspectRatio:'1/1', background:'var(--bg-2)', position:'relative'}}>
                  {thumb ? <img src={optimizeImg(thumb, 200)} alt={p.name} style={{position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'contain', padding:4}}/> : null}
                </div>
                <div style={{padding:'6px 8px', fontSize:'0.72rem', fontWeight:700, lineHeight:1.3, minHeight:'2.5em'}}>{p.name}</div>
                <div style={{padding:'0 8px 8px', fontWeight:900, fontSize:'0.8rem', fontFamily:'var(--f-mono)', color:'var(--brand)'}}>{fmtEGP(priceOf(p))} ج.م</div>
              </div>
            </Fragment>
          );
        })}
      </div>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:14, flexWrap:'wrap', gap:8}}>
        <div style={{fontSize:'0.9rem', fontWeight:800}}>سعر الإجمالي: <span style={{color:'var(--brand)', fontFamily:'var(--f-mono)', fontSize:'1.05rem'}}>{fmtEGP(bundleTotal)} ج.م</span></div>
        <button className="btn btn-primary" style={{border:0, padding:'8px 16px'}} onClick={addAll}>➕ أضف الكل للسلة</button>
      </div>
    </div>
  );
};

// Pinned codes first (in the given order), then by the sales ranking, then the rest.
const sortTopSelling = (items, pinnedCodes, rankedCodes) => {
  const key = p => String(p.code || '').toLowerCase();
  const rank = new Map((rankedCodes || []).map((c, i) => [String(c).toLowerCase(), i]));
  const pinned = pinnedCodes.map(c => items.find(p => key(p) === c)).filter(Boolean);
  const pinnedSet = new Set(pinned);
  const rest = items.filter(p => !pinnedSet.has(p));
  const ranked = rest.filter(p => rank.has(key(p))).sort((a, b) => rank.get(key(a)) - rank.get(key(b)));
  const others = rest.filter(p => !rank.has(key(p)));
  return [...pinned, ...ranked, ...others];
};

const sortPinned = (items, pinnedCodes) => {
  const lower = pinnedCodes.map(c => c.toLowerCase());
  // Free-shipping products always come first — strongest marketing signal.
  const freeShip = items.filter(p => p.free_shipping === true);
  const nonFreeShip = items.filter(p => p.free_shipping !== true);
  const pinned = [];
  const rest = [];
  // First pass: collect pinned in order (only from non-free-shipping so we don't double-count)
  for (const code of lower) {
    const found = nonFreeShip.find(p => (p.code || '').toLowerCase() === code);
    if (found) pinned.push(found);
  }
  // Second pass: collect the rest (excluding free-ship which are already at the front)
  for (const p of nonFreeShip) {
    if (!lower.includes((p.code || '').toLowerCase())) rest.push(p);
  }
  return [...freeShip, ...pinned, ...rest];
};

const STATUS_MAP = {
  Processing: { ar: "قيد المعالجة", color: "#E8A83A" },
  Confirmed:  { ar: "مؤكد",         color: "#1E5BA8" },
  Shipped:    { ar: "في الطريق",    color: "#7B3FBE" },
  Delivered:  { ar: "تم التسليم",   color: "#2F8F4F" },
  Cancelled:  { ar: "ملغي",         color: "#D4352A" },
};

/* ─── CSS ─────────────────────────────────────────────────────────────────── */
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&family=JetBrains+Mono:wght@500;700&display=swap');
*{box-sizing:border-box;}html,body{margin:0;padding:0;overflow-x:clip;}
:root{
  --brand:#F26A21;--brand-ink:#C04E0F;--brand-soft:#FFE9DA;
  --ink:oklch(0.18 0.01 50);--ink-2:oklch(0.32 0.01 50);--ink-3:oklch(0.50 0.01 50);--mute:oklch(0.65 0.008 50);
  --bg:oklch(0.985 0.004 70);--bg-2:oklch(0.965 0.005 70);--bg-3:oklch(0.93 0.006 70);
  --line:oklch(0.88 0.006 60);--line-2:oklch(0.82 0.008 60);
  --green:#2F8F4F;--red:#D4352A;
  --shadow-sm:0 1px 0 rgba(18,20,22,.04),0 1px 2px rgba(18,20,22,.06);
  --shadow-md:0 2px 0 rgba(18,20,22,.04),0 8px 24px rgba(18,20,22,.08);
  --radius:4px;--radius-md:8px;
  --f-ar:'Cairo',system-ui,sans-serif;--f-mono:'JetBrains Mono','Cairo',monospace;
  --wrap:1400px;
}
.toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);padding:11px 24px;border-radius:10px;font-weight:600;font-size:14px;z-index:9999;box-shadow:0 4px 20px rgba(0,0,0,.2);direction:rtl;white-space:nowrap;pointer-events:none;}
@keyframes wa-pulse{0%{box-shadow:0 4px 16px rgba(37,211,102,0.45),0 0 0 0 rgba(37,211,102,0.5);}70%{box-shadow:0 4px 16px rgba(37,211,102,0.45),0 0 0 12px rgba(37,211,102,0);}100%{box-shadow:0 4px 16px rgba(37,211,102,0.45),0 0 0 0 rgba(37,211,102,0);}}
[data-theme="dark"]{
  --ink:oklch(0.96 0.005 70);--ink-2:oklch(0.85 0.005 70);--ink-3:oklch(0.68 0.005 70);
  --bg:oklch(0.16 0.008 50);--bg-2:oklch(0.21 0.008 50);--bg-3:oklch(0.26 0.01 50);
  --line:oklch(0.30 0.008 50);--line-2:oklch(0.38 0.008 50);
  --brand-soft:color-mix(in oklch,var(--brand),black 60%);
}
body{font-family:var(--f-ar);background:var(--bg);color:var(--ink);direction:rtl;-webkit-font-smoothing:antialiased;}
.wrap{max-width:var(--wrap);margin:0 auto;padding:0 16px;}
a{color:inherit;text-decoration:none;}
button{font-family:inherit;cursor:pointer;border:0;background:none;color:inherit;}
input,select,textarea{font-family:inherit;}
.num{font-family:var(--f-mono);font-size:0.72rem;color:var(--brand);letter-spacing:0.04em;}
.btn{display:inline-flex;align-items:center;justify-content:center;text-align:center;gap:8px;padding:12px 20px;border-radius:var(--radius);font-weight:700;font-size:0.92rem;transition:all .15s;border:1.5px solid transparent;white-space:nowrap;}
.btn.lg{padding:16px 28px;font-size:1rem;}.btn.sm{padding:8px 14px;font-size:0.82rem;}
.btn-primary{background:var(--brand);color:#fff;border-color:var(--brand);}.btn-primary:hover{background:var(--brand-ink);}
.btn-dark{background:var(--ink);color:var(--bg);}.btn-dark:hover{opacity:.85;}
.btn-ghost{border-color:var(--line-2);color:var(--ink);background:var(--bg);}.btn-ghost:hover{border-color:var(--ink);}
.btn-block{width:100%;justify-content:center;}
.checkout-cta{position:relative;justify-content:center;text-align:center;}.checkout-cta .cta-ico{position:absolute;left:18px;top:50%;transform:translateY(-50%);display:flex;}
.icon-btn{width:36px;height:36px;display:grid;place-items:center;border-radius:var(--radius);border:1px solid var(--line);background:var(--bg);flex-shrink:0;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;}
.icon-btn:hover{border-color:var(--ink);}

/* TOPBAR */
.site-header{position:sticky;top:0;z-index:40;background:var(--bg);border-bottom:1px solid var(--line);}
.topbar{background:var(--ink);color:rgba(255,255,255,.75);font-size:0.75rem;display:none;}
@media(min-width:768px){.topbar{display:block;}}
.topbar-inner{display:flex;justify-content:space-between;align-items:center;height:34px;}
.tb-left,.tb-right{display:flex;align-items:center;gap:12px;}
.tb-item{display:inline-flex;align-items:center;gap:5px;}
.tb-sep{width:1px;height:14px;background:rgba(255,255,255,0.12);}
.tb-btn{display:inline-flex;align-items:center;gap:6px;color:inherit;font-weight:600;font-size:0.75rem;padding:4px 2px;}.tb-btn:hover{color:#fff;}
.tb-link{display:inline-flex;align-items:center;gap:6px;color:var(--brand);font-weight:700;font-family:var(--f-mono);}

/* HEADER */
.hdr{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:12px;padding:10px 16px;}
/* MOBILE header (hidden ≥768px) — [cart+wish]  logo (center)  [search+profile] */
.hdr-mobile{display:none;}
.hdr-mob-side{display:flex;gap:4px;align-items:center;}
.hdr-mob-icon{position:relative;width:40px;height:40px;display:grid;place-items:center;background:transparent;border:0;color:var(--ink);cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;padding:0;}
.hdr-mob-icon:active{opacity:.6;}
.brand-btn-mobile{margin:0 auto;}
.hdr-mob-search{padding:0 12px 10px;}
@media(max-width:767px){
  .hdr-desktop{display:none;}
  .hdr-mobile{display:grid;grid-template-columns:auto 1fr auto;align-items:center;padding:0 10px;gap:6px;}
}
.brand-btn{display:inline-flex;align-items:center;gap:10px;background:none;border:0;padding:0;cursor:pointer;}
/* Landscape logo (icon + بروتيك + PROTECH baked in). Height-driven so it
   scales cleanly on every screen; width follows the image's natural aspect.
   Belt-and-suspenders sizing: an outer height + inline-block box AND explicit
   max-height/max-width on the img — some browsers (and mid-load states) can
   ignore height:100% when the parent uses display:grid, briefly rendering
   the image at its natural PNG size (~1000px+). */
.brand-mark{height:110px;max-width:340px;display:inline-flex;align-items:center;justify-content:flex-start;flex-shrink:0;overflow:hidden;}
.brand-mark img{max-height:110px;max-width:340px;height:auto;width:auto;object-fit:contain;display:block;}
@media(max-width:767px){
  .brand-mark{height:88px;max-width:260px;}
  .brand-mark img{max-height:88px;max-width:260px;}
}
@media(max-width:480px){
  .brand-mark{height:76px;max-width:220px;}
  .brand-mark img{max-height:76px;max-width:220px;}
}
.search{display:flex;align-items:stretch;border:2px solid var(--ink);border-radius:var(--radius);overflow:hidden;background:var(--bg);height:44px;}
.search-input{flex:1;border:0;background:transparent;padding:0 12px;font-size:0.9rem;color:var(--ink);outline:none;min-width:0;}
.search-input::placeholder{color:var(--mute);font-size:0.85rem;}
.search-btn{background:var(--brand);color:#fff;padding:0 14px;display:inline-flex;align-items:center;gap:6px;font-weight:700;border:0;flex-shrink:0;}.search-btn:hover{background:var(--brand-ink);}
.hdr-right{display:flex;gap:6px;align-items:center;}
.hdr-pill{display:inline-flex;align-items:center;gap:8px;padding:8px 12px;border-radius:var(--radius);border:1px solid var(--line);background:var(--bg);position:relative;cursor:pointer;white-space:nowrap;}.hdr-pill:hover{border-color:var(--ink);}
.hdr-pill-t{display:flex;flex-direction:column;align-items:flex-start;line-height:1.1;}
.hdr-pill-t small{font-size:0.62rem;color:var(--ink-3);}.hdr-pill-t b{font-size:0.82rem;}
@media(max-width:600px){.hdr-pill-t{display:none;}}
.hdr-cart-badge{position:absolute;top:-6px;inset-inline-end:-6px;width:20px;height:20px;background:var(--brand);color:#fff;border-radius:50%;display:grid;place-items:center;font-size:0.7rem;font-weight:800;font-family:var(--f-mono);border:2px solid var(--bg);}

/* NAVBAR */
.navbar{border-top:1px solid var(--line);background:var(--bg);position:relative;}
.nav-inner{display:flex;align-items:center;height:44px;padding:0 8px;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;}
.nav-inner::-webkit-scrollbar{display:none;}
.nav-all{display:inline-flex;align-items:center;gap:6px;padding:0 12px;height:44px;background:var(--ink);color:var(--bg);font-weight:700;font-size:0.85rem;margin-inline-end:6px;flex-shrink:0;border:0;white-space:nowrap;}.nav-all:hover{background:var(--brand);}
.nav-link{padding:0 10px;height:44px;display:inline-flex;align-items:center;gap:5px;font-weight:600;font-size:0.85rem;color:var(--ink-2);white-space:nowrap;}.nav-link:hover{color:var(--brand);}
.nav-link.hot{color:var(--brand);}.nav-link.hot::before{content:"";width:6px;height:6px;background:var(--brand);border-radius:50%;}
.nav-link.muted{color:var(--ink-3);}
.nav-spacer{flex:1;min-width:12px;}

/* MEGA */
.mega{position:absolute;top:100%;inset-inline-start:0;right:0;width:100%;background:var(--bg);border-top:1px solid var(--line);box-shadow:var(--shadow-md);z-index:30;}
.mega-inner{display:grid;grid-template-columns:260px 1fr;}
.mega-cats{border-inline-end:1px solid var(--line);padding:10px 0;background:var(--bg-2);}
.mega-cat{display:flex;align-items:center;gap:10px;padding:9px 16px;}.mega-cat:hover{background:var(--brand-soft);color:var(--brand-ink);}
.mega-cat-icon{width:32px;height:32px;display:grid;place-items:center;background:var(--bg);border:1px solid var(--line);border-radius:var(--radius);color:var(--brand);flex-shrink:0;}
.mega-cat-text b{display:block;font-size:0.88rem;}.mega-cat-text small{display:block;font-family:var(--f-mono);font-size:0.66rem;color:var(--ink-3);}
.mega-cat-chev{margin-inline-start:auto;opacity:0.4;}

/* HERO */
.hero{position:relative;background:var(--bg);}
.hero-a{padding:24px 0 0;border-bottom:1px solid var(--line);}
.hero-lead{display:flex;flex-direction:column;justify-content:center;}
.hero-two-col{display:grid;grid-template-columns:1fr 1fr;gap:32px;align-items:center;padding:48px 0 32px;}
@media(max-width:768px){
  .hero-two-col{grid-template-columns:1fr!important;gap:16px;padding:28px 0 0;}
  .hero-imgs{order:2;}
  .hero-lead{order:1;}
}
@media(max-width:768px){.hero-two-col{grid-template-columns:1fr!important;}.hero-imgs{display:none;}}


/* TICKER */
.ticker{border-top:1px solid var(--line);background:var(--bg-2);overflow:hidden;font-family:var(--f-mono);font-size:0.76rem;letter-spacing:0.04em;}
.ticker-track{display:flex;gap:32px;padding:9px 0;white-space:nowrap;animation:slide-rtl 40s linear infinite;}
.ticker-group{display:inline-flex;gap:24px;align-items:center;}
.ticker-group span{display:inline-flex;align-items:center;gap:5px;color:var(--ink-2);}
.ticker-group .dot{color:var(--brand);}
@keyframes slide-rtl{from{transform:translateX(0);}to{transform:translateX(100%);}}

/* SECTIONS */
.section{padding:48px 0;}
.sec-head{display:flex;align-items:baseline;gap:14px;margin-bottom:24px;flex-wrap:wrap;}
.sec-eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:0.78rem;color:var(--ink-2);}
.sec-title{margin:0;font-size:clamp(1.4rem,3vw,1.9rem);font-weight:900;letter-spacing:-0.01em;}
.sec-rule{flex:1;height:1px;background:var(--line);min-width:20px;}
.sec-cta{font-size:0.88rem;font-weight:700;color:var(--brand);display:inline-flex;align-items:center;gap:4px;white-space:nowrap;}
.rail{display:grid;gap:14px;}
.rail-2{grid-template-columns:repeat(2,1fr);}
.rail-3{grid-template-columns:repeat(3,1fr);}
.rail-4{grid-template-columns:repeat(4,1fr);}
@media(max-width:1100px){.rail-4{grid-template-columns:repeat(2,1fr);}.rail-3{grid-template-columns:repeat(2,1fr);}}
@media(max-width:600px){.rail-4,.rail-3,.rail-2{grid-template-columns:repeat(2,1fr);}}
.tabs{display:flex;gap:2px;margin-bottom:18px;padding-bottom:4px;border-bottom:1px solid var(--line);align-items:center;overflow-x:auto;}
.tab{padding:9px 14px;font-size:0.85rem;font-weight:700;color:var(--ink-3);border-bottom:2px solid transparent;margin-bottom:-1px;white-space:nowrap;}.tab:hover{color:var(--ink);}.tab.on{color:var(--ink);border-bottom-color:var(--brand);}
.tabs-spacer{flex:1;}
.tabs-filter{display:inline-flex;align-items:center;gap:5px;padding:7px 11px;border:1px solid var(--line);border-radius:var(--radius);font-size:0.8rem;font-weight:600;color:var(--ink-2);white-space:nowrap;}.tabs-filter:hover{border-color:var(--ink);}

/* CATEGORIES */
.dept-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;}
@media(max-width:900px){.dept-grid{grid-template-columns:repeat(3,1fr);}}
@media(max-width:640px){.dept-grid{grid-template-columns:repeat(2,1fr);gap:10px;}}
.dept-tile{display:flex;align-items:center;gap:12px;min-height:76px;padding:12px 14px;background:var(--bg);border:1px solid var(--line);border-radius:10px;box-shadow:0 1px 3px rgba(0,0,0,.06);cursor:pointer;text-align:start;transition:border-color .15s,box-shadow .15s,transform .15s;font:inherit;color:inherit;-webkit-tap-highlight-color:transparent;}
.dept-tile:hover{border-color:var(--brand);box-shadow:0 4px 14px rgba(242,106,33,.15);transform:translateY(-1px);}
.dept-ico{flex-shrink:0;width:44px;height:44px;display:grid;place-items:center;}
.dept-txt{display:flex;flex-direction:column;gap:2px;min-width:0;}
.dept-txt b{color:var(--brand);font-weight:800;font-size:1rem;line-height:1.3;}
.dept-txt small{color:var(--ink-3);font-size:0.75rem;}
@media(max-width:640px){.dept-tile{padding:10px;gap:8px;min-height:68px;}.dept-ico{width:36px;height:36px;}.dept-ico svg{width:34px;height:34px;}.dept-txt b{font-size:0.88rem;}}
.cats-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;}
@media(max-width:900px){.cats-grid{grid-template-columns:repeat(2,1fr);}}
@media(max-width:480px){.cats-grid{grid-template-columns:repeat(2,1fr);}}
.cat-tile{display:flex;flex-direction:column;background:var(--bg-2);border:1px solid var(--line);border-radius:var(--radius-md);overflow:hidden;transition:all .18s;cursor:pointer;}
.cat-tile:hover{border-color:var(--ink);transform:translateY(-2px);box-shadow:var(--shadow-md);}
.cat-tile:hover .cat-tile-icon{color:var(--bg);background:var(--brand);}
.cat-tile-media{position:relative;aspect-ratio:16/9;overflow:hidden;background:var(--bg-3);}
.cat-tile-stripes{position:absolute;inset:0;background:repeating-linear-gradient(calc(28deg + var(--i,0)*15deg),transparent 0 12px,rgba(0,0,0,0.025) 12px 13px);}
.cat-tile-icon{position:absolute;inset-inline-start:14px;bottom:14px;width:52px;height:52px;display:grid;place-items:center;color:var(--brand);background:var(--bg);border-radius:8px;border:1px solid var(--line);transition:all .18s;z-index:1;}
.cat-tile-body{padding:12px 14px;display:flex;flex-direction:column;gap:6px;border-top:1px solid var(--line);}
.cat-tile-title b{display:block;font-size:0.95rem;}
.cat-tile-title small{display:block;font-family:var(--f-mono);font-size:0.68rem;color:var(--ink-3);letter-spacing:0.06em;margin-top:2px;}
.cat-tile-foot{display:flex;justify-content:space-between;align-items:center;color:var(--ink-3);font-size:0.8rem;padding-top:6px;border-top:1px dashed var(--line);}

/* PRODUCT CARD */
.card{background:var(--bg);border:1px solid var(--line);border-radius:var(--radius-md);overflow:hidden;display:flex;flex-direction:column;transition:all .15s;cursor:pointer;}
.card:hover{border-color:var(--ink-3);box-shadow:var(--shadow-md);}
.card-media{position:relative;width:100%;aspect-ratio:1/1;overflow:hidden;background:var(--bg-2);flex-shrink:0;}
.card-media img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:4px;transition:transform .3s;}
.card:hover .card-media img{transform:scale(1.04);}
.badge{position:absolute;top:8px;inset-inline-start:8px;background:var(--brand);color:#fff;font-size:0.68rem;font-weight:800;padding:3px 8px;border-radius:var(--radius);font-family:var(--f-mono);z-index:1;}
.badge-offer{background:var(--red);}
.badge-ship{background:#10b981;color:#fff;letter-spacing:0.02em;}
.wish{position:absolute;top:8px;inset-inline-end:8px;width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,0.9);display:grid;place-items:center;color:var(--ink-2);border:1px solid var(--line);z-index:1;transition:all .15s;}
.wish:hover{color:var(--brand);border-color:var(--brand);}
.wish.wished{color:#e53e3e;border-color:#e53e3e;background:#fff0f0;}
.card-body{padding:12px 14px;display:flex;flex-direction:column;gap:7px;flex:1;}
.card-sku{display:flex;justify-content:space-between;align-items:center;font-size:0.72rem;}
.sku-mono{font-family:var(--f-mono);color:var(--ink-3);letter-spacing:0.04em;}
.card-name{margin:0;font-size:0.92rem;font-weight:700;line-height:1.4;height:2.8em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;}
.card-price-row{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;}
.card-price{display:inline-flex;align-items:baseline;gap:6px;}
.card-price .cur{font-size:0.72rem;color:var(--ink-3);font-weight:600;}.card-price .amt{font-size:1.2rem;font-weight:900;font-family:var(--f-mono);}.card-price .retail{text-decoration:line-through;color:var(--ink-3);font-size:0.78rem;}
.card-price .offer-price{color:var(--red);font-size:1.2rem;font-weight:900;font-family:var(--f-mono);}
.card-foot{display:flex;justify-content:space-between;align-items:center;gap:6px;border-top:1px dashed var(--line);padding-top:8px;margin-top:auto;}
.card-stock{font-size:0.75rem;color:var(--ink-3);display:inline-flex;align-items:center;gap:5px;}
.dot-green{width:6px;height:6px;background:var(--green);border-radius:50%;display:inline-block;flex-shrink:0;}
.live-dot{width:8px;height:8px;background:#e11d48;border-radius:50%;display:inline-block;flex-shrink:0;box-shadow:0 0 0 0 rgba(225,29,72,0.6);animation:live-pulse 1.6s ease-in-out infinite;}
@keyframes live-pulse{0%{box-shadow:0 0 0 0 rgba(225,29,72,0.55);}70%{box-shadow:0 0 0 10px rgba(225,29,72,0);}100%{box-shadow:0 0 0 0 rgba(225,29,72,0);}}
.header-stack{position:-webkit-sticky;position:sticky;top:0;z-index:50;background:var(--bg);isolation:isolate;will-change:transform;}
.header-stack > header.site-header,
.header-stack .site-header{position:static !important;top:auto !important;z-index:auto !important;}
/* Collapse header on scroll — hide the topbar strip + nav row and shrink
   the logo so only the essentials (logo + icons + flash banner) stay
   pinned. Every measurable property transitions so the collapse/expand
   animates smoothly. */
.header-stack .topbar,
.header-stack .navbar{transition:max-height .24s ease,opacity .18s ease,padding .24s ease,border-color .24s ease;overflow:hidden;max-height:120px;}
.header-stack .brand-mark,
.header-stack .brand-mark img{transition:height .24s ease,max-width .24s ease,max-height .24s ease;}
.header-stack .hdr-desktop,
.header-stack .hdr-mobile{transition:padding .24s ease;}
.header-stack.compact .topbar,
.header-stack.compact .navbar{max-height:0;opacity:0;padding-top:0;padding-bottom:0;border-top-color:transparent;border-bottom-color:transparent;}
.header-stack.compact .brand-mark{height:44px;max-width:150px;}
.header-stack.compact .brand-mark img{max-height:44px;max-width:150px;}
.header-stack.compact .hdr-desktop{padding-top:6px;padding-bottom:6px;}
@media(max-width:767px){
  .header-stack.compact .brand-mark{height:36px;max-width:120px;}
  .header-stack.compact .brand-mark img{max-height:36px;max-width:120px;}
  .header-stack.compact .hdr-mobile{padding-top:2px;padding-bottom:2px;}
}
.flash-banner{display:flex;align-items:center;gap:14px;padding:8px 18px;background:linear-gradient(90deg,#dc2626 0%,#ea580c 100%);color:#fff;cursor:pointer;user-select:none;border:0;font-family:var(--f-ar);position:relative;overflow:hidden;box-shadow:0 2px 8px rgba(220,38,38,0.22);}
.flash-banner::before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 20% 50%, rgba(255,255,255,0.18), transparent 60%);pointer-events:none;}
.flash-banner-bolt{font-size:1.4rem;animation:flash-shake 1.4s ease-in-out infinite;}
@keyframes flash-shake{0%,100%{transform:rotate(-6deg) scale(1);}50%{transform:rotate(6deg) scale(1.1);}}
.flash-banner-text{font-weight:900;font-size:1rem;letter-spacing:0.02em;}
.flash-banner-timer{display:inline-flex;align-items:center;gap:4px;font-family:var(--f-mono);font-weight:900;font-size:0.95rem;background:rgba(0,0,0,0.22);padding:5px 10px;border-radius:8px;margin-inline-start:auto;}
.flash-unit{display:inline-flex;align-items:baseline;gap:2px;}
.flash-unit b{font-size:1rem;font-weight:900;min-width:22px;text-align:center;}
.flash-unit em{font-style:normal;font-size:0.62rem;opacity:0.75;font-family:var(--f-ar);}
.flash-sep{opacity:0.6;font-weight:900;padding:0 1px;}
.flash-banner-cta{background:#fff;color:#dc2626;border:0;padding:7px 14px;border-radius:999px;font-weight:900;font-size:0.85rem;font-family:var(--f-ar);cursor:pointer;transition:transform .12s;flex-shrink:0;}
.flash-banner-cta:hover{transform:scale(1.05);}
@media(max-width:640px){
  .flash-banner{gap:6px;padding:6px 10px;flex-wrap:nowrap;overflow:hidden;}
  .flash-banner-bolt{font-size:1rem;}
  .flash-banner-text{font-size:0.75rem;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .flash-banner-timer{margin-inline-start:0;font-size:0.72rem;padding:3px 6px;gap:2px;flex-shrink:0;}
  .flash-unit b{font-size:0.78rem;min-width:16px;}
  .flash-unit em{display:none;}
  .flash-sep{padding:0;}
  .flash-banner-cta{padding:4px 9px;font-size:0.68rem;flex-shrink:0;}
}
.add{display:inline-flex;align-items:center;gap:5px;padding:7px 11px;background:var(--ink);color:var(--bg);border-radius:var(--radius);font-size:0.78rem;font-weight:700;transition:all .15s;border:0;white-space:nowrap;}.add:hover{background:var(--brand);color:#fff;}
.add:disabled{opacity:.4;cursor:not-allowed;}

/* PLACEHOLDER */
.pp{position:relative;width:100%;height:200px;min-height:200px;overflow:hidden;}
.pp-grid{position:absolute;inset:0;background-image:linear-gradient(rgba(0,0,0,0.04) 1px,transparent 1px),linear-gradient(90deg,rgba(0,0,0,0.04) 1px,transparent 1px);background-size:24px 24px;}
.pp-label{position:absolute;inset-inline-start:10px;bottom:10px;background:var(--ink);color:var(--bg);padding:5px 8px;border-radius:var(--radius);font-family:var(--f-mono);font-size:0.66rem;max-width:80%;}
.pp-sku{display:block;color:var(--brand);letter-spacing:0.04em;font-size:0.58rem;}
.pp-name{display:block;font-weight:600;letter-spacing:0;margin-top:2px;font-family:var(--f-ar);font-size:0.78rem;}
.pp-corner{position:absolute;width:12px;height:12px;border-color:var(--ink);border-style:solid;border-width:0;opacity:0.35;}
.pp-corner.tl{top:5px;inset-inline-start:5px;border-top-width:2px;border-inline-start-width:2px;}
.pp-corner.tr{top:5px;inset-inline-end:5px;border-top-width:2px;border-inline-end-width:2px;}
.pp-corner.bl{bottom:5px;inset-inline-start:5px;border-bottom-width:2px;border-inline-start-width:2px;}
.pp-corner.br{bottom:5px;inset-inline-end:5px;border-bottom-width:2px;border-inline-end-width:2px;}

/* SITE IMAGE */
.site-img{position:relative;width:100%;height:100%;}
.site-img img{width:100%;height:100%;object-fit:cover;}
.site-img-edit{position:absolute;inset:0;background:rgba(0,0,0,.55);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;opacity:0;transition:opacity .2s;cursor:pointer;}
.site-img:hover .site-img-edit{opacity:1;}
.site-img-edit span{color:#fff;font-size:0.78rem;font-weight:700;}

/* BANNERS */
.banners-wrap{max-width:var(--wrap);margin:0 auto;padding:0 16px;}
.banners{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;}
.garden-banner{aspect-ratio:1500/420;}
@media(max-width:768px){.garden-banner{aspect-ratio:2.7/1;}}
@media(max-width:480px){.garden-banner{aspect-ratio:2.5/1;}}
@media(max-width:768px){.banners{grid-template-columns:1fr;}}
.bnr{position:relative;border-radius:var(--radius-md);overflow:hidden;display:flex;flex-direction:column;justify-content:flex-start;min-height:180px;transition:transform .2s;cursor:pointer;}.bnr:hover{transform:translateY(-2px);}
.bnr-inner{position:relative;z-index:1;padding:28px 22px;display:flex;flex-direction:column;height:100%;}
.bnr-bg{position:absolute;inset:0;background-size:cover;background-position:center;}
.bnr-1{background:var(--ink);color:var(--bg);}
.bnr-2{background:var(--brand);color:#fff;}
.bnr-3{background:var(--bg-3);color:var(--ink);border:1px solid var(--line);}
.bnr h3{margin:10px 0;font-size:1.4rem;line-height:1.15;}
.bnr p{margin:0 0 12px;font-size:0.9rem;opacity:0.8;}
.bnr-tag{font-family:var(--f-mono);font-size:0.72rem;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;}
.bnr-1 .bnr-tag{color:var(--brand);}.bnr-2 .bnr-tag{color:rgba(255,255,255,.7);}.bnr-3 .bnr-tag{color:var(--brand);}
.bnr-cta{display:inline-flex;align-items:center;gap:5px;font-weight:700;margin-top:auto;font-size:0.9rem;}
.bnr-1 .bnr-cta{color:var(--brand);}.bnr-2 .bnr-cta{color:#fff;}.bnr-3 .bnr-cta{color:var(--brand);}
.bnr-stripes{position:absolute;inset:0;background:repeating-linear-gradient(135deg,transparent 0 18px,rgba(255,255,255,0.05) 18px 19px);pointer-events:none;z-index:0;}


/* CAT RAIL */
.cat-rail{background:var(--bg-2);border-top:1px solid var(--line);border-bottom:1px solid var(--line);}
.rail-hero{display:grid;grid-template-columns:1fr 2.5fr;gap:20px;align-items:stretch;}
@media(max-width:900px){.rail-hero{grid-template-columns:1fr;}}
.rail-hero-text{background:var(--ink);color:var(--bg);padding:28px;border-radius:var(--radius-md);display:flex;flex-direction:column;justify-content:center;position:relative;overflow:hidden;}
.rail-hero-text::before{content:"";position:absolute;top:0;inset-inline-start:0;width:5px;height:100%;background:var(--brand);}
.rail-hero-text .sec-title{margin:6px 0 10px;font-size:1.4rem;color:var(--bg);}
.rail-hero-text .sec-eyebrow{color:rgba(255,255,255,.5);}
.rail-desc{color:rgba(255,255,255,.6);font-size:0.88rem;line-height:1.6;margin:0 0 16px;}
.rail-stat{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:20px;padding-top:16px;border-top:1px solid rgba(255,255,255,0.1);}
.rail-stat b{display:block;font-size:1.2rem;font-weight:900;color:var(--brand);font-family:var(--f-mono);}
.rail-stat small{display:block;font-size:0.68rem;color:rgba(255,255,255,.4);margin-top:2px;}

/* BRANDS */
.brands-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:0;border:1px solid var(--line);border-radius:var(--radius-md);overflow:hidden;background:var(--bg);}
@media(min-width:768px){.brands-grid{grid-template-columns:repeat(8,1fr);}}
.brand-tile{position:relative;padding:24px 10px;display:grid;place-items:center;border-inline-end:1px solid var(--line);border-bottom:1px solid var(--line);transition:background .15s;}
.brand-tile:hover{background:var(--bg-2);}
.brand-logo{font-family:var(--f-mono);font-weight:900;font-size:1.1rem;letter-spacing:0.04em;color:var(--ink-2);}.brand-tile:hover .brand-logo{color:var(--brand);}
.brand-tag{position:absolute;top:6px;inset-inline-start:6px;background:var(--brand);color:#fff;padding:2px 5px;border-radius:2px;font-size:0.58rem;font-family:var(--f-mono);font-weight:700;}

/* REVIEWS */
.reviews-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:24px;}
@media(max-width:900px){.reviews-grid{grid-template-columns:1fr;}}
.review{background:var(--bg);border:1px solid var(--line);padding:20px;border-radius:var(--radius-md);display:flex;flex-direction:column;gap:12px;}
.review-head{display:flex;justify-content:space-between;align-items:center;}
.review-verified{font-size:0.72rem;color:var(--green);display:inline-flex;align-items:center;gap:4px;font-weight:700;}
.review-text{font-size:0.92rem;line-height:1.65;color:var(--ink-2);margin:0;flex:1;}
.review-foot{display:flex;align-items:center;gap:10px;padding-top:10px;border-top:1px solid var(--line);}
.review-avatar{width:36px;height:36px;border-radius:50%;background:var(--brand-soft);color:var(--brand-ink);display:grid;place-items:center;font-weight:800;flex-shrink:0;}
.review-foot b{display:block;font-size:0.85rem;}
.review-foot small{display:block;font-size:0.72rem;color:var(--ink-3);}
.reviews-strip{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:center;padding:20px 24px;background:var(--ink);color:var(--bg);border-radius:var(--radius-md);}
@media(min-width:768px){.reviews-strip{grid-template-columns:1fr auto 1fr auto 1fr auto 1fr;}}
.reviews-strip b{display:block;font-size:1.4rem;font-weight:900;font-family:var(--f-mono);color:var(--brand);}
.reviews-strip small{display:block;font-size:0.78rem;color:rgba(255,255,255,.4);margin-top:4px;}
.reviews-strip .vr{width:1px;height:36px;background:rgba(255,255,255,0.15);display:none;}
@media(min-width:768px){.reviews-strip .vr{display:block;}}

/* FOOTER */
.site-footer{background:#1a1714;color:rgba(255,255,255,.6);margin-top:40px;}
.foot-top{display:grid;grid-template-columns:1fr 1fr;gap:24px;padding:40px 16px;}
@media(min-width:768px){.foot-top{grid-template-columns:1.5fr 1fr 1fr 1fr 1.4fr;gap:28px;padding:48px 24px;}}
.foot-brand p{font-size:0.88rem;line-height:1.7;margin:12px 0;}
.foot-logo{width:60px;height:60px;border-radius:8px;overflow:hidden;background:#fff;}
.foot-logo img{width:100%;height:100%;object-fit:contain;}
.foot-contact{display:flex;gap:14px;font-size:0.78rem;flex-wrap:wrap;}
.foot-contact span{display:inline-flex;align-items:center;gap:5px;}
.foot-col h5{margin:0 0 12px;font-size:0.82rem;font-weight:800;color:rgba(255,255,255,.9);letter-spacing:0.02em;}
.foot-col ul{list-style:none;padding:0;margin:0;}.foot-col li{padding:4px 0;font-size:0.85rem;cursor:pointer;}.foot-col li:hover{color:var(--brand);}
.foot-news .news-row{display:flex;border:1px solid rgba(255,255,255,0.15);border-radius:var(--radius);overflow:hidden;margin-bottom:8px;background:rgba(255,255,255,0.04);}
.foot-news input{flex:1;background:transparent;border:0;padding:9px 12px;color:rgba(255,255,255,.9);font-size:0.88rem;outline:none;}
.foot-news input::placeholder{color:rgba(255,255,255,.4);}
.foot-news button{background:var(--brand);color:#fff;padding:0 14px;border:0;}
.foot-news small{font-size:0.75rem;opacity:0.7;display:block;margin-bottom:10px;}
.pay{display:flex;flex-wrap:wrap;gap:5px;margin-top:10px;}
.pay span{font-family:var(--f-mono);font-size:0.65rem;padding:3px 7px;background:rgba(255,255,255,0.06);border-radius:2px;}
.foot-bot{border-top:1px solid rgba(255,255,255,0.08);padding:14px 0;}
.foot-bot-inner{display:flex;justify-content:space-between;font-size:0.78rem;flex-wrap:wrap;gap:8px;}
.foot-links span{margin:0 6px;cursor:pointer;}.foot-links span:hover{color:var(--brand);}

/* DRAWER */
.drawer-scrim{position:fixed;inset:0;background:rgba(0,0,0,0.4);opacity:0;pointer-events:none;transition:opacity .2s;z-index:120;}.drawer-scrim.on{opacity:1;pointer-events:auto;}
.drawer{position:fixed;top:0;right:0;width:min(420px,100vw);height:100vh;height:100dvh;background:var(--bg);z-index:121;display:flex;flex-direction:column;transform:translateX(105%);transition:transform .28s cubic-bezier(.4,0,.2,1);box-shadow:-4px 0 24px rgba(0,0,0,.12);padding-bottom:env(safe-area-inset-bottom,0);}.drawer.on{transform:translateX(0);}
.drawer-head{display:flex;justify-content:space-between;align-items:center;padding:16px 20px;border-bottom:1px solid var(--line);}
.drawer-head b{display:block;font-size:1.05rem;}.drawer-head small{color:var(--ink-3);font-size:0.78rem;}
.drawer-body{flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:12px;}
.drawer-item{display:grid;grid-template-columns:72px 1fr;gap:12px;padding:12px;border:1px solid var(--line);border-radius:var(--radius);}
.drawer-media{width:72px;height:72px;border-radius:var(--radius);overflow:hidden;}
.drawer-media img{width:100%;height:100%;object-fit:cover;}
.drawer-meta{display:flex;flex-direction:column;gap:4px;}
.drawer-sku{font-family:var(--f-mono);font-size:0.66rem;color:var(--ink-3);}
.drawer-name{font-size:0.88rem;font-weight:700;line-height:1.3;}
.drawer-price{display:flex;align-items:baseline;gap:6px;}
.drawer-price .amt{font-weight:800;font-family:var(--f-mono);font-size:0.95rem;}
.drawer-actions{display:flex;justify-content:space-between;align-items:center;margin-top:2px;}
.qty{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;}
.qty button{width:26px;height:26px;display:grid;place-items:center;background:var(--bg-2);color:var(--ink-2);border:0;}.qty button:hover{background:var(--bg-3);}
.qty span{padding:0 10px;font-weight:700;font-family:var(--f-mono);font-size:0.85rem;}
.drawer-del{display:inline-flex;align-items:center;gap:3px;font-size:0.75rem;color:var(--ink-3);border:0;background:none;cursor:pointer;}.drawer-del:hover{color:var(--red);}
.drawer-foot{border-top:1px solid var(--line);padding:16px 20px;display:flex;flex-direction:column;gap:7px;background:var(--bg-2);}
.drawer-row{display:flex;justify-content:space-between;font-size:0.9rem;}.drawer-row b{font-weight:800;}
.drawer-row.total{font-size:1.05rem;padding-top:8px;border-top:1px solid var(--line);margin-top:4px;}.drawer-row.total b{font-size:1.25rem;font-family:var(--f-mono);}
.drawer-note{font-size:0.72rem;color:var(--ink-3);display:inline-flex;align-items:center;gap:4px;margin-top:4px;justify-content:center;}
.drawer-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:32px;text-align:center;}
.empty-icon{width:72px;height:72px;border-radius:50%;background:var(--bg-2);display:grid;place-items:center;color:var(--ink-3);}
.drawer-empty b{font-size:1.05rem;}.drawer-empty p{color:var(--ink-3);margin:0 0 8px;}

/* PRODUCT DETAIL */
.product-detail{max-width:1200px;margin:0 auto;padding:32px 16px;}
.product-grid{display:grid;grid-template-columns:1fr 1fr;gap:36px;margin-bottom:40px;}
@media(max-width:768px){.product-grid{grid-template-columns:1fr;}}
.product-sticky-bar{display:none;}
@media(max-width:900px){
  .product-detail{padding-bottom:calc(88px + env(safe-area-inset-bottom));}
  .product-sticky-bar{display:flex;position:fixed;bottom:0;left:0;right:0;z-index:100;background:var(--bg);border-top:1px solid var(--line);padding:10px 12px calc(10px + env(safe-area-inset-bottom));gap:8px;box-shadow:0 -8px 24px rgba(0,0,0,0.10);}
  .product-sticky-bar .btn{flex:1;min-width:0;border:0;padding:12px 8px;font-size:0.95rem;}
}
.gallery-main{border:1px solid var(--line);border-radius:var(--radius-md);overflow:hidden;aspect-ratio:4/3;background:var(--bg-2);}
.gallery-main img{width:100%;height:100%;object-fit:contain;padding:16px;}
.gallery-thumbs{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;}
.gallery-thumb{width:64px;height:64px;border:2px solid var(--line);border-radius:var(--radius);overflow:hidden;cursor:pointer;background:var(--bg-2);}.gallery-thumb.on{border-color:var(--brand);}
.gallery-thumb img{width:100%;height:100%;object-fit:cover;}
.qty-row{display:flex;align-items:center;gap:14px;}
.qty-ctrl{display:inline-flex;align-items:center;border:2px solid var(--line);border-radius:var(--radius);overflow:hidden;}
.qty-ctrl button{width:40px;height:40px;display:grid;place-items:center;background:var(--bg-2);font-size:18px;border:0;}.qty-ctrl button:hover{background:var(--bg-3);}
.qty-ctrl span{min-width:44px;text-align:center;font-weight:800;font-size:1.05rem;}

/* CHECKOUT */
.checkout-wrap{max-width:960px;margin:0 auto;padding:36px 16px;}
.checkout-grid{display:grid;grid-template-columns:1fr 340px;gap:28px;align-items:start;}
@media(max-width:900px){.checkout-grid{grid-template-columns:1fr;}}
.checkout-section{background:var(--bg);border:1px solid var(--line);border-radius:var(--radius-md);padding:22px;margin-bottom:16px;}
.checkout-section h3{margin:0 0 18px;font-size:1.05rem;font-weight:800;display:flex;align-items:center;gap:8px;}
.step-num{width:26px;height:26px;border-radius:50%;background:var(--brand);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:0.78rem;font-weight:800;flex-shrink:0;}
.form-row{display:grid;grid-template-columns:1fr 1fr;gap:14px;}
@media(max-width:600px){.form-row{grid-template-columns:1fr;}}
.form-group{display:flex;flex-direction:column;gap:5px;margin-bottom:14px;}
.form-group label{font-size:0.82rem;font-weight:700;}
.form-input{padding:10px 12px;border:1.5px solid var(--line);border-radius:var(--radius);font-family:var(--f-ar);font-size:0.92rem;color:var(--ink);background:var(--bg);outline:none;transition:border-color .15s;width:100%;}.form-input:focus{border-color:var(--brand);}.form-input.err{border-color:var(--red);}
.form-err{font-size:0.73rem;color:var(--red);}
.payment-option{display:flex;align-items:center;gap:12px;padding:14px;border:1.5px solid var(--brand);border-radius:var(--radius);background:var(--brand-soft);}
.order-summary{background:var(--bg);border:1px solid var(--line);border-radius:var(--radius-md);padding:20px;position:sticky;top:120px;max-height:calc(100vh - 140px);overflow-y:auto;min-width:0;}
@media(max-width:900px){.order-summary{position:static;max-height:none;overflow-y:visible;}}
.checkout-grid > *{min-width:0;}
.checkout-wrap{overflow-x:hidden;}
/* Checkout upsell popup (battery add-on for the drill+grinder combo). Center
   modal on desktop, bottom sheet on phones — feels more native to tap. */
.upsell-scrim{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9998;display:flex;align-items:center;justify-content:center;padding:16px;animation:upsell-fade .18s ease-out;}
.upsell-sheet{background:var(--bg);border-radius:14px;max-width:440px;width:100%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.4);animation:upsell-pop .22s cubic-bezier(.4,0,.2,1);}
.upsell-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line);}
.upsell-body{padding:16px;display:flex;flex-direction:column;gap:14px;overflow-y:auto;}
.upsell-battery{display:flex;align-items:center;gap:12px;padding:12px;background:var(--bg-2);border:1px solid var(--line);border-radius:10px;}
.upsell-battery img{width:96px;height:96px;object-fit:contain;background:var(--bg);border-radius:8px;padding:6px;flex-shrink:0;}
.upsell-battery-meta{flex:1;min-width:0;}
.upsell-foot{padding:12px 16px;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:8px;background:var(--bg-2);padding-bottom:calc(12px + env(safe-area-inset-bottom,0));}
@keyframes upsell-fade{from{opacity:0}to{opacity:1}}
@keyframes upsell-pop{from{opacity:0;transform:translateY(20px) scale(.96)}to{opacity:1;transform:translateY(0) scale(1)}}
@media(max-width:600px){
  .upsell-scrim{align-items:flex-end;padding:0;}
  .upsell-sheet{max-width:100%;border-radius:16px 16px 0 0;}
  @keyframes upsell-pop{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}
}
.order-summary h3{margin:0 0 16px;font-size:1rem;font-weight:800;}
.summary-items{max-height:240px;overflow-y:auto;margin-bottom:16px;display:flex;flex-direction:column;gap:12px;}
.summary-item{display:flex;gap:10px;align-items:center;}
.summary-item-img{width:48px;height:48px;border-radius:var(--radius);overflow:hidden;flex-shrink:0;background:var(--bg-2);}
.summary-item-img img{width:100%;height:100%;object-fit:cover;}
.summary-item-name{font-size:0.84rem;font-weight:600;flex:1;line-height:1.3;}
.summary-item-qty{font-size:0.75rem;color:var(--ink-3);}
.summary-item-price{font-weight:800;font-family:var(--f-mono);font-size:0.88rem;white-space:nowrap;}
.summary-divider{height:1px;background:var(--line);margin:10px 0;}
.summary-row{display:flex;justify-content:space-between;font-size:0.88rem;margin-bottom:7px;}.summary-row b{font-weight:700;}
.summary-total{display:flex;justify-content:space-between;font-size:1.05rem;padding-top:10px;border-top:2px solid var(--line);margin-top:4px;}.summary-total b{font-weight:900;}.summary-total .amt{font-size:1.3rem;font-weight:900;font-family:var(--f-mono);color:var(--brand);}

/* CONFIRMATION */
.confirm-wrap{max-width:560px;margin:48px auto;padding:0 16px;text-align:center;}
.confirm-card{background:var(--bg);border:1px solid var(--line);border-radius:var(--radius-md);padding:40px 28px;box-shadow:var(--shadow-md);}
.confirm-icon{width:68px;height:68px;border-radius:50%;background:color-mix(in oklch,var(--green),white 80%);display:flex;align-items:center;justify-content:center;margin:0 auto 20px;color:var(--green);}
.confirm-code{font-family:var(--f-mono);font-size:1.5rem;font-weight:900;color:var(--brand);letter-spacing:0.1em;margin:6px 0 20px;}
.confirm-meta{background:var(--bg-2);border-radius:var(--radius);padding:16px;margin-bottom:24px;text-align:right;}
.confirm-meta-row{display:flex;justify-content:space-between;font-size:0.88rem;padding:5px 0;border-bottom:1px solid var(--line);}.confirm-meta-row:last-child{border-bottom:0;}.confirm-meta-row b{font-weight:700;}

/* COMING SOON */
.cs-wrap{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:40px 20px;text-align:center;position:relative;overflow:hidden;background:var(--ink);}
.cs-bg{position:absolute;inset:0;background:repeating-linear-gradient(135deg,transparent 0 40px,rgba(255,255,255,.015) 40px 41px);}
.cs-rule{position:absolute;top:0;left:0;right:0;height:5px;background:var(--brand);}
.cs-logo{width:80px;height:80px;border-radius:12px;overflow:hidden;background:#fff;margin:0 auto 28px;}
.cs-logo img{width:100%;height:100%;object-fit:contain;}
.cs-title{font-size:clamp(1.8rem,6vw,3.8rem);font-weight:900;color:#fff;line-height:1.1;margin:0 0 14px;}
.cs-title span{color:var(--brand);}
.cs-sub{font-size:1rem;color:rgba(255,255,255,.6);max-width:440px;margin:0 auto 36px;line-height:1.6;}
.cs-form{display:flex;gap:0;border-radius:var(--radius);overflow:hidden;max-width:400px;width:100%;margin:0 auto 40px;border:1.5px solid rgba(255,255,255,.15);}
.cs-form input{flex:1;background:rgba(255,255,255,.06);border:0;padding:13px 16px;color:#fff;font-family:var(--f-ar);font-size:0.9rem;outline:none;min-width:0;}
.cs-form input::placeholder{color:rgba(255,255,255,.4);}
.cs-form button{background:var(--brand);color:#fff;padding:13px 20px;font-family:var(--f-ar);font-weight:700;font-size:0.9rem;border:0;white-space:nowrap;cursor:pointer;}.cs-form button:hover{background:var(--brand-ink);}
.cs-trust{display:flex;gap:24px;justify-content:center;flex-wrap:wrap;}
.cs-trust-item{display:flex;align-items:center;gap:7px;color:rgba(255,255,255,.55);font-size:0.85rem;}
.cs-bg-img{position:absolute;inset:0;background-size:cover;background-position:center;opacity:.12;}

/* INFO PAGES */
.info-page{max-width:800px;margin:0 auto;padding:40px 16px;}
.info-page h1{font-size:1.8rem;font-weight:900;margin:0 0 8px;}
.info-page .info-sub{color:var(--ink-3);font-size:0.88rem;margin-bottom:32px;padding-bottom:20px;border-bottom:1px solid var(--line);}
.info-section{margin-bottom:32px;}
.info-section h2{font-size:1.1rem;font-weight:800;margin:0 0 12px;color:var(--brand);}
.info-en{margin-top:36px;padding-top:24px;border-top:1px dashed var(--line);text-align:left;}
.info-en h2{font-size:1.1rem;font-weight:800;margin:0 0 12px;color:var(--brand);}
.info-en h3{font-size:0.98rem;font-weight:800;margin:18px 0 8px;}
.info-en ul{padding-left:20px;padding-right:0;}
.info-section p,.info-section li{font-size:0.95rem;line-height:1.8;color:var(--ink-2);}
.info-section ul{padding-inline-start:20px;margin:8px 0;}
.info-section li{margin-bottom:6px;}
.contact-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-top:8px;}
.contact-card{background:var(--bg-2);border:1px solid var(--line);border-radius:var(--radius-md);padding:20px;display:flex;flex-direction:column;gap:8px;}
.contact-card .cc-ico{width:42px;height:42px;border-radius:50%;background:var(--brand-soft);color:var(--brand);display:grid;place-items:center;}
.contact-card h3{margin:0;font-size:1rem;font-weight:800;}
.contact-card h3 small{display:block;font-size:0.78rem;font-weight:600;color:var(--ink-3);font-family:var(--f-mono);}
.contact-card .cc-val{font-size:1.05rem;font-weight:800;color:var(--ink);text-decoration:none;word-break:break-word;}
.contact-card .cc-en{font-size:0.85rem;color:var(--ink-3);direction:ltr;text-align:right;}
.contact-card .cc-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;}
.contact-card .cc-actions a{font-size:0.82rem;font-weight:700;color:var(--brand);text-decoration:none;border:1.5px solid var(--brand);border-radius:var(--radius);padding:6px 12px;}
.info-highlight{background:var(--brand-soft);border-right:3px solid var(--brand);padding:14px 18px;border-radius:var(--radius);margin-bottom:16px;font-size:0.92rem;color:var(--ink-2);}

/* ORDERS PAGE */
.orders-page{max-width:800px;margin:0 auto;padding:40px 16px;}
.order-card{background:var(--bg);border:1px solid var(--line);border-radius:var(--radius-md);padding:20px;margin-bottom:14px;}
.order-card-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:8px;}
.order-code{font-family:var(--f-mono);font-weight:800;font-size:0.95rem;color:var(--brand);}
.order-status{padding:4px 12px;border-radius:999px;font-size:0.78rem;font-weight:700;}
.order-items-list{display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid var(--line);}
.order-item-row{display:flex;gap:10px;align-items:center;font-size:0.88rem;}
.order-item-img{width:44px;height:44px;border-radius:var(--radius);overflow:hidden;background:var(--bg-2);flex-shrink:0;}
.order-item-img img{width:100%;height:100%;object-fit:cover;}
.order-footer{display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:12px;border-top:1px dashed var(--line);}

/* TOAST */
.toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);padding:11px 24px;border-radius:10px;font-weight:600;font-size:14px;z-index:9999;box-shadow:0 4px 20px rgba(0,0,0,.2);direction:rtl;white-space:nowrap;pointer-events:none;}

/* ADMIN BAR */
.admin-bar{position:fixed;bottom:0;left:0;right:0;background:var(--ink);color:var(--bg);z-index:90;padding:8px 16px;display:flex;align-items:center;gap:12px;font-family:var(--f-mono);font-size:0.78rem;border-top:3px solid var(--brand);flex-wrap:wrap;}

/* SHOP PAGE */
.shop-layout{max-width:var(--wrap);margin:0 auto;padding:32px 16px;}
.shop-grid{display:grid;grid-template-columns:220px 1fr;gap:28px;align-items:start;}
.shop-sidebar{position:sticky;top:100px;}
.sidebar-box{background:var(--bg);border:1px solid var(--line);border-radius:var(--radius-md);padding:18px;margin-bottom:14px;}
.sidebar-box h4{margin:0 0 12px;font-size:0.85rem;font-weight:800;}
.sidebar-cat-btn{display:block;width:100%;text-align:right;padding:7px 10px;background:none;border:none;border-radius:var(--radius);font-family:var(--f-ar);font-size:0.85rem;cursor:pointer;color:var(--ink-2);font-weight:400;margin-bottom:2px;transition:all .15s;}
.sidebar-cat-btn.on{background:var(--brand-soft);color:var(--brand-ink);font-weight:700;border-right:3px solid var(--brand);}
.sidebar-cat-btn:hover:not(.on){background:var(--bg-2);}
/* Desktop keeps the sidebar as it was: <details> panels behave as plain
   containers. Native <details> hides non-summary children when the element
   isn't open, so we force the drawer-body to always render, and hide the
   summary bar so only the h4 headings + full lists show — exactly like the
   pre-details layout. */
@media(min-width:769px){
  .shop-sidebar details > summary{display:none;}
  .shop-sidebar details > .drawer-body{display:block !important;padding:0;}
  .shop-sidebar details > .drawer-body h4{display:block;}
}
/* Mobile — collapse the sidebar into two summary/details drawers that sit
   above the product grid. Products still appear immediately because each
   drawer is closed by default and only a compact bar shows. Also stops
   the sticky positioning so it doesn't shove things around on scroll. */
@media(max-width:768px){
  .shop-grid{grid-template-columns:1fr;gap:12px;}
  .shop-sidebar{position:static;top:auto;display:flex;flex-direction:column;gap:8px;margin-bottom:6px;}
  .shop-sidebar .sidebar-box{margin-bottom:0;padding:0;border-radius:12px;overflow:hidden;}
  .shop-sidebar details > summary{list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;cursor:pointer;font-family:var(--f-ar);font-weight:800;font-size:0.92rem;color:var(--ink);user-select:none;}
  .shop-sidebar details > summary::-webkit-details-marker{display:none;}
  .shop-sidebar details > summary::after{content:"▾";font-size:0.85rem;color:var(--brand);transition:transform .2s;}
  .shop-sidebar details[open] > summary::after{transform:rotate(180deg);}
  .shop-sidebar details > .drawer-body{padding:0 14px 14px;}
  .shop-sidebar details > .drawer-body h4{display:none;}
  .shop-sidebar .cat-current{font-family:var(--f-ar);font-weight:600;color:var(--brand);font-size:0.82rem;margin-inline-end:6px;}
}
.cat-carousel{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:8px;-webkit-overflow-scrolling:touch;align-items:stretch;}
.cat-carousel::-webkit-scrollbar{height:4px;}
.cat-carousel::-webkit-scrollbar-track{background:var(--bg-3);border-radius:99px;}
.cat-carousel::-webkit-scrollbar-thumb{background:var(--brand);border-radius:99px;}
.cat-carousel .card{flex:0 0 190px;width:190px;min-width:0;scroll-snap-align:start;}
@media(min-width:768px){.cat-carousel .card{flex-basis:250px;width:250px;}}
/* ── Desktop arrow controls for horizontal product rails ── */
.carousel-wrap{position:relative;}
.carousel-arrow{display:none;position:absolute;top:calc(50% - 22px);transform:translateY(-50%);z-index:6;width:44px;height:44px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,0.96);color:var(--ink);align-items:center;justify-content:center;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.14);transition:transform .15s,background .15s;padding:0;font-size:22px;font-weight:900;line-height:1;font-family:inherit;}
.carousel-arrow:hover{background:var(--brand);color:#fff;transform:translateY(-50%) scale(1.05);}
.carousel-arrow[disabled]{opacity:0;pointer-events:none;}
.carousel-arrow-prev{inset-inline-start:-18px;}
.carousel-arrow-next{inset-inline-end:-18px;}
/* Safety fallback for browsers that ignore logical properties (older Safari) —
   in this RTL site prev = right visually and next = left visually. */
[dir="rtl"] .carousel-arrow-prev{right:-18px;left:auto;}
[dir="rtl"] .carousel-arrow-next{left:-18px;right:auto;}
@media(min-width:900px){.carousel-arrow{display:flex;}}
@media(max-width:768px){
  .mega{position:fixed;top:auto;left:0;right:0;width:100vw;max-height:80vh;overflow-y:auto;border-radius:0 0 16px 16px;box-shadow:0 12px 40px rgba(0,0,0,0.18);z-index:9999;}
  .mega-inner{grid-template-columns:1fr;}
  .mega-cats{border-inline-end:none;border-bottom:1px solid var(--line);}
}
`;

/* ─── Icons ──────────────────────────────────────────────────────────────── */
const Icon = ({ name, size = 20, stroke = 1.75 }) => {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: stroke, strokeLinecap: "round", strokeLinejoin: "round" };
  switch (name) {
    case "search":   return <svg {...p}><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>;
    case "cart":     return <svg {...p}><path d="M3 4h2.5l2.3 11.3a2 2 0 0 0 2 1.7h7.6a2 2 0 0 0 2-1.5L21 8H6"/><circle cx="10" cy="20" r="1.2"/><circle cx="18" cy="20" r="1.2"/></svg>;
    case "user":     return <svg {...p}><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/></svg>;
    case "heart":    return <svg {...p}><path d="M20.8 5.6a5 5 0 0 0-8.8 2.2A5 5 0 0 0 3.2 5.6c-2 2.5-.5 5.6 1 7.2L12 20l7.8-7.2c1.5-1.6 3-4.7 1-7.2z"/></svg>;
    case "phone":    return <svg {...p}><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.6a2 2 0 0 1-.5 2.1L7.9 9.8a16 16 0 0 0 6 6l1.4-1.3a2 2 0 0 1 2.1-.5c.8.3 1.7.5 2.6.6a2 2 0 0 1 1.7 2z"/></svg>;
    case "truck":    return <svg {...p}><path d="M1 3h15v13H1z"/><path d="M16 8h4l3 3v5h-7"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>;
    case "shield":   return <svg {...p}><path d="M12 2 4 5v6c0 5 3.5 9.3 8 11 4.5-1.7 8-6 8-11V5z"/><path d="m9 12 2 2 4-4"/></svg>;
    case "tag":      return <svg {...p}><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg>;
    case "chat":     return <svg {...p}><path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>;
    case "menu":     return <svg {...p}><path d="M3 6h18M3 12h18M3 18h18"/></svg>;
    case "close":    return <svg {...p}><path d="M18 6 6 18M6 6l12 12"/></svg>;
    case "chev":     return <svg {...p}><path d="m9 6 6 6-6 6"/></svg>;
    case "chevdown": return <svg {...p}><path d="m6 9 6 6 6-6"/></svg>;
    case "plus":     return <svg {...p}><path d="M12 5v14M5 12h14"/></svg>;
    case "minus":    return <svg {...p}><path d="M5 12h14"/></svg>;
    case "star":     return <svg {...p} fill="currentColor" stroke="none"><path d="M12 2 15 9l7 .6-5.3 4.7L18.2 22 12 18 5.8 22l1.5-7.7L2 9.6 9 9z"/></svg>;
    case "check":    return <svg {...p}><path d="m5 12 4 4L19 6"/></svg>;
    case "mail":     return <svg {...p}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>;
    case "pin":      return <svg {...p}><path d="M12 22s8-8.1 8-13a8 8 0 0 0-16 0c0 4.9 8 13 8 13z"/><circle cx="12" cy="9" r="3"/></svg>;
    case "sun":      return <svg {...p}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>;
    case "moon":     return <svg {...p}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>;
    case "image":    return <svg {...p}><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>;
    case "upload":   return <svg {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>;
    case "trash":    return <svg {...p}><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14"/></svg>;
    case "arrow":    return <svg {...p}><path d="M5 12h14M13 5l7 7-7 7"/></svg>;
    case "back":     return <svg {...p}><path d="M19 12H5M12 19l-7-7 7-7"/></svg>;
    case "bolt":     return <svg {...p}><path d="M13 2 3 14h7l-1 8 10-12h-7z"/></svg>;
    case "battery":  return <svg {...p}><rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2"/><path d="M6 10v4M10 10v4"/></svg>;
    case "wrench":   return <svg {...p}><path d="M14.7 6.3a4 4 0 0 0 5 5l-9 9a2.8 2.8 0 1 1-4-4z"/></svg>;
    case "ruler":    return <svg {...p}><path d="M2 14 14 2l8 8L10 22z"/><path d="m6 10 2 2M9 7l2 2M12 4l2 2M3 13l2 2"/></svg>;
    case "leaf":     return <svg {...p}><path d="M11 20A7 7 0 0 1 4 13c0-5 5-11 11-11h5v5c0 6-6 11-9 13z"/><path d="M2 22 11 13"/></svg>;
    case "car":      return <svg {...p}><path d="M5 17h14M6 11l2-5h8l2 5M5 17v3h3v-3M16 17v3h3v-3M3 17h18v-4a2 2 0 0 0-1-1.7L18 11H6l-2 .3A2 2 0 0 0 3 13z"/></svg>;
    case "case":     return <svg {...p}><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/></svg>;
    case "helmet":   return <svg {...p}><path d="M4 17a8 8 0 0 1 16 0v2H4z"/><path d="M9 9V5h6v4M2 19h20"/></svg>;
    case "filter":   return <svg {...p}><path d="M3 5h18l-7 9v6l-4-2v-4z"/></svg>;
    case "whatsapp": return <svg {...p} fill="currentColor" stroke="none" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>;
    default: return null;
  }
};

const Stars = ({ rating = 0, size = 12 }) => (
  <span style={{ display: "inline-flex", gap: 1, color: "var(--brand)" }}>
    {[1,2,3,4,5].map(i => <span key={i} style={{ opacity: i <= Math.round(rating) ? 1 : 0.25 }}><Icon name="star" size={size} /></span>)}
  </span>
);

/* ─── Placeholder ────────────────────────────────────────────────────────── */
const PP = ({ stripe = 0, label, sku }) => {
  const hues = [28, 210, 45, 0, 180, 250];
  const hue = hues[stripe % hues.length];
  const bg1 = `oklch(0.94 0.01 ${hue})`, bg2 = `oklch(0.88 0.015 ${hue})`;
  const angle = 20 + (stripe * 13) % 60;
  return (
    <div className="pp" style={{ background: `repeating-linear-gradient(${angle}deg,${bg1} 0 14px,${bg2} 14px 28px)` }}>
      <div className="pp-grid" />
      {label && <div className="pp-label"><span className="pp-sku">{sku}</span><span className="pp-name">{label}</span></div>}
      {["tl","tr","bl","br"].map(c => <div key={c} className={`pp-corner ${c}`} />)}
    </div>
  );
};

/* ─── SiteImageSlot ──────────────────────────────────────────────────────── */
const SiteImageSlot = ({ src, folder, fallback, onUpdate, showToast, style = {} }) => {
  const fileRef = useRef();
  const [uploading, setUploading] = useState(false);
  const handleFile = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await sbUpload("protech-media", `${folder}/${uid()}-${file.name.replace(/\s/g,"_")}`, file);
      onUpdate(url); showToast?.("تم تحديث الصورة ✓");
    } catch { showToast?.("فشل الرفع", "error"); }
    setUploading(false);
  };
  return (
    <div className="site-img" style={{ ...style, width:"100%", height:"100%" }}>
      {src ? <img src={src} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }} /> : fallback}
      <div className="site-img-edit" onClick={() => fileRef.current?.click()}>
        <Icon name={uploading ? "upload" : "image"} size={26} />
        <span>{uploading ? "جاري الرفع…" : "استبدل الصورة"}</span>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => handleFile(e.target.files[0])} />
    </div>
  );
};

/* ─── Product Card ───────────────────────────────────────────────────────── */
const ProductCard = ({ p, onAdd, onNavigate, onWish, isWished }) => {
  const imgs = Array.isArray(p.images) ? p.images : [];
  const thumb = imgs[0] || null;
  const hasOffer = p.is_offer && p.offer_price && p.offer_price < p.price;
  const discount = hasOffer
    ? Math.round((1 - p.offer_price / p.price) * 100)
    : (p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0);
  const displayPrice = hasOffer ? p.offer_price : p.price;
  const originalPrice = hasOffer ? p.price : p.old_price;
  const displayBadge = p.badge || (hasOffer ? `خصم ${discount}٪` : null);

  return (
    <article className="card" onClick={() => onNavigate?.("product", { product: p })}>
      <div className="card-media">
        {thumb ? <img src={optimizeImg(thumb, 400)} alt={p.name} loading="lazy" /> : <PP stripe={(p.id||0) % 6} label={p.name} sku={p.code} />}
        {displayBadge && <span className={`badge ${hasOffer ? "badge-offer" : ""}`}>{displayBadge}</span>}
        {p.free_shipping && <span className="badge badge-ship" style={{top:'auto',bottom:8}}>🚚 شحن مجاني</span>}
        <button
          className={`wish${isWished ? " wished" : ""}`}
          aria-label="حفظ"
          onClick={e => { e.stopPropagation(); onWish?.(p); }}>
          <Icon name="heart" size={15} />
        </button>
      </div>
      <div className="card-body">
        <div className="card-sku"><span className="sku-mono">{p.code}</span></div>
        <h3 className="card-name">{p.name}</h3>
        <div style={{ fontSize:"0.72rem", color:"var(--ink-3)", fontFamily:"var(--f-mono)", minHeight:"1.2em" }}>{(p.brand || "").toUpperCase()}</div>
        <div className="card-price-row">
          <div className="card-price">
            <span className="cur">ج.م</span>
            <span className={hasOffer ? "offer-price" : "amt"}>{fmtEGP(displayPrice)}</span>
            {originalPrice > displayPrice && <span className="retail">{fmtEGP(originalPrice)}</span>}
          </div>
        </div>
        <div className="card-foot">
          <div className="card-stock">
            {canOrder(p) ? <><span className="dot-green" />متوفر</> : <span style={{color:"var(--red)"}}>نفذ</span>}
          </div>
          <button className="add" disabled={!canOrder(p)} onClick={e => { e.stopPropagation(); onAdd?.(p); }}>
            <Icon name="plus" size={13} /> أضف للسلة
          </button>
        </div>
      </div>
    </article>
  );
};

/* ─── Header ─────────────────────────────────────────────────────────────── */
const SiteHeader = ({ cartCount, cartTotal, onCart, dark, setDark, navigate, logoSrc, wishCount, onWishlist }) => {
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState("");
  const [mobSearchOpen, setMobSearchOpen] = useState(false);
  const submitSearch = () => {
    if (q.trim()) window.fbq?.('track', 'Search', { search_string: q });
    navigate("shop", { search: q });
    setMobSearchOpen(false);
  };
  return (
    <header className="site-header">
      <div className="topbar">
        <div className="wrap topbar-inner">
          <div className="tb-left">
            <span className="tb-item"><Icon name="pin" size={13} /> التوصيل خلال يومين للقاهرة والجيزة والإسكندرية • ٣-٤ أيام لباقي المحافظات</span>
            <span className="tb-sep" />
            <span className="tb-item"><Icon name="shield" size={13} /> وكيل رسمي Total و Wadfow</span>
          </div>
          <div className="tb-right">
            <button className="tb-btn" onClick={() => setDark(!dark)}><Icon name={dark?"sun":"moon"} size={13} /></button>
            <span className="tb-sep" />
            <a className="tb-link" href={WHATSAPP_LINK}><Icon name="phone" size={13} /> ٠١٠٣٤٤٨٢٠٧١</a>
          </div>
        </div>
      </div>
      {/* MOBILE header: [cart + wish] | logo (center) | [search + profile] */}
      <div className="hdr-mobile">
        <div className="hdr-mob-side">
          <button className="hdr-mob-icon" onClick={onCart} aria-label="السلة">
            {cartCount > 0 && <span className="hdr-cart-badge">{cartCount}</span>}
            <Icon name="cart" size={22} />
          </button>
          <button className="hdr-mob-icon" onClick={onWishlist} aria-label="المفضلة">
            {wishCount > 0 && <span className="hdr-cart-badge" style={{background:"#e53e3e"}}>{wishCount}</span>}
            <Icon name="heart" size={22} />
          </button>
        </div>
        <button className="brand-btn brand-btn-mobile" onClick={() => navigate("home")} aria-label="بروتيك — Protech Stores">
          <div className="brand-mark">{logoSrc && <img src={logoSrc} alt="Protech بروتيك" />}</div>
        </button>
        <div className="hdr-mob-side">
          <button className="hdr-mob-icon" onClick={() => setMobSearchOpen(o => !o)} aria-label="بحث">
            <Icon name={mobSearchOpen ? "close" : "search"} size={22} />
          </button>
          <button className="hdr-mob-icon" onClick={() => navigate("orders")} aria-label="حسابي">
            <Icon name="user" size={22} />
          </button>
        </div>
      </div>
      {mobSearchOpen && (
        <div className="hdr-mob-search wrap">
          <div className="search" style={{width:"100%"}}>
            <input className="search-input" autoFocus placeholder="ابحث عن منتج، ماركة، كود…" value={q}
              onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === "Enter" && submitSearch()} />
            <button className="search-btn" onClick={submitSearch}><Icon name="search" size={17} /></button>
          </div>
        </div>
      )}
      {/* DESKTOP header: unchanged */}
      <div className="wrap hdr hdr-desktop">
        <button className="brand-btn" onClick={() => navigate("home")} aria-label="بروتيك — Protech Stores">
          <div className="brand-mark">{logoSrc && <img src={logoSrc} alt="Protech بروتيك" />}</div>
        </button>
        <div className="search">
          <input className="search-input" placeholder="ابحث عن منتج، ماركة، كود…" value={q} onChange={e => setQ(e.target.value)}
            onKeyDown={e => e.key === "Enter" && submitSearch()} />
          <button className="search-btn" onClick={submitSearch}><Icon name="search" size={17} /></button>
        </div>
        <div className="hdr-right">
          <button className="hdr-pill" onClick={() => navigate("orders")}>
            <Icon name="user" size={18} />
            <span className="hdr-pill-t"><small>تتبع</small><b>طلباتي</b></span>
          </button>
          <button className="hdr-pill" onClick={onWishlist} style={{position:"relative"}}>
            {wishCount > 0 && <span className="hdr-cart-badge" style={{background:"#e53e3e"}}>{wishCount}</span>}
            <Icon name="heart" size={18} />
            <span className="hdr-pill-t"><small>قائمة</small><b>المفضلة</b></span>
          </button>
          <button className="hdr-pill" onClick={onCart}>
            {cartCount > 0 && <span className="hdr-cart-badge">{cartCount}</span>}
            <Icon name="cart" size={18} />
            <span className="hdr-pill-t"><small>السلة</small><b>{fmtEGP(cartTotal)} ج.م</b></span>
          </button>
        </div>
      </div>
      <nav className="navbar">
        <div className="wrap nav-inner">
          <button className="nav-all"
            onClick={() => setMenu(m => !m)}>
            <Icon name="menu" size={15}/> كل الأقسام <Icon name="chevdown" size={11}/>
          </button>
          <button className="nav-link hot" onClick={() => navigate("shop", { category:"offers" })} style={{ border:0, background:"none" }}>
            <Icon name="tag" size={13} /> عروض اليوم
          </button>
          <button className="nav-link" onClick={() => navigate("shop", { category:"sets" })} style={{ border:0, background:"none" }}>
            <Icon name="case" size={13} /> اطقم وكومبو
          </button>
          <button className="nav-link" onClick={() => navigate("info","loyalty")} style={{ border:0, background:"none" }}>
            🎁 بطاقة الولاء
          </button>
          <div className="nav-spacer" />
          <a className="nav-link muted" href={WHATSAPP_LINK}><Icon name="chat" size={13} /> واتساب</a>
        </div>
        {menu && (
          <div className="mega" onMouseLeave={() => setMenu(false)}>
            <div className="wrap mega-inner">
              <div className="mega-cats">
                {CATS.map(c => (
                  <button key={c.id} className="mega-cat" onClick={() => { navigate("shop", { category: c.id }); setMenu(false); }} style={{ width:"100%", border:0, background:"none", cursor:"pointer", textAlign:"right" }}>
                    <span className="mega-cat-icon"><Icon name={c.icon} size={20} /></span>
                    <span className="mega-cat-text"><b>{c.ar}</b><small>{c.en}</small></span>
                    <span className="mega-cat-chev"><Icon name="chev" size={13} /></span>
                  </button>
                ))}
              </div>
              <div style={{padding:"28px 32px",display:"flex",flexDirection:"column",justifyContent:"center",gap:16,maxWidth:400}}>
                <div style={{fontFamily:"var(--f-mono)",fontSize:"0.7rem",color:"var(--brand)",letterSpacing:"0.1em",textTransform:"uppercase",fontWeight:700}}>بطاقة الولاء — LOYALTY CARD</div>
                <h3 style={{margin:0,fontSize:"1.1rem",fontWeight:900,lineHeight:1.4}}>بطاقة ولاء مجانية مع كل طلب 🎁</h3>
                <div className="hero-imgs" style={{display:"flex",flexDirection:"column",gap:10}}>
                  <div style={{display:"flex",alignItems:"flex-start",gap:10,padding:"12px 14px",background:"var(--brand-soft)",borderRadius:"var(--radius)",border:"1px solid var(--brand)"}}>
                    <span style={{fontSize:20,flexShrink:0}}>🏷️</span>
                    <div>
                      <div style={{fontWeight:700,fontSize:"0.88rem",marginBottom:2}}>خصم ١٠٠ ج.م على طلبك التاني</div>
                      <div style={{fontSize:"0.78rem",color:"var(--ink-3)"}}>استخدم البطاقة اللي بتيجي مع طلبك في أي طلب تاني وتوفر ١٠٠ جنيه.</div>
                    </div>
                  </div>
                  <div style={{display:"flex",alignItems:"flex-start",gap:10,padding:"12px 14px",background:"var(--bg-2)",borderRadius:"var(--radius)",border:"1px solid var(--line)"}}>
                    <span style={{fontSize:20,flexShrink:0}}>🎁</span>
                    <div>
                      <div style={{fontWeight:700,fontSize:"0.88rem",marginBottom:2}}>أهدِ صاحبك خصم ١٠٠ ج.م</div>
                      <div style={{fontSize:"0.78rem",color:"var(--ink-3)"}}>البطاقة التانية في الطرد هدية لأي حد تاني — مش لنفسك — يستخدمها في أول طلب له.</div>
                    </div>
                  </div>
                </div>
                <button onClick={()=>{navigate("info","loyalty");setMenu(false);}}
                  style={{alignSelf:"flex-start",background:"var(--brand)",color:"#fff",border:0,borderRadius:"var(--radius)",padding:"8px 16px",fontFamily:"var(--f-ar)",fontWeight:700,fontSize:"0.85rem",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:6}}>
                  اعرف أكثر <Icon name="arrow" size={12}/>
                </button>
              </div>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
};

/* ─── Hero Ticker ────────────────────────────────────────────────────────── */
const HeroTicker = () => (
  <div className="ticker">
    <div className="ticker-track">
      {[0,1].map(i => (
        <div className="ticker-group" key={i}>
          {[
            ["truck","توصيل خلال يومين للقاهرة والجيزة والإسكندرية و٣-٤ أيام لباقي المحافظات"],
            ["shield","وكيل رسمي Total و Wadfow"],
            ["tag","بطاقة ولاء مجانية مع كل طلب — خصم ١٠٠ ج.م على طلبك التاني"],
            ["chat","استشارة فنية مجانية"],
            ["phone","واتساب ٠١٠٣٤٤٨٢٠٧١"],
          ].map(([ic,txt],j)=>(
            <><span key={j}><Icon name={ic} size={13}/> {txt}</span><span className="dot">•</span></>
          ))}
        </div>
      ))}
    </div>
  </div>
);

/* ─── Hero ───────────────────────────────────────────────────────────────── */
const HeroA = ({ settings, navigate, onUpdateSettings, showToast, editMode }) => {
  const heroImgs = settings.hero_images?.value || {};
  const updateHeroImg = async (slot, url) => {
    const next = { ...heroImgs, [slot]: url };
    await sb(`site_settings?key=eq.hero_images`, { method:"PATCH", prefer:"return=minimal", body: JSON.stringify({ value: next }) });
    onUpdateSettings("hero_images", next);
  };

  return (
    <section className="hero hero-a">
      <div className="wrap">
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:32,alignItems:"center",padding:"48px 0 32px"}} className="hero-two-col">

          {/* LEFT — Text */}
          <div>
            <div className="eyebrow"><span className="num">01</span> <b>مرحباً بك في بروتيك</b></div>
            <h1 style={{fontSize:"clamp(2.8rem,5vw,4.5rem)",fontWeight:900,lineHeight:1.05,letterSpacing:"-0.02em",margin:"16px 0 20px"}}>
              الشغل عليك<br />
              <span style={{color:"var(--brand)"}}>والعدة علينا.</span>
            </h1>
            <p style={{fontSize:"1rem",color:"var(--ink-2)",margin:"0 0 28px",lineHeight:1.7}}>
              متجرك الإلكتروني لأدوات البناء والصيانة في مصر — الوكيل الرسمي لـ Total و Wadfow، توصيل خلال يومين للقاهرة والجيزة والإسكندرية و٣-٤ أيام لباقي المحافظات.
            </p>
            <div style={{display:"flex",gap:12,flexWrap:"wrap",marginBottom:32}}>
              <button className="btn btn-primary" onClick={() => navigate("shop")}>ابدأ التسوق <Icon name="arrow" size={15} /></button>
              <a className="btn btn-ghost" href={WHATSAPP_LINK}><Icon name="chat" size={13} /> تواصل واتساب</a>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",borderTop:"1px solid var(--line)",paddingTop:20,textAlign:"center"}}>
              <div style={{padding:"8px 0"}}>
                <b style={{display:"block",fontSize:"1.5rem",fontWeight:900,fontFamily:"var(--f-mono)",color:"var(--brand)"}}>١٠٠٪</b>
                <small style={{fontSize:"0.78rem",color:"var(--ink-3)"}}>منتجات أصلية</small>
              </div>
              <div style={{padding:"8px 0",borderRight:"1px solid var(--line)",borderLeft:"1px solid var(--line)"}}>
                <b style={{display:"block",fontSize:"1.5rem",fontWeight:900,fontFamily:"var(--f-mono)",color:"var(--brand)"}}>٢-٤ أيام</b>
                <small style={{fontSize:"0.78rem",color:"var(--ink-3)"}}>يومين للقاهرة والجيزة والإسكندرية</small>
              </div>
              <div style={{padding:"8px 0"}}>
                <b style={{display:"block",fontSize:"1.5rem",fontWeight:900,fontFamily:"var(--f-mono)",color:"var(--brand)"}}>٢٤/٧</b>
                <small style={{fontSize:"0.78rem",color:"var(--ink-3)"}}>دعم على واتساب</small>
              </div>
            </div>
          </div>

          {/* RIGHT — Images */}
          <div style={{display:"flex",flexDirection:"column",gap:10}}>

            {/* Slot 1 — main large */}
            <div style={{position:"relative",borderRadius:"var(--radius-md)",overflow:"hidden",aspectRatio:"16/10",background:"linear-gradient(135deg,#1a1a2e,#16213e)"}}>
              {heroImgs.slot1
                ? <img src={optimizeImg(heroImgs.slot1, 800)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}} />
                : <div style={{width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center",color:"rgba(255,255,255,0.15)"}}><Icon name="bolt" size={64} stroke={1}/></div>
              }
              <div style={{position:"absolute",bottom:10,insetInlineStart:10,background:"rgba(0,0,0,0.65)",backdropFilter:"blur(6px)",padding:"5px 10px",borderRadius:"var(--radius)"}}>
                <div style={{color:"var(--brand)",fontSize:"0.58rem",fontFamily:"var(--f-mono)",fontWeight:700,letterSpacing:"0.08em"}}>FEATURED</div>
                <div style={{color:"#fff",fontSize:"0.72rem",fontWeight:700}}>منتجات مميزة</div>
              </div>
              <button onClick={()=>navigate("shop")} style={{position:"absolute",bottom:10,insetInlineEnd:10,background:"var(--brand)",color:"#fff",border:0,borderRadius:"var(--radius)",padding:"6px 12px",fontFamily:"var(--f-ar)",fontWeight:700,fontSize:"0.72rem",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:4}}>
                تسوق الآن <Icon name="arrow" size={11}/>
              </button>
              {editMode && (
                <SiteImageSlot src={null} folder="hero"
                  fallback={null}
                  onUpdate={url=>updateHeroImg("slot1",url)}
                  showToast={showToast}
                  style={{position:"absolute",inset:0,zIndex:5}}
                />
              )}
            </div>

            {/* Slots 2 & 3 — side by side */}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>

              {/* Slot 2 */}
              <div style={{position:"relative",borderRadius:"var(--radius-md)",overflow:"hidden",aspectRatio:"1/1",background:"linear-gradient(135deg,#0f3460,#533483)"}}>
                {heroImgs.slot2
                  ? <img src={optimizeImg(heroImgs.slot2, 400)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}} />
                  : <div style={{width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center",color:"rgba(255,255,255,0.15)"}}><Icon name="tag" size={36} stroke={1}/></div>
                }
                <div style={{position:"absolute",bottom:8,insetInlineStart:8,background:"rgba(0,0,0,0.65)",backdropFilter:"blur(6px)",padding:"4px 8px",borderRadius:"var(--radius)"}}>
                  <div style={{color:"var(--brand)",fontSize:"0.55rem",fontFamily:"var(--f-mono)",fontWeight:700,letterSpacing:"0.08em"}}>OFFERS</div>
                  <div style={{color:"#fff",fontSize:"0.65rem",fontWeight:700}}>عرض الشهر</div>
                </div>
                <button onClick={()=>navigate("shop",{category:"offers"})} style={{position:"absolute",bottom:8,insetInlineEnd:8,background:"var(--brand)",color:"#fff",border:0,borderRadius:"var(--radius)",padding:"4px 9px",fontFamily:"var(--f-ar)",fontWeight:700,fontSize:"0.65rem",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:3}}>
                  تسوق <Icon name="arrow" size={9}/>
                </button>
                {editMode && (
  <SiteImageSlot src={null} folder="hero"
    fallback={null}
    onUpdate={url=>updateHeroImg("slot2",url)}
    showToast={showToast}
    style={{position:"absolute",inset:0,zIndex:5}}
  />
)}
              </div>

              {/* Slot 3 */}
              <div style={{position:"relative",borderRadius:"var(--radius-md)",overflow:"hidden",aspectRatio:"1/1",background:"linear-gradient(135deg,#2d1b0e,#5c3317)"}}>
                {heroImgs.slot3
                  ? <img src={optimizeImg(heroImgs.slot3, 400)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}} />
                  : <div style={{width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center",color:"rgba(255,255,255,0.15)"}}><Icon name="case" size={36} stroke={1}/></div>
                }
                <div style={{position:"absolute",bottom:8,insetInlineStart:8,background:"rgba(0,0,0,0.65)",backdropFilter:"blur(6px)",padding:"4px 8px",borderRadius:"var(--radius)"}}>
                  <div style={{color:"var(--brand)",fontSize:"0.55rem",fontFamily:"var(--f-mono)",fontWeight:700,letterSpacing:"0.08em"}}>CATEGORIES</div>
                  <div style={{color:"#fff",fontSize:"0.65rem",fontWeight:700}}>كل الأقسام</div>
                </div>
                <button onClick={()=>navigate("shop")} style={{position:"absolute",bottom:8,insetInlineEnd:8,background:"var(--brand)",color:"#fff",border:0,borderRadius:"var(--radius)",padding:"4px 9px",fontFamily:"var(--f-ar)",fontWeight:700,fontSize:"0.65rem",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:3}}>
                  تصفح <Icon name="arrow" size={9}/>
                </button>
                {editMode && (
                  <SiteImageSlot src={null} folder="hero"
                    fallback={null}
                    onUpdate={url=>updateHeroImg("slot3",url)}
                    showToast={showToast}
                    style={{position:"absolute",inset:0,zIndex:5}}
                  />
                )}
              </div>

            </div>
          </div>

        </div>
      </div>
      <HeroTicker />
    </section>
  );
};



/* ─── Sections ───────────────────────────────────────────────────────────── */
// Horizontal product rail with prev/next arrow buttons on desktop.
// Mobile keeps the native touch-scroll behaviour (arrows hidden < 900px).
// Arrows sit in the section's outer gutter so they never cover a card.
// Disabled state hides the arrow when we're already at that edge.
const Carousel = ({ children, className = "cat-carousel" }) => {
  const ref = useRef(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const isRtl = getComputedStyle(el).direction === 'rtl';
      const max = el.scrollWidth - el.clientWidth;
      const pos = isRtl ? Math.abs(el.scrollLeft) : el.scrollLeft;
      setAtStart(pos <= 2);
      setAtEnd(pos >= max - 2);
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', update); ro.disconnect(); };
  });
  const scroll = (dir) => {
    const el = ref.current;
    if (!el) return;
    const card = el.querySelector('.card') || el.firstElementChild;
    const step = card ? card.getBoundingClientRect().width + 14 : 280;
    const isRtl = getComputedStyle(el).direction === 'rtl';
    el.scrollBy({ left: (isRtl ? -1 : 1) * dir * step * 2, behavior: 'smooth' });
  };
  return (
    <div className="carousel-wrap">
      <button type="button" className="carousel-arrow carousel-arrow-prev" onClick={() => scroll(-1)} disabled={atStart} aria-label="السابق">‹</button>
      <div ref={ref} className={className}>{children}</div>
      <button type="button" className="carousel-arrow carousel-arrow-next" onClick={() => scroll(1)} disabled={atEnd} aria-label="التالي">›</button>
    </div>
  );
};

const Section = ({ id, num, eyebrow, title, children, cta }) => (
  <section id={id} className="section">
    <div className="wrap">
      <div className="sec-head">
        <div className="sec-eyebrow"><span className="num">{num}</span> <b>{eyebrow}</b></div>
        <h2 className="sec-title">{title}</h2>
        <div className="sec-rule" />
        {cta && <button className="sec-cta" onClick={cta.fn} style={{border:0,background:"none",cursor:"pointer"}}>{cta.label} <Icon name="chev" size={11}/></button>}
      </div>
      {children}
    </div>
  </section>
);

const TopSellingSection = ({ products, onAdd, navigate, onWish, isWished }) => {
  const [filter, setFilter] = useState("all");
  const [ranked, setRanked] = useState([]);
  useEffect(() => {
    sb('rpc/top_selling_codes', { method: 'POST', body: JSON.stringify({ p_limit: 40 }) })
      .then(rows => setRanked(Array.isArray(rows) ? rows.map(r => r.code) : []))
      .catch(() => {});
  }, []);
  const tabs = [{ id:"all",label:"الكل" }, ...CATS.filter(c=>!["new","offers"].includes(c.id)).slice(0,5).map(c=>({ id:c.id, label:c.ar.replace("أدوات ","").replace("عدد ","").replace("اطقم ","طقم ") }))];
  const items = products.filter(p => {
    if (filter==="all") return true;
    const cats = Array.isArray(p.categories) ? p.categories : [];
    return cats.includes(filter) || p.category===filter;
});
  return (
    <Section id="top" num="03" eyebrow="TOP SELLING" title="الأكثر مبيعاً هذا الشهر" cta={{ label:"عرض كل المنتجات", fn:()=>navigate("shop") }}>
      <div className="tabs">
        {tabs.map(t => <button key={t.id} className={`tab ${filter===t.id?"on":""}`} onClick={()=>setFilter(t.id)} style={{border:0,background:"none"}}>{t.label}</button>)}
        <div className="tabs-spacer" />
        <button className="tabs-filter" style={{border:"1px solid var(--line)",background:"none",cursor:"pointer"}}><Icon name="filter" size={13}/> فرز</button>
      </div>
      {items.length===0
        ? <div style={{textAlign:"center",padding:"32px 0",color:"var(--ink-3)"}}>{products.length ? "لا توجد منتجات بعد." : "جاري تحميل المنتجات…"}</div>
        : <Carousel>{sortTopSelling(items, PINNED_TOP_SELLING, ranked).slice(0,12).map(p=><ProductCard key={p.id} p={p} onAdd={onAdd} onNavigate={navigate} onWish={onWish} isWished={isWished?.(p.id)}/>)}</Carousel>
      }
    </Section>
  );
};

const OffersSection = ({ products, onAdd, navigate, onWish, isWished }) => {
  const offerProducts = products.filter(p => p.is_offer && p.offer_price);
  if (!offerProducts.length) return null;
  return (
    <Section id="offers" num="04" eyebrow="DAILY OFFERS" title="عروض اليوم" cta={{ label:"كل العروض", fn:()=>navigate("shop",{category:"offers"}) }}>
      <Carousel>
        {offerProducts.map(p=><ProductCard key={p.id} p={p} onAdd={onAdd} onNavigate={navigate} onWish={onWish} isWished={isWished?.(p.id)}/>)}
      </Carousel>
    </Section>
  );
};

/* Two-tone department icons: outline in ink, accent in brand orange. */
const DEPT_ICONS = {
  electric: { ink:["M7 6h9.5a3 3 0 0 1 0 6H7z","M11 12l-1.2 6.5h4L15 12","M12 18.5c0 2 2.5 3 4.5 2.2S20 20 21 21.5","M10.6 14.2H9.4"],
              acc:["M4 7.5h3v3H4z","M1.5 9H4","M15 8v2","M17.4 8v2"] },
  battery:  { ink:["M7 6h9.5a3 3 0 0 1 0 6H7z","M11 12l-.8 5h4.6l.7-5","M4 7.5h3v3H4z","M1.5 9H4"],
              acc:["M8.5 17h8a1 1 0 0 1 1 1v2.5a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1V18a1 1 0 0 1 1-1z","M10 19.3h1.5","M12.5 19.3H14"] },
  hand:     { ink:["M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z","M3.5 3.5l9 9"],
              acc:["M14.6 12.6l5.9 5.9a1.6 1.6 0 0 1-2.3 2.3l-5.9-5.9z"] },
  measuring:{ ink:["M3 7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z","M16 14.5h6v3h-6"],
              acc:["M9.5 8.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z","M18.2 14.5v1.4","M20.2 14.5v1.4","M22 14.5V19"] },
  safety:   { ink:["M5 15a7 7 0 0 1 14 0","M2.5 15h19v2.5h-19z"],
              acc:["M10.2 8.3h3.6V15h-3.6z","M7 19.5h10"] },
  car:      { ink:["M4.5 16H3v-3.5l2.2-4.3A2 2 0 0 1 7 7h8.5a2 2 0 0 1 1.6.8L20 11.5l1.3.5a1 1 0 0 1 .7 1V16h-1.5","M8.5 16h7","M5.5 11.5h13","M11.5 7.5v4"],
              acc:["M6.5 14a2 2 0 1 1 0 4 2 2 0 0 1 0-4z","M17.5 14a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"] },
  garden:   { ink:["M6 12.5h12v2.2H6z","M7.2 14.7h9.6l-1.3 6.3H8.5z"],
              acc:["M12 12.5V6.5","M12 9.5C9 9.5 7.3 7.6 7.3 5c3 0 4.7 1.7 4.7 4.5z","M12 8c2.6 0 4.6-1.6 4.6-4.2C14 3.8 12 5.3 12 8z"] },
  sets:     { ink:["M3 10h18v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19z","M3 13.8h18","M9 10V7.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V10"],
              acc:["M10.5 12.6h3v2.6h-3z"] },
  accessories:{ ink:["M6 2.5v5","M12 2.5v4","M18 2.5v3","M3 21.5h18"],
              acc:["M6 7.5l-1.3 1.8 2.6 2-2.6 2 2.6 2-2.6 2L6 19","M12 6.5l-1.3 1.8 2.6 2-2.6 2 2.6 2L12 17","M18 5.5l-1.3 1.8 2.6 2-2.6 2L18 15"] },
};
const DeptIcon = ({ id, size = 40 }) => {
  const ic = DEPT_ICONS[id] || DEPT_ICONS.sets;
  const p = { fill:"none", strokeWidth:1.4, strokeLinecap:"round", strokeLinejoin:"round" };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {ic.ink.map((d,i)=><path key={"i"+i} d={d} stroke="var(--ink)" {...p}/>)}
      {ic.acc.map((d,i)=><path key={"a"+i} d={d} stroke="var(--brand)" {...p}/>)}
    </svg>
  );
};

const CategoriesSection = ({ products, navigate }) => {
  const catsWithCount = CATS.filter(c=>!["new","offers"].includes(c.id)).map(c=>({ ...c, count:products.filter(p=>{
    const cats = Array.isArray(p.categories) ? p.categories : (p.category ? [p.category] : []);
    return cats.includes(c.id) || p.category === c.id;
  }).length }));

  return (
    <Section id="categories" num="05" eyebrow="ALL DEPARTMENTS" title="تسوق حسب القسم">
      <div className="dept-grid">
        {catsWithCount.map(c => (
          <button key={c.id} className="dept-tile" onClick={()=>navigate("shop",{category:c.id})}>
            <span className="dept-ico"><DeptIcon id={c.id}/></span>
            <span className="dept-txt"><b>{c.ar}</b>{c.count>0 && <small>{c.count} منتج</small>}</span>
          </button>
        ))}
      </div>
    </Section>
  );
};

const DealBanners = ({ settings, onUpdateSettings, showToast, editMode, navigate }) => {
  const banners = settings.banners?.value || {};
  const updateBanner = async (key, url) => {
    const next = { ...banners, [key]: url };
    await sb(`site_settings?key=eq.banners`, { method:"PATCH", prefer:"return=minimal", body: JSON.stringify({ value: next }) });
    onUpdateSettings("banners", next);
  };
  const BNR_META = [
    { key:"banner1", cls:"bnr-1", tag:"اطقم أدوات وكومبو", h3:"طقم أدوات كامل\nبسعر موفر", p:"طقم نجار • طقم سباك • طقم كهربائي", cta:"شاهد الطقم", action:()=>navigate("shop",{category:"sets"}) },
    { key:"banner2", cls:"bnr-2", tag:"بطاقة الولاء", h3:"مع كل طلب\nبطاقة خصم ١٠٠ ج.م", p:"أهدِ صاحبك بطاقة أو استخدمها في طلبك التاني", cta:"اعرف أكثر", action:()=>navigate("info","loyalty") },
    { key:"banner3", cls:"bnr-3", tag:"ماركات رسمية", h3:"Total و Wadfow\nمن الوكيل مباشرة", p:"منتجات أصلية ١٠٠٪ مع ضمان الوكيل", cta:"تصفح كل المنتجات", action:()=>navigate("shop") },
  ];
  return (
    <div className="banners-wrap" style={{ padding:"0 16px", marginBottom:0 }}>
      <div className="banners">
        {BNR_META.map(b => (
          <div key={b.key} className={`bnr ${b.cls}`} style={{padding:0}} onClick={b.action}>
            {banners[b.key] && <div className="bnr-bg" style={{backgroundImage:`url(${optimizeImg(banners[b.key], 500)})`}}/>}
            <div className="bnr-stripes"/>
            {editMode && (
              <button style={{position:"absolute",top:8,insetInlineEnd:8,zIndex:10,background:"var(--brand)",border:0,borderRadius:"var(--radius)",width:34,height:34,display:"grid",placeItems:"center",color:"#fff",cursor:"pointer"}}
                onClick={e => { e.stopPropagation(); const inp=document.createElement("input"); inp.type="file"; inp.accept="image/*"; inp.onchange=async()=>{ try{ const url=await sbUpload("protech-media",`banners/${uid()}-${inp.files[0].name.replace(/\s/g,"_")}`,inp.files[0]); updateBanner(b.key,url); }catch{} }; inp.click(); }}>
                <Icon name="image" size={15}/>
              </button>
            )}
            <div className="bnr-inner">
              <div className="bnr-tag">{b.tag}</div>
              <h3>{b.h3.split("\n").map((l,i)=><span key={i}>{l}{i===0&&<br/>}</span>)}</h3>
              <p>{b.p}</p>
              <span className="bnr-cta">{b.cta} <Icon name="arrow" size={13}/></span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// Full-width clickable banner → Gardening Tools. Image is editable in admin edit mode
// (uploaded like the other banners, stored under settings.banners.value.garden).
const GardenBanner = ({ settings, onUpdateSettings, showToast, editMode, navigate }) => {
  const banners = settings.banners?.value || {};
  const img = banners.garden;
  const updateBanner = async (url) => {
    const next = { ...banners, garden: url };
    await sb(`site_settings?key=eq.banners`, { method:"PATCH", prefer:"return=minimal", body: JSON.stringify({ value: next }) });
    onUpdateSettings("banners", next);
  };
  return (
    <div style={{ maxWidth:"var(--wrap)", margin:"6px auto 26px", padding:"0 16px" }}>
      <button className="garden-banner" onClick={()=>navigate("shop",{ category:"garden" })}
        style={{ position:"relative", display:"block", width:"100%", border:0, padding:0, cursor:"pointer",
          borderRadius:"var(--radius-lg,16px)", overflow:"hidden",
          background: img ? "#0b1a10" : "linear-gradient(120deg,#14532d,#22c55e)" }}>
        {img && <img src={optimizeImg(img, 1600)} alt="أدوات الحدائق" style={{ position:"absolute", inset:0, width:"100%", height:"100%", objectFit:"cover", filter:"brightness(1.15)" }}/>}
        <div style={{ position:"absolute", inset:0, background:"linear-gradient(90deg,rgba(0,0,0,.35),rgba(0,0,0,.05))" }}/>
        <div style={{ position:"absolute", inset:0, display:"flex", flexDirection:"column", alignItems:"flex-end", justifyContent:"center", textAlign:"right", padding:"0 6%", color:"#fff" }}>
          <div style={{ fontSize:"clamp(1.2rem,3.2vw,2.1rem)", fontWeight:900, fontFamily:"var(--f-ar)", lineHeight:1.2 }}>أدوات الحدائق</div>
          <div style={{ fontSize:"clamp(.72rem,1.7vw,1.05rem)", opacity:.92, fontFamily:"var(--f-ar)", marginTop:6 }}>مناشير • جزازات • أدوات العناية بالحديقة</div>
          <span style={{ marginTop:14, background:"var(--brand)", color:"#fff", padding:"9px 20px", borderRadius:"var(--radius)", fontWeight:800, fontFamily:"var(--f-ar)", fontSize:"clamp(.75rem,1.7vw,.95rem)", display:"inline-flex", alignItems:"center", gap:6 }}>تسوّق أدوات الحدائق <Icon name="arrow" size={14}/></span>
        </div>
        {editMode && (
          <span title="تغيير صورة البانر"
            onClick={e=>{ e.stopPropagation(); const inp=document.createElement("input"); inp.type="file"; inp.accept="image/*"; inp.onchange=async()=>{ try{ const blob=await compressImage(inp.files[0],1600,0.82); const url=await sbUpload("protech-media",`banners/garden-${uid()}.jpg`,blob); await updateBanner(url); showToast?.("تم تحديث صورة البانر ✓"); }catch(err){ showToast?.("فشل الرفع: "+String(err?.message||err).slice(0,160)); } }; inp.click(); }}
            style={{ position:"absolute", top:8, insetInlineEnd:8, zIndex:10, background:"var(--brand)", borderRadius:"var(--radius)", width:36, height:36, display:"grid", placeItems:"center", color:"#fff", cursor:"pointer" }}>
            <Icon name="image" size={16}/>
          </span>
        )}
      </button>
    </div>
  );
};

// All combos shown here — a product counts as a combo if it's in the
// "sets" (Tool Sets & Combos) category, or has a populated bundle_with.
// Savings badge = original_price − sell_price when both are known.
// Reuses the same ProductCard component as every other product rail so
// combos look identical to the rest of the site (wishlist heart, discount
// pill, free-shipping badge, add-to-cart button, etc.). Horizontal carousel
// keeps the swipe interaction from the previous version.
const CombosSection = ({ products, navigate, onAdd, onWish, isWished }) => {
  const isCombo = (p) => {
    const cats = Array.isArray(p.categories) ? p.categories : (p.category ? [p.category] : []);
    return cats.includes('sets') || (Array.isArray(p.bundle_with) && p.bundle_with.length > 0);
  };
  const combos = sortPinned((products || []).filter(isCombo), PINNED_SETS);
  if (!combos.length) return null;
  return (
    <Section id="home-combos" num="04d" eyebrow="COMBOS" title="كومبوهات وأطقم العدة"
      cta={{ label: "شوف كل الكومبوهات", fn: () => navigate("shop", { category: "sets" }) }}>
      <Carousel>
        {combos.map(p => (
          <ProductCard key={p.id} p={p} onAdd={onAdd} onNavigate={navigate}
            onWish={onWish} isWished={isWished ? isWished(p.id) : false}/>
        ))}
      </Carousel>
    </Section>
  );
};

const CategoryRail = ({ catId, num, eyebrow, title, desc, products, onAdd, navigate, onWish, isWished, pinnedCodes }) => {
  const items = products.filter(p => {
    const cats = Array.isArray(p.categories) ? p.categories : [];
    return cats.includes(catId) || p.category === catId;
});
  const sorted = pinnedCodes ? sortPinned(items, pinnedCodes) : items;
  if (!items.length) return null;
  return (
    <section id={catId} className="section cat-rail">
      <div className="wrap">
        <div className="rail-hero">
          <div className="rail-hero-text">
            <div className="sec-eyebrow"><span className="num">{num}</span> <b>{eyebrow}</b></div>
            <h2 className="sec-title">{title}</h2>
            <p className="rail-desc">{desc}</p>
            <button className="btn btn-dark" onClick={()=>navigate("shop",{category:catId})} style={{border:0,cursor:"pointer",alignSelf:"flex-start"}}>
              تصفح القسم كاملاً <Icon name="arrow" size={13}/>
            </button>
            <div className="rail-stat">
              <div><b>{items.length}</b><small>منتج متاح</small></div>
              <div><b>٦ أشهر</b><small>ضمان الوكيل</small></div>
              <div><b>٤.٨</b><small>تقييم العملاء</small></div>
            </div>
          </div>
          <div style={{overflow:"hidden"}}>
            <Carousel>
              {sorted.map(p=><ProductCard key={p.id} p={p} onAdd={onAdd} onNavigate={navigate} onWish={onWish} isWished={isWished?.(p.id)}/>)}
            </Carousel>
          </div>
        </div>
      </div>
    </section>
  );
};

const BrandsSection = () => (
  <section id="brands" className="section">
    <div className="wrap">
      <div className="sec-head">
        <div className="sec-eyebrow"><span className="num">06</span> <b>OFFICIAL BRANDS</b></div>
        <h2 className="sec-title">ماركات نحمل وكالتها الرسمية</h2>
        <div className="sec-rule" />
      </div>
      <div className="brands-grid">
        {[{name:"TOTAL",tag:"الوكيل الرسمي"},{name:"WADFOW",tag:"الوكيل الرسمي"},{name:"MAKITA"},{name:"DEWALT"},{name:"BOSCH"},{name:"STANLEY"},{name:"BLACK+DECKER"},{name:"INGCO"}].map(b=>(
          <div key={b.name} className="brand-tile">
            <span className="brand-logo">{b.name}</span>
            {b.tag && <small className="brand-tag">{b.tag}</small>}
          </div>
        ))}
      </div>
    </div>
  </section>
);

const REVIEWS_DATA = [
  { name:"محمود السيد", role:"عميل • القاهرة", rating:5, text:"اشتريت دريل توتال من بروتيك، جودة ممتازة وسعر أقل من السوق. التوصيل وصل بيتي في المعادي خلال ٣ أيام." },
  { name:"Ahmed Farouk", role:"عميل • الإسكندرية", rating:5, text:"أدوات ممتازة وأسعار معقولة. الطلب وصل بسرعة والتغليف كان محترم جداً، هكمل شراء من عندكم." },
  { name:"كريم عبد الرحمن", role:"عميل • الجيزة", rating:5, text:"اشتريت طقم أدوات وادفو وكنت متردد في البداية، لكن الجودة فاقت توقعاتي. خدمة عملاء ممتازة على الواتساب." },
];
const ReviewsSection = () => (
  <Section id="reviews" num="07" eyebrow="REAL REVIEWS" title="عملاؤنا يشهدون">
    <div className="reviews-grid">
      {REVIEWS_DATA.map((r,i) => (
        <article key={i} className="review">
          <div className="review-head"><Stars rating={r.rating} size={13}/><span className="review-verified"><Icon name="check" size={11}/> مشتري موثق</span></div>
          <p className="review-text">{r.text}</p>
          <div className="review-foot">
            <div className="review-avatar">{r.name[0]}</div>
            <div><b>{r.name}</b><small>{r.role}</small></div>
          </div>
        </article>
      ))}
    </div>
    <div className="reviews-strip">
      <div><b>٤.٨ / ٥</b><small>متوسط التقييم</small></div><span className="vr"/>
      <div><b>١٨٬٤٠٠+</b><small>مراجعة موثقة</small></div><span className="vr"/>
      <div><b>٩٤٪</b><small>يوصون بالمتجر</small></div><span className="vr"/>
      <div><b>٢-٤ أيام</b><small>متوسط التوصيل</small></div>
    </div>
  </Section>
);

/* ─── Footer ─────────────────────────────────────────────────────────────── */
const SiteFooter = ({ logoSrc, navigate }) => (
  <footer className="site-footer">
    <div className="wrap foot-top">
      <div className="foot-brand">
        <div className="foot-logo">{logoSrc && <img src={logoSrc} alt="Protech"/>}</div>
        <p>بروتيك — متجر إلكتروني للأدوات والمعدات في مصر. الوكيل الرسمي لـ Total و Wadfow. توصيل خلال يومين للقاهرة والجيزة والإسكندرية و٣-٤ أيام لباقي المحافظات.</p>
        <div className="foot-contact">
          <span><Icon name="phone" size={13}/> ٠١٠٣٤٤٨٢٠٧١</span>
          <span><Icon name="chat" size={13}/> واتساب ٢٤/٧</span>
          <a href={`mailto:${CONTACT_EMAIL}`} style={{color:"inherit",textDecoration:"none",direction:"ltr"}}><Icon name="mail" size={13}/> {CONTACT_EMAIL}</a>
          <span><Icon name="pin" size={13}/> الإسكندرية، مصر</span>
        </div>
      </div>
      <div className="foot-col">
        <h5>التسوق</h5>
        <ul>
          <li onClick={()=>navigate("shop")}>كل الأقسام</li>
          <li onClick={()=>navigate("shop",{category:"offers"})}>العروض</li>
          <li onClick={()=>navigate("shop",{category:"sets"})}>اطقم وكومبو</li>
          <li onClick={()=>navigate("shop",{category:"new"})}>وصل حديثاً</li>
        </ul>
      </div>
      <div className="foot-col">
        <h5>طلباتي</h5>
        <ul>
          <li onClick={()=>navigate("orders")}>تتبع طلبي</li>
          <li onClick={()=>window.open(TRACK_URL(),"_blank")}>تتبع الشحنة</li>
        </ul>
      </div>
      <div className="foot-col">
        <h5>الدعم</h5>
        <ul>
          <li onClick={()=>navigate("info","about")}>من نحن · About us</li>
          <li onClick={()=>navigate("contact")}>تواصل معنا · Contact us</li>
          <li onClick={()=>navigate("info","loyalty")}>بطاقة الولاء 🎁</li>
          <li onClick={()=>navigate("info","shipping")}>الشحن والتوصيل · Shipping</li>
          <li onClick={()=>navigate("info","returns")}>الاسترجاع والإلغاء · Refunds</li>
          <li onClick={()=>navigate("info","warranty")}>ضمان الأدوات</li>
          <li onClick={()=>navigate("info","privacy")}>سياسة الخصوصية · Privacy</li>
          <li onClick={()=>navigate("info","terms")}>الشروط والأحكام · Terms</li>
        </ul>
      </div>
      <div className="foot-col foot-news">
        <h5>اشترك للعروض</h5>
        <div className="news-row"><input placeholder="بريدك الإلكتروني"/><button><Icon name="arrow" size={13}/></button></div>
        <small>عروض حصرية وتخفيضات موسمية مباشرة على بريدك.</small>
      </div>
    </div>
    <div className="foot-bot"><div className="wrap foot-bot-inner">
      <span>© ٢٠٢٦ بروتيك. جميع الحقوق محفوظة.</span>
      <span className="foot-links">
        <span onClick={()=>navigate("info","privacy")}>سياسة الخصوصية</span>
        <span onClick={()=>navigate("info","terms")}>الشروط والأحكام</span>
        <span onClick={()=>navigate("info","returns")}>سياسة الاسترجاع والإلغاء</span>
        <span onClick={()=>navigate("info","shipping")}>سياسة الشحن</span>
        <span onClick={()=>navigate("info","about")}>من نحن</span>
        <span onClick={()=>navigate("contact")}>تواصل معنا</span>
      </span>
    </div></div>
  </footer>
);

/* ─── Cart Drawer ────────────────────────────────────────────────────────── */
const CartDrawer = ({ open, items, onClose, onInc, onDec, onRemove, navigate, products = [], onAdd }) => {
  const suggestions = smartSuggestions(items, products, { limit: 6 });
  const total = items.reduce((s,it) => s + (it.is_offer && it.offer_price ? it.offer_price : it.price) * it.qty, 0);
  return (
    <>
      <div className={`drawer-scrim${open?" on":""}`} onClick={onClose}/>
      <aside className={`drawer${open?" on":""}`}>
        <div className="drawer-head">
          <div><b>سلة المشتريات</b><small>{items.length} {items.length===1?"منتج":"منتجات"}</small></div>
          <button className="icon-btn" onClick={onClose}><Icon name="close" size={17}/></button>
        </div>
        {items.length===0 ? (
          <div className="drawer-empty">
            <div className="empty-icon"><Icon name="cart" size={36} stroke={1.2}/></div>
            <b>سلتك فاضية</b><p>ابدأ بتصفح العروض أو اختار قسم من الأقسام.</p>
            <button className="btn btn-primary" onClick={onClose} style={{border:0}}>تصفح المنتجات</button>
          </div>
        ) : (
          <>
            <div className="drawer-body">
              {items.map(it => {
                const displayPrice = it.is_offer && it.offer_price ? it.offer_price : it.price;
                const thumb = Array.isArray(it.images) ? it.images[0] : null;
                return (
                  <div key={it.id} className="drawer-item">
                    <div className="drawer-media">{thumb?<img src={optimizeImg(thumb, 150)} alt={it.name}/>:<PP stripe={(it.id||0)%6} label={it.name} sku={it.code}/>}</div>
                    <div className="drawer-meta">
                      <div className="drawer-sku">{it.code}</div>
                      <div className="drawer-name">{it.name}</div>
                      <div className="drawer-price"><span className="amt">{fmtEGP(displayPrice)} ج.م</span></div>
                      <div className="drawer-actions">
                        <div className="qty">
                          <button onClick={()=>onDec(it.id)}><Icon name="minus" size={11}/></button>
                          <span>{it.qty}</span>
                          <button onClick={()=>onInc(it.id)}><Icon name="plus" size={11}/></button>
                        </div>
                        <button className="drawer-del" onClick={()=>onRemove(it.id)}><Icon name="trash" size={13}/> حذف</button>
                      </div>
                    </div>
                  </div>
                );
              })}
              <SuggestionStrip items={suggestions} onAdd={onAdd} navigate={navigate} title="أضف كمان" dense={true} />
            </div>
            <div className="drawer-foot">
              <div className="drawer-row"><span>المجموع الفرعي</span><b>{fmtEGP(total)} ج.م</b></div>
              <div className="drawer-row"><span>الشحن</span><b style={{color:"var(--ink-3)"}}>يُحسب حسب المحافظة</b></div>
              <div className="drawer-row total"><span>الإجمالي</span><b>{fmtEGP(total)} ج.م +شحن</b></div>
              <button className="btn btn-primary btn-block checkout-cta" style={{border:0}} onClick={()=>{
                window.fbq?.('track', 'InitiateCheckout', {
                  num_items: items.reduce((s, it) => s + it.qty, 0),
                  value: Number(total) || 0,
                  currency: 'EGP',
                });
                logAnalytics('checkout_view');
                navigate("checkout");
              }}><span>إتمام الشراء</span><span className="cta-ico"><Icon name="arrow" size={13}/></span></button>
              <small className="drawer-note"><Icon name="shield" size={11}/> دفع آمن • إرجاع خلال ٧ أيام</small>
            </div>
          </>
        )}
      </aside>
    </>
  );
};

/* ─── Wishlist Drawer ────────────────────────────────────────────────────── */
const WishlistDrawer = ({ open, items, onClose, onAddToCart, onRemove }) => (
  <>
    <div className={`drawer-scrim${open?" on":""}`} onClick={onClose}/>
    <aside className={`drawer${open?" on":""}`}>
      <div className="drawer-head">
        <div><b>المفضلة</b><small>{items.length} منتج</small></div>
        <button className="icon-btn" onClick={onClose}><Icon name="close" size={17}/></button>
      </div>
      {items.length===0 ? (
        <div className="drawer-empty">
          <div className="empty-icon"><Icon name="heart" size={36} stroke={1.2}/></div>
          <b>قائمة المفضلة فاضية</b>
          <p>اضغط على قلب أي منتج لإضافته للمفضلة.</p>
          <button className="btn btn-primary" onClick={onClose} style={{border:0}}>تصفح المنتجات</button>
        </div>
      ) : (
        <>
          <div className="drawer-body">
            {items.map(it => {
              const thumb = Array.isArray(it.images) ? it.images[0] : null;
              const price = it.is_offer && it.offer_price ? it.offer_price : it.price;
              return (
                <div key={it.id} className="drawer-item">
                  <div className="drawer-media">{thumb?<img src={optimizeImg(thumb, 150)} alt={it.name}/>:<PP stripe={(it.id||0)%6} label={it.name} sku={it.code}/>}</div>
                  <div className="drawer-meta">
                    <div className="drawer-sku">{it.code}</div>
                    <div className="drawer-name">{it.name}</div>
                    <div className="drawer-price"><span className="amt">{fmtEGP(price)} ج.م</span></div>
                    <div className="drawer-actions">
                      <button className="add" style={{fontSize:"0.72rem",padding:"5px 9px"}} onClick={()=>onAddToCart(it)}>
                        <Icon name="plus" size={11}/> للسلة
                      </button>
                      <button className="drawer-del" onClick={()=>onRemove(it)}><Icon name="trash" size={13}/> حذف</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="drawer-foot">
            <button className="btn btn-primary btn-block" style={{border:0}}
              onClick={()=>{ items.forEach(p => onAddToCart(p)); onClose(); }}>
              إضافة الكل للسلة <Icon name="cart" size={14}/>
            </button>
            <button className="btn btn-ghost btn-block" style={{marginTop:6}} onClick={()=>{ items.forEach(p=>onRemove(p)); }}>
              مسح القائمة
            </button>
          </div>
        </>
      )}
    </aside>
  </>
);

/* ─── Shop page ──────────────────────────────────────────────────────────── */
const ShopPage = ({ products, onAdd, navigate, initialCat, initialSearch, onWish, isWished }) => {
  const [cat, setCat] = useState(initialCat || "all");
  const [search, setSearch] = useState(initialSearch || "");
  const [sort, setSort] = useState("default");

  useEffect(() => { if (initialCat) setCat(initialCat); }, [initialCat]);
  useEffect(() => { if (initialSearch) setSearch(initialSearch); }, [initialSearch]);

  let items = products.filter(p => {
    const cats = Array.isArray(p.categories) ? p.categories : [];
    const matchCat = cat==="all" || (cat==="offers" ? (p.is_offer && p.offer_price) : cat==="new" ? true : (cats.includes(cat) || p.category===cat));
    const s = search.toLowerCase();
    const matchSearch = !search || p.name?.toLowerCase().includes(s) || p.code?.toLowerCase().includes(s);
    return matchCat && matchSearch;
  });
  // Default sort: free-shipping products first (strongest marketing signal).
  // Explicit price sorts override this. Category-specific pinning applies on
  // top of the default sort so featured combos stay at the head of the "sets"
  // category page — but users who choose price sorting see pure price order.
  if (sort==="price_asc") items=[...items].sort((a,b)=>a.price-b.price);
  else if (sort==="price_desc") items=[...items].sort((a,b)=>b.price-a.price);
  else {
    items=[...items].sort((a,b)=>((b.free_shipping===true)?1:0)-((a.free_shipping===true)?1:0));
    if (cat === 'sets') items = sortPinned(items, PINNED_SETS);
  }

  const currentCatLabel = cat === 'all' ? 'الكل'
    : (CATS.find(c => c.id === cat)?.ar || 'الكل');
  return (
    <div className="shop-layout">
      <h1 style={{margin:"0 0 24px",fontSize:"1.6rem",fontWeight:900}}>{currentCatLabel}</h1>
      <div className="shop-grid">
        {/* Sidebar wraps each box in <details> so mobile shows collapsed
            drawers (products stay above the fold). Desktop CSS forces both
            drawers open via `[open]`-less styling and keeps them visible. */}
        <div className="shop-sidebar">
          <div className="sidebar-box">
            <details open>
              <summary>
                <span>🔍 بحث</span>
                {search && <span className="cat-current">{search}</span>}
              </summary>
              <div className="drawer-body">
                <h4>بحث</h4>
                <input className="form-input" value={search} onChange={e=>setSearch(e.target.value)} placeholder="اسم المنتج أو الكود…"/>
              </div>
            </details>
          </div>
          <div className="sidebar-box">
            <details>
              <summary>
                <span>📂 الأقسام</span>
                <span className="cat-current">{currentCatLabel}</span>
              </summary>
              <div className="drawer-body">
                <h4>الأقسام</h4>
                {[{id:"all",ar:"الكل"},...CATS].map(c => (
                  <button key={c.id} className={`sidebar-cat-btn${cat===c.id?" on":""}`} onClick={()=>setCat(c.id)}>{c.ar}</button>
                ))}
              </div>
            </details>
          </div>
        </div>
        <div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18,flexWrap:"wrap",gap:10}}>
            <span style={{color:"var(--ink-3)",fontSize:"0.85rem"}}>{items.length} منتج</span>
            <select className="form-input" style={{width:"auto",padding:"7px 12px"}} value={sort} onChange={e=>setSort(e.target.value)}>
              <option value="default">الترتيب الافتراضي</option>
              <option value="price_asc">السعر: من الأقل</option>
              <option value="price_desc">السعر: من الأعلى</option>
            </select>
          </div>
          {items.length===0
            ? <div style={{textAlign:"center",padding:"60px 0",color:"var(--ink-3)"}}><Icon name="search" size={40}/><p style={{marginTop:12}}>لا توجد نتائج.</p></div>
            : <div className="rail rail-3">{items.map(p=><ProductCard key={p.id} p={p} onAdd={onAdd} onNavigate={navigate} onWish={onWish} isWished={isWished?.(p.id)}/>)}</div>
          }
        </div>
      </div>
    </div>
  );
};

/* ─── Meta Pixel Advanced Matching ───────────────────────────────────────────
   Raises Event Match Quality: at checkout we already collect the customer's
   name / phone / city, so we hand that to the pixel (plaintext — fbevents.js
   normalises + SHA-256 hashes it in the browser before sending; the raw values
   never leave the device). Meta then matches the Purchase to a real account far
   more often, which lowers ad cost. Called once, right before we fire Purchase. */
const PIXEL_ID = '1876792236325466';
// Egyptian mobiles are 01XXXXXXXXX; Meta wants a country-coded number with no
// leading zero or symbols, so 01034482071 → 201034482071. Anything already
// starting with 20 (or other shapes) is just stripped to digits.
function normEgPhone(p){
  const d = String(p || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('20')) return d;
  if (d.startsWith('0'))  return '20' + d.slice(1);
  if (d.length === 10 && d.startsWith('1')) return '20' + d; // 1XXXXXXXXX (no zero)
  return d;
}
function fbAdvancedMatch({ name, phone, city, code } = {}){
  if (typeof window === 'undefined' || !window.fbq) return;
  const ud = {};
  const ph = normEgPhone(phone);
  if (ph) ud.ph = ph;
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length) {
    ud.fn = parts[0];
    if (parts.length > 1) ud.ln = parts.slice(1).join(' ');
  }
  const ct = String(city || '').trim();
  if (ct) ud.ct = ct;               // full city → ct. We deliberately do NOT set st:
                                     // fbevents truncates st to 2 chars, so an Egyptian
                                     // city name would hash to a meaningless stub.
  ud.country = 'eg';
  if (code) ud.external_id = String(code);
  // Re-init the same pixel with user data attached; this augments matching for
  // subsequent events (the Purchase we fire next). It does not re-fire PageView.
  // Immediately re-assert autoConfig=false so this second init can never re-enable
  // Meta's page-scraper (which used to double-fire Purchase — the fix we shipped).
  try {
    window.fbq('init', PIXEL_ID, ud);
    window.fbq('set', 'autoConfig', false, PIXEL_ID);
  } catch (_) {}
}

/* ─── Per-product SEO (SPA) ──────────────────────────────────────────────────
   The store is client-rendered, so each product page normally shares the home
   page's <head>. This injects a per-product title, description, Open Graph image
   and Product structured data (JSON-LD with sku=code, image, price, brand) when a
   product page is shown, so Google can index each product — and show its image —
   when someone searches its code. Cleaned up when leaving the page. */
const PSEO_SITE = 'https://www.protechstores.com';
const PSEO_DEFAULT_TITLE = typeof document !== 'undefined' ? document.title : '';
function pseoAbs(u){ if(!u) return ''; return /^https?:\/\//i.test(u) ? u : PSEO_SITE + (u.startsWith('/')?'':'/') + u; }
function applyProductSeo(product){
  if (typeof document === 'undefined' || !product) return;
  const imgs = (Array.isArray(product.images)?product.images:[]).map(pseoAbs).filter(Boolean);
  const img = imgs[0] || `${PSEO_SITE}/main-logo.svg`;
  const price = product.is_offer && product.offer_price ? product.offer_price : product.price;
  const code = String(product.code || '');
  const url = `${PSEO_SITE}/products/${code.toLowerCase()}`;
  const brand = product.brand ? String(product.brand) : 'Protech';
  const desc = (product.description && product.description.trim())
    ? product.description.trim().replace(/\s+/g,' ').slice(0,300)
    : `${product.name} — كود ${code}${product.brand ? ' — '+brand.toUpperCase() : ''}. متوفر في بروتيك ستورز، وكيل TOTAL و WADFOW في مصر. شحن لكل المحافظات.`;
  const title = `${product.name} (${code}) — بروتيك ستورز`;
  const set = (attr,key,val)=>{ let el=document.head.querySelector(`meta[${attr}="${key}"][data-pseo]`); if(!el){el=document.createElement('meta');el.setAttribute(attr,key);el.setAttribute('data-pseo','1');document.head.appendChild(el);} el.setAttribute('content',val); };
  document.title = title;
  set('name','description',desc);
  set('property','og:title',title);
  set('property','og:description',desc);
  set('property','og:type','product');
  set('property','og:url',url);
  set('property','og:image',img);
  set('name','twitter:card','summary_large_image');
  set('name','twitter:image',img);
  let canon=document.head.querySelector('link[rel="canonical"][data-pseo]');
  if(!canon){canon=document.createElement('link');canon.rel='canonical';canon.setAttribute('data-pseo','1');document.head.appendChild(canon);}
  canon.href=url;
  const ld={ '@context':'https://schema.org','@type':'Product',name:product.name,sku:code,mpn:code,image:imgs.length?imgs:[img],description:desc,brand:{'@type':'Brand',name:brand},offers:{'@type':'Offer',url,priceCurrency:'EGP',price:String(price),availability:canOrder(product)?'https://schema.org/InStock':'https://schema.org/OutOfStock',itemCondition:'https://schema.org/NewCondition'} };
  let s=document.getElementById('pseo-ld'); if(!s){s=document.createElement('script');s.type='application/ld+json';s.id='pseo-ld';document.head.appendChild(s);} s.textContent=JSON.stringify(ld);
  return ()=>{ document.title=PSEO_DEFAULT_TITLE; document.head.querySelectorAll('[data-pseo]').forEach(e=>e.remove()); const x=document.getElementById('pseo-ld'); if(x) x.remove(); };
}

/* ─── Product Detail ─────────────────────────────────────────────────────── */
// Arabic count of pieces: 1 قطعة واحدة, 2 قطعتان, 3–10 قطع, 11+ قطعة.
const stockLabel = (n) => n === 1 ? "قطعة واحدة" : n === 2 ? "قطعتان" : n <= 10 ? `${n} قطع` : `${n} قطعة`;

/* Long descriptions (kits, combos) collapse to the first few lines with a
   "عرض الكل" toggle, so the price and add-to-cart stay near the top. */
const DESC_PREVIEW_LINES = 6;
const DESC_COLLAPSE_AFTER = 9;
const ProductDescription = ({ text }) => {
  const [open, setOpen] = useState(false);
  const lines = text.split('\n');
  const long = lines.length > DESC_COLLAPSE_AFTER;
  const shown = long && !open ? lines.slice(0, DESC_PREVIEW_LINES).join('\n').trimEnd() : text;
  return (
    <div style={{borderTop:"1px solid var(--line, #e5e5e5)",paddingTop:12}}>
      <h2 style={{margin:"0 0 8px",fontSize:"1rem",fontWeight:800,color:"var(--ink)",display:"flex",alignItems:"center",gap:8}}>
        <span style={{width:4,height:16,borderRadius:2,background:"var(--brand)",display:"inline-block"}}/>
        تفاصيل ومواصفات المنتج
      </h2>
      <p style={{color:"var(--ink-2)",lineHeight:1.7,fontSize:"0.92rem",margin:0,whiteSpace:"pre-line"}}>{shown}{long && !open ? '…' : ''}</p>
      {long && (
        <button type="button" onClick={()=>setOpen(o=>!o)}
          style={{marginTop:6,padding:0,background:"none",border:"none",color:"var(--brand)",fontWeight:700,fontSize:"0.88rem",cursor:"pointer",fontFamily:"inherit"}}>
          {open ? 'عرض أقل ▲' : `عرض الكل (${lines.filter(l=>l.trim()).length} سطر) ▼`}
        </button>
      )}
    </div>
  );
};

const ProductDetailPage = ({ product, onAdd, products, navigate, onWish, isWished }) => {
  const [qty, setQty] = useState(1);
  const [activeImg, setActiveImg] = useState(0);
  // Variants: `product.variants` is an optional array of {name, price}. If
  // present, the customer picks one and its price + label overrides the
  // base product's price + gets appended to the cart line.
  const variants = Array.isArray(product.variants) ? product.variants.filter(v => v && v.name) : [];
  const hasVariants = variants.length > 0;
  const [variantIdx, setVariantIdx] = useState(0);
  useEffect(() => setVariantIdx(0), [product.id]);
  const selectedVariant = hasVariants ? variants[variantIdx] : null;
  useEffect(() => applyProductSeo(product), [product.id]);
  useEffect(() => {
    window.fbq?.('track', 'ViewContent', {
      content_ids: [product.id],
      content_name: product.name,
      content_type: 'product',
      value: Number(product.is_offer && product.offer_price ? product.offer_price : product.price) || 0,
      currency: 'EGP',
    });
    if (!product?.code) return;
    // Heartbeat — send product_view every 20s while tab is visible, so the
    // count query sees this viewer as active until they leave. Rows older
    // than ~45s stop counting toward "live viewers".
    const beat = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      logAnalytics('product_view', { product_id: product.id, product_code: product.code, product_name: product.name });
    };
    beat();
    const beatId = setInterval(beat, 20000);
    return () => clearInterval(beatId);
  }, [product.id, product.code]);
  const stockQty = parseInt(product.qty || 0) || 0;
  const imgs = Array.isArray(product.images) ? product.images : [];
  const bundleWith = bundleCompanions(product, products);
  const accessoriesRail = relatedAccessories(product, products);
  // "Similar" rail — auto-generated related products. Excludes the current
  // product, anything in the bundle widget, and anything already surfaced
  // in the accessories rail so a customer never sees the same card twice.
  const similarRail = smartSuggestions(product, products, {
    limit: 20,
    excludeIds: [product.id, ...bundleWith.map(p => p.id), ...accessoriesRail.map(p => p.id)],
  });
  const hasOffer = product.is_offer && product.offer_price && product.offer_price < product.price;
  const baseDisplay = hasOffer ? product.offer_price : product.price;
  // When a variant is chosen its price wins over the base price. Offer
  // discounts don't apply on top of variant pricing — variants are a
  // separate pricing dimension (different SKU-in-one).
  const displayPrice = selectedVariant ? parseFloat(selectedVariant.price) : baseDisplay;
  const discount = !selectedVariant && hasOffer
    ? Math.round((1-product.offer_price/product.price)*100)
    : (!selectedVariant && product.old_price>product.price ? Math.round((1-product.price/product.old_price)*100) : 0);
  const wished = isWished?.(product.id);
  const cartItem = selectedVariant
    ? { ...product, name: `${product.name} — ${selectedVariant.name}`, price: parseFloat(selectedVariant.price), offer_price: null, is_offer: false, variant_name: selectedVariant.name, qty }
    : { ...product, qty };
  return (
    <div className="product-detail">
      <div style={{fontSize:"0.8rem",color:"var(--ink-3)",marginBottom:24,display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
        <button onClick={()=>navigate("home")} style={{border:0,background:"none",color:"var(--brand)",cursor:"pointer",fontFamily:"var(--f-ar)",fontSize:"0.8rem"}}>الرئيسية</button>›
        <button onClick={()=>navigate("shop")} style={{border:0,background:"none",color:"var(--brand)",cursor:"pointer",fontFamily:"var(--f-ar)",fontSize:"0.8rem"}}>المتجر</button>›
        <span>{product.name}</span>
      </div>
      <div className="product-grid">
        <div>
          <div className="gallery-main">
            {imgs[activeImg] ? <img src={optimizeImg(imgs[activeImg], 800)} alt={product.name}/>: <PP stripe={(product.id||0)%6} label={product.name} sku={product.code}/>}
          </div>
          {imgs.length>1 && (
            <div className="gallery-thumbs">
              {imgs.map((img,i)=>(
                <div key={i} className={`gallery-thumb${activeImg===i?" on":""}`} onClick={()=>setActiveImg(i)}>
                  <img src={optimizeImg(img, 120)} alt=""/>
                </div>
              ))}
            </div>
          )}
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:14}}>
          <div style={{fontFamily:"var(--f-mono)",fontSize:"0.72rem",color:"var(--ink-3)"}}>{product.code}</div>
          <h1 style={{margin:0,fontSize:"1.6rem",fontWeight:900,lineHeight:1.3}}>{product.name}</h1>
          {product.brand && <div style={{fontSize:"0.78rem",fontFamily:"var(--f-mono)",color:"var(--brand)",fontWeight:700}}>{product.brand.toUpperCase()}</div>}
          {product.description && <ProductDescription key={product.id} text={product.description}/>}
          <div style={{display:"flex",alignItems:"baseline",gap:12}}>
            <span style={{fontSize:"2.2rem",fontWeight:900,fontFamily:"var(--f-mono)",color:hasOffer?"var(--red)":"var(--brand)"}}>{fmtEGP(displayPrice)}</span>
            <span style={{fontSize:"0.88rem",color:"var(--ink-3)"}}>ج.م</span>
            {discount>0 && <span style={{textDecoration:"line-through",color:"var(--ink-3)",fontSize:"1rem"}}>{fmtEGP(product.price)} ج.م</span>}
            {discount>0 && <span className="badge badge-offer" style={{position:"static"}}>خصم {discount}٪</span>}
          </div>
          {canOrder(product) ? (
            <div style={{color:stockQty > 0 && stockQty <= 3 ? "var(--red)" : "var(--green)",fontWeight:700,fontSize:"0.9rem",display:"flex",alignItems:"center",gap:8}}>
              <span className="dot-green" aria-hidden="true"></span>
              {stockQty <= 0 ? "متوفر"
                : stockQty <= 3 ? `باقي ${stockLabel(stockQty)} فقط في المخزن`
                : `متوفر في المخزن: ${stockLabel(stockQty)}`}
            </div>
          ) : (
            <div style={{color:"var(--red)",fontWeight:700,fontSize:"0.85rem"}}>✗ نفذ المخزون</div>
          )}
          {hasVariants && (
            <div style={{display:"flex",flexDirection:"column",gap:8}}>
              <div style={{fontWeight:800,fontSize:"0.9rem"}}>اختر النوع:</div>
              <div style={{display:"flex",flexDirection:"column",gap:8}}>
                {variants.map((v, i) => {
                  const on = i === variantIdx;
                  return (
                    <button key={i} type="button" onClick={()=>setVariantIdx(i)}
                      style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,textAlign:"right",padding:"12px 14px",border:`2px solid ${on ? 'var(--brand)' : 'var(--line)'}`,borderRadius:"var(--radius)",background:on ? '#fff7f2' : 'var(--bg-2)',cursor:"pointer",fontFamily:"var(--f-ar)"}}>
                      <span style={{fontWeight:700,fontSize:"0.92rem",flex:1}}>{v.name}</span>
                      <span style={{fontFamily:"var(--f-mono)",fontWeight:900,fontSize:"1rem",color:on ? 'var(--brand)' : 'var(--ink-2)'}}>{fmtEGP(v.price)} ج.م</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {canOrder(product) && (
            <>
              <div className="qty-row">
                <span style={{fontWeight:700,fontSize:"0.9rem"}}>الكمية:</span>
                <div className="qty-ctrl">
                  <button onClick={()=>setQty(q=>Math.max(1,q-1))}>−</button>
                  <span>{qty}</span>
                  <button onClick={()=>setQty(q=>Math.min(Number(product.qty||0)>0 ? product.qty : 20,q+1))}>+</button>
                </div>
              </div>
              <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
                <button className="btn btn-primary lg" style={{flex:1,border:0}} onClick={()=>onAdd(cartItem)}>+ أضف للسلة</button>
                <button className="btn btn-dark lg" style={{flex:1,border:0}} onClick={()=>{onAdd(cartItem);navigate("checkout");}}>اشترِ الآن</button>
                <button onClick={()=>onWish?.(product)}
                  style={{width:44,height:44,border:`1.5px solid ${wished?"#e53e3e":"var(--line)"}`,borderRadius:"var(--radius)",background:wished?"#fff0f0":"var(--bg)",color:wished?"#e53e3e":"var(--ink-3)",display:"grid",placeItems:"center",cursor:"pointer",flexShrink:0,transition:"all .15s"}}>
                  <Icon name="heart" size={18}/>
                </button>
              </div>
            </>
          )}
          <div style={{background:"var(--bg-2)",borderRadius:"var(--radius)",padding:"14px 16px",display:"flex",gap:20,flexWrap:"wrap"}}>
            {[["🚚","شحن ٢-٤ أيام"],["🔒","منتج أصلي"],["🔧","ضمان ٦ أشهر"],["↩️","استبدال ٧ أيام"]].map(([ic,t])=>(
              <span key={t} style={{fontSize:"0.8rem",color:"var(--ink-2)",display:"flex",alignItems:"center",gap:5}}><span>{ic}</span>{t}</span>
            ))}
          </div>
        </div>
      </div>
      <BundleRow product={product} companions={bundleWith} onAdd={onAdd}/>
      {similarRail.length>0 && (
        <div style={{marginTop:32}}>
          <h2 style={{fontSize:"1.3rem",fontWeight:900,marginBottom:14}}>منتجات مشابهة</h2>
          <Carousel>
            {similarRail.map(p => (
              <ProductCard key={p.id} p={p} onAdd={onAdd} onNavigate={navigate} onWish={onWish} isWished={isWished?.(p.id)}/>
            ))}
          </Carousel>
        </div>
      )}
      {accessoriesRail.length>0 && (
        <div style={{marginTop:28}}>
          <h2 style={{fontSize:"1.3rem",fontWeight:900,marginBottom:14}}>اكسسوارات ذات صلة</h2>
          <Carousel>
            {accessoriesRail.map(p => (
              <ProductCard key={p.id} p={p} onAdd={onAdd} onNavigate={navigate} onWish={onWish} isWished={isWished?.(p.id)}/>
            ))}
          </Carousel>
        </div>
      )}
      {canOrder(product) && (
        <div className="product-sticky-bar">
          {!BUY_NOW_ONLY_CODES.has(String(product.code||"").toUpperCase()) && (
            <button className="btn btn-primary lg" onClick={()=>onAdd(cartItem)}>+ أضف للسلة</button>
          )}
          <button className="btn btn-dark lg" onClick={()=>{onAdd(cartItem);navigate("checkout");}}>اشترِ الآن</button>
        </div>
      )}
    </div>
  );
};

// Products whose mobile sticky bar shows only "Buy now" (no add-to-cart).
const BUY_NOW_ONLY_CODES = new Set(["THKTHP41667"]);

/* ─── Checkout ───────────────────────────────────────────────────────────── */
const CheckoutPage = ({ cart, navigate, setCart, products, setProducts, showToast }) => {
  const [form, setForm] = useState({ name:"", phone:"", phone2:"", address:"", city:"", notes:"", allowOpen:true });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  // Promo code (free shipping). Single-use is enforced server-side in promo_codes.
  const [promo, setPromo] = useState("");
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoApplied, setPromoApplied] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  // What the applied code gives: { kind:'free_shipping' } or
  // { kind:'product_off', amount, minItemPrice } (e.g. فن_النجاره100).
  const [promoInfo, setPromoInfo] = useState(null);
  const [promoMsg, setPromoMsg] = useState("");
  const [promoChecking, setPromoChecking] = useState(false);

  const getPrice = (it) => it.is_offer && it.offer_price ? it.offer_price : it.price;
  const total = cart.reduce((s,it)=>s+getPrice(it)*it.qty,0);

  // Shipping = Aramex's price for this cart (zone of the governorate, the
  // cart's weight/volume from each product's Shipping specs, COD fee).
  const shipKg = cartChargeableKg(cart, products);
  const getShipping = (city) => city ? aramexShipping(city, shipKg, total) : 0;
  // Some products (e.g. big combos) grant free shipping automatically to any
  // order that contains them — checked at checkout so it's tamper-proof, no
  // promo code needed. We resolve against the live products list so the flag
  // can't be spoofed via a stale cart entry.
  const cartHasFreeShippingItem = cart.some(i => {
    const dbP = products.find(p => p.id === i.id);
    return dbP && dbP.free_shipping === true;
  });
  const baseShipping = form.city ? getShipping(form.city) : 0;
  // Free shipping if: a free-shipping code is applied, OR the cart contains a free-shipping product.
  const promoFreeShip = promoApplied && (!promoInfo || promoInfo.kind === 'free_shipping');
  const shipping = (promoFreeShip || cartHasFreeShippingItem) ? 0 : baseShipping;
  // Amount-off code: once per order, only if the cart has a product priced at
  // the code's minimum or more.
  const promoOffEligible = promoApplied && promoInfo?.kind === 'product_off'
    && cart.some(i => Number(getPrice(i)) >= Number(promoInfo.minItemPrice || 0));
  const promoDiscount = promoOffEligible ? Math.min(Number(promoInfo.amount) || 0, total) : 0;
const grand = total + shipping - promoDiscount;

  // Check a promo code with the server (does NOT consume it — that happens on order
  // placement). Applies free shipping in the UI if the code is valid and unused.
  const applyPromo = async () => {
    const c = (promo || "").trim();
    if (!c) { setPromoMsg("اكتب كود الخصم أولاً"); return; }
    setPromoChecking(true); setPromoMsg("");
    try {
      const r = await fetch('https://protech-stores.vercel.app/api/promo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: c, action: 'validate' }),
      });
      const d = await r.json();
      if (d.valid) {
        setPromoApplied(true); setPromoCode(d.code || c);
        const info = d.kind === 'product_off'
          ? { kind:'product_off', amount:Number(d.amount)||0, minItemPrice:Number(d.minItemPrice)||0 }
          : { kind:'free_shipping' };
        setPromoInfo(info);
        setPromoMsg(info.kind === 'product_off'
          ? `✓ تم تفعيل الكود — خصم ${fmtEGP(info.amount)} ج.م على المنتجات من ${fmtEGP(info.minItemPrice)} ج.م فأكثر`
          : "✓ تم تفعيل الكود — شحن مجاني 🎉");
      } else {
        setPromoApplied(false); setPromoCode(""); setPromoInfo(null);
        setPromoMsg(d.reason || "كود غير صالح أو مستخدم من قبل");
      }
    } catch (e) {
      setPromoApplied(false);
      setPromoMsg("تعذر التحقق من الكود، حاول مرة أخرى");
    }
    setPromoChecking(false);
  };
  const clearPromo = () => { setPromoApplied(false); setPromoCode(""); setPromoInfo(null); setPromo(""); setPromoMsg(""); };

  // Abandoned-cart capture: save the cart with a PLAIN insert (once per checkout session)
  // so the dashboard can follow up if they don't finish. A plain insert avoids the RLS
  // errors an upsert hits for anonymous visitors. Best-effort — never blocks checkout.
  const capturedRef = useRef(false);
  useEffect(() => {
    if (capturedRef.current) return;
    if (!/^01[0-9]{9}$/.test(form.phone) || !cart.length) return;
    const t = setTimeout(() => {
      capturedRef.current = true;
      sb('abandoned_carts', {
        method: 'POST',
        prefer: 'return=minimal',
        body: JSON.stringify({
          id: form.phone + '-' + Date.now().toString(36),
          phone: form.phone,
          name: form.name || '',
          items: cart.map(i => ({ id:i.id, code:i.code, name:i.name, qty:i.qty, price:getPrice(i) })),
          total: grand,
          status: 'open',
          updated_at: new Date().toISOString(),
        }),
      }).then(() => console.log('✓ abandoned cart saved'))
        .catch(err => { capturedRef.current = false; console.warn('abandoned cart save failed:', err); });
    }, 1500);
    return () => clearTimeout(t);
  }, [form.phone, form.name, form.city, form.allowOpen, cart, grand]);

  const validate = () => {
    const e={};
    if(!form.name.trim()) e.name="الاسم مطلوب";
    if(!/^01[0-9]{9}$/.test(form.phone)) e.phone="رقم الهاتف غير صحيح (01XXXXXXXXX)";
    // Second phone is optional. If present, must be valid and different from phone 1.
    if(form.phone2 && form.phone2.trim()) {
      if(!/^01[0-9]{9}$/.test(form.phone2.trim())) e.phone2="رقم الهاتف غير صحيح (01XXXXXXXXX)";
      else if(form.phone2.trim() === form.phone.trim()) e.phone2="لا يصح أن يكون نفس الرقم الأول";
    }
    if(!form.address.trim() || form.address.trim().length < 10) e.address="العنوان مطلوب (١٠ أحرف على الأقل)";
    if(!form.city) e.city="المحافظة مطلوبة";
    setErrors(e);
    return e;
  };

  // Checkout upsell: some products ship with only ONE 4A battery — if any of
  // them are in cart, offer the matching extra battery once per session per
  // product. Add more rules to the array as new combos launch.
  const BATTERY_UPSELL_RULES = [
    {
      // Drill + Grinder combo (Tidli206681+Tagli261521): ships with 1 × 4A battery.
      matches: (c) => c.includes('TIDLI206681') && c.includes('TAGLI261521'),
      addonCode: 'TFBLI20021',
      message: 'هذا العرض يحتوي على بطارية واحدة ٤ امبير',
    },
    {
      // 166-piece drill set (THKTHP41667): ships with 1 × 2A battery.
      matches: (c) => c === 'THKTHP41667',
      addonCode: 'TFBLI20011',
      message: 'هذا العرض يحتوي على بطارية واحدة ٢ امبير',
    },
  ];
  const cartCodesUpper = cart.map(i => String(i.code || '').toUpperCase());
  const activeBatteryUpsell = (() => {
    for (const rule of BATTERY_UPSELL_RULES) {
      const anchor = cart.find(i => rule.matches(String(i.code || '').toUpperCase()));
      if (!anchor) continue;
      // Skip if the customer already has the matching battery in cart.
      if (cartCodesUpper.includes(rule.addonCode.toUpperCase())) continue;
      const addon = products.find(p => String(p.code || '').toUpperCase() === rule.addonCode.toUpperCase());
      if (!addon) continue;
      return { rule, anchor, addon };
    }
    return null;
  })();
  const [showBatteryUpsell, setShowBatteryUpsell] = useState(false);

  const submit = async () => {
    if(!cart.length) return;
    const errs = validate();
    const bad = ["name","phone","phone2","city","address"].filter(k => errs[k]);
    if (bad.length) {
      // The errors sit next to the fields at the top of the form; on a phone
      // the button is far below them, so without this the customer just sees
      // "the button does nothing". Jump to the first problem and say what it is.
      const el = document.getElementById("co-" + bad[0]);
      if (el) { el.scrollIntoView({ behavior:"smooth", block:"center" }); setTimeout(()=>{ try { el.focus({ preventScroll:true }); } catch {} }, 400); }
      showToast("⚠️ " + errs[bad[0]] + (bad.length > 1 ? ` (+${bad.length-1} خانة أخرى)` : ""), "error", 4000);
      return;
    }
    // Synchronous guard: a fast double-click / re-submit can fire before the
    // disabled state re-renders, which double-counts the order (incl. on Meta Pixel).
    if(submittingRef.current) return;
    // Battery upsell: interrupt the first submit if the cart contains a combo
    // with a battery upsell rule and the customer hasn't yet dismissed it this
    // session. Dismiss flag is PER-RULE so each combo gets its own single chance.
    if (activeBatteryUpsell) {
      const flagKey = `protech_battery_upsell_seen_${activeBatteryUpsell.rule.addonCode}`;
      let seen = false;
      try { seen = !!sessionStorage.getItem(flagKey); } catch {}
      if (!seen) {
        setShowBatteryUpsell(true);
        return;
      }
    }
    submittingRef.current = true;
    setLoading(true);
    try {
      const code = mkCode();
      const orderId = uid();
      const phone2Trim = (form.phone2 || '').trim();
      const orderPayload = {
        id: orderId,
        code, customer_name:form.name, phone:form.phone,
        ship_code:"",
        address: `${form.city} - ${form.address}`,
        city: form.city,
        notes: form.notes || "",
        allow_open: form.allowOpen,
        // Do NOT snapshot buy_price here: the storefront must not read cost
        // columns (they're locked from the public key for security), and the
        // admin resolves each line's cost from the product/invoice anyway
        // (lineBuyPrice falls back to the product's current buy_price when a
        // line carries none). Including it here would save 0 once the column
        // is hidden, which is worse than leaving it absent.
        products: cart.map(i=>({ id:i.id, code:i.code, name:i.name, qty:i.qty, price:getPrice(i) })),
        total:grand, status:"Processing",
        ...(promoApplied && promoCode ? { promo_code: promoCode, discount: promoDiscount } : {}),
        date: new Date().toISOString().split("T")[0],
        est_shipping:shipping, actual_shipping:0, warehouse_confirmed:false,
      };
      if (phone2Trim) orderPayload.second_phone = phone2Trim;
      // Save the order with a time limit and up to 3 tries. The order id is
      // the table's primary key, so if an earlier try reached the server but
      // its answer was lost, the retry gets "duplicate key" — which means the
      // order IS saved, never a second copy.
      const insertOrder = async (payload) => {
        let lastErr;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await sb("orders", { method:"POST", prefer:"return=minimal", timeout: 15000, body: JSON.stringify(payload) });
            return;
          } catch (err) {
            const m = String(err?.message || err);
            if (/23505|duplicate key|orders_pkey/i.test(m)) return;
            lastErr = err;
            // Only retry network problems; a real database rejection won't fix itself.
            const transient = (err?.status >= 500) || /SB_TIMEOUT|Failed to fetch|NetworkError|Load failed|network/i.test(m);
            if (!transient) throw err;
            await new Promise(r => setTimeout(r, 1500));
          }
        }
        throw lastErr;
      };
      try {
        await insertOrder(orderPayload);
      } catch (err) {
        // Fallback: if the `second_phone` column doesn't exist yet in Supabase
        // the insert will fail with "Could not find the 'second_phone' column".
        // Retry without it so the order still saves — Bosta still gets the
        // second number because /api/bosta reads it from the body separately.
        if (phone2Trim && /second_phone/i.test(String(err?.message || err))) {
          const { second_phone: _drop, ...fallback } = orderPayload;
          await insertOrder(fallback);
        } else { throw err; }
      }

      // Redeem the promo code (mark it used — single-use, enforced atomically
      // server-side). Best-effort: the order is already saved, so this never blocks.
      if (promoApplied && promoCode) {
        fetch('https://protech-stores.vercel.app/api/promo', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          // keepalive: finish the request even though we navigate to the confirmation
          // page a few ms later — without it the browser aborts the in-flight fetch
          // and the promo never gets marked used.
          keepalive: true,
          body: JSON.stringify({ code: promoCode, action: 'redeem', orderId, phone: form.phone }),
        }).catch(err => console.warn('promo redeem failed (order still saved):', err));
      }

      // Fire Bosta shipment (non-blocking). keepalive: true is CRITICAL — this
      // fetch is dispatched a few ms before we navigate() to the confirmation
      // page, and without keepalive the browser aborts the in-flight request on
      // unmount. That bug meant /api/bosta never ran (so no shipment, no stock
      // decrement, no WhatsApp confirmation message), even though the order row
      // saved cleanly. keepalive tells the browser to finish the POST regardless.
      fetch('https://protech-stores.vercel.app/api/bosta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          orderId,
          customerName: form.name,
          phone:        form.phone,
          secondPhone:  phone2Trim || undefined,
          city:         form.city,
          address:      form.address,
          notes:        form.notes || '',
          total:        grand,
          allowOpen:    form.allowOpen,
        }),
      })
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          console.log('✅ Aramex shipment created:', data.trackingNumber);
        } else {
          console.warn('⚠️ Aramex shipment not created:', data);
        }
      })
      .catch(err => {
        console.warn('⚠️ Shipment request failed (order still saved):', err);
      });

      // NOTE: the order-confirmation WhatsApp message is NOT sent here. It is sent
      // ~6 hours after the order by the scheduled sender (/api/wa-cron), which waits
      // until Bosta has assigned the ship code so the customer gets the real tracking
      // number. Sending here at checkout time would fire before the code exists.

      // This phone's open abandoned carts are marked "converted" by a database
      // trigger when the order row is inserted — visitors can't edit carts.

      // Stock decrement happens SERVER-SIDE in /api/bosta (uses service_role key
      // so RLS can't block it, and is idempotent via the ship_code guard). We used
      // to also decrement here, but that caused every order to subtract stock twice.
      // Client-side we just update the local cache so the UI immediately reflects
      // the new qty — the DB was updated by /api/bosta right after we called it.
      setProducts(prev=>prev.map(p=>{ const ci=cart.find(i=>i.id===p.id); return ci?{...p,qty:Math.max(0,p.qty-ci.qty)}:p; }));
      // Attach customer match data (hashed in-browser) so Meta can match this
      // Purchase to a real account — higher Event Match Quality, cheaper ads.
      fbAdvancedMatch({ name: form.name, phone: form.phone, city: form.city, code });
      // eventID = order code lets Meta deduplicate if this ever fires twice for one order.
      window.fbq?.('track', 'Purchase', {
        value: Number(grand) || 0,
        currency: 'EGP',
        content_ids: cart.map(i => i.id),
        content_type: 'product',
        num_items: cart.reduce((s, i) => s + i.qty, 0),
      }, { eventID: code });
      logAnalytics('order_confirmed');
      setCart([]);
      sessionStorage.setItem("protech_order", JSON.stringify({orderCode:code,customerName:form.name,phone:form.phone,total:grand,city:form.city}));
navigate("confirmation",{orderCode:code,customerName:form.name,phone:form.phone,total:grand,city:form.city});
    } catch(e) {
      console.error('order submit failed:', e);
      const raw = String(e?.message || '');
      const isNetwork = /SB_TIMEOUT|Failed to fetch|NetworkError|Load failed|network/i.test(raw);
      const detail = raw ? raw.replace(/\s+/g,' ').slice(0,200) : '';
      showToast(isNetwork
        ? "تعذر إرسال الطلب بسبب ضعف الاتصال. اضغط «اشترِ الآن» مرة أخرى."
        : (detail ? `حدث خطأ: ${detail}` : "حدث خطأ. حاول مرة أخرى."), "error");
      submittingRef.current = false;
    }
    setLoading(false);
  };

  const isPhoneField = (f) => f === "phone" || f === "phone2";
  const inp = (f) => ({
    id: "co-" + f,
    className:`form-input${errors[f]?" err":""}`, value:form[f],
    onChange:e=>{ const v = isPhoneField(f) ? phoneDigits(e.target.value) : e.target.value; setForm(x=>({...x,[f]:v})); if (errors[f]) setErrors(er=>({ ...er, [f]: undefined })); },
    ...(isPhoneField(f) ? { onBlur:e=>{ const v = normEgMobile(e.target.value); setForm(x=>({...x,[f]:v})); } } : {}),
  });

  if(!cart.length) return <div style={{textAlign:"center",padding:"80px 16px"}}><h2>سلتك فارغة</h2><button className="btn btn-primary" style={{marginTop:20,border:0}} onClick={()=>navigate("shop")}>العودة للتسوق</button></div>;

  return (
    <div className="checkout-wrap">
      <h1 style={{margin:"0 0 6px",fontWeight:900}}>إتمام الطلب</h1>
      <p style={{color:"var(--ink-3)",marginBottom:28}}>أدخل بياناتك لإتمام عملية الشراء</p>
      <div className="checkout-grid">
        <div>
          <div className="checkout-section">
            <h3><span className="step-num">١</span> بيانات التواصل</h3>
            <div className="form-row">
              <div className="form-group"><label>الاسم الكامل *</label><input {...inp("name")} placeholder="محمد أحمد"/>{errors.name&&<span className="form-err">{errors.name}</span>}</div>
              <div className="form-group">
                <label>رقم الهاتف *</label>
                <input {...inp("phone")} placeholder="01XXXXXXXXX" dir="ltr" inputMode="tel"/>
                <div style={{marginTop:6,padding:"8px 11px",background:"rgba(37,211,102,0.10)",border:"1px solid rgba(37,211,102,0.40)",borderRadius:9,fontSize:"0.82rem",color:"var(--ink-1)",lineHeight:1.65,display:"flex",alignItems:"flex-start",gap:7}}>
                  <span style={{fontSize:"1.05rem",lineHeight:1.2}} aria-hidden="true">💬</span>
                  <span><b style={{color:"#128C4B"}}>مهم:</b> اكتب رقم شغّال عليه واتساب — هنبعتلك عليه تأكيد الطلب وتفاصيله ورابط تتبع الشحنة. لو الرقم مش عليه واتساب الرسايل مش هتوصلك.</span>
                </div>
                {errors.phone&&<span className="form-err">{errors.phone}</span>}
              </div>
            </div>
            <div className="form-group" style={{marginTop:12}}>
              <label>رقم هاتف احتياطي (اختياري)</label>
              <input {...inp("phone2")} placeholder="01XXXXXXXXX" dir="ltr" inputMode="tel"/>
              <div style={{fontSize:"0.78rem",color:"var(--ink-2)",marginTop:5,lineHeight:1.6}}>
                رقم إضافي يستخدمه مندوب التوصيل للاتصال بس لو ما قدرش يوصلك على الرقم الأساسي — مش لازم يكون عليه واتساب.
              </div>
              {errors.phone2&&<span className="form-err">{errors.phone2}</span>}
            </div>
          </div>
          <div className="checkout-section">
            <h3><span className="step-num">٢</span> عنوان التوصيل</h3>
            <div className="form-group"><label>المحافظة *</label>
              <select id="co-city" className={`form-input${errors.city?" err":""}`} value={form.city} onChange={e=>{ setForm(x=>({...x,city:e.target.value})); if (errors.city) setErrors(er=>({ ...er, city: undefined })); }}>
                <option value="">اختر المحافظة</option>
              {["القاهرة","الجيزة","الإسكندرية","الشرقية","الدقهلية","القليوبية","المنوفية","الغربية","كفر الشيخ","البحيرة","الإسماعيلية","السويس","بورسعيد","دمياط","سوهاج","أسيوط","المنيا","الفيوم","بني سويف","قنا","الأقصر","أسوان","مرسي مطروح","الساحل الشمالي","البحر الأحمر","الوادي الجديد","جنوب سيناء"].map(g=><option key={g}>{g}</option>)}
              </select>
              {errors.city&&<span className="form-err">{errors.city}</span>}
              {form.city && (
                <div style={{fontSize:"0.78rem",color:"var(--brand)",marginTop:4,fontWeight:600}}>
                  تكلفة الشحن إلى {form.city}: {fmtEGP(shipping)} ج.م • التوصيل خلال {deliveryEta(form.city)}
                </div>
              )}
            </div>
            <div className="form-group"><label>العنوان بالتفصيل *</label><input {...inp("address")} placeholder="الشارع، الحي، المدينة"/>{errors.address&&<span className="form-err">{errors.address}</span>}</div>
            <div className="form-group"><label>ملاحظات (اختياري)</label><textarea className="form-input" style={{height:72,resize:"none"}} value={form.notes} onChange={e=>setForm(x=>({...x,notes:e.target.value}))} placeholder="أي تعليمات خاصة بالتوصيل…"/></div>
            <div style={{display:"flex",alignItems:"center",gap:10,background:"var(--bg-2)",border:"1px solid var(--line)",borderRadius:"var(--radius)",padding:"12px 14px",fontSize:"0.9rem",fontWeight:600}}>
              <span style={{fontSize:18}}>📦</span>تقدر تفتح الشحنة وتعاينها قبل الدفع
            </div>
          </div>
          <div className="checkout-section" style={{borderColor:"var(--brand)",borderWidth:2}}>
            <h3><span className="step-num">٣</span> طريقة الدفع</h3>
            <div className="payment-option"><div style={{fontSize:26}}>💰</div><div><b>الدفع عند الاستلام</b><br/><small style={{color:"var(--ink-3)"}}>ادفع نقداً عند وصول طلبك</small></div><span className="badge" style={{position:"static",marginInlineStart:"auto"}}>✓ المتاح</span></div>
          </div>
        </div>
        <div className="order-summary">
          <h3>ملخص طلبك</h3>
          <div className="summary-items">
            {cart.map(it=>{
              const thumb=Array.isArray(it.images)?it.images[0]:null;
              return (
                <div key={it.id} className="summary-item">
                  <div className="summary-item-img">{thumb?<img src={optimizeImg(thumb, 100)} alt=""/>:<PP stripe={(it.id||0)%6} label={it.name} sku={it.code}/>}</div>
                  <div style={{flex:1}}><div className="summary-item-name">{it.name}</div><div className="summary-item-qty">× {it.qty}</div></div>
                  <div className="summary-item-price">{fmtEGP(getPrice(it)*it.qty)}</div>
                </div>
              );
            })}
          </div>
          <div className="summary-divider"/>
          <div className="summary-row"><span style={{color:"var(--ink-3)"}}>المجموع الفرعي</span><b>{fmtEGP(total)} ج.م</b></div>
          <div className="summary-row">
            <span style={{color:"var(--ink-3)"}}>الشحن {form.city ? `(${form.city})` : ""}</span>
            <b style={{color:shipping===0?"var(--green)":undefined}}>
              {promoFreeShip ? "مجاني 🎉 (كود خصم)"
                : cartHasFreeShippingItem ? "مجاني 🎉 (شحن مجاني)"
                : !form.city ? "اختر المحافظة"
                : shipping===0 ? "مجاني 🎉"
                : `${fmtEGP(shipping)} ج.م`}
            </b>
          </div>
          {/* Promo code — free shipping, single use. Collapsed behind a small
              link so customers don't think it's a required field. */}
          {!promoOpen && !promoApplied ? (
            <button type="button" onClick={()=>setPromoOpen(true)}
              style={{display:"block",margin:"8px 0 4px",padding:0,background:"none",border:0,color:"var(--ink-3)",fontSize:"0.8rem",textDecoration:"underline",cursor:"pointer",fontFamily:"inherit"}}>
              🎟️ عندك كود خصم؟ (اختياري)
            </button>
          ) : (
          <div style={{margin:"8px 0 4px",padding:"12px",background:"var(--bg-2)",border:`1px solid ${promoApplied?"var(--green)":"var(--line)"}`,borderRadius:"var(--radius)"}}>
            <label style={{display:"block",fontSize:"0.82rem",fontWeight:800,marginBottom:6}}>🎟️ كود الخصم <span style={{fontWeight:600,color:"var(--ink-3)"}}>(اختياري — اتركه فارغاً لو مش معاك كود)</span></label>
            <div style={{display:"flex",gap:8}}>
              <input className="form-input" style={{flex:1}} value={promo} dir="auto"
                onChange={e=>setPromo(e.target.value)} placeholder="بروتيك-XXXX" disabled={promoApplied}
                onKeyDown={e=>{ if(e.key==='Enter'){ e.preventDefault(); applyPromo(); } }}/>
              {promoApplied
                ? <button className="btn btn-ghost" style={{whiteSpace:"nowrap",padding:"0 14px"}} onClick={clearPromo}>إلغاء</button>
                : <button className="btn btn-dark" style={{border:0,whiteSpace:"nowrap",padding:"0 14px"}} onClick={applyPromo} disabled={promoChecking}>
                    {promoChecking?"جارٍ…":"فعل كود الخصم"}
                  </button>}
            </div>
            {promoMsg && <div style={{fontSize:"0.78rem",marginTop:6,fontWeight:700,color:promoApplied?"var(--green)":"var(--brand)"}}>{promoMsg}</div>}
          </div>
          )}
          {promoApplied && promoInfo?.kind === 'product_off' && (
            <div className="summary-row">
              <span style={{color:"var(--ink-3)"}}>خصم الكود ({promoCode})</span>
              <b style={{color: promoDiscount ? "var(--green)" : "var(--ink-3)"}}>
                {promoDiscount ? `− ${fmtEGP(promoDiscount)} ج.م` : `يعمل على المنتجات من ${fmtEGP(promoInfo.minItemPrice)} ج.م فأكثر`}
              </b>
            </div>
          )}
          <div className="summary-total"><span>الإجمالي</span><span className="amt">{fmtEGP(grand)} ج.م</span></div>
          <button className="btn btn-primary btn-block" style={{marginTop:18,padding:14,fontSize:"0.95rem",border:0}} onClick={submit} disabled={loading}>
            {loading?"جاري إتمام الطلب…":"اشترِ الآن 🛒"}
          </button>
          <p style={{textAlign:"center",fontSize:"0.72rem",color:"var(--ink-3)",marginTop:8}}>بالضغط توافق على شروط الخدمة.</p>
          <SuggestionStrip
            items={smartSuggestions(cart, products, { limit: 6, excludeIds: cart.map(i=>i.id) })}
            onAdd={(p)=>{ setCart(c=>{ const ex=c.find(i=>i.id===p.id); if(ex) return c.map(i=>i.id===p.id?{...i,qty:i.qty+1}:i); return [...c,{...p,qty:1}]; }); showToast("تمت الإضافة للسلة ✓", "success", 1200); }}
            navigate={navigate}
            title="أضف قبل ما تنهي طلبك"
            dense={true}
          />
        </div>
      </div>
      {showBatteryUpsell && activeBatteryUpsell && (() => {
        const combo = activeBatteryUpsell.anchor;
        const comboImg = Array.isArray(combo?.images) ? combo.images[0] : null;
        const bat = activeBatteryUpsell.addon;
        const batImg = Array.isArray(bat.images) ? bat.images[0] : null;
        const batPrice = Number(bat.is_offer && bat.offer_price ? bat.offer_price : bat.price) || 0;
        const flagKey = `protech_battery_upsell_seen_${activeBatteryUpsell.rule.addonCode}`;
        const dismissAndSubmit = (add) => {
          try { sessionStorage.setItem(flagKey, '1'); } catch {}
          if (add) {
            const line = {...bat, qty: 1};
            setCart(c => {
              const ex = c.find(i => i.id === bat.id);
              if (ex) return c.map(i => i.id === bat.id ? {...i, qty: i.qty + 1} : i);
              return [...c, line];
            });
            showToast("تمت إضافة البطارية ✓");
          }
          setShowBatteryUpsell(false);
          // Re-trigger submit on next tick — sessionStorage flag prevents re-showing.
          setTimeout(() => submit(), 100);
        };
        return (
          <div className="upsell-scrim" onClick={() => setShowBatteryUpsell(false)}>
            <div className="upsell-sheet" onClick={e => e.stopPropagation()}>
              <div className="upsell-head">
                <div style={{display:'flex',alignItems:'center',gap:12}}>
                  {comboImg && <img src={optimizeImg(comboImg, 120)} alt="" style={{width:56,height:56,objectFit:'contain',borderRadius:8,background:'var(--bg-2)'}}/>}
                  <div>
                    <div style={{fontWeight:800,fontSize:'0.95rem',lineHeight:1.3}}>{combo?.name || 'العرض في سلتك'}</div>
                    <div style={{fontSize:'0.72rem',color:'var(--ink-3)',fontFamily:'var(--f-mono)',marginTop:2}}>{combo?.code}</div>
                  </div>
                </div>
                <button className="icon-btn" onClick={() => setShowBatteryUpsell(false)} aria-label="إغلاق"><Icon name="close" size={17}/></button>
              </div>
              <div className="upsell-body">
                <div style={{background:'#fff8f5',border:'1.5px solid var(--brand)',borderRadius:10,padding:'12px 14px',fontSize:'0.95rem',fontWeight:700,color:'var(--brand-ink)',lineHeight:1.5}}>
                  {activeBatteryUpsell.rule.message}
                </div>
                <div className="upsell-battery">
                  {batImg && <img src={optimizeImg(batImg, 200)} alt={bat.name} />}
                  <div className="upsell-battery-meta">
                    <div style={{fontWeight:800,fontSize:'0.92rem',lineHeight:1.3}}>{bat.name}</div>
                    <div style={{fontFamily:'var(--f-mono)',fontSize:'0.72rem',color:'var(--ink-3)',marginTop:2}}>{bat.code}</div>
                    <div style={{marginTop:8,fontWeight:900,fontSize:'1.15rem',fontFamily:'var(--f-mono)',color:'var(--brand)'}}>{fmtEGP(batPrice)} ج.م</div>
                  </div>
                </div>
              </div>
              <div className="upsell-foot">
                <button className="btn btn-primary btn-block" style={{border:0,padding:'13px',fontSize:'0.95rem'}} onClick={() => dismissAndSubmit(true)}>
                  ➕ أضف بطارية (+{fmtEGP(batPrice)} ج.م)
                </button>
                <button className="btn btn-ghost btn-block" style={{padding:'11px',fontSize:'0.88rem'}} onClick={() => dismissAndSubmit(false)}>
                  أعلم، أريد بطارية واحدة فقط
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

/* ─── Confirmation ───────────────────────────────────────────────────────── */
// Delivery time by governorate: Cairo, Giza and Alexandria arrive in two
// days, every other governorate in 3-4 days.
const FAST_DELIVERY_CITIES = ["القاهرة","الجيزة","الإسكندرية"];
const deliveryEta = (city) => FAST_DELIVERY_CITIES.includes(city) ? "يومين" : "٣ - ٤ أيام";

const ConfirmationPage = ({ pageData, navigate }) => {
  const saved = (() => { try { return JSON.parse(sessionStorage.getItem("protech_order")); } catch { return null; } })();
  const { orderCode, customerName, phone, total, city } = pageData || saved || {};
  return (
    <div className="confirm-wrap">
      <div className="confirm-card">
        <div className="confirm-icon"><Icon name="check" size={32}/></div>
        <h2 style={{margin:"0 0 4px",fontWeight:900,color:"var(--green)"}}>تم تأكيد طلبك!</h2>
        <p style={{color:"var(--ink-3)",margin:"0 0 8px"}}>شكراً لك {customerName}، تم إرسال تفاصيل طلبك.</p>
        <div className="confirm-code">{orderCode}</div>
        <div className="confirm-meta">
          <div className="confirm-meta-row"><span style={{color:"var(--ink-3)"}}>إجمالي الطلب</span><b>{fmtEGP(total)} ج.م</b></div>
          <div className="confirm-meta-row"><span style={{color:"var(--ink-3)"}}>طريقة الدفع</span><b>الدفع عند الاستلام</b></div>
          <div className="confirm-meta-row"><span style={{color:"var(--ink-3)"}}>التوصيل المتوقع</span><b style={{color:"var(--green)"}}>{city ? deliveryEta(city) : "يومين للقاهرة والجيزة والإسكندرية • ٣-٤ أيام لباقي المحافظات"}</b></div>
        </div>
        <div style={{background:"var(--brand-soft)",border:"1.5px solid var(--brand)",borderRadius:"var(--radius-md)",padding:"18px",marginBottom:20,textAlign:"right"}}>
          <div style={{fontWeight:800,fontSize:"0.95rem",marginBottom:8,display:"flex",alignItems:"center",gap:8,color:"var(--brand-ink)"}}>
            <Icon name="whatsapp" size={20}/> سيصلك كود الشحن على واتساب
          </div>
          <p style={{margin:0,fontSize:"0.88rem",color:"var(--ink-2)",lineHeight:1.7}}>
            بعد تجهيز طلبك، سنرسل لك رقم تتبع الشحنة عبر واتساب على رقم <b style={{fontFamily:"var(--f-mono)"}}>{phone}</b> — عادةً خلال ٢٤ ساعة من تأكيد الطلب.
          </p>
          <a href={WHATSAPP_LINK} target="_blank" rel="noreferrer"
            style={{display:"inline-flex",alignItems:"center",gap:6,marginTop:12,background:"#25D366",color:"#fff",padding:"8px 16px",borderRadius:"var(--radius)",fontWeight:700,fontSize:"0.85rem",textDecoration:"none"}}>
            <Icon name="whatsapp" size={14}/> تواصل معنا على واتساب
          </a>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          <button className="btn btn-primary btn-block" style={{padding:13,border:0}} onClick={()=>navigate("home")}>العودة للرئيسية</button>
          <button className="btn btn-ghost btn-block" style={{padding:11}} onClick={()=>navigate("shop")}>مواصلة التسوق</button>
        </div>
      </div>
    </div>
  );
};

/* ─── Orders tracking page ───────────────────────────────────────────────── */
const OrdersPage = ({ navigate }) => {
  const [phone, setPhone] = useState("");
  const [orders, setOrders] = useState(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const search = async () => {
    if(!/^01[0-9]{9}$/.test(phone)) return;
    setLoading(true);
    try {
      const data = await sb(`orders?phone=eq.${encodeURIComponent(phone)}&order=date.desc`);
      setOrders(data || []);
    } catch { setOrders([]); }
    setSearched(true);
    setLoading(false);
  };

  return (
    <div className="orders-page">
      <button onClick={()=>navigate("home")} style={{border:0,background:"none",color:"var(--brand)",cursor:"pointer",fontFamily:"var(--f-ar)",fontSize:"0.88rem",marginBottom:20,display:"flex",alignItems:"center",gap:6}}>
        <Icon name="back" size={16}/> العودة للرئيسية
      </button>
      <h1 style={{margin:"0 0 8px",fontSize:"1.8rem",fontWeight:900}}>طلباتي</h1>
      <p style={{color:"var(--ink-3)",marginBottom:32}}>أدخل رقم هاتفك لعرض جميع طلباتك</p>
      <div style={{display:"flex",gap:10,marginBottom:32,maxWidth:440}}>
        <input className="form-input" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="01XXXXXXXXX" dir="ltr"
          onKeyDown={e=>e.key==="Enter"&&search()} style={{flex:1}}/>
        <button className="btn btn-primary" style={{border:0,whiteSpace:"nowrap"}} onClick={search} disabled={loading}>
          {loading?"جاري البحث…":"بحث"}
        </button>
      </div>
      {searched && orders !== null && (
        orders.length===0
          ? <div style={{textAlign:"center",padding:"40px 0",color:"var(--ink-3)"}}><Icon name="cart" size={40}/><p style={{marginTop:12}}>لا توجد طلبات لهذا الرقم.</p></div>
          : <div>
              {orders.map(order => {
                const st = STATUS_MAP[order.status] || { ar:order.status, color:"#888" };
                const items = Array.isArray(order.products) ? order.products : [];
                return (
                  <div key={order.id} className="order-card">
                    <div className="order-card-head">
                      <div>
                        <span className="order-code">{order.code}</span>
                        <div style={{fontSize:"0.78rem",color:"var(--ink-3)",marginTop:3}}>{order.date}</div>
                      </div>
                      <span className="order-status" style={{background:`${st.color}20`,color:st.color}}>{st.ar}</span>
                    </div>
                    <div className="order-items-list">
                      {items.map((it,i) => (
                        <div key={i} className="order-item-row">
                          <div className="order-item-img"><PP stripe={i%6} label={it.name} sku={it.code}/></div>
                          <div style={{flex:1}}><div style={{fontWeight:600}}>{it.name}</div><div style={{fontSize:"0.78rem",color:"var(--ink-3)"}}>× {it.qty}</div></div>
                          <div style={{fontWeight:700,fontFamily:"var(--f-mono)",fontSize:"0.88rem"}}>{fmtEGP(it.price*it.qty)} ج.م</div>
                        </div>
                      ))}
                    </div>
                    <div className="order-footer">
                      <div style={{fontSize:"0.85rem",color:"var(--ink-3)"}}>الإجمالي</div>
                      <div style={{fontWeight:900,fontSize:"1.1rem",fontFamily:"var(--f-mono)",color:"var(--brand)"}}>{fmtEGP(order.total)} ج.م</div>
                    </div>
                    {order.ship_code && !["Delivered","Returned","Cancelled"].includes(order.status) && (
                      <button className="btn btn-ghost btn-block sm" style={{marginTop:12}} onClick={()=>window.open(TRACK_URL(order.courier==="aramex" ? order.ship_code : ""),"_blank")}>
                        <Icon name="truck" size={14}/> تتبع الشحنة
                      </button>
                    )}
                    {order.status==="Cancelled" && order.cancel_reason && (
                      <div style={{marginTop:10,fontSize:"0.8rem",color:"var(--red)",background:"#fff0f0",padding:"8px 12px",borderRadius:"var(--radius)"}}>
                        سبب الإلغاء: {order.cancel_reason}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
      )}
    </div>
  );
};

/* ─── Info pages ─────────────────────────────────────────────────────────── */
const INFO_PAGES = {
  loyalty: {
    title: "بطاقة الولاء",
    icon: "🎁",
    content: (
      <>
        <div className="info-highlight">مع كل طلب من بروتيك، هتلاقي <b>بطاقتين خصم</b> جوه الطرد.</div>
        <div className="info-section">
          <h2>بطاقة لك — خصم ١٠٠ ج.م</h2>
          <p>البطاقة الأولى ليك أنت — استخدمها في أي طلب تاني وتوفر ١٠٠ جنيه تلقائياً. كل اللي عليك تبعتها معانا على واتساب وقت الطلب.</p>
        </div>
        <div className="info-section">
          <h2>بطاقة هدية لصاحبك — خصم ١٠٠ ج.م</h2>
          <p>البطاقة التانية هدية لأي حد تانيه — صاحبك، أخوك، زميلك في الشغل. مش لنفسك. يقدر يستخدمها في أول طلب له ويوفر ١٠٠ جنيه.</p>
        </div>
        <div className="info-section">
          <h2>إزاي تستخدم البطاقة؟</h2>
          <ul>
            <li>ابعت صورة البطاقة على واتساب وقت الطلب.</li>
            <li>البطاقة صالحة لمرة واحدة بس.</li>
            <li>الخصم مش بينضاف على عروض تانية.</li>
            <li>البطاقة شخصية — مش ينفع تستخدمها أنت وصاحبك في نفس الطلب.</li>
          </ul>
        </div>
        <div style={{background:"var(--brand-soft)",border:"1.5px solid var(--brand)",borderRadius:"var(--radius-md)",padding:"20px",marginTop:8}}>
          <div style={{fontWeight:800,fontSize:"0.95rem",marginBottom:8}}>🎯 ليه بطاقة الولاء؟</div>
          <p style={{margin:0,fontSize:"0.88rem",color:"var(--ink-2)",lineHeight:1.7}}>
            بروتيك مش بس متجر — ده مجتمع محترفين وصنايعية. البطاقة دي طريقتنا نكافي ثقتك فينا ونوصل لناس أكتر بمساعدتك.
          </p>
        </div>
      </>
    )
  },
  about: {
    title: "من نحن",
    titleEn: "About Us",
    icon: "🏷️",
    content: (
      <>
        <div className="info-highlight"><b>بروتيك (Protech)</b> متجر إلكتروني مصري متخصص في العِدد والأدوات الكهربائية واليدوية الأصلية من ماركات <b>TOTAL</b> و <b>WADFOW</b>.</div>
        <div className="info-section">
          <h2>إحنا مين</h2>
          <p>بدأنا بروتيك عشان نوصّل للحرفي والمهندس وصاحب البيت عِدّة أصلية بسعر عادل، من غير لف على المحلات. كل منتجاتنا أصلية ١٠٠٪ ومن المستورد المعتمد للماركات في مصر، وعليها ضمان على العيوب الصناعية.</p>
        </div>
        <div className="info-section">
          <h2>إيه اللي بنقدمه</h2>
          <ul>
            <li>شنيور، صواريخ، أدوات بطارية، عدد يدوية، أدوات قياس، أدوات سلامة، أدوات حدائق، وأطقم عدة كاملة.</li>
            <li>أسعار واضحة بالجنيه المصري على كل منتج.</li>
            <li>توصيل لكل محافظات مصر (ما عدا شمال سيناء) مع إمكانية فتح الشحنة ومعاينتها قبل الدفع.</li>
            <li>دعم وخدمة عملاء على واتساب والتليفون.</li>
          </ul>
        </div>
        <div className="info-section">
          <h2>مكاننا وبياناتنا</h2>
          <p>الإسكندرية، مصر · هاتف/واتساب: <a href={`tel:+${WHATSAPP_NUMBER}`} style={{color:"var(--brand)"}}>٠١٠٣٤٤٨٢٠٧١</a> · البريد: <a href={`mailto:${CONTACT_EMAIL}`} style={{color:"var(--brand)"}}>{CONTACT_EMAIL}</a></p>
        </div>
        <div className="info-en" dir="ltr" lang="en">
          <h2>About Protech</h2>
          <p><b>Protech</b> is an Egyptian online store selling original <b>TOTAL</b> and <b>WADFOW</b> power tools, cordless tools, hand tools, measuring and safety equipment, garden tools and tool sets.</p>
          <ul>
            <li>100% original products supplied through the brands' authorised importer in Egypt, with a manufacturer's warranty against manufacturing defects.</li>
            <li>Clear prices in Egyptian Pounds (EGP) on every product.</li>
            <li>Delivery to all Egyptian governorates except North Sinai; customers may open and inspect the parcel before paying.</li>
            <li>Customer support by WhatsApp, phone and email.</li>
          </ul>
          <p><b>Business location:</b> Alexandria, Egypt · <b>Phone/WhatsApp:</b> +20 103 448 2071 · <b>Email:</b> {CONTACT_EMAIL}</p>
        </div>
      </>
    )
  },
  shipping: {
    title: "الشحن والتوصيل",
    titleEn: "Delivery & Shipping Policy",
    icon: "🚚",
    content: (
      <>
        <div className="info-highlight">نوصّل خلال <b>يومين عمل</b> للقاهرة والجيزة والإسكندرية، و<b>٣ إلى ٤ أيام عمل</b> لباقي المحافظات من تأكيد الطلب.</div>
        <div className="info-section">
          <h2>مناطق التوصيل</h2>
          <p>نوصّل لجميع محافظات مصر <b>ما عدا شمال سيناء</b>.</p>
        </div>
        <div className="info-section">
          <h2>تكلفة الشحن</h2>
          <p>تُحسب تكلفة الشحن حسب المحافظة ووزن وحجم الطلب، وتظهر لك بوضوح في صفحة إتمام الطلب <b>قبل</b> تأكيده. بعض المنتجات والعروض شحنها مجاني.</p>
        </div>
        <div className="info-section">
          <h2>شركة الشحن والتتبع</h2>
          <p>نشحن مع <b>أرامكس (Aramex)</b>. بعد تجهيز طلبك هيوصلك رقم الشحنة على واتساب وتقدر تتابعها من <a href={TRACK_URL()} target="_blank" rel="noreferrer" style={{color:"var(--brand)"}}>موقع أرامكس</a>.</p>
        </div>
        <div className="info-section">
          <h2>الدفع والاستلام</h2>
          <ul>
            <li>الدفع عند الاستلام متاح لكل الطلبات، والدفع الإلكتروني متاح عند توفره في صفحة الطلب.</li>
            <li>من حقك <b>تفتح الشحنة وتعاينها قبل الدفع</b>.</li>
            <li>المندوب بيتواصل معاك قبل الوصول، ولو ماقدرش يوصلك بيحاول تاني قبل ما الشحنة ترجع.</li>
            <li>يرجى التأكد من صحة العنوان ورقم الهاتف عند الطلب.</li>
          </ul>
        </div>
        <div className="info-en" dir="ltr" lang="en">
          <h2>Delivery & Shipping Policy</h2>
          <ul>
            <li><b>Delivery time:</b> 2 business days to Cairo, Giza and Alexandria; 3–4 business days to other governorates, counted from order confirmation.</li>
            <li><b>Coverage:</b> all Egyptian governorates except North Sinai.</li>
            <li><b>Shipping fees:</b> calculated by governorate and the order's weight/size, and shown in EGP at checkout before you confirm. Some products and offers ship free.</li>
            <li><b>Courier & tracking:</b> orders ship with Aramex; the tracking number is sent by WhatsApp once the order is prepared.</li>
            <li><b>Payment on delivery:</b> cash on delivery is available on all orders; online payment where offered at checkout. You may open and inspect the parcel before paying.</li>
            <li>The courier calls before arrival and re-attempts delivery if you can't be reached.</li>
          </ul>
        </div>
      </>
    )
  },
  returns: {
    title: "الاسترجاع والإلغاء والاسترداد",
    titleEn: "Refund & Cancellation Policy",
    icon: "↩️",
    content: (
      <>
        <div className="info-highlight">تقدر تلغي طلبك مجاناً في أي وقت قبل الشحن. بعد الشحن أو عند رفض الاستلام بيتحمل العميل مصاريف الشحن — إلا لو المنتج مختلف عن طلبك أو فيه عيب. وتقدر تسترجع أو تستبدل المنتج خلال <b>١٤ يوم</b> من الاستلام.</div>
        <div className="info-section">
          <h2>إلغاء الطلب</h2>
          <ul>
            <li><b>قبل الشحن:</b> الإلغاء مجاني تماماً. ابعتلنا على واتساب أو كلمنا أو اضغط "إلغاء" في رسالة تأكيد الطلب.</li>
            <li><b>بعد الشحن:</b> تقدر ترفض الاستلام عند المندوب بعد معاينة الشحنة، وفي حالة الإلغاء بعد الشحن أو رفض الاستلام <b>بيتحمل العميل مصاريف الشحن</b>.</li>
            <li><b>استثناء:</b> لو وصلك منتج مختلف عن اللي طلبته أو فيه عيب، الشحن علينا بالكامل.</li>
            <li>لو كنت دفعت أونلاين وألغيت قبل الشحن، بنرجعلك المبلغ كامل.</li>
          </ul>
        </div>
        <div className="info-section">
          <h2>الاسترجاع والاستبدال</h2>
          <ul>
            <li>خلال <b>١٤ يوم</b> من الاستلام، بشرط أن يكون المنتج غير مستخدم وفي حالته وتغليفه الأصلي ومعاه الفاتورة.</li>
            <li>المنتج <b>المعيب أو التالف أو المختلف عن طلبك</b>: بنستبدله أو نرجعلك ثمنه كامل ومصاريف الشحن علينا (خلال ٣٠ يوم من الاستلام للعيوب).</li>
            <li>الاسترجاع لتغيير الرأي: مصاريف شحن الإرجاع على العميل.</li>
            <li>لا يُقبل الإرجاع في حالة التلف الناتج عن سوء الاستخدام. العيوب الصناعية بعد ذلك يغطيها <b>ضمان الأدوات</b>.</li>
          </ul>
        </div>
        <div className="info-section">
          <h2>استرداد المبلغ</h2>
          <ul>
            <li>بعد استلام المنتج المرتجع ومعاينته، نرجع المبلغ خلال <b>٧ إلى ١٤ يوم عمل</b>.</li>
            <li><b>الدفع الإلكتروني:</b> المبلغ يرجع لنفس الكارت أو وسيلة الدفع (مدة ظهوره في حسابك تعتمد على البنك).</li>
            <li><b>الدفع عند الاستلام:</b> المبلغ يرجع بتحويل على محفظة إلكترونية أو إنستاباي أو حساب بنكي باسمك.</li>
            <li>مصاريف الشحن الأصلية بترجع لو المنتج معيب أو تالف أو مختلف عن طلبك.</li>
          </ul>
        </div>
        <div className="info-section">
          <h2>إزاي تطلب إلغاء أو استرجاع</h2>
          <p>واتساب/تليفون: <a href={WHATSAPP_LINK} target="_blank" rel="noreferrer" style={{color:"var(--brand)"}}>٠١٠٣٤٤٨٢٠٧١</a> · البريد: <a href={`mailto:${CONTACT_EMAIL}`} style={{color:"var(--brand)"}}>{CONTACT_EMAIL}</a> — ابعت رقم الطلب وسبب الإلغاء أو الاسترجاع.</p>
        </div>
        <div className="info-en" dir="ltr" lang="en">
          <h2>Refund & Cancellation Policy</h2>
          <h3>Cancellation</h3>
          <ul>
            <li><b>Before shipping:</b> cancel free of charge at any time by WhatsApp, phone or email, or with the "Cancel" button in the order confirmation message. Online payments are refunded in full.</li>
            <li><b>After shipping:</b> you may inspect the parcel and refuse it at delivery. If an order is cancelled after shipping or refused at delivery, <b>the customer pays the shipping cost</b>.</li>
            <li><b>Exception:</b> if you received a different product from what you ordered, or a defective one, we cover the shipping cost in full.</li>
          </ul>
          <h3>Returns & exchanges</h3>
          <ul>
            <li>Within <b>14 days</b> of delivery, for unused items in their original condition and packaging, with the invoice.</li>
            <li><b>Defective, damaged or wrong items</b> are exchanged or fully refunded at our cost (defects reported within 30 days of delivery); later manufacturing defects are covered by the product warranty.</li>
            <li>For change-of-mind returns, the return shipping cost is paid by the customer.</li>
            <li>Damage caused by misuse is not accepted for return.</li>
          </ul>
          <h3>Refunds</h3>
          <ul>
            <li>Refunds are issued within <b>7–14 business days</b> after we receive and inspect the returned item.</li>
            <li><b>Online payments:</b> refunded to the original card or payment method (the time to appear depends on your bank).</li>
            <li><b>Cash on delivery:</b> refunded by mobile wallet, InstaPay or bank transfer to the customer.</li>
            <li>Original shipping fees are refunded when the item was defective, damaged or not as ordered.</li>
          </ul>
          <p><b>To request a cancellation or return:</b> WhatsApp/phone +20 103 448 2071 or email {CONTACT_EMAIL}, with your order number.</p>
        </div>
      </>
    )
  },
  warranty: {
    title: "ضمان الأدوات",
    titleEn: "Product Warranty",
    icon: "🔧",
    content: (
      <>
        <div className="info-highlight">جميع منتجات بروتيك <b>أصلية ١٠٠٪</b> وتحمل ضمان الوكيل الرسمي.</div>
        <div className="info-section">
          <h2>مدة الضمان</h2>
          <ul>
            <li><b>Total:</b> ضمان ٦ أشهر على العيوب الصناعية فقط.</li>
            <li><b>Wadfow:</b> ضمان ٦ أشهر على العيوب الصناعية فقط.</li>
          </ul>
        </div>
        <div className="info-section">
          <h2>ما لا يشمله الضمان</h2>
          <ul>
            <li>التلف الناتج عن سوء الاستخدام أو الحوادث.</li>
            <li>الاستخدام في ظروف غير مناسبة للمنتج.</li>
            <li>التعديلات أو الإصلاحات من جهات غير معتمدة.</li>
          </ul>
        </div>
        <div className="info-section">
          <h2>تفعيل الضمان</h2>
          <p>لتفعيل الضمان، احتفظ بالفاتورة وتواصل معنا عبر واتساب على <a href={WHATSAPP_LINK} target="_blank" rel="noreferrer" style={{color:"var(--brand)"}}>٠١٠٣٤٤٨٢٠٧١</a></p>
        </div>
        <div className="info-en" dir="ltr" lang="en">
          <h2>Product Warranty</h2>
          <p>All products are 100% original. TOTAL and WADFOW products carry a 6-month warranty against manufacturing defects. The warranty does not cover misuse, accidents, unsuitable use, or repairs/modifications by unauthorised parties. Keep your invoice and contact us on WhatsApp +20 103 448 2071 to make a claim.</p>
        </div>
      </>
    )
  },
  privacy: {
    title: "سياسة الخصوصية",
    titleEn: "Privacy Policy",
    icon: "🔒",
    content: (
      <>
        <div className="info-section"><h2>البيانات اللي بنجمعها</h2><ul>
          <li>بيانات الطلب: الاسم، رقم الهاتف (ورقم احتياطي لو أضفته)، العنوان والمحافظة، والمنتجات المطلوبة.</li>
          <li>بيانات تقنية بسيطة لتحسين الموقع والإعلانات (زي الكوكيز وأدوات القياس مثل Meta Pixel).</li>
          <li><b>بيانات الكارت</b> في الدفع الإلكتروني بتتم معالجتها بالكامل عند شركة الدفع المرخصة — إحنا <b>مش بنشوف ولا بنحفظ</b> رقم الكارت.</li>
        </ul></div>
        <div className="info-section"><h2>بنستخدم بياناتك في إيه</h2><ul>
          <li>تأكيد طلبك وتجهيزه وتوصيله والتواصل معاك بخصوصه (واتساب/تليفون).</li>
          <li>خدمة العملاء والضمان والاسترجاع.</li>
          <li>تحسين الموقع، وإرسال عروض لو وافقت — وتقدر توقفها في أي وقت.</li>
        </ul></div>
        <div className="info-section"><h2>مشاركة البيانات</h2><p>بنشارك البيانات اللازمة فقط مع: شركة الشحن (أرامكس) لتوصيل الطلب، وشركة الدفع لإتمام الدفع الإلكتروني، وواتساب لإرسال رسائل الطلب. <b>مش بنبيع بياناتك</b> لأي جهة.</p></div>
        <div className="info-section"><h2>الحفظ والحماية</h2><p>بنحفظ بيانات الطلبات طول المدة اللازمة لخدمتك وللأغراض المحاسبية والقانونية، على أنظمة محمية ووصول محدود.</p></div>
        <div className="info-section"><h2>حقوقك</h2><p>تقدر تطلب الاطلاع على بياناتك أو تصحيحها أو حذفها بمراسلتنا على <a href={`mailto:${CONTACT_EMAIL}`} style={{color:"var(--brand)"}}>{CONTACT_EMAIL}</a>.</p></div>
        <div className="info-section"><h2>موافقتك</h2><p>باستخدامك للموقع وإتمام طلبك، فأنت توافق على سياسة الخصوصية دي.</p></div>
        <div className="info-en" dir="ltr" lang="en">
          <h2>Privacy Policy</h2>
          <ul>
            <li><b>What we collect:</b> your name, phone number(s), delivery address and governorate, and the items ordered; basic technical data (cookies and measurement tools such as Meta Pixel) to improve the site and our ads.</li>
            <li><b>Card payments:</b> card details are processed entirely by our licensed payment provider. We never see or store full card numbers.</li>
            <li><b>How we use it:</b> to confirm, prepare and deliver your order, contact you about it by WhatsApp or phone, provide support, warranty and returns, improve the site, and send offers if you agree (you can opt out at any time).</li>
            <li><b>Sharing:</b> only what is needed, with our courier (Aramex), our payment provider and WhatsApp for order messages. We do not sell your data.</li>
            <li><b>Retention & security:</b> order data is kept as long as needed to serve you and for accounting/legal purposes, on secured systems with restricted access.</li>
            <li><b>Your rights:</b> request access, correction or deletion of your data by emailing {CONTACT_EMAIL}.</li>
          </ul>
        </div>
      </>
    )
  },
  terms: {
    title: "الشروط والأحكام",
    titleEn: "Terms & Conditions",
    icon: "📄",
    content: (
      <>
        <div className="info-section"><h2>عن بروتيك</h2><p>بروتيك متجر إلكتروني مصري لبيع منتجات Total و Wadfow الأصلية. مقرنا الإسكندرية، مصر.</p></div>
        <div className="info-section"><h2>الأسعار</h2><p>كل الأسعار معروضة <b>بالجنيه المصري (EGP)</b> وقابلة للتغيير دون إشعار مسبق. السعر المعتمد هو السعر وقت تأكيد الطلب، وتكلفة الشحن بتظهر قبل التأكيد.</p></div>
        <div className="info-section"><h2>الدفع</h2><p>الدفع عند الاستلام، أو الدفع الإلكتروني عند توفره في صفحة الطلب.</p></div>
        <div className="info-section"><h2>تأكيد الطلب</h2><p>يُعتبر الطلب مؤكداً بعد تأكيده من العميل عبر الواتساب أو التليفون من فريق بروتيك.</p></div>
        <div className="info-section"><h2>الإلغاء والاسترجاع والشحن</h2><p>تخضع الطلبات لـ <b>سياسة الاسترجاع والإلغاء</b> و<b>سياسة الشحن والتوصيل</b> المنشورة على الموقع.</p></div>
        <div className="info-section"><h2>استخدام الموقع</h2><p>باستخدامك لهذا الموقع فأنت توافق على هذه الشروط والأحكام. يحق لبروتيك تعديلها في أي وقت، وتسري التعديلات من تاريخ نشرها.</p></div>
        <div className="info-en" dir="ltr" lang="en">
          <h2>Terms & Conditions</h2>
          <ul>
            <li>Protech is an Egyptian online store for original TOTAL and WADFOW products, based in Alexandria, Egypt.</li>
            <li>All prices are in <b>Egyptian Pounds (EGP)</b> and may change without notice; the price at order confirmation applies, and shipping fees are shown before you confirm.</li>
            <li>Payment: cash on delivery, or online payment where offered at checkout.</li>
            <li>An order is confirmed once the customer confirms it by WhatsApp or phone with the Protech team.</li>
            <li>Orders are subject to our published Refund & Cancellation Policy and Delivery & Shipping Policy.</li>
            <li>Protech may update these terms at any time; changes apply from the date they are published.</li>
          </ul>
        </div>
      </>
    )
  },
};

/* ─── Contact Us ─────────────────────────────────────────────────────────── */
const ContactPage = ({ navigate }) => (
  <div className="info-page">
    <button onClick={()=>navigate("home")} style={{border:0,background:"none",color:"var(--brand)",cursor:"pointer",fontFamily:"var(--f-ar)",fontSize:"0.85rem",marginBottom:20,display:"flex",alignItems:"center",gap:6}}>
      <Icon name="back" size={15}/> العودة للرئيسية
    </button>
    <h1>تواصل معنا</h1>
    <div className="info-sub">Contact Us — يسعدنا الرد على استفساراتك عن المنتجات والطلبات والضمان.</div>
    <div className="contact-grid">
      <div className="contact-card">
        <div className="cc-ico"><Icon name="phone" size={20}/></div>
        <h3>الهاتف وواتساب<small>Phone & WhatsApp</small></h3>
        <a className="cc-val" href={`tel:+${WHATSAPP_NUMBER}`}>٠١٠٣٤٤٨٢٠٧١</a>
        <div className="cc-en">+20 103 448 2071</div>
        <div className="cc-actions">
          <a href={`tel:+${WHATSAPP_NUMBER}`}>اتصل بنا · Call</a>
          <a href={WHATSAPP_LINK} target="_blank" rel="noreferrer">واتساب · WhatsApp</a>
        </div>
      </div>
      {CONTACT_EMAIL && (
        <div className="contact-card">
          <div className="cc-ico"><Icon name="mail" size={20}/></div>
          <h3>البريد الإلكتروني<small>Email</small></h3>
          <a className="cc-val" href={`mailto:${CONTACT_EMAIL}`} style={{direction:"ltr",textAlign:"right"}}>{CONTACT_EMAIL}</a>
          <div className="cc-actions"><a href={`mailto:${CONTACT_EMAIL}`}>راسلنا · Email us</a></div>
        </div>
      )}
      <div className="contact-card">
        <div className="cc-ico"><Icon name="pin" size={20}/></div>
        <h3>العنوان<small>Location</small></h3>
        <div className="cc-val">الإسكندرية، مصر</div>
        <div className="cc-en">Alexandria, Egypt</div>
      </div>
    </div>
  </div>
);

const InfoPage = ({ pageKey, navigate }) => {
  const page = INFO_PAGES[pageKey];
  useEffect(() => {
    if (!page) return;
    const prev = document.title;
    document.title = `${page.title}${page.titleEn ? ' · ' + page.titleEn : ''} | Protech بروتيك`;
    return () => { document.title = prev; };
  }, [pageKey]);
  if(!page) return null;
  return (
    <div className="info-page">
      <button onClick={()=>navigate("home")} style={{border:0,background:"none",color:"var(--brand)",cursor:"pointer",fontFamily:"var(--f-ar)",fontSize:"0.85rem",marginBottom:20,display:"flex",alignItems:"center",gap:6}}>
        <Icon name="back" size={15}/> العودة للرئيسية
      </button>
      <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:8}}>
        <span style={{fontSize:32}}>{page.icon}</span>
        <div>
          <h1>{page.title}</h1>
          {page.titleEn && <div dir="ltr" style={{color:"var(--ink-3)",fontWeight:700,fontSize:"1rem",textAlign:"right"}}>{page.titleEn}</div>}
        </div>
      </div>
      <div className="info-sub">آخر تحديث: ديسمبر ٢٠٢٦ · Last updated: December 2026 • بروتيك · Protech</div>
      {page.content}
      <div style={{background:"var(--brand-soft)",borderRadius:"var(--radius-md)",padding:"20px 24px",marginTop:32,display:"flex",alignItems:"center",gap:14}}>
        <Icon name="chat" size={24}/>
        <div>
          <div style={{fontWeight:700,marginBottom:4}}>هل تحتاج مساعدة؟</div>
          <p style={{margin:0,fontSize:"0.88rem",color:"var(--ink-2)"}}>تواصل معنا عبر واتساب على <a href={WHATSAPP_LINK} target="_blank" rel="noreferrer" style={{color:"var(--brand)",fontWeight:700}}>٠١٠٣٤٤٨٢٠٧١</a> — متاحون ٢٤/٧</p>
        </div>
      </div>
    </div>
  );
};

/* ─── Coming Soon ────────────────────────────────────────────────────────── */
const ComingSoon = ({ settings, logoSrc }) => {
  const cs = settings.coming_soon?.value || {};
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const handleSubmit = async () => {
    if(!email||!/\S+@\S+\.\S+/.test(email)) return;
    try { await sb("waitlist",{method:"POST",prefer:"return=minimal",body:JSON.stringify({email})}); } catch {}
    setSubmitted(true);
  };
  return (
    <div className="cs-wrap">
      {cs.background_image && <div className="cs-bg-img" style={{backgroundImage:`url(${cs.background_image})`}}/>}
      <div className="cs-bg"/><div className="cs-rule"/>
      <div style={{position:"relative",zIndex:1,display:"flex",flexDirection:"column",alignItems:"center",maxWidth:560,width:"100%"}}>
        {logoSrc && <div className="cs-logo"><img src={logoSrc} alt="Protech" style={{width:"100%",height:"100%",objectFit:"contain"}}/></div>}
        <h1 className="cs-title">{cs.headline || <><span>قريباً</span> — بروتيك أونلاين</>}</h1>
        <p className="cs-sub">{cs.subline || "متجرنا الإلكتروني في الطريق إليك. سجّل بريدك لتكون أول من يعرف."}</p>
        {!submitted
          ? <div className="cs-form"><input value={email} onChange={e=>setEmail(e.target.value)} placeholder="بريدك الإلكتروني" onKeyDown={e=>e.key==="Enter"&&handleSubmit()}/><button onClick={handleSubmit}>أبلغني عند الإطلاق</button></div>
          : <div style={{padding:"14px 28px",background:"rgba(47,143,79,.2)",borderRadius:"var(--radius-md)",color:"#6de09a",fontWeight:700,marginBottom:40}}>✓ تم التسجيل! سنبلغك عند الإطلاق.</div>
        }
        <div className="cs-trust">
          {[["🚚","شحن لكل المحافظات"],["🔒","منتجات أصلية ١٠٠٪"],["💬","دعم واتساب ٢٤/٧"]].map(([ic,t])=>(
            <div key={t} className="cs-trust-item"><span>{ic}</span><span>{t}</span></div>
          ))}
        </div>
        <div style={{marginTop:28,color:"rgba(255,255,255,.4)",fontSize:"0.8rem"}}>
          للتواصل: <a href={WHATSAPP_LINK} style={{color:"var(--brand)"}}>واتساب ٠١٠٣٤٤٨٢٠٧١</a>
        </div>
      </div>
    </div>
  );
};

/* ─── Toast ──────────────────────────────────────────────────────────────── */
const Toast = ({ msg, type, top }) => (
  <div className="toast" style={{background:type==="error"?"var(--red)":"var(--green)",color:"#fff",...(top?{bottom:"auto",top:"calc(16px + env(safe-area-inset-top,0px))"}:{})}}>{msg}</div>
);

/* ─── Admin bar ──────────────────────────────────────────────────────────── */
const EditBar = ({ editMode, setEditMode, comingSoon, toggleComingSoon }) => (
  <div className="admin-bar">
    <span style={{color:"var(--brand)",fontWeight:700,letterSpacing:"0.06em",fontFamily:"var(--f-mono)"}}>PROTECH ADMIN</span>
    <span style={{color:"rgba(255,255,255,.3)"}}>|</span>
    <button onClick={()=>setEditMode(!editMode)} style={{background:editMode?"var(--brand)":"rgba(255,255,255,.1)",color:editMode?"#fff":"var(--bg)",border:0,borderRadius:"var(--radius)",padding:"5px 12px",fontFamily:"var(--f-mono)",fontSize:"0.75rem",fontWeight:700,cursor:"pointer"}}>
      {editMode?"✎ وضع التحرير مفعّل":"✎ تعديل صور الموقع"}
    </button>
    <button onClick={toggleComingSoon} style={{background:comingSoon?"#c0392b":"rgba(47,143,79,.3)",color:comingSoon?"#fff":"#6de09a",border:0,borderRadius:"var(--radius)",padding:"5px 12px",fontFamily:"var(--f-mono)",fontSize:"0.75rem",fontWeight:700,cursor:"pointer"}}>
      {comingSoon?"🔴 الموقع مخفي (Coming Soon)":"🟢 الموقع منشور"}
    </button>
    <span style={{color:"rgba(255,255,255,.4)",fontSize:"0.7rem",marginInlineStart:"auto"}}>protech-stores.vercel.app → إدارة المنتجات والطلبات</span>
  </div>
);
/* ─── Flash Offer countdown banner ─────────────────────────────────────────
   Reads settings.flash_offer.value = {enabled, end_at}. Renders a red
   attention bar at the top of every screen except the flash-offers page
   itself. Ticks the countdown once a second in state so the h/m/s numbers
   decrement live. Hides itself when disabled or the deadline has passed. */
const FlashCountdownBanner = ({ settings, page, navigate }) => {
  const cfg = settings.flash_offer?.value;
  const endMs = cfg?.end_at ? new Date(cfg.end_at).getTime() : 0;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!cfg?.enabled || !endMs) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [cfg?.enabled, endMs]);
  if (!cfg?.enabled || !endMs) return null;
  const remaining = Math.max(0, endMs - now);
  if (remaining <= 0) return null;
  if (page === "flash") return null;
  const s = Math.floor(remaining / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = n => String(n).padStart(2, '0');
  return (
    <div className="flash-banner" onClick={() => navigate("flash")} role="button" tabIndex={0}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') navigate("flash"); }}>
      <span className="flash-banner-bolt" aria-hidden="true">⚡</span>
      <span className="flash-banner-text">الحق شوف عروض بروتيك</span>
      <span className="flash-banner-timer" aria-label="الوقت المتبقي">
        <span className="flash-unit"><b>{pad(h)}</b><em>س</em></span>
        <span className="flash-sep">:</span>
        <span className="flash-unit"><b>{pad(m)}</b><em>د</em></span>
        <span className="flash-sep">:</span>
        <span className="flash-unit"><b>{pad(sec)}</b><em>ث</em></span>
      </span>
      <button type="button" className="flash-banner-cta" onClick={e => { e.stopPropagation(); navigate("flash"); }}>
        اكتشف العروض ›
      </button>
    </div>
  );
};

/* ─── Flash Offers page — lists every product with is_flash_offer=true ──── */
const FlashOffersPage = ({ products, settings, onAdd, navigate, onWish, isWished }) => {
  const cfg = settings.flash_offer?.value;
  const endMs = cfg?.end_at ? new Date(cfg.end_at).getTime() : 0;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!endMs) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [endMs]);
  const flashProducts = (products || []).filter(p => p.is_flash_offer === true && (p.is_published !== false) && canOrder(p));
  const remaining = Math.max(0, endMs - now);
  const s = Math.floor(remaining / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = n => String(n).padStart(2, '0');
  return (
    <div style={{maxWidth:1200, margin:"0 auto", padding:"24px 16px 60px"}}>
      <div style={{background:"linear-gradient(135deg,#dc2626,#ea580c)", color:"#fff", borderRadius:14, padding:"22px 22px", marginBottom:24, boxShadow:"0 12px 32px rgba(220,38,38,0.28)"}}>
        <h1 style={{margin:0, fontSize:"1.7rem", fontWeight:900}}>الحق شوف عروض بروتيك</h1>
        {endMs > 0 && remaining > 0 && (
          <div style={{marginTop:14, display:"flex", alignItems:"center", gap:10, flexWrap:"wrap"}}>
            <span style={{fontSize:"0.85rem", opacity:0.9}}>ينتهي خلال:</span>
            <div style={{display:"inline-flex", gap:6, fontFamily:"var(--f-mono)", fontWeight:900, fontSize:"1.35rem"}}>
              <span style={{background:"rgba(0,0,0,0.25)", borderRadius:8, padding:"6px 10px", minWidth:56, textAlign:"center"}}>{pad(h)}<span style={{fontSize:"0.6rem", display:"block", opacity:0.7, fontWeight:700, marginTop:2}}>ساعة</span></span>
              <span style={{background:"rgba(0,0,0,0.25)", borderRadius:8, padding:"6px 10px", minWidth:56, textAlign:"center"}}>{pad(m)}<span style={{fontSize:"0.6rem", display:"block", opacity:0.7, fontWeight:700, marginTop:2}}>دقيقة</span></span>
              <span style={{background:"rgba(0,0,0,0.25)", borderRadius:8, padding:"6px 10px", minWidth:56, textAlign:"center"}}>{pad(sec)}<span style={{fontSize:"0.6rem", display:"block", opacity:0.7, fontWeight:700, marginTop:2}}>ثانية</span></span>
            </div>
          </div>
        )}
        {endMs > 0 && remaining <= 0 && (
          <div style={{marginTop:12, fontSize:"0.95rem", fontWeight:700}}>انتهى العرض — تابعنا لعروضنا القادمة</div>
        )}
      </div>
      {flashProducts.length === 0 ? (
        <div style={{textAlign:"center", padding:"60px 20px", color:"var(--ink-3)"}}>
          <div style={{fontSize:"3rem", marginBottom:10}}>🕒</div>
          <div style={{fontWeight:700, fontSize:"1.1rem", marginBottom:6}}>لا توجد عروض متاحة الآن</div>
          <button className="btn btn-primary" style={{marginTop:16}} onClick={() => navigate("shop")}>تصفح كل المنتجات</button>
        </div>
      ) : (
        <div className="rail rail-4">
          {flashProducts.map(p => (
            <ProductCard key={p.id} p={p} onAdd={onAdd} onNavigate={navigate} onWish={onWish} isWished={isWished?.(p.id)}/>
          ))}
        </div>
      )}
    </div>
  );
};

/* ─── URL Routing ────────────────────────────────────────────────────────── */
const buildUrl = (p, data) => {
  switch (p) {
    case "home": return "/";
    case "shop": {
      const params = new URLSearchParams();
      if (data?.category) params.set("category", data.category);
      if (data?.search) params.set("search", data.search);
      const qs = params.toString();
      return "/shop" + (qs ? "?" + qs : "");
    }
    case "product": return `/products/${(data?.product?.code || "").toLowerCase()}`;
    case "checkout": return "/checkout";
    case "confirmation": return "/confirmation";
    case "orders": return "/orders";
    case "flash": return "/flash-offers";
    case "info": return `/info/${data || ""}`;
    case "contact": return "/contact";
    default: return "/";
  }
};

const parseUrl = (pathname, search, products) => {
  if (pathname === "/" || pathname === "") return { page: "home", data: null };
  if (pathname === "/shop") {
    const params = new URLSearchParams(search);
    return { page: "shop", data: { category: params.get("category"), search: params.get("search") } };
  }
  if (pathname.startsWith("/products/")) {
    const code = decodeURIComponent(pathname.split("/products/")[1]);
    const product = products.find(p => (p.code || "").toLowerCase() === code.toLowerCase());
    if (product) return { page: "product", data: { product } };
    return { page: "home", data: null };
  }
  if (pathname === "/checkout") return { page: "checkout", data: null };
  if (pathname === "/confirmation") return { page: "confirmation", data: null };
  if (pathname === "/orders") return { page: "orders", data: null };
  if (pathname === "/flash-offers") return { page: "flash", data: null };
  if (pathname === "/contact") return { page: "contact", data: null };
  if (pathname.startsWith("/info/")) {
    const key = pathname.split("/info/")[1];
    return { page: "info", data: key };
  }
  return { page: "home", data: null };
};
/* ─── App ────────────────────────────────────────────────────────────────── */
export default function App() {
  const [products, setProducts] = useState([]);
  const [productsStatus, setProductsStatus] = useState("loading"); // loading | ok | error
  const productsStatusRef = useRef("loading");
  const productsLoadingRef = useRef(false);
  const loadProducts = async () => {
    if (productsLoadingRef.current) return;
    productsLoadingRef.current = true;
    const setStatus = (v) => { productsStatusRef.current = v; setProductsStatus(v); };
    setStatus("loading");
    const delays = [0, 500, 1000, 2000, 4000];
    for (let i = 0; i < delays.length; i++) {
      if (delays[i]) await new Promise(r => setTimeout(r, delays[i]));
      try {
        // Short first wait so a stalled request is retried fast; longer later
        // waits so a genuinely slow connection still gets to finish.
        const d = await sb("store_products?select=*&order=sort_order.asc,id.asc" + (i ? `&_r=${i}` : ""), { timeout: [6000, 10000, 15000, 20000, 20000][i] });
        if (Array.isArray(d) && d.length) {
          setProducts(d);
          try { localStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify(d)); } catch {}
          setStatus("ok");
          productsLoadingRef.current = false;
          return;
        }
      } catch {}
    }
    setStatus("error");
    productsLoadingRef.current = false;
  };
  const [settings, setSettings] = useState({});
  // Full transparent-background logo (icon + بروتيك + PROTECH) hosted on
  // Supabase Storage. This one image replaces the previous icon-only mark
  // and the separate Arabic/tagline text in the header.
  const [logoSrc, setLogoSrc] = useState("https://wljxplbcfoorqpoflcdz.supabase.co/storage/v1/object/public/protech-media/brand/Untitled%20design%20(47).png");
  const [dark, setDark] = useState(false);
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [wishlist, setWishlist] = useState([]);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [page, setPage] = useState("home");
  const [pageData, setPageData] = useState(null);
  // Every WhatsApp button on the site points at WHATSAPP_LINK. When one is
  // clicked on a product page, swap in a message that names that product
  // (code, price, link) just before the browser follows the link.
  const waCtxRef = useRef({ page: "home", product: null });
  useEffect(() => { waCtxRef.current = { page, product: page === "product" ? pageData?.product : null }; }, [page, pageData]);
  useEffect(() => {
    const onClick = (e) => {
      const a = e.target?.closest?.(`a[href^="https://wa.me/${WHATSAPP_NUMBER}"]`);
      if (!a) return;
      const { product } = waCtxRef.current;
      a.href = product ? whatsappLinkFor(product) : WHATSAPP_LINK;
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  const [toast, setToast] = useState(null);
  const [editMode, setEditMode] = useState(false);

  const toggleWish = (p) => {
    setWishlist(w => w.find(i=>i.id===p.id) ? w.filter(i=>i.id!==p.id) : [...w, p]);
  };
  const wishCount = wishlist.length;
  const isWished = (id) => wishlist.some(i => i.id === id);

  const [adminUnlocked, setAdminUnlocked] = useState(() => { try { return sessionStorage.getItem("protech_admin_unlocked")==="1"; } catch { return false; } });
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState(false);
  // Admin is OPT-IN only: it never auto-opens on a normal visit. It shows only when the
  // URL has ?admin=1, or within a tab that already unlocked it this session.
  const adminRequested = typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("admin")==="1";
  // Restore an existing admin session ONLY when admin was explicitly requested — otherwise
  // every visitor (and you) just sees the normal customer store.
  useEffect(() => {
    let sessionUnlocked = false;
    try { sessionUnlocked = sessionStorage.getItem("protech_admin_unlocked")==="1"; } catch {}
    if (!adminRequested && !sessionUnlocked) return;
    (async () => { const ok = await adminRefresh(); setAdminUnlocked(ok); })();
  }, []);
  const isAdmin = adminUnlocked;

  const handlePasswordSubmit = async () => {
    try {
      await adminSignIn(emailInput.trim(), passwordInput);
      setAdminUnlocked(true); setPasswordInput("");
    } catch { setPasswordError(true); setTimeout(()=>setPasswordError(false),2000); }
  };

  useEffect(() => {
    // Reads the cost-free public view (store_products = all product columns
    // except buy_price, published-only). The real `products` table is hidden
    // from the public key so buying prices never leave the server. The view
    // already filters to published, so no is_published filter is needed.
    // Prefer the cost-free view; if it isn't there (or errors) fall back to
    // the products table so the store can never go empty mid-migration.
    // The Facebook/Instagram in-app browser sometimes drops this request even
    // though the server answers it, which left ad visitors on an empty store
    // until they refreshed. So: show the last good copy saved on this phone
    // instantly, then load fresh data with retries.
    try {
      const cached = JSON.parse(localStorage.getItem(PRODUCTS_CACHE_KEY) || "null");
      if (Array.isArray(cached) && cached.length) setProducts(cached);
    } catch {}
    loadProducts();
    sb("site_settings?select=*").then(rows=>{ if(!rows) return; const map={}; rows.forEach(r=>{map[r.key]=r;}); setSettings(map); }).catch(()=>{});
    // Skip the Supabase JPG override — JPGs have no alpha channel so they
    // always carry a solid background. The local transparent SVG set as the
    // initial state is what we want to keep showing.
    // Count this person as a store visit — once per browser session, so the dashboard can
    // show real visitor numbers (not just people who opened a product).
    try { if (!sessionStorage.getItem("protech_visit_logged")) { logAnalytics("visit"); sessionStorage.setItem("protech_visit_logged","1"); } }
    catch { logAnalytics("visit"); }
  }, []);
  // Retry when the phone comes back online or the tab becomes visible again.
  useEffect(() => {
    const again = () => { if (productsStatusRef.current === "error") loadProducts(); };
    const onVis = () => { if (document.visibilityState === "visible") again(); };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", onVis);
    return () => { window.removeEventListener("online", again); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  // Parse URL once products are loaded
  useEffect(() => {
    if (!products.length) return;
    const { page: p, data } = parseUrl(window.location.pathname, window.location.search, products);
    setPage(p);
    setPageData(data);
  }, [products]);

  // Handle browser back/forward
  useEffect(() => {
    const onPop = () => {
  if (!products.length) return;
  if (window.location.pathname === "/cart") { setCartOpen(true); return; }
  setCartOpen(false);
  const { page: p, data } = parseUrl(window.location.pathname, window.location.search, products);
  setPage(p);
  setPageData(data);
  window.scrollTo(0, 0);
};
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [products]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", dark?"dark":"light");
    document.documentElement.setAttribute("dir","rtl");
    document.documentElement.setAttribute("lang","ar");
  }, [dark]);

  // Compact-header on scroll: pulls the topbar + nav row + shrinks the logo
  // once the customer has scrolled past ~80px, keeps the flash banner + icons
  // visible. Restores back at the top.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    // Two thresholds (hysteresis). Compacting makes the header up to ~150px
    // shorter, which moves the page and the scroll position by that much; with
    // a single 80px threshold that flipped it straight back, so the header
    // shook on every slow scroll. Shrink past 200px, grow back only near the top.
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(prev => (prev ? y > 10 : y > 200));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const toastTimer = useRef(null);
  const showToast = (msg, type="success", ms=2800) => { clearTimeout(toastTimer.current); setToast({msg,type}); toastTimer.current = setTimeout(()=>setToast(null),ms); };

const navigate = (p, data=null) => {
    setCartOpen(false);
    setPage(p); setPageData(data);
    const url = buildUrl(p, data);
    window.history.pushState({ page: p }, "", url);
    window.scrollTo(0,0);
  };

  const updateSettings = (key, value) => setSettings(s=>({...s,[key]:{...(s[key]||{}),value}}));

  const comingSoon = settings.coming_soon?.value?.enabled === true;

  const toggleComingSoon = async () => {
    const current = settings.coming_soon?.value || {};
    const next = { ...current, enabled: !current.enabled };
    await fetch(`${SB_URL}/rest/v1/site_settings?key=eq.coming_soon`, {
      method: "PATCH",
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ value: next }),
    });
    updateSettings("coming_soon", next);
    showToast(next.enabled ? "الموقع الآن في وضع Coming Soon" : "الموقع منشور الآن 🚀");
  };

  // Adds p to the cart. p.add_qty (from the product page quantity picker) is
  // the number of pieces to add; cards and other callers add one. (p.qty on a
  // catalogue product is its stock count, never the amount to add.)
  const putInCart = (p) => {
    const n = Math.max(1, parseInt(p.add_qty, 10) || 1);
    const { add_qty, ...item } = p;
    setCart(c=>{ const ex=c.find(i=>i.id===p.id); if(ex) return c.map(i=>i.id===p.id?{...i,qty:i.qty+n}:i); return [...c,{...item,qty:n}]; });
    return n;
  };
  const trackAdd = (p, n) => window.fbq?.('track', 'AddToCart', {
    content_ids: [p.id],
    content_name: p.name,
    content_type: 'product',
    value: Number(p.is_offer && p.offer_price ? p.offer_price : p.price) * n || 0,
    currency: 'EGP',
  });
  const addToCart = (p) => {
    const n = putInCart(p);
    setCartOpen(true);
    if (window.location.pathname !== "/cart") window.history.pushState({ page: "cart" }, "", "/cart");
    trackAdd(p, n);
    showToast("تمت الإضافة للسلة ✓", "success", 1200);
  };
  // Add from inside the open cart ("ناقصك حاجة؟"): no reopen, no new history entry.
  const addQuiet = (p) => { const n = putInCart(p); trackAdd(p, n); showToast("تمت الإضافة للسلة ✓", "success", 1200); };
  const inc = id => setCart(c=>c.map(i=>i.id===id?{...i,qty:i.qty+1}:i));
  const dec = id => setCart(c=>c.map(i=>i.id===id?{...i,qty:Math.max(1,i.qty-1)}:i));
  const remove = id => setCart(c=>c.filter(i=>i.id!==id));
  const cartCount = cart.reduce((s,i)=>s+i.qty,0);
  const cartTotal = cart.reduce((s,i)=>s+(i.is_offer&&i.offer_price?i.offer_price:i.price)*i.qty,0);

  const sharedProps = {
    products, onAdd: addToCart, navigate, showToast,
    onWish: toggleWish, isWished,
  };
  // Helpers handed to the redesign components (src/redesign.jsx).
  const rdKit = { sb, optimizeImg, canOrder, sortTopSelling, PINNED_TOP_SELLING, WHATSAPP_LINK, WHATSAPP_NUMBER,
    applyProductSeo, logAnalytics, smartSuggestions, bundleCompanions, BundleRow, BUY_NOW_ONLY_CODES };
  const openCart = () => { setCartOpen(true); window.history.pushState({page:"cart"},"","/cart"); window.fbq?.('track','CustomEvent',{event_name:'ViewCart',num_items:cartCount,value:cartTotal,currency:'EGP'}); };
  const goBack = () => { if (window.history.length > 1) window.history.back(); else navigate("home"); };
  // Pages with their own sticky bottom bar don't get the bottom navigation.
  const showBottomNav = !["product", "checkout", "confirmation"].includes(page);

  if(comingSoon && !isAdmin) return (
    <>
      <style>{CSS}</style>
      <ComingSoon settings={settings} logoSrc={logoSrc}/>
      <div style={{position:"fixed",bottom:20,left:"50%",transform:"translateX(-50%)",background:"#1a1614",border:"1px solid #333",borderRadius:12,padding:"14px 18px",display:"flex",gap:10,alignItems:"center",zIndex:999,boxShadow:"0 8px 32px rgba(0,0,0,.4)",direction:"rtl"}}>
        <input type="email" placeholder="البريد الإلكتروني" value={emailInput} onChange={e=>setEmailInput(e.target.value)}
          style={{background:"#2a2420",border:`1px solid ${passwordError?"#D4352A":"#444"}`,borderRadius:6,padding:"7px 12px",color:"#fff",fontFamily:"Cairo,sans-serif",fontSize:"0.88rem",outline:"none",width:170,transition:"border-color .2s",direction:"rtl"}}/>
        <input type="password" placeholder="كلمة المرور" value={passwordInput} onChange={e=>setPasswordInput(e.target.value)}
          onKeyDown={e=>e.key==="Enter"&&handlePasswordSubmit()}
          style={{background:"#2a2420",border:`1px solid ${passwordError?"#D4352A":"#444"}`,borderRadius:6,padding:"7px 12px",color:"#fff",fontFamily:"Cairo,sans-serif",fontSize:"0.88rem",outline:"none",width:170,transition:"border-color .2s",direction:"rtl"}}/>
        <button onClick={handlePasswordSubmit} style={{background:"#F26A21",color:"#fff",border:0,borderRadius:6,padding:"7px 14px",fontFamily:"Cairo,sans-serif",fontWeight:700,fontSize:"0.85rem",cursor:"pointer"}}>دخول</button>
        {passwordError && <span style={{color:"#D4352A",fontSize:"0.78rem",fontFamily:"Cairo,sans-serif"}}>خاطئة</span>}
      </div>
    </>
  );

  return (
    <>
      <style>{CSS + RD_CSS}</style>
      <RHeader variant={page === "home" ? "home" : "inner"} cartCount={cartCount} onCart={openCart}
        onAccount={() => navigate("orders")} onMenu={() => setMenuOpen(true)}
        onBack={(to) => (to === "home" ? navigate("home") : goBack())}
        onSearch={(q) => navigate("shop", { search: q })}
        navigate={navigate} activeCat={page === "shop" ? (pageData?.category || null) : null} whatsappLink={WHATSAPP_LINK}
        title={page === "shop" ? rdCatLabel(pageData?.category, pageData?.search) : undefined}
        searchable={page === "shop"} searchValue={page === "shop" ? (pageData?.search || "") : ""}/>
      <FlashCountdownBanner settings={settings} page={page} navigate={navigate}/>
      <MenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} navigate={navigate} products={products}/>
      {productsStatus === "error" && !products.length && (
        <div style={{margin:"16px",padding:"16px",border:"1px solid var(--line)",borderRadius:10,background:"var(--bg-2)",textAlign:"center"}}>
          <div style={{fontWeight:800,marginBottom:6}}>تعذر تحميل المنتجات بسبب ضعف الاتصال</div>
          <button className="btn btn-primary" style={{border:0}} onClick={loadProducts}>إعادة المحاولة</button>
        </div>
      )}

      {page==="home" && <RHome products={products} settings={settings} navigate={navigate} onAdd={addToCart} kit={rdKit}/>}
      {page==="shop" && <RShop products={products} navigate={navigate} onAdd={addToCart} kit={rdKit} initialCat={pageData?.category} initialSearch={pageData?.search}/>}
      {page==="product" && pageData?.product && <RProduct product={pageData.product} products={products} settings={settings} navigate={navigate} onAdd={addToCart} kit={rdKit}/>}
      {page==="checkout" && <CheckoutPage cart={cart} navigate={navigate} setCart={setCart} products={products} setProducts={setProducts} showToast={showToast}/>}
      {page==="confirmation" && <ConfirmationPage pageData={pageData} navigate={navigate}/>}
      {page==="orders" && <OrdersPage navigate={navigate}/>}
      {page==="flash" && <FlashOffersPage products={products} settings={settings} onAdd={addToCart} navigate={navigate} onWish={toggleWish} isWished={isWished}/>}
      {page==="info" && <InfoPage pageKey={pageData} navigate={navigate}/>}
      {page==="contact" && <ContactPage navigate={navigate}/>}

      <RFooter navigate={navigate} whatsappLink={WHATSAPP_LINK} fbPage={settings?.fb_page_url?.value || null}/>
      {showBottomNav && <div className="rd"><BottomNav page={page} cartCount={cartCount} navigate={navigate} onCart={openCart} whatsappLink={WHATSAPP_LINK}/></div>}

      <RCart open={cartOpen} items={cart} onClose={()=>{
        // Close the drawer AND strip /cart from the URL without pushing a new
        // history entry. Using history.back() here caused a popstate/state
        // race on iOS that reopened the drawer on the first tap.
        setCartOpen(false);
        if (window.location.pathname === "/cart") {
          try { window.history.replaceState({ page }, "", buildUrl(page, pageData)); } catch(_) {}
        }
      }} onInc={inc} onDec={dec} onRemove={remove} onAddQuiet={addQuiet} navigate={navigate} products={products} kit={rdKit}/>
      <WishlistDrawer
        open={wishlistOpen}
        items={wishlist}
        onClose={()=>setWishlistOpen(false)}
        onAddToCart={(p)=>{ addToCart(p); showToast("تمت الإضافة للسلة ✓", "success", 1200); }}
        onRemove={toggleWish}
      />

      {isAdmin && <EditBar editMode={editMode} setEditMode={setEditMode} comingSoon={comingSoon} toggleComingSoon={toggleComingSoon}/>}
      {isAdmin && <div style={{height:52}}/>}
      {adminRequested && !adminUnlocked && (
        <div style={{position:"fixed",bottom:20,left:"50%",transform:"translateX(-50%)",background:"#1a1614",border:"1px solid #333",borderRadius:12,padding:"14px 18px",display:"flex",gap:10,alignItems:"center",zIndex:999,boxShadow:"0 8px 32px rgba(0,0,0,.4)",direction:"rtl"}}>
          <input type="email" placeholder="البريد الإلكتروني" value={emailInput} onChange={e=>setEmailInput(e.target.value)}
            style={{background:"#2a2420",border:`1px solid ${passwordError?"#D4352A":"#444"}`,borderRadius:6,padding:"7px 12px",color:"#fff",fontFamily:"Cairo,sans-serif",fontSize:"0.88rem",outline:"none",width:170,transition:"border-color .2s",direction:"rtl"}}/>
          <input type="password" placeholder="كلمة المرور" value={passwordInput} onChange={e=>setPasswordInput(e.target.value)}
            onKeyDown={e=>e.key==="Enter"&&handlePasswordSubmit()}
            style={{background:"#2a2420",border:`1px solid ${passwordError?"#D4352A":"#444"}`,borderRadius:6,padding:"7px 12px",color:"#fff",fontFamily:"Cairo,sans-serif",fontSize:"0.88rem",outline:"none",width:170,transition:"border-color .2s",direction:"rtl"}}/>
          <button onClick={handlePasswordSubmit} style={{background:"#F26A21",color:"#fff",border:0,borderRadius:6,padding:"7px 14px",fontFamily:"Cairo,sans-serif",fontWeight:700,fontSize:"0.85rem",cursor:"pointer"}}>دخول</button>
          {passwordError && <span style={{color:"#D4352A",fontSize:"0.78rem",fontFamily:"Cairo,sans-serif"}}>خاطئة</span>}
        </div>
      )}

      {toast && <Toast msg={toast.msg} type={toast.type} top={cartOpen}/>}

      {!comingSoon && (
        <a
          href={WHATSAPP_LINK}
        className="rd-wa-float"
        target="_blank"
        rel="noreferrer"
        aria-label="WhatsApp"
        style={{
          position: "fixed",
          bottom: 20,
          left: 20,
          zIndex: 2147483647,
          width: 60,
          height: 60,
          borderRadius: "50%",
          background: "#25D366",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 4px 16px rgba(0,0,0,0.3)",
          textDecoration: "none",
          color: "#fff",
        }}
      >
        <Icon name="whatsapp" size={32} />
      </a>
      )}
    </>
  );
}
