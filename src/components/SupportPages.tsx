import React, { useState } from 'react';
import { ChevronDown, Mail, MessageSquare } from 'lucide-react';
import { getWhatsappUrl } from '../lib/api';
import { trackMetaContact } from '../lib/metaPixel';
import { FacebookIcon } from './FacebookIcon';
import { InstagramIcon } from './InstagramIcon';
import type { SiteSettings } from '../types';

interface SupportPagesProps {
  mode: 'contact' | 'faq' | 'terms' | 'privacy' | 'refund';
  settings: SiteSettings;
}

export const SupportPages: React.FC<SupportPagesProps> = ({ mode, settings }) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const whatsappHref = getWhatsappUrl(settings.whatsapp_number || '+8801540376510');

  if (mode === 'contact') {
    return (
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Contact &amp; Customer Support</h1>
          <p className="text-sm text-slate-600 max-w-2xl mx-auto">
            Need help with a game top-up, subscription activation, or bKash/Nagad payment verification? Reach our support team directly through any channel below.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 shadow-xs flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
                <MessageSquare className="w-4 h-4 text-emerald-600" />
                <span>WhatsApp Live Desk</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Message our support specialists directly on WhatsApp for urgent order inquiries.
              </p>
            </div>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackMetaContact('whatsapp')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
            >
              <span>WhatsApp ({settings.whatsapp_number || '+8801540376510'})</span>
            </a>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 shadow-xs flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
                <Mail className="w-4 h-4 text-blue-600" />
                <span>Support Email</span>
              </div>
              <a
                href={`mailto:${settings.support_email}`}
                className="block text-xs text-blue-600 hover:text-blue-700 hover:underline font-mono break-all"
              >
                {settings.support_email}
              </a>
              <p className="text-xs text-slate-500">Available 24/7 — we usually reply within a few hours.</p>
            </div>
            <a
              href={`mailto:${settings.support_email}`}
              onClick={() => trackMetaContact('email')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white text-xs font-semibold transition-all"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Send Email</span>
            </a>
          </div>

          {settings.facebook_url && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 shadow-xs flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
                  <FacebookIcon className="w-4 h-4 text-[#1877F2]" />
                  <span>Official Facebook Page</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Stay updated with new game top-up offers, announcements, and community support.
                </p>
              </div>
              <a
                href={settings.facebook_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackMetaContact('facebook')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-semibold transition-colors"
              >
                <FacebookIcon className="w-3.5 h-3.5" />
                <span>Follow Us on Facebook</span>
              </a>
            </div>
          )}

          {settings.instagram_url && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 shadow-xs flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
                  <InstagramIcon className="w-4 h-4 text-[#E1306C]" />
                  <span>Official Instagram</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Follow @opaydigitalstore for flash sales, restock alerts, and new digital deals.
                </p>
              </div>
              <a
                href={settings.instagram_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackMetaContact('instagram')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] hover:opacity-95 text-white text-xs font-semibold transition-opacity"
              >
                <InstagramIcon className="w-3.5 h-3.5" />
                <span>Follow Us on Instagram</span>
              </a>
            </div>
          )}
        </div>
      </section>
    );
  }

  if (mode === 'faq') {
    const faqs = [
      {
        q: 'How long does a game top-up or subscription order take?',
        a: 'Most game top-ups (Free Fire, PUBG Mobile) are fulfilled within 5–15 minutes once your manual bKash or Nagad Transaction ID is verified by our team.',
      },
      {
        q: 'Do I need to share my Netflix, YouTube, or Google password?',
        a: 'Yes. For activating certain subscriptions such as Netflix, YouTube, or Google services, your account email and password are required so our team can complete the activation. Your login details are kept completely private and secure, and you can change your password anytime after activation.',
      },
      {
        q: 'How does manual bKash and Nagad verification work?',
        a: 'After confirming your order, send the exact BDT total to the account shown on the checkout screen and submit your Transaction ID (TrxID). Your order stays in Payment Review until an admin verifies the transfer.',
      },
      {
        q: 'Where do I find my digital code or delivery confirmation?',
        a: 'Once your payment is verified, your digital codes, activation details, and delivery confirmation are sent directly to you on WhatsApp by our support team.',
      },
    ];

    return (
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Frequently Asked Questions</h1>
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
          {faqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="p-5">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left"
                >
                  <span className="text-sm font-semibold text-slate-900">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 transition-transform shrink-0 ${
                      isOpen ? 'rotate-180 text-blue-600' : ''
                    }`}
                  />
                </button>
                {isOpen && <p className="mt-3 text-sm text-slate-600 leading-relaxed">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  const legalDocs = {
    terms: {
      title: 'Terms and Conditions',
      paragraphs: [
        `Welcome to ${settings.store_name} Digital Store. By creating an account or placing an order on this platform, you agree to provide accurate player IDs, server regions, and valid payment transaction references.`,
        'All digital top-ups and subscriptions are processed after payment verification. Providing an incorrect Player UID or Zone ID may result in irreversible delivery to the wrong account, for which O-Pay cannot be held liable.',
        'Account credentials must remain private. Automated scraping, fraudulent chargebacks, or submission of fabricated Transaction IDs results in immediate account suspension.',
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      paragraphs: [
        `${settings.store_name} collects only the information necessary to fulfill your digital purchases: your name, email address, phone number, order history, and product-specific delivery identifiers such as Player UIDs or invitation emails.`,
        'Passwords are stored exclusively as salted cryptographic hashes. Private delivery codes and subscription credentials are accessible only to the owning customer account and authorized store administrators.',
        'We never sell customer data to third parties, and any login credentials shared temporarily for subscription activation are kept strictly private and used only to fulfill your order.',
      ],
    },
    refund: {
      title: 'Refund Policy',
      paragraphs: [
        'Digital codes, game currency top-ups, and activated subscription memberships cannot be returned once fulfilled to the customer-specified Player UID or email address.',
        'If a payment is verified but O-Pay is unable to fulfill the order due to stock unavailability or technical issues, a 100% refund will be issued back to your bKash or Nagad account within 24 hours.',
        'Orders cancelled before payment verification or rejected due to duplicate transfers are eligible for full resolution via our Support Ticket desk.',
      ],
    },
  };

  const doc = legalDocs[mode];
  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{doc.title}</h1>
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-4 shadow-xs">
        {doc.paragraphs.map((p, i) => (
          <p key={i} className="text-sm text-slate-600 leading-relaxed">
            {p}
          </p>
        ))}
      </div>
    </section>
  );
};
