import React, { useEffect, useState } from 'react';
import {
  Bell,
  KeyRound,
  LogOut,
  MessageSquare,
  Send,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '../lib/api';
import type { NotificationItem, SupportTicket, User } from '../types';

interface CustomerDashboardProps {
  user: User;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
  onNotificationsRead: () => void;
}

type TabKey = 'notifications' | 'support' | 'profile';

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  user,
  onUserUpdated,
  onLogout,
  onNotificationsRead,
}) => {
  const [tab, setTab] = useState<TabKey>('notifications');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);

  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMsg, setTicketMsg] = useState('');

  const [profName, setProfName] = useState(user.name);
  const [profPhone, setProfPhone] = useState(user.phone);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [notifRes, tickRes] = await Promise.all([
        apiFetch<{ notifications: NotificationItem[] }>('/api/store/notifications'),
        apiFetch<{ tickets: SupportTicket[] }>('/api/store/support'),
      ]);
      setNotifications(notifRes.notifications);
      setTickets(tickRes.tickets);
    } catch {
      // ignore transient
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionErr('');
    setActionMsg('');
    try {
      await apiFetch('/api/store/support', {
        method: 'POST',
        body: JSON.stringify({
          order_id: null,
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

  const markAllRead = async () => {
    await apiFetch('/api/store/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    onNotificationsRead();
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
            { id: 'notifications' as TabKey, label: `Notifications (${unreadCount})`, icon: Bell },
            { id: 'support' as TabKey, label: 'Support Requests', icon: MessageSquare },
            { id: 'profile' as TabKey, label: 'Profile', icon: UserIcon },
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

      {tab === 'notifications' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Account Notifications</h2>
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
          {loading ? (
            <p className="text-sm text-slate-500 py-8 text-center">Loading notifications...</p>
          ) : notifications.length === 0 ? (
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
            <h2 className="text-base font-bold text-slate-900">New Support Request</h2>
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

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 shadow-xs h-fit">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">Google Account Security</h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your account is signed in with verified Google Authentication (<span className="font-mono">{user.email}</span>).
              Your profile, notifications, and support requests sync automatically across devices.
            </p>
          </div>
        </div>
      )}
    </section>
  );
};
