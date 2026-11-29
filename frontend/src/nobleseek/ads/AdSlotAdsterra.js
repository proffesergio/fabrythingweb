import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAdConfig, shouldSuppressAds } from './adsConfig';

const ADSTERRA_KEYS = {
  '160x300': '46831e75f1ae3ce72fbaa5522b6481ae',
  '160x300_1': '46831e75f1ae3ce72fbaa5522b6481ae',
  '160x600': 'c74f057e44f3b6662682db69a8ad8818',
  '160x600_1': 'c74f057e44f3b6662682db69a8ad8818',
  '300x250': 'a5ba0d56ccdea18ff008288cc691ee56',
  '300x250_1': 'a5ba0d56ccdea18ff008288cc691ee56',
  '320x50': '1ed617b57226cc19541c9a99c7ef127f',
  '320x50_1': '1ed617b57226cc19541c9a99c7ef127f',
  '468x60': '037b93f05d15cccd37666647c716918c',
  '468x60_1': '037b93f05d15cccd37666647c716918c',
  '728x90': 'e639f47accf63dd3b14aa9a2a8a031a3',
  '728x90_1': 'e639f47accf63dd3b14aa9a2a8a031a3',
};

export default function AdSlotAdsterra({ slotId, format = 'iframe', layout, style, label = 'Advertisement', minHeight = 90, placement }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  const [pushed, setPushed] = useState(false);
  const location = useLocation();
  const adConfig = useAdConfig();

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!('IntersectionObserver' in window)) { setVisible(true); return undefined; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some(e => e.isIntersecting)) { setVisible(true); io.disconnect(); }
    }, { rootMargin: '400px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [slotId, placement]);

  useEffect(() => {
    if (!visible || pushed || !slotId || shouldSuppressAds(location.pathname)) return;
    let cancelled = false;
    const adsterraKey = ADSTERRA_KEYS[slotId] || '';
    if (adsterraKey) {
      const existing = document.querySelector(`script[data-ns-adsterra-key="${adsterraKey}"]`);
      if (!existing) {
        const s = document.createElement('script');
        s.src = `https://bicea.org/22/${adsterraKey}`;
        s.setAttribute('data-ns-adsterra-key', adsterraKey);
        s.async = true;
        s.dataset.cfasync = 'false';
        document.head.appendChild(s);
      }
    }
    if (!cancelled) setPushed(true);
    return () => { cancelled = true; };
  }, [visible, pushed, slotId, location.pathname]);

  if (shouldSuppressAds(location.pathname)) return null;
  const reservedStyle = {
    margin: '24px auto', textAlign: 'center', minHeight,
    width: '100%', maxWidth: placement === 'sidebar' ? 300 : placement === 'leaderboard' ? 970 : undefined,
    background: '#f4f4f4', overflow: 'hidden', ...style,
  };
  if (!slotId) {
    if (!placement) return null;
    return (
      <aside ref={ref} aria-label={label} data-ad-placement={placement} style={{ ...reservedStyle, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontSize: 10, color: '#767676', letterSpacing: '0.1em', textTransform: 'uppercase' }}>{label}</span>
      </aside>
    );
  }
  return (
    <aside ref={ref} data-ad-placement={placement} style={reservedStyle} aria-label={label}>
      <div style={{ fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>{label}</div>
      {visible && (
        <iframe
          style={{ display: 'block', width: '100%', height: '100%', border: 'none' }}
          srcDoc=""
        />
      )}
    </aside>
  );
}