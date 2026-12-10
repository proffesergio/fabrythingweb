import { useEffect, useState } from 'react';
import axios from 'axios';
import config from '../../utils/config';

let cached = null;
let inflight = null;

export const AD_CONFIG_EVENT = 'ns-adconfig';

function storedConfig() {
  try { return JSON.parse(localStorage.getItem('ns_adconfig') || 'null'); } catch { return null; }
}

function publish(configData) {
  cached = configData;
  try { localStorage.setItem('ns_adconfig', JSON.stringify(configData)); } catch { /* private mode */ }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AD_CONFIG_EVENT, { detail: configData }));
  }
}

// Public ad density flags + slot ids. Cached in-memory + localStorage so
// news detail renders instantly even on cold backend. `__ready` lets formats
// with irreversible side effects (Hilltop popup/overlays) wait for the admin
// switches instead of firing before the config request returns.
export function useAdConfig() {
  const [adConfig, setAdConfig] = useState(() => {
    const stored = storedConfig();
    return stored ? { ...stored, __ready: true } : { __ready: false };
  });
  useEffect(() => {
    let live = true;
    const apply = (data) => {
      if (!data) return;
      if (live) setAdConfig({ ...data, __ready: true });
    };
    async function load() {
      if (cached) { apply(cached); return; }
      if (!inflight) {
        inflight = axios.get(`${config.API_URL}store/nobleseek/ad-config/`)
          .then(r => r?.data?.data || r?.data)
          .catch(() => null)
          .finally(() => {});
      }
      const data = await inflight;
      inflight = null;
      if (data) {
        cached = data;
        try { localStorage.setItem('ns_adconfig', JSON.stringify(data)); } catch {}
        apply(data);
      } else if (live) {
        // Backend asleep: fail open with built-in defaults rather than
        // withholding every ad from a first-time reader.
        setAdConfig(previous => ({ ...previous, __ready: true }));
      }
    }
    const onUpdate = (event) => apply(event?.detail);
    window.addEventListener(AD_CONFIG_EVENT, onUpdate);
    load();
    return () => {
      live = false;
      window.removeEventListener(AD_CONFIG_EVENT, onUpdate);
    };
  }, []);
  return adConfig || { __ready: false };
}

export function networkEnabled(adConfig, network) {
  return adConfig?.[`${network}_enabled`] !== false;
}

// Placement switches are keyed placement_<id>. A missing value (old cached
// payload or a brand-new field) means "keep the pre-admin behaviour".
export function placementEnabled(adConfig, placementKey) {
  return !placementKey || adConfig?.[`placement_${placementKey}`] !== false;
}

export { publish as publishAdConfig };

// Advertising is allowed only on the two editorial surfaces.
export function shouldSuppressAds(pathname = '') {
  return !['/nobleseek', '/blog'].some(p => pathname === p || pathname.startsWith(`${p}/`));
}

let adsenseLoading = null;
export function loadAdSense(client) {
  if (typeof document === 'undefined') return Promise.resolve(false);
  if (shouldSuppressAds(window.location.pathname)) return Promise.resolve(false);
  if (document.querySelector('script[data-ns-adsense]')) return Promise.resolve(true);
  const id = (client || process.env.REACT_APP_ADSENSE_CLIENT || '').trim();
  if (!id || id.includes('REACT_APP') || !id.startsWith('ca-pub-')) return Promise.resolve(false);
  if (!adsenseLoading) {
    adsenseLoading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.async = true;
      s.setAttribute('data-ns-adsense', '1');
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(id)}`;
      s.crossOrigin = 'anonymous';
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }
  return adsenseLoading;
}
