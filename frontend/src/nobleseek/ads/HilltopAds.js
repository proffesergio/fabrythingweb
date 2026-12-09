import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Box, Typography } from '@mui/material';
import { armHilltopPopup, isHilltopEligible, loadHilltopZone } from './hilltopZones';

const VIDEO_DELAY_MS = 2500;
const INPAGE_DELAY_MS = 9000;

// Mounted once by NobleSeekLayout so the multibanner container survives SPA
// navigation. Other Hilltop formats add their own fixed overlays to <body>.
export default function HilltopAds() {
  const { pathname, search } = useLocation();
  const host = useRef(null);
  const [filled, setFilled] = useState(false);
  const eligible = isHilltopEligible(pathname, search);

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
    if (host.current) loadHilltopZone('multibanner', host.current);
    const video = window.setTimeout(() => loadHilltopZone('video'), VIDEO_DELAY_MS);
    const inpage = window.setTimeout(() => loadHilltopZone('inpage'), INPAGE_DELAY_MS);
    const disarm = armHilltopPopup();
    return () => {
      window.clearTimeout(video);
      window.clearTimeout(inpage);
      disarm();
    };
  }, [eligible]);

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
