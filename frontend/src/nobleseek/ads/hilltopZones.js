import { shouldSuppressAds } from './adsConfig';

// HilltopAds zones supplied by the publisher dashboard. The three script tags
// are MultiTag formats (banner + pop, in-page push + pop, video slider + pop);
// the URL is the popup/direct-link zone. They are loaded only on editorial
// news pages and only once per page load, so an SPA route change cannot stack
// duplicate overlays or pop tabs.
export const HILLTOP_POPUP_URL = 'https://motionless-bus.com/b.3/V_0/Ph3epnvIbIm/VBJ/ZnDL0z3nNhz/Aj4ZNZTqQf1tLqTScR3/MTD/g_1RNODukg';

export const HILLTOP_ZONES = {
  multibanner: 'https://quarrelsomebitter.com/bGX.V/srdCGJlY0/YFWmc_/teImS9nuCZeU/llkHPnTSc/3rMaDFgW1ANsT/MDt/NfzWcpwFO/DAU/1CNgwt',
  inpage: 'https://quarrelsomebitter.com/b/X.V/sHd/GClu0oYNWpc-/resmf9pujZfUdl/kSPYTpcs3GMyD/gn1eNBjXkotBNNzacWwLOyDQUo3tMpws',
  video: 'https://quarrelsomebitter.com/btXvV.s/dUGDlT0mYtWpca/XemmB9ouyZ/Uyl/kzP/T-cJ3eM/D/gp1OOMDUUbtRNnzccCwZOWDSUE4pONQs',
};

const INFO_SLUGS = new Set(['about', 'contact', 'privacy', 'disclaimer', 'ethics']);
const POPUP_SESSION_KEY = 'ns_hilltop_popup_seen';
const loaded = new Set();

export function isHilltopEligible(pathname = '', search = '') {
  if (!pathname || shouldSuppressAds(pathname)) return false;
  if (!(pathname === '/nobleseek' || pathname.startsWith('/nobleseek/'))) return false;
  if (/(?:^|[?&])amp=1(?:&|$)/.test(search)) return false;
  const slug = pathname.replace(/^\/nobleseek\/?/, '').replace(/\/+$/, '');
  return !INFO_SLUGS.has(slug);
}

// Reproduces the network's loader snippet: the remote script reads
// `document.currentScript.settings` and inserts its creative after itself.
// The caller decides where that is for the banner; overlays append to body.
export function loadHilltopZone(name, container) {
  if (typeof document === 'undefined') return null;
  const src = HILLTOP_ZONES[name];
  if (!src || loaded.has(name)) return null;
  const host = container && container.isConnected ? container : document.body;
  if (!host) return null;
  const script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer-when-downgrade';
  script.src = src;
  script.settings = {};
  script.setAttribute('data-ns-hilltop', name);
  host.appendChild(script);
  loaded.add(name);
  return script;
}

// Popup/direct-link zones cannot be framed (X-Frame-Options: DENY), so open
// the advertiser page from the first real click. Browsers allow this because
// it happens inside a user gesture. One popup per browser session.
export function armHilltopPopup() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  try {
    if (window.sessionStorage.getItem(POPUP_SESSION_KEY)) return () => {};
  } catch { /* Private mode: use an in-memory guard only. */ }
  let armed = true;
  const onClick = (event) => {
    if (!armed) return;
    const target = event.target;
    if (target && target.closest && target.closest('[data-ns-ad], [data-ad-placement], iframe, a[download], [data-ns-no-popup]')) return;
    armed = false;
    try { window.sessionStorage.setItem(POPUP_SESSION_KEY, '1'); } catch { /* ignore */ }
    document.removeEventListener('click', onClick, true);
    try { window.open(HILLTOP_POPUP_URL, '_blank', 'noopener,noreferrer'); } catch { /* popup blocker */ }
  };
  document.addEventListener('click', onClick, true);
  return () => {
    armed = false;
    document.removeEventListener('click', onClick, true);
  };
}

// Test seam: module state must not leak between Jest cases.
export function __resetHilltopAds() {
  loaded.clear();
  try { window.sessionStorage.removeItem(POPUP_SESSION_KEY); } catch { /* ignore */ }
}
