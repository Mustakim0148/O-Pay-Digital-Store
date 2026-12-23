import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { firebaseAuth, signInWithGooglePopup, signOutFirebase } from '../firebase';
import { syncFirebaseUserProfile } from '../lib/firestoreStore';
import type { User } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: User, token: string) => void;
  contextHint?: string;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onAuthenticated, contextHint }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const existing = firebaseAuth.currentUser;
    if (!existing) return;

    let cancelled = false;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const profile = await syncFirebaseUserProfile(existing);
        if (profile.role !== 'admin' && !profile.is_active) {
          await signOutFirebase().catch(() => undefined);
          if (!cancelled) {
            setError('This account has been suspended. Contact support for assistance.');
          }
          return;
        }
        const token = await existing.getIdToken();
        if (!cancelled) {
          onAuthenticated(profile, token);
        }
      } catch {
        // Fall back to interactive Google sign-in button
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError('');
    try {
      const fbUser = await signInWithGooglePopup();
      const profile = await syncFirebaseUserProfile(fbUser);
      if (profile.role !== 'admin' && !profile.is_active) {
        await signOutFirebase().catch(() => undefined);
        setError('This account has been suspended. Contact support for assistance.');
        return;
      }
      const token = await fbUser.getIdToken();
      onAuthenticated(profile, token);
    } catch (err: any) {
      const code = String(err?.code || '');
      if (code === 'auth/unauthorized-domain') {
        setError(
          `Domain "${window.location.hostname}" needs to be added under Firebase Console -> Authentication -> Settings -> Authorized domains.`
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setError('Google sign-in popup was closed. Please try again.');
      } else {
        setError(err?.message || 'Google sign-in failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white text-slate-900 p-6 sm:p-7 shadow-2xl space-y-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1.5">
          <h2 className="text-xl font-bold text-slate-900">Sign in to O-Pay</h2>
          <p className="text-xs text-slate-500">
            Sign in once with Google—your account, notifications, and support requests stay saved permanently across sessions.
          </p>
          {contextHint && <p className="text-xs text-blue-600 font-medium pt-1">{contextHint}</p>}
        </div>

        {error && (
          <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 space-y-1.5 break-words">
            <p>{error}</p>
            {error.includes('Authorized domains') && (
              <a
                href="https://console.firebase.google.com/project/airy-impact-qq6d2/authentication/settings"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block font-semibold text-blue-700 underline"
              >
                Open Firebase Authorized Domains
              </a>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 flex items-center justify-center gap-2.5 shadow-xs transition-colors disabled:opacity-50"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
        </button>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-1">
          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
          <span>One-time Google Sign-In. You will stay signed in automatically.</span>
        </div>
      </div>
    </div>
  );
};
