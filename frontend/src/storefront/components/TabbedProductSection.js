import React, { useState } from 'react';
import { Box, Typography, Tabs, Tab } from '@mui/material';
import { TrendingUp, FiberNew, Star } from '@mui/icons-material';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import ProductCard from './ProductCard';

const tabs = [
    { label: 'New Arrivals', icon: <FiberNew />, key: 'newArrivals' },
    { label: 'Trending', icon: <TrendingUp />, key: 'trending' },
    { label: 'Best Sellers', icon: <Star />, key: 'bestSellers' },
];

export default function TabbedProductSection({ trending, newArrivals, bestSellers }) {
    const [activeTab, setActiveTab] = useState(0);
    const reduceMotion = useReducedMotion();

    const data = { trending, newArrivals, bestSellers };
    const activeKey = tabs[activeTab].key;
    const activeProducts = data[activeKey] || [];

    if (!trending?.length && !newArrivals?.length && !bestSellers?.length) return null;

    return (
        <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-50px' }}
            transition={{ duration: 0.5 }}
        >
            <Box sx={{ mb: 6 }}>
                <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, mb: 3, gap: 2 }}>
                    <Typography variant="h5" sx={{ fontWeight: 800, fontSize: { xs: '1.3rem', md: '1.55rem' } }}>
                        Popular Products
                    </Typography>
                    <Tabs
                        value={activeTab}
                        onChange={(_, v) => setActiveTab(v)}
                        variant="scrollable"
                        scrollButtons="auto"
                        allowScrollButtonsMobile
                        aria-label="Popular product collections"
                        sx={{
                            '& .MuiTab-root': {
                                textTransform: 'none',
                                fontWeight: 600,
                                fontSize: { xs: '0.85rem', sm: '0.95rem' },
                                minHeight: 42,
                            },
                            '& .MuiTabs-indicator': {
                                height: 3,
                                borderRadius: 2,
                            },
                        }}
                    >
                        {tabs.map((tab, i) => (
                            <Tab key={i} icon={tab.icon} iconPosition="start" label={tab.label} disabled={!data[tab.key]?.length} />
                        ))}
                    </Tabs>
                </Box>

                <AnimatePresence mode="wait">
                    <motion.div
                        key={activeTab}
                        initial={reduceMotion ? false : { opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -15 }}
                        transition={{ duration: reduceMotion ? 0 : 0.3 }}
                    >
                        <Box sx={{
                            display: 'grid', gap: 1.5,
                            gridTemplateColumns: {
                                xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(4, 1fr)',
                                lg: 'repeat(5, 1fr)', xl: 'repeat(6, 1fr)',
                            },
                        }}>
                            {activeProducts.slice(0, 12).map((product, index) => (
                                <motion.div
                                    key={product.id}
                                    initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    viewport={{ once: true, amount: 0.1 }}
                                    transition={{ duration: 0.35, delay: reduceMotion ? 0 : (index % 6) * 0.05 }}
                                    style={{ height: '100%' }}
                                >
                                    <ProductCard product={product} />
                                </motion.div>
                            ))}
                        </Box>
                    </motion.div>
                </AnimatePresence>
            </Box>
        </motion.div>
    );
}
