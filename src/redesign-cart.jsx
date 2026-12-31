// ─────────────────────────────────────────────────────────────────────────
// Storefront redesign, phase 4: the cart (full screen on phones, two
// columns on laptops). Opened and closed through App's existing cartOpen
// state and /cart URL handling.
// ─────────────────────────────────────────────────────────────────────────
import { useEffect } from "react";
import { RIcon, rdName, rdPrice, rdMoney, rdImage, RD_RETURN_DAYS } from "./redesign.jsx";

// Steps bar shared by cart, checkout and confirmation.
export const RD_STEPS_CSS = `
.rd-steps{background:#fff;border-bottom:1px solid var(--line)}
.rd-steps .in{max-width:1080px;margin:0 auto;display:flex;align-items:center;gap:8px;padding:10px 14px;font-size:12px;font-weight:800;color:#aaa}
.rd-steps .s{display:flex;align-items:center;gap:5px;white-space:nowrap}
.rd-steps .s i{font-style:normal;width:20px;height:20px;border-radius:50%;border:1.5px solid #ccc;display:flex;align-items:center;justify-content:center;font-size:11px}
.rd-steps .s.on{color:var(--o)}.rd-steps .s.on i{background:var(--o);border-color:var(--o);color:#fff}
.rd-steps .s.done{color:var(--wa)}.rd-steps .s.done i{background:var(--wa);border-color:var(--wa);color:#fff}
.rd-steps .ln{flex:1;height:2px;background:var(--line);border-radius:2px}
.rd-steps .ln.on{background:var(--o)}
`;

export function RSteps({ step }) {
  const st = (n) => n < step ? "s done" : n === step ? "s on" : "s";
  const dot = (n) => n < step ? <RIcon n="check" s={12}/> : n;
  return (
    <div className="rd-steps">
      <div className="in">
        <span className={st(1)}><i>{dot(1)}</i>السلة</span><span className={`ln${step > 1 ? " on" : ""}`}/>
        <span className={st(2)}><i>{dot(2)}</i>بياناتك</span><span className={`ln${step > 2 ? " on" : ""}`}/>
        <span className={st(3)}><i>{dot(3)}</i>تأكيد</span>
      </div>
    </div>
  );
}

const RD_CART_CSS = RD_STEPS_CSS + `
.rd-cart{position:fixed;inset:0;z-index:120;background:var(--bg);overflow-y:auto;-webkit-overflow-scrolling:touch}
.rd-chdr{position:sticky;top:0;z-index:2;background:var(--o);color:#fff}
.rd-chdr .in{max-width:1080px;margin:0 auto;height:56px;padding:0 10px;display:flex;align-items:center;justify-content:space-between;position:relative}
.rd-chdr h2{position:absolute;left:50%;transform:translateX(-50%);margin:0;font-size:17px;font-weight:800;white-space:nowrap}
.rd-cbody{max-width:1080px;margin:0 auto;padding:12px 14px 120px}
.rd-citem{display:flex;gap:12px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px;margin-bottom:10px}
.rd-citem .im{width:76px;height:76px;flex:none;display:flex;align-items:center;justify-content:center;cursor:pointer}
.rd-citem .im img{max-width:100%;max-height:100%;object-fit:contain}
.rd-citem .m{flex:1;min-width:0;display:flex;flex-direction:column}
.rd-citem .nm{font-size:13px;font-weight:800;line-height:1.45;margin-top:1px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;cursor:pointer}
.rd-citem .vr{font-size:11.5px;color:#777;font-weight:700}
.rd-citem .rw{display:flex;align-items:center;justify-content:space-between;margin-top:auto;padding-top:6px;gap:8px}
.rd-citem .pr{font-size:15px;font-weight:800;white-space:nowrap}.rd-citem .pr small{font-size:10.5px;color:#777;margin-right:2px}
.rd-cq{display:flex;align-items:center;gap:6px}
.rd-cq .st{display:flex;align-items:center;border:1px solid var(--line);border-radius:9px;overflow:hidden}
.rd-cq .st button{width:30px;height:30px;border:0;background:#fff;display:flex;align-items:center;justify-content:center;color:var(--ink)}
.rd-cq .st span{min-width:26px;text-align:center;font-size:13.5px;font-weight:800}
.rd-cq .del{width:30px;height:30px;border:0;background:none;color:#C0392B;display:flex;align-items:center;justify-content:center}
.rd-cbox{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:10px}
.rd-cbox h3{margin:0 0 10px;font-size:14.5px;font-weight:800}
.rd-adds{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.rd-add2{display:flex;gap:8px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:8px}
.rd-add2 img{width:46px;height:46px;object-fit:contain;flex:none}
.rd-add2 .t{flex:1;min-width:0}
.rd-add2 .t div{font-size:11.5px;font-weight:700;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.rd-add2 .t b{font-size:13px;font-weight:800}
.rd-add2 .t button{display:block;margin-top:2px;border:0;background:none;padding:0;color:var(--o);font-size:12px;font-weight:800}
.rd-sum .r{display:flex;justify-content:space-between;font-size:13px;font-weight:700;padding:5px 0;color:#555}
.rd-sum .r b{color:var(--ink);font-weight:800}
.rd-sum .r.t{border-top:1px solid var(--line);margin-top:6px;padding-top:10px;font-size:15px;color:var(--ink)}
.rd-sum .r.t b{font-size:18px}
.rd-assure{display:grid;gap:7px}
.rd-assure div{display:flex;gap:7px;align-items:center;font-size:12px;font-weight:700;color:#555}
.rd-assure svg{flex:none;color:var(--od)}
.rd-cfoot{position:fixed;left:0;right:0;bottom:0;z-index:3;background:#fff;border-top:1px solid var(--line);padding:10px 14px calc(10px + env(safe-area-inset-bottom))}
.rd-go{display:block;width:100%;max-width:1080px;margin:0 auto;border:0;border-radius:12px;background:var(--o);color:#fff;padding:9px;text-align:center}
.rd-go b{display:flex;align-items:center;justify-content:center;gap:6px;font-size:16px;font-weight:800}
.rd-go span{font-size:11px;font-weight:700;opacity:.92}
.rd-cempty{text-align:center;padding:70px 20px;color:#777;font-weight:700}
.rd-cempty svg{color:#cfc8bf}
.rd-cempty b{display:block;color:var(--ink);font-size:18px;margin:10px 0 4px}
.rd-cempty button{margin-top:16px;border:0;border-radius:12px;background:var(--o);color:#fff;font-size:15px;font-weight:800;padding:12px 28px}
.rd-cside{display:none}
@media (min-width:900px){
  .rd-chdr .in{height:64px}
  .rd-chdr h2{font-size:19px}
  .rd-cbody{display:grid;grid-template-columns:1fr 360px;gap:24px;align-items:start;padding:24px 24px 40px}
  .rd-citem{padding:14px}.rd-citem .im{width:96px;height:96px}.rd-citem .nm{font-size:14.5px}.rd-citem .pr{font-size:17px}
  .rd-cside{display:block;position:sticky;top:130px}
  .rd-cfoot{display:none}
  .rd-cside .rd-go{margin-top:12px}
}
`;

export function RCart({ open, items, onClose, onInc, onDec, onRemove, onAddQuiet, navigate, products, kit }) {
  // Lock the page behind the cart while it is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);
  if (!open) return null;

  const count = items.reduce((s, i) => s + i.qty, 0);
  const total = items.reduce((s, i) => s + rdPrice(i) * i.qty, 0);
  const inCart = new Set(items.map(i => i.id));
  // "ناقصك حاجة؟": two cheap, in-stock add-ons related to what's in the cart.
  const adds = items.length
    ? kit.smartSuggestions(items, products, { limit: 12 }).filter(p => !inCart.has(p.id) && kit.canOrder(p) && rdPrice(p) > 0 && rdPrice(p) <= 200).slice(0, 2)
    : [];
  const checkout = () => {
    window.fbq?.("track", "InitiateCheckout", { num_items: count, value: Number(total) || 0, currency: "EGP" });
    kit.logAnalytics("checkout_view");
    navigate("checkout");
  };
  const openProduct = (it) => {
    const p = products.find(x => x.id === it.id);
    if (p) navigate("product", { product: p });
  };

  const summary = (
    <>
      <div className="rd-cbox rd-sum">
        <div className="r"><span>المنتجات ({count})</span><b>{rdMoney(total)} ج.م</b></div>
        <div className="r"><span>الشحن</span><span>بيتحسب حسب المحافظة</span></div>
        <div className="r t"><span>الإجمالي</span><b>{rdMoney(total)} ج.م + الشحن</b></div>
      </div>
      <div className="rd-cbox rd-assure">
        <div><RIcon n="cash" s={16}/> مش هتدفع حاجة دلوقتي · الدفع عند الاستلام</div>
        <div><RIcon n="box" s={16}/> افتح الشنطة واتأكد من العدة قبل ما تدفع</div>
        <div><RIcon n="refresh" s={16}/> استبدال خلال {RD_RETURN_DAYS} يوم</div>
      </div>
    </>
  );
  const goBtn = (
    <button className="rd-go" onClick={checkout}>
      <b>كمّل الطلب <RIcon n="chevL" s={17}/></b>
      <span>خطوة واحدة وبس</span>
    </button>
  );

  return (
    <div className="rd rd-cart" role="dialog" aria-label="السلة">
      <style>{RD_CART_CSS}</style>
      <div className="rd-chdr">
        <div className="in">
          <button className="rd-ib" aria-label="رجوع" onClick={onClose}><RIcon n="back" s={22}/></button>
          <h2>السلة{count ? ` (${count})` : ""}</h2>
          <a className="rd-ib soft" href={kit.WHATSAPP_LINK} target="_blank" rel="noreferrer" aria-label="واتساب"><RIcon n="chat" s={18}/></a>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rd-cempty">
          <RIcon n="cart" s={48}/>
          <b>سلتك فاضية</b>
          <div>اختار العدة اللي محتاجها وضيفها هنا.</div>
          <button onClick={() => navigate("shop")}>تصفح المنتجات</button>
        </div>
      ) : (<>
        <RSteps step={1}/>

        <div className="rd-cbody">
          <div>
            {items.map(it => {
              // Main product image (images[0]), as on the product page; cut-out as fallback.
              const main = Array.isArray(it.images) ? it.images.find(Boolean) : null;
              const img = main ? kit.optimizeImg(main, 200) : rdImage(it, kit, 200);
              return (
                <div className="rd-citem" key={`${it.id}-${it.variant_name || ""}`}>
                  <div className="im" onClick={() => openProduct(it)}>{img && <img src={img} alt=""/>}</div>
                  <div className="m">
                    <div className="rd-code">{it.code}</div>
                    <div className="nm" onClick={() => openProduct(it)}>{rdName(it)}</div>
                    <div className="rw">
                      <span className="pr">{rdMoney(rdPrice(it) * it.qty)}<small>ج.م</small></span>
                      <div className="rd-cq">
                        <div className="st">
                          <button aria-label="زوّد" onClick={() => onInc(it.id)}><RIcon n="plus" s={15}/></button>
                          <span>{it.qty}</span>
                          <button aria-label="قلّل" onClick={() => onDec(it.id)}><RIcon n="minus" s={15}/></button>
                        </div>
                        <button className="del" aria-label="احذف" onClick={() => onRemove(it.id)}><RIcon n="trash" s={17}/></button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {adds.length > 0 && (
              <div className="rd-cbox">
                <h3>ناقصك حاجة؟</h3>
                <div className="rd-adds">
                  {adds.map(p => (
                    <div className="rd-add2" key={p.id}>
                      {rdImage(p, kit, 120) && <img src={rdImage(p, kit, 120)} alt=""/>}
                      <div className="t">
                        <div>{rdName(p)}</div>
                        <b>{rdMoney(rdPrice(p))} ج.م</b>
                        <button onClick={() => onAddQuiet(p)}>+ أضف</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rd-mo">{summary}</div>
          </div>

          <aside className="rd-cside">{summary}{goBtn}</aside>
        </div>

        <div className="rd-cfoot">{goBtn}</div>
      </>)}
    </div>
  );
}

// ── Checkout (phase 5) styles. The checkout logic stays in App.jsx. ───────
export const RD_CHECKOUT_CSS = RD_STEPS_CSS + `
.rd-co{padding-bottom:12px}
.rd-cogrid{max-width:1080px;margin:0 auto;padding:12px 14px 0}
.rd-cocard{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:10px}
.rd-cocard h3{margin:0 0 12px;font-size:15px;font-weight:800}
.rd-cof{margin-bottom:12px}
.rd-cof:last-child{margin-bottom:0}
.rd-cof label{display:block;font-size:12.5px;font-weight:800;margin-bottom:5px;color:#444}
.rd-cof label small{font-weight:600;color:#999}
.rd-cof .w{position:relative}
.rd-cof .w svg{position:absolute;right:12px;top:50%;transform:translateY(-50%);color:#aaa;pointer-events:none}
.rd-in{width:100%;height:46px;border:1.5px solid var(--line);border-radius:12px;background:#fff;padding:0 40px 0 12px;font:inherit;font-size:14.5px;font-weight:700;color:var(--ink);outline:none;-webkit-appearance:none;appearance:none}
.rd-in.nos{padding-right:12px}
textarea.rd-in{height:70px;padding:10px 12px;resize:none;line-height:1.6}
.rd-in:focus{border-color:var(--o)}
.rd-in.err{border-color:#D93025;background:#FFF7F6}
.rd-in::placeholder{color:#b5aea6;font-weight:600}
select.rd-in{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");background-position:14px center;background-repeat:no-repeat;padding-left:36px}
.rd-ferr{display:block;color:#D93025;font-size:12px;font-weight:700;margin-top:4px}
.rd-wanote{display:flex;gap:6px;align-items:flex-start;margin-top:7px;font-size:12px;font-weight:700;color:var(--wa);line-height:1.55}
.rd-wanote svg{flex:none;margin-top:2px}
.rd-hint{font-size:11.5px;color:#888;font-weight:600;margin-top:5px;line-height:1.55}
.rd-dlv{display:flex;gap:10px;align-items:center;background:#E8F6F5;border:1px solid #BFE3E0;color:#0E5E59;border-radius:14px;padding:12px 14px;margin-bottom:10px}
.rd-dlv svg{flex:none}
.rd-dlv b{display:block;font-size:14.5px;font-weight:800}
.rd-dlv span{font-size:12px;font-weight:700;opacity:.85}
.rd-dlv.mut{background:#fff;border-color:var(--line);color:#777}
.rd-pay{display:flex;gap:10px;align-items:center;border:1.5px solid var(--o);background:var(--peach);border-radius:12px;padding:12px}
.rd-pay > svg{flex:none;color:var(--od)}
.rd-pay div{flex:1}
.rd-pay b{display:block;font-size:14px;font-weight:800}
.rd-pay span{font-size:12px;font-weight:700;color:#7A3410}
.rd-pay i{width:20px;height:20px;border-radius:50%;border:6px solid var(--o);background:#fff;flex:none}
.rd-cosum .it{display:flex;gap:10px;align-items:center;padding:6px 0}
.rd-cosum .it img{width:44px;height:44px;object-fit:contain;flex:none;background:var(--bg);border-radius:8px}
.rd-cosum .it span{flex:1;font-size:12.5px;font-weight:700;line-height:1.45}
.rd-cosum .it span small{color:#888;font-weight:700;margin-right:4px}
.rd-cosum .it b{font-size:13px;font-weight:800;white-space:nowrap}
.rd-cosum .r{display:flex;justify-content:space-between;gap:10px;font-size:13px;font-weight:700;color:#555;padding:5px 0}
.rd-cosum .r b{color:var(--ink);font-weight:800;text-align:left}
.rd-cosum .r b.g{color:var(--wa)}
.rd-cosum .r b.m{color:#999;font-weight:700}
.rd-cosum .hr{border-top:1px solid var(--line);margin:8px 0}
.rd-cosum .t{display:flex;justify-content:space-between;align-items:baseline;gap:10px;border-top:1px solid var(--line);margin-top:6px;padding-top:10px;font-size:14px;font-weight:800}
.rd-cosum .t b{font-size:19px}
.rd-promo-link{display:inline-block;margin:6px 0 2px;padding:0;border:0;background:none;color:#888;font-size:12px;font-weight:700;text-decoration:underline}
.rd-promo{margin:6px 0 2px;border:1px solid var(--line);border-radius:12px;padding:10px;background:var(--bg)}
.rd-promo.ok{border-color:var(--wa);background:var(--waL)}
.rd-promo label{display:block;font-size:12px;font-weight:800;margin-bottom:6px}
.rd-promo .row{display:flex;gap:8px}
.rd-promo .row .rd-in{height:40px;padding-right:12px;font-size:13.5px}
.rd-promo button{border:0;border-radius:10px;background:var(--ink);color:#fff;font-size:12.5px;font-weight:800;padding:0 14px;white-space:nowrap}
.rd-promo button.ghost{background:#fff;color:var(--ink);border:1px solid var(--line)}
.rd-promo .msg{font-size:12px;font-weight:700;margin-top:6px;color:var(--od)}
.rd-promo.ok .msg{color:var(--wa)}
.rd-confirm{display:block;width:100%;border:0;border-radius:12px;background:var(--wa);color:#fff;padding:9px;text-align:center}
.rd-confirm b{display:block;font-size:17px;font-weight:800}
.rd-confirm span{font-size:11px;font-weight:700;opacity:.92}
.rd-confirm:disabled{opacity:.7}
.rd-terms{text-align:center;font-size:11px;color:#999;font-weight:600;margin-top:6px}
.rd-cofoot{position:fixed;left:0;right:0;bottom:0;z-index:90;background:#fff;border-top:1px solid var(--line);padding:10px 14px calc(10px + env(safe-area-inset-bottom))}
.rd-cofootpad{height:84px}
.rd-coside .rd-confirm,.rd-coside .rd-terms{display:none}
@media (min-width:900px){
  .rd-cogrid{display:grid;grid-template-columns:1fr 380px;gap:24px;align-items:start;padding:24px 24px 0}
  .rd-coside{position:sticky;top:140px}
  .rd-coside .rd-confirm,.rd-coside .rd-terms{display:block}
  .rd-coside .rd-confirm{margin-top:4px}
  .rd-cofoot,.rd-cofootpad{display:none}
  .rd-cocard{padding:20px}
  .rd-cocard h3{font-size:17px}
  .rd-cof2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .rd-cof2 .rd-cof{margin-bottom:12px}
}
`;

// ── Confirmation (phase 6) ───────────────────────────────────────────────
// Shown right after "أكّد الطلب". The WhatsApp preview mirrors the real
// order_confirmation template that the admin's wa-cron sends (at least 6
// hours after the order), so no timing here promises minutes.
const RD_CONFIRM_CSS = RD_STEPS_CSS + `
.rd-ok{max-width:640px;margin:0 auto;padding:16px 14px 24px}
.rd-okhead{text-align:center;padding:10px 0 16px}
.rd-okhead .b{width:68px;height:68px;border-radius:50%;background:var(--wa);color:#fff;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;box-shadow:0 0 0 8px var(--waL)}
.rd-okhead h1{margin:0;font-size:21px;font-weight:800;line-height:1.5}
.rd-okhead p{margin:4px 0 0;font-size:13px;color:#777;font-weight:600}
.rd-okcode{display:inline-flex;align-items:center;gap:6px;margin-top:10px;background:#fff;border:1.5px dashed var(--o);border-radius:10px;padding:6px 14px;font-size:16px;font-weight:800;direction:ltr;letter-spacing:.5px}
.rd-okcard{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:10px}
.rd-okcard h3{margin:0 0 6px;font-size:15px;font-weight:800;display:flex;align-items:center;gap:6px}
.rd-okcard h3 svg{color:var(--wa)}
.rd-okcard .sub{font-size:12.5px;color:#666;font-weight:600;line-height:1.6}
.rd-okcard .sub b{direction:ltr;display:inline-block;color:var(--ink)}
.rd-wachat{margin-top:12px;background:#ECE5DD;border-radius:12px;padding:12px}
.rd-wabub{background:#fff;border-radius:0 10px 10px 10px;padding:10px 12px;font-size:12.5px;font-weight:600;line-height:1.7;color:#222;max-width:92%;box-shadow:0 1px 1px rgba(0,0,0,.08)}
.rd-wabub b{font-weight:800}
.rd-wabub .ft{color:#888;font-size:11px;margin-top:6px}
.rd-wabtn{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px;max-width:92%}
.rd-wabtn span{background:#fff;border-radius:8px;text-align:center;padding:7px;font-size:12px;font-weight:800;color:#0B84C6}
.rd-okfb{margin-top:10px;font-size:12px;color:#777;font-weight:600}
.rd-okfb a{color:var(--wa) !important;font-weight:800}
.rd-tl{list-style:none;margin:6px 0 0;padding:0}
.rd-tl li{position:relative;display:flex;gap:10px;padding-bottom:14px}
.rd-tl li:last-child{padding-bottom:0}
.rd-tl li:not(:last-child)::after{content:"";position:absolute;right:11px;top:24px;bottom:2px;width:2px;background:var(--line)}
.rd-tl li.done:not(:last-child)::after{background:var(--wa)}
.rd-tl i{width:24px;height:24px;flex:none;border-radius:50%;border:2px solid #d6cfc6;background:#fff;display:flex;align-items:center;justify-content:center;color:#fff;font-style:normal}
.rd-tl li.done i{background:var(--wa);border-color:var(--wa)}
.rd-tl b{display:block;font-size:13.5px;font-weight:800}
.rd-tl span{font-size:12px;color:#777;font-weight:600}
.rd-cash{display:flex;gap:10px;align-items:center;background:var(--peach);border:1.5px solid var(--o);border-radius:14px;padding:12px 14px;margin-bottom:10px}
.rd-cash svg{flex:none;color:var(--od)}
.rd-cash b{display:block;font-size:14.5px;font-weight:800}
.rd-cash span{font-size:12px;font-weight:700;color:#7A3410}
.rd-okbtns{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}
.rd-okbtns button,.rd-okbtns a{height:48px;border-radius:12px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:15px;font-weight:800;border:0}
.rd-okbtns button{background:var(--o);color:#fff}
.rd-okbtns a{background:var(--waL);color:var(--wa) !important;border:1.5px solid var(--wa)}
@media (min-width:900px){
  .rd-ok{padding:28px 24px 32px}
  .rd-okhead h1{font-size:26px}
  .rd-okcard{padding:20px}
}
`;

export function RConfirmation({ order, navigate, kit }) {
  const o = order || {};
  const fast = ["القاهرة", "الجيزة", "الإسكندرية"].includes(o.city);
  const eta = o.city ? (fast ? "يومين" : "3–4 أيام") : "يومين للقاهرة والجيزة والإسكندرية · 3–4 أيام لباقي المحافظات";
  const items = Array.isArray(o.items) ? o.items : [];
  const first = String(o.customerName || "").trim().split(/\s+/)[0] || "";
  const waHelp = `https://wa.me/${kit.WHATSAPP_NUMBER}?text=${encodeURIComponent(`مرحبا، بخصوص طلبي رقم ${o.orderCode || ""}`)}`;

  if (!o.orderCode) return (
    <div className="rd rd-ok" style={{ textAlign: "center", padding: "70px 20px" }}>
      <style>{RD_CONFIRM_CSS}</style>
      <b style={{ fontSize: 18 }}>مفيش طلب لعرضه</b>
      <div className="rd-okbtns" style={{ maxWidth: 360, margin: "16px auto 0" }}>
        <button onClick={() => navigate("shop")}>تصفح المنتجات</button>
        <a href={kit.WHATSAPP_LINK} target="_blank" rel="noreferrer"><RIcon n="chat" s={17}/> واتساب</a>
      </div>
    </div>
  );

  return (
    <div className="rd">
      <style>{RD_CONFIRM_CSS}</style>
      <RSteps step={4}/>
      <div className="rd-ok">
        <div className="rd-okhead">
          <div className="b"><RIcon n="check" s={34}/></div>
          <h1>طلبك وصلنا{first ? ` يا ${first}` : ""}!</h1>
          <p>رقم طلبك</p>
          <div className="rd-okcode">{o.orderCode}</div>
        </div>

        <div className="rd-okcard">
          <h3><RIcon n="chat" s={18}/> هيوصلك تأكيد على واتساب</h3>
          <div className="sub">هنبعتلك رسالة على رقم <b>{o.phone}</b> فيها تفاصيل طلبك. اضغط «تأكيد الطلب» في الرسالة عشان نبدأ نجهزه.</div>
          <div className="rd-wachat" aria-hidden="true">
            <div className="rd-wabub">
              أهلاً يا {first || "…"}، شكراً لطلبك من Protech، طلبك وصلنا.<br/>
              <b>رقم الطلب:</b> {o.orderCode}<br/>
              {items.length > 0 && <><b>المنتجات:</b> {items.map(i => `${i.name} × ${i.qty}`).join("، ")}<br/></>}
              <b>الإجمالي:</b> {rdMoney(o.total)} جنيه شامل الشحن (الدفع عند الاستلام)
              <div className="ft">تقدر تفتح الشحنة وتعاينها قبل الدفع</div>
            </div>
            <div className="rd-wabtn"><span>تأكيد الطلب</span><span>الغاء الطلب</span></div>
          </div>
          <div className="rd-okfb">مجتلكش الرسالة خلال 24 ساعة؟ <a href={waHelp} target="_blank" rel="noreferrer">كلمنا على واتساب</a></div>
        </div>

        <div className="rd-okcard">
          <h3 style={{ marginBottom: 10 }}>الخطوات الجاية</h3>
          <ul className="rd-tl">
            <li className="done"><i><RIcon n="check" s={13}/></i><div><b>الطلب وصلنا</b><span>رقم الطلب {o.orderCode}</span></div></li>
            <li><i/><div><b>تأكّد الطلب على واتساب</b><span>بزرار «تأكيد الطلب» في الرسالة</span></div></li>
            <li><i/><div><b>بنجهز طلبك</b><span>ونسلمه لشركة الشحن</span></div></li>
            <li><i/><div><b>اتشحن</b><span>هنبعتلك رقم الشحنة على واتساب عشان تتابعها</span></div></li>
            <li><i/><div><b>يوصلك خلال {eta}</b><span>{o.city ? `${o.city} · ` : ""}المندوب هيكلمك قبل ما يوصل</span></div></li>
          </ul>
        </div>

        <div className="rd-cash">
          <RIcon n="cash" s={26}/>
          <div><b>جهّز {rdMoney(o.total)} ج.م كاش</b><span>افتح الشنطة وعاين العدة الأول، وبعدين ادفع للمندوب</span></div>
        </div>

        <div className="rd-okbtns">
          <button onClick={() => navigate("shop")}>كمّل تسوّق</button>
          <a href={waHelp} target="_blank" rel="noreferrer"><RIcon n="chat" s={17}/> واتساب</a>
        </div>
      </div>
    </div>
  );
}
