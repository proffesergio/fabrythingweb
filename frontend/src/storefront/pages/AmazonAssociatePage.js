import React from 'react';
import {
    Box, Button, Card, Chip, Container, Divider, Grid, Stack, Typography,
} from '@mui/material';
import {
    ArrowForward, CheckCircle, Headphones, LocalMall, OpenInNew,
    ShoppingBagOutlined, Star, Verified,
} from '@mui/icons-material';
import { motion, useReducedMotion } from 'framer-motion';

export const AMAZON_ASSOCIATE_TAG = 'fabrything-20';

export const AMAZON_PICKS = [
    {
        id: 'B0cYT2ZUl',
        url: 'https://link.amazon/B0cYT2ZUl',
        title: 'CIDER Printed Christmas Relaxed Sleepwear',
        category: 'Fashion',
        eyebrow: 'Holiday pick',
        blurb: 'A relaxed-fit printed sleepwear set picked for cozy holiday mornings and gifting season.',
        bullets: [
            'Soft, relaxed silhouette for lounging',
            'Seasonal print that photographs well',
            'Easy holiday gifting idea',
        ],
        icon: <LocalMall />,
        accent: 'linear-gradient(135deg,#F97316,#E85D4A 55%,#B91C1C)',
    },
    {
        id: 'B08xvHeuw',
        url: 'https://link.amazon/B08xvHeuw',
        title: 'Sony Wireless Bluetooth Headphones with Microphone',
        category: 'Electronics',
        eyebrow: 'Everyday audio',
        blurb: 'Wireless over-ear headphones with a built-in microphone for calls, classes and commute listening.',
        bullets: [
            'Bluetooth wireless listening',
            'Built-in microphone for calls',
            'Comfortable over-ear design',
        ],
        icon: <Headphones />,
        accent: 'linear-gradient(135deg,#4F46E5,#2563EB 55%,#0EA5E9)',
    },
];

function ProductPick({ product, index, reduceMotion }) {
    return (
        <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12 + index * 0.12 }}
            style={{ height: '100%' }}
        >
            <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <Box sx={{
                    position: 'relative', minHeight: 190, px: 3, py: 3,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    color: 'white', background: product.accent, overflow: 'hidden',
                }}>
                    <Box sx={{
                        position: 'absolute', width: 190, height: 190, borderRadius: '50%',
                        right: -40, top: -60, bgcolor: 'rgba(255,255,255,0.16)',
                    }} />
                    <Box sx={{
                        position: 'absolute', width: 110, height: 110, borderRadius: '50%',
                        left: -30, bottom: -50, bgcolor: 'rgba(255,255,255,0.12)',
                    }} />
                    <Box sx={{ position: 'relative', maxWidth: 230 }}>
                        <Chip
                            size="small"
                            icon={<Star sx={{ color: 'white !important', fontSize: 15 }} />}
                            label={product.eyebrow}
                            sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white', fontWeight: 700, mb: 1.2 }}
                        />
                        <Typography variant="h5" fontWeight={800} sx={{ lineHeight: 1.25 }}>
                            {product.title}
                        </Typography>
                    </Box>
                    <Box sx={{
                        position: 'relative', width: 86, height: 86, borderRadius: 3,
                        bgcolor: 'rgba(255,255,255,0.18)', display: 'grid', placeItems: 'center',
                        border: '1px solid rgba(255,255,255,0.3)', flexShrink: 0,
                        '& svg': { fontSize: 44 },
                    }}>
                        {product.icon}
                    </Box>
                </Box>

                <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                        <Chip size="small" label={product.category} color="primary" variant="outlined" />
                        <Chip size="small" icon={<Verified sx={{ fontSize: 15 }} />} label="Amazon Associate" />
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.7 }}>
                        {product.blurb}
                    </Typography>
                    <Stack spacing={0.7} sx={{ mt: 1.5, mb: 2 }}>
                        {product.bullets.map((bullet) => (
                            <Stack direction="row" spacing={0.8} alignItems="flex-start" key={bullet}>
                                <CheckCircle sx={{ fontSize: 17, color: 'success.main', mt: '2px' }} />
                                <Typography variant="body2">{bullet}</Typography>
                            </Stack>
                        ))}
                    </Stack>
                    <Box sx={{ flex: 1 }} />
                    <Button
                        fullWidth
                        variant="contained"
                        color="secondary"
                        component="a"
                        href={product.url}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        endIcon={<OpenInNew />}
                        sx={{ py: 1.2 }}
                    >
                        Check price on Amazon
                    </Button>
                    <Typography variant="caption" color="text.secondary" sx={{ mt: 1, textAlign: 'center' }}>
                        Opens Amazon in a new tab · price and availability shown there
                    </Typography>
                </Box>
            </Card>
        </motion.div>
    );
}

export default function AmazonAssociatePage() {
    const reduceMotion = useReducedMotion();

    return (
        <Box sx={{ pb: { xs: 5, md: 8 } }}>
            <Box sx={{
                position: 'relative', overflow: 'hidden',
                background: 'linear-gradient(135deg,#0F172A 0%,#1E1B4B 58%,#312E81 100%)',
                color: 'white',
            }}>
                <Box sx={{
                    position: 'absolute', width: 460, height: 460, borderRadius: '50%',
                    right: '-8%', top: '-45%',
                    background: 'radial-gradient(circle, rgba(232,93,74,0.5) 0%, transparent 68%)',
                }} />
                <Box sx={{
                    position: 'absolute', width: 380, height: 380, borderRadius: '50%',
                    left: '-5%', bottom: '-55%',
                    background: 'radial-gradient(circle, rgba(99,102,241,0.55) 0%, transparent 68%)',
                }} />
                <Container maxWidth="lg" sx={{ position: 'relative', py: { xs: 6, md: 9 } }}>
                    <motion.div
                        initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <Chip
                            icon={<ShoppingBagOutlined sx={{ color: 'white !important' }} />}
                            label="Amazon Associate picks"
                            sx={{ bgcolor: 'rgba(255,255,255,0.14)', color: 'white', fontWeight: 700, mb: 2 }}
                        />
                        <Typography
                            component="h1"
                            variant="h3"
                            fontWeight={900}
                            sx={{ maxWidth: 760, lineHeight: 1.15, fontSize: { xs: '2rem', md: '3rem' } }}
                        >
                            Amazon finds, hand-picked by Fabrything
                        </Typography>
                        <Typography variant="h6" sx={{ mt: 2, maxWidth: 680, color: 'rgba(255,255,255,0.78)', fontWeight: 400 }}>
                            A small, honest shelf of products we think are worth a look. Every button
                            opens the current Amazon listing so you can compare the live price,
                            seller and delivery options yourself.
                        </Typography>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 3 }}>
                            <Button
                                variant="contained"
                                color="secondary"
                                size="large"
                                href="#amazon-picks"
                                endIcon={<ArrowForward />}
                                sx={{ alignSelf: { xs: 'stretch', sm: 'flex-start' } }}
                            >
                                Browse the picks
                            </Button>
                            <Button
                                variant="outlined"
                                size="large"
                                href="/disclosure"
                                sx={{
                                    color: 'white', borderColor: 'rgba(255,255,255,0.45)',
                                    alignSelf: { xs: 'stretch', sm: 'flex-start' },
                                    '&:hover': { borderColor: 'white', bgcolor: 'rgba(255,255,255,0.08)' },
                                }}
                            >
                                Affiliate disclosure
                            </Button>
                        </Stack>
                        <Typography variant="caption" sx={{ display: 'block', mt: 2.5, color: 'rgba(255,255,255,0.6)' }}>
                            As an Amazon Associate, Fabrything earns from qualifying purchases · Associate tag {AMAZON_ASSOCIATE_TAG}
                        </Typography>
                    </motion.div>
                </Container>
            </Box>

            <Container maxWidth="lg" sx={{ mt: { xs: -3, md: -4 }, position: 'relative', zIndex: 1 }}>
                <Grid container spacing={2}>
                    {[
                        ['Curated, not scraped', 'Two specific picks instead of an endless feed.'],
                        ['Live Amazon pricing', 'The listing is the source of truth for price and stock.'],
                        ['No extra checkout step', 'Buy on Amazon with your existing account.'],
                    ].map(([title, copy], index) => (
                        <Grid item xs={12} md={4} key={title}>
                            <motion.div
                                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.4, delay: 0.1 + index * 0.08 }}
                            >
                                <Card sx={{ p: 2, height: '100%' }}>
                                    <Typography variant="subtitle2" fontWeight={800}>{title}</Typography>
                                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{copy}</Typography>
                                </Card>
                            </motion.div>
                        </Grid>
                    ))}
                </Grid>
            </Container>

            <Container maxWidth="lg" sx={{ mt: { xs: 4, md: 6 } }} id="amazon-picks">
                <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, mb: 2.5, flexWrap: 'wrap' }}>
                    <Box>
                        <Typography variant="overline" color="secondary.main" fontWeight={800}>The shelf</Typography>
                        <Typography component="h2" variant="h4" fontWeight={800}>Two picks to start</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 430 }}>
                        These are affiliate links. If you buy through one, Fabrything may earn a
                        commission at no extra cost to you.
                    </Typography>
                </Box>
                <Grid container spacing={3}>
                    {AMAZON_PICKS.map((product, index) => (
                        <Grid item xs={12} md={6} key={product.id}>
                            <ProductPick product={product} index={index} reduceMotion={reduceMotion} />
                        </Grid>
                    ))}
                </Grid>
            </Container>

            <Container maxWidth="lg" sx={{ mt: { xs: 5, md: 7 } }}>
                <Card sx={{ p: { xs: 2.5, md: 4 } }}>
                    <Grid container spacing={3} alignItems="center">
                        <Grid item xs={12} md={7}>
                            <Typography component="h2" variant="h5" fontWeight={800} gutterBottom>
                                How we choose what goes on this page
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>
                                We look for a clear use case, a sensible specification for the price
                                and a listing that is easy to understand. We do not claim to have
                                physically tested every item, and we do not control Amazon's price,
                                seller, stock or returns process. Always check the listing before
                                buying.
                            </Typography>
                            <Divider sx={{ my: 2 }} />
                            <Typography variant="caption" color="text.secondary">
                                Fabrything is a participant in the Amazon Services LLC Associates
                                Program, an affiliate advertising programme designed to provide a
                                means for sites to earn advertising fees by advertising and linking
                                to Amazon.com. Associate tag: {AMAZON_ASSOCIATE_TAG}.
                            </Typography>
                        </Grid>
                        <Grid item xs={12} md={5}>
                            <Box sx={{
                                p: 2.5, borderRadius: 2, bgcolor: 'action.hover',
                                border: '1px solid', borderColor: 'divider',
                            }}>
                                <Typography variant="subtitle2" fontWeight={800} gutterBottom>
                                    Prefer to browse yourself?
                                </Typography>
                                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                                    Open Amazon with our associate tag and explore current deals.
                                </Typography>
                                <Button
                                    variant="outlined"
                                    fullWidth
                                    component="a"
                                    href={`https://www.amazon.com/deals?tag=${AMAZON_ASSOCIATE_TAG}`}
                                    target="_blank"
                                    rel="noopener noreferrer sponsored"
                                    endIcon={<OpenInNew />}
                                >
                                    Browse Amazon deals
                                </Button>
                            </Box>
                        </Grid>
                    </Grid>
                </Card>
            </Container>
        </Box>
    );
}
