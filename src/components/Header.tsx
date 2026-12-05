import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { OPayLogo } from './OPayLogo';
import type { User } from '../types';

export type ActivePage =
  | 'home'
  | 'catalog'
  | 'topups'
  | 'subscriptions'
  | 'offers'
  | 'contact'
  | 'faq'
  | 'terms'
  | 'privacy'
  | 'refund'
  | 'dashboard';

interface HeaderProps {
  storeName: string;
  logoUrl?: string;
  activePage: ActivePage;
  onNavigate: (page: ActivePage) => void;
  user: User | null;
  unreadNotifications: number;
  onOpenAuth: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  storeName,
  logoUrl,
  activePage,
  onNavigate,
  user,
  unreadNotifications,
  onOpenAuth,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ id: ActivePage; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'catalog', label: 'Services' },
    { id: 'contact', label: 'Contact Us' },
  ];

  const handleLinkClick = (page: ActivePage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const userInitial = user?.name?.trim()?.charAt(0)?.toUpperCase() || 'U';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: O-Pay Official Logo */}
        <button
          type="button"
          onClick={() => handleLinkClick('home')}
          aria-label={`${storeName} Home`}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-full shrink-0"
        >
          <OPayLogo storeName={storeName} logoUrl={logoUrl} size="header" />
        </button>

        {/* Zone 2: Clean Single-Line Navigation (Home, Services, Contact Us) */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const active =
              activePage === item.id ||
              (item.id === 'catalog' &&
                (activePage === 'topups' || activePage === 'subscriptions' || activePage === 'offers'));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleLinkClick(item.id)}
                className={`text-sm font-semibold whitespace-nowrap shrink-0 transition-colors pb-1 border-b-2 ${
                  active
                    ? 'text-blue-600 border-blue-600'
                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Account Avatar / Login & Mobile Menu */}
        <div className="flex items-center gap-2.5 shrink-0">

          {user ? (
            <button
              type="button"
              onClick={() => handleLinkClick('dashboard')}
              aria-label="Customer account dashboard"
              className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/50 transition-colors whitespace-nowrap shrink-0 shadow-2xs"
            >
              <span className="w-7 h-7 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {userInitial}
              </span>
              <span className="text-xs font-semibold text-slate-800 max-w-[96px] truncate hidden sm:inline">
                {user.name.split(' ')[0]}
              </span>
              {unreadNotifications > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-sky-100 text-blue-700 text-[10px] font-bold tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 transition-all shadow-xs whitespace-nowrap shrink-0"
            >
              Login / Register
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            className="md:hidden p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3 shadow-md">
          <div className="grid grid-cols-1 gap-1.5">
            {navItems.map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleLinkClick(item.id)}
                  className={`text-left px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-sky-50 text-blue-600 border border-sky-200'
                      : 'text-slate-700 bg-slate-50 border border-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {user && (
            <div className="pt-2.5 border-t border-slate-200 flex items-center justify-end">
              <button
                type="button"
                onClick={() => handleLinkClick('dashboard')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                My Account Dashboard
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
