'use client';

import AppLayout from '@/components/layout/AppLayout';
import { Card } from '@/components/ui/card';

export default function PrivacyPage() {
  return (
    <AppLayout>
      <div className="max-w-4xl mx-auto px-5 sm:px-6 lg:px-8 pt-8 pb-6 space-y-6">
        <div>
          <h1 className="text-[30px] font-extrabold tracking-[-0.03em] text-ink leading-tight mb-1">Privacy Policy</h1>
          <p className="text-gray-600">Last updated: {new Date().toLocaleDateString()}</p>
        </div>

        <Card className="p-6 rounded-2xl shadow-md prose max-w-none">
          <h2 className="text-xl font-bold text-gray-900 mb-3">Your Privacy Matters</h2>
          <p className="text-gray-600 mb-4">
            At SonoBuddy, we take your privacy seriously. This policy outlines how we collect, use, and protect your information.
          </p>

          <h3 className="text-lg font-bold text-gray-900 mb-2">Information We Collect</h3>
          <p className="text-gray-600 mb-4">
            We collect information you provide directly to us, such as your study progress, quiz results, and account preferences.
          </p>
          <p className="text-gray-600 mb-4">
            To improve SonoBuddy, the website and the iPhone and Android apps record anonymous usage: which screens are opened and where on the screen people tap (positions only, never anything you type), along with in-app purchases (product and price). This is stored with a random install ID and is not linked to your account, name or email. On the website we also use Vercel Web Analytics to count page views; it does not use cookies. SonoBuddy does not track you across other apps or websites and does not show ads.
          </p>

          <h3 className="text-lg font-bold text-gray-900 mb-2">How We Use Your Information</h3>
          <p className="text-gray-600 mb-4">
            We use your information to provide personalized learning experiences, track your progress, and improve our services.
          </p>

          <h3 className="text-lg font-bold text-gray-900 mb-2">Data Security</h3>
          <p className="text-gray-600">
            We implement industry-standard security measures to protect your personal information from unauthorized access.
          </p>
        </Card>
      </div>
    </AppLayout>
  );
}
