import React from 'react';
import {
  Alert, Box, Button, Chip, Divider, FormControlLabel, Grid, MenuItem,
  Paper, Stack, Switch, TextField, Typography,
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';

const ADSENSE_SLOTS = [
  ['adsense_client', 'AdSense client (ca-pub-…)'],
  ['slot_top', 'Top leaderboard'],
  ['slot_inarticle_1', 'In-article 1'],
  ['slot_inarticle_2', 'In-article 2'],
  ['slot_sidebar', 'Sidebar sticky'],
  ['slot_multiplex', 'Multiplex / matched content'],
  ['slot_shop_subtle', 'Portal subtle banner'],
];

const ADSTERRA_SLOTS = [
  ['slot_adsterra_728x90', '728×90 leaderboard'],
  ['slot_adsterra_320x50', '320×50 mobile banner'],
  ['slot_adsterra_300x250', '300×250 medium rectangle'],
  ['slot_adsterra_160x600', '160×600 sidebar skyscraper'],
  ['slot_adsterra_160x300', '160×300 half-page'],
  ['slot_adsterra_468x60', '468×60 compact banner'],
  ['slot_adsterra_native', 'Native banner (reserved)'],
  ['slot_adsterra_popunder', 'Popunder (reserved)'],
];

const PLACEMENT_GROUPS = [
  ['প্রচ্ছদ (Home)', [
    ['placement_home_leaderboard', 'Leaderboard (home top)'],
    ['placement_home_infeed', 'In-feed rectangle'],
    ['placement_home_sidebar', 'Sidebar unit'],
    ['placement_home_promo', 'Promo / subtle banner'],
  ]],
  ['বিভাগ ও লিস্টিং (Section / listing)', [
    ['placement_list_leaderboard', 'Leaderboard (section top)'],
    ['placement_list_infeed', 'In-feed rectangle'],
    ['placement_list_sidebar', 'Sidebar unit'],
    ['placement_list_promo', 'Promo / subtle banner'],
    ['placement_list_multiplex', 'Multiplex position'],
  ]],
  ['সংবাদ বিস্তারিত (Article)', [
    ['placement_article_top', 'Top leaderboard'],
    ['placement_article_inarticle', 'In-article rectangle'],
    ['placement_article_sidebar', 'Sidebar skyscraper'],
    ['placement_article_multiplex', 'Multiplex / matched content'],
    ['placement_article_related', 'Related-news rectangle'],
  ]],
];

const HILLTOP_FORMATS = [
  ['hilltop_multibanner', 'Multibanner', 'পাতার উপরে ব্যানার'],
  ['hilltop_inpage', 'In-page push', 'পেজের কোণে পুশ নোটিফিকেশন'],
  ['hilltop_video', 'Video slider', 'ভিডিও স্লাইডার ওভারলে'],
  ['hilltop_popup', 'Popup / direct link', 'প্রথম ক্লিকে নতুন ট্যাব'],
];

function Toggle({ label, hint, checked, onChange }) {
  return (
    <FormControlLabel
      control={<Switch checked={checked} onChange={(event) => onChange(event.target.checked)} />}
      label={(
        <Box>
          <Typography variant="body2" fontWeight={700}>{label}</Typography>
          {hint && <Typography variant="caption" color="text.secondary" display="block">{hint}</Typography>}
        </Box>
      )}
      sx={{ alignItems: 'flex-start', m: 0, py: 0.5 }}
    />
  );
}

function Section({ title, subtitle, children }) {
  return (
    <Paper sx={{ p: 2, mb: 2 }}>
      <Typography variant="subtitle1" fontWeight={800}>{title}</Typography>
      {subtitle && <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1.5 }}>{subtitle}</Typography>}
      {children}
    </Paper>
  );
}

/**
 * Admin surface for every ad network and placement. The parent owns the
 * draft object and the PUT; this component only renders switches and fields,
 * so a save is still one request and the public cache can be refreshed once.
 */
export default function AdsManager({ adCfg, setAdCfg, onSave, saving }) {
  const set = (key, value) => setAdCfg({ ...adCfg, [key]: value });
  const on = (key) => adCfg[key] !== false;
  const adsterraOn = on('adsterra_enabled');
  const hilltopOn = on('hilltop_enabled');
  const adsenseOn = on('adsense_enabled');
  const hilltopFormats = HILLTOP_FORMATS.filter(([base]) => on(`${base}_enabled`));

  return (
    <Box sx={{ maxWidth: 980 }}>
      <Paper sx={{ p: 2, mb: 2 }}>
        <Typography variant="h6" fontWeight={900} gutterBottom>বিজ্ঞাপন নিয়ন্ত্রণ (Ad Control)</Typography>
        <Typography variant="body2" color="text.secondary">
          প্রতিটি নেটওয়ার্ক ও প্লেসমেন্ট আলাদাভাবে চালু/বন্ধ করুন। সেভ করার সাথে সাথে নতুন পেজ ভিউ
          এই সেটিংস মানবে; ইতিমধ্যে লোড হওয়া Hilltop ওভারলে বন্ধ করতে রিডারকে পেজ রিলোড করতে হবে।
        </Typography>
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1.5 }}>
          <Chip size="small" color={adsenseOn ? 'success' : 'default'} label={`AdSense: ${adsenseOn ? 'চালু' : 'বন্ধ'}`} />
          <Chip size="small" color={adsterraOn ? 'success' : 'default'} label={`Adsterra: ${adsterraOn ? 'চালু' : 'বন্ধ'}`} />
          <Chip size="small" color={hilltopOn ? 'success' : 'default'} label={`HilltopAds: ${hilltopOn ? 'চালু' : 'বন্ধ'}`} />
          <Chip
            size="small"
            color={adsterraOn && hilltopOn ? 'warning' : 'default'}
            label={adsterraOn && hilltopOn
              ? 'Adsterra is running alongside HilltopAds'
              : adsterraOn ? 'Adsterra only (HilltopAds off)' : hilltopOn ? 'HilltopAds only (Adsterra off)' : 'All ad networks off'}
          />
        </Stack>
        <Alert severity={adsterraOn && hilltopOn ? 'info' : 'warning'} sx={{ mt: 1.5 }}>
          {adsterraOn && hilltopOn
            ? 'Adsterra disabled নয় — এটি HilltopAds-এর সঙ্গে একসাথে চলছে। দুই নেটওয়ার্কের প্লেসমেন্ট আলাদা, তাই একটি বন্ধ করলে অন্যটি চলবে।'
            : adsterraOn
              ? 'Adsterra চলছে, কিন্তু HilltopAds বন্ধ আছে।'
              : hilltopOn
                ? 'HilltopAds চলছে, কিন্তু Adsterra বন্ধ আছে।'
                : 'সব বিজ্ঞাপন নেটওয়ার্ক বন্ধ। পেজে কোনো বিজ্ঞাপন লোড হবে না।'}
        </Alert>
      </Paper>

      <Section title="নেটওয়ার্ক মাস্টার সুইচ" subtitle="Master switches — a network off hides every slot from that network.">
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <Toggle label="AdSense" hint="Google AdSense slots" checked={adsenseOn} onChange={(value) => set('adsense_enabled', value)} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Toggle label="Adsterra" hint="High-performance iframe slots" checked={adsterraOn} onChange={(value) => set('adsterra_enabled', value)} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Toggle label="HilltopAds" hint="Multibanner, in-page push, video, popup" checked={hilltopOn} onChange={(value) => set('hilltop_enabled', value)} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Toggle label="Mobile sidebar ads" hint="বন্ধ থাকলে ফোনে সাইডবার বিজ্ঞাপন দেখাবে না" checked={adCfg.mobile_sidebar_enabled === true} onChange={(value) => set('mobile_sidebar_enabled', value)} />
          </Grid>
        </Grid>
        <TextField
          fullWidth size="small" sx={{ mt: 1.5 }}
          label="Adsterra wrapper URL (optional)"
          helperText="Leave blank to use the bundled API endpoint."
          value={adCfg.adsterra_frame_url || ''}
          onChange={(event) => set('adsterra_frame_url', event.target.value)}
        />
      </Section>

      <Section title="AdSense স্লট" subtitle="IDs from AdSense → Ads → By site → New ad unit.">
        <Grid container spacing={2}>
          {ADSENSE_SLOTS.map(([key, label]) => (
            <Grid item xs={12} sm={6} key={key}>
              <TextField fullWidth size="small" label={label} value={adCfg[key] || ''} onChange={(event) => set(key, event.target.value)} />
            </Grid>
          ))}
        </Grid>
      </Section>

      <Section title="Adsterra স্লট" subtitle="32-character unit keys from the Adsterra dashboard. Blank fields fall back to the bundled defaults.">
        <Grid container spacing={2}>
          {ADSTERRA_SLOTS.map(([key, label]) => (
            <Grid item xs={12} sm={6} key={key}>
              <TextField fullWidth size="small" label={label} value={adCfg[key] || ''} onChange={(event) => set(key, event.target.value)} />
            </Grid>
          ))}
        </Grid>
      </Section>

      <Section title="HilltopAds ফরম্যাট" subtitle="Each format has its own zone URL and switch. Popup frequency is per reader, not per page.">
        {HILLTOP_FORMATS.map(([base, label, hint]) => (
          <Box key={base} sx={{ mb: 1.5, pb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Toggle
              label={label}
              hint={hint}
              checked={on(`${base}_enabled`)}
              onChange={(value) => set(`${base}_enabled`, value)}
            />
            <Grid container spacing={2} sx={{ mt: 0.25 }}>
              <Grid item xs={12} sm={base === 'hilltop_popup' ? 7 : 12}>
                <TextField
                  fullWidth size="small" label={`${label} zone URL`}
                  value={adCfg[`${base}_url`] || ''}
                  onChange={(event) => set(`${base}_url`, event.target.value)}
                />
              </Grid>
              {(base === 'hilltop_inpage' || base === 'hilltop_video') && (
                <Grid item xs={12} sm={5}>
                  <TextField
                    fullWidth size="small" type="number" label="Delay (ms)"
                    inputProps={{ min: 0, max: 60000, step: 100 }}
                    value={adCfg[`${base}_delay_ms`] ?? ''}
                    onChange={(event) => set(`${base}_delay_ms`, Number(event.target.value))}
                  />
                </Grid>
              )}
              {base === 'hilltop_popup' && (
                <Grid item xs={12} sm={5}>
                  <TextField
                    fullWidth size="small" select label="Frequency"
                    value={adCfg.hilltop_popup_frequency || 'session'}
                    onChange={(event) => set('hilltop_popup_frequency', event.target.value)}
                  >
                    <MenuItem value="session">Once per browser session</MenuItem>
                    <MenuItem value="day">Once per calendar day</MenuItem>
                    <MenuItem value="always">Every page load</MenuItem>
                  </TextField>
                </Grid>
              )}
            </Grid>
          </Box>
        ))}
        <Toggle
          label="Also run on /blog"
          hint="Default off — HilltopAds stays on /nobleseek editorial pages only."
          checked={adCfg.hilltop_include_blog === true}
          onChange={(value) => set('hilltop_include_blog', value)}
        />
        {hilltopOn && hilltopFormats.length > 0 && (
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
            Active formats: {hilltopFormats.map(([base, label]) => label).join(', ')}
          </Typography>
        )}
      </Section>

      <Section title="প্লেসমেন্ট নিয়ন্ত্রণ" subtitle="Network-neutral placement switches. A slot only renders when its network AND its placement are both on.">
        {PLACEMENT_GROUPS.map(([group, items]) => (
          <Box key={group} sx={{ mb: 1.5 }}>
            <Typography variant="overline" color="text.secondary">{group}</Typography>
            <Grid container spacing={1}>
              {items.map(([key, label]) => (
                <Grid item xs={12} sm={6} key={key}>
                  <Toggle label={label} checked={on(key)} onChange={(value) => set(key, value)} />
                </Grid>
              ))}
            </Grid>
          </Box>
        ))}
      </Section>

      <Section title="অন্যান্য" subtitle="Legacy density flags kept for compatibility.">
        <Grid container spacing={1}>
          <Grid item xs={12} sm={6}>
            <Toggle label="Article max ads" hint="news_detail_max_ads" checked={adCfg.news_detail_max_ads !== false} onChange={(value) => set('news_detail_max_ads', value)} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Toggle label="Shop ads" hint="shop_ads_enabled" checked={adCfg.shop_ads_enabled === true} onChange={(value) => set('shop_ads_enabled', value)} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Toggle label="Low sitewide auto ads" hint="auto_ads_low_sitewide" checked={adCfg.auto_ads_low_sitewide !== false} onChange={(value) => set('auto_ads_low_sitewide', value)} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Toggle label="Anchor on news only" hint="anchor_on_news_only" checked={adCfg.anchor_on_news_only !== false} onChange={(value) => set('anchor_on_news_only', value)} />
          </Grid>
        </Grid>
      </Section>

      <Divider sx={{ my: 2 }} />
      <Button variant="contained" startIcon={<SaveIcon />} disabled={saving} onClick={onSave}>
        {saving ? 'সংরক্ষণ…' : 'সংরক্ষণ করুন'}
      </Button>
    </Box>
  );
}
