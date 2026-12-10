import { shouldSuppressAds } from './adsConfig';

// Built-in HilltopAds zones supplied by the publisher dashboard. They are the
// fallback whenever the admin field is blank, so an old cached config can
// never silently disable a format that used to run. The three script tags are
// MultiTag formats (banner + pop, in-page push + pop, video slider + pop);
// the URL is the popup/direct-link zone.
export const HILLTOP_POPUP_URL = 'https://motionless-bus.com/b.3/V_0/Ph3epnvIbIm/VBJ/ZnDL0z3nNhz/Aj4ZNZTqQf1tLqTScR3/MTD/g_1RNODukg';

export const HILLTOP_ZONES = {
  multibanner: 'https://quarrelsomebitter.com/bGX.V/srdCGJlY0/YFWmc_/teImS9nuCZeU/llkHPnTSc/3rMaDFgW1ANsT/MDt/NfzWcpwFO/DAU/1CNgwt',
  inpage: 'https://quarrelsomebitter.com/b/X.V/sHd/GClu0oYNWpc-/resmf9pujZfUdl/kSPYTpcs3GMyD/gn1eNBjXkotBNNzacWwLOyDQUo3tMpws',
  video: 'https://quarrelsomebitter.com/btXvV.s/dUGDlT0mYtWpca/XemmB9ouyZ/Uyl/kzP/T-cJ3eM/D/gp1OOMDUUbtRNnzccCwZOWDSUE4pONQs',
};

const INFO_SLUGS = new Set(['about', 'contact', 'privacy', 'disclaimer', 'ethics']);
const POPUP_SESSION_KEY = 'ns_hilltop_popup_seen';
const POPUP_DAY_KEY = 'ns_hilltop_popup_day';
const loaded = new Set();

// Admin overrides live on these keys. Blank/invalid values fall back to the
// bundled zone so a typo in the desk UI cannot 404 every reader.
export function hilltopZoneUrl(name, adConfig = {}) {
  const override = String(adConfig?.[`hilltop_${name}_url`] || '').trim();
  return override || HILLTOP_ZONES[name] || '';
}

export function hilltopPopupUrl(adConfig = {}) {
  return String(adConfig?.hilltop_popup_url || '').trim() || HILLTOP_POPUP_URL;
}

export function isHilltopEligible(pathname = '', search = '', adConfig = {}) {
  if (!pathname || shouldSuppressAds(pathname)) return false;
  const onNews = pathname === '/nobleseek' || pathname.startsWith('/nobleseek/');
  const onBlog = adConfig?.hilltop_include_blog === true
    && (pathname === '/blog' || pathname.startsWith('/blog/'));
  if (!onNews && !onBlog) return false;
  if (/(?:^|[?&])amp=1(?:&|$)/.test(search)) return false;
  if (!onNews) return true;
  const slug = pathname.replace(/^\/nobleseek\/?/, '').replace(/\/+$/, '');
  return !INFO_SLUGS.has(slug);
}

// Reproduces the network's loader snippet: the remote script reads
// `document.currentScript.settings` and inserts its creative after itself.
// The caller decides where that is for the banner; overlays append to body.
export function loadHilltopZone(name, container, source) {
  if (typeof document === 'undefined') return null;
  const src = source || HILLTOP_ZONES[name];
  if (!src || loaded.has(name)) return null;
  let host = container && container.isConnected ? container : document.body;
  if (!host) return null;
  // A single-page visit can mount several hosts; never inject the same
  // network script twice even if the first host was replaced by React.
  if (document.querySelector(`script[data-ns-hilltop="${name}"]`)) {
    loaded.add(name);
    return null;
  }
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

function popupAlreadySeen(frequency) {
  if (frequency === 'always') return false;
  try {
    if (frequency === 'day') {
      const today = new Date().toISOString().slice(0, 10);
      if (window.localStorage.getItem(POPUP_DAY_KEY) === today) return true;
    } else if (window.sessionStorage.getItem(POPUP_SESSION_KEY)) {
      return true;
    }
  } catch { /* Private mode: use the in-memory guard only. */ }
  return false;
}

function markPopupSeen(frequency) {
  if (frequency === 'always') return;
  try {
    if (frequency === 'day') {
      window.localStorage.setItem(POPUP_DAY_KEY, new Date().toISOString().slice(0, 10));
    } else {
      window.sessionStorage.setItem(POPUP_SESSION_KEY, '1');
    }
  } catch { /* ignore */ }
}

// Popup/direct-link zones cannot be framed (X-Frame-Options: DENY), so open
// the advertiser page from the first real click. Browsers allow this because
// it happens inside a user gesture. Frequency is admin-controlled.
export function armHilltopPopup({ url, frequency = 'session' } = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  if (popupAlreadySeen(frequency)) return () => {};
  let armed = true;
  const onClick = (event) => {
    if (!armed) return;
    const target = event.target;
    if (target && target.closest && target.closest('[data-ns-ad], [data-ad-placement], iframe, a[download], [data-ns-no-popup]')) return;
    armed = false;
    markPopupSeen(frequency);
    document.removeEventListener('click', onClick, true);
    try { window.open(url || HILLTOP_POPUP_URL, '_blank', 'noopener,noreferrer'); } catch { /* popup blocker */ }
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
  try {
    window.sessionStorage.removeItem(POPUP_SESSION_KEY);
    window.localStorage.removeItem(POPUP_DAY_KEY);
  } catch { /* ignore */ }
}
