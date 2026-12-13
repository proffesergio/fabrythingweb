import React, { useEffect, useMemo, useState } from 'react';
import {
    Alert, Box, Breadcrumbs, Button, Card, Chip, Container, Divider, Grid,
    Link as MuiLink, Rating, Skeleton, Stack, Typography,
} from '@mui/material';
import {
    ArrowBack, CheckCircle, LocalMall, OpenInNew,
} from '@mui/icons-material';
import { Link, useParams } from 'react-router-dom';
import useApi from '../../hooks/APIHandler';
import useSeo from '../useSeo';
import { AMAZON_ASSOCIATE_TAG } from '../amazonConfig';

function priceLabel(pick) {
    if (pick?.price == null || pick?.price === '') return 'Check the live price';
    const value = Number(pick.price);
    return Number.isNaN(value) ? `$${pick.price}` : `$${value.toFixed(2)}`;
}

function reviewLabel(count) {
    if (!count) return '';
    return count >= 1000 ? `${count.toLocaleString()} ratings` : `${count} ratings`;
}

export default function AmazonPickDetail() {
    const { slug } = useParams();
    const { callApi } = useApi();
    const [pick, setPick] = useState(null);
    const [notFound, setNotFound] = useState(false);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [selectedImage, setSelectedImage] = useState(0);

    useSeo({
        title: pick ? `${pick.title} — Fabrything picks` : 'Hand-picked find — Fabrything',
        description: pick?.description || 'A hand-picked product with photos, specifications and live retailer pricing.',
        path: `/amazon/${slug || ''}`,
    });

    useEffect(() => {
        let mounted = true;
        setPick(null);
        setNotFound(false);
        setFailed(false);
        setSelectedImage(0);
        callApi({ url: `store/amazon-picks/${encodeURIComponent(slug)}/`, silent: true }).then((res) => {
            if (!mounted) return;
            if (res?.data?.data) {
                setPick(res.data.data);
            } else if (res?.status === 404) {
                setNotFound(true);
            } else {
                setFailed(true);
            }
        });
        return () => { mounted = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug, attempt]);

    const images = useMemo(() => {
        if (!pick) return [];
        const all = [pick.image, ...(pick.gallery || [])].filter(Boolean);
        return [...new Set(all)];
    }, [pick]);

    if (notFound) {
        return (
            <Container maxWidth="md" sx={{ py: 8 }}>
                <Card sx={{ p: 4, textAlign: 'center' }}>
                    <LocalMall sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
                    <Typography variant="h5" fontWeight={800}>This pick is no longer on the shelf</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2.5 }}>
                        It may have been removed or hidden while you were away.
                    </Typography>
                    <Button component={Link} to="/amazon" startIcon={<ArrowBack />} variant="contained">
                        Back to the shelf
                    </Button>
                </Card>
            </Container>
        );
    }

    if (failed) {
        return (
            <Container maxWidth="md" sx={{ py: 8 }}>
                <Alert
                    severity="error"
                    action={<Button color="inherit" size="small" onClick={() => setAttempt((n) => n + 1)}>Retry</Button>}
                >
                    Could not load this product just now. The server may be waking up.
                </Alert>
            </Container>
        );
    }

    if (!pick) {
        return (
            <Container maxWidth="lg" sx={{ py: 5 }}>
                <Skeleton variant="text" width={280} height={40} />
                <Grid container spacing={4} sx={{ mt: 1 }}>
                    <Grid item xs={12} md={5}>
                        <Skeleton variant="rectangular" height={420} sx={{ borderRadius: 2 }} />
                    </Grid>
                    <Grid item xs={12} md={7}>
                        <Skeleton variant="text" width="85%" height={48} />
                        <Skeleton variant="text" width="60%" />
                        <Skeleton variant="rectangular" height={160} sx={{ mt: 2, borderRadius: 2 }} />
                    </Grid>
                </Grid>
            </Container>
        );
    }

    const specs = Object.entries(pick.specs || {});
    const bullets = pick.bullets || [];
    const rating = Number(pick.rating);

    return (
        <Box sx={{ pb: { xs: 5, md: 8 } }}>
            <Container maxWidth="lg" sx={{ py: { xs: 3, md: 4 } }}>
                <Breadcrumbs separator="›" sx={{ mb: 2.5 }}>
                    <MuiLink component={Link} to="/" underline="hover" color="inherit">Home</MuiLink>
                    <MuiLink component={Link} to="/amazon" underline="hover" color="inherit">Hand-picked finds</MuiLink>
                    <Typography color="text.primary" noWrap sx={{ maxWidth: 320 }}>{pick.title}</Typography>
                </Breadcrumbs>

                <Grid container spacing={{ xs: 3, md: 5 }}>
                    <Grid item xs={12} md={5}>
                        <Card sx={{ p: 2, position: 'sticky', top: 90 }}>
                            <Box sx={{ aspectRatio: '1 / 1', display: 'grid', placeItems: 'center', p: 1 }}>
                                {images[selectedImage] ? (
                                    <Box
                                        component="img"
                                        src={images[selectedImage]}
                                        alt={pick.title}
                                        sx={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                                    />
                                ) : (
                                    <LocalMall sx={{ fontSize: 96, color: 'text.disabled' }} />
                                )}
                            </Box>
                            {images.length > 1 && (
                                <Stack direction="row" spacing={1} sx={{ mt: 1.5, overflowX: 'auto', pb: 0.5 }}>
                                    {images.map((src, index) => (
                                        <Box
                                            key={`${src}-${index}`}
                                            component="button"
                                            type="button"
                                            onClick={() => setSelectedImage(index)}
                                            aria-label={`Show image ${index + 1}`}
                                            sx={{
                                                p: 0.5, width: 64, height: 64, flexShrink: 0, cursor: 'pointer',
                                                borderRadius: 1.5, bgcolor: 'background.paper',
                                                border: '2px solid',
                                                borderColor: index === selectedImage ? 'primary.main' : 'divider',
                                            }}
                                        >
                                            <Box
                                                component="img"
                                                src={src}
                                                alt=""
                                                sx={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                            />
                                        </Box>
                                    ))}
                                </Stack>
                            )}
                        </Card>
                    </Grid>

                    <Grid item xs={12} md={7}>
                        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5, flexWrap: 'wrap' }}>
                            <Chip size="small" color="primary" label={pick.brand || 'Hand-picked'} />
                            {pick.category && (
                                <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 420 }}>
                                    {pick.category}
                                </Typography>
                            )}
                        </Stack>

                        <Typography component="h1" variant="h4" fontWeight={900} sx={{ lineHeight: 1.22 }}>
                            {pick.title}
                        </Typography>

                        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1.5 }}>
                            <Rating value={Number.isNaN(rating) ? 0 : rating} precision={0.1} readOnly />
                            <Typography variant="body2" color="text.secondary">
                                {reviewLabel(pick.review_count)}
                            </Typography>
                        </Stack>

                        <Typography variant="h5" fontWeight={900} sx={{ mt: 2 }}>
                            {priceLabel(pick)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Price shown when we last checked the listing. Confirm the current price and availability on the retailer's page.
                        </Typography>

                        {pick.description && (
                            <Typography variant="body1" color="text.secondary" sx={{ mt: 2.5, lineHeight: 1.8 }}>
                                {pick.description}
                            </Typography>
                        )}

                        {bullets.length > 0 && (
                            <Stack spacing={1} sx={{ mt: 2.5 }}>
                                {bullets.slice(0, 6).map((bullet) => (
                                    <Stack direction="row" spacing={1} alignItems="flex-start" key={bullet}>
                                        <CheckCircle sx={{ fontSize: 19, color: 'success.main', mt: '2px', flexShrink: 0 }} />
                                        <Typography variant="body2">{bullet}</Typography>
                                    </Stack>
                                ))}
                            </Stack>
                        )}

                        <Button
                            fullWidth
                            size="large"
                            variant="contained"
                            color="secondary"
                            component="a"
                            href={pick.affiliate_url}
                            target="_blank"
                            rel="noopener noreferrer sponsored"
                            endIcon={<OpenInNew />}
                            sx={{ mt: 3, py: 1.4 }}
                        >
                            Check price on Amazon
                        </Button>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, textAlign: 'center' }}>
                            Opens the retailer in a new tab. Fabrything may earn a commission from qualifying purchases
                            (associate tag {AMAZON_ASSOCIATE_TAG}).
                        </Typography>

                        {specs.length > 0 && (
                            <Card sx={{ mt: 3.5, p: { xs: 2, md: 3 } }}>
                                <Typography variant="h6" fontWeight={800} gutterBottom>Specifications</Typography>
                                <Divider sx={{ mb: 1.5 }} />
                                <Grid container spacing={1.5}>
                                    {specs.map(([label, value]) => (
                                        <Grid item xs={12} sm={6} key={label}>
                                            <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.4 }}>
                                                {label}
                                            </Typography>
                                            <Typography variant="body2" fontWeight={600}>{value}</Typography>
                                        </Grid>
                                    ))}
                                </Grid>
                            </Card>
                        )}
                    </Grid>
                </Grid>
            </Container>
        </Box>
    );
}
