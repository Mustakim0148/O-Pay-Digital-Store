import React, { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AdminPanel } from '../src/components/AdminPanel';
import { firebaseAuth, signOutFirebase } from '../src/firebase';
import { isFirebaseAdminUser, syncFirebaseUserProfile } from '../src/lib/firestoreStore';
import { apiFetch, setApiBaseUrl, setAuthToken } from '../src/lib/api';
import type { User } from '../src/types';

declare global {
  interface Window {
    OPAY_STORE_URL?: string;
  }
}

const STORE_URL_STORAGE_KEY = 'opay_admin_store_url';

function normalizeUrl(raw: string): string {
  let cleaned = raw.trim().replace(/\/+$/, '');
  if (cleaned && !/^https?:\/\//i.test(cleaned)) {
    cleaned = `https://${cleaned}`;
  }
  return cleaned;
}

function isInvalidExternalUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (!lower) return false;
  if (/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(lower)) {
    return true;
  }
  if (lower.includes('://ais-dev-')) {
    return true;
  }
  return false;
}

function isRunningOnLocalhost(): boolean {
  return /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(window.location.hostname);
}

function readInitialStoreUrl(): string {
  const runningLocal = isRunningOnLocalhost();

  // 1. Check ?store=https://... query parameter for 1-click setup links
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = normalizeUrl(params.get('store') || '');
    if (fromQuery && (runningLocal || !isInvalidExternalUrl(fromQuery))) {
      window.localStorage.setItem(STORE_URL_STORAGE_KEY, fromQuery);
      return fromQuery;
    }
  } catch {
    // ignore URL/storage errors
  }

  // 2. Check previously saved URL in browser storage
  try {
    const saved = normalizeUrl(window.localStorage.getItem(STORE_URL_STORAGE_KEY) || '');
    if (saved) {
      if (!runningLocal && isInvalidExternalUrl(saved)) {
        window.localStorage.removeItem(STORE_URL_STORAGE_KEY);
      } else {
        return saved;
      }
    }
  } catch {
    // ignore storage errors
  }

  // 3. Fall back to config.js OPAY_STORE_URL
  const configured = normalizeUrl(
    typeof window.OPAY_STORE_URL === 'string' ? window.OPAY_STORE_URL : ''
  );
  if (configured && (runningLocal || !isInvalidExternalUrl(configured))) {
    return configured;
  }
  return '';
}

export default function StandaloneAdminApp() {
  const [storeUrl, setStoreUrl] = useState<string>(() => {
    const initial = readInitialStoreUrl();
    setApiBaseUrl(initial);
    return initial;
  });
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (fbUser) => {
      if (!fbUser) {
        setUser((prev) => (prev?.role === 'admin' ? prev : null));
        return;
      }
      let passUnlocked = false;
      try {
        passUnlocked =
          window.localStorage.getItem('opay_admin_pass_unlocked') === '1' ||
          window.sessionStorage.getItem('opay_admin_pass_unlocked') === '1';
      } catch {
        passUnlocked = false;
      }
      if (passUnlocked && (await isFirebaseAdminUser(fbUser))) {
        const profile = await syncFirebaseUserProfile(fbUser, true);
        const token = await fbUser.getIdToken();
        setAuthToken(token);
        setUser(profile);
      }
    });
    return unsub;
  }, []);

  const handleStoreUrlChange = (nextUrl: string) => {
    const cleaned = normalizeUrl(nextUrl);
    setStoreUrl(cleaned);
    setApiBaseUrl(cleaned);
    try {
      if (cleaned && (isRunningOnLocalhost() || !isInvalidExternalUrl(cleaned))) {
        window.localStorage.setItem(STORE_URL_STORAGE_KEY, cleaned);
      } else {
        window.localStorage.removeItem(STORE_URL_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleAuthenticated = (authedUser: User, token: string) => {
    setAuthToken(token);
    setUser(authedUser);
  };

  const handleLogout = async () => {
    try {
      window.localStorage.removeItem('opay_admin_pass_unlocked');
      window.sessionStorage.removeItem('opay_admin_pass_unlocked');
    } catch {
      // ignore
    }
    try {
      await signOutFirebase();
    } catch {
      // ignore
    }
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <AdminPanel
        user={user}
        onAuthenticated={handleAuthenticated}
        onCatalogMutated={() => {}}
        onLogout={handleLogout}
        storeUrl={storeUrl}
        onStoreUrlChange={handleStoreUrlChange}
      />
    </div>
  );
}
