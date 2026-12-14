// Store pages for the SonoBuddy apps
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.sonopass.app';
export const APP_STORE_URL: string | null = 'https://apps.apple.com/us/app/sonopass-ultrasound-exam-prep/id6832092029';

// App Store Connect "provider token" (App Store Connect → Analytics → Acquisition → Campaigns → Generate
// Campaign Link: the number after pt=). With it, App Store links from sonopass.com/get carry the campaign so
// App Store Connect can show downloads per campaign. Leave null until you have it.
export const APPLE_PROVIDER_TOKEN: string | null = '129638353';

// Store links that carry a campaign: Google Play shows utm_* in Play Console (Acquisition reports),
// the App Store shows ct= in App Store Connect (needs the provider token above).
export function storeLinkWithCampaign(store: 'ios' | 'android', utm: { utm_source?: string; utm_medium?: string; utm_campaign?: string; utm_content?: string }) {
  const has = Object.values(utm).some(Boolean);
  if (store === 'android') {
    if (!has) return PLAY_STORE_URL;
    const referrer = new URLSearchParams(Object.entries(utm).filter(([, v]) => v) as [string, string][]).toString();
    return `${PLAY_STORE_URL}&referrer=${encodeURIComponent(referrer)}`;
  }
  if (!APP_STORE_URL) return null;
  if (!has || !APPLE_PROVIDER_TOKEN) return APP_STORE_URL;
  const ct = (utm.utm_campaign || utm.utm_source || '').slice(0, 40);
  return `${APP_STORE_URL}?pt=${encodeURIComponent(APPLE_PROVIDER_TOKEN)}&ct=${encodeURIComponent(ct)}&mt=8`;
}

// Where "Download App" buttons go: the download badges on the home page
export const DOWNLOAD_URL = '/#download';

// SonoBuddy, our sister app (cross-promotion)
export const SONOBUDDY = {
  name: 'SonoBuddy Ultrasound Reference',
  // From its store listing: normal values, exam protocols and calculators
  tagline: 'Ultrasound reference: normal values, exam protocols and calculators',
  shortTagline: 'Normal values, protocols & calculators',
  // SonoBuddy's app icon (square PNG). Until the file exists the promo falls back to a generic icon.
  icon: '/images/sonobuddy-icon.png',
  appStore: 'https://apps.apple.com/us/app/sonobuddy-ultrasound-reference/id6761020726' as string | null,
  playStore: 'https://play.google.com/store/apps/details?id=com.sonobuddy.app',
};
