"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { logout, AuthUser } from "@/lib/auth";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useCart } from "@/context/CartContext";
import { Heart, ShoppingBag, ClipboardList, AlertCircle, Store, Bell, User } from "lucide-react";
import NotificationBell from "@/app/components/NotificationBell";
import { buyerNotificationApi } from "@/lib/notificationApi";
import BrandLogoCircle from "@/components/BrandLogoCircle";
import { useSiteFeatures } from "@/lib/platformApi";
import CatIcon from "@/app/components/layout/CategoryIcon";
import { useTranslations } from "next-intl";
import ImageSearchModal from "@/app/components/search/ImageSearchModal";
import { OPEN_EVENT as OPEN_PHOTO_SEARCH, usePhotoSearchAvailable } from "@/lib/imageSearch";
// Organic popular products (same card fields as the listing API). No ads here: paid
// placements are only shown where they carry a visible "Sponsored" label.
interface PopularProduct {
  id: number; name: string; slug: string; price: number;
  primary_image_url: string | null;
  effective_price?: number | null;
  original_price?: number | null;
  category?: { id: number; name: string; slug: string } | null;
}
import { useFormat } from "@/lib/i18n/useFormat";
import { LanguageLink, LanguageInlineSelect } from "@/components/i18n/LanguageSwitcher";
import { API_BASE } from '@/lib/constants'
import { useMegaMenu } from '@/lib/gender'
import MegaMenuBody from './MegaMenuBody'

interface ApiCategory {
  id: number; name: string; name_ar: string; slug: string;
  icon: string | null; image: string | null;
}

/* ─── Mega menu data ─────────────────────────────────────────── */
// Labels live in messages: mega.groups.<group> and mega.items.<slug>
type SubGroup = { group: string; items: string[] }
type MegaData = Record<string, SubGroup[]>
const MEGA: MegaData = {
  "fashion-clothing": [
    { group:"clothing", items:["dress","t-shirt","shirt","jeans","denim-jacket","shorts","sweatshirt"] },
    { group:"shoes", items:["high-heels","sneakers","sandals"] },
    { group:"bags", items:["handbag","backpack"] },
    { group:"accessoriesBags", items:["watch","scarf"] },
    { group:"underwear", items:["pyjama-set"] },
    { group:"cosmetics", items:["eau-de-parfum"] },
    { group:"sportsLeisure", items:["sweatshirt","sportswear","tracksuit"] },
  ],
  "electronics-tech": [
    { group:"phones", items:["smartphone","phone-case","charger"] },
    { group:"computing", items:["laptop","tablet","usb-drive"] },
    { group:"audioVideo", items:["earphones","bluetooth-speaker","headphones","tv"] },
    { group:"smartwatches", items:["smartwatch"] },
    { group:"videoGames", items:["gaming-console"] },
  ],
  "home-living": [
    { group:"furniture", items:["sofa","bed-frame","dining-table"] },
    { group:"decoration", items:["candle","rug","wall-art"] },
    { group:"kitchen", items:["crockery-set","storage-box"] },
    { group:"bedding", items:["bed-sheets","curtains"] },
  ],
  "food-grocery": [
    { group:"grocery", items:["olive-oil","dates","honey","canned-goods","harissa"] },
    { group:"beverages", items:["tea","coffee"] },
    { group:"organic", items:["spices","organic-products"] },
  ],
  "beauty-personal-care": [
    { group:"faceCare", items:["moisturiser","serum","face-mask"] },
    { group:"makeup", items:["foundation","lipstick","mascara"] },
    { group:"perfumes", items:["eau-de-parfum"] },
    { group:"hairCare", items:["shampoo","hair-mask","argan-oil"] },
  ],
  "sports-outdoors": [
    { group:"sportswear", items:["sports-t-shirt","tracksuit"] },
    { group:"sportsShoes", items:["running-shoes","football-kit"] },
    { group:"equipment", items:["yoga-mat","weights","bicycle","swimming-gear"] },
  ],
  "arts-crafts": [
    { group:"painting", items:["acrylic-paint","canvas"] },
    { group:"crafts", items:["pottery","handmade-jewelry","embroidery-kit"] },
    { group:"hobbies", items:["knitting-yarn"] },
  ],
  "books-stationery": [
    { group:"books", items:["novel","comic-manga","school-textbook"] },
    { group:"stationery", items:["notebook","pen-set","planner"] },
  ],
  "kids-baby": [
    { group:"toys", items:["plush-toy","educational-game","toy-car"] },
    { group:"baby", items:["baby-clothes","stroller","baby-bottle"] },
  ],
  "automotive": [
    { group:"carAccessories", items:["car-accessory","car-seat-cover","car-perfume"] },
    { group:"motorcycle", items:["motorcycle-gear"] },
  ],
  "health-wellness": [
    { group:"nutrition", items:["vitamins","protein-powder"] },
    { group:"wellness", items:["essential-oil","herbal-tea","medical-device"] },
  ],
};

/* ─── Avatar ─────────────────────────────────────────────────── */
const ACOLORS=[["#fde68a","#92400e"],["#bfdbfe","#1e40af"],["#bbf7d0","#14532d"],["#fecaca","#991b1b"],["#e9d5ff","#4c1d95"],["#fed7aa","#7c2d12"]];
function avatarMeta(name:string){
  const p=name.trim().split(/\s+/);
  const initials=p.length>=2?(p[0][0]+p[1][0]).toUpperCase():name.slice(0,2).toUpperCase();
  let h=0; for(let i=0;i<name.length;i++) h=name.charCodeAt(i)+((h<<5)-h);
  const[bg,fg]=ACOLORS[Math.abs(h)%ACOLORS.length];
  return{initials,bg,fg};
}
function fixGoog(url:string){return url.replace(/=s\d+-?c?$/,"=s200-c");}
function Avatar({user,size=36}:{user:AuthUser;size?:number}){
  const[err,setErr]=useState(false);
  const{initials,bg,fg}=avatarMeta(user.name);
  const src=user.avatar&&!err?fixGoog(user.avatar):null;
  if(src) return <img src={src} alt={user.name} referrerPolicy="no-referrer" onError={()=>setErr(true)} style={{width:size,height:size,borderRadius:"50%",objectFit:"cover",flexShrink:0,border:"2px solid rgba(0,0,0,0.08)"}}/>;
  return <span style={{width:size,height:size,background:bg,color:fg,fontSize:size*0.38,borderRadius:"50%",display:"inline-flex",alignItems:"center",justifyContent:"center",fontWeight:800,flexShrink:0,letterSpacing:"-0.02em"}}>{initials}</span>;
}
function RoleBadge({role}:{role:AuthUser["role"]}){
  const t=useTranslations("common.role");
  const m:Record<string,string>={seller:"bg-amber-100 text-amber-700",client:"bg-blue-100 text-blue-700",admin:"bg-red-100 text-red-700"};
  return <span className={`text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-full ${m[role]??m.client}`}>{t(role in m ? role : "client")}</span>;
}
function AskAIPill({ onClick }: { onClick: () => void }) {
  const t = useTranslations("nav");
  return (
    <button
      onClick={onClick}
      title={t("askAiTitle")}
      style={{
        display: 'flex', alignItems: 'center', gap: 7,
        paddingBlock: 2, paddingInline: '3px 12px', borderRadius: 999,
        background: 'linear-gradient(135deg, #db142e 0%, #9b0f1f 100%)',
        border: '1.5px solid #198f41', cursor: 'pointer',
        fontFamily: 'inherit', fontSize: 13, fontWeight: 700,
        color: '#fff', whiteSpace: 'nowrap', flexShrink: 0,
        transition: 'all 0.2s cubic-bezier(0.34,1.56,0.64,1)',
        boxShadow: '0 2px 10px rgba(219,20,46,0.25)',
      }}
      onMouseEnter={e => { const el = e.currentTarget as HTMLButtonElement; el.style.transform='scale(1.05) translateY(-1px)'; el.style.boxShadow='0 6px 20px rgba(219,20,46,0.4)'; }}
      onMouseLeave={e => { const el = e.currentTarget as HTMLButtonElement; el.style.transform='scale(1) translateY(0)'; el.style.boxShadow='0 2px 10px rgba(219,20,46,0.25)'; }}
    >
      <BrandLogoCircle size={27} alt={t("aiAlt")} style={{ boxShadow:'0 1px 3px rgba(0,0,0,0.25)' }}/>
      {t("askAi")}
    </button>
  );
}

/* ─── Mega Menu ──────────────────────────────────────────────── */
function MegaMenu({categories,visible,onClose}:{categories:ApiCategory[];visible:boolean;onClose:()=>void}){
  const t=useTranslations("mega");
  const[activeSlug,setSlug]=useState("");
  // Admin-managed menu for every category (Femme | Homme columns on gendered ones). Every category shows,
  // unless the admin hides empty ones (show_in_menu); the rail is never left empty.
  // The hardcoded MEGA list is only a fallback when the menu API is unreachable.
  const menu=useMegaMenu();
  const rail=useMemo(()=>{
    // Older API (no has_products): keep every category
    if(!menu||menu.length===0||menu.every(m=>m.has_products===undefined)) return categories;
    // The backend decides (admin setting "hide empty", off by default → every category shows)
    if(menu.some(m=>m.show_in_menu!==undefined)){
      const shown=categories.filter(c=>menu.find(m=>m.slug===c.slug)?.show_in_menu!==false);
      return shown.length>0?shown:categories;
    }
    const withProducts=categories.filter(c=>menu.find(m=>m.slug===c.slug)?.has_products);
    return withProducts.length>0?withProducts:categories;
  },[menu,categories]);
  useEffect(()=>{ if(visible&&rail.length>0&&!rail.some(c=>c.slug===activeSlug)) setSlug(rail[0].slug); },[visible,rail,activeSlug]);
  if(!visible) return null;
  const subs=MEGA[activeSlug]??[];
  const activeCat=categories.find(c=>c.slug===activeSlug);
  // Older API only listed gendered categories: the others keep the hardcoded MEGA columns
  const entry=menu?.find(c=>c.slug===activeSlug&&(c.genders||c.groups));
  return(
    <>
      <div className="mm-back" onClick={onClose} style={{position:"fixed",inset:0,top:132,background:"rgba(0,0,0,0.45)",zIndex:9997}}/>
      <div className="mm-panel" style={{position:"fixed",top:132,insetInline:0,background:"#fff",boxShadow:"0 16px 48px rgba(0,0,0,0.18)",borderTop:"3px solid #dc2626",zIndex:9998,display:"flex",maxHeight:"80vh",overflow:"hidden"}}>
        <style>{`@keyframes megaIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}.mcat:hover{background:#fff5f5!important;color:#dc2626!important}.mcat.on{background:#fef2f2!important;color:#dc2626!important;border-inline-start:3px solid #dc2626!important}.msub:hover{color:#dc2626!important}.mmore:hover{color:#dc2626!important}.mm-close{display:none}@media(max-width:1023.98px){.mm-back{top:0!important}.mm-panel{top:0!important;bottom:0!important;max-height:none!important;height:100vh;height:100dvh;border-top:none!important}.mm-close{display:flex;position:absolute;top:8px;inset-inline-end:10px;width:38px;height:38px;align-items:center;justify-content:center;border:none;background:#f3f4f6;border-radius:50%;cursor:pointer;color:#374151;z-index:2}.mm-rail{width:118px!important}.mcat{padding:10px 8px!important;gap:6px!important;font-size:12px!important}.mcat>span:first-child{width:26px!important;height:26px!important}.mcat>svg{display:none!important}.mcat>span:nth-child(2){white-space:normal!important;overflow:visible!important;text-overflow:clip!important;line-height:1.2}.mm-body{padding:56px 16px 28px!important}.mm-grid{grid-template-columns:1fr!important;gap:18px!important}}`}</style>
        <button className="mm-close" onClick={onClose} aria-label={t("close")}><svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
        <div className="mm-rail" style={{width:220,flexShrink:0,background:"#fafafa",borderInlineEnd:"1px solid #f3f4f6",overflowY:"auto",padding:"8px 0"}}>
          {rail.map(cat=>(
            <button key={cat.slug} onMouseEnter={()=>setSlug(cat.slug)} onClick={()=>setSlug(cat.slug)}
              className={`mcat ${activeSlug===cat.slug?"on":""}`}
              style={{width:"100%",display:"flex",alignItems:"center",gap:10,padding:"11px 16px",textAlign:"start",background:"transparent",border:"none",borderInlineStart:"3px solid transparent",cursor:"pointer",fontSize:13,fontWeight:activeSlug===cat.slug?700:500,color:activeSlug===cat.slug?"#dc2626":"#374151"}}>
              <span style={{width:32,height:32,borderRadius:8,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",background:"rgba(220,38,38,0.08)",color:"#dc2626"}}>
                <CatIcon slug={cat.slug} name={cat.name}/>
              </span>
              <span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",flex:1}}>{cat.name}</span>
              <svg className="rtl-flip" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" style={{flexShrink:0,opacity:0.35}}><path d="M9 18l6-6-6-6"/></svg>
            </button>
          ))}
        </div>
        <div className="mm-body" style={{flex:1,minWidth:0,overflowY:"auto",padding:"24px 32px 32px"}}>
          {entry?(
            <MegaMenuBody key={entry.slug} cat={entry} catName={activeCat?.name ?? ""} onClose={onClose}/>
          ):subs.length===0?(
            <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",height:"100%",gap:14,color:"#9ca3af",minHeight:200}}>
              <p style={{fontSize:14,fontWeight:600}}>{t("explore",{name:activeCat?.name ?? ""})}</p>
              <Link href={`/category/${activeSlug}`} onClick={onClose} style={{fontSize:13,fontWeight:700,color:"#dc2626",textDecoration:"none",padding:"8px 20px",border:"1.5px solid #dc2626",borderRadius:999}}>{t("viewAllProducts")}</Link>
            </div>
          ):(
            <>
              <Link href={`/category/${activeSlug}`} onClick={onClose} style={{display:"inline-flex",alignItems:"center",gap:6,fontSize:13,fontWeight:700,color:"#db142e",textDecoration:"none",marginBottom:18}}>
                {t("seeAllIn",{name:activeCat?.name ?? ""})}
                <svg className="rtl-flip" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
              </Link>
              <div className="mm-grid" style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(170px,1fr))",gap:"24px 20px"}}>
                {subs.map(g=>(
                  <div key={g.group}>
                    <Link href={`/category/${activeSlug}`} onClick={onClose} style={{display:"block",fontSize:11,fontWeight:800,color:"#dc2626",textDecoration:"none",textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:10,paddingBottom:6,borderBottom:"1.5px solid #fee2e2"}}>{t(`groups.${g.group}`)}</Link>
                    <ul style={{listStyle:"none",margin:0,padding:0,display:"flex",flexDirection:"column",gap:5}}>
                      {g.items.map(slug=>(
                        <li key={slug}><Link href={`/category/${activeSlug}?sub=${slug}`} onClick={onClose} className="msub" style={{fontSize:13,color:"#4b5563",textDecoration:"none",fontWeight:400,display:"block",lineHeight:1.5,transition:"color 0.12s"}}>{t(`items.${slug}`)}</Link></li>
                      ))}
                    </ul>
                    <Link href={`/category/${activeSlug}`} onClick={onClose} className="mmore" style={{display:"inline-flex",alignItems:"center",gap:3,fontSize:11,fontWeight:700,color:"#9ca3af",textDecoration:"none",marginTop:8,textTransform:"uppercase",letterSpacing:"0.05em",borderBottom:"1px dashed #d1d5db",paddingBottom:1,transition:"color 0.12s"}}>
                      {t("viewMore")} <svg className="rtl-flip" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
                    </Link>
                  </div>
                ))}
              </div>
              <div style={{marginTop:20,paddingTop:16,borderTop:"1px solid #f3f4f6"}}>
                <Link href={`/category/${activeSlug}`} onClick={onClose} style={{display:"inline-flex",alignItems:"center",gap:6,fontSize:12,fontWeight:700,color:"#dc2626",textDecoration:"none",padding:"7px 16px",background:"#fff5f5",borderRadius:999,border:"1.5px solid #fecaca"}}>
                  {t("viewAllIn",{name:activeCat?.name ?? ""})}
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   SEARCH DROPDOWN — Trendyol-style
   Shows when the search input is focused and query is empty.
   Two sections:
     1. Trending Searches  — category pills
     2. Popular Products   — most-viewed products (organic, never ads)
══════════════════════════════════════════════════════════════ */
function SearchDropdown({
  visible,
  categories,
  onCategoryClick,
  onProductClick,
}: {
  visible:         boolean;
  categories:      ApiCategory[];
  onCategoryClick: (slug: string) => void;
  onProductClick:  () => void;
}) {
  const t   = useTranslations("nav");
  const tc  = useTranslations("common");
  const fmt = useFormat();
  const [products, setProducts]     = useState<PopularProduct[]>([]);
  const [loadingP, setLoadingP]     = useState(true);
  const [imgErrors, setImgErrors]   = useState<Record<number, boolean>>({});

  // Load the most-viewed products once on mount
  useEffect(() => {
    fetch(`${API_BASE}/products?sort=views&per_page=4`, { headers: { Accept: "application/json" } })
      .then(r => (r.ok ? r.json() : null))
      .then(res => setProducts(res?.data?.data ?? []))
      .catch(() => {})
      .finally(() => setLoadingP(false));
  }, []);

  if (!visible) return null;

  // Show max 8 category pills
  const trendingCats = categories.slice(0, 8);

  return (
    <>
      {/* Backdrop — transparent, just closes on click outside */}
      <div
        style={{ position: "fixed", inset: 0, zIndex: 9994 }}
        onClick={onProductClick} // reuse close handler
      />

      <div style={{
        position:     "absolute",
        top:          "calc(100% + 8px)",
        insetInline:  0,
        background:   "#fff",
        borderRadius: 16,
        boxShadow:    "0 20px 60px rgba(0,0,0,0.14), 0 4px 16px rgba(0,0,0,0.06)",
        border:       "1.5px solid #f1f5f9",
        zIndex:       9995,
        overflow:     "hidden",
        animation:    "sdropIn 0.2s cubic-bezier(0.34,1.2,0.64,1) both",
      }}>

        {/* ── Section 1: Trending Searches ── */}
        <div style={{ padding: "18px 20px 14px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <svg width="14" height="14" fill="none" stroke="#db142e" strokeWidth="2.2" viewBox="0 0 24 24">
              <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/>
              <polyline points="17 6 23 6 23 12"/>
            </svg>
            <span style={{ fontSize: 11, fontWeight: 800, color: "#0f172a", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              {t("trendingSearches")}
            </span>
          </div>

          {/* Category pills */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {trendingCats.map((cat) => (
              <button
                key={cat.slug}
                onMouseDown={(e) => { e.preventDefault(); onCategoryClick(cat.slug); }}
                style={{
                  display:      "inline-flex",
                  alignItems:   "center",
                  gap:          6,
                  paddingBlock: 6,
                  paddingInline:"9px 13px",
                  borderRadius: 999,
                  border:       "1.5px solid #f1f5f9",
                  background:   "#f8fafc",
                  cursor:       "pointer",
                  fontFamily:   "inherit",
                  fontSize:     12,
                  fontWeight:   600,
                  color:        "#374151",
                  transition:   "all 0.15s",
                  whiteSpace:   "nowrap",
                }}
                onMouseEnter={e => {
                  const el = e.currentTarget;
                  el.style.background    = "#fef2f2";
                  el.style.borderColor   = "#fecaca";
                  el.style.color         = "#dc2626";
                }}
                onMouseLeave={e => {
                  const el = e.currentTarget;
                  el.style.background    = "#f8fafc";
                  el.style.borderColor   = "#f1f5f9";
                  el.style.color         = "#374151";
                }}
              >
                <span style={{
                  width: 22, height: 22, borderRadius: 7,
                  background: "rgba(219,20,46,0.08)",
                  color: "#dc2626",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  flexShrink: 0,
                }}>
                  <CatIcon slug={cat.slug} name={cat.name}/>
                </span>
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: "#f8fafc", margin: "0 20px" }}/>

        {/* ── Section 2: Popular Products ── */}
        <div style={{ padding: "14px 20px 18px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <svg width="14" height="14" fill="none" stroke="#db142e" strokeWidth="2.2" viewBox="0 0 24 24">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
              </svg>
              <span style={{ fontSize: 11, fontWeight: 800, color: "#0f172a", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                {t("popularProducts")}
              </span>
            </div>
            <Link
              href="/shop"
              onMouseDown={e => e.preventDefault()}
              onClick={onProductClick}
              style={{ fontSize: 11, fontWeight: 700, color: "#dc2626", textDecoration: "none", display: "flex", alignItems: "center", gap: 3 }}
            >
              {tc("viewAll")}
              <svg className="rtl-flip" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
            </Link>
          </div>

          {/* Product mini-cards */}
          {loadingP ? (
            <div className="sd-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
              {[0,1,2,3].map(i => (
                <div key={i} style={{ borderRadius: 12, overflow: "hidden", border: "1px solid #f1f5f9" }}>
                  <div style={{ aspectRatio: "1/1", background: "linear-gradient(90deg,#f1f5f9 25%,#e8edf5 50%,#f1f5f9 75%)", backgroundSize: "200% 100%", animation: "sdShimmer 1.4s infinite" }}/>
                  <div style={{ padding: "8px 10px 10px" }}>
                    <div style={{ height: 8, width: "55%", background: "#f1f5f9", borderRadius: 4, marginBottom: 5, animation: "sdShimmer 1.4s infinite" }}/>
                    <div style={{ height: 11, background: "#f1f5f9", borderRadius: 4, marginBottom: 5, animation: "sdShimmer 1.4s infinite" }}/>
                    <div style={{ height: 13, width: "45%", background: "#f1f5f9", borderRadius: 4, animation: "sdShimmer 1.4s infinite" }}/>
                  </div>
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <p style={{ fontSize: 12, color: "#94a3b8", textAlign: "center", padding: "12px 0" }}>{t("noTrending")}</p>
          ) : (
            <div className="sd-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
              {products.slice(0, 4).map((product, i) => {
                const imgUrl = imgErrors[product.id] ? null : product.primary_image_url;
                return (
                  <Link
                    key={product.id}
                    href={`/products/${product.slug}`}
                    onMouseDown={e => e.preventDefault()}
                    onClick={onProductClick}
                    style={{
                      textDecoration: "none",
                      color:          "inherit",
                      display:        "block",
                      borderRadius:   12,
                      overflow:       "hidden",
                      border:         "1.5px solid #f1f5f9",
                      transition:     "all 0.18s",
                      animation:      `sdFadeUp 0.25s ease ${i * 0.05}s both`,
                    }}
                    onMouseEnter={e => {
                      const el = e.currentTarget as HTMLElement;
                      el.style.borderColor = "#fecaca";
                      el.style.boxShadow   = "0 8px 24px rgba(219,20,46,0.10)";
                      el.style.transform   = "translateY(-2px)";
                    }}
                    onMouseLeave={e => {
                      const el = e.currentTarget as HTMLElement;
                      el.style.borderColor = "#f1f5f9";
                      el.style.boxShadow   = "none";
                      el.style.transform   = "none";
                    }}
                  >
                    {/* Image */}
                    <div style={{ aspectRatio: "1/1", background: "#f8fafc", overflow: "hidden", position: "relative" }}>
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={product.name}
                          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          onError={() => setImgErrors(prev => ({ ...prev, [product.id]: true }))}
                        />
                      ) : (
                        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28 }}>🔥</div>
                      )}
                      {/* HOT badge */}
                      <span style={{
                        position:     "absolute", top: 6, insetInlineStart: 6,
                        background:   "linear-gradient(135deg,#db142e,#ff4757)",
                        color:        "#fff", fontSize: 7, fontWeight: 800,
                        padding:      "2px 6px", borderRadius: 999,
                        letterSpacing:"0.06em", textTransform: "uppercase",
                      }}>
                        {t("hotBadge")}
                      </span>
                    </div>

                    {/* Info */}
                    <div style={{ padding: "8px 10px 10px", background: "#fff" }}>
                      {product.category?.name && (
                        <p style={{ fontSize: 8, fontWeight: 800, color: "#dc2626", textTransform: "uppercase", letterSpacing: "0.07em", margin: "0 0 3px" }}>
                          {product.category.name}
                        </p>
                      )}
                      <p style={{
                        fontSize: 11, fontWeight: 700, color: "#111",
                        margin: "0 0 5px", lineHeight: 1.3,
                        display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
                      }}>
                        {/* Bold the matching prefix like Trendyol does */}
                        {product.name}
                      </p>
                      {/* Price — shows discounted price + strikethrough original when promotion active */}
                      {(() => {
                        const original  = Number(product.original_price ?? product.price)
                        const effective = product.effective_price != null
                          ? Number(product.effective_price)
                          : original
                        const hasDiscount = effective < original - 0.001
                        return (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                            <p style={{ fontSize: 13, fontWeight: 900, color: "#db142e", margin: 0, letterSpacing: "-0.01em" }}>
                              {fmt.price(effective, { bare: true })} <span style={{ fontSize: 10, fontWeight: 700 }}>{fmt.currency}</span>
                            </p>
                            {hasDiscount && (
                              <span style={{ fontSize: 10, color: "#9ca3af", textDecoration: "line-through", fontWeight: 500 }}>
                                {fmt.price(original)}
                              </span>
                            )}
                          </div>
                        )
                      })()}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes sdropIn  { from { opacity:0; transform:translateY(-6px) scale(0.98); } to { opacity:1; transform:none; } }
        @keyframes sdShimmer{ 0%{background-position:200% 0} 100%{background-position:-200% 0} }
        @keyframes sdFadeUp { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:none} }
      `}</style>
    </>
  );
}

/* ── SEARCH WITH SUGGESTIONS (Trendyol-style) ────────────────────────────── */

type SuggestionItem =
  | { type: "query";    text: string }
  | { type: "category"; text: string; slug: string }
  | { type: "seller";   text: string; initial: string; id: number; avatar: string | null };

function SearchSuggestionsDropdown({
  visible,
  query,
  items,
  onSelectQuery,
  onSelectCategory,
  onSelectSeller,
}: {
  visible:          boolean;
  query:            string;
  items:            SuggestionItem[];
  onSelectQuery:    (s: string) => void;
  onSelectCategory: (slug: string) => void;
  onSelectSeller:   (id: number) => void;
}) {
  const t = useTranslations("nav");
  if (!visible || items.length === 0) return null;

  // Bold the matched prefix inside the suggestion text
  function HighlightMatch({ text }: { text: string }) {
    const lower     = text.toLowerCase();
    const qLower    = query.toLowerCase();
    const matchIdx  = lower.indexOf(qLower);
    if (matchIdx === -1 || query.length === 0) {
      return <span style={{ fontSize: 13, color: "#374151" }}>{text}</span>;
    }
    return (
      <span style={{ fontSize: 13, color: "#374151" }}>
        {text.slice(0, matchIdx)}
        <strong style={{ color: "#0f172a", fontWeight: 700 }}>{text.slice(matchIdx, matchIdx + query.length)}</strong>
        {text.slice(matchIdx + query.length)}
      </span>
    );
  }

  return (
    <div style={{
      position:   "absolute",
      top:        "calc(100% + 0px)",
      insetInline: 0,
      background: "#fff",
      borderRadius: "0 0 14px 14px",
      boxShadow:  "0 16px 40px rgba(0,0,0,0.13)",
      border:     "2px solid #dc2626",
      borderTop:  "1px solid #f1f5f9",
      zIndex:     9995,
      overflow:   "hidden",
      animation:  "sdropIn 0.15s ease both",
    }}>
      {items.map((item, i) => {
        const isLast = i === items.length - 1;

        if (item.type === "category") {
          return (
            <button
              key={`cat-${item.slug}`}
              onMouseDown={e => { e.preventDefault(); onSelectCategory(item.slug); }}
              style={{
                display:      "flex",
                alignItems:   "center",
                justifyContent:"space-between",
                gap:          10,
                width:        "100%",
                background:   "none",
                border:       "none",
                borderBottom: isLast ? "none" : "1px solid #f8fafc",
                padding:      "11px 18px",
                cursor:       "pointer",
                textAlign:    "start",
                fontFamily:   "inherit",
              }}
              onMouseEnter={e => (e.currentTarget.style.background = "#fef2f2")}
              onMouseLeave={e => (e.currentTarget.style.background = "none")}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                {/* Category icon box */}
                <span style={{
                  width: 28, height: 28, borderRadius: 8, flexShrink: 0,
                  background: "rgba(219,20,46,0.07)", color: "#dc2626",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <rect x="2" y="7" width="20" height="14" rx="2"/>
                    <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>
                  </svg>
                </span>
                <HighlightMatch text={item.text}/>
              </div>
              <span style={{ fontSize: 11, fontWeight: 600, color: "#94a3b8", flexShrink: 0 }}>{t("suggestionCategory")}</span>
            </button>
          );
        }

        if (item.type === "seller") {
          return (
            <button
              key={`seller-${i}`}
              onMouseDown={e => { e.preventDefault(); onSelectSeller(item.id); }}
              style={{
                display:      "flex",
                alignItems:   "center",
                justifyContent:"space-between",
                gap:          10,
                width:        "100%",
                background:   "none",
                border:       "none",
                borderBottom: isLast ? "none" : "1px solid #f8fafc",
                padding:      "11px 18px",
                cursor:       "pointer",
                textAlign:    "start",
                fontFamily:   "inherit",
              }}
              onMouseEnter={e => (e.currentTarget.style.background = "#fef2f2")}
              onMouseLeave={e => (e.currentTarget.style.background = "none")}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                {/* Seller avatar circle */}
                <span style={{
                  width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                  background: "#0f172a", color: "#fff", overflow: "hidden",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 11, fontWeight: 800,
                }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- shop logo from the API */}
                  {item.avatar ? <img src={item.avatar} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }}/> : item.initial}
                </span>
                <HighlightMatch text={item.text}/>
              </div>
              <span style={{ fontSize: 11, fontWeight: 600, color: "#94a3b8", flexShrink: 0 }}>{t("suggestionSeller")}</span>
            </button>
          );
        }

        // Default: query suggestion
        return (
          <button
            key={`q-${i}`}
            onMouseDown={e => { e.preventDefault(); onSelectQuery(item.text); }}
            style={{
              display:      "flex",
              alignItems:   "center",
              gap:          12,
              width:        "100%",
              background:   "none",
              border:       "none",
              borderBottom: isLast ? "none" : "1px solid #f8fafc",
              padding:      "11px 18px",
              cursor:       "pointer",
              textAlign:    "start",
              fontFamily:   "inherit",
            }}
            onMouseEnter={e => (e.currentTarget.style.background = "#fef2f2")}
            onMouseLeave={e => (e.currentTarget.style.background = "none")}
          >
            <svg width="14" height="14" fill="none" stroke="#c4c4c4" strokeWidth="2" viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
            </svg>
            <HighlightMatch text={item.text}/>
          </button>
        );
      })}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   NAVBAR
══════════════════════════════════════════════════════════════ */
const NAV_LINKS = [
  {key:"shop",href:"/shop"},
  {key:"brand",href:"/brand"},
  {key:"deals",href:"/deals"},
] as const;

export default function Navbar() {
  const router = useRouter();
  const t   = useTranslations("nav");
  const ti  = useTranslations("imageSearch");
  // WearTounsi is hidden until the admin switches it on
  const wearTounsi = useSiteFeatures()?.wear_tounsi ?? false;
  const showLink = (href: string) => href !== "/brand" || wearTounsi;
  const fmt = useFormat();
  const [menuOpen,   setMenuOpen]   = useState(false);
  const [dropOpen,   setDropOpen]   = useState(false);
  // live: badge, "Ma boutique" and seller menu follow role changes without a re-login
  const user = useAuthUser();
  const [scrolled,   setScrolled]   = useState(false);
  const [megaOpen,   setMegaOpen]   = useState(false);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [catsLoaded, setCatsLoaded] = useState(false);

  // Search state
  const [searchQuery,    setSearchQuery]    = useState("");
  // Photo search: the chosen photo opens the crop dialog; the button greys out while the AI service is down
  const [photoFile,      setPhotoFile]      = useState<File | null>(null);
  const [camNotice,      setCamNotice]      = useState(false);
  const [photoAvailable, recheckPhoto]      = usePhotoSearchAvailable();
  const [searchFocused,  setSearchFocused]  = useState(false);
  const [suggItems,      setSuggItems]      = useState<SuggestionItem[]>([]);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const debounceRef   = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dropRef = useRef<HTMLDivElement>(null);
  const { count, favorites, openDrawer } = useCart();
  const favCount = favorites.length;
  const loggedIn = !!user;
  const isSeller = user?.role === "seller";

  // Show the Trendyol-style dropdown when focused AND query is empty
  const showTrendingDropdown = searchFocused && searchQuery.trim() === "";
  // Show suggestions dropdown when focused AND query has text AND suggestions exist
  const showSuggestionsDropdown = searchFocused && searchQuery.trim().length >= 2 && suggItems.length > 0;

  useEffect(()=>{
    fetch(`${API_BASE}/categories`,{headers:{Accept:"application/json"}})
      .then(r=>r.json()).then(j=>setCategories(j.data??[])).catch(()=>{})
      .finally(()=>setCatsLoaded(true));
  },[]);
  useEffect(()=>{
    const h=()=>setScrolled(window.scrollY>4);
    window.addEventListener("scroll",h,{passive:true});
    return()=>window.removeEventListener("scroll",h);
  },[]);

  // ── Phones / tablets (< 1024px): compact sticky header ──────────────────────────
  // The announcement bar scrolls away (the header sticks with its top edge that far above the
  // screen); the logo row + search hide on scroll down and come back on scroll up (and always
  // while a menu, the search or a dropdown is open). Desktop (>= 1024px) never hides: unchanged.
  // --nav-h on <html> = the height of the header part currently stuck under the top edge (0 while
  // hidden): every sticky bar / sidebar below the header offsets itself with it.
  // Bottom nav "Categories" tab (phones / tablets): open the categories menu of this page's header
  useEffect(()=>{
    const open=(e:Event)=>{ e.preventDefault(); setMenuOpen(false); setDropOpen(false); setSearchFocused(false); setMegaOpen(true); };
    window.addEventListener("ct:open-categories",open);
    return()=>window.removeEventListener("ct:open-categories",open);
  },[]);
  const headerRef = useRef<HTMLElement>(null);
  const [scrollHidden, setScrollHidden] = useState(false);
  const keepVisible = menuOpen || megaOpen || searchFocused || dropOpen;
  const hiddenBar   = scrollHidden && !keepVisible;
  const keepRef     = useRef(false);
  const hiddenRef   = useRef(false);
  useEffect(()=>{ keepRef.current = keepVisible; hiddenRef.current = hiddenBar; });
  useEffect(()=>{
    const mq = window.matchMedia("(max-width:1023.98px)");
    let last = window.scrollY, raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = Math.max(0, window.scrollY);
        if (!mq.matches || keepRef.current || y < 80) { setScrollHidden(false); last = y; return; }
        const dy = y - last;
        if (dy > 10)       { setScrollHidden(true);  last = y; }
        else if (dy < -10) { setScrollHidden(false); last = y; }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); if (raf) cancelAnimationFrame(raf); };
  },[]);
  useEffect(()=>{
    const el = headerRef.current;
    if (!el) return;
    const root = document.documentElement;
    const mq = window.matchMedia("(max-width:1023.98px)");
    const apply = () => {
      const ann  = el.querySelector<HTMLElement>(".nb-ann");
      const annH = mq.matches && ann ? Math.round(ann.getBoundingClientRect().height) : 0;
      el.style.setProperty("--nb-ann-h", `${annH}px`);
      const full = Math.round(el.getBoundingClientRect().height);
      root.style.setProperty("--nav-h", `${mq.matches && hiddenRef.current ? 0 : Math.max(0, full - annH)}px`);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    mq.addEventListener("change", apply);
    return () => { ro.disconnect(); mq.removeEventListener("change", apply); root.style.removeProperty("--nav-h"); };
  },[hiddenBar]);
  useEffect(()=>{
    const h=(e:MouseEvent)=>{ if(dropRef.current&&!dropRef.current.contains(e.target as Node)) setDropOpen(false); };
    document.addEventListener("mousedown",h);
    return()=>document.removeEventListener("mousedown",h);
  },[]);

  // Close search dropdown when clicking outside the search wrapper
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  // Fetch autocomplete suggestions when query changes — builds rich SuggestionItem list
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) { setSuggItems([]); return; }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `${API_BASE}/search/suggestions?q=${encodeURIComponent(q)}&limit=10`,
          { headers: { Accept: "application/json" } }
        );
        if (!res.ok) return;
        const data  = await res.json();
        const words: string[] = data.suggestions ?? [];
        const qLow  = q.toLowerCase();

        // Build items list — Trendyol style: shops, categories, then queries
        const items: SuggestionItem[] = [];

        // 0. Shops whose name matches what is typed ("dar el", "techzone")
        ((data.shops ?? []) as { id: number; name: string; avatar: string | null }[]).slice(0, 2).forEach(s => {
          items.push({ type: "seller", text: s.name, id: s.id, avatar: s.avatar, initial: s.name.trim().charAt(0).toUpperCase() });
        });

        // 1. Matching categories (from already-loaded categories state)
        const matchingCats = categories.filter(c =>
          c.name.toLowerCase().includes(qLow)
        ).slice(0, 2);

        matchingCats.forEach(cat => {
          items.push({ type: "category", text: cat.name, slug: cat.slug });
        });

        // 2. Query suggestions from vocabulary (plain text rows)
        // Filter out any that already appeared as category names
        const catNames = new Set(matchingCats.map(c => c.name.toLowerCase()));
        words
          .filter(w => !catNames.has(w.toLowerCase()))
          .forEach(w => items.push({ type: "query", text: w }));

        setSuggItems(items.slice(0, 10));
      } catch { setSuggItems([]); }
    }, 280);
  }, [searchQuery, categories]);

  const closeAll = () => { setMegaOpen(false); setDropOpen(false); setMenuOpen(false); setSearchFocused(false); };
  const handleLogout = async () => { closeAll(); await logout(); router.push("/auth/login"); };
  const handleCart   = () => { closeAll(); openDrawer(); };
  const handleSupport = () => { closeAll(); window.dispatchEvent(new Event("open-support-chat")); };

  const handleTextSearch = useCallback(() => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearchFocused(false);
    setSuggItems([]);
    closeAll();
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }, [searchQuery, router]);

  const handleSearchKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleTextSearch();
    if (e.key === "Escape") setSearchFocused(false);
  }, [handleTextSearch]);

  const handleSelectSuggestion = useCallback((s: string) => {
    setSearchQuery(s);
    setSuggItems([]);
    setSearchFocused(false);
    router.push(`/search?q=${encodeURIComponent(s)}`);
  }, [router]);

  const handleSelectSuggestionCategory = useCallback((slug: string) => {
    setSuggItems([]);
    setSearchFocused(false);
    router.push(`/category/${slug}`);
  }, [router]);

  const handleCategoryClick = useCallback((slug: string) => {
    setSearchFocused(false);
    router.push(`/category/${slug}`);
  }, [router]);

  const handleCameraClick = useCallback(async () => {
    closeAll();
    // Down a moment ago: ask again (it may be back), otherwise say so instead of opening the picker
    if (photoAvailable === false && !(await recheckPhoto())) {
      setCamNotice(true);
      setTimeout(() => setCamNotice(false), 3500);
      return;
    }
    imageInputRef.current?.click();
  }, [photoAvailable, recheckPhoto]);

  // "New photo search" on the results page
  useEffect(() => {
    const open = () => { handleCameraClick(); };
    window.addEventListener(OPEN_PHOTO_SEARCH, open);
    return () => window.removeEventListener(OPEN_PHOTO_SEARCH, open);
  }, [handleCameraClick]);

  const handleImageSelected = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setPhotoFile(file);
    e.target.value = "";
  }, []);

  const closePhoto = useCallback(() => { setPhotoFile(null); recheckPhoto(); }, [recheckPhoto]);
  const camOff = photoAvailable === false;
  const camLabel = camOff ? ti("unavailableShort") : ti("camera");

  return (
    <>
      <MegaMenu categories={categories} visible={megaOpen} onClose={()=>setMegaOpen(false)}/>

      {/* image/*: phones offer the camera or the gallery */}
      <input ref={imageInputRef} type="file" accept="image/*" style={{ display:"none" }} onChange={handleImageSelected}/>
      {photoFile && <ImageSearchModal file={photoFile} onClose={closePhoto} onPickAnother={() => imageInputRef.current?.click()}/>}
      {camNotice && <div className="cam-notice" role="status">{ti("unavailable")}</div>}

      <header ref={headerRef} className="nb-header" data-nb-hidden={hiddenBar ? "1" : "0"} style={{
        position:"sticky", top:"calc(-1 * var(--nb-ann-h, 0px))", zIndex:50,
        width:"100%", background:"#fff",
        boxShadow: hiddenBar ? "none" : scrolled ? "0 2px 20px rgba(0,0,0,0.10)" : "0 1px 0 #f1f5f9",
        transform: hiddenBar ? "translateY(-100%)" : "none",
        transition:"box-shadow 0.2s ease, transform 0.22s ease",
      }}>

        {/* ── ROW 1: Announcement bar ── */}
        <div className="nb-ann" style={{background:"#09090b",color:"#fff",fontSize:11,padding:"7px 0",letterSpacing:"0.1em",textTransform:"uppercase",fontWeight:500}}>
          <div className="nb-ann-in" style={{maxWidth:1400,margin:"0 auto",padding:"0 24px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
            {/* One line, also on mobile */}
            <span className="nb-ann-text">{t("announcement")}<span className="nb-hide-sm">{t("announcementTail")}</span></span>
            <button className="nb-ann-help" onClick={handleSupport} style={{display:"flex",alignItems:"center",gap:5,background:"transparent",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.8)",fontSize:11,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",fontFamily:"inherit",padding:0,transition:"color 0.15s"}}
              onMouseEnter={e=>(e.currentTarget.style.color="#fff")}
              onMouseLeave={e=>(e.currentTarget.style.color="rgba(255,255,255,0.8)")}>
              <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17" strokeWidth="2.5" strokeLinecap="round"/></svg>
              <span className="nb-help-label">{t("helpSupport")}</span>
            </button>
          </div>
        </div>

        {/* ── ROW 2: Utility bar ── */}
        <div className="nb-util" style={{borderBottom:"1px solid #f1f5f9",background:"#fff"}}>
          <div style={{maxWidth:1400,margin:"0 auto",padding:"0 24px",height:34,display:"flex",alignItems:"center",justifyContent:"flex-end",gap:2}}>
            <style>{`
              .nu{display:flex;align-items:center;gap:5px;padding:3px 9px;border-radius:6px;text-decoration:none;font-size:12px;font-weight:600;color:#52525b;transition:color .14s,background .14s;white-space:nowrap;position:relative;border:none;background:transparent;cursor:pointer;font-family:inherit}
              .nu:hover{color:#dc2626;background:rgba(220,38,38,0.06)}
              .nu-bdg{position:absolute;top:-2px;inset-inline-end:1px;background:#dc2626;color:#fff;font-size:9px;font-weight:900;border-radius:999px;min-width:15px;height:15px;display:flex;align-items:center;justify-content:center;padding:0 3px;border:1.5px solid #fff}
              .nu-sep{width:1px;height:13px;background:#e5e7eb;flex-shrink:0;margin:0 2px}
              .dd-item{display:flex;align-items:center;gap:10px;padding:10px 16px;font-size:13px;font-weight:600;color:#374151;text-decoration:none;transition:background .12s,color .12s;border:none;background:transparent;cursor:pointer;width:100%;font-family:inherit}
              .dd-item:hover{background:#fafafa;color:#dc2626}
              .dd-item.danger{color:#dc2626}
              .dd-item.danger:hover{background:#fff5f5}
              .search-camera-btn:hover { background: rgba(220,38,38,0.08) !important; color: #dc2626 !important; }
              .search-camera-btn:active { transform: scale(0.92); }
            `}</style>
            <LanguageLink className="nu"/>
            <span className="nu-sep"/>
            <Link href="/orders"         onClick={closeAll} className="nu"><ClipboardList size={13}/>{t("myOrders")}</Link>
            <span className="nu-sep"/>
            <Link href="/complaints"     onClick={closeAll} className="nu"><AlertCircle size={13}/>{t("myComplaints")}</Link>
            <span className="nu-sep"/>
            <Link href="/complaints/new" onClick={closeAll} className="nu" style={{color:"#dc2626"}}><AlertCircle size={13}/>{t("helpComplaint")}</Link>
            <span className="nu-sep"/>
            <Link href="/favorites"      onClick={closeAll} className="nu" style={{position:"relative"}}>
              <Heart size={13}/>{t("favorites")}
              {favCount>0&&<span className="nu-bdg">{favCount>9?"9+":favCount}</span>}
            </Link>
            <span className="nu-sep"/>
            <button onClick={handleCart} className="nu" style={{position:"relative"}}>
              <ShoppingBag size={13}/>{t("cart")}
              {count>0&&<span className="nu-bdg">{count>99?"99+":count}</span>}
            </button>
            <span className="nu-sep"/>
            {/* Buyer bell, for every signed-in user (sellers buy too): orders, payments,
                complaints, reviews, promotions, account. Seller rows stay in the dashboard bell. */}
            {loggedIn&&(
              <>
                <NotificationBell api={buyerNotificationApi} dark={false} onNavigate={router.push} variant="link" viewAllHref="/notifications"/>
                <span className="nu-sep"/>
              </>
            )}
            {!loggedIn?(
              <>
                <Link href="/auth/login"    onClick={closeAll} className="nu"><UserIcon/>{t("login")}</Link>
                <Link href="/auth/register" onClick={closeAll} className="nu" style={{background:"#dc2626",color:"#fff",borderRadius:6,padding:"3px 12px"}}
                  onMouseEnter={e=>{(e.currentTarget as HTMLElement).style.background="#b91c1c"}}
                  onMouseLeave={e=>{(e.currentTarget as HTMLElement).style.background="#dc2626"}}>{t("register")}</Link>
              </>
            ):(
              <div style={{position:"relative"}} ref={dropRef}>
                <button onClick={()=>{setDropOpen(o=>!o);setMegaOpen(false);}} className="nu" style={{gap:7}}>
                  <Avatar user={user!} size={22}/>
                  <span style={{maxWidth:90,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{user!.name}</span>
                  <RoleBadge role={user!.role}/>
                  <svg width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" style={{transform:dropOpen?"rotate(180deg)":"none",transition:"transform 0.2s",flexShrink:0}}><path d="M6 9l6 6 6-6"/></svg>
                </button>
                {dropOpen&&(
                  <div style={{position:"fixed",top:100,insetInlineEnd:24,width:220,background:"#fff",border:"1px solid #f1f5f9",borderRadius:16,boxShadow:"0 20px 60px rgba(0,0,0,0.14)",zIndex:9999,overflow:"hidden"}}>
                    <div style={{padding:"13px 16px",borderBottom:"1px solid #f1f5f9",display:"flex",alignItems:"center",gap:10}}>
                      <Avatar user={user!} size={40}/>
                      <div style={{minWidth:0}}>
                        <p style={{fontSize:13,fontWeight:800,color:"#111",margin:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{user!.name}</p>
                        <p style={{fontSize:11,color:"#94a3b8",margin:"2px 0 0",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{user!.email}</p>
                      </div>
                    </div>
                    <Link href="/profile"    onClick={()=>setDropOpen(false)} className="dd-item"><UserIcon/>{t("myProfile")}</Link>
                    <Link href="/orders"     onClick={()=>setDropOpen(false)} className="dd-item"><OrdersIcon/>{t("myOrders")}</Link>
                    <Link href="/complaints" onClick={()=>setDropOpen(false)} className="dd-item"><AlertCircle size={15}/>{t("myComplaints")}</Link>
                    <Link href="/favorites"  onClick={()=>setDropOpen(false)} className="dd-item"><HeartIcon/>{t("favorites")}</Link>
                    {isSeller&&<Link href="/seller" onClick={()=>setDropOpen(false)} className="dd-item"><DashboardIcon/>{t("myStore")}</Link>}
                    <div style={{height:1,background:"#f1f5f9",margin:"4px 0"}}/>
                    <button onClick={handleLogout} className="dd-item danger"><LogoutIcon/>{t("logout")}</button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── ROW 3: Logo | Search | Nav ── */}
        <nav style={{background:"#fff"}}>
          <div className="nb-row3" style={{
            maxWidth:1400, margin:"0 auto", padding:"0 24px",
            height:66,
            display:"flex", alignItems:"center", gap:24,
          }}>

            {/* Logo */}
            <Link href="/" className="nb-logo" style={{display:"flex",alignItems:"center",gap:10,flexShrink:0,textDecoration:"none"}}>
              <div className="nb-logo-box" style={{
                width:55,height:55,borderRadius:11,background:"#fff",
                border:"2px solid #dc2626",
                boxShadow:"0 0 0 1.5px #198f41,0 0 10px 2px rgba(219,20,46,0.3)",
                display:"flex",alignItems:"center",justifyContent:"center",
                flexShrink:0,overflow:"hidden",
              }}>
                <img className="nb-logo-img" src="/images/logo.png" alt={t("brandHome")} style={{width:46,height:46,objectFit:"contain",display:"block"}}/>
              </div>
              <span className="nb-logo-text" style={{fontSize:20,fontWeight:900,letterSpacing:"-0.02em",color:"#0c0c0d",whiteSpace:"nowrap"}}>
                Choose<span style={{color:"#198f41"}}>Tounsi</span>
              </span>
            </Link>

            {/* ── SEARCH BAR WRAPPER (relative — dropdown anchors here) ── */}
            <div className="nb-search-col" style={{flex:1,minWidth:0,display:"flex",justifyContent:"center"}}>
              <div ref={searchWrapRef} style={{ position:"relative", width:"100%", maxWidth:640 }}>

                {/* Search input row */}
                <div
                  className="nb-search-box"
                  style={{
                    display:"flex",
                    width:"100%",
                    height:42,
                    border:`2px solid ${searchFocused ? "#dc2626" : "#e5e7eb"}`,
                    borderRadius: (showTrendingDropdown || showSuggestionsDropdown) ? "8px 8px 0 0" : 8,
                    overflow:"hidden",
                    transition:"border-color 0.18s, box-shadow 0.18s",
                    boxShadow: searchFocused ? "0 0 0 3px rgba(219,20,46,0.08)" : "none",
                    background:"#fff",
                    zIndex: 9996,
                    position:"relative",
                  }}
                >
                  {/* Text input */}
                  <input
                    type="text"
                    placeholder={t("searchPlaceholder")}
                    aria-label={t("searchPlaceholder")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    onFocus={() => { setSearchFocused(true); setMegaOpen(false); setDropOpen(false); }}
                    style={{flex:1,padding:"0 12px",fontSize:14,border:"none",outline:"none",background:"transparent",color:"#111",fontFamily:"inherit",minWidth:0}}
                  />

                  {/* Camera button */}
                  <button
                    onClick={handleCameraClick}
                    title={camLabel}
                    aria-label={camLabel}
                    aria-disabled={camOff}
                    className={`search-camera-btn${camOff ? " cam-off" : ""}`}
                    style={{
                      background:"transparent", border:"none", borderInlineEnd:"1px solid #e5e7eb",
                      padding:"0 11px", cursor:"pointer",
                      display:"flex", alignItems:"center", justifyContent:"center",
                      flexShrink:0, color:"#9ca3af",
                      transition:"background 0.15s, color 0.15s, transform 0.1s",
                    }}
                  >
                    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>{camOff && <path d="M2 2l20 20"/>}</svg>
                  </button>

                  {/* Search button */}
                  <button
                    onClick={handleTextSearch}
                    aria-label={t("searchButton")}
                    style={{background:"#dc2626",border:"none",padding:"0 20px",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,transition:"background 0.15s"}}
                    onMouseEnter={e=>(e.currentTarget.style.background="#b91c1c")}
                    onMouseLeave={e=>(e.currentTarget.style.background="#dc2626")}
                  >
                    <SearchIcon/>
                  </button>
                </div>

                {/* ── Trending dropdown (empty query, focused) ── */}
                <SearchDropdown
                  visible={showTrendingDropdown}
                  categories={categories}
                  onCategoryClick={handleCategoryClick}
                  onProductClick={() => setSearchFocused(false)}
                />

                {/* ── Suggestions dropdown (has query, focused) ── */}
                <SearchSuggestionsDropdown
                  visible={showSuggestionsDropdown}
                  query={searchQuery.trim()}
                  items={suggItems}
                  onSelectQuery={handleSelectSuggestion}
                  onSelectCategory={handleSelectSuggestionCategory}
                  onSelectSeller={id => { setSuggItems([]); setSearchFocused(false); router.push(`/sellers/${id}`); }}
                />

              </div>
            </div>

            {/* Nav links */}
            <div className="nb-links" style={{display:"flex",alignItems:"center",gap:2,flexShrink:0}}>
              <button onClick={()=>{setMegaOpen(o=>!o);setDropOpen(false);setSearchFocused(false);}}
                style={{display:"flex",alignItems:"center",gap:6,padding:"8px 12px",borderRadius:8,border:"none",cursor:"pointer",fontFamily:"inherit",fontSize:14,fontWeight:500,background:megaOpen?"#fef2f2":"transparent",color:megaOpen?"#dc2626":"#52525b",transition:"all 0.14s",whiteSpace:"nowrap"}}>
                <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
                {t("categories")}
                <svg width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" style={{transform:megaOpen?"rotate(180deg)":"none",transition:"transform 0.2s"}}><path d="M6 9l6 6 6-6"/></svg>
              </button>
              {NAV_LINKS.filter(l=>showLink(l.href)).map(l=>(
                <Link key={l.href} href={l.href} prefetch={false}
                  style={{padding:"8px 12px",borderRadius:8,fontSize:14,fontWeight:500,color:"#52525b",textDecoration:"none",transition:"all 0.14s",whiteSpace:"nowrap"}}
                  onMouseEnter={e=>{(e.currentTarget as HTMLElement).style.color="#111";(e.currentTarget as HTMLElement).style.background="#f4f4f5";}}
                  onMouseLeave={e=>{(e.currentTarget as HTMLElement).style.color="#52525b";(e.currentTarget as HTMLElement).style.background="transparent";}}>
                  {t(l.key)}
                </Link>
              ))}
              <AskAIPill onClick={handleSupport}/>
              {loggedIn&&isSeller&&(
                <Link href="/seller"
                  style={{padding:"8px 12px",borderRadius:8,fontSize:14,fontWeight:500,color:"#52525b",textDecoration:"none",transition:"all 0.14s",whiteSpace:"nowrap"}}
                  onMouseEnter={e=>{(e.currentTarget as HTMLElement).style.color="#111";(e.currentTarget as HTMLElement).style.background="#f4f4f5";}}
                  onMouseLeave={e=>{(e.currentTarget as HTMLElement).style.color="#52525b";(e.currentTarget as HTMLElement).style.background="transparent";}}>
                  {t("myStore")}
                </Link>
              )}
            </div>

            {/* Mobile: sellers reach their dashboard in one tap */}
            {loggedIn&&isSeller&&(
              <Link href="/seller" className="nb-cart-m nb-store-m" aria-label={t("myStore")} title={t("myStore")}
                style={{display:"none",alignItems:"center",justifyContent:"center",width:40,height:40,borderRadius:10,background:"#fef2f2",border:"1px solid #fecaca",color:"#dc2626",flexShrink:0,textDecoration:"none"}}>
                <Store size={20}/>
              </Link>
            )}

            {/* Mobile bell (buyer notifications, every signed-in user) */}
            {loggedIn&&(
              <span className="nb-cart-m" style={{display:"none",flexShrink:0}}>
                <NotificationBell api={buyerNotificationApi} dark={false} onNavigate={router.push} variant="icon" viewAllHref="/notifications"/>
              </span>
            )}

            {/* Mobile cart */}
            <button onClick={handleCart} className="nb-cart-m" aria-label={t("cart")} style={{display:"none",position:"relative",background:"transparent",border:"none",cursor:"pointer",color:"#374151",padding:4,flexShrink:0}}>
              <ShoppingBag size={22}/>
              {count>0&&<span className="nu-bdg" style={{top:-3,insetInlineEnd:-5}}>{count>99?"99+":count}</span>}
            </button>

            {/* Mobile burger */}
            <button aria-expanded={menuOpen} style={{display:"none",background:"transparent",border:"none",cursor:"pointer",color:"#374151",padding:"2px 4px",flexShrink:0}} className="nb-burger" onClick={()=>setMenuOpen(!menuOpen)}>
              {menuOpen?<CloseIcon/>:<MenuIcon/>}
              <span className="nb-burger-lbl">{t("menu")}</span>
            </button>
          </div>

          <style>{`
            @keyframes spin { to { transform: rotate(360deg); } }
            .nb-ann-text{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-inline-end:12px}
            /* < 1024px: compact header = logo row (logo, bell, cart, menu) + one full-width search bar */
            @media(max-width:1023.98px){
              .nb-burger,.nb-cart-m{display:flex!important;order:2}
              .nb-util,.nb-links,.nb-drawer-search{display:none!important}
              /* sentence case, never cut: the brand line is content, not decoration */
              .nb-ann{font-size:12px!important;letter-spacing:0!important;text-transform:none!important;padding:5px 0!important;line-height:1.3}
              .nb-ann-in{padding:0 12px!important;gap:6px}
              .nb-ann-text{flex:1;min-width:0;overflow:visible;text-overflow:clip;white-space:normal;margin-inline-end:0}
              /* 44px tap area around the small help icon without making the bar taller */
              .nb-ann-help{flex-shrink:0;font-size:12px!important;text-transform:none!important;letter-spacing:0!important;padding:13px 14px!important;margin:-13px -14px!important}
              .nb-row3{height:auto!important;flex-wrap:wrap;gap:8px 8px!important;padding:6px 12px 10px!important}
              .nb-logo{order:1;margin-inline-end:auto;min-width:0}
              .nb-logo-box{width:44px!important;height:44px!important;border-radius:10px!important}
              .nb-logo-img{width:36px!important;height:36px!important}
              .nb-logo-text{font-size:19px!important}
              button.nb-burger,button.nb-cart-m,a.nb-cart-m{min-width:44px;min-height:44px;align-items:center;justify-content:center}
              button.nb-burger{flex-direction:column;gap:1px;min-width:48px}
              .nb-burger-lbl{font-size:12px;font-weight:600;line-height:1.1;font-family:inherit}
              .nb-cart-m .nu-bdg{font-size:11px;min-width:19px;height:19px}
              .nb-search-col{order:3;flex:1 1 100%!important;width:100%}
              .nb-search-col input{font-size:16px!important}
              .nb-search-box{height:48px!important}
              .search-camera-btn{min-width:48px;padding:0 12px!important}
              .search-camera-btn svg{width:20px;height:20px}
              .nb-search-box > button:last-child{min-width:56px;padding:0 16px!important}
              .nb-header{will-change:transform}
              .nb-drawer{padding:12px 16px 20px!important;max-height:calc(100vh - 150px);max-height:calc(100dvh - 150px);overflow-y:auto}
            }
            @media (prefers-reduced-motion: reduce){ .nb-header{transition:none!important} }
            @media(max-width:640px){
              .nb-logo-box{width:44px!important;height:44px!important;border-radius:10px!important}
              .nb-logo-img{width:36px!important;height:36px!important}
              .nb-logo-text{font-size:18px!important}
              .nb-hide-sm{display:none}
              .sd-grid{grid-template-columns:repeat(2,1fr)!important}
            }
            @media(max-width:420px){ .nb-help-label{display:none} }
            /* Narrow phones: the seller shortcut would push "Menu" onto a second row. Ma boutique stays
               one tap away in the menu and in Account. */
            @media(max-width:399.98px){ .nb-row3 .nb-store-m{display:none!important} }
            /* Signed-in seller on narrow phones: store, bell, cart and menu stay beside the logo */
            @media(max-width:389.98px){
              .nb-row3:has(.nb-store-m){column-gap:6px!important}
              .nb-row3:has(.nb-store-m) .nb-logo{flex:1 1 0;gap:6px!important}
              .nb-row3:has(.nb-store-m) .nb-logo-text{min-width:0;overflow:hidden;text-overflow:ellipsis}
            }
            @media(max-width:359.98px){
              .nb-row3:has(.nb-store-m){column-gap:4px!important}
              .nb-row3:has(.nb-store-m) .nb-logo-text{font-size:15px!important}
              .nb-row3 .nb-store-m{width:36px!important}
            }
          `}</style>
        </nav>

        {/* ── Mobile drawer ── */}
        {menuOpen&&(
          <div className="nb-drawer" style={{background:"#fff",borderTop:"1px solid #f1f5f9",padding:"16px 24px",display:"flex",flexDirection:"column",gap:10}}>
            {loggedIn&&user&&(
              <div style={{display:"flex",alignItems:"center",gap:12,padding:12,background:"#f9fafb",borderRadius:12,border:"1px solid #f1f5f9"}}>
                <Avatar user={user} size={42}/>
                <div style={{minWidth:0}}>
                  <p style={{fontSize:14,fontWeight:700,color:"#111",margin:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{user.name}</p>
                  <p style={{fontSize:12,color:"#94a3b8",margin:"1px 0 4px"}}>{user.email}</p>
                  <RoleBadge role={user.role}/>
                </div>
              </div>
            )}
            {loggedIn&&isSeller&&(
              <Link href="/seller" onClick={()=>setMenuOpen(false)}
                style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,minHeight:46,borderRadius:10,background:"linear-gradient(135deg,#dc2626,#b91c1c)",color:"#fff",fontWeight:800,fontSize:14,textDecoration:"none"}}>
                <Store size={18}/>{t("myStore")}
              </Link>
            )}
            {/* Mobile search (hidden < 1024px: the header search row replaces it) */}
            <div className="nb-drawer-search" style={{display:"flex",border:"1.5px solid #e5e7eb",borderRadius:8,overflow:"hidden",height:42}}>
              <input type="text" placeholder={t("searchShort")} aria-label={t("searchPlaceholder")} value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                style={{flex:1,padding:"0 14px",fontSize:14,border:"none",outline:"none",background:"#fff",color:"#111"}}
              />
              <button onClick={handleCameraClick} aria-label={camLabel} title={camLabel} aria-disabled={camOff} className={camOff ? "cam-off" : undefined} style={{background:"transparent",border:"none",borderInlineEnd:"1px solid #e5e7eb",padding:"0 10px",cursor:"pointer",color:"#9ca3af"}}>
                <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>{camOff && <path d="M2 2l20 20"/>}</svg>
              </button>
              <button onClick={handleTextSearch} aria-label={t("searchButton")} style={{background:"#dc2626",border:"none",padding:"0 16px",cursor:"pointer",color:"#fff"}}><SearchIcon/></button>
            </div>
            <button onClick={()=>{setMenuOpen(false);setMegaOpen(true);}} style={{fontSize:14,fontWeight:600,color:"#374151",background:"none",border:"none",cursor:"pointer",textAlign:"start",padding:"8px 0",borderBottom:"1px solid #f5f5f5",display:"flex",alignItems:"center",gap:8,fontFamily:"inherit"}}>
              <MenuIcon/>{t("categories")}
            </button>
            <button onClick={()=>{setMenuOpen(false);handleSupport();}} style={{fontSize:14,fontWeight:700,color:"#dc2626",background:"none",border:"none",cursor:"pointer",textAlign:"start",padding:"8px 0",borderBottom:"1px solid #f5f5f5",fontFamily:"inherit",display:"flex",alignItems:"center",gap:8}}>
              <BrandLogoCircle size={22} ring="1.5px solid #db142e"/>{t("askAi")}
            </button>
            {([{key:"shop",href:"/shop"},{key:"brand",href:"/brand"},{key:"deals",href:"/deals"},{key:"myOrders",href:"/orders"},{key:"myComplaints",href:"/complaints"},{key:"helpComplaint",href:"/complaints/new"},{key:"favorites",href:"/favorites"}] as const).filter(l=>showLink(l.href)).map(l=>(
              <Link key={l.href} href={l.href} onClick={()=>setMenuOpen(false)} style={{fontSize:14,fontWeight:600,color:"#374151",textDecoration:"none",padding:"8px 0",borderBottom:"1px solid #f5f5f5"}}>{t(l.key)}</Link>
            ))}
            <button onClick={handleCart} style={{fontSize:14,fontWeight:600,color:"#374151",background:"none",border:"none",cursor:"pointer",textAlign:"start",padding:"8px 0",borderBottom:"1px solid #f5f5f5",display:"flex",alignItems:"center",gap:8,fontFamily:"inherit"}}>
              <ShoppingBag size={16}/>{t("cart")}{count>0&&<span style={{background:"#dc2626",color:"#fff",fontSize:10,fontWeight:900,borderRadius:999,padding:"1px 6px"}}>{count}</span>}
            </button>
            {loggedIn&&(
              <>
                <Link href="/profile" onClick={()=>setMenuOpen(false)} style={{fontSize:14,fontWeight:600,color:"#374151",textDecoration:"none",padding:"8px 0",borderBottom:"1px solid #f5f5f5",display:"flex",alignItems:"center",gap:8}}><User size={16}/>{t("myProfile")}</Link>
                <Link href="/notifications" onClick={()=>setMenuOpen(false)} style={{fontSize:14,fontWeight:600,color:"#374151",textDecoration:"none",padding:"8px 0",borderBottom:"1px solid #f5f5f5",display:"flex",alignItems:"center",gap:8}}><Bell size={16}/>{t("notifications")}</Link>
              </>
            )}
            {!loggedIn?(
              <>
                <Link href="/auth/login"    onClick={()=>setMenuOpen(false)} style={{fontSize:14,fontWeight:600,color:"#374151",textDecoration:"none",padding:"8px 0",borderBottom:"1px solid #f5f5f5"}}>{t("login")}</Link>
                <Link href="/auth/register" onClick={()=>setMenuOpen(false)} style={{fontSize:14,fontWeight:600,color:"#374151",textDecoration:"none",padding:"8px 0",borderBottom:"1px solid #f5f5f5"}}>{t("register")}</Link>
              </>
            ):(
              <button onClick={handleLogout} style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,background:"#dc2626",color:"#fff",fontWeight:700,fontSize:14,padding:"12px",borderRadius:10,border:"none",cursor:"pointer",fontFamily:"inherit",marginTop:4}}>
                <LogoutIcon/>{t("logout")}
              </button>
            )}
            <div style={{padding:"10px 0 2px"}}>
              <LanguageInlineSelect onChanged={()=>setMenuOpen(false)}/>
            </div>
          </div>
        )}
      </header>
    </>
  );
}

/* ─── Icon helpers ─── */
function SearchIcon(){return <svg width="16" height="16" fill="none" stroke="#fff" strokeWidth="2.2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>;}
function UserIcon(){return <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>;}
function DashboardIcon(){return <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>;}
function MenuIcon(){return <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>;}
function CloseIcon(){return <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>;}
function LogoutIcon(){return <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>;}
function OrdersIcon(){return <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/></svg>;}
function HeartIcon(){return <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>;}