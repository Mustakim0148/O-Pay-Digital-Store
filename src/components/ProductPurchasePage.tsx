import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Clock, ExternalLink, Lock, MessageCircle } from 'lucide-react';
import { SafeImage } from './SafeImage';
import { buildProductWhatsappMessage, formatMoney, getWhatsappUrl } from '../lib/api';
import { trackMetaInitiateCheckout, trackMetaViewContent } from '../lib/metaPixel';
import type { Product, User } from '../types';

interface ProductPurchasePageProps {
  product: Product;
  user: User | null;
  currencySymbol: string;
  whatsappNumber?: string;
  howToOrderVideoUrl?: string;
  storeName?: string;
  onBack: () => void;
  onRequireSignIn: () => void;
}

function splitPackageLabel(label: string): { main: string; detail: string | null } {
  const trimmed = label.trim();
  const match = trimmed.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (match && match[1].trim() && match[2].trim()) {
    return { main: match[1].trim(), detail: match[2].trim() };
  }
  return { main: trimmed, detail: null };
}

export const ProductPurchasePage: React.FC<ProductPurchasePageProps> = ({
  product,
  user,
  currencySymbol,
  whatsappNumber,
  howToOrderVideoUrl,
  storeName = 'O-Pay',
  onBack,
  onRequireSignIn,
}) => {
  const [selectedPkgId, setSelectedPkgId] = useState<string | null>(null);
  const [selectWarning, setSelectWarning] = useState('');
  const [videoNotice, setVideoNotice] = useState(false);

  useEffect(() => {
    setSelectedPkgId(null);
    setSelectWarning('');
    setVideoNotice(false);
    const defaultPkg = product.packages[0];
    const basePrice = defaultPkg
      ? defaultPkg.discount_price !== null && defaultPkg.discount_price < defaultPkg.price
        ? defaultPkg.discount_price
        : defaultPkg.price
      : product.discount_price !== null && product.discount_price < product.price
      ? product.discount_price
      : product.price;
    trackMetaViewContent({
      id: product.id,
      name: product.name,
      category: product.category_name,
      value: basePrice,
      currency: 'BDT',
    });
  }, [product]);

  useEffect(() => {
    if (user) {
      setSelectWarning('');
    }
  }, [user]);

  const packageItems =
    product.packages.length > 0
      ? product.packages
      : [
          {
            id: 'standard',
            label: product.name,
            price: product.price,
            discount_price: product.discount_price,
            duration_or_amount: product.estimated_delivery || 'Standard',
          },
        ];

  const selectedPkg = packageItems.find((p) => p.id === selectedPkgId) || null;

  const rawPrice = selectedPkg ? selectedPkg.price : product.price;
  const rawDiscount = selectedPkg ? selectedPkg.discount_price : product.discount_price;
  const unitPrice = rawDiscount !== null && rawDiscount < rawPrice ? rawDiscount : rawPrice;
  const isOutOfStock = product.stock_status === 'out_of_stock';
  const buyButtonLabel =
    product.buy_button_text?.trim() ||
    (product.product_type === 'game_topup' ? 'Top-up Now' : 'Buy Now');

  const trimmedVideoUrl = (howToOrderVideoUrl || '').trim();
  const safeVideoUrl = /^https?:\/\//i.test(trimmedVideoUrl) ? trimmedVideoUrl : '';

  const whatsappOrderUrl = getWhatsappUrl(
    whatsappNumber || '+8801540376510',
    buildProductWhatsappMessage({
      storeName,
      productName: product.name,
      packageLabel: selectedPkg?.label,
      quantity: 1,
      totalPrice: unitPrice,
      currencySymbol,
    })
  );

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
      {/* Back Navigation */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-blue-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Store</span>
        </button>
        {product.category_name && (
          <span className="text-xs text-slate-500">
            {product.category_name}
            {product.subcategory_name ? ` / ${product.subcategory_name}` : ''}
          </span>
        )}
      </div>

      {/* Top Product Header Banner Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-gradient-to-r from-white via-white to-sky-50/90 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
            <SafeImage
              src={product.image_url}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <h1 className="text-lg sm:text-2xl font-bold text-slate-900 leading-snug text-balance">
              {product.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100/90 text-blue-700 text-xs font-medium">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Delivery: {product.estimated_delivery || '5–15 Minutes'} · Direct WhatsApp Order
                </span>
              </span>
            </div>
            {product.description && (
              <p className="text-xs text-slate-600 leading-relaxed max-w-3xl pt-0.5">
                {product.description}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Package Selector & Top-up Now Action */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-5">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
              1
            </span>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {product.product_type === 'game_topup' ? 'Select Recharge' : 'Select Package'}
            </h2>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {packageItems.length} {packageItems.length === 1 ? 'option' : 'options'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-3">
          {packageItems.map((pkg) => {
            const active = selectedPkg?.id === pkg.id;
            const pkgFinalPrice =
              pkg.discount_price !== null && pkg.discount_price < pkg.price
                ? pkg.discount_price
                : pkg.price;
            const hasDisc = pkg.discount_price !== null && pkg.discount_price < pkg.price;
            const { main: mainLabel, detail: detailLabel } = splitPackageLabel(pkg.label);

            return (
              <button
                key={pkg.id}
                type="button"
                onClick={() => {
                  setSelectedPkgId(pkg.id);
                  setSelectWarning('');
                }}
                className={`relative rounded-xl border px-2.5 sm:px-3 py-3 text-center transition-all flex flex-col items-center justify-center gap-1 min-h-[82px] h-full ${
                  active
                    ? 'border-blue-600 bg-sky-50/80 ring-2 ring-blue-500/20 shadow-2xs'
                    : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-slate-50/70'
                }`}
              >
                {active && (
                  <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center">
                    <Check className="w-2.5 h-2.5" />
                  </span>
                )}
                <span className="text-xs font-semibold text-slate-900 leading-tight text-balance">
                  {mainLabel}
                </span>
                {detailLabel && (
                  <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full whitespace-nowrap leading-none">
                    {detailLabel}
                  </span>
                )}
                <div className="flex flex-wrap items-baseline justify-center gap-x-1.5 gap-y-0.5 pt-0.5">
                  <span className="text-xs font-bold text-blue-600 tabular-nums whitespace-nowrap">
                    {formatMoney(pkgFinalPrice, currencySymbol)}
                  </span>
                  {hasDisc && (
                    <span className="text-[10px] text-slate-400 line-through tabular-nums whitespace-nowrap">
                      {formatMoney(pkg.price, currencySymbol)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Rainbow Animated "How to Order?" Video Link */}
        <div className="pt-1 space-y-2">
          {safeVideoUrl ? (
            <a
              href={safeVideoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 -ml-2.5 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <ExternalLink className="w-4 h-4 shrink-0 opay-rainbow-accent" />
              <span className="text-sm sm:text-[15px] font-bold tracking-tight opay-rainbow-text">
                How to Order?
              </span>
              <ArrowRight className="w-4 h-4 shrink-0 opay-rainbow-accent transition-transform group-hover:translate-x-0.5" />
            </a>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setVideoNotice((prev) => !prev)}
                className="group inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 -ml-2.5 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <ExternalLink className="w-4 h-4 shrink-0 opay-rainbow-accent" />
                <span className="text-sm sm:text-[15px] font-bold tracking-tight opay-rainbow-text">
                  How to Order?
                </span>
                <ArrowRight className="w-4 h-4 shrink-0 opay-rainbow-accent transition-transform group-hover:translate-x-0.5" />
              </button>
              {videoNotice && (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  Select a package above and click <span className="font-semibold text-slate-800">{buyButtonLabel}</span> to complete your order via WhatsApp. (Admin can add a video tutorial link in Store Settings.)
                </p>
              )}
            </>
          )}
        </div>

        {selectWarning && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {selectWarning}
          </p>
        )}

        {/* Selected Price & Single Top-up Now Button */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            {selectedPkg ? (
              <>
                <p className="text-xs text-slate-500">
                  Selected: <span className="font-semibold text-slate-800">{selectedPkg.label}</span>
                </p>
                <p className="text-lg font-bold text-blue-600 tabular-nums">
                  {formatMoney(unitPrice, currencySymbol)}
                </p>
              </>
            ) : (
              <p className="text-xs font-medium text-slate-500">
                Please select an option above before continuing.
              </p>
            )}
          </div>

          {isOutOfStock ? (
            <button
              type="button"
              disabled
              className="w-full sm:w-auto sm:min-w-[240px] py-3 px-6 rounded-lg bg-slate-200 text-slate-500 text-sm font-semibold cursor-not-allowed"
            >
              Out of Stock
            </button>
          ) : !user ? (
            <button
              type="button"
              onClick={() => {
                setSelectWarning('Please sign in with Google before placing an order.');
                onRequireSignIn();
              }}
              className="w-full sm:w-auto sm:min-w-[240px] inline-flex items-center justify-center gap-2 py-3 px-6 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white text-sm font-semibold shadow-sm transition-all"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>Sign In to {buyButtonLabel}</span>
            </button>
          ) : selectedPkg ? (
            <a
              href={whatsappOrderUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                trackMetaInitiateCheckout({
                  id: product.id,
                  name: selectedPkg.label ? `${product.name} - ${selectedPkg.label}` : product.name,
                  category: product.category_name,
                  value: unitPrice,
                  currency: 'BDT',
                });
              }}
              className="w-full sm:w-auto sm:min-w-[240px] inline-flex items-center justify-center gap-2 py-3 px-6 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white text-sm font-semibold shadow-sm transition-all"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{buyButtonLabel}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setSelectWarning('Please select a package option above first.')}
              className="w-full sm:w-auto sm:min-w-[240px] inline-flex items-center justify-center gap-2 py-3 px-6 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white text-sm font-semibold shadow-sm transition-all"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{buyButtonLabel}</span>
            </button>
          )}
        </div>

        <div className="pt-1">
          <p className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200/80 rounded-lg px-3.5 py-2">
            Note: Prices depend on the current Dollar (USD) rate and may change accordingly.
          </p>
        </div>
      </div>
    </section>
  );
};
