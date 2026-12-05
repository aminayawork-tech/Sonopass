import { SONOBUDDY } from '@/lib/storeLinks';

// Website footers: a one-line pointer to our sister app
export default function SonoBuddyFooterLine() {
  return (
    <p className="max-w-3xl mx-auto mt-5 text-center text-[13px] text-gray-500">
      Also from the makers of SonoPass: <span className="font-semibold text-gray-700">{SONOBUDDY.name}</span>, the ultrasound reference with normal values, exam protocols and calculators.{' '}
      {SONOBUDDY.appStore && (
        <>
          <a href={SONOBUDDY.appStore} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2" style={{ color: '#2a9d6f' }}>App Store</a>
          {' · '}
        </>
      )}
      <a href={SONOBUDDY.playStore} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2" style={{ color: '#2a9d6f' }}>Google Play</a>
    </p>
  );
}
