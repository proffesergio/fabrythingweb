"""Amazon picks: parser, affiliate URL, image re-hosting, public API and
staff CRUD. No test hits Amazon -- fetch calls are patched exactly like the
Rokomari affiliate tests patch their fetch helper.
"""
from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import Users
from storefront.models import AmazonPick
from storefront.services_amazon import (
    build_affiliate_url,
    extract_asin,
    parse_amazon_product_html,
    rehost_amazon_images,
)

CIDER_HTML = """
<html><body>
<span id="productTitle">CIDER Women's 2 Piece Fleece Pajama Set</span>
<div id="corePrice_feature_div"><span class="a-offscreen">$39.99</span></div>
<span id="acrPopover" title="4.2 out of 5 stars"></span>
<span id="acrCustomerReviewText">(28)</span>
<div id="wayfinding-breadcrumbs_feature_div">
  <a>Clothing, Shoes &amp; Jewelry</a> › <a>Women</a> › <a>Sets</a>
</div>
<div id="productFactsDesktopExpander">
  <div class="product-facts-detail">
    <div class="a-col-left"><span>Fabric type</span></div>
    <div class="a-col-right"><span>100% Polyester</span></div>
  </div>
  <div class="product-facts-detail">
    <div class="a-col-left"><span>Care instructions</span></div>
    <div class="a-col-right"><span>Machine wash in laundry bag</span></div>
  </div>
  <ul class="a-unordered-list">
    <li><span class="a-list-item">Cozy Pajama Set: A button-front shirt and straight-leg pants.</span></li>
    <li><span class="a-list-item">Red Piping Accents: Contrast red trim on the cuffs.</span></li>
  </ul>
</div>
<img id="landingImage"
     data-old-hires="https://m.media-amazon.com/images/I/617iaudqidL._AC_SL1500_.jpg"
     src="https://m.media-amazon.com/images/I/617iaudqidL._AC_SY445_.jpg">
<div id="altImages">
  <img src="https://m.media-amazon.com/images/I/31ooU-Ck8-L._AC_SR38,50_.jpg">
  <img src="https://m.media-amazon.com/images/I/617iaudqidL._AC_SR38,50_.jpg">
</div>
</body></html>
"""

SONY_HTML = """
<html><body>
<span id="productTitle">Sony WI-C100 Wireless in-Ear Bluetooth Headphones</span>
<div id="productOverview_feature_div"><table>
  <tr><td>Brand</td><td>Sony</td></tr>
  <tr><td>Color</td><td>White</td></tr>
  <tr><td>Impedance</td><td>35 ohm</td></tr>
</table></div>
<div id="feature-bullets"><ul>
  <li><span class="a-list-item">Long battery life of up to 25 hours</span></li>
  <li><span class="a-list-item">Splash-proof and sweat-proof with an IPX4 rating</span></li>
  <li><span class="a-list-item">Note : If the size of the earbud tips does not match...</span></li>
</ul></div>
<span id="acrPopover" title="4.1 out of 5 stars"></span>
<span id="acrCustomerReviewText">(15,515)</span>
</body></html>
"""


def auth(client, user):
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {str(RefreshToken.for_user(user).access_token)}")


def make_pick(**kwargs):
    defaults = dict(
        asin="B0TEST1234",
        title="Test Amazon Pick",
        brand="TestBrand",
        description="A factual description.",
        bullets=["Bullet one", "Bullet two"],
        specs={"Brand": "TestBrand"},
        category="Electronics",
        image="/api/media/abc/",
        gallery=["/api/media/def/"],
        price="19.99",
        rating="4.50",
        review_count=12,
        is_active=True,
    )
    defaults.update(kwargs)
    return AmazonPick.objects.create(**defaults)


class AmazonParserTests(TestCase):
    def test_parses_mobile_apparel_layout(self):
        data = parse_amazon_product_html(CIDER_HTML, "b0hf7d3xn5")

        self.assertEqual(data["asin"], "B0HF7D3XN5")
        self.assertIn("CIDER", data["title"])
        self.assertEqual(data["price"], "39.99")
        self.assertEqual(data["rating"], "4.2")
        self.assertEqual(data["review_count"], 28)
        self.assertEqual(data["specs"]["Fabric type"], "100% Polyester")
        self.assertIn("Cozy Pajama Set", data["bullets"][0])
        self.assertEqual(data["category"], "Clothing, Shoes & Jewelry › Women › Sets")
        self.assertEqual(data["image"], "https://m.media-amazon.com/images/I/617iaudqidL._AC_SL1500_.jpg")
        self.assertIn("31ooU-Ck8-L", data["gallery"][0])
        self.assertNotIn("617iaudqidL", data["gallery"][0])

    def test_parses_desktop_electronics_layout_and_skips_fit_note(self):
        data = parse_amazon_product_html(SONY_HTML, "B09YKYJX7Y")

        self.assertEqual(data["brand"], "Sony")
        self.assertEqual(data["specs"]["Color"], "White")
        self.assertEqual(data["review_count"], 15515)
        self.assertEqual(len(data["bullets"]), 2)
        self.assertFalse(any("earbud tips" in b.lower() for b in data["bullets"]))
        # No price on this listing for our region: keep it unknown rather than
        # inventing one from an unrelated dollar amount elsewhere on the page.
        self.assertIsNone(data["price"])

    def test_extracts_asin_from_all_supported_url_forms(self):
        self.assertEqual(extract_asin("https://www.amazon.com/dp/B0HF7D3XN5/?tag=x"), "B0HF7D3XN5")
        self.assertEqual(extract_asin("https://www.amazon.com/gp/aw/d/B09YKYJX7Y/"), "B09YKYJX7Y")
        self.assertEqual(extract_asin("https://www.amazon.com/gp/product/B09YKYJX7Y"), "B09YKYJX7Y")
        self.assertEqual(extract_asin("b0hf7d3xn5"), "B0HF7D3XN5")
        self.assertIsNone(extract_asin("not an asin"))

    def test_affiliate_url_always_uses_our_tag(self):
        self.assertEqual(
            build_affiliate_url("B0HF7D3XN5"),
            "https://www.amazon.com/dp/B0HF7D3XN5/?tag=fabrything-20",
        )


class AmazonImageRehostTests(TestCase):
    def test_amazon_cdn_images_are_replaced_and_our_paths_kept(self):
        def fake_import(url):
            if "fail" in url:
                return None
            return "/api/media/hosted/"

        with patch("storefront.services_amazon.import_image", side_effect=fake_import):
            prepared = rehost_amazon_images({
                "image": "https://m.media-amazon.com/images/I/main.jpg",
                "gallery": [
                    "https://m.media-amazon.com/images/I/one.jpg",
                    "https://m.media-amazon.com/images/I/fail.jpg",
                    "/api/media/existing/",
                ],
            })

        self.assertEqual(prepared["image"], "/api/media/hosted/")
        self.assertEqual(prepared["gallery"], ["/api/media/hosted/", "/api/media/existing/"])

    def test_failed_main_image_is_not_hotlinked(self):
        with patch("storefront.services_amazon.import_image", return_value=None):
            prepared = rehost_amazon_images({
                "image": "https://m.media-amazon.com/images/I/main.jpg",
                "gallery": [],
            })
        self.assertEqual(prepared["image"], "")


class AmazonSeedTests(TestCase):
    """The migration must leave production with a usable, real shelf.

    Runs before any test that wipes the table (each TestCase rolls back), so
    this asserts exactly what a freshly migrated database contains.
    """

    def test_seeded_cider_and_sony_picks_have_real_images_and_facts(self):
        cider = AmazonPick.objects.get(asin="B0HF7D3XN5")
        sony = AmazonPick.objects.get(asin="B09YKYJX7Y")

        self.assertIn("CIDER", cider.title)
        self.assertEqual(str(cider.price), "39.99")
        self.assertTrue(cider.image)
        self.assertGreaterEqual(len(cider.gallery), 4)
        self.assertGreaterEqual(len(cider.bullets), 3)
        self.assertEqual(cider.specs.get("Fabric type"), "100% Polyester")

        self.assertIn("Sony", sony.title)
        self.assertTrue(sony.image)
        self.assertGreaterEqual(len(sony.gallery), 4)
        self.assertEqual(sony.review_count, 15515)
        self.assertEqual(sony.specs.get("Color"), "White")

        # Seeded URLs point at our storage, never at Amazon's CDN.
        for pick in (cider, sony):
            self.assertNotIn("media-amazon.com", pick.image)
            self.assertFalse(any("media-amazon.com" in url for url in pick.gallery))

    def test_public_api_serves_stored_bytes_and_full_specs(self):
        listing = self.client.get("/api/store/amazon-picks/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(len(listing.data["data"]), 2)
        card = listing.data["data"][0]
        self.assertIn("CIDER", card["title"])
        self.assertEqual(card["affiliate_url"],
                         "https://www.amazon.com/dp/B0HF7D3XN5/?tag=fabrything-20")

        image_path = card["image"].replace("http://testserver", "")
        image = self.client.get(image_path)
        self.assertEqual(image.status_code, 200)
        self.assertEqual(image["Content-Type"], "image/jpeg")
        self.assertGreater(len(image.content), 5000)

        detail = self.client.get("/api/store/amazon-picks/cider-fleece-pajama-set/")
        self.assertEqual(detail.status_code, 200)
        payload = detail.data["data"]
        self.assertEqual(payload["specs"]["Origin"], "Imported")
        self.assertGreaterEqual(len(payload["bullets"]), 3)
        self.assertGreaterEqual(len(payload["gallery"]), 4)

        hidden = AmazonPick.objects.get(asin="B09YKYJX7Y")
        hidden.is_active = False
        hidden.save()
        self.assertEqual(
            self.client.get("/api/store/amazon-picks/sony-wi-c100-wireless-headphones/").status_code,
            404,
        )


class AmazonPublicApiTests(TestCase):
    def setUp(self):
        AmazonPick.objects.all().delete()

    def test_list_returns_only_active_picks_in_display_order(self):
        make_pick(asin="B0AAAAAAAA", title="Second", display_order=2)
        make_pick(asin="B0BBBBBBBB", title="First", display_order=1)
        make_pick(asin="B0CCCCCCCC", title="Hidden", is_active=False)

        res = self.client.get("/api/store/amazon-picks/")

        self.assertEqual(res.status_code, 200)
        titles = [p["title"] for p in res.data["data"]]
        self.assertEqual(titles, ["First", "Second"])

    def test_list_resolves_media_paths_and_adds_tagged_affiliate_url(self):
        make_pick()

        item = self.client.get("/api/store/amazon-picks/").data["data"][0]

        self.assertTrue(item["image"].startswith("http://testserver/api/media/abc/"))
        self.assertEqual(item["gallery"][0], "http://testserver/api/media/def/")
        self.assertEqual(item["affiliate_url"], "https://www.amazon.com/dp/B0TEST1234/?tag=fabrything-20")
        self.assertEqual(item["detail_path"], "/amazon/test-amazon-pick")

    def test_detail_returns_pick_and_404s_for_hidden_pick(self):
        pick = make_pick()
        res = self.client.get(f"/api/store/amazon-picks/{pick.slug}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["data"]["title"], "Test Amazon Pick")

        pick.is_active = False
        pick.save()
        res = self.client.get(f"/api/store/amazon-picks/{pick.slug}/")
        self.assertEqual(res.status_code, 404)


class AmazonAdminApiTests(TestCase):
    def setUp(self):
        AmazonPick.objects.all().delete()
        self.client = APIClient()
        self.admin = Users.objects.create_user(
            username="amazon-admin", email="amazon-admin@x.com", password="x",
            role="Admin", country="Bangladesh")
        self.customer = Users.objects.create_user(
            username="amazon-cust", email="amazon-cust@x.com", password="x",
            role="Customer", country="Bangladesh")

    def test_anonymous_and_customer_are_rejected(self):
        self.assertEqual(self.client.get("/api/store/admin/amazon-picks/").status_code, 401)
        auth(self.client, self.customer)
        self.assertEqual(self.client.get("/api/store/admin/amazon-picks/").status_code, 403)

    def test_admin_can_create_and_patch_and_delete(self):
        auth(self.client, self.admin)
        with patch("storefront.services_amazon.import_image", return_value="/api/media/hosted/"):
            res = self.client.post("/api/store/admin/amazon-picks/", {
                "asin": "b0test1234",
                "title": "Fresh pick",
                "image": "https://m.media-amazon.com/images/I/main.jpg",
                "gallery": ["https://m.media-amazon.com/images/I/one.jpg"],
            }, format="json")

        self.assertEqual(res.status_code, 201)
        pick = AmazonPick.objects.get(asin="B0TEST1234")
        self.assertEqual(pick.image, "/api/media/hosted/")
        self.assertEqual(pick.gallery, ["/api/media/hosted/"])
        self.assertEqual(pick.source_url, "https://www.amazon.com/dp/B0TEST1234/")

        res = self.client.patch(
            f"/api/store/admin/amazon-picks/{pick.pk}/", {"is_active": False}, format="json")
        self.assertEqual(res.status_code, 200)
        pick.refresh_from_db()
        self.assertFalse(pick.is_active)

        res = self.client.delete(f"/api/store/admin/amazon-picks/{pick.pk}/")
        self.assertEqual(res.status_code, 200)
        self.assertFalse(AmazonPick.objects.filter(pk=pick.pk).exists())

    def test_reorder_sets_display_order(self):
        auth(self.client, self.admin)
        first = make_pick(asin="B0AAAAAAAA", title="First", display_order=0)
        second = make_pick(asin="B0BBBBBBBB", title="Second", display_order=1)

        res = self.client.post(
            "/api/store/admin/amazon-picks/reorder/",
            {"order": [second.pk, first.pk]}, format="json")

        self.assertEqual(res.status_code, 200)
        first.refresh_from_db()
        second.refresh_from_db()
        self.assertEqual(second.display_order, 0)
        self.assertEqual(first.display_order, 1)

    def test_fetch_preview_reports_existing_row(self):
        auth(self.client, self.admin)
        existing = make_pick()
        preview = {
            "asin": existing.asin, "title": existing.title, "brand": existing.brand,
            "price": None, "currency": "USD", "rating": None, "review_count": None,
            "category": "", "description": "", "bullets": [], "specs": {},
            "image": "", "gallery": [], "source_url": existing.source_url,
        }
        with patch("storefront.views_amazon.fetch_amazon_product", return_value=preview):
            res = self.client.post(
                "/api/store/admin/amazon-picks/fetch/",
                {"url": "https://www.amazon.com/dp/B0TEST1234/"}, format="json")

        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["data"]["existing_id"], existing.pk)
        self.assertEqual(res.data["data"]["preview"]["asin"], existing.asin)

    def test_fetch_failure_is_a_502_with_a_readable_message(self):
        auth(self.client, self.admin)
        from storefront.services_amazon import AmazonFetchError
        with patch("storefront.views_amazon.fetch_amazon_product",
                   side_effect=AmazonFetchError("bot check")):
            res = self.client.post(
                "/api/store/admin/amazon-picks/fetch/",
                {"url": "https://www.amazon.com/dp/B0TEST1234/"}, format="json")

        self.assertEqual(res.status_code, 502)
        self.assertIn("bot check", res.data["errors"][0])

    def test_refresh_updates_facts_but_keeps_editorial_fields(self):
        auth(self.client, self.admin)
        pick = make_pick(asin="B0HF7D3XN5", title="Old title", slug="custom-slug")
        fetched = {
            "asin": pick.asin, "title": "New title", "brand": "CIDER",
            "price": "35.00", "currency": "USD", "rating": "4.3", "review_count": 30,
            "category": "Women › Sets", "description": "Fresh copy",
            "bullets": ["Fresh bullet"], "specs": {"Color": "Blue"},
            "image": "https://m.media-amazon.com/images/I/new.jpg", "gallery": [],
            "source_url": "https://www.amazon.com/dp/B0HF7D3XN5/",
        }
        with patch("storefront.views_amazon.fetch_amazon_product", return_value=fetched), \
                patch("storefront.services_amazon.import_image", return_value="/api/media/new/"):
            res = self.client.post(f"/api/store/admin/amazon-picks/{pick.pk}/refresh/")

        self.assertEqual(res.status_code, 200)
        pick.refresh_from_db()
        self.assertEqual(pick.title, "New title")
        self.assertEqual(pick.slug, "custom-slug")
        self.assertEqual(pick.image, "/api/media/new/")
        self.assertIsNotNone(pick.last_fetched_at)
