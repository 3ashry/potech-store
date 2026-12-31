// ─────────────────────────────────────────────────────────────────────────
// Storefront redesign, phase 3: the product page (phone + laptop).
// Live product data only. The box contents and the specs are parsed from the
// description ("key: value" lines, "tool (CODE):" group headings, and the
// lines after "يشمل:"). No ratings, no emojis, no suggestions box (on hold).
// ─────────────────────────────────────────────────────────────────────────
import { useEffect, useMemo, useRef, useState } from "react";
import { RIcon, RProductCard, rdName, rdPrice, rdMoney, rdImage, rdVolt, rdStock, RD_RETURN_DAYS } from "./redesign.jsx";

// Clean cut-outs of common kit parts (from the design handoff), by part code.
const PART_IMAGES = new Set(["TAGLI27153", "TBLI12153", "TDLI12456", "TFBLI20011", "TFBLI20021", "TFBLI42201",
  "TFCLI2001", "TFCLI20411", "TFCLI42021", "TIDLI206681", "TIWLI20551", "TRHLI26208"]);

// ── Description parsing ──────────────────────────────────────────────────
const CODE_RE = /\(([A-Z]{2,}[A-Z0-9-]*\d[A-Z0-9-]*)\)\s*$/;
export function parseDescription(desc) {
  const out = { box: [], groups: [], packing: null };
  const lines = String(desc || "").split("\n").map(l => l.trim());
  let group = { title: null, rows: [], features: [] };
  out.groups.push(group);
  let inBox = false;
  const boxItem = (text) => {
    const m = text.match(/^(\d+)\s+(.+)$/);
    if (!m) return false;
    let name = m[2].trim(); let code = null;
    const c = name.match(CODE_RE);
    if (c) { code = c[1]; name = name.replace(CODE_RE, "").trim(); }
    out.box.push({ qty: parseInt(m[1], 10), name, code });
    return true;
  };
  for (const line of lines) {
    if (!line) { inBox = false; continue; }
    if (/^التعبئة\s*:/.test(line)) { out.packing = line.split(":").slice(1).join(":").trim(); inBox = false; continue; }
    if (/^جهد الشحن\s*:/.test(line)) continue;
    if (/^يشمل\s*:?\s*$/.test(line)) { inBox = true; continue; }
    const inline = line.match(/^يشمل\s+(\d+.*)$/);           // "يشمل 1 صاروخ لاسلكي (CODE)"
    if (inline) { boxItem(inline[1]); continue; }
    if (inBox && boxItem(line)) continue;
    inBox = false;
    const head = line.match(/^(.+?)\s*\(([A-Z0-9-]+)\)\s*:$/); // "صاروخ لاسلكي (TAGLI212025):"
    if (head) { group = { title: head[1].replace(/\s*لاسلكي/g, "").trim(), code: head[2], rows: [], features: [] }; out.groups.push(group); continue; }
    const kv = line.match(/^([^:]{2,40}):\s*(.+)$/);
    if (kv) { group.rows.push([kv[1].trim(), kv[2].trim()]); continue; }
    group.features.push(line);
  }
  out.groups = out.groups.filter(g => g.rows.length || g.features.length);
  return out;
}

const partIcon = (name) => /بطاري/.test(name) ? "battery" : /شاحن/.test(name) ? "plug" : /(حجر|احجار|أحجار|اسطوان|ديسك)/.test(name) ? "disc" : "wrench";

// ── CSS ──────────────────────────────────────────────────────────────────
const RD_PRODUCT_CSS = `
.rd-pd{padding-bottom:12px}
.rd-crumb{display:none}
.rd-gal{background:#fff;border-bottom:1px solid var(--line);position:relative}
.rd-gal .track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}
.rd-gal .track::-webkit-scrollbar{display:none}
.rd-gal .slide{flex:none;width:100%;height:320px;display:flex;align-items:center;justify-content:center;scroll-snap-align:center;padding:16px}
.rd-gal .slide img{max-width:100%;max-height:100%;object-fit:contain}
.rd-gal .cnt{position:absolute;bottom:10px;right:12px;background:rgba(27,27,27,.72);color:#fff;font-size:11.5px;font-weight:700;padding:2px 9px;border-radius:20px;direction:ltr}
.rd-thumbs{display:none}
.rd-pi{padding:14px 14px 0}
.rd-pcode{font-size:11.5px;font-weight:800;color:var(--teal);direction:ltr;text-align:right;letter-spacing:.3px}
.rd-pi h1{font-size:19px;font-weight:800;line-height:1.5;margin:4px 0 0}
.rd-fbl{margin-top:10px;display:inline-flex;align-items:center;gap:6px;background:var(--fbL);color:var(--fb) !important;font-size:12.5px;font-weight:800;padding:6px 12px;border-radius:10px}
.rd-schip{margin-top:10px;display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:800;padding:3px 10px;border-radius:20px;border:1px solid #F5C2B0;color:var(--od);background:#FFF5F1}
.rd-schip.ok{border-color:#BFE8CF;color:var(--wa);background:var(--waL)}
.rd-buy{margin:12px 14px 0;border:1.5px solid var(--o);border-radius:16px;background:#fff;padding:14px}
.rd-buy .pr{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.rd-buy .pr b{font-size:28px;font-weight:800}.rd-buy .pr b small{font-size:14px;color:#777;margin-right:4px;font-weight:700}
.rd-buy .pr s{font-size:14px;color:#999;font-weight:700;margin-right:8px}
.rd-buy .eta{font-size:12px;color:#555;font-weight:700;display:flex;align-items:center;gap:4px;line-height:1.5}
.rd-buy .eta svg{flex:none;color:var(--od)}
.rd-trust{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}
.rd-trust div{background:var(--peach);border-radius:10px;padding:9px 4px;text-align:center;font-size:11.5px;font-weight:800;color:#7A3410;line-height:1.4}
.rd-trust svg{display:block;margin:0 auto 4px;color:var(--od)}
.rd-var{margin-top:12px;display:grid;gap:8px}
.rd-var button{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:10px 12px;border:1.5px solid var(--line);border-radius:12px;background:#fff;font-size:13.5px;font-weight:700;text-align:right;color:var(--ink)}
.rd-var button.on{border-color:var(--o);background:var(--peach)}
.rd-qty{margin-top:12px;display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:800}
.rd-qty .st{display:flex;align-items:center;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.rd-qty .st button{width:36px;height:34px;border:0;background:#fff;display:flex;align-items:center;justify-content:center;color:var(--ink)}
.rd-qty .st span{min-width:34px;text-align:center;font-size:14px}
.rd-bbtns{display:none}
.rd-pcard{margin:14px 14px 0;background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px}
.rd-pcard h2{font-size:16px;font-weight:800;margin:0 0 12px;display:flex;align-items:center;gap:6px}
.rd-box{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.rd-box div{background:var(--bg);border-radius:12px;padding:10px 6px;text-align:center;font-size:11.5px;font-weight:700;line-height:1.45;color:var(--ink)}
.rd-box .ph{height:56px;display:flex;align-items:center;justify-content:center;margin-bottom:6px;color:var(--od)}
.rd-box .ph img{max-height:56px;max-width:90%;object-fit:contain}
.rd-box b{color:var(--o);font-weight:800}
.rd-boxmain{display:flex;justify-content:center;margin-bottom:10px}
.rd-boxmain img{max-height:200px;max-width:100%;object-fit:contain}
.rd-spec h3{font-size:13.5px;font-weight:800;color:var(--o);margin:14px 0 4px}
.rd-spec h3:first-child{margin-top:0}
.rd-spec .r{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #F1ECE6;font-size:12.5px}
.rd-spec .r span{color:#888;font-weight:600}
.rd-spec .r b{font-weight:800;text-align:left}
.rd-spec ul{margin:6px 0 0;padding:0;list-style:none;display:grid;gap:5px}
.rd-spec li{font-size:12.5px;font-weight:700;display:flex;gap:6px;align-items:flex-start}
.rd-spec li svg{color:var(--wa);flex:none;margin-top:2px}
.rd-qa .q{font-size:13px;font-weight:800;margin-top:12px}
.rd-qa .q:first-of-type{margin-top:0}
.rd-qa .a{font-size:12.5px;color:#666;font-weight:600;margin-top:2px;line-height:1.6}
.rd-ask{margin-top:14px;display:flex;align-items:center;justify-content:center;gap:6px;height:44px;border:1.5px dashed var(--wa);border-radius:12px;color:var(--wa) !important;font-size:13.5px;font-weight:800;background:var(--waL)}
.rd-prail{padding:0 14px}
.rd-sticky{position:fixed;left:0;right:0;bottom:0;z-index:90;background:#fff;border-top:1px solid var(--line);padding:8px 12px calc(8px + env(safe-area-inset-bottom));display:flex;gap:8px;align-items:stretch}
.rd-sticky .c{width:52px;flex:none;border:1.5px solid var(--ink);border-radius:12px;background:#fff;display:flex;align-items:center;justify-content:center;color:var(--ink)}
.rd-sticky .b{flex:1;border:0;border-radius:12px;background:var(--o);color:#fff;padding:7px 10px;text-align:center}
.rd-sticky .b b{display:block;font-size:16px;font-weight:800}
.rd-sticky .b span{font-size:10.5px;font-weight:700;opacity:.92}
.rd-sticky a.b{background:var(--wa);display:flex;align-items:center;justify-content:center;gap:6px;font-size:15px;font-weight:800;color:#fff}
.rd-stickypad{height:76px}
@media (min-width:900px){
  .rd-sticky,.rd-stickypad{display:none}
  .rd-crumb{display:flex;gap:6px;flex-wrap:wrap;font-size:13px;color:#888;font-weight:600;margin:18px 0 14px}
  .rd-crumb button{background:none;border:0;padding:0;color:#888;font-size:13px;font-weight:600}
  .rd-crumb button:hover{color:var(--o)}
  .rd-crumb b{color:var(--ink);font-weight:800}
  .rd-ptop{display:grid;grid-template-columns:1fr 1fr;gap:32px;align-items:start}
  .rd-gal{border:1px solid var(--line);border-radius:20px;overflow:hidden}
  .rd-gal .slide{height:480px;padding:28px}
  .rd-gal .cnt{display:none}
  .rd-thumbs{display:flex;gap:10px;margin-top:12px;flex-wrap:wrap}
  .rd-thumbs button{width:78px;height:78px;border:1.5px solid var(--line);border-radius:12px;background:#fff;padding:6px;display:flex;align-items:center;justify-content:center}
  .rd-thumbs button.on{border-color:var(--o)}
  .rd-thumbs img{max-width:100%;max-height:100%;object-fit:contain}
  .rd-pi{padding:0}
  .rd-pcode{font-size:12.5px}
  .rd-pi h1{font-size:27px;line-height:1.45}
  .rd-buy{margin:16px 0 0;padding:20px}
  .rd-buy .pr b{font-size:36px}
  .rd-buy .eta{font-size:13px}
  .rd-trust div{font-size:12.5px;padding:12px 6px}
  .rd-bbtns{display:flex;gap:10px;margin-top:14px}
  .rd-bbtns .now{flex:1;border:0;border-radius:12px;background:var(--o);color:#fff;padding:10px;text-align:center}
  .rd-bbtns .now b{display:block;font-size:18px;font-weight:800}.rd-bbtns .now span{font-size:12px;font-weight:700;opacity:.92}
  .rd-bbtns .cart{width:64px;flex:none;border:1.5px solid var(--ink);border-radius:12px;background:#fff;display:flex;align-items:center;justify-content:center;color:var(--ink)}
  .rd-bbtns a.now{background:var(--wa);display:flex;align-items:center;justify-content:center;gap:8px;font-size:16px;font-weight:800;color:#fff}
  .rd-pbot{display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:start;margin-top:28px}
  .rd-pbot > div{display:grid;gap:20px}
  .rd-pcard{margin:0;padding:22px}
  .rd-pcard h2{font-size:19px}
  .rd-box div{font-size:13px}.rd-box .ph{height:72px}.rd-box .ph img{max-height:72px}
  .rd-spec .r{font-size:13.5px;padding:10px 0}.rd-spec h3{font-size:15px}
  .rd-qa .q{font-size:14.5px}.rd-qa .a{font-size:13.5px}
  .rd-prail{padding:0}
  .rd-prail .rd-rail > :nth-child(n+6){display:none}
}
`;

// ── Page ─────────────────────────────────────────────────────────────────
export function RProduct({ product, products, settings, navigate, onAdd, kit }) {
  const [img, setImg] = useState(0);
  const [qty, setQty] = useState(1);
  const [variantIdx, setVariantIdx] = useState(0);
  const trackRef = useRef(null);
  const code = String(product.code || "").toUpperCase();

  // SEO, Meta pixel ViewContent and the live-viewer heartbeat (unchanged behaviour).
  useEffect(() => kit.applyProductSeo(product), [product.id]);
  useEffect(() => {
    setImg(0); setQty(1); setVariantIdx(0);
    if (trackRef.current) trackRef.current.scrollLeft = 0;
    window.fbq?.("track", "ViewContent", { content_ids: [product.id], content_name: product.name, content_type: "product", value: rdPrice(product), currency: "EGP" });
    if (!product?.code) return;
    const beat = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      kit.logAnalytics("product_view", { product_id: product.id, product_code: product.code, product_name: product.name });
    };
    beat();
    const id = setInterval(beat, 20000);
    return () => clearInterval(id);
  }, [product.id, product.code]);

  const imgs = (Array.isArray(product.images) ? product.images : []).filter(Boolean);
  const variants = Array.isArray(product.variants) ? product.variants.filter(v => v && v.name) : [];
  const variant = variants.length ? variants[variantIdx] : null;
  const offer = !variant && product.is_offer && Number(product.offer_price) > 0 && Number(product.price) > Number(product.offer_price);
  const price = variant ? Number(variant.price) || 0 : rdPrice(product);
  const st = rdStock(product);
  const orderable = kit.canOrder(product);
  const maxQty = Number(product.qty || 0) > 0 ? Number(product.qty) : 20;
  // add_qty = pieces to add (product.qty is the stock count).
  const cartItem = variant
    ? { ...product, name: `${product.name} — ${variant.name}`, price: Number(variant.price), offer_price: null, is_offer: false, variant_name: variant.name, add_qty: qty }
    : { ...product, add_qty: qty };
  const buyNowOnly = kit.BUY_NOW_ONLY_CODES?.has(code);
  const add = () => onAdd(cartItem);
  const buyNow = () => { onAdd(cartItem); navigate("checkout"); };

  const parsed = useMemo(() => parseDescription(product.description), [product.description]);
  const byCode = useMemo(() => new Map(products.map(p => [String(p.code || "").toUpperCase(), p])), [products]);
  const partImg = (c) => {
    if (!c) return null;
    const u = String(c).toUpperCase();
    if (PART_IMAGES.has(u)) return `/rd/parts/${u}.webp`;
    const p = byCode.get(u);
    return p ? rdImage(p, kit, 160) : null;
  };

  // The matching "العدة من جوه" reel on Facebook, if one is mapped to this code.
  const reels = Array.isArray(settings?.fb_reels?.value) ? settings.fb_reels.value : [];
  const reel = reels.find(r => r && r.url && (String(r.code || "").toUpperCase() === code || (Array.isArray(r.codes) && r.codes.map(x => String(x).toUpperCase()).includes(code))));

  const volt = rdVolt(product);
  const is20 = volt === "20V";
  const sameBattery = is20 ? products.filter(p => p.id !== product.id && rdVolt(p) === "20V" && kit.canOrder(p) && ["battery", "garden"].includes(p.category)) : [];
  const similar = sameBattery.length ? [] : kit.smartSuggestions(product, products, { limit: 12, excludeIds: [product.id] }).filter(kit.canOrder);
  const rail = sameBattery.length ? kit.sortTopSelling(sameBattery, kit.PINNED_TOP_SELLING, []) : similar;
  const companions = kit.bundleCompanions ? kit.bundleCompanions(product, products) : [];
  const BundleRow = kit.BundleRow;

  const waAsk = `https://wa.me/${kit.WHATSAPP_NUMBER}?text=${encodeURIComponent(`عندي سؤال عن ${rdName(product)} (${product.code})`)}`;
  const onScroll = (e) => {
    const el = e.currentTarget; const w = el.clientWidth || 1;
    setImg(Math.min(imgs.length - 1, Math.round(Math.abs(el.scrollLeft) / w)));
  };
  const goImg = (i) => {
    setImg(i);
    const el = trackRef.current; if (!el) return;
    el.scrollTo({ left: -i * el.clientWidth * (getComputedStyle(el).direction === "rtl" ? 1 : -1), behavior: "smooth" });
  };
  const catLabel = { battery: "عدة بطارية", electric: "عدة كهربا", hand: "عدة يدوي", measuring: "قياس", accessories: "بنط وأحجار", safety: "سلامة", car: "عربيات", garden: "جنينة", sets: "أطقم وكومبو" }[product.category];

  const qa = [
    ["الدفع إزاي؟", "كاش عند الاستلام. تفتح الشنطة وتعاين العدة الأول، وبعدين تدفع."],
    ["لو فيها مشكلة؟", `تقدر تستبدل خلال ${RD_RETURN_DAYS} يوم، والعدة عليها ضمان 6 شهور ضد عيوب الصناعة.`],
    ...(is20 ? [["البطارية دي تنفع مع عدة TOTAL 20 فولت التانية؟", "أيوه، كل عدة TOTAL 20 فولت بتشتغل على نفس البطارية والشاحن."]] : []),
    ["التوصيل بياخد قد إيه؟", "يومين للقاهرة والجيزة والإسكندرية، و3–4 أيام لباقي المحافظات."],
  ];

  const boxCard = (
    <div className="rd-pcard">
      <h2>جوه العلبة إيه؟</h2>
      {parsed.box.length === 0 ? (
        imgs[0] ? <div className="rd-boxmain"><img src={kit.optimizeImg(imgs[0], 600)} alt={rdName(product)} loading="lazy"/></div> : null
      ) : (
        <div className="rd-box">
          {parsed.box.map((it, i) => {
            const pi = partImg(it.code);
            return (
              <div key={i}>
                <div className="ph">{pi ? <img src={pi} alt="" loading="lazy"/> : <RIcon n={partIcon(it.name)} s={30}/>}</div>
                <b>× {it.qty}</b> {it.name}
              </div>
            );
          })}
        </div>
      )}
      {parsed.packing && <div style={{ marginTop: 10, fontSize: 12, color: "#888", fontWeight: 600 }}>التعبئة: {parsed.packing}</div>}
    </div>
  );
  const specCard = parsed.groups.length > 0 && (
    <div className="rd-pcard rd-spec">
      <h2>المواصفات</h2>
      {parsed.groups.map((g, gi) => (
        <div key={gi}>
          {g.title && <h3>{g.title}</h3>}
          {g.rows.map(([k, v], i) => <div className="r" key={i}><span>{k}</span><b>{v}</b></div>)}
          {g.features.length > 0 && <ul>{g.features.map((f, i) => <li key={i}><RIcon n="check" s={14}/>{f}</li>)}</ul>}
        </div>
      ))}
    </div>
  );
  const qaCard = (
    <div className="rd-pcard rd-qa">
      <h2>أسئلة العملاء</h2>
      {qa.map(([q, a], i) => <div key={i}><div className="q">س: {q}</div><div className="a">ج: {a}</div></div>)}
      <a className="rd-ask" href={waAsk} target="_blank" rel="noreferrer"><RIcon n="chat" s={17}/> اسأل سؤالك على واتساب</a>
    </div>
  );

  return (
    <div className="rd rd-wrap rd-pd">
      <style>{RD_PRODUCT_CSS}</style>
      <nav className="rd-crumb" aria-label="مسار التصفح">
        <button onClick={() => navigate("home")}>الرئيسية</button>›
        {catLabel && <><button onClick={() => navigate("shop", { category: product.category })}>{catLabel}</button>›</>}
        <b>{rdName(product)}</b>
      </nav>

      <div className="rd-ptop">
        <div>
          <div className="rd-gal">
            <div className="track" ref={trackRef} onScroll={onScroll}>
              {(imgs.length ? imgs : [null]).map((u, i) => (
                <div className="slide" key={i}>{u && <img src={kit.optimizeImg(u, 900)} alt={i === 0 ? rdName(product) : ""} loading={i ? "lazy" : "eager"}/>}</div>
              ))}
            </div>
            {imgs.length > 1 && <span className="cnt">{img + 1} / {imgs.length}</span>}
          </div>
          {imgs.length > 1 && (
            <div className="rd-thumbs">
              {imgs.map((u, i) => <button key={i} className={img === i ? "on" : ""} onClick={() => goImg(i)} aria-label={`صورة ${i + 1}`}><img src={kit.optimizeImg(u, 160)} alt=""/></button>)}
            </div>
          )}
        </div>

        <div>
          <div className="rd-pi">
            <div className="rd-pcode">{(product.brand || "TOTAL").toUpperCase()} · {product.code}</div>
            <h1>{rdName(product)}</h1>
            {reel && <div><a className="rd-fbl" href={reel.url} target="_blank" rel="noreferrer"><RIcon n="fb" s={14}/> شوف {reel.title} على صفحتنا <RIcon n="chevL" s={14}/></a></div>}
            {(st.low || !orderable) && <div><span className="rd-schip">{st.t}</span></div>}
            {product.on_order && Number(product.qty || 0) <= 0 && <div><span className="rd-schip ok">متاح بالطلب</span></div>}
          </div>

          <div className="rd-buy">
            <div className="pr">
              <b>{offer && <s>{rdMoney(product.price)}</s>}{rdMoney(price)}<small>ج.م</small></b>
              <span className="eta"><RIcon n="pin" s={14}/> يوصلك خلال يومين للقاهرة والجيزة والإسكندرية · 3–4 أيام لباقي المحافظات</span>
            </div>
            {variants.length > 0 && (
              <div className="rd-var">
                {variants.map((v, i) => (
                  <button key={i} className={i === variantIdx ? "on" : ""} onClick={() => setVariantIdx(i)}>
                    <span>{v.name}</span><b>{rdMoney(v.price)} ج.م</b>
                  </button>
                ))}
              </div>
            )}
            <div className="rd-trust">
              <div><RIcon n="cash" s={18}/>الدفع عند الاستلام</div>
              <div><RIcon n="box" s={18}/>افتح وعاين قبل ما تدفع</div>
              <div><RIcon n="refresh" s={18}/>استبدال خلال {RD_RETURN_DAYS} يوم</div>
            </div>
            {orderable && (
              <div className="rd-qty">
                <span>الكمية</span>
                <div className="st">
                  <button aria-label="زوّد" onClick={() => setQty(q => Math.min(maxQty, q + 1))}><RIcon n="plus" s={16}/></button>
                  <span>{qty}</span>
                  <button aria-label="قلّل" onClick={() => setQty(q => Math.max(1, q - 1))}><RIcon n="minus" s={16}/></button>
                </div>
              </div>
            )}
            <div className="rd-bbtns">
              {orderable ? (<>
                <button className="now" onClick={buyNow}><b>اشترِ الآن</b><span>الدفع عند الاستلام · افتح قبل ما تدفع</span></button>
                {!buyNowOnly && <button className="cart" onClick={add} aria-label="أضف للسلة"><RIcon n="cart" s={22}/></button>}
              </>) : (
                <a className="now" href={waAsk} target="_blank" rel="noreferrer"><RIcon n="chat" s={18}/> اسألنا على واتساب عن ميعاد توفره</a>
              )}
            </div>
          </div>
        </div>
      </div>

      {BundleRow && companions.length > 0 && <div style={{ padding: "0 14px" }}><BundleRow product={product} companions={companions} onAdd={onAdd}/></div>}

      <div className="rd-pbot">
        <div>{boxCard}{qaCard}</div>
        <div>{specCard}</div>
      </div>

      {rail.length > 0 && (
        <div className="rd-sec rd-prail">
          <div className="rd-sh">
            <h3>{sameBattery.length ? "منتجات على نفس البطارية" : "منتجات مشابهة"}</h3>
            {sameBattery.length > 0 && <button onClick={() => navigate("shop", { category: "battery" })}>كل عدة 20 فولت</button>}
          </div>
          <div className="rd-rail">{rail.slice(0, 12).map(p => <RProductCard key={p.id} p={p} kit={kit} navigate={navigate} onAdd={onAdd} rail/>)}</div>
        </div>
      )}

      <div className="rd-stickypad"/>
      <div className="rd-sticky">
        {orderable ? (<>
          {!buyNowOnly && <button className="c" onClick={add} aria-label="أضف للسلة"><RIcon n="cart" s={22}/></button>}
          <button className="b" onClick={buyNow}><b>اشترِ الآن · {rdMoney(price * qty)} ج.م</b><span>الدفع عند الاستلام · افتح قبل ما تدفع</span></button>
        </>) : (
          <a className="b" href={waAsk} target="_blank" rel="noreferrer"><RIcon n="chat" s={18}/> اسألنا على واتساب</a>
        )}
      </div>
    </div>
  );
}
