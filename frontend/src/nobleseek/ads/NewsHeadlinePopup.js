import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Box, IconButton, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { fetchLatestStrip } from '../api';
import { shouldSuppressAds, useAdConfig } from './adsConfig';
import AdSlotAdsterra from './AdSlotAdsterra';

const SEEN_KEY = 'ns_news_popup_seen';
const MIN_DELAY = 5;
const MAX_DELAY = 300;

function delaySeconds(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 30;
  return Math.min(MAX_DELAY, Math.max(MIN_DELAY, Math.round(parsed)));
}

function alreadySeen(frequency) {
  try {
    if (frequency === 'day') {
      const day = new Date().toISOString().slice(0, 10);
      return localStorage.getItem(`${SEEN_KEY}_day`) === day;
    }
    return sessionStorage.getItem(`${SEEN_KEY}_session`) === '1';
  } catch {
    return false;
  }
}

function markSeen(frequency) {
  try {
    if (frequency === 'day') {
      localStorage.setItem(`${SEEN_KEY}_day`, new Date().toISOString().slice(0, 10));
    } else {
      sessionStorage.setItem(`${SEEN_KEY}_session`, '1');
    }
  } catch {
    /* private mode: the popup may repeat, never break the page */
  }
}

/**
 * Editorial dwell popup: one latest headline plus one Adsterra rectangle,
 * shown only after the reader has actively spent the configured time on a
 * news page. Mounted once by NobleSeekLayout, so SPA navigation does not
 * restart the timer; it pauses whenever the tab is hidden or the window is
 * not focused, and it never re-opens within the frequency cap.
 */
export default function NewsHeadlinePopup() {
  const { pathname } = useLocation();
  const adConfig = useAdConfig();
  const [article, setArticle] = useState(null);
  const [open, setOpen] = useState(false);

  const editorial = !shouldSuppressAds(pathname);
  const ready = adConfig.__ready !== false;
  const enabled = ready
    && editorial
    && adConfig.news_popup_enabled !== false
    && adConfig.placement_news_popup !== false;
  const frequency = adConfig.news_popup_frequency === 'day' ? 'day' : 'session';
  const dwellSeconds = delaySeconds(adConfig.news_popup_delay_seconds);

  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    fetchLatestStrip()
      .then((items) => {
        if (live && Array.isArray(items) && items.length) setArticle(items[0]);
      })
      .catch(() => {});
    return () => { live = false; };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !article || open) return undefined;
    if (alreadySeen(frequency)) return undefined;
    let elapsed = 0;
    const timer = window.setInterval(() => {
      // Active-tab dwell only: background tabs and unfocused windows pause.
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
      elapsed += 1;
      if (elapsed >= dwellSeconds) {
        window.clearInterval(timer);
        setOpen(true);
        markSeen(frequency);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [enabled, article, open, frequency, dwellSeconds]);

  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open || !article) return null;

  const title = article.headline_bn || article.headline || 'সর্বশেষ সংবাদ';
  const href = article.slug ? `/nobleseek/${encodeURIComponent(article.slug)}` : '/nobleseek';

  return (
    <Box
      sx={{
        position: 'fixed', right: { xs: 8, sm: 20 }, bottom: { xs: 8, sm: 20 },
        left: { xs: 8, sm: 'auto' }, zIndex: 1400,
        width: { xs: 'auto', sm: 336 }, maxWidth: '100%',
        bgcolor: '#fff', border: '1px solid #141414',
        boxShadow: '0 18px 50px rgba(0,0,0,0.28)',
      }}
    >
      <Box role="dialog" aria-modal="true" aria-label="সংবাদ ও বিজ্ঞাপন">
        <Box sx={{ display: 'flex', alignItems: 'center', bgcolor: '#141414', color: '#fff', pl: 1.5, pr: 0.5, py: 0.5 }}>
          <Typography sx={{ flex: 1, fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase', fontWeight: 700 }}>
            NobleSeek
          </Typography>
          <Typography sx={{ fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#fca5a5', mr: 0.5 }}>
            Advertisement
          </Typography>
          <IconButton size="small" onClick={close} aria-label="বিজ্ঞাপন বন্ধ করুন" sx={{ color: '#fff' }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        <Box sx={{ px: 1.5, pt: 1.25, pb: 1 }}>
          <Typography sx={{ fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#777', mb: 0.5 }}>
            সর্বশেষ খবর
          </Typography>
          <Typography
            component={Link} to={href} onClick={close}
            sx={{
              display: 'block', color: '#141414', textDecoration: 'none', fontWeight: 800,
              fontFamily: "'Noto Serif Bengali', serif", fontSize: '1rem', lineHeight: 1.45,
              '&:hover': { textDecoration: 'underline' },
            }}
          >
            {title}
          </Typography>
        </Box>

        <Box sx={{ px: 1.5, pb: 1.5 }}>
          <Typography sx={{ fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#94a3b8', textAlign: 'center', mb: 0.5 }}>
            বিজ্ঞাপন / Advertisement
          </Typography>
          <AdSlotAdsterra
            slotId={adConfig.slot_adsterra_300x250}
            size="300x250"
            placement="in-article"
            placementKey="news_popup"
            label="News Popup Advertisement"
            style={{ margin: 0 }}
          />
        </Box>
      </Box>
    </Box>
  );
}
