import React from 'react';
import { Card, CardMedia, CardContent, Typography, Box, IconButton } from '@mui/material';
import { ShoppingCart, FavoriteBorder, Star } from '@mui/icons-material';
import { pingClick } from './AffiliateProductCard';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { taka } from '../format';

// `affiliate` is opt-in: pass { goUrl, targetUrl, label } to render an affiliate item
// through this same card instead of forking a second component (see
// storefront/pages/DealsPage.js) -- clicking opens `goUrl` (our own
// click-tracking redirect) in a new tab with rel="noopener noreferrer"
// instead of routing to /product/:slug, and a "via <label>" badge replaces
// the wishlist/quick-view affordances a partner link can't support. Every
// other prop on `product` is expected in the same shape a real product uses
// (image as an array, discount_price vs initial_selling_price) -- the caller
// normalises the affiliate API shape onto that, so this component itself
// stays unaware of where the data came from.

// Wishlist / quick-view chips. They sit on the white photo tile (kept white in
// both themes because the product shots are cut out on white), so a white chip
// had only a faint boxShadow separating it from the photo -- in dark mode it
// read as a stray white block. Dark chip on the light tile in dark mode gives
// real contrast without darkening the tile itself.
export function actionButtonSx(mode) {
    const dark = mode === 'dark';
    return {
        p: { xs: 1.25 },
        bgcolor: dark ? 'rgba(24,24,27,0.88)' : 'rgba(255,255,255,0.92)',
        color: dark ? 'rgba(255,255,255,0.92)' : 'rgba(0,0,0,0.72)',
        border: '1px solid',
        borderColor: dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.08)',
        backdropFilter: 'blur(2px)',
        boxShadow: 1,
    };
}

export default function ProductCard({ product, showFlashBadge, affiliate = null }) {
    const navigate = useNavigate();
    const reduceMotion = useReducedMotion();
    const isAffiliate = !!affiliate;

    const price = product.discount_price || product.initial_selling_price;
    const hasDiscount = product.discount_price && product.discount_price < product.initial_selling_price;
    const discountPct = product.discount_percentage || (
        hasDiscount ? Math.round((1 - product.discount_price / product.initial_selling_price) * 100) : 0
    );

    const isNew = product.created_at && (
        (new Date() - new Date(product.created_at)) / (1000 * 60 * 60 * 24) < 7
    );

    // Paid delivery depends on the destination and is explained on the detail page.
    const showFreeDelivery = !!product.free_shipping;
    const shippingText = showFreeDelivery ? "Free delivery" : null;

    // Real order-derived purchase count (backend sold_count; 0 = hidden,
    // never fabricated). AliExpress-style compact formatting: 1.2K+ sold.
    const soldCount = Number(product.sold_count) || 0;
    const soldText = soldCount >= 1000
        ? `${(soldCount / 1000).toFixed(1).replace(/\.0$/, '')}K+ sold`
        : soldCount > 0 ? `${soldCount} sold` : null;
    const metaParts = [
        soldText,
        product.average_rating > 0 ? `${Number(product.average_rating).toFixed(1)} (${product.review_count || 0})` : null,
    ].filter(Boolean);

    const imageUrl = Array.isArray(product.image) && product.image.length > 0
        ? product.image[0]
        : '/placeholder.png';

    const handleQuickAdd = (e) => {
        // Size/variant must be chosen on the product page, so route there.
        e.stopPropagation();
        navigate(`/product/${product.slug}`);
    };

    return (
        <motion.div
            whileHover={reduceMotion ? undefined : { y: -6 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            style={{ height: '100%' }}
        >
            <Card
                component={isAffiliate ? 'a' : 'div'}
                // Prefer the affiliate destination itself. goUrl is our own
                // /r/ endpoint — it counts the click, but pointing the tab at
                // it meant landing on fabrythingweb.onrender.com first, and a
                // cold free-tier start left the shopper on a blank Render page
                // for ~50s. The click is still counted by a background beacon
                // (see pingClick), so tracking is best-effort and the
                // customer's click is not.
                href={isAffiliate ? (affiliate.targetUrl || affiliate.goUrl) : undefined}
                target={isAffiliate ? '_blank' : undefined}
                rel={isAffiliate ? 'noopener noreferrer sponsored' : undefined}
                onClick={isAffiliate ? () => pingClick(affiliate.goUrl) : () => navigate(`/product/${product.slug}`)}
                onAuxClick={isAffiliate ? () => pingClick(affiliate.goUrl) : undefined}
                sx={{
                    cursor: 'pointer',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    position: 'relative',
                    overflow: 'hidden',
                    textDecoration: 'none',
                    color: 'inherit',
                    borderRadius: 2,
                    bgcolor: 'background.paper',
                    border: '1px solid',
                    borderColor: 'divider',
                    boxShadow: 'none',
                    transition: 'box-shadow 0.2s ease',
                    '&:hover': { boxShadow: 3 },
                    '&:hover .action-icons': { opacity: 1, transform: 'translateX(0)' },
                    '@media (prefers-reduced-motion: reduce)': {
                        '&, & *': { transition: 'none !important', transform: 'none !important' },
                    },
                }}
            >
                {/* Badges */}
                <Box sx={{ position: 'absolute', top: 8, left: 8, zIndex: 2, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                    {isAffiliate && (
                        <Box sx={{
                            bgcolor: 'secondary.main', color: 'white', px: 1, py: 0.25,
                            borderRadius: 1, fontSize: '0.7rem', fontWeight: 700,
                        }}>
                            via {affiliate.label}
                        </Box>
                    )}
                    {hasDiscount && (
                        /* Static by design: the badge used to run an infinite
                           scale pulse, which drew the eye away from the product
                           and never stopped. Colour alone carries the emphasis. */
                        <Box sx={{
                            bgcolor: showFlashBadge ? '#ff1744' : 'secondary.main',
                            color: 'white', px: 1, py: 0.25,
                            borderRadius: 1, fontSize: '0.75rem', fontWeight: 700,
                            boxShadow: showFlashBadge ? '0 2px 8px rgba(255,23,68,0.4)' : 'none',
                        }}>
                            -{discountPct}%
                        </Box>
                    )}
                    {isNew && !hasDiscount && (
                        <Box sx={{
                            bgcolor: '#00C853', color: 'white', px: 1, py: 0.25,
                            borderRadius: 1, fontSize: '0.7rem', fontWeight: 700,
                        }}>
                            NEW
                        </Box>
                    )}
                </Box>

                {/* Action icons (right side) -- wishlist/quick-view assume a
                    /product/:slug detail page, which an affiliate item doesn't
                    have here, so they're skipped for it entirely. */}
                {!isAffiliate && (
                    <Box
                        className="action-icons"
                        sx={{
                            position: 'absolute', top: 8, right: 8, zIndex: 2,
                            display: 'flex', flexDirection: 'column', gap: 0.5,
                            opacity: { xs: 1, md: 0 },
                            transform: { xs: 'translateX(0)', md: 'translateX(10px)' },
                            transition: 'all 0.3s ease',
                        }}
                    >
                        {/* p bumped on xs only — these sit permanently visible on mobile
                            (opacity xs:1 above), so their ~30px default small-IconButton
                            hit area is genuinely tappable rather than a hover affordance;
                            desktop padding is left at the component default. */}
                        <IconButton
                            size="small"
                            onClick={(e) => e.stopPropagation()}
                            sx={(t) => ({
                                ...actionButtonSx(t.palette.mode),
                                '&:hover': { bgcolor: 'secondary.main', color: 'white' },
                            })}
                        >
                            <FavoriteBorder fontSize="small" />
                        </IconButton>
                    </Box>
                )}

                {/* Image — square, edge-to-edge (AliExpress pattern): no inner
                    padding tile, so the photo itself carries the card width and
                    the whole card stays compact. object-fit: contain inside a
                    square still shows the whole shot; the white tile matches
                    the white-background supplier photos in both themes. */}
                <Box sx={{
                    position: 'relative',
                    overflow: 'hidden',
                    aspectRatio: '1 / 1',
                    bgcolor: '#fff',
                }}>
                    <CardMedia
                        component="img"
                        // Grid cards are almost all below the fold: lazy-load so
                        // the homepage doesn't fire ~50 image requests (each a
                        // round trip to the free-tier backend) before first paint.
                        loading="lazy"
                        decoding="async"
                        sx={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'contain',
                            transition: 'transform 0.4s ease',
                            '&:hover': { transform: 'scale(1.05)' },
                        }}
                        image={imageUrl}
                        alt={product.name}
                        onError={(e) => { e.target.src = 'https://placehold.co/300x400/e2e8f0/64748b?text=No+Image'; }}
                    />
                    {/* Cart affordance on the photo (AliExpress pattern): a
                        circular button in the bottom-right corner replaces the
                        full-width Add-to-Cart bar, freeing ~40px per card for
                        denser grids. Variant/size selection still happens on
                        the detail page, so it navigates like handleQuickAdd. */}
                    {!isAffiliate && (
                        <IconButton
                            size="small"
                            onClick={handleQuickAdd}
                            aria-label={`View ${product.name} to add to cart`}
                            sx={{
                                position: 'absolute', right: 6, bottom: 6, zIndex: 2,
                                width: 34, height: 34,
                                bgcolor: 'rgba(255,255,255,0.95)',
                                color: 'rgba(24,24,27,0.88)',
                                boxShadow: 2,
                                '&:hover': { bgcolor: 'secondary.main', color: 'white' },
                            }}
                        >
                            <ShoppingCart fontSize="small" />
                        </IconButton>
                    )}
                </Box>

                <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 0.25, p: 1, '&:last-child': { pb: 1 } }}>
                    {/* No brand/category line: it cost a full text row on every
                        card and duplicated what the detail page already shows. */}
                    {/* Clamped to 2 lines — catalog names (e.g. full laptop model strings)
                        run 60-115+ characters and would otherwise wrap to 4+ lines and
                        stretch the card, breaking the mobile grid's row heights.
                        Both lines are reserved (minHeight) so prices align
                        across a grid row instead of floating behind 1-line titles. */}
                    <Typography component={isAffiliate ? 'span' : Link}
                        to={isAffiliate ? undefined : `/product/${product.slug}`}
                        onClick={isAffiliate ? undefined : (e) => e.stopPropagation()}
                        variant="subtitle2" sx={{
                        fontWeight: 500, lineHeight: 1.3,
                        minHeight: '2.6em',
                        fontSize: { xs: '0.72rem', md: '0.78rem' },
                        overflow: 'hidden', textOverflow: 'ellipsis',
                        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                        color: 'inherit', textDecoration: 'none',
                        '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.main' },
                    }}>
                        {product.name}
                    </Typography>

                    {/* One dense AliExpress-style meta line: "1.2K+ sold | ★4.8 (33)".
                        Real signals only (backend sold_count + review rating);
                        shown parts are omitted when they have no data, and the
                        fixed-height slot keeps prices aligned across the row. */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4, minHeight: '1.05rem', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                        {metaParts.length > 0 && (
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.68rem', lineHeight: 1.2, display: 'flex', alignItems: 'center', gap: 0.4 }}>
                                {soldText && <span>{soldText}</span>}
                                {soldText && product.average_rating > 0 && <span aria-hidden>|</span>}
                                {product.average_rating > 0 && (
                                    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.15 }}>
                                        <Star sx={{ fontSize: '0.72rem', color: '#f5a623' }} />
                                        {metaParts[metaParts.length - 1]}
                                    </Box>
                                )}
                            </Typography>
                        )}
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.6 }}>
                        <Typography sx={{ fontWeight: 800, fontSize: { xs: '0.95rem', md: '1.05rem' }, lineHeight: 1.15, color: 'text.primary' }}>
                            {taka(price)}
                        </Typography>
                        {hasDiscount && (
                            <Typography sx={{ textDecoration: 'line-through', color: 'text.secondary', fontSize: '0.72rem' }}>
                                {taka(product.initial_selling_price)}
                            </Typography>
                        )}
                    </Box>
                    {/* One compact line, no extra margin -- so the card
                        doesn't grow past the height the mobile fix
                        deliberately bought back. "Free delivery" is a genuine
                        selling point (bold, brand-green) rather than the
                        quiet grey caption used for a plain resolved fee --
                        and it's the same line, so it can never appear
                        alongside the "+৳X delivery" text. */}
                    {shippingText && (
                        <Typography
                            variant="caption"
                            sx={{
                                color: showFreeDelivery ? 'success.main' : 'text.secondary',
                                fontWeight: showFreeDelivery ? 700 : 400,
                                fontSize: '0.62rem', lineHeight: 1.2,
                            }}
                        >
                            {shippingText}
                        </Typography>
                    )}
                </CardContent>

            </Card>
        </motion.div>
    );
}
