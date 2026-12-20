import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import useSeo from '../useSeo';
import {
    Box, Container, Grid, Typography, Button, Rating, Chip,
    Tab, Tabs, IconButton, Dialog, DialogTitle, DialogContent, Paper,
    Table, TableHead, TableBody, TableRow, TableCell, Skeleton, Breadcrumbs, Alert,
    Accordion, AccordionSummary, AccordionDetails,
} from '@mui/material';
import { ShoppingCart, Add, Remove, NavigateNext, LocalShipping, MedicalInformation, ExpandMore } from '@mui/icons-material';
import { useParams, Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { addToCart } from '../../redux/reducer/cartSlice';
import useApi from '../../hooks/APIHandler';
import ProductCard from '../components/ProductCard';
import TopProgressBar from '../components/TopProgressBar';
import { SUPPORT } from './legal/content';
import { taka } from '../format';
import { trackViewItem, trackAddToCart } from '../../utils/analytics';

// Backend descriptions now arrive as blank-line-separated paragraphs
// (catalog/description_cleaning.py); legacy rows use single newlines, which
// are scrape wraps, not paragraph breaks. Normalise both shapes here so
// the detail page never renders a wall of text or blank gaps: split on
// blank lines, join wrapped lines with a space, drop empties.
export function descriptionParagraphs(text) {
    if (!text) return [];
    return String(text)
        .split(/\n\s*\n/)
        .map((para) => para.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim())
        .filter(Boolean);
}

// Group paragraphs into prose / heading / Q&A blocks. Scraped tech copy
// ends with FAQ pairs ("Can the RAM be upgraded?" + "Yes. ...") that read
// as a wall of text; pairing a short question paragraph with the following
// answer lets the UI render them as toggling Q&A accordions instead.
export function descriptionBlocks(text) {
    const paras = descriptionParagraphs(text);
    const isQuestion = (p) => p.length <= 140 && p.endsWith('?');
    const isHeading = (p) => p.length <= 90 && !/[.!?]$/.test(p) && p.split(/\s+/).length <= 12;
    const blocks = [];
    for (let i = 0; i < paras.length;) {
        const para = paras[i];
        const next = paras[i + 1];
        if (isQuestion(para) && next && !isQuestion(next)) {
            blocks.push({ type: 'qa', q: para, a: next });
            i += 2;
        } else if (isHeading(para)) {
            blocks.push({ type: 'heading', text: para });
            i += 1;
        } else {
            blocks.push({ type: 'para', text: para });
            i += 1;
        }
    }
    return blocks;
}

export default function ProductDetail() {
    const { slug } = useParams();
    const [product, setProduct] = useState(null);
    useSeo({
        title: product ? `${product.name} — Fabrything` : 'Product — Fabrything',
        description: (product?.description || 'Explore product details and order online from Fabrything.').replace(/<[^>]*>/g, '').slice(0, 160),
        path: `/product/${slug}`,
    });
    const [selectedImage, setSelectedImage] = useState(0);
    const [selectedSize, setSelectedSize] = useState('');
    const [quantity, setQuantity] = useState(1);
    const [added, setAdded] = useState(false);
    const [fetchFailed, setFetchFailed] = useState(false);
    const [retry, setRetry] = useState(0);
    const [tab, setTab] = useState(0);
    const [sizeChartOpen, setSizeChartOpen] = useState(false);
    const [sizeChartUnit, setSizeChartUnit] = useState('inch');
    const { callApi, loading } = useApi();
    const dispatch = useDispatch();
    const reduceMotion = useReducedMotion();

    useEffect(() => {
        let cancelled = false;
        setProduct(null);
        setFetchFailed(false);
        setAdded(false);
        setSelectedImage(0);
        setSelectedSize('');
        setQuantity(1);
        setTab(0);
        setSizeChartOpen(false);
        const fetchProduct = async () => {
            const res = await callApi({ url: `store/products/${slug}/` });
            if (!cancelled && res?.data?.data) {
                setProduct(res.data.data);
                const p = res.data.data;
                // GA4 view_item (also mirrors to Pixel ViewContent + backend).
                trackViewItem({
                    id: p.id, name: p.name,
                    price: p.discount_price || p.initial_selling_price,
                });
                const vs = res.data.data.variants;
                if (Array.isArray(vs) && vs.length > 0) {
                    const firstInStock = vs.find(v => v.in_stock) || vs[0];
                    setSelectedSize(firstInStock.size);
                } else {
                    const sizes = res.data.data.available_sizes;
                    if (Array.isArray(sizes) && sizes.length > 0) setSelectedSize(sizes[0]);
                }
            } else if (!cancelled) {
                setFetchFailed(true);
            }
        };
        fetchProduct();
        window.scrollTo(0, 0);
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug, retry]);

    if (fetchFailed && !loading) {
        return <Container maxWidth="lg" sx={{ py: 6 }}>
            <Alert severity="warning" action={<Button onClick={() => setRetry(n => n + 1)}>Retry</Button>}>
                We couldn’t load this product. Please try again.
            </Alert>
            <Button component={Link} to="/shop" sx={{ mt: 2 }}>Back to shop</Button>
        </Container>;
    }

    if (loading || !product) {
        // Skeletons alone read as a broken page during a ~50s cold start; the
        // bar keeps moving and explains itself once the wait stops looking
        // normal. Rendered alongside the skeletons, not instead of them.
        return (
            <>
            <TopProgressBar loading label="Loading product" />
            <Container maxWidth="lg" sx={{ py: 4 }}>
                <Grid container spacing={4}>
                    <Grid item xs={12} md={6}>
                        <Skeleton variant="rectangular" height={500} sx={{ borderRadius: 2 }} />
                    </Grid>
                    <Grid item xs={12} md={6}>
                        <Skeleton width="40%" height={30} />
                        <Skeleton width="80%" height={40} />
                        <Skeleton width="30%" height={40} />
                    </Grid>
                </Grid>
            </Container>
            </>
        );
    }

    const images = Array.isArray(product.image) ? product.image : [];
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const selectedVariant = variants.find(v => v.size === selectedSize) || variants[0] || null;
    const price = selectedVariant
        ? Number(selectedVariant.effective_price)
        : (product.discount_price || product.initial_selling_price);
    const hasDiscount = product.discount_price && product.discount_price < product.initial_selling_price;
    // Prefer real variant sizes; fall back to the legacy available_sizes list.
    const variantSizes = [...new Set(variants.map(v => v.size).filter(Boolean))];
    const sizes = variantSizes.length
        ? variantSizes
        : (Array.isArray(product.available_sizes) ? product.available_sizes : []);
    const inStock = selectedVariant ? selectedVariant.in_stock : false;
    const rawSpecs = product.specifications && typeof product.specifications === 'object' ? product.specifications : {};
    // Pharmacy lines carry their detail in dedicated columns, not in the
    // free-form `specifications` blob -- an imported medicine has an empty blob
    // and would otherwise render "No specifications available" while the API
    // was serving generic name, strength and dosage form all along.
    const medicineSpecs = {
        ...(product.generic_name ? { 'Generic name': product.generic_name } : {}),
        ...(product.strength ? { Strength: product.strength } : {}),
        ...(product.dosage_form ? { 'Dosage form': product.dosage_form } : {}),
        ...(product.pack_size ? { 'Pack size': product.pack_size } : {}),
        ...(product.manufacturer ? { Manufacturer: product.manufacturer } : {}),
        ...(product.brand ? { Brand: product.brand } : {}),
    };
    const specs = { ...medicineSpecs, ...rawSpecs };
    const highlights = Array.isArray(product.highlights) ? product.highlights : [];
    const sizeChart = product.size_chart && typeof product.size_chart === 'object' ? product.size_chart : {};
    // Fashion-only, and never an empty table: a size chart is only shown at
    // all when there is at least one size with at least one measurement --
    // most Fabrilife products (and every non-fashion product) have none.
    const sizeChartSizes = Object.keys(sizeChart).filter(
        size => sizeChart[size] && Object.keys(sizeChart[size]).length > 0
    );
    const sizeChartMeasurementKeys = sizeChartSizes.length
        ? [...new Set(sizeChartSizes.flatMap(size => Object.keys(sizeChart[size])))]
        : [];
    const hasSizeChart = sizeChartSizes.length > 0 && sizeChartMeasurementKeys.length > 0;
    // The source data is in inches (see catalog.models.Products.size_chart);
    // CM is a straight unit conversion computed here rather than sourced
    // separately, so it can never drift out of sync with the inch values.
    const inchToCm = (value) => Math.round(value * 2.54 * 10) / 10;
    const freeDelivery = !!product.free_shipping;
    const maxQuantity = Math.max(0, Number(selectedVariant?.stock_quantity) || 0);
    const cartQuantity = Math.min(quantity, maxQuantity);

    const handleAddToCart = () => {
        if (!selectedVariant || !inStock || cartQuantity < 1) return;
        const firstImage = Array.isArray(product.image) && product.image.length ? product.image[0] : '';
        dispatch(addToCart({
            variantId: selectedVariant.id,
            productId: product.id,
            name: product.name,
            slug: product.slug,
            image: firstImage,
            sku: selectedVariant.sku,
            size: selectedVariant.size,
            color: selectedVariant.color,
            price: Number(selectedVariant.effective_price),
            stock: selectedVariant.stock_quantity,
            shipping_fee: product.shipping_fee,
            free_shipping: !!product.free_shipping,
            quantity: cartQuantity,
        }));
        setAdded(true);
        // GA4 add_to_cart (also mirrors to Pixel AddToCart + backend).
        trackAddToCart({
            id: selectedVariant.id, name: product.name,
            price: Number(selectedVariant.effective_price), quantity: cartQuantity,
        });
    };

    return (
        <Container maxWidth={false} sx={{ py: 3, maxWidth: { xl: 1680 }, px: { xs: 1.5, sm: 2, lg: 3 } }}>
            {/* Breadcrumbs */}
            <Breadcrumbs aria-label="Breadcrumb" separator={<NavigateNext fontSize="small" />} sx={{ mb: 2 }}>
                <Typography component={Link} to="/" color="inherit" sx={{ textDecoration: 'none' }}>Home</Typography>
                <Typography component={Link} to="/shop" color="inherit" sx={{ textDecoration: 'none' }}>Shop</Typography>
                <Typography color="text.primary">{product.name}</Typography>
            </Breadcrumbs>

            <Grid container spacing={{ xs: 3, md: 4 }} alignItems="flex-start">
                <Grid item xs={12} md={6} sx={{ minWidth: 0 }}>
                    <Box sx={{ position: { md: 'sticky' }, top: 96 }}>
                        <Paper variant="outlined" sx={{
                            position: 'relative', width: '100%', aspectRatio: '1 / 1',
                            boxSizing: 'border-box', borderRadius: 2, overflow: 'hidden',
                            bgcolor: '#fff', p: { xs: 1.5, md: 2 },
                        }}>
                            {hasDiscount && <Chip label="Sale" color="secondary" size="small"
                                sx={{ position: 'absolute', left: 16, top: 16, zIndex: 1, fontWeight: 700 }} />}
                            {images.length ? <img src={images[selectedImage] || images[0]}
                                alt={`${product.name}${selectedImage ? ` — view ${selectedImage + 1}` : ''}`}
                                loading="eager" fetchpriority="high" decoding="async"
                                style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                                onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = '/placeholder.png'; }}
                            /> : <Box sx={{ height: '100%', display: 'grid', placeItems: 'center' }}>
                                <Typography color="text.secondary">No image available</Typography>
                            </Box>}
                        </Paper>
                        {images.length > 1 && <Box role="group" aria-label="Product images"
                            sx={{ display: 'flex', gap: 1, overflowX: 'auto', py: 1.5 }}>
                            {images.map((img, i) => <Box component="button" key={`${img}-${i}`}
                                aria-label={`View product image ${i + 1}`} aria-pressed={selectedImage === i}
                                onClick={() => setSelectedImage(i)} sx={{
                                    width: 72, height: 72, flexShrink: 0, boxSizing: 'border-box',
                                    bgcolor: '#fff', border: '2px solid', borderRadius: 1.5, p: 0.5,
                                    borderColor: selectedImage === i ? 'secondary.main' : 'divider', cursor: 'pointer',
                                    '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
                                }}><img src={img} alt="" loading="lazy" decoding="async"
                                    style={{ width: '100%', height: '100%', objectFit: 'contain' }} /></Box>)}
                        </Box>}
                    </Box>
                </Grid>

                <Grid item xs={12} md={6} sx={{ minWidth: 0 }}>
                    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, borderRadius: 2 }}>
                        {product.brand && <Typography variant="overline" color="secondary.main"
                            sx={{ fontWeight: 700, letterSpacing: 1.2 }}>{product.brand}</Typography>}
                        <Typography variant="h4" component="h1" sx={{ fontWeight: 800, mb: 2,
                            fontSize: { xs: '1.5rem', md: '1.85rem' }, lineHeight: 1.25, letterSpacing: '-0.02em' }}>
                            {product.name}
                        </Typography>
                        {product.average_rating > 0 && <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 2 }}>
                            <Rating value={product.average_rating} precision={0.5} size="small" readOnly />
                            <Typography variant="body2" color="text.secondary">{product.average_rating} ({product.review_count} reviews)</Typography>
                        </Box>}
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mb: 2.5 }}>
                            <Typography variant="h4" sx={{ fontWeight: 800 }}>{taka(price)}</Typography>
                            {hasDiscount && <>
                                <Typography sx={{ textDecoration: 'line-through', color: 'text.secondary' }}>{taka(product.initial_selling_price)}</Typography>
                                <Chip label={`${product.discount_percentage}% off`} color="secondary" size="small" />
                            </>}
                        </Box>
                        {(product.material || product.color || product.gender) && <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                            {[product.material, product.color, product.gender].filter(Boolean).map((label, i) =>
                                <Chip key={i} label={label} variant="outlined" size="small" />)}
                        </Box>}
                        {sizes.length > 0 && <Box sx={{ mb: 2.5 }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                <Typography variant="subtitle2" fontWeight={700}>Select Size</Typography>
                                {hasSizeChart && <Button size="small" onClick={() => setSizeChartOpen(true)}>Size Chart</Button>}
                            </Box>
                            <Box role="group" aria-label="Product size" sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                {sizes.map(size => {
                                    const variant = variants.find(v => v.size === size);
                                    return <Button key={size} aria-pressed={selectedSize === size}
                                        variant={selectedSize === size ? 'contained' : 'outlined'}
                                        color={selectedSize === size ? 'primary' : 'inherit'}
                                        disabled={!!variant && !variant.in_stock}
                                        onClick={() => { setSelectedSize(size); setQuantity(1); setAdded(false); }}
                                        sx={{ minWidth: 52, height: 44, px: 1.5, fontWeight: 600 }}>{size}</Button>;
                                })}
                            </Box>
                        </Box>}
                        <Box sx={{ mb: 2 }}>
                            <Typography variant="body2" color={inStock ? 'success.main' : 'text.secondary'} fontWeight={600}>
                                {selectedVariant ? (inStock ? (maxQuantity <= 5 ? `Only ${maxQuantity} left` : 'In stock') : 'Out of stock') : 'Unavailable'}
                            </Typography>
                        </Box>
                        {product.requires_prescription && <Alert severity="info" icon={<MedicalInformation />} sx={{ mb: 2 }}>
                            <Typography variant="subtitle2" fontWeight={700}>Prescription medicine</Typography>
                            <Typography variant="body2">This item needs a valid prescription. Online sale is not open yet — call us on {SUPPORT.whatsapp} to order it.</Typography>
                        </Alert>}
                        <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>Quantity</Typography>
                        <Box sx={{ display: 'flex', alignItems: 'stretch', flexWrap: { xs: 'wrap', sm: 'nowrap' }, gap: 1.5, mb: 2 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', border: '1px solid', borderColor: 'divider', borderRadius: 1.5, overflow: 'hidden', flexShrink: 0 }}>
                                <IconButton aria-label="Decrease quantity" disabled={quantity <= 1 || !inStock}
                                    onClick={() => { setQuantity(q => Math.max(1, q - 1)); setAdded(false); }} sx={{ borderRadius: 0, width: 44, height: 48 }}><Remove fontSize="small" /></IconButton>
                                <Typography aria-live="polite" sx={{ width: 32, textAlign: 'center', fontWeight: 700 }}>{quantity}</Typography>
                                <IconButton aria-label="Increase quantity" disabled={!inStock || quantity >= maxQuantity}
                                    onClick={() => { setQuantity(q => Math.min(maxQuantity, q + 1)); setAdded(false); }} sx={{ borderRadius: 0, width: 44, height: 48 }}><Add fontSize="small" /></IconButton>
                            </Box>
                            <Button variant="contained" color="secondary" size="large"
                                disabled={!inStock || !maxQuantity || product.requires_prescription}
                                startIcon={<ShoppingCart />} onClick={handleAddToCart}
                                sx={{ flex: '1 1 auto', minHeight: 48, px: 2, fontSize: '0.95rem' }}>
                                {product.requires_prescription ? 'Prescription required' : inStock ? `Add to Cart - ${taka(price * quantity)}` : 'Out of Stock'}
                            </Button>
                        </Box>
                        {added && <Alert severity="success" sx={{ mb: 2 }}>Added to your cart. <Link to="/cart">View cart</Link></Alert>}
                        <Box component="section" aria-label="Delivery information" sx={{ bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider', borderRadius: 1.5, p: 2, mt: 2.5 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                                <LocalShipping fontSize="small" color="action" />
                                <Typography variant="subtitle2" fontWeight={700}>Delivery</Typography>
                            </Box>
                            {freeDelivery ? <Typography variant="body2" color="success.main" fontWeight={700}>Free delivery</Typography> : <>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}><Typography variant="body2">Inside Dhaka</Typography><Typography variant="body2" fontWeight={700}>BDT 70</Typography></Box>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mt: 0.75 }}><Typography variant="body2">Outside Dhaka</Typography><Typography variant="body2" fontWeight={700}>BDT 120</Typography></Box>
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Delivery is added at checkout. Product-specific charges, if any, are shown there.</Typography>
                            </>}
                        </Box>
                    </Paper>
                </Grid>
            </Grid>

            {/* Description lives full-width BELOW the photo/buy-panel row.
                Previously it sat in the right column under the buy box while
                the tall photo column left dead space beneath the thumbnails;
                long tech copy now gets the whole page width. FAQ pairs from
                the copy become Q&A accordions instead of wall text. */}
            {(product.description || highlights.length > 0) && (
                <Paper variant="outlined" sx={{ mt: 4, p: { xs: 2, md: 3.5 }, borderRadius: 2 }}>
                    {product.description && <>
                        <Typography variant="h6" fontWeight={700} gutterBottom>Description</Typography>
                        {descriptionBlocks(product.description).map((block, i, arr) => {
                            const justifySx = { lineHeight: 1.75, textAlign: 'justify', hyphens: 'auto', overflowWrap: 'break-word' };
                            if (block.type === 'heading') {
                                return <Typography key={i} variant="subtitle2" fontWeight={700} sx={{ mt: i > 0 ? 2 : 0, mb: 0.5 }}>{block.text}</Typography>;
                            }
                            if (block.type === 'qa') {
                                const firstQA = !arr.slice(0, i).some((b) => b.type === 'qa');
                                return (
                                    <Box key={i}>
                                        {firstQA && <Typography variant="subtitle2" fontWeight={700} sx={{ mt: 2.5, mb: 1 }}>Questions &amp; Answers</Typography>}
                                        <Accordion variant="outlined" sx={{ mb: 1, '&:before': { display: 'none' } }}>
                                            <AccordionSummary expandIcon={<ExpandMore />} sx={{ py: 0 }}>
                                                <Typography variant="body2" fontWeight={600}>{block.q}</Typography>
                                            </AccordionSummary>
                                            <AccordionDetails>
                                                <Typography variant="body2" color="text.secondary" sx={justifySx}>{block.a}</Typography>
                                            </AccordionDetails>
                                        </Accordion>
                                    </Box>
                                );
                            }
                            return <Typography key={i} variant="body2" color="text.secondary" sx={{ ...justifySx, mb: i < arr.length - 1 ? 1 : 0 }}>{block.text}</Typography>;
                        })}
                    </>}
                    {highlights.length > 0 && <Box sx={{ mt: product.description ? 3 : 0 }}>
                        <Typography variant="subtitle2" fontWeight={700} gutterBottom>Highlights</Typography>
                        <Box component="ul" sx={{ m: 0, pl: 2.5 }}>{highlights.map((h, i) => <Typography component="li" variant="body2" key={i} color="text.secondary" sx={{ mb: 0.5, lineHeight: 1.7 }}>{h}</Typography>)}</Box>
                    </Box>}
                </Paper>
            )}

            {/* Specifications, Reviews, Q&A */}
            <Paper variant="outlined" sx={{ mt: 6, borderRadius: 2, overflow: 'hidden' }}>
                <Tabs
                    value={tab}
                    onChange={(_, v) => setTab(v)}
                    variant="scrollable"
                    scrollButtons="auto"
                    allowScrollButtonsMobile
                    sx={{ borderBottom: '1px solid', borderColor: 'divider', px: 1 }}
                >
                    <Tab label="Specifications" />
                    <Tab label={`Reviews (${product.review_count})`} />
                    <Tab label="Questions & Answers" />
                </Tabs>

                <Box sx={{ p: { xs: 2, sm: 3 } }}>
                    {tab === 0 && (
                        Object.keys(specs).length > 0 ? (
                            <Table size="small" sx={{ tableLayout: 'fixed', overflowWrap: 'anywhere' }}>
                                <TableBody>
                                    {Object.entries(specs).map(([key, val]) => (
                                        <TableRow
                                            key={key}
                                            sx={{
                                                '&:nth-of-type(odd)': { bgcolor: 'action.hover' },
                                                '& td': { border: 0 },
                                            }}
                                        >
                                            <TableCell sx={{ fontWeight: 600, width: '30%', textTransform: 'capitalize' }}>
                                                {key.replace(/_/g, ' ')}
                                            </TableCell>
                                            <TableCell>{typeof val === 'object' ? JSON.stringify(val) : String(val)}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        ) : (
                            <Typography color="text.secondary">No specifications available.</Typography>
                        )
                    )}

                    {tab === 1 && (
                        <Box>
                            {product.reviews?.length > 0 ? product.reviews.map(review => (
                                <Box key={review.id} sx={{ mb: 3, pb: 3, '&:not(:last-child)': { borderBottom: '1px solid', borderColor: 'divider' } }}>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                                        <Rating value={review.rating} size="small" readOnly />
                                        <Typography variant="body2" fontWeight={600}>{review.reviewer_name}</Typography>
                                    </Box>
                                    <Typography variant="body2" color="text.secondary">{review.reviews}</Typography>
                                </Box>
                            )) : (
                                <Typography color="text.secondary">No reviews yet.</Typography>
                            )}
                        </Box>
                    )}

                    {tab === 2 && (
                        <Box>
                            {product.questions?.length > 0 ? product.questions.map(q => (
                                <Box key={q.id} sx={{ mb: 3, pb: 3, '&:not(:last-child)': { borderBottom: '1px solid', borderColor: 'divider' } }}>
                                    <Typography variant="body2" fontWeight={600}>Q: {q.question}</Typography>
                                    {q.answer && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>A: {q.answer}</Typography>}
                                </Box>
                            )) : (
                                <Typography color="text.secondary">No questions yet.</Typography>
                            )}
                        </Box>
                    )}
                </Box>
            </Paper>

            {/* Related Products */}
            {product.related_products?.length > 0 && (
                <Box sx={{ mt: 6 }}>
                    <Typography variant="h5" sx={{ mb: 3 }}>You May Also Like</Typography>
                    <Grid container spacing={2}>
                        {product.related_products.filter(p => p.id !== product.id && p.slug !== product.slug).slice(0, 8).map((p, index) => (
                            <Grid item xs={6} sm={3} key={p.id}>
                                <motion.div
                                    initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    viewport={{ once: true, amount: 0.1 }}
                                    transition={{ duration: 0.35, delay: reduceMotion ? 0 : (index % 4) * 0.06 }}
                                    style={{ height: '100%' }}
                                >
                                    <ProductCard product={p} />
                                </motion.div>
                            </Grid>
                        ))}
                    </Grid>
                </Box>
            )}

            {/* Size Chart Dialog -- only ever mounted with content when there is
                real data (hasSizeChart), so it can never render an empty table. */}
            {hasSizeChart && (
                <Dialog open={sizeChartOpen} onClose={() => setSizeChartOpen(false)} maxWidth="xs" fullWidth>
                    <DialogTitle sx={{ pb: 0.5 }}>
                        Size chart
                        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 400 }}>
                            In {sizeChartUnit === 'cm' ? 'centimeters' : 'inches'} (Expected Deviation &lt; 3%)
                        </Typography>
                    </DialogTitle>
                    <DialogContent sx={{ overflowX: 'auto' }}>
                        <Tabs
                            value={sizeChartUnit}
                            onChange={(_, v) => setSizeChartUnit(v)}
                            sx={{ mb: 2, minHeight: 36 }}
                        >
                            <Tab value="inch" label="INCH" sx={{ minHeight: 36, py: 0.5 }} />
                            <Tab value="cm" label="CM" sx={{ minHeight: 36, py: 0.5 }} />
                        </Tabs>
                        <Table size="small" sx={{ minWidth: 280 }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 700 }}>Size</TableCell>
                                    {sizeChartMeasurementKeys.map(key => (
                                        <TableCell key={key} sx={{ fontWeight: 700, textTransform: 'capitalize' }}>
                                            {key.replace(/_/g, ' ')}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {sizeChartSizes.map(size => (
                                    <TableRow key={size}>
                                        <TableCell sx={{ fontWeight: 600 }}>{size}</TableCell>
                                        {sizeChartMeasurementKeys.map(key => {
                                            const raw = sizeChart[size]?.[key];
                                            if (raw == null) return <TableCell key={key}>-</TableCell>;
                                            const value = sizeChartUnit === 'cm' ? inchToCm(raw) : raw;
                                            return <TableCell key={key}>{value}{sizeChartUnit === 'cm' ? ' cm' : '"'}</TableCell>;
                                        })}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </DialogContent>
                </Dialog>
            )}
        </Container>
    );
}
