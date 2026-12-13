"""Fetch, parse and re-host one Amazon product for the storefront's
hand-picked shelf.

Amazon's desktop product pages are bot-protected from datacentre IPs often
enough that the mobile detail endpoint (``/gp/aw/d/<ASIN>/``) is tried first;
the desktop URL is still a fallback because which layout answers changes over
time. Both layouts are parsed by the same function.

The parser intentionally reads only product facts (title, price, rating,
bullets, overview rows, breadcrumb, gallery). It never trusts a source image
URL for storage: ``rehost_amazon_images`` downloads every Amazon CDN image
through ``catalog.services_import.import_image`` so the database only ever
holds our own copy, matching the rule every other product image follows.
"""
import json
import re
from urllib.parse import urlencode, urlparse

from bs4 import BeautifulSoup

from catalog.services_import import import_image
from catalog.supplier_security import supplier_get_bytes

AMAZON_ASSOCIATE_TAG = "fabrything-20"
AMAZON_PRODUCT_HOST = "https://www.amazon.com"
CHROME_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
_BROWSER_HEADERS = {
    "User-Agent": CHROME_USER_AGENT,
    "Accept": (
        "text/html,application/xhtml+xml,application/xml;q=0.9,"
        "image/avif,image/webp,*/*;q=0.8"
    ),
    "Accept-Language": "en-US,en;q=0.9",
}

# Amazon ASINs are ten alphanumerics. Most current ones start with B0, but the
# ISBN-style form still exists, so the extraction is not restricted to that.
_ASIN_PATH_RE = re.compile(
    r"/(?:dp|gp/aw/d|gp/product|product)/([A-Za-z0-9]{10})(?:[/?]|$)", re.I)
_ASIN_QUERY_RE = re.compile(r"(?:^|[?&])asin=([A-Za-z0-9]{10})(?:&|$)", re.I)
_ASIN_BARE_RE = re.compile(r"^[A-Za-z0-9]{10}$")

_NOISE_SPEC_LABELS = {
    "asin", "best sellers rank", "customer reviews", "date first available",
    "product dimensions", "item weight",
}
_BULLET_NOISE = (
    "brief content visible", "full content visible", "make a selection",
    "see available options", "see all", "report an issue",
)


class AmazonFetchError(Exception):
    """Amazon did not return a parseable product page."""


def extract_asin(value):
    """Return the ASIN in a product URL (or a bare ASIN), else None."""
    if not value:
        return None
    value = str(value).strip()
    if _ASIN_BARE_RE.match(value):
        return value.upper()
    match = _ASIN_PATH_RE.search(value) or _ASIN_QUERY_RE.search(value)
    return match.group(1).upper() if match else None


def build_affiliate_url(asin):
    """The outbound Amazon URL, always rebuilt with our associate tag.

    Stored rows never hold this URL: changing the tag (or adding a campaign
    parameter) then fixes every existing pick without a data migration.
    """
    query = urlencode({"tag": AMAZON_ASSOCIATE_TAG})
    return f"{AMAZON_PRODUCT_HOST}/dp/{asin.upper()}/?{query}"


def canonical_source_url(asin):
    return f"{AMAZON_PRODUCT_HOST}/dp/{asin.upper()}/"


def fetch_amazon_product(asin_or_url):
    """Fetch and parse one Amazon product.

    Tries the mobile endpoint first, then the desktop one. Raises
    ``AmazonFetchError`` with a message suitable for the admin toast when
    neither yields a product page (Amazon answered a captcha/interstitial, or
    the network is unavailable).
    """
    asin = extract_asin(asin_or_url)
    if not asin:
        raise AmazonFetchError(
            "Could not find a 10-character ASIN in that value. Paste an Amazon "
            "product URL (…/dp/B0XXXXXXXX/) or the ASIN itself."
        )

    errors = []
    for path in (f"/gp/aw/d/{asin}/", f"/dp/{asin}/"):
        url = AMAZON_PRODUCT_HOST + path
        try:
            raw = supplier_get_bytes(
                url, max_bytes=4_500_000, headers=_BROWSER_HEADERS)
        except Exception as exc:  # noqa: BLE001 -- report the aggregate below
            errors.append(f"{path}: {exc}")
            continue

        html = raw.decode("utf-8", errors="replace")
        if len(html) < 20_000 or _looks_like_bot_wall(html):
            errors.append(f"{path}: bot/captcha response")
            continue
        try:
            data = parse_amazon_product_html(html, asin)
        except Exception as exc:  # noqa: BLE001
            errors.append(f"{path}: parse failed ({exc})")
            continue
        if data.get("title"):
            return data
        errors.append(f"{path}: no product title")

    detail = "; ".join(errors[-2:]) if errors else "no response"
    raise AmazonFetchError(
        "Amazon did not return a product page. It may be showing a bot check "
        f"to this server right now ({detail}). Try again in a minute."
    )


def _looks_like_bot_wall(html):
    lowered = html.lower()
    return (
        "api-services-support@amazon.com" in lowered
        or "enter the characters you see below" in lowered
        or "to discuss automated access to amazon data" in lowered
    )


def _clean(value):
    if value is None:
        return ""
    text = str(value).replace("\u200e", "").replace("\u200f", "")
    return re.sub(r"\s+", " ", text).strip()


def _first_text(soup, selectors):
    for selector in selectors:
        el = soup.select_one(selector)
        if el is None:
            continue
        text = _clean(el.get_text(" "))
        if text:
            return text
    return ""


def _parse_price(soup):
    selectors = (
        "#corePrice_feature_div span.a-offscreen",
        "#corePriceDisplay_desktop_feature_div span.a-offscreen",
        "#corePrice_feature_div .a-price .a-offscreen",
        "#price_inside_buybox",
        "#priceblock_ourprice",
        "#priceblock_dealprice",
        "#priceblock_saleprice",
        "#price",
        "meta[itemprop='price']",
    )
    for selector in selectors:
        el = soup.select_one(selector)
        if el is None:
            continue
        raw = el.get("content") if el.name == "meta" else el.get_text(" ")
        match = re.search(r"\$\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", _clean(raw))
        if match:
            return match.group(1).replace(",", "")
    return None


def _parse_rating(soup):
    text = ""
    el = soup.select_one("#acrPopover")
    if el is not None:
        text = el.get("title") or el.get_text(" ")
    if not text:
        text = _first_text(soup, (
            "span[data-hook='rating-out-of-text']",
            "i.a-icon-star span.a-icon-alt",
            "#averageCustomerReviews .a-icon-alt",
        ))
    match = re.search(r"([0-5](?:\.\d+)?)\s*out of\s*5", _clean(text), re.I)
    return match.group(1) if match else None


def _parse_review_count(soup):
    text = _first_text(soup, (
        "#acrCustomerReviewText",
        "span[data-hook='total-review-count']",
        "#averageCustomerReviews .a-size-base",
    ))
    match = re.search(r"([0-9][0-9,]*)", text)
    return int(match.group(1).replace(",", "")) if match else None


def _parse_bullets(soup):
    selectors = (
        "#feature-bullets ul li span.a-list-item",
        "#feature-bullets ul li",
        "#productFactsDesktopExpander ul.a-unordered-list li span.a-list-item",
        "#productFactsDesktopExpander ul.a-unordered-list li",
    )
    for selector in selectors:
        bullets = []
        for el in soup.select(selector):
            text = _clean(el.get_text(" "))
            lowered = text.lower()
            if len(text) < 12 or lowered.startswith("note :"):
                continue
            if any(noise in lowered for noise in _BULLET_NOISE):
                continue
            if text not in bullets:
                bullets.append(text)
        if bullets:
            return bullets[:12]
    return []


def _table_rows(soup, selector):
    rows = []
    for tr in soup.select(selector):
        cells = [_clean(td.get_text(" ")) for td in tr.find_all(["td", "th"])]
        cells = [c for c in cells if c]
        if len(cells) >= 2 and cells[0].lower() not in _NOISE_SPEC_LABELS:
            rows.append((cells[0].rstrip(":"), cells[1]))
    return rows


def _parse_specs(soup):
    specs = {}

    def add(label, value):
        label = _clean(label).rstrip(":")
        value = _clean(value)
        if not label or not value or len(label) > 80 or len(value) > 600:
            return
        if label.lower() in _NOISE_SPEC_LABELS or label in specs:
            return
        specs[label] = value

    for label, value in _table_rows(soup, "#productOverview_feature_div tr"):
        add(label, value)
    for row in soup.select("#productFactsDesktopExpander .product-facts-detail"):
        left = row.select_one(".a-col-left")
        right = row.select_one(".a-col-right")
        if left is not None and right is not None:
            add(left.get_text(" "), right.get_text(" "))
    for selector in (
        "#productDetails_techSpec_section_1 tr",
        "#productDetails_detailBullets_sections1 tr",
    ):
        for label, value in _table_rows(soup, selector):
            add(label, value)
    for li in soup.select("#detailBullets_feature_div li"):
        text = _clean(li.get_text(" "))
        if ":" in text:
            label, value = text.split(":", 1)
            add(label, value)
    return dict(list(specs.items())[:20])


def _parse_variations(soup):
    values = {}
    for label, selector, option_selector in (
        ("Color", "#variation_color_name .selection", None),
        ("Size", "#variation_size_name .selection", None),
        ("Size", "#native_dropdown_selected_size_name option[selected]", None),
    ):
        el = soup.select_one(selector or option_selector)
        if el is None:
            continue
        text = _clean(el.get_text(" ") or el.get("value"))
        if text and label not in values:
            values[label] = text
    return values


def _parse_brand(soup, specs):
    if specs.get("Brand"):
        return specs["Brand"]
    byline = _first_text(soup, (
        "#bylineInfo",
        "#premiumBylineInfo_feature_div",
        "#bylineInfo_feature_div",
    ))
    byline = re.sub(r"^Visit the\s+", "", byline, flags=re.I)
    byline = re.sub(r"\s+Store$", "", byline, flags=re.I)
    byline = re.sub(r"^Brand:\s*", "", byline, flags=re.I)
    return byline.strip()


def _parse_category(soup):
    crumbs = [
        _clean(a.get_text(" "))
        for a in soup.select("#wayfinding-breadcrumbs_feature_div a")
    ]
    return " › ".join(c for c in crumbs if c)


def _parse_description(soup, bullets):
    for selector in (
        "#productDescription",
        "#bookDescription_feature_div",
        "#productDescription_feature_div",
    ):
        el = soup.select_one(selector)
        if el is None:
            continue
        text = _clean(el.get_text(" "))
        if len(text) > 40:
            return text[:4000]
    # Apparel and many electronics listings have no standalone description
    # block; the feature bullets ARE the seller's description. Repeating the
    # first two gives the admin a real starting point instead of an empty box.
    if bullets:
        return " ".join(bullets[:2])[:1000]
    return ""


def _image_base(url):
    """Return the stable image id before Amazon's rendition suffix."""
    match = re.search(r"/images/I/([^/]+)", url or "")
    if not match:
        return None
    name = match.group(1)
    base = name.split("._")[0].split(".")[0]
    return base or None


def _high_res(url):
    base = _image_base(url)
    if not base:
        return None
    return f"https://m.media-amazon.com/images/I/{base}._AC_SL1000_.jpg"


def _parse_images(soup):
    landing = soup.select_one("#landingImage")
    main = ""
    if landing is not None:
        main = landing.get("data-old-hires") or ""
        if not main and landing.get("data-a-dynamic-image"):
            try:
                dynamic = json.loads(landing["data-a-dynamic-image"])
                if dynamic:
                    main = max(
                        dynamic,
                        key=lambda url: dynamic[url][0] * dynamic[url][1],
                    )
            except (TypeError, ValueError):
                main = ""
        main = main or landing.get("src") or ""

    gallery = []
    for img in soup.select("#altImages img"):
        url = _high_res(img.get("src") or "")
        if not url:
            continue
        if url == main or url in gallery:
            continue
        gallery.append(url)
        if len(gallery) >= 6:
            break

    if not main and gallery:
        main, gallery = gallery[0], gallery[1:]
    return main, gallery


def parse_amazon_product_html(html, asin):
    """Parse one saved Amazon product page into the AmazonPick shape."""
    soup = BeautifulSoup(html, "html.parser")
    title = _first_text(soup, (
        "#productTitle", "#title", "h1#title", "meta[name='title']",
    ))
    if title.startswith("Amazon.com:"):
        title = title[len("Amazon.com:"):].strip()
    title = title.split(" | ")[0].strip()

    specs = _parse_specs(soup)
    bullets = _parse_bullets(soup)
    specs.update({
        label: value
        for label, value in _parse_variations(soup).items()
        if label not in specs
    })
    main_image, gallery = _parse_images(soup)

    return {
        "asin": asin.upper(),
        "title": title,
        "brand": _parse_brand(soup, specs),
        "price": _parse_price(soup),
        "currency": "USD",
        "rating": _parse_rating(soup),
        "review_count": _parse_review_count(soup),
        "category": _parse_category(soup),
        "description": _parse_description(soup, bullets),
        "bullets": bullets,
        "specs": specs,
        "image": main_image,
        "gallery": gallery,
        "source_url": canonical_source_url(asin),
    }


def _is_amazon_image(url):
    host = (urlparse(url).hostname or "").lower()
    return (
        host == "media-amazon.com"
        or host.endswith(".media-amazon.com")
        or host == "images-amazon.com"
        or host.endswith(".images-amazon.com")
    )


def rehost_amazon_images(data):
    """Replace Amazon CDN image URLs with our own stored copies.

    Non-Amazon values (our ``/api/media/...`` path, an uploaded S3 URL) pass
    through untouched. A failed download removes the image rather than falling
    back to a hotlink -- the storefront must never depend on Amazon's CDN.
    """
    prepared = dict(data or {})

    image = prepared.get("image") or ""
    if image and _is_amazon_image(image):
        prepared["image"] = import_image(image) or ""

    gallery = prepared.get("gallery")
    if isinstance(gallery, list):
        hosted = []
        for url in gallery:
            if not isinstance(url, str) or not url:
                continue
            if _is_amazon_image(url):
                stored = import_image(url)
                if stored:
                    hosted.append(stored)
            elif url not in hosted:
                hosted.append(url)
        prepared["gallery"] = hosted[:8]
    else:
        prepared["gallery"] = []

    return prepared
