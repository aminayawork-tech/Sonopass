// Store pages for the SonoPass apps
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.sonopass.app';
export const APP_STORE_URL: string | null = 'https://apps.apple.com/us/app/sonopass-ultrasound-exam-prep/id6832092029';

// Where "Download App" buttons go: the download badges on the home page
export const DOWNLOAD_URL = '/#download';

// SonoBuddy, our sister app (cross-promotion). Fill in the App Store link with SonoBuddy's Apple ID
// (App Store Connect → SonoBuddy → App Information → Apple ID); until then iPhone users aren't shown
// a SonoBuddy link.
export const SONOBUDDY = {
  name: 'SonoBuddy',
  tagline: 'Your pocket sonographer reference',
  // SonoBuddy's app icon (square PNG). Until the file exists the promo falls back to a generic icon.
  icon: '/images/sonobuddy-icon.png',
  appStore: null as string | null,
  playStore: 'https://play.google.com/store/apps/details?id=com.sonobuddy.app',
};
