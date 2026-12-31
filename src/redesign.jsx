// ─────────────────────────────────────────────────────────────────────────
// Storefront redesign (approved Dec 2026) — mobile-first, RTL, Cairo.
// Phase 1: global header, promise strip, bottom navigation, menu, product
// card, Home page and footer. Everything is wired to live data passed in
// from App.jsx through `kit` (helpers) and props. No emojis in the UI: thin
// line icons only (24px grid, 2px stroke, round caps).
// ─────────────────────────────────────────────────────────────────────────
import { useEffect, useMemo, useState } from "react";

const SITE_URL = "https://www.protechstores.com";
export const RD_LOGO_WHITE = "/rd/logo-white.png"; // temporary: real logo recoloured (official white SVG pending)

// Category grid on Home (order and Egyptian names from the design).
export const RD_CATS = [
  { id: "battery",     label: "عدة بطارية",  img: "/rd/cat-battery.webp" },
  { id: "electric",    label: "عدة كهربا",   img: "/rd/cat-electric.webp" },
  { id: "hand",        label: "عدة يدوي",    img: "/rd/cat-hand.webp" },
  { id: "measuring",   label: "قياس",        img: "/rd/cat-measuring.webp" },
  { id: "accessories", label: "بنط وأحجار",  img: "/rd/cat-accessories.webp" },
  { id: "safety",      label: "سلامة",       img: "/rd/cat-safety.webp" },
  { id: "car",         label: "عربيات",      img: "/rd/cat-car.webp" },
  { id: "garden",      label: "جنينة",       img: "/rd/cat-garden.webp" },
];

// Business promises (decided with Ashry): 14-day returns, official agent,
// 6-month warranty.
export const RD_RETURN_DAYS = 14;

// ── Icons (Lucide-style paths) ───────────────────────────────────────────
const P = {
  menu: <><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  cart: <><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></>,
  search: <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></>,
  cash: <><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/></>,
  box: <><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></>,
  refresh: <><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></>,
  truck: <><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></>,
  home: <><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .71-1.53l7-6a2 2 0 0 1 2.58 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></>,
  chat: <><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></>,
  play: <><polygon points="7 4 20 12 7 20 7 4" fill="currentColor" stroke="none"/></>,
  fb: <><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></>,
  back: <><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></>,
  chevL: <><path d="m15 18-6-6 6-6"/></>,
  zap: <><path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/></>,
  shield: <><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></>,
  award: <><circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/></>,
  plus: <><path d="M5 12h14"/><path d="M12 5v14"/></>,
  x: <><path d="M18 6 6 18"/><path d="m6 6 12 12"/></>,
  filter: <><path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/></>,
  minus: <><path d="M5 12h14"/></>,
  trash: <><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/></>,
  battery: <><rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2"/><path d="M6 11v2"/><path d="M10 11v2"/></>,
  plug: <><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></>,
  disc: <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2"/></>,
  wrench: <><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></>,
  check: <><path d="M20 6 9 17l-5-5"/></>,
  help: <><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></>,
  sort: <><path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="m21 8-4-4-4 4"/><path d="M17 4v16"/></>,
  pin: <><path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></>,
  mail: <><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></>,
  phone: <><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></>,
};
export const RIcon = ({ n, s = 20, className, style }) => (
  <svg className={className} style={style} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>
);

// ── Helpers ──────────────────────────────────────────────────────────────
export const rdMoney = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
export const rdPrice = (p) => (p && p.is_offer && Number(p.offer_price) > 0 ? Number(p.offer_price) : Number(p && p.price) || 0);
export const rdName = (p) => (p && (p.web_name || p.name)) || "";
// Card image: "-1" (clean, usually transparent) first, then the main "-0" promo image.
export const rdImage = (p, kit, w = 360) => {
  const arr = Array.isArray(p && p.images) ? p.images.filter(Boolean) : [];
  const u = arr[1] || arr[0];
  return u ? kit.optimizeImg(u, w) : null;
};
// "20V" / "42V" tag from the name ("20ف", "20 فولت") or a TOTAL cordless code (…LI20…).
export const rdVolt = (p) => {
  const t = `${rdName(p)} ${p && p.name || ""}`;
  const m = t.match(/(12|16|18|20|40|42)\s*(?:ف(?![ا-ي])|فولت|v\b)/i);
  if (m) return `${m[1]}V`;
  const c = String(p && p.code || "").toUpperCase().match(/^T[A-Z]*LI(12|16|20|40|42)/);
  return c ? `${c[1]}V` : null;
};
export const rdStock = (p) => {
  const q = Number(p && p.qty || 0);
  if (q <= 0) return p && p.on_order ? { t: "متاح بالطلب", low: false, ok: true } : { t: "نفدت الكمية", low: true, ok: false };
  if (q === 1) return { t: "آخر قطعة", low: true, ok: true };
  if (q <= 5) return { t: `باقي ${q} قطع`, low: true, ok: true };
  return { t: "متوفر", low: false, ok: true };
};
// Lines after "يشمل:" in a description: "1 بطارية 2.0 أمبير (TFBLI2001)".
export const rdIncludes = (desc) => {
  const s = String(desc || "");
  const i = s.search(/يشمل\s*:/);
  if (i < 0) return [];
  return s.slice(i).split("\n").slice(1).map(l => l.trim()).filter(Boolean)
    .filter(l => !/^(التعبئة|جهد الشحن)/.test(l)).slice(0, 12);
};
const shortIncludes = (p) => {
  const items = rdIncludes(p && p.description).map(l => l.replace(/\([^)]*\)/g, "").trim());
  return items.length ? items.slice(0, 4).join(" + ") : "";
};

// ── CSS (scoped under .rd) ───────────────────────────────────────────────
export const RD_CSS = `
.rd{--o:#F26B1D;--od:#C2410C;--peach:#FFF1E8;--peachb:#FFD9C2;--ink:#1B1B1B;--mut:#6B6B6B;--bg:#FAF8F5;--line:#ECE7E1;
  --teal:#0E7C7B;--tealL:#E3F4F3;--wa:#1FA855;--waL:#E9F8EF;--fb:#1877F2;--fbL:#EAF2FE;
  font-family:'Cairo',system-ui,sans-serif;color:var(--ink);direction:rtl}
.rd *{box-sizing:border-box}
.rd a{color:inherit;text-decoration:none}
.rd button{font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.rd-wrap{max-width:1180px;margin:0 auto}
body.rd-body{background:#FAF8F5}
/* header */
.rd-hdr{position:sticky;top:0;z-index:60;background:var(--o);color:#fff;padding:6px 14px 12px}
.rd-hrow{position:relative;height:44px;display:flex;align-items:center;justify-content:space-between}
.rd-hrow .rd-logo{position:absolute;left:50%;transform:translateX(-50%);height:28px;display:block}
.rd-hrow .rd-title{position:absolute;left:50%;transform:translateX(-50%);font-size:17px;font-weight:800;white-space:nowrap}
.rd-ib{width:36px;height:36px;border-radius:50%;border:0;background:transparent;color:#fff;display:flex;align-items:center;justify-content:center;position:relative;padding:0}
.rd-ib.soft{background:rgba(255,255,255,.18)}
.rd-icons{display:flex;gap:10px;align-items:center}
.rd-badge{position:absolute;top:-4px;left:-4px;min-width:18px;height:18px;padding:0 4px;border-radius:9px;background:#fff;color:var(--o);font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center}
.rd-search{margin-top:6px;height:42px;border-radius:12px;background:#fff;display:flex;align-items:center;gap:8px;padding:0 12px;color:#999}
.rd-search input{flex:1;min-width:0;border:0;outline:0;background:transparent;font-family:inherit;font-size:14px;color:var(--ink);font-weight:600}
.rd-search input::placeholder{color:#9a9a9a;font-weight:600}
.rd-strip{display:flex;gap:6px;padding:7px 10px;background:var(--peach);color:#7A3410;border-bottom:1px solid var(--peachb);font-size:11.5px;font-weight:700;justify-content:center;white-space:nowrap;overflow:hidden}
.rd-strip span{display:inline-flex;align-items:center;gap:4px}.rd-strip svg{color:var(--od)}.rd-strip b{color:var(--od)}
/* sections */
.rd-sec{padding:6px 14px 4px}
.rd-sh{display:flex;justify-content:space-between;align-items:baseline;margin:14px 0 10px;gap:10px}
.rd-sh h3{font-size:17px;font-weight:800;margin:0;display:flex;align-items:center;gap:6px}
.rd-sh h3 svg{color:var(--o)}
.rd-sh button,.rd-sh a{font-size:12.5px;color:var(--o);font-weight:700;background:none;border:0;padding:0;display:inline-flex;align-items:center;gap:4px}
/* categories */
.rd-cg{display:grid;grid-template-columns:repeat(4,1fr);gap:12px 6px}
.rd-cgi{text-align:center;background:none;border:0;padding:0;color:inherit}
.rd-cgc{width:68px;height:68px;margin:0 auto 5px;border-radius:50%;background:#fff;border:1px solid var(--line);display:flex;align-items:center;justify-content:center;overflow:hidden}
.rd-cgc img{max-width:50px;max-height:48px;object-fit:contain}
.rd-cgi b{display:block;font-size:12px;line-height:1.3;font-weight:800}
.rd-cgi span{font-size:10px;color:#999;font-weight:600}
/* offer + banners */
.rd-hero{margin:12px 14px 0;border-radius:18px;background:var(--ink);color:#fff;min-height:176px;position:relative;overflow:hidden;padding:14px;display:block;width:calc(100% - 28px);text-align:right;border:0}
.rd-hero .k{font-size:11.5px;font-weight:800;color:var(--o)}
.rd-hero h2{font-size:19px;font-weight:800;line-height:1.35;max-width:58%;margin:2px 0 0}
.rd-hero .p{font-size:26px;font-weight:800;margin-top:4px}.rd-hero .p small{font-size:12px;color:#aaa;font-weight:700}
.rd-hero .p s{font-size:13px;color:#999;margin-right:8px;font-weight:600}
.rd-hero .s{font-size:11.5px;color:#ccc;font-weight:600;max-width:60%;line-height:1.5}
.rd-hero img{position:absolute;left:12px;top:50%;transform:translateY(-50%);max-height:140px;max-width:40%;object-fit:contain}
.rd-rate{margin:10px 14px 0;background:#fff;border:1px solid var(--line);border-radius:12px;padding:9px 12px;display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;flex-wrap:wrap}
.rd-rate b{font-size:19px;font-weight:800}.rd-rate .st{color:var(--o);display:inline-flex;gap:1px}
.rd-p20{margin:12px 14px 0;border-radius:16px;background:linear-gradient(120deg,#0E7C7B,#13A5A2);color:#fff;padding:12px 14px;position:relative;min-height:132px;overflow:hidden;display:block;width:calc(100% - 28px);text-align:right;border:0}
.rd-p20 .k{font-size:11px;font-weight:800;background:rgba(0,0,0,.22);padding:2px 9px;border-radius:20px;display:inline-block}
.rd-p20 h4{font-size:16px;font-weight:800;line-height:1.4;margin:6px 0 0;max-width:62%}
.rd-p20 .rd-pp{font-size:12.5px;font-weight:700;margin-top:4px;line-height:1.6;max-width:62%}.rd-p20 .rd-pp b{font-size:19px}
.rd-p20 img{position:absolute;left:12px;top:50%;transform:translateY(-50%);max-height:84px;max-width:34%;object-fit:contain}
/* reels */
.rd-vids{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:4px;scrollbar-width:none}
.rd-vids::-webkit-scrollbar{display:none}
.rd a.rd-vid{color:#fff}
.rd-vid{flex:none;width:122px;height:196px;border-radius:14px;background:var(--ink);position:relative;overflow:hidden;color:#fff;scroll-snap-align:start;display:block}
.rd-vid img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.rd-vid img.cut{inset:auto;left:50%;top:42%;transform:translate(-50%,-50%);width:auto;height:auto;max-width:96px;max-height:110px;object-fit:contain}
.rd-vid .pl{position:absolute;top:9px;right:9px;width:28px;height:28px;border-radius:50%;background:var(--o);display:flex;align-items:center;justify-content:center;z-index:2}
.rd-vid .fbb{position:absolute;top:9px;left:9px;z-index:2;width:24px;height:24px;border-radius:50%;background:var(--fb);display:flex;align-items:center;justify-content:center}
.rd-vid .vt{position:absolute;bottom:0;left:0;right:0;padding:26px 8px 8px;background:linear-gradient(transparent,rgba(0,0,0,.88));font-size:12px;font-weight:800;line-height:1.35;z-index:2}
.rd-vid .vv{font-size:10.5px;color:#FFB385;font-weight:700}
/* product grid + card */
.rd-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.rd-card{background:#fff;border-radius:14px;border:1px solid var(--line);overflow:hidden;position:relative;display:flex;flex-direction:column;cursor:pointer;text-align:right}
.rd-card .im{height:140px;display:flex;align-items:center;justify-content:center;padding:12px;background:#fff}
.rd-card .im img{max-width:100%;max-height:112px;object-fit:contain}
.rd-card .b{padding:8px 10px 10px;border-top:1px solid #F3EFEA;display:flex;flex-direction:column;flex:1}
.rd-code{font-size:10px;color:#999;font-weight:600;direction:ltr;text-align:right;letter-spacing:.3px}
.rd-card .nm{font-size:12.5px;font-weight:700;line-height:1.45;height:54px;overflow:hidden;margin-top:1px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}
.rd-stock{font-size:11px;color:var(--wa);font-weight:700;margin-top:3px;display:flex;align-items:center;gap:4px}
.rd-stock::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.rd-stock.low{color:var(--od)}
.rd-pr{display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:6px;gap:6px}
.rd-pr b{font-size:16px;font-weight:800;white-space:nowrap}.rd-pr b small{font-size:10.5px;font-weight:700;color:#777;margin-right:3px}
.rd-pr s{font-size:11px;color:#999;font-weight:600;display:block}
.rd-add{width:32px;height:32px;flex:none;border-radius:10px;background:var(--o);color:#fff;display:flex;align-items:center;justify-content:center;border:0;padding:0}
.rd-add:disabled{background:#d6d0c9;cursor:not-allowed}
.rd-tag{position:absolute;top:8px;left:8px;background:#E6F6F6;color:var(--teal);font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:6px;direction:ltr;z-index:1}
/* rails */
.rd-rail{display:flex;gap:9px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -14px;padding:0 14px 4px;scrollbar-width:none}
.rd-rail::-webkit-scrollbar{display:none}
.rd-rc{flex:none;width:136px;scroll-snap-align:start}
.rd-rc .im{height:96px;padding:8px}.rd-rc .im img{max-height:84px}
.rd-rc .nm{font-size:11.5px;height:34px;-webkit-line-clamp:2}
.rd-rc .rd-pr b{font-size:14.5px}.rd-rc .rd-add{width:28px;height:28px}
/* sets */
.rd-set{display:flex;gap:12px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:16px;padding:12px;cursor:pointer;text-align:right;width:100%}
.rd-set img{width:118px;height:94px;object-fit:contain;flex:none}
.rd-set .sn{display:block;font-size:13.5px;line-height:1.45;margin-top:2px;font-weight:800}
.rd-set .sp{font-size:12px;font-weight:700;margin-top:4px}.rd-set .sp b{font-size:19px}.rd-set .sp s{color:#999;margin-right:6px}
.rd-sv{display:inline-block;margin-top:5px;font-size:11.5px;font-weight:800;color:var(--teal);background:var(--tealL);padding:2px 9px;border-radius:20px}
/* why + help */
.rd-why{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.rd-wy{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px}
.rd-wy svg{color:var(--od);display:block;margin-bottom:6px}.rd-wy b{display:block;font-size:13px;font-weight:800}.rd-wy span{font-size:11.5px;color:#777;font-weight:600;line-height:1.5}
.rd-help{margin:16px 14px 0;background:var(--peach);border:1px solid var(--peachb);border-radius:16px;padding:14px;display:flex;align-items:center;gap:12px}
.rd-help b{display:block;font-size:14.5px;font-weight:800}.rd-help span{font-size:12px;color:#7A3410;font-weight:600;line-height:1.5}
.rd-help a{flex:none;background:var(--wa);color:#fff !important;font-size:13.5px;font-weight:800;padding:9px 16px;border-radius:12px;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}
/* footer */
.rd-foot{margin-top:18px;background:var(--o);color:#fff;padding:20px 16px 22px;text-align:center}
.rd-foot img{height:30px}
.rd-fl{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 16px;margin:14px 0;font-size:12.5px;font-weight:700}
.rd-fl button{background:none;border:0;color:#fff;font-weight:700;font-size:12.5px;padding:0}
.rd-fc{font-size:11.5px;opacity:.92;font-weight:600;line-height:1.8}
/* bottom nav */
.rd-nav{position:fixed;bottom:0;left:0;right:0;z-index:90;background:#fff;border-top:1px solid var(--line);display:flex;justify-content:space-around;padding:7px 0 calc(8px + env(safe-area-inset-bottom))}
.rd-nav button,.rd-nav a{background:none;border:0;font-size:11px;font-weight:700;color:#888;text-align:center;display:flex;flex-direction:column;align-items:center;gap:2px;padding:0 10px;position:relative}
.rd-nav .rd-on{color:var(--o)}
.rd-nav .rd-badge{top:-4px;left:2px;background:var(--o);color:#fff}
.rd-navpad{height:70px}
/* menu drawer */
.rd-scrim{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:130}
.rd-menu{position:fixed;top:0;right:0;bottom:0;width:min(320px,86vw);background:#fff;z-index:131;overflow-y:auto;padding:0 0 24px;box-shadow:-6px 0 24px rgba(0,0,0,.15)}
.rd-menu .mh{background:var(--o);color:#fff;padding:14px 16px;display:flex;align-items:center;justify-content:space-between}
.rd-menu .mh img{height:26px}
.rd-menu h5{margin:16px 16px 6px;font-size:12px;color:#999;font-weight:800}
.rd-menu button.mi{display:flex;width:100%;align-items:center;justify-content:space-between;background:none;border:0;padding:11px 16px;font-size:14px;font-weight:700;color:var(--ink);text-align:right}
.rd-menu button.mi span{font-size:11.5px;color:#999;font-weight:600}
.rd-menu button.mi:hover{background:var(--bg)}
/* floating WhatsApp bubble is off: phones have the bottom bar, laptops the WhatsApp link in the menu bar */
.rd-wa-float{display:none !important}
.rd-strip i,.rd-strip em,.rd-help a em{font-style:normal}
.rd-dh{display:none}
@media (max-width:899px){
  .rd-dk{display:none !important}
  .rd-rc .rd-stock{display:none}
  .rd-home .rd-best > :nth-child(n+5){display:none}
}
/* ── laptop / desktop (content width 1280px) ── */
@media (min-width:900px){
  .rd-mo{display:none !important}
  .rd-nav,.rd-navpad{display:none}
  .rd-wrap{max-width:1328px;padding:0 24px}
  .rd-hdr{padding:0}
  .rd-dh{display:block}
  .rd-dbar .rd-wrap{display:flex;align-items:center;gap:28px;height:74px}
  .rd-dbar .rd-logo{height:46px;display:block}
  .rd-dsearch{flex:1;height:46px;background:#fff;border-radius:12px;display:flex;align-items:center;gap:10px;padding-inline:16px 6px;color:#999}
  .rd-dsearch input{flex:1;min-width:0;border:0;outline:0;background:transparent;font-family:inherit;font-size:14.5px;font-weight:600;color:var(--ink)}
  .rd-dsearch input::placeholder{color:#9a9a9a}
  .rd-dsearch button{height:34px;padding:0 22px;border:0;border-radius:9px;background:var(--o);color:#fff;font-size:14px;font-weight:800}
  .rd-dact{display:flex;gap:20px;flex:none}
  .rd-dact button{background:none;border:0;color:#fff;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:12.5px;font-weight:800;padding:0}
  .rd-dnavbar{background:#fff;border-bottom:1px solid var(--line);color:var(--ink)}
  .rd-dnavbar .rd-wrap{display:flex;align-items:center;gap:8px;height:52px}
  .rd-dall{flex:none;height:38px;padding:0 16px;border:0;border-radius:10px;background:var(--ink);color:#fff;display:flex;align-items:center;gap:8px;font-size:14px;font-weight:800}
  .rd-dlinks{flex:1;min-width:0;display:flex;gap:2px;overflow-x:auto;scrollbar-width:none}
  .rd-dlinks::-webkit-scrollbar{display:none}
  .rd-dlinks button{flex:none;background:none;border:0;padding:8px 11px;font-size:14px;font-weight:800;color:var(--ink);white-space:nowrap;border-radius:8px}
  .rd-dlinks button:hover,.rd-dlinks button.rd-on{color:var(--o)}
  .rd a.rd-dwa{flex:none;color:var(--wa);font-size:14px;font-weight:800;display:flex;align-items:center;gap:6px;white-space:nowrap}
  .rd-strip{font-size:13px;gap:56px;padding:11px 10px}
  .rd-sec{padding:0}
  .rd-sh{margin:40px 0 16px}.rd-sh h3{font-size:24px}.rd-sh button,.rd-sh a{font-size:14px}
  .rd-dhero{display:grid;grid-template-columns:2fr 1fr;gap:18px;margin-top:22px}
  .rd-dhero.one{grid-template-columns:1fr}
  .rd-dhero.one .rd-dside{flex-direction:row}
  .rd-dhero .rd-hero{margin:0;width:100%;min-height:344px;padding:40px;border-radius:20px}
  .rd-dhero .rd-hero .k{font-size:15px}
  .rd-dhero .rd-hero h2{font-size:34px;max-width:50%;line-height:1.3}
  .rd-dhero .rd-hero .s{font-size:14px;max-width:46%;margin-top:10px;line-height:1.7}
  .rd-dhero .rd-hero .p{font-size:40px;margin-top:16px}.rd-dhero .rd-hero .p small{font-size:16px}
  .rd-dhero .rd-hero img{left:40px;max-height:290px;max-width:46%}
  .rd-hero .go{display:inline-flex;align-items:center;gap:6px;margin-top:16px;background:var(--o);color:#fff;font-size:15px;font-weight:800;padding:10px 22px;border-radius:10px}
  .rd-dside{display:flex;flex-direction:column;gap:18px}
  .rd-dside > *{flex:1}
  .rd-dside .rd-p20{margin:0;width:100%;min-height:0;padding:22px 24px;border-radius:20px}
  .rd-dside .rd-p20 h4{font-size:21px;max-width:62%}
  .rd-dside .rd-p20 .rd-pp{max-width:62%;font-size:13px}.rd-dside .rd-p20 .rd-pp b{font-size:21px}
  .rd-dside .rd-p20 img{left:18px;max-height:104px;max-width:36%}
  .rd a.rd-dhelp{background:#fff;border:1px solid var(--line);border-radius:20px;padding:24px;display:flex;align-items:center;gap:16px;color:var(--ink)}
  .rd-dhelp .ic{width:48px;height:48px;border-radius:50%;background:var(--waL);color:var(--wa);display:flex;align-items:center;justify-content:center;flex:none}
  .rd-dhelp b{display:block;font-size:19px;font-weight:800}.rd-dhelp span{font-size:13.5px;color:#666;font-weight:600}
  .rd-cg{grid-template-columns:repeat(8,1fr);gap:14px}
  .rd-cgi{background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px 8px 14px;transition:border-color .15s}
  .rd-cgi:hover{border-color:var(--o)}
  .rd-cgc{width:auto;height:96px;border:0;border-radius:0;background:none;margin-bottom:10px}
  .rd-cgc{overflow:visible}.rd-cgc img{max-width:90%;max-height:92px}
  .rd-cgi b{font-size:15px}.rd-cgi span{font-size:12px}
  .rd-vids{display:grid;grid-template-columns:repeat(5,1fr);gap:14px;overflow:visible}
  .rd-vid{width:auto;height:306px;border-radius:16px}
  .rd-vid img.cut{max-width:72%;max-height:200px}
  .rd-vid .vt{font-size:15px;padding:44px 14px 14px}.rd-vid .vv{font-size:12px}
  .rd-vid .pl{width:34px;height:34px;top:14px;right:14px}.rd-vid .fbb{width:28px;height:28px;top:14px;left:14px}
  .rd-grid{grid-template-columns:repeat(5,1fr);gap:14px}
  .rd-rail{display:grid;grid-template-columns:repeat(5,1fr);gap:14px;margin:0;padding:0;overflow:visible}
  .rd-home .rd-grid > :nth-child(n+6),.rd-home .rd-rail > :nth-child(n+6){display:none}
  .rd-rc{width:auto}
  .rd-card .im,.rd-rc .im{height:176px;padding:14px}.rd-card .im img,.rd-rc .im img{max-height:150px}
  .rd-card .b{padding:10px 14px 14px}
  .rd-card .nm,.rd-rc .nm{font-size:14px;height:42px;-webkit-line-clamp:2}
  .rd-code{font-size:11px}
  .rd-rc .rd-stock{display:flex}
  .rd-pr b,.rd-rc .rd-pr b{font-size:19px}
  .rd-add,.rd-rc .rd-add{width:36px;height:36px}
  .rd-tag{top:12px;left:12px}
  .rd-two{display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:start}
  .rd-set{padding:20px;gap:24px}.rd-set img{width:140px;height:120px}.rd-set .sn{font-size:17px}.rd-set .sp b{font-size:24px}
  .rd-why{grid-template-columns:1fr 1fr;gap:12px}
  .rd-wy{display:flex;gap:14px;align-items:flex-start;padding:18px}
  .rd-wy svg{margin:2px 0 0;flex:none}
  .rd-wy b{font-size:15px}.rd-wy span{font-size:13px}
  .rd-help{margin:40px 0 0;padding:28px 30px;border-radius:20px}
  .rd-help b{font-size:22px}.rd-help span{font-size:15px}.rd-help a{font-size:15px;padding:12px 26px}
  .rd-foot{text-align:right;padding:36px 0 32px;margin-top:44px}
  .rd-dfoot{display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:30px}
  .rd-dfoot img{height:42px}
  .rd-dfoot p{font-size:13.5px;line-height:1.9;margin:12px 0 0;max-width:380px;font-weight:600}
  .rd-dfoot h6{font-size:15px;font-weight:800;margin:6px 0 14px}
  .rd-dfoot button,.rd-dfoot a{display:block;background:none;border:0;color:#fff;font-size:13.5px;font-weight:600;padding:0;margin:0 0 10px;text-align:right}
  .rd-dfoot button:hover,.rd-dfoot a:hover{text-decoration:underline}
}
`;

// ── Header ───────────────────────────────────────────────────────────────
export function RHeader({ variant = "home", title, onBack, cartCount = 0, onCart, onAccount, onMenu, onSearch, navigate, activeCat, whatsappLink, searchable = false, searchValue = "" }) {
  const [q, setQ] = useState(searchValue || "");
  const [so, setSo] = useState(!!searchValue);
  useEffect(() => { setQ(searchValue || ""); if (searchValue) setSo(true); }, [searchValue]);
  const submit = (e) => { e.preventDefault(); const v = q.trim(); if (v) onSearch?.(v); };
  const home = (e) => { e.preventDefault(); onBack?.("home"); };
  return (
    <header className="rd rd-hdr">
      {/* phones */}
      <div className="rd-wrap rd-mo">
        <div className="rd-hrow">
          {variant === "home" ? (
            <button className="rd-ib" aria-label="القائمة" onClick={onMenu}><RIcon n="menu" s={22}/></button>
          ) : (
            <button className="rd-ib" aria-label="رجوع" onClick={onBack}><RIcon n="back" s={22}/></button>
          )}
          {title
            ? <div className="rd-title">{title}</div>
            : <a href="/" onClick={home}><img className="rd-logo" src={RD_LOGO_WHITE} alt="بروتيك Protech"/></a>}
          <div className="rd-icons">
            {variant === "home" && <button className="rd-ib soft" aria-label="طلباتي" onClick={onAccount}><RIcon n="user" s={18}/></button>}
            {variant !== "home" && searchable && <button className="rd-ib soft" aria-label="بحث" onClick={() => setSo(v => !v)}><RIcon n="search" s={18}/></button>}
            <button className="rd-ib soft" aria-label="السلة" onClick={onCart}>
              <RIcon n="cart" s={18}/>{cartCount > 0 && <span className="rd-badge">{cartCount}</span>}
            </button>
          </div>
        </div>
        {(variant === "home" || (searchable && so)) && (
          <form className="rd-search" onSubmit={submit} role="search">
            <RIcon n="search" s={17}/>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر بالاسم أو الكود…" aria-label="بحث" enterKeyHint="search" autoFocus={variant !== "home" && so && !searchValue}/>
          </form>
        )}
      </div>
      {/* laptops: logo, wide search, account + cart; then a white category bar */}
      <div className="rd-dh">
        <div className="rd-dbar">
          <div className="rd-wrap">
            <a href="/" onClick={home}><img className="rd-logo" src={RD_LOGO_WHITE} alt="بروتيك Protech"/></a>
            <form className="rd-dsearch" onSubmit={submit} role="search">
              <RIcon n="search" s={18}/>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر بالاسم أو الكود… مثلاً TIDLI20668 أو شنيور 20 فولت" aria-label="بحث"/>
              <button type="submit">بحث</button>
            </form>
            <div className="rd-dact">
              <button onClick={onAccount}><RIcon n="user" s={22}/>حسابي</button>
              <button onClick={onCart}><RIcon n="cart" s={22}/>السلة{cartCount > 0 ? ` (${cartCount})` : ""}</button>
            </div>
          </div>
        </div>
        <nav className="rd-dnavbar" aria-label="الأقسام">
          <div className="rd-wrap">
            <button className="rd-dall" onClick={onMenu}><RIcon n="menu" s={18}/>كل الأقسام</button>
            <div className="rd-dlinks">
              {RD_CATS.map(c => <button key={c.id} className={activeCat === c.id ? "rd-on" : ""} onClick={() => navigate?.("shop", { category: c.id })}>{c.label}</button>)}
              <button className={activeCat === "offers" ? "rd-on" : ""} onClick={() => navigate?.("shop", { category: "offers" })}>العروض</button>
            </div>
            {whatsappLink && <a className="rd-dwa" href={whatsappLink} target="_blank" rel="noreferrer"><RIcon n="chat" s={17}/>اطلب على واتساب</a>}
          </div>
        </nav>
      </div>
    </header>
  );
}

export function PromiseStrip() {
  return (
    <div className="rd-strip">
      <span><RIcon n="cash" s={14}/> <b>الدفع عند الاستلام</b></span><i className="rd-mo">·</i>
      <span><RIcon n="box" s={14}/> <em className="rd-mo">افتح قبل ما تدفع</em><em className="rd-dk">افتح وعاين قبل ما تدفع</em></span><i className="rd-mo">·</i>
      <span><RIcon n="refresh" s={14}/> استبدال <em className="rd-dk">خلال</em> {RD_RETURN_DAYS} يوم</span>
      <span className="rd-dk"><RIcon n="truck" s={14}/> توصيل لكل مصر خلال 2–4 أيام</span>
    </div>
  );
}

export function BottomNav({ page, cartCount = 0, navigate, onCart, whatsappLink }) {
  return (
    <>
      <div className="rd-navpad"/>
      <nav className="rd-nav" aria-label="التنقل">
        <button className={page === "home" ? "rd-on" : ""} onClick={() => navigate("home")}><RIcon n="home" s={21}/>الرئيسية</button>
        <button className={page === "shop" ? "rd-on" : ""} onClick={() => navigate("shop")}><RIcon n="grid" s={21}/>الأقسام</button>
        <button onClick={onCart}><RIcon n="cart" s={21}/>السلة{cartCount > 0 && <span className="rd-badge">{cartCount}</span>}</button>
        <a href={whatsappLink} target="_blank" rel="noreferrer"><RIcon n="chat" s={21}/>واتساب</a>
      </nav>
    </>
  );
}

export function MenuDrawer({ open, onClose, navigate, products = [] }) {
  if (!open) return null;
  const go = (...a) => { onClose(); navigate(...a); };
  const count = (id) => products.filter(p => p.category === id).length;
  return (
    <div className="rd">
      <div className="rd-scrim" onClick={onClose}/>
      <aside className="rd-menu" role="dialog" aria-label="القائمة">
        <div className="mh"><img src={RD_LOGO_WHITE} alt="بروتيك"/><button className="rd-ib" aria-label="إغلاق" onClick={onClose}><RIcon n="x" s={22}/></button></div>
        <h5>الأقسام</h5>
        <button className="mi" onClick={() => go("shop")}>كل المنتجات <span>{products.length}</span></button>
        {RD_CATS.map(c => <button key={c.id} className="mi" onClick={() => go("shop", { category: c.id })}>{c.label} <span>{count(c.id)}</span></button>)}
        <button className="mi" onClick={() => go("shop", { category: "sets" })}>أطقم وكومبو <span>{count("sets")}</span></button>
        <h5>المساعدة</h5>
        <button className="mi" onClick={() => go("orders")}>تتبع طلبي</button>
        <button className="mi" onClick={() => go("info", "shipping")}>الشحن والتوصيل</button>
        <button className="mi" onClick={() => go("info", "returns")}>الاستبدال والاسترجاع</button>
        <button className="mi" onClick={() => go("info", "warranty")}>الضمان</button>
        <button className="mi" onClick={() => go("info", "about")}>عن بروتيك</button>
        <button className="mi" onClick={() => go("contact")}>تواصل معنا</button>
      </aside>
    </div>
  );
}

// ── Product card ─────────────────────────────────────────────────────────
export function RProductCard({ p, kit, navigate, onAdd, rail = false }) {
  const img = rdImage(p, kit, rail ? 280 : 360);
  const volt = rdVolt(p);
  // Laptop cards also tag corded tools "220V" and untagged items with the brand (as in the design).
  const tag = volt || (p.category === "electric" ? "220V" : (p.brand || "TOTAL").toUpperCase());
  const st = rdStock(p);
  const price = rdPrice(p);
  const offer = p.is_offer && Number(p.offer_price) > 0 && Number(p.price) > Number(p.offer_price);
  return (
    <div className={`rd-card${rail ? " rd-rc" : ""}`} onClick={() => navigate("product", { product: p })} role="link" tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter") navigate("product", { product: p }); }}>
      <span className={`rd-tag${volt ? "" : " rd-dk"}`}>{tag}</span>
      <div className="im">{img ? <img src={img} alt={rdName(p)} loading="lazy"/> : null}</div>
      <div className="b">
        <div className="rd-code">{(p.brand || "TOTAL").toUpperCase()} · {p.code}</div>
        <div className="nm">{rdName(p)}</div>
        <div className={`rd-stock${st.low ? " low" : ""}`}>{st.t}</div>
        <div className="rd-pr">
          <span>{offer && <s>{rdMoney(p.price)}</s>}<b>{rdMoney(price)}<small>ج.م</small></b></span>
          <button className="rd-add" aria-label="أضف للسلة" disabled={!st.ok}
            onClick={(e) => { e.stopPropagation(); if (st.ok) onAdd(p); }}><RIcon n="plus" s={18}/></button>
        </div>
      </div>
    </div>
  );
}

// ── Home ─────────────────────────────────────────────────────────────────
export function RHome({ products, settings, navigate, onAdd, kit }) {
  const [ranked, setRanked] = useState([]);
  useEffect(() => {
    rdRanked(kit).then(setRanked);
  }, []);

  const orderable = useMemo(() => products.filter(kit.canOrder), [products]);
  const byCode = useMemo(() => new Map(products.map(p => [String(p.code || "").toUpperCase(), p])), [products]);
  const count = (id) => products.filter(p => p.category === id).length;

  const offer = products.find(p => p.is_featured && kit.canOrder(p)) || products.find(p => p.is_flash_offer && kit.canOrder(p));
  const pack20 = byCode.get("TFBCPK1012");
  const best = kit.sortTopSelling(orderable, kit.PINNED_TOP_SELLING, ranked).slice(0, 5);
  const railBattery = orderable.filter(p => p.category === "battery");
  const railElectric = orderable.filter(p => p.category === "electric");
  const railCheap = orderable.filter(p => rdPrice(p) > 0 && rdPrice(p) < 100).sort((a, b) => rdPrice(a) - rdPrice(b));
  const sets = products.filter(p => Array.isArray(p.bundle_of) && p.bundle_of.length && kit.canOrder(p)).map(p => {
    const parts = p.bundle_of.map(b => byCode.get(String(b.code || "").toUpperCase())).filter(Boolean);
    const sum = parts.reduce((a, x) => a + rdPrice(x), 0);
    return { p, sum: parts.length === p.bundle_of.length ? sum : 0 };
  });
  const reels = Array.isArray(settings?.fb_reels?.value) ? settings.fb_reels.value.filter(r => r && r.url && r.title) : [];
  const fbPage = settings?.fb_page_url?.value || "https://www.facebook.com/";

  const Rail = ({ title, items, cat }) => items.length ? (
    <div className="rd-sec">
      <div className="rd-sh"><h3>{title}</h3>{cat && <button onClick={() => navigate("shop", { category: cat })}>الكل ({items.length})</button>}</div>
      <div className="rd-rail">{items.slice(0, 12).map(p => <RProductCard key={p.id} p={p} kit={kit} navigate={navigate} onAdd={onAdd} rail/>)}</div>
    </div>
  ) : null;

  return (
    <div className="rd rd-home">
      <PromiseStrip/>
      <div className="rd-wrap">

      {/* laptops: offer banner (2/3) beside the 20V banner and the WhatsApp card */}
      <div className="rd-dk">
        <div className={`rd-dhero${offer ? "" : " one"}`}>
          {offer && (
            <button className="rd-hero" onClick={() => navigate("product", { product: offer })}>
              <span className="k">عرض الشهر</span>
              <h2>{rdName(offer)}</h2>
              {shortIncludes(offer) && <div className="s">{shortIncludes(offer)}</div>}
              <div className="p">{offer.is_offer && Number(offer.offer_price) > 0 && <s>{rdMoney(offer.price)}</s>}{rdMoney(rdPrice(offer))} <small>ج.م</small></div>
              <span className="go">شوف العرض <RIcon n="chevL" s={16}/></span>
              {rdImage(offer, kit, 640) && <img src={rdImage(offer, kit, 640)} alt=""/>}
            </button>
          )}
          <div className="rd-dside">
            {pack20 && kit.canOrder(pack20) && (
              <button className="rd-p20" onClick={() => navigate("product", { product: pack20 })}>
                <span className="k">منظومة TOTAL 20 فولت</span>
                <h4>بطارية واحدة لكل عدتك</h4>
                <div className="rd-pp">بطارية 4 أمبير + شاحن: <b>{rdMoney(rdPrice(pack20))}</b> ج.م</div>
                {rdImage(pack20, kit, 300) && <img src={rdImage(pack20, kit, 300)} alt=""/>}
              </button>
            )}
            <a className="rd-dhelp" href={kit.WHATSAPP_LINK} target="_blank" rel="noreferrer">
              <span className="ic"><RIcon n="chat" s={22}/></span>
              <div><b>مش عارف تختار؟</b><span>ابعتلنا على واتساب ونرشحلك الأنسب</span></div>
            </a>
          </div>
        </div>
      </div>

      <div className="rd-sec" style={{ paddingTop: 4 }}>
        <div className="rd-sh"><h3>الأقسام</h3><button onClick={() => navigate("shop")}>كل المنتجات ({products.length})</button></div>
        <div className="rd-cg">
          {RD_CATS.map(c => (
            <button key={c.id} className="rd-cgi" onClick={() => navigate("shop", { category: c.id })}>
              <div className="rd-cgc"><img src={c.img} alt="" loading="lazy"/></div>
              <b>{c.label}</b><span>{count(c.id)} منتج</span>
            </button>
          ))}
        </div>
      </div>

      {offer && (
        <button className="rd-hero rd-mo" onClick={() => navigate("product", { product: offer })}>
          <span className="k">عرض الشهر</span>
          <h2>{rdName(offer)}</h2>
          <div className="p">{offer.is_offer && Number(offer.offer_price) > 0 && <s>{rdMoney(offer.price)}</s>}{rdMoney(rdPrice(offer))} <small>ج.م</small></div>
          {shortIncludes(offer) && <div className="s">{shortIncludes(offer)}</div>}
          {rdImage(offer, kit, 420) && <img src={rdImage(offer, kit, 420)} alt=""/>}
        </button>
      )}

      {reels.length > 0 && (
        <div className="rd-sec">
          <div className="rd-sh">
            <h3>العدة من جوه <RIcon n="play" s={14}/></h3>
            <a href={fbPage} target="_blank" rel="noreferrer" style={{ color: "var(--fb)" }}><RIcon n="fb" s={14}/> صفحتنا على فيسبوك</a>
          </div>
          <div className="rd-vids">
            {reels.map((r, i) => {
              const prod = r.code ? byCode.get(String(r.code).toUpperCase()) : null;
              const thumb = r.thumb || (prod ? rdImage(prod, kit, 260) : null);
              return (
                <a key={i} className="rd-vid" href={r.url} target="_blank" rel="noreferrer">
                  <span className="pl"><RIcon n="play" s={12}/></span>
                  <span className="fbb"><RIcon n="fb" s={14}/></span>
                  {thumb && <img className={r.thumb ? "" : "cut"} src={thumb} alt="" loading="lazy"/>}
                  <div className="vt">{r.title}{r.views && <div className="vv">{r.views} مشاهدة على فيسبوك</div>}</div>
                </a>
              );
            })}
          </div>
        </div>
      )}

      {pack20 && kit.canOrder(pack20) && (
        <button className="rd-p20 rd-mo" onClick={() => navigate("product", { product: pack20 })}>
          <span className="k">منظومة TOTAL 20 فولت</span>
          <h4>بطارية واحدة لكل عدتك</h4>
          <div className="rd-pp">بطارية 4 أمبير + شاحن: <b>{rdMoney(rdPrice(pack20))}</b> ج.م<br/>تشتغل على كل عدة TOTAL 20 فولت عندنا</div>
          {rdImage(pack20, kit, 300) && <img src={rdImage(pack20, kit, 300)} alt=""/>}
        </button>
      )}

      {best.length > 0 && (
        <div className="rd-sec">
          <div className="rd-sh"><h3>الأكثر مبيعاً</h3><button onClick={() => navigate("shop")}>عرض الكل</button></div>
          <div className="rd-grid rd-best">{best.map(p => <RProductCard key={p.id} p={p} kit={kit} navigate={navigate} onAdd={onAdd}/>)}</div>
        </div>
      )}

      <Rail title="عدة بطارية 20 فولت" items={railBattery} cat="battery"/>
      <Rail title="عدة كهربا ومواتير مياه" items={railElectric} cat="electric"/>
      <Rail title="تحت 100 جنيه" items={railCheap}/>

      <div className="rd-two">
      {sets.length > 0 && (
        <div className="rd-sec">
          <div className="rd-sh"><h3>أطقم بتوفّر</h3><button onClick={() => navigate("shop", { category: "sets" })}>كل الأطقم</button></div>
          <div style={{ display: "grid", gap: 10 }}>
            {sets.map(({ p, sum }) => {
              const price = rdPrice(p); const save = sum > price ? sum - price : 0;
              return (
                <button key={p.id} className="rd-set" onClick={() => navigate("product", { product: p })}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="rd-code">{p.code}</div>
                    <span className="sn">{rdName(p)}</span>
                    <div className="sp"><b>{rdMoney(price)}</b> ج.م {save > 0 && <s>{rdMoney(sum)}</s>}</div>
                    {save > 0 && <span className="rd-sv">وفّر {rdMoney(save)} ج.م عن شراهم لوحدهم</span>}
                  </div>
                  {rdImage(p, kit, 300) && <img src={rdImage(p, kit, 300)} alt="" loading="lazy"/>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="rd-sec">
        <div className="rd-sh"><h3>ليه تشتري من بروتيك</h3></div>
        <div className="rd-why">
          <div className="rd-wy"><RIcon n="cash" s={24}/><div><b>الدفع عند الاستلام</b><span>مفيش دفع أونلاين</span></div></div>
          <div className="rd-wy"><RIcon n="box" s={24}/><div><b>افتح قبل ما تدفع</b><span>اتأكد من العدة الأول</span></div></div>
          <div className="rd-wy"><RIcon n="refresh" s={24}/><div><b>استبدال {RD_RETURN_DAYS} يوم</b><span>لو في أي مشكلة</span></div></div>
          <div className="rd-wy"><RIcon n="truck" s={24}/><div><b>توصيل 2–4 أيام</b><span>لكل محافظات مصر</span></div></div>
          <div className="rd-wy"><RIcon n="award" s={24}/><div><b>الوكيل الرسمي</b><span>منتجات TOTAL و WADFOW أصلية</span></div></div>
          <div className="rd-wy"><RIcon n="shield" s={24}/><div><b>ضمان 6 شهور</b><span>ضد عيوب الصناعة</span></div></div>
        </div>
      </div>

      </div>

      <div className="rd-help">
        <div style={{ flex: 1 }}><b>مش عارف تختار أنهي عدة؟</b><span>ابعتلنا الشغلانة على واتساب ونرشحلك الأنسب لميزانيتك</span></div>
        <a href={kit.WHATSAPP_LINK} target="_blank" rel="noreferrer"><RIcon n="chat" s={16}/> <em className="rd-mo">كلمنا</em><em className="rd-dk">كلمنا على واتساب</em></a>
      </div>
      </div>
    </div>
  );
}

// ── Footer ───────────────────────────────────────────────────────────────
export function RFooter({ navigate, whatsappLink, fbPage }) {
  return (
    <footer className="rd rd-foot">
      <div className="rd-mo">
        <img src={RD_LOGO_WHITE} alt="بروتيك Protech"/>
        <div className="rd-fl">
          <button onClick={() => navigate("info", "about")}>عن بروتيك</button>
          <button onClick={() => navigate("info", "shipping")}>الشحن والتوصيل</button>
          <button onClick={() => navigate("info", "returns")}>الاستبدال والاسترجاع</button>
          <button onClick={() => navigate("info", "warranty")}>الضمان</button>
          <button onClick={() => navigate("contact")}>تواصل معنا</button>
          <button onClick={() => navigate("info", "privacy")}>الخصوصية</button>
          <button onClick={() => navigate("info", "terms")}>الشروط</button>
        </div>
        <div className="rd-fc">الإسكندرية · توصيل لكل مصر<br/>TOTAL · WADFOW<br/>© {new Date().getFullYear()} بروتيك</div>
      </div>
      <div className="rd-dk rd-wrap">
        <div className="rd-dfoot">
          <div>
            <img src={RD_LOGO_WHITE} alt="بروتيك Protech"/>
            <p>عدة TOTAL و WADFOW بالضمان، توصيل لكل مصر من الإسكندرية، والدفع عند الاستلام.</p>
            <p style={{ opacity: .85, fontSize: 12.5 }}>© {new Date().getFullYear()} بروتيك</p>
          </div>
          <div>
            <h6>الأقسام</h6>
            {RD_CATS.slice(0, 5).map(c => <button key={c.id} onClick={() => navigate("shop", { category: c.id })}>{c.label}</button>)}
            <button onClick={() => navigate("shop")}>كل المنتجات</button>
          </div>
          <div>
            <h6>مساعدة</h6>
            <button onClick={() => navigate("info", "shipping")}>الشحن والتوصيل</button>
            <button onClick={() => navigate("info", "returns")}>الاستبدال والاسترجاع</button>
            <button onClick={() => navigate("info", "warranty")}>الضمان</button>
            <button onClick={() => navigate("orders")}>تتبع طلبك</button>
            <button onClick={() => navigate("info", "privacy")}>الخصوصية</button>
            <button onClick={() => navigate("info", "terms")}>الشروط</button>
          </div>
          <div>
            <h6>تواصل معانا</h6>
            {whatsappLink && <a href={whatsappLink} target="_blank" rel="noreferrer">واتساب</a>}
            {fbPage && <a href={fbPage} target="_blank" rel="noreferrer">صفحتنا على فيسبوك</a>}
            <button onClick={() => navigate("info", "about")}>عن بروتيك</button>
            <button onClick={() => navigate("contact")}>تواصل معنا</button>
            <span style={{ fontSize: 13.5, fontWeight: 600 }}>الإسكندرية</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

// ── Category / search page (phase 2) ─────────────────────────────────────
// Best-seller ranking, fetched once per visit and shared by Home and the shop.
let _rankedP = null;
export const rdRanked = (kit) => (_rankedP ||= kit.sb("rpc/top_selling_codes", { method: "POST", body: JSON.stringify({ p_limit: 60 }) })
  .then(rows => (Array.isArray(rows) ? rows.map(r => r.code) : [])).catch(() => { _rankedP = null; return []; }));

// Arabic-friendly matching: أ/إ/آ→ا, ى→ي, ة→ه, no diacritics or tatweel.
export const rdNorm = (t) => String(t || "").toLowerCase()
  .replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");

const EXTRA_CATS = { all: "كل المنتجات", sets: "أطقم وكومبو", offers: "العروض", new: "وصل حديثاً" };
export const rdCatLabel = (cat, search) => {
  if (search && (!cat || cat === "all")) return "نتائج البحث";
  return RD_CATS.find(c => c.id === cat)?.label || EXTRA_CATS[cat] || EXTRA_CATS.all;
};

// Sub-category chips per category, matched on the start of the internal name
// (internal names are stable; website names are only for display).
const n0 = (p) => rdNorm(p.name).trim();
const SUBS = {
  battery: [
    ["شنايير", p => /^شنيور/.test(n0(p))],
    ["صواريخ", p => /^صاروخ/.test(n0(p))],
    ["هيلتي", p => /^(هلتي|هيلتي)/.test(n0(p))],
    ["كومبو", p => /^(كومبو|طقم (شنيور|دريل))/.test(n0(p))],
    ["مفك صواميل", p => /^TIWLI/i.test(p.code || "")],
    ["بطاريات وشواحن", p => /^(بطاري|شاحن|طقم \d*\s*بطاري)/.test(n0(p))],
  ],
  electric: [
    ["شنايير", p => /^شنيور/.test(n0(p))],
    ["صواريخ", p => /^صاروخ/.test(n0(p))],
    ["هيلتي", p => /^(هلتي|هيلتي)/.test(n0(p))],
    ["مواتير مياه", p => /^(موتور (?!جلخ)|فلوماك)/.test(n0(p))],
    ["ماكينات غسيل", p => /^ماكينه غسيل/.test(n0(p))],
  ],
  accessories: [
    ["بنط", p => /^(بنط|طقم بنط)/.test(n0(p))],
    ["أحجار", p => /^حجر/.test(n0(p))],
    ["اسطوانات", p => /^اسطوان/.test(n0(p))],
    ["سنون ولقم", p => /(سن مفك|لقمه|ايزي)/.test(n0(p))],
  ],
  hand: [
    ["مفكات", p => /^(مفك|طقم مفك)/.test(n0(p))],
    ["بنس وكماشات", p => /^(بنز|كماشه|بوكليز)/.test(n0(p))],
  ],
  measuring: [
    ["متر", p => /^متر (?!ليزر)/.test(n0(p))],
    ["متر ليزر", p => /متر ليزر/.test(n0(p))],
    ["ميزان مياه", p => /^ميزان مياه/.test(n0(p))],
    ["أفوميتر", p => /(افوميتر|كاشف)/.test(n0(p))],
  ],
  safety: [
    ["جوانتيات", p => /^جوانت/.test(n0(p))],
    ["لحام", p => /لحام/.test(n0(p))],
  ],
};
const isBrushless = (p) => /(براشليس|brushless|بدون فحم)/i.test(`${p.web_name || ""} ${p.description || ""}`);

const RD_SHOP_CSS = `
.rd-shop{padding:0 14px}
.rd-chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:12px -14px 0;padding:0 14px 2px}
.rd-chips::-webkit-scrollbar{display:none}
.rd-chip{flex:none;height:34px;padding:0 15px;border-radius:20px;border:1px solid var(--line);background:#fff;font-size:13px;font-weight:700;color:var(--ink);display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.rd-chip.on{background:var(--o);border-color:var(--o);color:#fff}
.rd-chip span{font-size:11px;opacity:.75;font-weight:600}
.rd-fbar{display:flex;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap}
.rd-fbtn{height:32px;padding:0 12px;border-radius:10px;border:1px solid var(--line);background:#fff;font-size:12.5px;font-weight:800;display:inline-flex;align-items:center;gap:6px;color:var(--ink)}
.rd-fbtn.on{border-color:var(--o);color:var(--od)}
.rd-act{height:30px;padding:0 10px;border-radius:20px;background:var(--peach);border:1px solid var(--peachb);color:var(--od);font-size:12px;font-weight:800;display:inline-flex;align-items:center;gap:4px}
.rd-sort{margin-inline-start:auto;position:relative;display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:800;color:var(--ink)}
.rd-sort select{appearance:none;-webkit-appearance:none;border:0;background:transparent;font-family:inherit;font-size:12.5px;font-weight:800;color:var(--ink);padding:4px 0 4px 2px;cursor:pointer}
.rd-fpanel{margin-top:10px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.rd-fpanel h6{margin:0 0 8px;font-size:12.5px;font-weight:800;color:var(--mut)}
.rd-fpanel .row{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.rd-fpanel .row:last-child{margin-bottom:0}
.rd-count{margin:12px 0 0;font-size:12.5px;color:var(--mut);font-weight:700}
.rd-tip{margin-top:10px;display:flex;gap:10px;align-items:flex-start;background:var(--tealL);border:1px solid #BFE6E4;border-radius:12px;padding:10px 12px;color:var(--teal)}
.rd-tip b{display:block;font-size:12.5px;font-weight:800}.rd-tip span{font-size:11.5px;font-weight:600;color:#2F6F6E}
.rd-tip svg{flex:none;margin-top:1px}
.rd-shop .rd-grid{margin-top:12px}
.rd-more{display:block;width:100%;margin:16px 0 0;height:44px;border-radius:12px;border:1.5px solid var(--o);background:#fff;color:var(--o);font-size:14px;font-weight:800}
.rd-empty{text-align:center;padding:50px 10px;color:var(--mut);font-weight:700;font-size:14px}
.rd-empty svg{color:#c9c2ba;margin-bottom:10px}
.rd-empty a{color:var(--wa) !important;font-weight:800}
.rd-shop h1{display:none}
@media (min-width:900px){
  .rd-shop{padding:0}
  .rd-fpanel{display:flex;gap:48px;flex-wrap:wrap;padding:16px 20px}
  .rd-fpanel .row{margin-bottom:0}
  .rd-shop h1{display:block;margin:28px 0 0;font-size:28px;font-weight:800}
  .rd-chips{margin:14px 0 0;padding:0;flex-wrap:wrap;overflow:visible}
  .rd-chip{height:38px;font-size:14px;padding:0 18px}
  .rd-fbtn{height:36px;font-size:13.5px}.rd-sort,.rd-sort select{font-size:14px}
  .rd-count{font-size:14px}
  .rd-tip{padding:12px 16px}.rd-tip b{font-size:14px}.rd-tip span{font-size:13px}
  .rd-shop .rd-grid{grid-template-columns:repeat(4,1fr);margin-top:16px}
  .rd-more{width:auto;padding:0 40px;margin:24px auto 0}
}
@media (min-width:1100px){.rd-shop .rd-grid{grid-template-columns:repeat(5,1fr)}}
`;

export function RShop({ products, navigate, onAdd, kit, initialCat, initialSearch }) {
  const cat = initialCat || "all";
  const search = (initialSearch || "").trim();
  const [sub, setSub] = useState(null);
  const [volts, setVolts] = useState([]);
  const [brushless, setBrushless] = useState(false);
  const [inStock, setInStock] = useState(false);
  const [sort, setSort] = useState("top");
  const [panel, setPanel] = useState(false);
  const [ranked, setRanked] = useState([]);
  const [shown, setShown] = useState(0);
  const step = typeof window !== "undefined" && window.innerWidth >= 900 ? 20 : 12;

  useEffect(() => { rdRanked(kit).then(setRanked); }, []);
  // A new category or search starts clean.
  useEffect(() => { setSub(null); setVolts([]); setBrushless(false); setInStock(false); setPanel(false); setShown(0); }, [cat, search]);

  const inCat = useMemo(() => products.filter(p => {
    const cats = Array.isArray(p.categories) ? p.categories : [];
    if (cat === "all" || cat === "new") return true;
    if (cat === "offers") return p.is_offer && Number(p.offer_price) > 0;
    return p.category === cat || cats.includes(cat);
  }), [products, cat]);

  const base = useMemo(() => {
    if (!search) return inCat;
    const words = rdNorm(search).split(/\s+/).filter(Boolean);
    return inCat.filter(p => {
      const hay = rdNorm(`${p.web_name || ""} ${p.name || ""} ${p.code || ""} ${p.brand || ""}`);
      return words.every(w => hay.includes(w));
    });
  }, [inCat, search]);

  const subs = (SUBS[cat] || []).map(([label, fn]) => ({ label, fn, n: base.filter(fn).length })).filter(s => s.n > 0);
  const voltOpts = [...new Set(base.map(rdVolt).filter(Boolean))].sort((a, b) => parseInt(a) - parseInt(b));
  const brushCount = base.filter(isBrushless).length;

  let items = base;
  const subDef = subs.find(s => s.label === sub);
  if (subDef) items = items.filter(subDef.fn);
  if (volts.length) items = items.filter(p => volts.includes(rdVolt(p)));
  if (brushless) items = items.filter(isBrushless);
  if (inStock) items = items.filter(kit.canOrder);
  if (sort === "price_asc") items = [...items].sort((a, b) => rdPrice(a) - rdPrice(b));
  else if (sort === "price_desc") items = [...items].sort((a, b) => rdPrice(b) - rdPrice(a));
  else {
    // Best sellers first, then everything else; sold-out items go last.
    items = kit.sortTopSelling(items, kit.PINNED_TOP_SELLING, ranked);
    items = [...items.filter(kit.canOrder), ...items.filter(p => !kit.canOrder(p))];
  }

  const limit = shown || step;
  const visible = items.slice(0, limit);
  const rest = items.length - visible.length;
  const activeCount = volts.length + (brushless ? 1 : 0) + (inStock ? 1 : 0);
  const toggleVolt = (v) => setVolts(vs => vs.includes(v) ? vs.filter(x => x !== v) : [...vs, v]);
  const show20Tip = cat === "battery" || (cat === "garden" && voltOpts.includes("20V"));

  return (
    <div className="rd rd-wrap">
      <style>{RD_SHOP_CSS}</style>
      <div className="rd-shop">
        <h1>{rdCatLabel(cat, search)}{search ? `: "${search}"` : ""}</h1>

        {subs.length > 1 && (
          <div className="rd-chips" role="tablist">
            <button className={`rd-chip${!sub ? " on" : ""}`} onClick={() => { setSub(null); setShown(0); }}>الكل</button>
            {subs.map(s => (
              <button key={s.label} className={`rd-chip${sub === s.label ? " on" : ""}`} onClick={() => { setSub(sub === s.label ? null : s.label); setShown(0); }}>
                {s.label} <span>{s.n}</span>
              </button>
            ))}
          </div>
        )}

        <div className="rd-fbar">
          <button className={`rd-fbtn${panel || activeCount ? " on" : ""}`} onClick={() => setPanel(v => !v)} aria-expanded={panel}>
            <RIcon n="filter" s={15}/> فلتر{activeCount ? ` (${activeCount})` : ""}
          </button>
          {volts.map(v => <button key={v} className="rd-act" onClick={() => toggleVolt(v)}>{v.replace("V", " فولت")} <RIcon n="x" s={13}/></button>)}
          {brushless && <button className="rd-act" onClick={() => setBrushless(false)}>براشليس <RIcon n="x" s={13}/></button>}
          {inStock && <button className="rd-act" onClick={() => setInStock(false)}>المتوفر بس <RIcon n="x" s={13}/></button>}
          <label className="rd-sort">
            <RIcon n="sort" s={15}/>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="الترتيب">
              <option value="top">الأكثر طلباً</option>
              <option value="price_asc">السعر: الأقل الأول</option>
              <option value="price_desc">السعر: الأعلى الأول</option>
            </select>
          </label>
        </div>

        {panel && (
          <div className="rd-fpanel">
            {voltOpts.length > 0 && (<div>
              <h6>الفولت</h6>
              <div className="row">{voltOpts.map(v => <button key={v} className={`rd-chip${volts.includes(v) ? " on" : ""}`} onClick={() => toggleVolt(v)}>{v.replace("V", " فولت")}</button>)}</div>
            </div>)}
            {brushCount > 0 && (<div>
              <h6>الموتور</h6>
              <div className="row"><button className={`rd-chip${brushless ? " on" : ""}`} onClick={() => setBrushless(b => !b)}>براشليس <span>{brushCount}</span></button></div>
            </div>)}
            <div>
              <h6>التوفر</h6>
              <div className="row"><button className={`rd-chip${inStock ? " on" : ""}`} onClick={() => setInStock(s => !s)}>المتوفر بس</button></div>
            </div>
          </div>
        )}

        <div className="rd-count">{items.length} منتج{search ? ` لـ "${search}"` : ""}</div>

        {show20Tip && (
          <div className="rd-tip">
            <RIcon n="zap" s={18}/>
            <div><b>كل عدة 20 فولت من TOTAL بتشتغل على نفس البطارية</b><span>عندك بطارية؟ اشتري العدة التانية وشغّلها على نفس البطارية والشاحن.</span></div>
          </div>
        )}

        {items.length === 0 ? (
          <div className="rd-empty">
            <RIcon n="search" s={40}/>
            <div>مفيش منتجات مطابقة{search ? ` لـ "${search}"` : ""}.</div>
            <div style={{ marginTop: 8 }}>دوّر بكلمة تانية، أو <a href={kit.WHATSAPP_LINK} target="_blank" rel="noreferrer">اسألنا على واتساب</a> ونلاقيهالك.</div>
          </div>
        ) : (
          <div className="rd-grid">{visible.map(p => <RProductCard key={p.id} p={p} kit={kit} navigate={navigate} onAdd={onAdd}/>)}</div>
        )}

        {rest > 0 && <button className="rd-more" onClick={() => setShown(limit + step)}>عرض {Math.min(rest, step)} منتجات كمان</button>}
      </div>
    </div>
  );
}
