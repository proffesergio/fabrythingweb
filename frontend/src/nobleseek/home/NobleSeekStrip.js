import React, { useEffect, useState } from 'react';
import { Box, Container, Grid, Typography, Button } from '@mui-material';
import { LinearProgress } from '@mui-material';
import Link from 'react-router-dom';
import { useAdConfig, fetchLatestStrip } from '../api';
import NewsCard, { NewsCardSkeleton } from '../components/NewsCard';
import AdSlotAdsterra from '../../ads/AdSlotAdsterra';
import { NS_ACCENT } from '../portal/PortalHeader';

// Homepage funnel strip: latest 4 NobleSeek cards -> drives shop visitors to news (and back).
export default function NobleSeekStrip() {
  const adConfig = useAdConfig();
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    fetchLatestStrip().then(setItems).catch(() => {}).finally(() => setIsLoading(false));
  }, []);
  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 2 }}>
      {isLoading ? (
        <LinearProgress variant="determinate" sx={{ height: 3, mb: 1, bgcolor: 'transparent', '& .MuiLinearProgress-bar': { bgcolor: NS_ACCENT } }} />
      ) : (
        <LinearProgress variant="determinate" sx={{ display: 'none' }} />
      )}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
        <Typography variant="h5" fontWeight={900}>
          NobleSeek <Typography component="span" variant="body2" color="text.secondary">— সর্বশেষ সংবাদ</Typography>
        </Typography>
        <Button component={Link} to="/nobleseek" size="small" variant="outlined">All news</Button>
      </Box>
      {isLoading ? (
        <Grid container spacing={2}>
          {Array.from({ length: 4 }).map((_, i) => (
            <Grid item xs={12} sm={6} md={3} key={i}>
              <NewsCardSkeleton />
            </Grid>
          ))}
        </Grid>
      ) : (
        <Grid container spacing={2}>
          {items.slice(0, 4).map((a) => (
            <Grid item xs={12} sm={6} md={3} key={a.id || a.slot}>
              <NewsCard article={a} utm="homepage-strip" />
            </Grid>
          ))}
        </Grid>
      )}
      <AdSlotAdsterra slotId={adConfig.slot_adsterra_728x90} placement="leaderboard" label="News Homepage Leaderboard" />
    </Container>
  );
}
