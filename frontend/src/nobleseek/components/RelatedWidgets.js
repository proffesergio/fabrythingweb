import React, { useEffect, useState } from 'react';
import { Box, Grid, Typography } from '@mui/material';
import { fetchNewsList, fetchRelated } from '../api';
import { useAdConfig } from '../ads/adsConfig';
import AdSlotAdsterra from '../ads/AdSlotAdsterra';
import { HorizontalCard, SecondaryCard, SectionHeader } from './NewsCards';

export function RelatedNews({ slug }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    if (!slug) return;
    fetchRelated(slug).then(setItems).catch(() => {});
  }, [slug]);
  if (!items.length) return null;
  return (
    <Box sx={{ mt: 5 }}>
      <SectionHeader title="আরও পড়ুন" />
      <Grid container spacing={2.5}>
        {items.map((a) => (
          <Grid item xs={12} sm={6} md={3} key={a.id || a.slug}>
            <SecondaryCard article={a} />
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}

// Extra editorial inventory below every article. Longer pages give the new
// ad zones real content to sit against without changing the existing design.
export function MoreLatestNews({ excludeSlug = '', limit = 8 }) {
  const adConfig = useAdConfig();
  const [items, setItems] = useState([]);
  useEffect(() => {
    let live = true;
    fetchNewsList({ pageSize: Math.max(limit + 4, 12) })
      .then(({ results }) => {
        if (!live) return;
        setItems((results || []).filter((article) => article.slug !== excludeSlug).slice(0, limit));
      })
      .catch(() => {});
    return () => { live = false; };
  }, [excludeSlug, limit]);
  if (!items.length) return null;
  return (
    <Box component="section" aria-label="সর্বশেষ সংবাদ" sx={{ mt: 5 }}>
      <SectionHeader title="সর্বশেষ সংবাদ" to="/nobleseek" actionLabel="সব খবর" />
      <Grid container spacing={2.5}>
        {items.map((article, index) => (
          <React.Fragment key={article.id || article.slug}>
            <Grid item xs={12} sm={6} md={3}>
              <SecondaryCard article={article} utm="article-latest" />
            </Grid>
            {index === 3 && (
              <Grid item xs={12}>
                <AdSlotAdsterra slotId={adConfig.slot_adsterra_300x250} size="300x250" placement="in-article" placementKey="article_related" label="More News Medium Rectangle" />
              </Grid>
            )}
          </React.Fragment>
        ))}
      </Grid>
    </Box>
  );
}

export function SuggestedNews({ slug, limit = 4 }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    if (!slug) return undefined;
    let live = true;
    fetchRelated(slug).then((news) => { if (live) setItems(Array.isArray(news) ? news.slice(0, limit) : []); }).catch(() => {});
    return () => { live = false; };
  }, [slug, limit]);
  if (!items.length) return null;
  return (
    <Box component="section" aria-label="প্রস্তাবিত খবর" sx={{ borderTop: '3px solid #F2631F', bgcolor: '#FEFEFE', px: 1.5, pb: 0.5 }}>
      <Typography component="h2" className="ns-serif" sx={{ fontSize: '1.25rem', fontWeight: 900, py: 1.25, borderBottom: '1px solid #E8E8E8' }}>আরও খবর</Typography>
      {items.map((article) => <HorizontalCard key={article.id || article.slug} article={article} thumb={92} utm="article-sidebar-suggested" />)}
    </Box>
  );
}

// Shop-funnel product box removed: NobleSeek is a standalone news portal.
// (The shop→news funnel lives on the shop side: NobleSeekStrip on HomePage.)
export function RelatedProducts() { return null; }
