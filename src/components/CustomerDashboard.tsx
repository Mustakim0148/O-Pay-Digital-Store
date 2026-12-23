import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  KeyRound,
  LogOut,
  MailOpen,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch, formatDateTime, getWhatsappUrl } from '../lib/api';
import type { NotificationItem, SupportTicket, User } from '../types';

interface CustomerDashboardProps {
  user: User;
  whatsappNumber?: string;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
  onNotificationsRead: () => void;
  onUnreadCountChange?: (count: number) => void;
}

type TabKey = 'notifications' | 'support' | 'profile';
type NotifFilter = 'all' | 'unread' | 'read';
type TicketFilter = 'all' | 'open' | 'in_progress' | 'resolved';

const QUICK_SUBJECTS = [
  'Payment Issue',
  'Order Delay',
  'Account Activation',
  'Refund Request',
  'General Help',
];

const TICKET_STATUS_META: Record<
  SupportTicket['status'],
  { label: string; badgeClass: string; dotClass: string }
> = {
  open: {
    label: 'Open',
    badgeClass: 'bg-sky-50 border-sky-200 text-sky-700',
    dotClass: 'bg-sky-500',
  },
  in_progress: {
    label: 'In Progress',
    badgeClass: 'bg-amber-50 border-amber-200 text-amber-700',
    dotClass: 'bg-amber-500',
  },
  resolved: {
    label: 'Resolved',
    badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    dotClass: 'bg-emerald-500',
  },
};

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatDateTime(iso);
}

function getNotificationCategory(title: string): 'reply' | 'payment' | 'general' {
  const lower = title.toLowerCase();
  if (lower.includes('support reply') || lower.includes('ticket')) return 'reply';
  if (lower.includes('payment') || lower.includes('order')) return 'payment';
  return 'general';
}

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  user,
  whatsappNumber = '+8801540376510',
  onUserUpdated,
  onLogout,
  onNotificationsRead,
  onUnreadCountChange,
}) => {
  const [tab, setTab] = useState<TabKey>('notifications');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  // Notifications UX state
  const [notifFilter, setNotifFilter] = useState<NotifFilter>('all');
  const [togglingNotifId, setTogglingNotifId] = useState<number | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  // Support Requests UX state
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMsg, setTicketMsg] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [ticketFilter, setTicketFilter] = useState<TicketFilter>('all');
  const [ticketSearch, setTicketSearch] = useState('');
  const [expandedTicketId, setExpandedTicketId] = useState<number | null>(null);
  const [copiedTicketId, setCopiedTicketId] = useState<number | null>(null);

  // Profile UX state
  const [profName, setProfName] = useState(user.name);
  const [profPhone, setProfPhone] = useState(user.phone);
  const [savingProfile, setSavingProfile] = useState(false);

  const syncUnreadCount = (list: NotificationItem[]) => {
    const count = list.filter((n) => !n.is_read).length;
    onUnreadCountChange?.(count);
    if (count === 0) {
      onNotificationsRead();
    }
  };

  const showToast = (msg: string) => {
    setActionErr('');
    setActionMsg(msg);
  };

  const loadDashboardData = async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const [notifRes, tickRes] = await Promise.all([
        apiFetch<{ notifications: NotificationItem[] }>('/api/store/notifications'),
        apiFetch<{ tickets: SupportTicket[] }>('/api/store/support'),
      ]);
      setNotifications(notifRes.notifications);
      syncUnreadCount(notifRes.notifications);
      setTickets(tickRes.tickets);
      setExpandedTicketId((prev) =>
        prev !== null ? prev : tickRes.tickets[0]?.id ?? null
      );
      if (isManualRefresh) {
        showToast('Notifications and support requests refreshed.');
      }
    } catch {
      if (isManualRefresh) {
        setActionErr('Could not refresh right now. Please try again.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMsg.trim()) return;
    setActionErr('');
    setActionMsg('');
    setSubmittingTicket(true);
    try {
      const created = await apiFetch<{ id: number }>('/api/store/support', {
        method: 'POST',
        body: JSON.stringify({
          order_id: null,
          subject: ticketSubject.trim(),
          message: ticketMsg.trim(),
        }),
      });
      setTicketSubject('');
      setTicketMsg('');
      setTicketFilter('all');
      setTicketSearch('');
      setExpandedTicketId(created?.id ?? null);
      showToast('Support request submitted! Our team will reply soon.');
      await loadDashboardData();
    } catch (err: any) {
      setActionErr(err.message || 'Failed to submit support request.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionErr('');
    setActionMsg('');
    setSavingProfile(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: profName, phone: profPhone }),
      });
      onUserUpdated(res.user);
      showToast('Profile updated.');
    } catch (err: any) {
      setActionErr(err.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleNotificationRead = async (item: NotificationItem) => {
    const nextRead = !item.is_read;
    setTogglingNotifId(item.id);
    setActionErr('');
    try {
      await apiFetch(`/api/store/notifications/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_read: nextRead }),
      });
      setNotifications((prev) => {
        const updated = prev.map((n) => (n.id === item.id ? { ...n, is_read: nextRead } : n));
        syncUnreadCount(updated);
        return updated;
      });
    } catch (err: any) {
      setActionErr(err.message || 'Could not update notification.');
    } finally {
      setTogglingNotifId(null);
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    setActionErr('');
    try {
      await apiFetch('/api/store/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => {
        const updated = prev.map((n) => ({ ...n, is_read: true }));
        syncUnreadCount(updated);
        return updated;
      });
      showToast('All notifications marked as read.');
    } catch (err: any) {
      setActionErr(err.message || 'Failed to mark notifications as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const copyTicketId = async (id: number) => {
    try {
      await navigator.clipboard.writeText(`#${id}`);
      setCopiedTicketId(id);
      setTimeout(() => setCopiedTicketId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );
  const readCount = notifications.length - unreadCount;

  const filteredNotifications = useMemo(() => {
    if (notifFilter === 'unread') return notifications.filter((n) => !n.is_read);
    if (notifFilter === 'read') return notifications.filter((n) => n.is_read);
    return notifications;
  }, [notifications, notifFilter]);

  const ticketCounts = useMemo(
    () => ({
      all: tickets.length,
      open: tickets.filter((t) => t.status === 'open').length,
      in_progress: tickets.filter((t) => t.status === 'in_progress').length,
      resolved: tickets.filter((t) => t.status === 'resolved').length,
    }),
    [tickets]
  );

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      const matchesStatus = ticketFilter === 'all' || t.status === ticketFilter;
      const matchesQuery =
        !q ||
        t.subject.toLowerCase().includes(q) ||
        t.message.toLowerCase().includes(q) ||
        (t.admin_reply || '').toLowerCase().includes(q) ||
        String(t.id).includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [tickets, ticketFilter, ticketSearch]);

  const repliedOpenCount = useMemo(
    () => tickets.filter((t) => Boolean(t.admin_reply) && t.status !== 'resolved').length,
    [tickets]
  );

  const baseWhatsappHref = getWhatsappUrl(whatsappNumber);
  const userInitial = user.name?.trim()?.charAt(0)?.toUpperCase() || 'U';

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-sky-500 to-blue-600 text-white text-base font-bold flex items-center justify-center shadow-xs shrink-0">
            {userInitial}
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">
              My Account Dashboard
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {user.name} · {user.email}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('notifications');
              setActionErr('');
              setActionMsg('');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'notifications'
                ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Notifications</span>
            {unreadCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none ${
                  tab === 'notifications'
                    ? 'bg-white/25 text-white'
                    : 'bg-sky-100 text-blue-700'
                }`}
              >
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('support');
              setActionErr('');
              setActionMsg('');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'support'
                ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Support Requests</span>
            {repliedOpenCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none ${
                  tab === 'support'
                    ? 'bg-white/25 text-white'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {repliedOpenCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('profile');
              setActionErr('');
              setActionMsg('');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'profile'
                ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span>Profile</span>
          </button>

          <button
            type="button"
            onClick={() => loadDashboardData(true)}
            disabled={refreshing}
            title="Refresh"
            aria-label="Refresh notifications and support requests"
            className="inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-blue-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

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
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {actionErr}
        </div>
      )}
      {actionMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700">
          {actionMsg}
        </div>
      )}

      {/* NOTIFICATIONS TAB */}
      {tab === 'notifications' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Account Notifications</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Updates from support replies and account activity.
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                disabled={markingAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-blue-700 transition-colors disabled:opacity-50 w-fit"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{markingAll ? 'Updating...' : 'Mark all as read'}</span>
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
            {(
              [
                { key: 'all' as NotifFilter, label: 'All', count: notifications.length },
                { key: 'unread' as NotifFilter, label: 'Unread', count: unreadCount },
                { key: 'read' as NotifFilter, label: 'Read', count: readCount },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setNotifFilter(f.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  notifFilter === f.key
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`tabular-nums text-[10px] ${
                    notifFilter === f.key ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {f.count}
                </span>
              </button>
            ))}
          </div>

          {loading ? (
            <p className="text-sm text-slate-500 py-10 text-center">Loading notifications...</p>
          ) : filteredNotifications.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                {notifFilter === 'unread' ? (
                  <CheckCheck className="w-5 h-5 text-emerald-500" />
                ) : (
                  <Bell className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">
                  {notifFilter === 'unread'
                    ? "You're all caught up!"
                    : notifFilter === 'read'
                    ? 'No read notifications yet'
                    : 'No notifications yet'}
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {notifFilter === 'unread'
                    ? 'You have read every notification in your account.'
                    : 'Replies to your support requests and important updates will show up here.'}
                </p>
              </div>
              {notifFilter === 'all' && (
                <button
                  type="button"
                  onClick={() => setTab('support')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-xs font-semibold text-blue-700 transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Open Support Requests</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredNotifications.map((n) => {
                const category = getNotificationCategory(n.title);
                const Icon =
                  category === 'reply' ? MessageSquare : category === 'payment' ? CreditCard : Bell;
                const iconStyle =
                  category === 'reply'
                    ? 'bg-emerald-50 text-emerald-600'
                    : category === 'payment'
                    ? 'bg-sky-50 text-blue-600'
                    : 'bg-slate-100 text-slate-600';

                return (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-4 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                      n.is_read
                        ? 'border-slate-200 bg-white'
                        : 'border-sky-200 bg-sky-50/45 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconStyle}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {!n.is_read && (
                            <span
                              className="w-2 h-2 rounded-full bg-blue-600 shrink-0"
                              aria-label="Unread"
                            />
                          )}
                          <p
                            className={`text-sm font-semibold leading-snug ${
                              n.is_read ? 'text-slate-700' : 'text-slate-900'
                            }`}
                          >
                            {n.title}
                          </p>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                          {n.message}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <span
                            title={formatDateTime(n.created_at)}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400"
                          >
                            <Clock className="w-3 h-3" />
                            <span>{formatRelativeTime(n.created_at)}</span>
                          </span>
                          {category === 'reply' && (
                            <button
                              type="button"
                              onClick={() => setTab('support')}
                              className="text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                            >
                              View ticket →
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={togglingNotifId === n.id}
                      onClick={() => handleToggleNotificationRead(n)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-600 hover:text-slate-900 transition-colors shrink-0 self-start disabled:opacity-50"
                    >
                      {n.is_read ? (
                        <>
                          <MailOpen className="w-3 h-3" />
                          <span>Mark unread</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3 h-3 text-blue-600" />
                          <span>Mark read</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUPPORT REQUESTS TAB */}
      {tab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* New Support Request Form */}
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleCreateTicket}
              className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 shadow-xs"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900">New Support Request</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Describe your issue and our team will reply here and notify you.
                </p>
              </div>

              {/* Quick Topic Presets */}
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                  <Sparkles className="w-3 h-3 text-sky-500" />
                  <span>Quick topics</span>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_SUBJECTS.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setTicketSubject(topic)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                        ticketSubject === topic
                          ? 'border-blue-500 bg-sky-50 text-blue-700'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="e.g. Payment verification delay"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Message</label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {ticketMsg.length}/1500
                  </span>
                </div>
                <textarea
                  rows={4}
                  required
                  maxLength={1500}
                  value={ticketMsg}
                  onChange={(e) => setTicketMsg(e.target.value)}
                  placeholder="Share your bKash/Nagad TrxID, product name, or any details that help us solve this quickly..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none resize-y"
                />
              </div>

              <button
                type="submit"
                disabled={submittingTicket}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs transition-all disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submittingTicket ? 'Sending Request...' : 'Send Request'}</span>
              </button>
            </form>

            {/* Instant WhatsApp Option */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-emerald-900">Need faster help?</p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Message our team directly on WhatsApp anytime.
                </p>
              </div>
              <a
                href={baseWhatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Support Tickets List */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Your Support Tickets</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Track status and read replies from the O-Pay team.
                </p>
              </div>
              <div className="relative w-full sm:w-52">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ticketSearch}
                  onChange={(e) => setTicketSearch(e.target.value)}
                  placeholder="Search tickets..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
              {(
                [
                  { key: 'all' as TicketFilter, label: 'All', count: ticketCounts.all },
                  { key: 'open' as TicketFilter, label: 'Open', count: ticketCounts.open },
                  {
                    key: 'in_progress' as TicketFilter,
                    label: 'In Progress',
                    count: ticketCounts.in_progress,
                  },
                  {
                    key: 'resolved' as TicketFilter,
                    label: 'Resolved',
                    count: ticketCounts.resolved,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setTicketFilter(f.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    ticketFilter === f.key
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{f.label}</span>
                  <span
                    className={`tabular-nums text-[10px] ${
                      ticketFilter === f.key ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {f.count}
                  </span>
                </button>
              ))}
            </div>

            {loading ? (
              <p className="text-sm text-slate-500 py-10 text-center">Loading tickets...</p>
            ) : filteredTickets.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {tickets.length === 0 ? 'No support tickets yet' : 'No matching tickets found'}
                </p>
                <p className="text-xs text-slate-500">
                  {tickets.length === 0
                    ? 'Submit a request on the left whenever you need assistance.'
                    : 'Try clearing your search or choosing another status filter.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredTickets.map((t) => {
                  const meta = TICKET_STATUS_META[t.status] || TICKET_STATUS_META.open;
                  const isExpanded = expandedTicketId === t.id;
                  const followUpText = `Hello O-Pay, following up on my support ticket #${t.id} (${t.subject}).`;
                  const whatsappFollowUp = `${baseWhatsappHref}${
                    baseWhatsappHref.includes('?') ? '&' : '?'
                  }text=${encodeURIComponent(followUpText)}`;

                  return (
                    <div
                      key={t.id}
                      className={`rounded-xl border transition-colors ${
                        isExpanded
                          ? 'border-sky-200 bg-white shadow-2xs'
                          : 'border-slate-200 bg-slate-50/70 hover:bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedTicketId(isExpanded ? null : t.id)}
                        className="w-full p-4 text-left flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">{t.subject}</span>
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${meta.badgeClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                              {meta.label}
                            </span>
                            {t.admin_reply && (
                              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                Replied
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-500">
                            <span className="font-mono">#{t.id}</span>
                            <span>·</span>
                            <span title={formatDateTime(t.created_at)}>
                              {formatRelativeTime(t.created_at)}
                            </span>
                            {t.order_number && (
                              <>
                                <span>·</span>
                                <span className="font-mono">Order {t.order_number}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 shrink-0 mt-0.5 transition-transform ${
                            isExpanded ? 'rotate-180 text-blue-600' : ''
                          }`}
                        />
                      </button>

                      {isExpanded && (
                        <div className="px-4 pb-4 pt-1 space-y-3 border-t border-slate-100">
                          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 space-y-1">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              Your Message
                            </p>
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                              {t.message}
                            </p>
                          </div>

                          {t.admin_reply ? (
                            <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 p-3 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                                  O-Pay Support Reply
                                </p>
                                <span className="text-[10px] text-emerald-600">
                                  {formatRelativeTime(t.updated_at)}
                                </span>
                              </div>
                              <p className="text-xs text-emerald-950 leading-relaxed whitespace-pre-line">
                                {t.admin_reply}
                              </p>
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-500 italic">
                              Waiting for a reply from our support team. You&apos;ll get a notification as soon as we respond.
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => copyTicketId(t.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-600 transition-colors"
                            >
                              {copiedTicketId === t.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span className="text-emerald-700">Copied #{t.id}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy ID</span>
                                </>
                              )}
                            </button>
                            <a
                              href={whatsappFollowUp}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700 transition-colors"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>Follow up on WhatsApp</span>
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PROFILE TAB */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form
            onSubmit={handleUpdateProfile}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs"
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
              disabled={savingProfile}
              className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 shadow-xs h-fit">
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
