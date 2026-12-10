import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Box, Typography } from '@mui/material';
import { networkEnabled, useAdConfig } from './adsConfig';
import {
  armHilltopPopup, hilltopPopupUrl, hilltopZoneUrl, HILLTOP_ZONES,
  isHilltopEligible, loadHilltopZone,
} from './hilltopZones';

const VIDEO_DELAY_MS = 2500;
const INPAGE_DELAY_MS = 9000;
const MAX_DELAY_MS = 60000;

function delay(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.min(parsed, MAX_DELAY_MS) : fallback;
}

// Mounted once by NobleSeekLayout so the multibanner container survives SPA
// navigation. Other Hilltop formats add their own fixed overlays to <body>.
// Every switch/URL/delay comes from the admin AdConfig, and the effect waits
// for __ready so a disabled network cannot fire before the config arrives.
export default function HilltopAds() {
  const { pathname, search } = useLocation();
  const host = useRef(null);
  const [filled, setFilled] = useState(false);
  const adConfig = useAdConfig();
  const ready = adConfig.__ready !== false;
  const eligible = ready && networkEnabled(adConfig, 'hilltop')
    && isHilltopEligible(pathname, search, adConfig);

  useEffect(() => {
    const node = host.current;
    if (!node || typeof MutationObserver === 'undefined') return undefined;
    const observer = new MutationObserver(() => {
      if (node.querySelector('div, iframe, ins, img, a')) setFilled(true);
    });
    observer.observe(node, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!eligible) return undefined;
    const timeoutIds = [];
    if (adConfig.hilltop_multibanner_enabled !== false && host.current) {
      loadHilltopZone('multibanner', host.current,
        hilltopZoneUrl('multibanner', adConfig) || HILLTOP_ZONES.multibanner);
    }
    if (adConfig.hilltop_video_enabled !== false) {
      timeoutIds.push(window.setTimeout(
        () => loadHilltopZone('video', null, hilltopZoneUrl('video', adConfig) || HILLTOP_ZONES.video),
        delay(adConfig.hilltop_video_delay_ms, VIDEO_DELAY_MS),
      ));
    }
    if (adConfig.hilltop_inpage_enabled !== false) {
      timeoutIds.push(window.setTimeout(
        () => loadHilltopZone('inpage', null, hilltopZoneUrl('inpage', adConfig) || HILLTOP_ZONES.inpage),
        delay(adConfig.hilltop_inpage_delay_ms, INPAGE_DELAY_MS),
      ));
    }
    let disarm = () => {};
    if (adConfig.hilltop_popup_enabled !== false) {
      disarm = armHilltopPopup({
        url: hilltopPopupUrl(adConfig),
        frequency: adConfig.hilltop_popup_frequency || 'session',
      });
    }
    return () => {
      timeoutIds.forEach((id) => window.clearTimeout(id));
      disarm();
    };
  }, [
    eligible, adConfig.hilltop_multibanner_enabled,
    adConfig.hilltop_multibanner_url, adConfig.hilltop_video_enabled,
    adConfig.hilltop_video_url, adConfig.hilltop_video_delay_ms,
    adConfig.hilltop_inpage_enabled, adConfig.hilltop_inpage_url,
    adConfig.hilltop_inpage_delay_ms, adConfig.hilltop_popup_enabled,
    adConfig.hilltop_popup_url, adConfig.hilltop_popup_frequency,
  ]);

  return (
    <Box
      data-ns-ad="hilltop"
      data-ns-hilltop-host
      aria-label="বিজ্ঞাপন"
      sx={{ maxWidth: 1280, mx: 'auto', px: { xs: 1, md: 2 }, pt: filled ? 1 : 0, pb: filled ? 1 : 0, minHeight: 0, textAlign: 'center', overflow: 'hidden' }}
    >
      {filled && (
        <Typography component="p" sx={{ m: 0, mb: 0.5, textAlign: 'center', fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#94a3b8' }}>
          Advertisement
        </Typography>
      )}
      <Box ref={host} />
    </Box>
  );
}
