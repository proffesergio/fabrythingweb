import React from 'react';
import { Outlet } from 'react-router-dom';
import { Box } from '@mui/material';
import NewsFonts from '../NewsFonts';
import PortalHeader from '../portal/PortalHeader';
import NewsFooter from '../portal/NewsFooter';
import HilltopAds from '../ads/HilltopAds';

// Standalone NobleSeek news portal shell — no shop chrome (no cart, menus,
// chat, Fabrything branding). Typography + section nav mirror a classic
// Bangla newspaper front page.
export default function NobleSeekLayout() {
  return (
    <Box className="ns-sans ns-newspaper" sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', bgcolor: '#ffffff', color: '#141414' }}>
      <NewsFonts />
      <PortalHeader />
      <HilltopAds />
      <Box component="main" sx={{ flex: 1, minWidth: 0 }}>
        <Outlet />
      </Box>
      <NewsFooter />
    </Box>
  );
}
