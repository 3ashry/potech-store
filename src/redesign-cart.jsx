// ─────────────────────────────────────────────────────────────────────────
// Storefront redesign, phase 4: the cart (full screen on phones, two
// columns on laptops). Opened and closed through App's existing cartOpen
// state and /cart URL handling.
// ─────────────────────────────────────────────────────────────────────────
import { useEffect } from "react";
import { RIcon, rdName, rdPrice, rdMoney, rdImage, RD_RETURN_DAYS } from "./redesign.jsx";

const RD_CART_CSS = `
.rd-cart{position:fixed;inset:0;z-index:120;background:var(--bg);overflow-y:auto;-webkit-overflow-scrolling:touch}
.rd-chdr{position:sticky;top:0;z-index:2;background:var(--o);color:#fff}
.rd-chdr .in{max-width:1080px;margin:0 auto;height:56px;padding:0 10px;display:flex;align-items:center;justify-content:space-between;position:relative}
.rd-chdr h2{position:absolute;left:50%;transform:translateX(-50%);margin:0;font-size:17px;font-weight:800;white-space:nowrap}
.rd-steps{background:#fff;border-bottom:1px solid var(--line)}
.rd-steps .in{max-width:1080px;margin:0 auto;display:flex;align-items:center;gap:8px;padding:10px 14px;font-size:12px;font-weight:800;color:#aaa}
.rd-steps .s{display:flex;align-items:center;gap:5px;white-space:nowrap}
.rd-steps .s i{font-style:normal;width:20px;height:20px;border-radius:50%;border:1.5px solid #ccc;display:flex;align-items:center;justify-content:center;font-size:11px}
.rd-steps .s.on{color:var(--o)}.rd-steps .s.on i{background:var(--o);border-color:var(--o);color:#fff}
.rd-steps .s.done{color:var(--wa)}.rd-steps .s.done i{background:var(--wa);border-color:var(--wa);color:#fff}
.rd-steps .ln{flex:1;height:2px;background:var(--line);border-radius:2px}
.rd-steps .ln.on{background:var(--o)}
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
        <div className="rd-steps">
          <div className="in">
            <span className="s on"><i>1</i>السلة</span><span className="ln on"/>
            <span className="s"><i>2</i>بياناتك</span><span className="ln"/>
            <span className="s"><i>3</i>تأكيد</span>
          </div>
        </div>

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
