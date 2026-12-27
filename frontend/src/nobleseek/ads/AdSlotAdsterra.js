import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  networkEnabled, placementEnabled, shouldSuppressAds, useAdConfig,
} from './adsConfig';

const KEYS_BY_SIZE = {
  '160x300': '46831e75f1ae3ce72fbaa5522b6481ae',
  '160x600': 'c74f057e44f3b6662682db69a8ad8818',
  '300x250': 'a5ba0d56ccdea18ff008288cc691ee56',
  '320x50': '1ed617b57226cc19541c9a99c7ef127f',
  '468x60': '037b93f05d15cccd37666647c716918c',
  '728x90': 'e639f47accf63dd3b14aa9a2a8a031a3',
};

const DIMENSIONS_BY_SIZE = {
  '160x300': [160, 300],
  '160x600': [160, 600],
  '300x250': [300, 250],
  '320x50': [320, 50],
  '468x60': [468, 60],
  '728x90': [728, 90],
};

const DEFAULT_SIZE_BY_PLACEMENT = {
  leaderboard: '728x90',
  'in-article': '300x250',
  sidebar: '160x600',
};

const WIDE_SIZES = ['468x60', '728x90'];
const HEX_KEY = /^[a-f0-9]{32}$/i;
const MOBILE_QUERY = '(max-width: 767px)';
const FILL_TIMEOUT_MS = 9000;
const FRAME_URL = process.env.REACT_APP_ADSTERRA_FRAME_URL || 'https://fabrythingapi-three.vercel.app/api/store/nobleseek/ad-frame/';

function originOf(value) {
  try { return new URL(value).origin; } catch { return ''; }
}

function sizeToken(value) {
  const token = String(value || '').trim().replace(/_1$/, '');
  return DIMENSIONS_BY_SIZE[token] ? token : '';
}

function resolveKey(value) {
  const token = String(value || '').trim();
  if (HEX_KEY.test(token)) return token.toLowerCase();
  return KEYS_BY_SIZE[sizeToken(token)] || '';
}

function frameUrl(base, key, size) {
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}key=${key}&size=${size}`;
}

function useMediaQuery(query) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mql = window.matchMedia(query);
    const update = () => setMatches(mql.matches);
    update();
    if (mql.addEventListener) mql.addEventListener('change', update);
    else if (mql.addListener) mql.addListener(update);
    return () => {
      if (mql.removeEventListener) mql.removeEventListener('change', update);
      else if (mql.removeListener) mql.removeListener(update);
    };
  }, [query]);
  return matches;
}

export default function AdSlotAdsterra({
  slotId, mobileSlotId, size, mobileSize, placement, placementKey,
  label = 'Advertisement', style,
}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState('loading');
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const location = useLocation();
  const adConfig = useAdConfig();
  const frameBase = adConfig.adsterra_frame_url || FRAME_URL;
  const frameOrigin = originOf(frameBase);
  const enabled = networkEnabled(adConfig, 'adsterra')
    && placementEnabled(adConfig, placementKey);
  const requestedSize = sizeToken(size) || DEFAULT_SIZE_BY_PLACEMENT[placement] || '728x90';
  const wide = WIDE_SIZES.includes(requestedSize);
  const activeSize = isMobile && wide ? sizeToken(mobileSize) || '320x50' : requestedSize;
  const activeSlot = isMobile && wide ? mobileSlotId : slotId;
  const key = resolveKey(activeSlot);
  const [width, height] = DIMENSIONS_BY_SIZE[activeSize] || DIMENSIONS_BY_SIZE['728x90'];

  useEffect(() => {
    const el = ref.current;
    if (!el || !key || !enabled) return undefined;
    if (!('IntersectionObserver' in window)) { setVisible(true); return undefined; }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: '400px 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [key, enabled]);

  useEffect(() => {
    if (!key || !enabled) return undefined;
    let settled = false;
    setStatus('loading');
    const onMessage = (event) => {
      if (event.origin !== frameOrigin) return;
      const data = event.data || {};
      if (data.source !== 'ns-adsterra' || data.size !== activeSize) return;
      if (data.type === 'filled') { settled = true; setStatus('filled'); }
      else if (data.type === 'empty') { settled = true; setStatus('empty'); }
    };
    window.addEventListener('message', onMessage);
    const timer = setTimeout(() => { if (!settled) setStatus('empty'); }, FILL_TIMEOUT_MS);
    return () => { window.removeEventListener('message', onMessage); clearTimeout(timer); };
  }, [key, activeSize, enabled, frameOrigin]);

  if (!enabled || shouldSuppressAds(location.pathname)) return null;
  if (isMobile && placement === 'sidebar' && adConfig.mobile_sidebar_enabled !== true) return null;
  if (!key || status === 'empty') return null;

  return (
    <aside
      ref={ref}
      aria-label={label}
      data-ad-placement={placement}
      data-adsterra-size={activeSize}
      data-ad-status={status}
      style={{ margin: placement === 'sidebar' ? '0 auto' : '16px auto', width: '100%', maxWidth: width, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, ...style }}
    >
      {status === 'filled' && (
        <span style={{ fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#94a3b8' }}>Advertisement</span>
      )}
      {visible && (
        // Adsterra creatives sometimes navigate the top window on a click;
        // without `allow-top-navigation-by-user-activation` the sandbox
        // silently swallows those clicks (the units displayed but never
        // earned a click). Only a real user gesture can navigate.
        <iframe
          key={`${key}-${activeSize}`}
          title={`${label} advertisement`}
          src={frameUrl(frameBase, key, activeSize)}
          width={width}
          height={height}
          scrolling="no"
          frameBorder="0"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation allow-forms"
          referrerPolicy="no-referrer-when-downgrade"
          style={{ display: 'block', border: 0, width, height, maxWidth: '100%', background: 'transparent' }}
        />
      )}
    </aside>
  );
}
