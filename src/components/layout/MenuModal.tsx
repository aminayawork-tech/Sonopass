'use client';

import { X, Info, Shield, FileText, HelpCircle, CreditCard, User, ScanLine, ArrowUpRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { sonoBuddyLink } from '@/components/SonoBuddyPromo';
import { isNativeApp } from '@/lib/platform';

interface MenuModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const quickAccessItems = [
  { id: 'account', label: 'Account', icon: User, href: '/account' },
];

const menuItems = [
  { id: 'how-it-works', label: 'How does this work', icon: Info, href: '/how-it-works' },
  { id: 'privacy', label: 'Privacy Policy', icon: Shield, href: '/privacy' },
  { id: 'terms', label: 'Terms of Use', icon: FileText, href: '/terms' },
  { id: 'support', label: 'Contact Support', icon: HelpCircle, href: '/support' },
  { id: 'subscription', label: 'Manage Subscription', icon: CreditCard, href: '/subscription' },
];

export default function MenuModal({ isOpen, onClose }: MenuModalProps) {
  const [version, setVersion] = useState('v1.0');
  const [buddyLink, setBuddyLink] = useState<string | null>(null);
  useEffect(() => {
    setBuddyLink(sonoBuddyLink());
  }, []);

  // Store app: show the real version and build number (helps confirm which TestFlight build is installed)
  useEffect(() => {
    if (!isOpen || !isNativeApp()) return;
    import('@capacitor/app')
      .then(({ App }) => App.getInfo())
      .then((info) => setVersion(`v${info.version} (${info.build})`))
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    // Clear the inline style afterwards ('' rather than 'unset') so the app's own scroll settings
    // in globals.css apply again; 'unset' overrode them and could stop screens from scrolling.
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Rendered at the top level of the page so nothing on the screen (like the bottom bar) can sit on top of it
  return createPortal(
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 z-[100] transition-opacity duration-300"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="fixed top-0 right-0 bottom-0 z-[101] w-full sm:w-96 bg-white shadow-2xl transform transition-transform duration-300 ease-out">
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b">
            <h2 className="text-xl font-bold text-gray-900">Menu</h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-full transition-colors active:scale-95"
            >
              <X className="w-6 h-6 text-gray-600" />
            </button>
          </div>

          {/* Menu Items */}
          <div className="flex-1 overflow-y-auto">
            <div className="p-4 space-y-1">
              {/* Quick Access Section */}
              <div className="mb-4">
                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 px-4">Your Account</h3>
                {quickAccessItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      className="flex items-center gap-4 p-4 rounded-xl hover:bg-gray-50 transition-colors active:scale-[0.98] group"
                      onClick={onClose}
                    >
                      <div className="flex items-center justify-center w-11 h-11 bg-emerald-100 rounded-xl group-hover:bg-emerald-200 transition-colors">
                        <Icon className="w-6 h-6 text-emerald-600 transition-colors" />
                      </div>
                      <span className="text-base font-semibold text-gray-900">
                        {item.label}
                      </span>
                    </a>
                  );
                })}
              </div>

              {/* Separator */}
              <div className="border-t border-gray-200 my-4"></div>

              {/* Settings Section */}
              <div>
                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 px-4">Settings</h3>
                {menuItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      className="flex items-center gap-4 p-4 rounded-xl hover:bg-gray-50 transition-colors active:scale-[0.98] group"
                      onClick={onClose}
                    >
                      <div className="flex items-center justify-center w-10 h-10 bg-gray-100 rounded-xl group-hover:bg-gray-200 transition-colors">
                        <Icon className="w-5 h-5 text-gray-600 transition-colors" />
                      </div>
                      <span className="text-base font-medium text-gray-900">
                        {item.label}
                      </span>
                    </a>
                  );
                })}
              </div>

              {/* Sister app */}
              {buddyLink && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 px-4">From the makers of SonoPass</h3>
                  <a
                    href={buddyLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-4 p-4 rounded-xl hover:bg-gray-50 transition-colors active:scale-[0.98]"
                    onClick={onClose}
                  >
                    <div className="flex items-center justify-center w-10 h-10 bg-blue-50 rounded-xl">
                      <ScanLine className="w-5 h-5 text-blue-600" />
                    </div>
                    <span className="flex-1 min-w-0">
                      <span className="block text-base font-semibold text-gray-900">Get SonoBuddy</span>
                      <span className="block text-[12.5px] text-gray-500">Pocket sonographer reference</span>
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-gray-400" />
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 border-t" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
            <div className="text-sm text-gray-500 text-center">
              SonoPass {version}
            </div>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
