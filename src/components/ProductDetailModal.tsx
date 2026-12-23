import React, { useEffect, useState } from 'react';
import { Check, Clock, MessageCircle, Minus, Plus, ShieldCheck, X } from 'lucide-react';
import { SafeImage } from './SafeImage';
import { buildProductWhatsappMessage, formatMoney, getWhatsappUrl } from '../lib/api';
import type { Product, ProductPackage } from '../types';

export interface PurchaseSelection {
  product: Product;
  packageItem: ProductPackage | null;
  quantity: number;
  customInputs: Record<string, string>;
}

interface ProductDetailModalProps {
  product: Product | null;
  currencySymbol: string;
  whatsappNumber?: string;
  storeName?: string;
  onClose: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  currencySymbol,
  whatsappNumber,
  storeName = 'O-Pay',
  onClose,
}) => {
  const [selectedPkgId, setSelectedPkgId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!product) return;
    setSelectedPkgId(product.packages.length > 0 ? product.packages[0].id : null);
    setQuantity(1);
    setCustomInputs({});
  }, [product]);

  if (!product) return null;

  const selectedPkg =
    product.packages.find((p) => p.id === selectedPkgId) ||
    (product.packages.length > 0 ? product.packages[0] : null);

  const rawPrice = selectedPkg ? selectedPkg.price : product.price;
  const rawDiscount = selectedPkg ? selectedPkg.discount_price : product.discount_price;
  const unitPrice = rawDiscount !== null && rawDiscount < rawPrice ? rawDiscount : rawPrice;
  const total = unitPrice * quantity;
  const isOutOfStock = product.stock_status === 'out_of_stock';

  const labeledInputs: Record<string, string> = {};
  for (const field of product.required_fields) {
    const val = (customInputs[field.key] || '').trim();
    if (val) {
      labeledInputs[field.label] = val;
    }
  }

  const whatsappOrderUrl = getWhatsappUrl(
    whatsappNumber || '+8801540376510',
    buildProductWhatsappMessage({
      storeName,
      productName: product.name,
      packageLabel: selectedPkg?.label,
      quantity,
      totalPrice: total,
      currencySymbol,
      customInputs: labeledInputs,
    })
  );

  const deliveryLabel =
    product.delivery_method === 'digital_code'
      ? 'Digital Code / Credentials in Order Details'
      : product.delivery_method === 'api_future'
      ? 'Automated Top-up Fulfillment'
      : 'Verified Manual Fulfillment';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div className="relative w-full max-w-4xl rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-10 p-2 rounded-lg bg-white/90 border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shadow-xs transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column: Media & Instructions */}
          <div className="lg:col-span-5 bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
            <div className="aspect-square sm:aspect-[4/3] w-full overflow-hidden bg-slate-100">
              <SafeImage src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
            </div>

            <div className="p-5 sm:p-6 space-y-4 flex-1">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{product.category_name || 'Digital Catalog'}</span>
                  {product.subcategory_name && (
                    <>
                      <span aria-hidden="true">/</span>
                      <span>{product.subcategory_name}</span>
                    </>
                  )}
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-2.5 text-xs text-slate-700">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Estimated delivery: {product.estimated_delivery}</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{deliveryLabel}</span>
                </div>
              </div>

              {product.instructions && (
                <div className="pt-4 border-t border-slate-200">
                  <h4 className="text-xs font-semibold text-slate-900 mb-1.5">Order Instructions</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{product.instructions}</p>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Contiguous Purchase Module */}
          <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-6 bg-white">
            <div className="space-y-5">
              <div>
                <h2 id="pdp-title" className="text-xl sm:text-2xl font-bold text-slate-900 pr-8">
                  {product.name}
                </h2>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="text-2xl font-bold text-blue-600 tabular-nums">
                    {formatMoney(unitPrice, currencySymbol)}
                  </span>
                  {rawDiscount !== null && rawDiscount < rawPrice && (
                    <span className="text-sm text-slate-400 line-through tabular-nums">
                      {formatMoney(rawPrice, currencySymbol)}
                    </span>
                  )}
                  <span className="text-xs font-medium text-slate-500">
                    {isOutOfStock ? 'Out of stock' : 'Ready for order'}
                  </span>
                </div>
              </div>

              {/* Package Selector */}
              {product.packages.length > 0 && (
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Select Package / Plan
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {product.packages.map((pkg) => {
                      const active = selectedPkg?.id === pkg.id;
                      const pkgPrice =
                        pkg.discount_price !== null && pkg.discount_price < pkg.price
                          ? pkg.discount_price
                          : pkg.price;
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => setSelectedPkgId(pkg.id)}
                          className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-left transition-all ${
                            active
                              ? 'border-blue-500 bg-sky-50 text-slate-900 ring-1 ring-blue-500/20'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{pkg.label}</div>
                            <div className="text-[11px] text-slate-500 truncate">{pkg.duration_or_amount}</div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-xs font-bold text-blue-600 tabular-nums">
                              {formatMoney(pkgPrice, currencySymbol)}
                            </span>
                            {active && <Check className="w-3.5 h-3.5 text-blue-600" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Dynamic Product-Specific Input Fields */}
              {product.required_fields.length > 0 && (
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    Delivery &amp; Account Details <span className="text-slate-400 font-normal">(optional or send in WhatsApp)</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {product.required_fields.map((field) => (
                      <div key={field.key} className={product.required_fields.length === 1 ? 'sm:col-span-2' : ''}>
                        <label
                          htmlFor={`field-${field.key}`}
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          {field.label}
                        </label>
                        {field.type === 'select' && field.options ? (
                          <select
                            id={`field-${field.key}`}
                            value={customInputs[field.key] || ''}
                            onChange={(e) =>
                              setCustomInputs((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                          >
                            <option value="">{field.placeholder || 'Select an option'}</option>
                            {field.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            id={`field-${field.key}`}
                            type={field.type === 'email' ? 'email' : field.type === 'number' ? 'number' : 'text'}
                            value={customInputs[field.key] || ''}
                            onChange={(e) =>
                              setCustomInputs((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            placeholder={field.placeholder}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Quantity Stepper */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                <div>
                  <span className="text-xs font-semibold text-slate-700">Quantity</span>
                  <p className="text-xs text-slate-500">
                    Total payable:{' '}
                    <span className="text-blue-600 font-bold tabular-nums">
                      {formatMoney(total, currencySymbol)}
                    </span>
                  </p>
                </div>
                <div className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="p-2 text-slate-600 hover:text-slate-900"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-3 text-sm font-semibold tabular-nums text-slate-900">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    aria-label="Increase quantity"
                    className="p-2 text-slate-600 hover:text-slate-900"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

            </div>

            {/* Direct WhatsApp Purchase Action */}
            <div className="pt-2">
              {isOutOfStock ? (
                <button
                  type="button"
                  disabled
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-slate-200 text-slate-500 text-sm font-semibold cursor-not-allowed"
                >
                  <span>Out of Stock</span>
                </button>
              ) : (
                <a
                  href={whatsappOrderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-all shadow-sm"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{product.product_type === 'game_topup' ? 'Top-up Now on WhatsApp' : 'Buy Now on WhatsApp'}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
