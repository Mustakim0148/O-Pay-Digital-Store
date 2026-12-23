import React, { useState } from 'react';
import { CheckCircle2, Copy, CreditCard, ShieldCheck, X } from 'lucide-react';
import { apiFetch, formatMoney } from '../lib/api';
import type { Order, PaymentMethod, User } from '../types';
import type { PurchaseSelection } from './ProductDetailModal';

interface CheckoutModalProps {
  open: boolean;
  directSelection: PurchaseSelection | null;
  paymentMethods: PaymentMethod[];
  currencySymbol: string;
  user: User;
  onClose: () => void;
  onOrderCompleted: (order: Order) => void;
  onViewOrderDashboard: () => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  open,
  directSelection,
  paymentMethods,
  currencySymbol,
  user,
  onClose,
  onOrderCompleted,
  onViewOrderDashboard,
}) => {
  const [selectedCode, setSelectedCode] = useState<string>(paymentMethods[0]?.code || 'bkash');
  const [customerPhone, setCustomerPhone] = useState(user.phone || '');
  const [step, setStep] = useState<'review' | 'pay' | 'confirmed'>('review');
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [transactionId, setTransactionId] = useState('');
  const [senderNumber, setSenderNumber] = useState(user.phone || '');
  const [paymentNote, setPaymentNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const activeMethod = paymentMethods.find((m) => m.code === selectedCode) || paymentMethods[0];

  let summarySubtotal = 0;
  let summaryDiscount = 0;
  let summaryItems: Array<{ name: string; pkg: string; qty: number; price: number; inputs: Record<string, string> }> = [];

  if (directSelection) {
    const p = directSelection.product;
    const pkg = directSelection.packageItem;
    const orig = pkg ? pkg.price : p.price;
    const disc = pkg ? pkg.discount_price : p.discount_price;
    const unit = disc !== null && disc < orig ? disc : orig;
    summarySubtotal = orig * directSelection.quantity;
    summaryDiscount = Math.max(0, orig - unit) * directSelection.quantity;
    summaryItems = [
      {
        name: p.name,
        pkg: pkg?.label || 'Standard',
        qty: directSelection.quantity,
        price: unit * directSelection.quantity,
        inputs: directSelection.customInputs,
      },
    ];
  }

  const finalTotal = Math.max(0, summarySubtotal - summaryDiscount);

  const handleCreateOrder = async () => {
    if (!activeMethod || !directSelection) {
      setError('No active payment method or product selection available.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const payload = {
        mode: 'direct',
        payment_method_code: activeMethod.code,
        customer_phone: customerPhone,
        item: {
          product_id: directSelection.product.id,
          package_id: directSelection.packageItem?.id || null,
          quantity: directSelection.quantity,
          custom_inputs: directSelection.customInputs,
        },
      };

      const res = await apiFetch<{ order: Order }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setCreatedOrder(res.order);
      onOrderCompleted(res.order);
      setStep('pay');
    } catch (err: any) {
      setError(err.message || 'Could not create order.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdOrder) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ order: Order }>(`/api/orders/${createdOrder.id}/submit-payment`, {
        method: 'POST',
        body: JSON.stringify({
          transaction_id: transactionId,
          sender_number: senderNumber,
          payment_note: paymentNote,
        }),
      });
      setCreatedOrder(res.order);
      setStep('confirmed');
    } catch (err: any) {
      setError(err.message || 'Could not submit payment verification.');
    } finally {
      setLoading(false);
    }
  };

  const copyAccount = () => {
    if (!activeMethod?.account_number) return;
    navigator.clipboard?.writeText(activeMethod.account_number);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-2xl rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              {step === 'review'
                ? 'Confirm Order & Select Payment Method'
                : step === 'pay'
                ? `Submit Payment · ${createdOrder?.order_number}`
                : `Order Received · ${createdOrder?.order_number}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {step === 'review' && (
            <>
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-700">Order Summary</h3>
                <div className="rounded-xl border border-slate-200 bg-slate-50 divide-y divide-slate-200">
                  {summaryItems.map((it, idx) => (
                    <div key={idx} className="p-3.5 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {it.name} <span className="text-slate-500 font-normal">× {it.qty}</span>
                        </p>
                        <p className="text-xs text-slate-500">{it.pkg}</p>
                        {Object.keys(it.inputs).length > 0 && (
                          <p className="text-[11px] text-slate-600 mt-1 font-mono">
                            {Object.entries(it.inputs)
                              .map(([k, v]) => `${k}: ${v}`)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                      <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                        {formatMoney(it.price, currencySymbol)}
                      </span>
                    </div>
                  ))}
                  <div className="p-3.5 flex items-center justify-between text-sm font-bold text-slate-900 bg-white rounded-b-xl">
                    <span>Payable Total</span>
                    <span className="text-base tabular-nums text-blue-600">{formatMoney(finalTotal, currencySymbol)}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Contact Phone Number
                </label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="e.g. 017XXXXXXXX"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Bangladesh Payment Method
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {paymentMethods.map((pm) => {
                    const active = activeMethod?.code === pm.code;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setSelectedCode(pm.code)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          active
                            ? 'border-blue-500 bg-sky-50 text-slate-900 ring-1 ring-blue-500/20'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-sm font-semibold">{pm.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{pm.account_type}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleCreateOrder}
                  className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
                >
                  {loading ? 'Creating Order...' : 'Confirm Order & View Payment Instructions'}
                </button>
              </div>
            </>
          )}

          {step === 'pay' && createdOrder && activeMethod && (
            <form onSubmit={handleSubmitPayment} className="space-y-5">
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500">Order Number</p>
                    <p className="text-sm font-mono font-bold text-slate-900">{createdOrder.order_number}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Exact Amount Due</p>
                    <p className="text-lg font-bold text-blue-600 tabular-nums">
                      {formatMoney(createdOrder.total_amount, currencySymbol)}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-sky-200/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-600">
                        {activeMethod.name} · {activeMethod.account_type}
                      </p>
                      <p className="text-base font-mono font-bold text-slate-900 mt-0.5">
                        {activeMethod.account_number}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={copyAccount}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-600"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed pt-1">
                    {activeMethod.instructions}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Transaction ID (TrxID) *
                  </label>
                  <input
                    type="text"
                    required
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="e.g. BL74K92MPX"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Sender Mobile / Account *
                  </label>
                  <input
                    type="text"
                    required
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    placeholder="e.g. 017XXXXXXXX"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Optional Payment Note
                </label>
                <input
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="Any additional reference"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>

              {error && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Orders enter Payment Review until verified by an administrator.</span>
                </p>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white whitespace-nowrap shrink-0 shadow-sm disabled:opacity-50"
                >
                  {loading ? 'Submitting...' : 'Submit Payment Verification'}
                </button>
              </div>
            </form>
          )}

          {step === 'confirmed' && createdOrder && (
            <div className="py-4 text-center space-y-5">
              <div className="w-12 h-12 rounded-full bg-sky-50 border border-sky-200 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6 text-blue-600" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-slate-900">Payment Submitted for Review</h3>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Order <span className="font-mono font-bold text-slate-900">{createdOrder.order_number}</span> is now in{' '}
                  <span className="text-amber-700 font-semibold">Payment Review</span>. Once verified, your digital product will be delivered in your account dashboard.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs space-y-1.5 max-w-md mx-auto">
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Method</span>
                  <span className="text-slate-900 font-semibold">{createdOrder.payment_method_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Transaction ID</span>
                  <span className="text-slate-900 font-mono">{createdOrder.transaction_id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Amount</span>
                  <span className="text-blue-600 font-bold tabular-nums">
                    {formatMoney(createdOrder.total_amount, currencySymbol)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Back to Store
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewOrderDashboard();
                  }}
                  className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-sm"
                >
                  Track My Order
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
