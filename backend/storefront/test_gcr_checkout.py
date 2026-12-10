"""Checkout contract for the Google Customer Reviews opt-in.

The confirmation page must receive the customer's email, the delivery
country and an estimated delivery date in YYYY-MM-DD form. These pin the
real HTTP checkout response, not just the service helper.
"""
from datetime import timedelta
from decimal import Decimal

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from catalog.models import Categories, Products, ProductVariant
from core.models import StoreConfiguration
from orders.models import Order


def make_product(name, slug, sku, price, category=None):
    product = Products.objects.create(
        name=name, slug=slug, sku=sku, category_id=category, status="ACTIVE",
        description="", initial_buying_price=price, initial_selling_price=price,
    )
    variant = ProductVariant.objects.create(
        product=product, sku=f"{sku}-DEF", price=Decimal(str(price)),
        stock_quantity=20,
    )
    return product, variant


class CheckoutCustomerReviewsTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        category = Categories.objects.create(name="GCR", slug="gcr", description="")
        self.variant = make_product(
            "GCR item", "gcr-item", "GCR-1", 500, category=category)[1]
        cfg = StoreConfiguration.get_solo()
        cfg.fixed_shipping_rate = Decimal("60.00")
        cfg.free_shipping_threshold = None
        cfg.save()

    def place(self, **extra):
        payload = {
            "items": [{"variant_id": self.variant.id, "quantity": 1}],
            "shipping_address": {"address": "1 Test Rd", "city": "Dhaka"},
            "contact_name": "Karim", "contact_phone": "01711112222",
            **extra,
        }
        return self.client.post("/api/store/orders/", payload, format="json")

    def test_response_carries_email_country_and_inside_dhaka_estimate(self):
        response = self.place(
            contact_email="buyer@example.com", delivery_zone="inside_dhaka")
        self.assertEqual(response.status_code, 201, response.content)
        data = response.json()["data"]
        self.assertEqual(data["contact_email"], "buyer@example.com")
        self.assertEqual(data["delivery_country"], "Bangladesh")
        expected = (timezone.localdate() + timedelta(days=3)).isoformat()
        self.assertEqual(data["estimated_delivery_date"], expected)
        self.assertRegex(data["estimated_delivery_date"], r"^\d{4}-\d{2}-\d{2}$")

        order = Order.objects.get(order_number=data["order_number"])
        self.assertEqual(order.contact_email, "buyer@example.com")

    def test_outside_dhaka_uses_the_longer_estimate(self):
        response = self.place(delivery_zone="outside_dhaka")
        self.assertEqual(response.status_code, 201, response.content)
        data = response.json()["data"]
        self.assertEqual(data["contact_email"], "")
        expected = (timezone.localdate() + timedelta(days=5)).isoformat()
        self.assertEqual(data["estimated_delivery_date"], expected)

    def test_invalid_email_is_rejected_before_the_order_is_created(self):
        response = self.place(contact_email="not-an-email")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Order.objects.exists())
