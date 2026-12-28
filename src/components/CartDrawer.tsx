import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { SafeImage } from './SafeImage';
import { formatMoney } from '../lib/api';
import type { CartItem } from '../types';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  currencySymbol: string;
  onClose: () => void;
  onUpdateQty: (itemId: number | string, qty: number) => void;
  onRemoveItem: (itemId: number | string) => void;
  onCheckout: () => void;
}

export function computeCartTotals(items: CartItem[]) {
  let subtotal = 0;
  let discountTotal = 0;

  for (const item of items) {
    const prod = item.product;
    if (!prod) continue;
    const pkg = prod.packages.find((p) => p.id === item.package_id) || prod.packages[0] || null;
    const orig = pkg ? pkg.price : prod.price;
    const disc = pkg ? pkg.discount_price : prod.discount_price;
    const effective = disc !== null && disc < orig ? disc : orig;

    subtotal += orig * item.quantity;
    discountTotal += Math.max(0, orig - effective) * item.quantity;
  }

  return {
    subtotal,
    discountTotal,
    finalAmount: Math.max(0, subtotal - discountTotal),
  };
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  items,
  currencySymbol,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onCheckout,
}) => {
  if (!open) return null;

  const { subtotal, discountTotal, finalAmount } = computeCartTotals(items);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs" role="dialog" aria-modal="true">
      <div className="w-full max-w-md bg-white text-slate-900 border-l border-slate-200 h-full flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Shopping Cart ({items.length})</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
              <div className="w-12 h-12 rounded-full bg-sky-50 flex items-center justify-center">
                <ShoppingBag className="w-6 h-6 text-sky-500" strokeWidth={1.75} />
              </div>
              <p className="text-sm font-semibold text-slate-900">Your shopping cart is empty</p>
              <p className="text-xs text-slate-500 max-w-[26ch]">
                Browse game top-ups or premium subscriptions to add packages here.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 px-4 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            items.map((item) => {
              const prod = item.product;
              if (!prod) return null;
              const pkg = prod.packages.find((p) => p.id === item.package_id) || prod.packages[0] || null;
              const orig = pkg ? pkg.price : prod.price;
              const disc = pkg ? pkg.discount_price : prod.discount_price;
              const unit = disc !== null && disc < orig ? disc : orig;

              return (
                <div
                  key={item.id}
                  className="flex gap-3.5 pb-4 border-b border-slate-200 last:border-b-0"
                >
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                    <SafeImage src={prod.image_url} alt={prod.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">{prod.name}</h3>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        aria-label={`Remove ${prod.name}`}
                        className="text-slate-400 hover:text-rose-600 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {pkg && <p className="text-xs text-slate-500 truncate">{pkg.label}</p>}
                    {Object.keys(item.custom_inputs || {}).length > 0 && (
                      <p className="text-[11px] text-slate-500 truncate font-mono">
                        {Object.entries(item.custom_inputs)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(' · ')}
                      </p>
                    )}
                    <div className="pt-1.5 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.id, Math.max(1, item.quantity - 1))}
                          className="p-1 text-slate-500 hover:text-slate-900"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 text-xs font-semibold tabular-nums text-slate-900">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.id, Math.min(20, item.quantity + 1))}
                          className="p-1 text-slate-500 hover:text-slate-900"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-sm font-bold text-blue-600 tabular-nums">
                        {formatMoney(unit * item.quantity, currencySymbol)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <div className="p-6 border-t border-slate-200 bg-slate-50 space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatMoney(subtotal, currencySymbol)}</span>
              </div>
              {discountTotal > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Discount</span>
                  <span className="tabular-nums">-{formatMoney(discountTotal, currencySymbol)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total</span>
                <span className="tabular-nums text-blue-600">{formatMoney(finalAmount, currencySymbol)}</span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Continue Shopping
              </button>
              <button
                type="button"
                onClick={onCheckout}
                className="flex-1 px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs"
              >
                Checkout
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
