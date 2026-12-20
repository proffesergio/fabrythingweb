"""Ad configuration contract: public defaults, staff-only updates, validation
and Django-admin reachability.

The frontend gates every ad slot on both a network master switch and a
placement switch, so these tests pin the shipped defaults (AdSense/Adsterra
on, retired Hilltop off, the 30-second news popup on) and that a staff save
round-trips.
"""
from django.contrib import admin
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import Users
from .admin import AdConfigAdmin
from .models import AdConfig, HILLTOP_INPAGE_URL, HILLTOP_VIDEO_URL

BASE = "/api/store/nobleseek/"


class AdConfigPublicTests(TestCase):
    def test_public_endpoint_creates_defaults_and_keeps_ads_visible(self):
        response = APIClient().get(BASE + "ad-config/")
        self.assertEqual(response.status_code, 200, response.content[:300])
        data = response.data["data"]

        # Adsterra remains the live network; HilltopAds was rejected and now
        # starts off (its format fields stay for future reuse).
        self.assertTrue(data["adsense_enabled"])
        self.assertTrue(data["adsterra_enabled"])
        self.assertFalse(data["hilltop_enabled"])
        # Hilltop's per-format switches are retained but inert while the
        # master switch is off.
        self.assertTrue(data["hilltop_multibanner_enabled"])
        self.assertTrue(data["hilltop_inpage_enabled"])
        self.assertTrue(data["hilltop_video_enabled"])
        self.assertTrue(data["hilltop_popup_enabled"])
        self.assertEqual(data["hilltop_inpage_url"], HILLTOP_INPAGE_URL)
        self.assertEqual(data["hilltop_video_url"], HILLTOP_VIDEO_URL)
        self.assertEqual(data["hilltop_inpage_delay_ms"], 9000)
        self.assertEqual(data["hilltop_video_delay_ms"], 2500)
        self.assertEqual(data["hilltop_popup_frequency"], "session")
        self.assertFalse(data["hilltop_include_blog"])
        # The editorial dwell popup ships on with the requested 30s delay.
        self.assertTrue(data["news_popup_enabled"])
        self.assertEqual(data["news_popup_delay_seconds"], 30)
        self.assertEqual(data["news_popup_frequency"], "session")
        self.assertTrue(data["placement_news_popup"])
        # Placement switches are all enabled so no surface is silently lost.
        for field in AdConfigSerializerPlacementFields:
            self.assertTrue(data[field], field)

        self.assertEqual(AdConfig.objects.count(), 1)
        self.assertEqual(AdConfig.objects.get().pk, 1)

    def test_public_endpoint_reflects_staff_save(self):
        cfg = AdConfig.get_solo()
        cfg.adsense_enabled = False
        cfg.placement_article_top = False
        cfg.save()

        data = APIClient().get(BASE + "ad-config/").data["data"]
        self.assertFalse(data["adsense_enabled"])
        self.assertFalse(data["placement_article_top"])
        self.assertTrue(data["adsterra_enabled"])


# Keep the placement list in one place: the serializer, the admin fieldsets
# and this test must agree on what a "placement" is.
AdConfigSerializerPlacementFields = [
    "placement_home_leaderboard", "placement_home_infeed",
    "placement_home_sidebar", "placement_home_promo",
    "placement_list_leaderboard", "placement_list_infeed",
    "placement_list_sidebar", "placement_list_promo",
    "placement_list_multiplex",
    "placement_article_top", "placement_article_inarticle",
    "placement_article_sidebar", "placement_article_multiplex",
    "placement_article_related",
    "placement_news_popup",
]


class AdConfigAdminApiTests(TestCase):
    def setUp(self):
        self.staff = Users.objects.create_user(
            username="ads-admin", email="ads@example.com", password="test",
            address="Dhaka", role="Super Admin")
        self.client = APIClient()
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(self.staff)}")

    def put(self, payload):
        return self.client.put(BASE + "admin/ad-config/", payload, format="json")

    def test_staff_can_toggle_networks_placements_and_popup(self):
        response = self.put({
            "adsterra_enabled": False,
            "placement_article_related": False,
            "news_popup_enabled": False,
            "placement_news_popup": False,
            "news_popup_delay_seconds": 45,
            "news_popup_frequency": "day",
            "mobile_sidebar_enabled": True,
        })
        self.assertEqual(response.status_code, 200, response.content[:500])
        cfg = AdConfig.get_solo()
        self.assertFalse(cfg.adsterra_enabled)
        self.assertFalse(cfg.placement_article_related)
        self.assertFalse(cfg.news_popup_enabled)
        self.assertFalse(cfg.placement_news_popup)
        self.assertEqual(cfg.news_popup_delay_seconds, 45)
        self.assertEqual(cfg.news_popup_frequency, "day")
        self.assertTrue(cfg.mobile_sidebar_enabled)

    def test_popup_delay_and_frequency_are_bounded(self):
        for value in (4, 301, 0):
            response = self.put({"news_popup_delay_seconds": value})
            self.assertEqual(response.status_code, 400, value)
        self.assertEqual(self.put({"news_popup_delay_seconds": 5}).status_code, 200)
        self.assertEqual(self.put({"news_popup_delay_seconds": 300}).status_code, 200)
        self.assertEqual(
            self.put({"news_popup_frequency": "hourly"}).status_code, 400)

    def test_partial_put_keeps_other_fields(self):
        AdConfig.get_solo()
        response = self.put({"adsense_enabled": False})
        self.assertEqual(response.status_code, 200, response.content[:500])
        cfg = AdConfig.get_solo()
        self.assertFalse(cfg.adsense_enabled)
        self.assertTrue(cfg.adsterra_enabled)
        self.assertTrue(cfg.hilltop_multibanner_enabled)

    def test_rejects_hilltop_delays_over_sixty_seconds(self):
        for field in ("hilltop_inpage_delay_ms", "hilltop_video_delay_ms"):
            response = self.put({field: 60001})
            self.assertEqual(response.status_code, 400, field)
        cfg = AdConfig.get_solo()
        self.assertEqual(cfg.hilltop_inpage_delay_ms, 9000)
        self.assertEqual(cfg.hilltop_video_delay_ms, 2500)

    def test_accepts_delay_boundary_and_rejects_bad_popup_frequency(self):
        self.assertEqual(self.put({"hilltop_video_delay_ms": 60000}).status_code, 200)
        self.assertEqual(
            self.put({"hilltop_popup_frequency": "hourly"}).status_code, 400)

    def test_rejects_a_non_http_adsterra_frame_url(self):
        response = self.put({"adsterra_frame_url": "javascript:alert(1)"})
        self.assertEqual(response.status_code, 400)
        response = self.put({"adsterra_frame_url": "https://ads.example.test/wrap/"})
        self.assertEqual(response.status_code, 200, response.content[:300])
        self.assertEqual(AdConfig.get_solo().adsterra_frame_url,
                         "https://ads.example.test/wrap/")

    def test_non_staff_cannot_read_or_write(self):
        anonymous = APIClient()
        self.assertIn(anonymous.get(BASE + "admin/ad-config/").status_code, (401, 403))
        self.assertIn(anonymous.put(BASE + "admin/ad-config/", {}, format="json").status_code,
                      (401, 403))

        customer = Users.objects.create_user(
            username="shopper", email="shopper@example.com", password="test",
            address="Dhaka")
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(customer)}")
        self.assertEqual(client.get(BASE + "admin/ad-config/").status_code, 403)
        self.assertEqual(
            client.put(BASE + "admin/ad-config/", {"adsense_enabled": False},
                       format="json").status_code, 403)


class AdConfigDjangoAdminTests(TestCase):
    def test_registered_with_every_field_group(self):
        self.assertIsInstance(admin.site._registry.get(AdConfig), AdConfigAdmin)
        admin_fields = {
            field for _, options in AdConfigAdmin.fieldsets
            for field in options["fields"]
        }
        model_fields = {field.name for field in AdConfig._meta.fields} - {"id"}
        self.assertEqual(admin_fields, model_fields)

    def test_all_placement_switches_are_reachable(self):
        admin_fields = {
            field for _, options in AdConfigAdmin.fieldsets
            for field in options["fields"]
        }
        for field in AdConfigSerializerPlacementFields:
            self.assertIn(field, admin_fields)
