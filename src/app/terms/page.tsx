'use client';

import AppLayout from '@/components/layout/AppLayout';
import { Card } from '@/components/ui/card';
import { ARDMS_DISCLAIMER } from '@/components/Disclaimer';

export default function TermsPage() {
  return (
    <AppLayout>
      <div className="max-w-4xl mx-auto px-5 sm:px-6 lg:px-8 pt-8 pb-6 space-y-6">
        <div>
          <h1 className="text-[30px] font-extrabold tracking-[-0.03em] text-ink leading-tight mb-1">Terms of Use</h1>
          <p className="text-gray-600">Last updated: {new Date().toLocaleDateString()}</p>
        </div>

        <Card className="p-6 rounded-2xl shadow-md prose max-w-none">
          <h2 className="text-xl font-bold text-gray-900 mb-3">Agreement to Terms</h2>
          <p className="text-gray-600 mb-4">
            By accessing and using SonoBuddy, you agree to be bound by these Terms of Use and all applicable laws and regulations.
          </p>

          <h3 className="text-lg font-bold text-gray-900 mb-2">Use License</h3>
          <p className="text-gray-600 mb-4">
            Permission is granted to temporarily access the materials on SonoBuddy for personal, non-commercial study purposes only.
          </p>

          <h3 className="text-lg font-bold text-gray-900 mb-2">User Responsibilities</h3>
          <p className="text-gray-600 mb-4">
            You are responsible for maintaining the confidentiality of your account and for all activities that occur under your account.
          </p>

          <h3 className="text-lg font-bold text-gray-900 mb-2">Purchases and Subscriptions</h3>
          <p className="text-gray-600 mb-4">
            SonoBuddy Pro is sold through the Apple App Store and Google Play and is billed to your Apple ID or Google Play account.
            Pro Monthly and Pro Yearly are auto-renewing subscriptions: they renew at the end of each period at the price shown at
            purchase unless you cancel at least 24 hours before the period ends. If a free trial is offered, you are charged when the
            trial ends unless you cancel before then. You can manage or cancel a subscription in your App Store or Google Play account
            settings; cancelling stops future renewals, and Pro stays active until the end of the period you paid for. Pro Lifetime is
            a one-time purchase that does not renew. Refunds are handled by Apple or Google under their policies.
          </p>

          <h3 className="text-lg font-bold text-gray-900 mb-2">Disclaimer</h3>
          <p className="text-gray-600">
            SonoBuddy is a study tool and does not guarantee exam success. Results may vary based on individual effort and preparation.
          </p>

          <h3 className="text-lg font-bold text-gray-900 mb-2 mt-4">Trademarks &amp; Affiliation</h3>
          <p className="text-gray-600">{ARDMS_DISCLAIMER}</p>
        </Card>
      </div>
    </AppLayout>
  );
}
