import React, { useEffect, useState } from 'react';
import {
    Box, Button, Card, CardActionArea, Chip, Container, Divider, Grid, Rating,
    Skeleton, Stack, Typography,
} from '@mui/material';
import {
    ArrowForward, CheckCircle, LocalMall, OpenInNew, Star,
} from '@mui/icons-material';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import useApi from '../../hooks/APIHandler';
import useSeo from '../useSeo';
import { AMAZON_ASSOCIATE_TAG } from '../amazonConfig';

export { AMAZON_ASSOCIATE_TAG };

const FALLBACK_DETAIL_PATH = (pick) => pick.detail_path || `/amazon/${pick.slug}`;

function categoryLabel(category) {
    if (!category) return 'Hand-picked';
    const parts = category.split(/[›>]/);
    return (parts[parts.length - 1] || category).trim();
}

function priceLabel(pick) {
    if (pick.price == null || pick.price === '') return 'Check live price';
    const value = Number(pick.price);
    if (Number.isNaN(value)) return `$${pick.price}`;
    return `$${value.toFixed(2)}`;
}

function reviewLabel(count) {
    if (!count) return '';
    return count >= 1000 ? `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k reviews` : `${count} reviews`;
}

function ProductPick({ pick, index, reduceMotion }) {
    const bullets = (pick.bullets || []).slice(0, 3);
    const detailPath = FALLBACK_DETAIL_PATH(pick);
    const rating = Number(pick.rating);

    return (
        <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12 + index * 0.12 }}
            style={{ height: '100%' }}
        >
            <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <CardActionArea
                    component={Link}
                    to={detailPath}
                    sx={{ bgcolor: 'background.paper', flexShrink: 0 }}
                    aria-label={`View details for ${pick.title}`}
                >
                    <Box sx={{
                        aspectRatio: '1 / 1', p: { xs: 2, md: 3 },
                        display: 'grid', placeItems: 'center',
                    }}>
                        {pick.image ? (
                            <Box
                                component="img"
                                src={pick.image}
                                alt={pick.title}
                                loading="lazy"
                                sx={{
                                    maxWidth: '100%', maxHeight: '100%', objectFit: 'contain',
                                    transition: 'transform .35s ease',
                                    '&:hover': { transform: 'scale(1.035)' },
                                }}
                            />
                        ) : (
                            <LocalMall sx={{ fontSize: 72, color: 'text.disabled' }} />
                        )}
                    </Box>
                </CardActionArea>

                <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1, flexWrap: 'wrap' }}>
                        <Chip size="small" label={categoryLabel(pick.category)} color="primary" variant="outlined" />
                        {pick.brand && (
                            <Typography variant="caption" color="text.secondary" fontWeight={700}>
                                {pick.brand}
                            </Typography>
                        )}
                    </Stack>

                    <Typography
                        component={Link}
                        to={detailPath}
                        variant="h6"
                        fontWeight={800}
                        sx={{ color: 'text.primary', textDecoration: 'none', lineHeight: 1.35, '&:hover': { color: 'primary.main' } }}
                    >
                        {pick.title}
                    </Typography>

                    <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 1 }}>
                        <Rating value={Number.isNaN(rating) ? 0 : rating} precision={0.1} size="small" readOnly />
                        <Typography variant="caption" color="text.secondary">
                            {reviewLabel(pick.review_count)}
                        </Typography>
                    </Stack>

                    {bullets.length > 0 && (
                        <Stack spacing={0.7} sx={{ mt: 1.5, mb: 2 }}>
                            {bullets.map((bullet) => (
                                <Stack direction="row" spacing={0.8} alignItems="flex-start" key={bullet}>
                                    <CheckCircle sx={{ fontSize: 17, color: 'success.main', mt: '2px', flexShrink: 0 }} />
                                    <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.55 }}>
                                        {bullet}
                                    </Typography>
                                </Stack>
                            ))}
                        </Stack>
                    )}

                    <Box sx={{ flex: 1 }} />

                    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 2 }}>
                        <Typography variant="subtitle1" fontWeight={900}>
                            {priceLabel(pick)}
                        </Typography>
                        <Button
                            component={Link}
                            to={detailPath}
                            size="small"
                            endIcon={<ArrowForward />}
                        >
                            Details
                        </Button>
                    </Stack>
                    <Button
                        fullWidth
                        variant="contained"
                        color="secondary"
                        component="a"
                        href={pick.affiliate_url}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        endIcon={<OpenInNew />}
                        sx={{ mt: 1.25, py: 1.1 }}
                    >
                        Check price on Amazon
                    </Button>
                </Box>
            </Card>
        </motion.div>
    );
}

export default function AmazonAssociatePage() {
    const reduceMotion = useReducedMotion();
    const { callApi } = useApi();
    const [picks, setPicks] = useState(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useSeo({
        title: 'Hand-picked finds — Fabrything',
        description: 'A small shelf of products chosen by Fabrything, with real photos, specifications and live retailer pricing.',
        path: '/amazon',
    });

    useEffect(() => {
        let mounted = true;
        setPicks(null);
        setLoadFailed(false);
        callApi({ url: 'store/amazon-picks/', silent: true }).then((res) => {
            if (!mounted) return;
            if (res?.data?.data) {
                setPicks(res.data.data);
            } else {
                setLoadFailed(true);
                setPicks([]);
            }
        });
        return () => { mounted = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [attempt]);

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
                            icon={<Star sx={{ color: 'white !important' }} />}
                            label="Editor's shelf"
                            sx={{ bgcolor: 'rgba(255,255,255,0.14)', color: 'white', fontWeight: 700, mb: 2 }}
                        />
                        <Typography
                            component="h1"
                            variant="h3"
                            fontWeight={900}
                            sx={{ maxWidth: 760, lineHeight: 1.15, fontSize: { xs: '2rem', md: '3rem' } }}
                        >
                            Hand-picked finds, chosen by Fabrything
                        </Typography>
                        <Typography variant="h6" sx={{ mt: 2, maxWidth: 680, color: 'rgba(255,255,255,0.78)', fontWeight: 400 }}>
                            A small, honest shelf of products worth a closer look. We show the real
                            photos and specifications from the current listing, and every button opens
                            the retailer so you can compare the live price, seller and delivery options.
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
                                Browse the shelf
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
                            Prices, sellers and availability are set by the retailer and can change at any time.
                        </Typography>
                    </motion.div>
                </Container>
            </Box>

            <Container maxWidth="lg" sx={{ mt: { xs: -3, md: -4 }, position: 'relative', zIndex: 1 }}>
                <Grid container spacing={2}>
                    {[
                        ['Real product photos', 'Images and specifications come from the current listing.'],
                        ['Live retailer pricing', 'The listing is the source of truth for price and stock.'],
                        ['No extra checkout step', 'Buy on the retailer with the account you already use.'],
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
                        <Typography component="h2" variant="h4" fontWeight={800}>Picked for a reason</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 430 }}>
                        These are affiliate links. If you buy through one, Fabrything may earn a
                        commission at no extra cost to you.
                    </Typography>
                </Box>

                <Grid container spacing={3}>
                    {picks === null && [1, 2].map((i) => (
                        <Grid item xs={12} md={6} key={i}>
                            <Skeleton variant="rectangular" height={560} sx={{ borderRadius: 2 }} />
                        </Grid>
                    ))}

                    {picks !== null && picks.length === 0 && (
                        <Grid item xs={12}>
                            <Card sx={{ p: { xs: 3, md: 5 }, textAlign: 'center' }}>
                                <LocalMall sx={{ fontSize: 42, color: 'text.disabled', mb: 1 }} />
                                <Typography variant="h6" fontWeight={800}>
                                    {loadFailed ? 'The shelf could not load just now' : 'The shelf is being refreshed'}
                                </Typography>
                                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
                                    {loadFailed
                                        ? 'The server may be waking up. Try again in a few seconds.'
                                        : 'Check back soon — new picks are added from the admin panel.'}
                                </Typography>
                                {loadFailed && (
                                    <Button variant="outlined" onClick={() => setAttempt((n) => n + 1)}>
                                        Try again
                                    </Button>
                                )}
                            </Card>
                        </Grid>
                    )}

                    {picks !== null && picks.map((pick, index) => (
                        <Grid item xs={12} md={6} key={pick.id}>
                            <ProductPick pick={pick} index={index} reduceMotion={reduceMotion} />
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
                                physically tested every item, and we do not control the retailer's
                                price, seller, stock or returns process. Always check the listing
                                before buying.
                            </Typography>
                            <Divider sx={{ my: 2 }} />
                            <Typography variant="caption" color="text.secondary">
                                As an Amazon Associate, Fabrything earns from qualifying purchases.
                                Associate tag: {AMAZON_ASSOCIATE_TAG}.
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
                                    Open the retailer's current deals and explore without our shortlist.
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
                                    Browse current deals
                                </Button>
                            </Box>
                        </Grid>
                    </Grid>
                </Card>
            </Container>
        </Box>
    );
}
