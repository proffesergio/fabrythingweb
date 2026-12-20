from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Invoice, Order, OrderItem

User = get_user_model()
FONT_DIR = Path(__file__).parent / "invoice_fonts"


def auth(client, user):
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}"
    )


def font_upload(filename):
    return SimpleUploadedFile(
        filename, (FONT_DIR / filename).read_bytes(),
        content_type="font/ttf",
    )


class InvoiceTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.staff = User.objects.create(
            username="invoice-admin", email="admin@example.com", role="Admin",
        )
        self.customer = User.objects.create(
            username="invoice-customer", email="shopper@example.com",
            role="Customer", phone="01700000000",
        )
        self.order = Order.objects.create(
            customer=self.customer,
            subtotal=Decimal("1200.00"),
            shipping_amount=Decimal("70.00"),
            total_amount=Decimal("1270.00"),
            contact_name="মোঃ রফিকুল ইসলাম",
            contact_phone="01700000000",
            contact_email="shopper@example.com",
            shipping_address={
                "address": "House 12, Road 4, Dhanmondi",
                "city": "Dhaka",
                "state": "Dhaka",
                "pincode": "1205",
                "country": "Bangladesh",
            },
            notes="Please call before delivery.",
        )
        OrderItem.objects.create(
            order=self.order, product_name="Cotton Panjabi", sku="PANJ-01",
            size="M", color="Navy", unit_price=Decimal("600.00"),
            quantity=2, line_total=Decimal("1200.00"),
        )

    def _detail(self):
        auth(self.client, self.staff)
        return self.client.get(f"/api/store/admin/orders/{self.order.pk}/")

    def test_confirming_issues_invoice_once(self):
        self.assertFalse(Invoice.objects.filter(order=self.order).exists())

        self.order.transition_to(Order.Status.CONFIRMED, changed_by=self.staff)
        invoice = Invoice.objects.get(order=self.order)
        self.assertRegex(invoice.invoice_number, r"^INV-\d{6}-\d{5}$")
        self.assertEqual(invoice.issued_by, self.staff)

        self.order.transition_to(Order.Status.OUT_FOR_DELIVERY, changed_by=self.staff)
        # The number is an immutable document id, not a per-download label.
        self.assertEqual(Invoice.objects.get(order=self.order), invoice)

    def test_order_detail_exposes_invoice_number(self):
        self.order.transition_to(Order.Status.CONFIRMED, changed_by=self.staff)
        number = Invoice.objects.get(order=self.order).invoice_number

        res = self._detail()
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["data"]["invoice_number"], number)

    def test_staff_downloads_pdf(self):
        self.order.transition_to(Order.Status.CONFIRMED, changed_by=self.staff)
        number = Invoice.objects.get(order=self.order).invoice_number

        auth(self.client, self.staff)
        res = self.client.get(f"/api/store/admin/orders/{self.order.pk}/invoice/")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res["Content-Type"], "application/pdf")
        self.assertIn(number, res["Content-Disposition"])
        self.assertIn("attachment", res["Content-Disposition"])
        self.assertTrue(res.content.startswith(b"%PDF"))
        # Fonts, Bengali shaping and the item table produce a real document,
        # not an empty page.
        self.assertGreater(len(res.content), 5000)
        # The Unicode Bengali face is embedded (not just referenced) and the
        # official logo is a real raster object in the file.
        self.assertIn(b"NotoSansBengali", res.content)
        self.assertIn(b"/FontFile2", res.content)
        self.assertIn(b"/Subtype /Image", res.content)

    def test_pending_order_has_no_invoice(self):
        auth(self.client, self.staff)
        res = self.client.get(f"/api/store/admin/orders/{self.order.pk}/invoice/")
        self.assertEqual(res.status_code, 400)
        self.assertFalse(Invoice.objects.filter(order=self.order).exists())

    def test_order_canceled_while_pending_has_no_invoice(self):
        self.order.transition_to(Order.Status.CANCELED, changed_by=self.staff)
        auth(self.client, self.staff)
        res = self.client.get(f"/api/store/admin/orders/{self.order.pk}/invoice/")
        self.assertEqual(res.status_code, 400)
        self.assertFalse(Invoice.objects.filter(order=self.order).exists())

    def test_confirmed_through_other_paths_gets_lazy_invoice(self):
        # Simulates a status change made outside transition_to (Django admin,
        # a data fix) or a confirmation that predates this feature.
        Order.objects.filter(pk=self.order.pk).update(status=Order.Status.CONFIRMED)
        self.order.refresh_from_db()

        auth(self.client, self.staff)
        res = self.client.get(f"/api/store/admin/orders/{self.order.pk}/invoice/")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertTrue(res.content.startswith(b"%PDF"))
        self.assertTrue(Invoice.objects.filter(order=self.order).exists())

    def test_customer_cannot_download_invoice(self):
        self.order.transition_to(Order.Status.CONFIRMED, changed_by=self.staff)
        auth(self.client, self.customer)
        res = self.client.get(f"/api/store/admin/orders/{self.order.pk}/invoice/")
        self.assertEqual(res.status_code, 403)


class InvoiceFontAPITests(TestCase):
    url = "/api/store/admin/invoice-font/"

    def setUp(self):
        self.client = APIClient()
        self.staff = User.objects.create(
            username="font-admin", email="font-admin@example.com", role="Admin")
        self.customer = User.objects.create(
            username="font-customer", email="font-customer@example.com",
            role="Customer", phone="01700000001")

    def test_staff_can_read_the_effective_fonts(self):
        auth(self.client, self.staff)
        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()["data"]
        self.assertFalse(data["has_regular"])
        self.assertIn("Noto Sans Bengali", data["effective_regular"])

    def test_uploading_a_bengali_font_is_saved(self):
        auth(self.client, self.staff)
        res = self.client.post(
            self.url, {"regular": font_upload("NotoSansBengali-Regular.ttf"),
                       "bold": font_upload("NotoSansBengali-Bold.ttf")},
            format="multipart")
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()["data"]
        self.assertTrue(data["has_regular"])
        self.assertTrue(data["has_bold"])
        self.assertEqual(data["regular_name"], "NotoSansBengali-Regular.ttf")

        res = self.client.get(self.url)
        self.assertTrue(res.json()["data"]["has_regular"])

    def test_latin_only_font_is_rejected(self):
        auth(self.client, self.staff)
        res = self.client.post(
            self.url, {"regular": font_upload("NotoSans-Regular.ttf")},
            format="multipart")
        self.assertEqual(res.status_code, 400, res.content)
        self.assertIn("Bengali", res.json()["message"])

    def test_non_font_upload_is_rejected(self):
        auth(self.client, self.staff)
        upload = SimpleUploadedFile("fake.ttf", b"not a font", content_type="font/ttf")
        res = self.client.post(self.url, {"regular": upload}, format="multipart")
        self.assertEqual(res.status_code, 400, res.content)
        self.assertIn("not a TrueType", res.json()["message"])

    def test_delete_restores_the_bundled_font(self):
        auth(self.client, self.staff)
        self.client.post(
            self.url, {"regular": font_upload("NotoSansBengali-Regular.ttf")},
            format="multipart")
        res = self.client.delete(self.url)
        self.assertEqual(res.status_code, 200, res.content)
        self.assertFalse(res.json()["data"]["has_regular"])

    def test_customer_cannot_change_the_invoice_font(self):
        auth(self.client, self.customer)
        res = self.client.post(
            self.url, {"regular": font_upload("NotoSansBengali-Regular.ttf")},
            format="multipart")
        self.assertEqual(res.status_code, 403)
