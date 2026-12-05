// Store pages for the SonoPass apps
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.sonopass.app';
export const APP_STORE_URL: string | null = 'https://apps.apple.com/us/app/sonopass-ultrasound-exam-prep/id6832092029';

// Where "Download App" buttons go: the download badges on the home page
export const DOWNLOAD_URL = '/#download';

// SonoBuddy, our sister app (cross-promotion)
export const SONOBUDDY = {
  name: 'SonoBuddy',
  // From its store listing: normal values, exam protocols and calculators
  tagline: 'Ultrasound reference: normal values, exam protocols and calculators',
  shortTagline: 'Normal values, protocols & calculators',
  // SonoBuddy's app icon (square PNG). Until the file exists the promo falls back to a generic icon.
  icon: '/images/sonobuddy-icon.png',
  appStore: 'https://apps.apple.com/us/app/sonobuddy-ultrasound-reference/id6761020726' as string | null,
  playStore: 'https://play.google.com/store/apps/details?id=com.sonobuddy.app',
};
