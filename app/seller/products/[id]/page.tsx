'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { productsApi, storageUrl } from '@/lib/sellerApi';
import type { Product, ProductImage, StockState } from '@/types/seller';
import {
  ArrowLeft, Eye, Package, Tag, Layers, BarChart2,
  Calendar, Clock, Edit2, CheckCircle, XCircle, AlertTriangle,
  ChevronLeft, ChevronRight, Star, Hash, FileText,
} from 'lucide-react';
import ProductModal from '../ProductModal';
import StockByVariant from './StockByVariant';
import { useTheme } from '../../SellerShell';
import { useLocale, useTranslations } from 'next-intl';
import { useFormat } from '@/lib/i18n/useFormat';
import BrandLoader from '@/components/brand/BrandLoader'
import { usePageLoading } from '@/components/brand/NavigationLoader'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface ProductDetail extends Product {
  updated_at: string;
  views: number;
  featured: boolean;
}

// ─── Dark theme ────────────────────────────────────────────────────────────────
// The page is written with light Tailwind classes; in the dashboard's dark theme
// they are remapped here (scoped to .pd-dark) to the seller dark palette.

const PD_DARK_CSS = `
.pd-dark .bg-white { background-color: #161b27; }
.pd-dark .bg-white\\/90 { background-color: rgba(22,27,39,0.9); }
.pd-dark .bg-slate-50 { background-color: rgba(255,255,255,0.04); }
.pd-dark .bg-slate-100 { background-color: rgba(255,255,255,0.07); }
.pd-dark .border-slate-50, .pd-dark .border-slate-100 { border-color: rgba(255,255,255,0.07); }
.pd-dark .border-slate-200 { border-color: rgba(255,255,255,0.12); }
.pd-dark .ring-slate-200 { --tw-ring-color: rgba(255,255,255,0.15); }
.pd-dark .border-white { border-color: #161b27; }
.pd-dark .text-slate-900, .pd-dark .text-slate-800 { color: #ffffff; }
.pd-dark .text-slate-600 { color: rgba(255,255,255,0.75); }
.pd-dark .text-slate-500 { color: rgba(255,255,255,0.6); }
.pd-dark .text-slate-400 { color: rgba(255,255,255,0.5); }
.pd-dark .text-slate-300 { color: rgba(255,255,255,0.3); }
.pd-dark .shadow-sm { box-shadow: none; }
.pd-dark .bg-emerald-50 { background-color: rgba(16,185,129,0.12); }
.pd-dark .text-emerald-700, .pd-dark .text-emerald-600 { color: #34d399; }
.pd-dark .border-emerald-200 { border-color: rgba(16,185,129,0.3); }
.pd-dark .bg-amber-50, .pd-dark .bg-amber-50\\/60 { background-color: rgba(245,158,11,0.12); }
.pd-dark .text-amber-700, .pd-dark .text-amber-600 { color: #fbbf24; }
.pd-dark .border-amber-200 { border-color: rgba(245,158,11,0.3); }
.pd-dark .bg-red-50, .pd-dark .bg-red-50\\/60 { background-color: rgba(239,68,68,0.12); }
.pd-dark .text-red-700, .pd-dark .text-red-600, .pd-dark .text-red-500 { color: #f87171; }
.pd-dark .border-red-100, .pd-dark .border-red-200 { border-color: rgba(239,68,68,0.3); }
.pd-dark .bg-sky-50 { background-color: rgba(14,165,233,0.12); }
.pd-dark .text-sky-800, .pd-dark .text-sky-700, .pd-dark .text-sky-600 { color: #7dd3fc; }
.pd-dark .border-sky-100, .pd-dark .border-sky-200 { border-color: rgba(14,165,233,0.3); }
.pd-dark .bg-blue-50 { background-color: rgba(59,130,246,0.12); }
.pd-dark .text-blue-700 { color: #93c5fd; }
.pd-dark .bg-rose-50 { background-color: rgba(219,20,46,0.12); }
.pd-dark .border-rose-100 { border-color: rgba(219,20,46,0.3); }
.pd-dark .text-rose-600 { color: #fb7185; }
.pd-dark .decoration-slate-300 { text-decoration-color: rgba(255,255,255,0.3); }
`;

// ─── Helpers ───────────────────────────────────────────────────────────────────

function getImageUrl(image: ProductImage): string {
  if (image.url) return storageUrl(image.url) ?? '';
  return storageUrl(image.image_path) ?? '';
}

// ─── Status Badge ──────────────────────────────────────────────────────────────

function StatusBadge({ product }: { product: ProductDetail }) {
  const t = useTranslations('seller.productDetail');
  if (!product.is_active) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-slate-100 text-slate-500">
        <XCircle size={12} /> {t('inactive')}
      </span>
    );
  }
  if (!product.is_approved && (product as any).changes_requested_at && !(product as any).rejection_reason) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
        <AlertTriangle size={12} /> {t('changesRequested')}
      </span>
    );
  }
  if (!product.is_approved) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-amber-50 text-amber-600 border border-amber-200">
        <AlertTriangle size={12} /> {t('pendingApproval')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
      <CheckCircle size={12} /> {t('approvedActive')}
    </span>
  );
}

// ─── Stock Badge ───────────────────────────────────────────────────────────────

/** Stock state from the API (threshold = product override or shop setting); fallback for old payloads. */
function stockStateOf(product: ProductDetail): StockState {
  if (product.stock_breakdown) return product.stock_breakdown.state;
  return product.stock <= 0 ? 'out' : product.stock <= 2 ? 'low' : 'ok';
}

function StockBadge({ state }: { state: StockState }) {
  const t = useTranslations('seller.productDetail');
  if (state === 'out') {
    return <span className="text-xs font-bold text-red-500 bg-red-50 px-2 py-0.5 rounded-full">{t('outOfStock')}</span>;
  }
  if (state === 'low') {
    return <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">{t('lowStock')}</span>;
  }
  return <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">{t('inStock')}</span>;
}

function MadeToOrderStockTag({ days }: { days: number }) {
  const t = useTranslations('deliveryEstimate');
  return <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">{t('orderBadge', { days })}</span>;
}

// ─── Image Gallery ─────────────────────────────────────────────────────────────

function ImageGallery({ images }: { images: ProductImage[] }) {
  const t = useTranslations('seller.productDetail');
  const [selected, setSelected] = useState(0);

  if (!images.length) {
    return (
      <div className="aspect-square w-full max-w-lg mx-auto rounded-2xl bg-slate-100 border-2 border-dashed border-slate-200 flex flex-col items-center justify-center gap-3">
        <Package size={40} className="text-slate-300" />
        <p className="text-sm font-semibold text-slate-400">{t('noImages')}</p>
      </div>
    );
  }

  const current = images[selected];

  return (
    <div className="space-y-3">
      {/* Main image */}
      <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-slate-50 border border-slate-100 shadow-sm group">
        <img
          src={getImageUrl(current)}
          alt={t('imageAlt')}
          className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
        />
        {current.is_primary && (
          <div className="absolute top-3 start-3">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full bg-rose-600 text-white shadow">
              <Star size={9} fill="currentColor" /> {t('primary')}
            </span>
          </div>
        )}
        {images.length > 1 && (
          <>
            <button
              onClick={() => setSelected((s) => Math.max(0, s - 1))}
              disabled={selected === 0}
              aria-label={t('previous')}
              className="absolute start-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-md hover:bg-white transition disabled:opacity-30"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              onClick={() => setSelected((s) => Math.min(images.length - 1, s + 1))}
              disabled={selected === images.length - 1}
              aria-label={t('next')}
              className="absolute end-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-md hover:bg-white transition disabled:opacity-30"
            >
              <ChevronRight size={14} />
            </button>
          </>
        )}
        <div className="absolute bottom-3 end-3 text-[10px] font-bold bg-black/40 text-white px-2 py-1 rounded-full backdrop-blur-sm">
          {selected + 1} / {images.length}
        </div>
      </div>

      {/* Thumbnails */}
      {images.length > 1 && (
        <div className="flex gap-2 flex-wrap">
          {images.map((img, i) => (
            <button
              key={img.id}
              onClick={() => setSelected(i)}
              className={`relative w-16 h-16 rounded-xl overflow-hidden border-2 transition flex-shrink-0
                ${i === selected
                  ? 'border-rose-500 shadow-md shadow-rose-100'
                  : 'border-slate-200 hover:border-slate-300'}`}
            >
              <img
                src={getImageUrl(img)}
                alt={t('thumb', { n: i + 1 })}
                className="w-full h-full object-contain bg-[#f5f5f5]"
              />
              {img.is_primary && (
                <div className="absolute inset-0 bg-rose-500/10" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Info Row ──────────────────────────────────────────────────────────────────

function InfoRow({ icon: Icon, label, value, valueClass = '' }: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  valueClass?: string;
}) {
  return (
    <div className="flex items-start gap-3 py-3 border-b border-slate-50 last:border-0">
      <div className="w-7 h-7 rounded-lg bg-slate-50 flex items-center justify-center flex-shrink-0 mt-0.5">
        <Icon size={13} className="text-slate-400" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest">{label}</p>
        <p className={`text-sm font-semibold text-slate-800 mt-0.5 ${valueClass}`}>{value}</p>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProductDetailPage() {
  const params  = useParams();
  const router  = useRouter();
  const t       = useTranslations('seller.productDetail');
  const locale  = useLocale();
  const { dark }  = useTheme();
  const { price, number, date } = useFormat();
  const formatDateTime = (value: string) => date(value, 'datetime');
  const id      = Number(params.id);

  const [product,   setProduct]   = useState<ProductDetail | null>(null);
  const [allImages, setAllImages] = useState<ProductImage[]>([]);
  const [loading,   setLoading]   = useState(true);
  // holds the navigation loader until the first load is done
  usePageLoading(loading);
  const [error,     setError]     = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // quiet: refresh in place (language switch), no full-page loader
  const fetchProduct = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const res  = await productsApi.getOne(id);
      const data = (res as any).data ?? res;

      // Merge product-level images + all variant images into one flat array
      const productImgs: ProductImage[] = (data.images ?? []).map((img: any) => ({
        ...img,
        url: img.url ?? img.image_path,
      }));

      const variantImgs: ProductImage[] = [];
      if (Array.isArray(data.variant_rows)) {
        data.variant_rows.forEach((v: any) => {
          if (Array.isArray(v.images)) {
            v.images.forEach((img: any) => {
              variantImgs.push({
                ...img,
                url: img.url ?? img.image_path,
              });
            });
          }
        });
      }

      // Use product images if they exist, otherwise fall back to variant images
      const merged = productImgs.length > 0 ? productImgs : variantImgs;

      // Sort: primary first, then by order
      merged.sort((a: ProductImage, b: ProductImage) =>
        Number(b.is_primary) - Number(a.is_primary) || (a.order ?? 0) - (b.order ?? 0)
      );

      setAllImages(merged);
      setProduct(data as ProductDetail);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? t('loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchProduct(); }, [fetchProduct]);

  // Category names come translated from the API: reload them when the language changes.
  // Not while the edit form is open (it keeps its own state); closing it reloads anyway.
  const loadedLocale = useRef(locale);
  useEffect(() => {
    if (loadedLocale.current === locale || modalOpen) return;
    loadedLocale.current = locale;
    fetchProduct(true);
  }, [locale, modalOpen, fetchProduct]);

  const handleSaved = useCallback(() => {
    setModalOpen(false);
    fetchProduct();
  }, [fetchProduct]);

  // ── Loading ──
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <BrandLoader variant="section" label={t('loading')} />
        </div>
      </div>
    );
  }

  // ── Error ──
  if (error || !product) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center">
          <Package size={28} className="text-red-400" />
        </div>
        <div className="text-center">
          <p className="text-base font-bold text-slate-800">{error ?? t('notFound')}</p>
          <p className="text-sm text-slate-400 mt-1">{t('notFoundHint')}</p>
        </div>
        <button
          onClick={() => router.push('/seller/products')}
          className="flex items-center gap-2 text-sm font-bold text-rose-600 hover:text-rose-700"
        >
          <ArrowLeft size={14} /> {t('backToProducts')}
        </button>
      </div>
    );
  }

  // With variants: the total of the active variants (never the stored products.stock)
  const stockTotal = product.stock_breakdown?.total ?? product.stock;
  const stockState = stockStateOf(product);
  const stockColor = stockState === 'out'
    ? 'text-red-600'
    : stockState === 'low'
      ? 'text-amber-600'
      : 'text-emerald-600';

  return (
    <div className={`pd-root space-y-5 max-w-6xl mx-auto ${dark ? 'pd-dark' : ''}`}>
      <style>{PD_DARK_CSS}</style>

      {/* ── Breadcrumb / Back ── */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <button
            onClick={() => router.push('/seller/products')}
            className="flex items-center gap-1.5 text-slate-500 hover:text-rose-600 font-semibold transition"
          >
            <ArrowLeft size={14} />
            {t('products')}
          </button>
          <span className="text-slate-300">/</span>
          <span className="text-slate-800 font-bold truncate max-w-[200px] sm:max-w-none">
            {product.name}
          </span>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 bg-rose-600 text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-rose-700 active:scale-95 transition shadow-lg shadow-rose-500/25"
        >
          <Edit2 size={13} />
          <span className="hidden sm:inline">{t('edit')}</span>
        </button>
      </div>

      {/* ── Main Layout ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-5">

        {/* Left — Images + Descriptions */}
        <div className="space-y-5">

          {/* Image Gallery Card */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <ImageGallery images={allImages} />
          </div>

          {/* Descriptions */}
          {(product.short_description || product.description) && (
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 space-y-5">

              {product.short_description && (
                <div>
                  <div className="flex items-center gap-2 mb-2.5">
                    <FileText size={14} className="text-rose-500" />
                    <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">{t('shortDescription')}</h3>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed font-medium bg-slate-50 rounded-xl p-4 border border-slate-100">
                    {product.short_description}
                  </p>
                </div>
              )}

              {product.description && (
                <div>
                  <div className="flex items-center gap-2 mb-2.5">
                    <FileText size={14} className="text-rose-500" />
                    <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">{t('fullDescription')}</h3>
                  </div>
                  <div className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
                    {product.description}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right — Details Sidebar */}
        <div className="space-y-4">

          {/* Product Header Card */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <div className="flex items-start justify-between gap-3 mb-3">
              <StatusBadge product={product} />
              {product.featured && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full bg-rose-50 text-rose-600 border border-rose-100">
                  <Star size={9} fill="currentColor" /> {t('featured')}
                </span>
              )}
            </div>

            <h1 className="text-xl font-extrabold text-slate-900 leading-tight mb-2">
              {product.name}
            </h1>

            {product.slug && (
              <p className="text-xs text-slate-400 font-mono mb-4" dir="ltr">/{product.slug}</p>
            )}

            <div className="flex items-end justify-between gap-3 pt-3 border-t border-slate-50">
              <div>
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-0.5">{t('price')}</p>
                <p className="text-3xl font-black text-slate-900">
                  {price(product.price, { minimumFractionDigits: 3, maximumFractionDigits: 3, bare: true })}
                  <span className="text-base font-bold text-slate-400 ms-1">{t('currency')}</span>
                </p>
              </div>
              <div className="text-end">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-0.5">{t('stock')}</p>
                <div className="flex items-center gap-2 justify-end">
                  <p className={`text-2xl font-black ${stockColor}`}>{stockTotal}</p>
                  {product.is_made_to_order
                    ? <MadeToOrderStockTag days={product.preparation_days ?? 0} />
                    : <StockBadge state={stockState} />}
                </div>
              </div>
            </div>
          </div>

          {/* Stock per variant (total above = active variants) */}
          {product.stock_breakdown?.has_variants && (
            <StockByVariant breakdown={product.stock_breakdown} />
          )}

          {/* Details Card */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1">{t('details')}</h3>

            <InfoRow
              icon={Layers}
              label={t('category')}
              value={product.category?.name ?? '—'}
            />
            <InfoRow
              icon={Hash}
              label={t('sku')}
              value={product.sku ?? <span className="text-slate-300 font-normal italic">{t('notSet')}</span>}
              valueClass="font-mono"
            />
            <InfoRow
              icon={Tag}
              label={t('productId')}
              value={`#${product.id}`}
              valueClass="font-mono"
            />
            <InfoRow
              icon={Eye}
              label={t('views')}
              value={t('viewsCount', { count: product.views ?? 0, formatted: number(product.views ?? 0) })}
            />
            <InfoRow
              icon={BarChart2}
              label={t('images')}
              value={t('imagesCount', { count: allImages.length })}
            />
          </div>

          {/* Status Card */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-3">{t('status')}</h3>

            {/* Status rows — clean space-y-2.5 with no interruptions */}
            <div className="space-y-2.5">

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                  <div className="w-5 h-5 rounded-md bg-slate-50 flex items-center justify-center">
                    <CheckCircle size={11} className="text-slate-400" />
                  </div>
                  {t('active')}
                </span>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                  product.is_active
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-100 text-slate-500'
                }`}>
                  {product.is_active ? t('yes') : t('no')}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                  <div className="w-5 h-5 rounded-md bg-slate-50 flex items-center justify-center">
                    <CheckCircle size={11} className="text-slate-400" />
                  </div>
                  {t('adminApproval')}
                </span>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                  product.is_approved
                    ? 'bg-blue-50 text-blue-700'
                    : 'bg-amber-50 text-amber-600'
                }`}>
                  {product.is_approved ? t('approved') : t('pending')}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                  <div className="w-5 h-5 rounded-md bg-slate-50 flex items-center justify-center">
                    <Star size={11} className="text-slate-400" />
                  </div>
                  {t('featured')}
                </span>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                  product.featured
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-slate-100 text-slate-500'
                }`}>
                  {product.featured ? t('yes') : t('no')}
                </span>
              </div>

            </div>

            {/* ── Admin requested changes — editing the product resubmits it ── */}
            {!product.is_approved && (product as any).changes_request && (
              <div className="mt-3 pt-3 border-t border-slate-100">
                <div className="flex items-start gap-2.5 p-3 bg-sky-50 border border-sky-100 rounded-xl">
                  <AlertTriangle size={14} className="text-sky-600 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-sky-600 mb-1">
                      {t('changesRequested')}
                    </p>
                    {(product as any).changes_request.reasons?.length > 0 && (
                      <p className="text-xs font-semibold text-sky-800 mb-1">
                        {(product as any).changes_request.reasons.join(' · ')}
                      </p>
                    )}
                    <p className="text-xs text-sky-800 leading-relaxed whitespace-pre-line">
                      {(product as any).changes_request.note}
                    </p>
                    <p className="text-[10px] text-sky-600 mt-1.5">
                      {t('resubmitHint')}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ── Rejection Reason — outside space-y-2.5 so row spacing is undisturbed ── */}
            {!product.is_approved && (product as any).rejection_reason && (
              <div className="mt-3 pt-3 border-t border-slate-100">
                <div className="flex items-start gap-2.5 p-3 bg-red-50 border border-red-100 rounded-xl">
                  <AlertTriangle size={14} className="text-red-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-red-500 mb-1">
                      {t('rejectionReason')}
                    </p>
                    <p className="text-xs text-red-700 leading-relaxed">
                      {(product as any).rejection_reason}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Timeline Card */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1">{t('timeline')}</h3>

            <InfoRow
              icon={Calendar}
              label={t('created')}
              value={product.created_at ? formatDateTime(product.created_at) : '—'}
            />
            <InfoRow
              icon={Clock}
              label={t('updated')}
              value={product.updated_at ? formatDateTime(product.updated_at) : '—'}
            />
          </div>

        </div>
      </div>

      {/* ── ProductModal ── */}
      {modalOpen && (
        <ProductModal
          product={product as unknown as Product}
          onClose={() => setModalOpen(false)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}