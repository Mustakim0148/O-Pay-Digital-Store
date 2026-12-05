import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  KeyRound,
  LogOut,
  MessageSquare,
  Package,
  Send,
  Star,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch, formatDateTime, formatMoney } from '../lib/api';
import type { NotificationItem, Order, PaymentMethod, SupportTicket, User } from '../types';

interface CustomerDashboardProps {
  user: User;
  currencySymbol: string;
  paymentMethods: PaymentMethod[];
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
  onNotificationsRead: () => void;
}

type TabKey = 'orders' | 'notifications' | 'support' | 'profile';

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  user,
  currencySymbol,
  paymentMethods,
  onUserUpdated,
  onLogout,
  onNotificationsRead,
}) => {
  const [tab, setTab] = useState<TabKey>('orders');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);

  const [txId, setTxId] = useState('');
  const [senderNum, setSenderNum] = useState(user.phone || '');
  const [payNote, setPayNote] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  const [ticketOrderId, setTicketOrderId] = useState<string>('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMsg, setTicketMsg] = useState('');

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewProductId, setReviewProductId] = useState<number | null>(null);

  const [profName, setProfName] = useState(user.name);
  const [profPhone, setProfPhone] = useState(user.phone);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [ordRes, notifRes, tickRes] = await Promise.all([
        apiFetch<{ orders: Order[] }>('/api/store/orders'),
        apiFetch<{ notifications: NotificationItem[] }>('/api/store/notifications'),
        apiFetch<{ tickets: SupportTicket[] }>('/api/store/support'),
      ]);
      setOrders(ordRes.orders);
      setNotifications(notifRes.notifications);
      setTickets(tickRes.tickets);
      if (selectedOrder) {
        const refreshed = ordRes.orders.find((o) => o.id === selectedOrder.id) || null;
        setSelectedOrder(refreshed);
      } else if (ordRes.orders.length > 0) {
        setSelectedOrder(ordRes.orders[0]);
      }
    } catch {
      // ignore transient
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const filteredOrders = orders.filter((o) =>
    statusFilter === 'All' ? true : o.order_status === statusFilter
  );

  const handleSubmitOrderPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setActionErr('');
    setActionMsg('');
    try {
      const res = await apiFetch<{ order: Order }>(`/api/store/orders/${selectedOrder.id}/submit-payment`, {
        method: 'POST',
        body: JSON.stringify({
          transaction_id: txId,
          sender_number: senderNum,
          payment_note: payNote,
        }),
      });
      setSelectedOrder(res.order);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setTxId('');
      setPayNote('');
      setActionMsg('Payment details submitted for admin verification.');
    } catch (err: any) {
      setActionErr(err.message || 'Could not submit payment.');
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionErr('');
    setActionMsg('');
    try {
      await apiFetch('/api/store/support', {
        method: 'POST',
        body: JSON.stringify({
          order_id: ticketOrderId ? Number(ticketOrderId) : null,
          subject: ticketSubject,
          message: ticketMsg,
        }),
      });
      setTicketSubject('');
      setTicketMsg('');
      setActionMsg('Support request submitted.');
      await loadDashboardData();
    } catch (err: any) {
      setActionErr(err.message || 'Failed to submit ticket.');
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionErr('');
    setActionMsg('');
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: profName, phone: profPhone }),
      });
      onUserUpdated(res.user);
      setActionMsg('Profile updated.');
    } catch (err: any) {
      setActionErr(err.message || 'Failed to update profile.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionErr('');
    setActionMsg('');
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPw, newPassword: newPw }),
      });
      setCurPw('');
      setNewPw('');
      setActionMsg('Password changed successfully.');
    } catch (err: any) {
      setActionErr(err.message || 'Could not update password.');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewProductId) return;
    setActionErr('');
    setActionMsg('');
    try {
      await apiFetch('/api/store/reviews', {
        method: 'POST',
        body: JSON.stringify({
          product_id: reviewProductId,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });
      setReviewComment('');
      setReviewProductId(null);
      setActionMsg('Thank you! Your verified review has been published.');
    } catch (err: any) {
      setActionErr(err.message || 'Could not post review.');
    }
  };

  const markAllRead = async () => {
    await apiFetch('/api/store/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    onNotificationsRead();
  };

  const statusColor = (status: string) => {
    switch (status) {
      case 'Completed':
      case 'Paid':
        return 'text-emerald-600';
      case 'Payment Review':
      case 'Processing':
        return 'text-amber-600';
      case 'Cancelled':
      case 'Refunded':
        return 'text-rose-600';
      default:
        return 'text-blue-600';
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Account Dashboard</h1>
          <p className="text-xs text-slate-500 mt-1">
            {user.name} · {user.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'orders' as TabKey, label: 'My Orders', icon: Package },
            { id: 'notifications' as TabKey, label: `Notifications (${unreadCount})`, icon: Bell },
            { id: 'support' as TabKey, label: 'Support Requests', icon: MessageSquare },
            { id: 'profile' as TabKey, label: 'Profile & Password', icon: UserIcon },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setActionErr('');
                  setActionMsg('');
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === item.id
                    ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-600 hover:bg-rose-100"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {actionErr && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
          {actionErr}
        </div>
      )}
      {actionMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-700">
          {actionMsg}
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {[
              'All',
              'Pending Payment',
              'Payment Review',
              'Paid',
              'Processing',
              'Completed',
              'Cancelled',
            ].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">Loading your orders...</div>
          ) : filteredOrders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-2 shadow-xs">
              <p className="text-sm font-semibold text-slate-900">No orders found in this status</p>
              <p className="text-xs text-slate-500">
                Browse the O-Pay store to place a game top-up or subscription order.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-2.5">
                {filteredOrders.map((order) => {
                  const active = selectedOrder?.id === order.id;
                  return (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => setSelectedOrder(order)}
                      className={`w-full text-left p-4 rounded-xl border transition-all shadow-2xs ${
                        active
                          ? 'border-blue-500 bg-sky-50/70'
                          : 'border-slate-200 bg-white hover:border-sky-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-bold text-slate-900">
                          {order.order_number}
                        </span>
                        <span className={`text-xs font-semibold ${statusColor(order.order_status)}`}>
                          {order.order_status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 truncate">
                        {order.items.map((it) => `${it.product_name} (${it.package_label})`).join(', ')}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                        <span>{formatDateTime(order.created_at)}</span>
                        <span className="text-blue-600 font-bold tabular-nums">
                          {formatMoney(order.total_amount, currencySymbol)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-7">
                {selectedOrder && (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6 shadow-xs">
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                      <div>
                        <p className="text-xs text-slate-500">Order Reference</p>
                        <h2 className="text-lg font-mono font-bold text-slate-900">
                          {selectedOrder.order_number}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Placed {formatDateTime(selectedOrder.created_at)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className={`text-sm font-bold ${statusColor(selectedOrder.order_status)}`}>
                          {selectedOrder.order_status}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 capitalize">
                          Payment: {selectedOrder.payment_status.replace('_', ' ')}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-slate-700">Purchased Items</h3>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 divide-y divide-slate-200">
                        {selectedOrder.items.map((item) => (
                          <div key={item.id} className="p-3.5 flex items-start justify-between gap-4">
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {item.product_name} × {item.quantity}
                              </p>
                              <p className="text-xs text-slate-500">{item.package_label}</p>
                              {Object.keys(item.custom_inputs).length > 0 && (
                                <div className="mt-1.5 text-xs font-mono text-slate-700 space-y-0.5">
                                  {Object.entries(item.custom_inputs).map(([k, v]) => (
                                    <div key={k}>
                                      <span className="text-slate-500">{k}:</span> {v}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div className="text-right space-y-1">
                              <span className="text-sm font-bold text-slate-900 tabular-nums block">
                                {formatMoney(item.unit_price * item.quantity, currencySymbol)}
                              </span>
                              {selectedOrder.order_status === 'Completed' && (
                                <button
                                  type="button"
                                  onClick={() => setReviewProductId(item.product_id)}
                                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 underline"
                                >
                                  Write Review
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {selectedOrder.delivery_info && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Digital Delivery Details (Private to Your Account)</span>
                        </div>
                        <p className="text-sm font-mono text-slate-900 whitespace-pre-line">
                          {selectedOrder.delivery_info}
                        </p>
                      </div>
                    )}

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">Payment Method</span>
                        <span className="text-slate-900 font-semibold">{selectedOrder.payment_method_name}</span>
                      </div>
                      {selectedOrder.transaction_id && (
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500">Submitted Transaction ID</span>
                          <span className="text-slate-900 font-mono">{selectedOrder.transaction_id}</span>
                        </div>
                      )}
                      {selectedOrder.admin_notes && (
                        <div className="text-xs text-amber-700 pt-1 border-t border-slate-200">
                          Admin Note: {selectedOrder.admin_notes}
                        </div>
                      )}

                      {(selectedOrder.order_status === 'Pending Payment' ||
                        selectedOrder.payment_status === 'rejected') && (
                        <form onSubmit={handleSubmitOrderPayment} className="pt-3 border-t border-slate-200 space-y-3">
                          <p className="text-xs font-semibold text-slate-900">
                            Submit Payment Confirmation
                          </p>
                          {(() => {
                            const pm = paymentMethods.find(
                              (m) => m.code === selectedOrder.payment_method_code
                            );
                            return pm ? (
                              <p className="text-xs text-slate-600">
                                Send {formatMoney(selectedOrder.total_amount, currencySymbol)} to{' '}
                                <span className="font-mono font-bold text-slate-900">{pm.account_number}</span> ({pm.account_type})
                              </p>
                            ) : null;
                          })()}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                              type="text"
                              required
                              value={txId}
                              onChange={(e) => setTxId(e.target.value)}
                              placeholder="Transaction ID (TrxID)"
                              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-500 focus:outline-none"
                            />
                            <input
                              type="text"
                              required
                              value={senderNum}
                              onChange={(e) => setSenderNum(e.target.value)}
                              placeholder="Sender Number"
                              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-500 focus:outline-none"
                            />
                          </div>
                          <input
                            type="text"
                            value={payNote}
                            onChange={(e) => setPayNote(e.target.value)}
                            placeholder="Optional note"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="px-4 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs"
                          >
                            Submit TrxID for Verification
                          </button>
                        </form>
                      )}
                    </div>

                    {reviewProductId && (
                      <form
                        onSubmit={handleSubmitReview}
                        className="rounded-xl border border-sky-200 bg-sky-50 p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-semibold text-slate-900">Rate Your Purchase</h4>
                          <button
                            type="button"
                            onClick={() => setReviewProductId(null)}
                            className="text-xs text-slate-500 hover:text-slate-900"
                          >
                            Cancel
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setReviewRating(star)}
                              className="p-1"
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  star <= reviewRating ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                        <textarea
                          rows={2}
                          required
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Share your delivery experience..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs"
                        >
                          Publish Review
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Order &amp; Account Notifications</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Mark all as read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {notifications.map((n) => (
                <div key={n.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className={`text-sm font-semibold ${n.is_read ? 'text-slate-600' : 'text-slate-900'}`}>
                      {n.title}
                    </p>
                    <p className="text-xs text-slate-500">{n.message}</p>
                  </div>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {formatDateTime(n.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateTicket}
            className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4 h-fit shadow-xs"
          >
            <h2 className="text-base font-bold text-slate-900">New Order Support Request</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Related Order (Optional)</label>
              <select
                value={ticketOrderId}
                onChange={(e) => setTicketOrderId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">General Inquiry</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.order_number} · {o.order_status}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
              <input
                type="text"
                required
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
              <textarea
                rows={4}
                required
                value={ticketMsg}
                onChange={(e) => setTicketMsg(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Request</span>
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Your Support Tickets</h2>
            {tickets.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">No support tickets submitted.</p>
            ) : (
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div key={t.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{t.subject}</span>
                      <span className="text-xs font-semibold text-blue-600 capitalize">
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                    {t.order_number && (
                      <p className="text-[11px] font-mono text-slate-500">Order: {t.order_number}</p>
                    )}
                    <p className="text-xs text-slate-600">{t.message}</p>
                    {t.admin_reply && (
                      <div className="pt-2 border-t border-slate-200 text-xs text-emerald-700">
                        Admin Reply: {t.admin_reply}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form
            onSubmit={handleUpdateProfile}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs"
          >
            <h2 className="text-base font-bold text-slate-900">Profile Details</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={profName}
                onChange={(e) => setProfName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                disabled
                value={user.email}
                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                value={profPhone}
                onChange={(e) => setProfPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs"
            >
              Save Profile
            </button>
          </form>

          <form
            onSubmit={handleChangePassword}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">Change Password</h2>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (8+ characters)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs"
            >
              Update Password
            </button>
          </form>
        </div>
      )}
    </section>
  );
};
