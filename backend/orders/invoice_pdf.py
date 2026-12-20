"""Render a COD order invoice to PDF.

The invoice is a document, not a stored artifact: every download is rendered
from the order's immutable snapshots plus the Invoice row's number/date. That
keeps the serverless filesystem out of the picture entirely.

Text goes through HarfBuzz (``uharfbuzz`` + fpdf2's text shaping) with the
bundled Noto Sans Bengali family, so Bengali customer/product names keep their
conjuncts and vowel signs instead of being drawn as disconnected glyphs. Noto
Sans is registered as the fallback family: Noto Sans Bengali deliberately has
no Latin glyphs, so every mixed "৳ 260.00 / Fabrything" line needs the
fallback. The owner can replace the body font from the admin panel (uploaded
bytes live on StoreConfiguration, not the ephemeral Render disk); the bundled
fonts stay as the fallback and the safe default.
"""

import os
import tempfile
from decimal import Decimal
from pathlib import Path

from fpdf import FPDF
from fpdf.fonts import FontFace

from core.models import StoreConfiguration
from orders.pdf_text_layer import install_fallback_font_guard, install_text_layer_fix

# Fail loudly at import time if uharfbuzz is missing instead of silently
# drawing unshaped (wrong) Bengali: fpdf2's set_text_shaping() raises too, but
# the explicit install keeps the intent obvious and applies the ToUnicode fix
# before any font object exists. The fallback guard keeps fpdf2 from parsing
# mixed Bengali/Latin lines against the wrong font's cmap.
install_text_layer_fix()
install_fallback_font_guard()

FONT_DIR = Path(__file__).resolve().parent / "invoice_fonts"
ASSET_DIR = Path(__file__).resolve().parent / "invoice_assets"
BENGALI_REGULAR = FONT_DIR / "NotoSansBengali-Regular.ttf"
BENGALI_BOLD = FONT_DIR / "NotoSansBengali-Bold.ttf"
LATIN_REGULAR = FONT_DIR / "NotoSans-Regular.ttf"
LATIN_BOLD = FONT_DIR / "NotoSans-Bold.ttf"
LOGO = ASSET_DIR / "fabrything-logo-white.png"

# Accepted by the admin upload view. The renderer only ever reads these
# extensions from the DB, and the view validates the actual font bytes.
FONT_SUFFIXES = {".ttf", ".otf"}


def _spool_font(data: bytes, name: str) -> str:
    """Write uploaded font bytes to a temp file fpdf2 can import.

    fpdf2's add_font() takes a path, not a buffer. /tmp is writable on both
    Render and Vercel; the caller removes the file after ``output()``.
    """
    suffix = Path(name or "").suffix.lower()
    if suffix not in FONT_SUFFIXES:
        suffix = ".ttf"
    handle = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        handle.write(data)
        return handle.name
    finally:
        handle.close()


def _invoice_font_paths(config):
    """Return (regular, bold, temp_paths) honouring the admin upload."""
    regular, bold = BENGALI_REGULAR, BENGALI_BOLD
    temporary = []
    try:
        if config.invoice_font_regular:
            path = _spool_font(bytes(config.invoice_font_regular),
                               config.invoice_font_regular_name)
            regular = path
            temporary.append(path)
        if config.invoice_font_bold:
            path = _spool_font(bytes(config.invoice_font_bold),
                               config.invoice_font_bold_name)
            bold = path
            temporary.append(path)
    except Exception:
        for path in temporary:
            try:
                os.unlink(path)
            except OSError:
                pass
        raise
    return regular, bold, temporary

# A4, millimetres. Mirrors the storefront's indigo/slate palette without
# turning an invoice into marketing collateral.
PAGE_W = 210
MARGIN = 16
CONTENT_W = PAGE_W - (MARGIN * 2)

INK = (15, 23, 42)
MUTED = (100, 116, 139)
ACCENT = (79, 70, 229)
CORAL = (232, 93, 74)
LINE = (226, 232, 240)
SOFT = (248, 250, 252)
WHITE = (255, 255, 255)


def _money(value) -> str:
    amount = Decimal(str(value or 0)).quantize(Decimal("0.01"))
    return f"\u09f3 {amount:,.2f}"


def _date(value) -> str:
    from django.utils import timezone
    return timezone.localtime(value).strftime("%d %b %Y")


def _address_lines(order):
    """Freeze any checkout address shape into printable lines.

    ``shipping_address`` is a JSON snapshot: registered customers save the
    full model row, guests save only the checkout fields. Never assume a key
    exists.
    """
    address = order.shipping_address or {}
    lines = []
    street = (address.get("address") or "").strip()
    if street:
        lines.append(street)
    locality = ", ".join(
        part for part in [
            (address.get("city") or "").strip(),
            (address.get("state") or "").strip(),
        ] if part
    )
    pincode = (address.get("pincode") or "").strip()
    if pincode:
        locality = f"{locality} - {pincode}" if locality else pincode
    if locality:
        lines.append(locality)
    country = (address.get("country") or "").strip()
    if country:
        lines.append(country)
    return lines


class InvoicePDF(FPDF):
    def __init__(self, invoice, regular_font=BENGALI_REGULAR, bold_font=BENGALI_BOLD):
        super().__init__(format="A4")
        self.invoice = invoice
        self.set_margins(MARGIN, MARGIN, MARGIN)
        self.set_auto_page_break(auto=True, margin=24)

        # "InvoiceBody" is either the bundled Noto Sans Bengali or the
        # owner's uploaded family. "InvoiceLatin" is the Noto Sans fallback
        # for digits, punctuation, and English product names; registering it
        # for both weights keeps fallback resolution exact on bold rows.
        self.add_font("InvoiceBody", "", str(regular_font))
        self.add_font("InvoiceBody", "B", str(bold_font))
        self.add_font("InvoiceLatin", "", str(LATIN_REGULAR))
        self.add_font("InvoiceLatin", "B", str(LATIN_BOLD))
        self.set_fallback_fonts(["InvoiceLatin"])
        self.set_text_shaping(use_shaping_engine=True)

        self.set_title(f"Invoice {invoice.invoice_number}")
        self.set_author("Fabrything")
        self.set_creator("Fabrything")
        self.set_subject(f"Invoice for order {invoice.order.order_number}")

    # A compact continuation header. The first page is drawn explicitly by
    # _first_page_header() after add_page() so it can carry the full band.
    def header(self):
        if self.page_no() == 1:
            return
        self.set_fill_color(*INK)
        self.rect(0, 0, PAGE_W, 16, style="F")
        self.image(str(LOGO), x=MARGIN, y=4.6, w=32)
        self.set_font("InvoiceBody", "", 8)
        self.set_text_color(*WHITE)
        self.set_xy(MARGIN, 5.4)
        self.cell(CONTENT_W, 7, f"{self.invoice.invoice_number}  \u00b7  continued", align="R")
        self.set_y(22)

    def footer(self):
        self.set_y(-17)
        self.set_draw_color(*LINE)
        self.set_line_width(0.3)
        self.line(MARGIN, self.get_y(), PAGE_W - MARGIN, self.get_y())
        self.set_y(-13)
        # The page counter is pure Latin; using the Latin family also keeps
        # fpdf2's late "{nb}" substitution able to find digit glyphs (the
        # Bengali body font has none, so it would render an empty total).
        self.set_font("InvoiceLatin", "", 7.5)
        self.set_text_color(*MUTED)
        self.cell(
            CONTENT_W - 30, 5,
            "Computer-generated invoice - no signature required.",
        )
        self.cell(30, 5, f"Page {self.page_no()} of {{nb}}", align="R")


class _Doc:
    """Builder that owns layout, keeping the public API to one function."""

    def __init__(self, order, invoice, regular_font, bold_font):
        self.order = order
        self.invoice = invoice
        self.config = StoreConfiguration.get_solo()
        self.pdf = InvoicePDF(invoice, regular_font, bold_font)

    def build(self) -> bytes:
        pdf = self.pdf
        pdf.alias_nb_pages()
        pdf.add_page()
        self._first_page_header()
        y = self._parties()
        y = self._items(y)
        self._totals_and_notes(y)
        return bytes(pdf.output())

    def _first_page_header(self):
        pdf = self.pdf
        pdf.set_fill_color(*INK)
        pdf.rect(0, 0, PAGE_W, 40, style="F")

        # Official white wordmark bundled with the backend (the storefront
        # PNG is copied into orders/invoice_assets; never fetched at render
        # time, so a CDN outage cannot leave the invoice unbranded).
        pdf.image(str(LOGO), x=MARGIN, y=9.2, w=54)
        pdf.set_font("InvoiceBody", "", 8.5)
        pdf.set_text_color(203, 213, 225)
        pdf.set_xy(MARGIN, 24.5)
        pdf.cell(110, 6, "Cash on delivery \u00b7 Bangladesh")

        pdf.set_font("InvoiceBody", "B", 19)
        pdf.set_text_color(*WHITE)
        pdf.set_xy(PAGE_W - MARGIN - 64, 9)
        pdf.cell(64, 9, "INVOICE", align="R")
        pdf.set_font("InvoiceBody", "", 8.5)
        pdf.set_text_color(203, 213, 225)
        pdf.set_xy(PAGE_W - MARGIN - 64, 19)
        pdf.cell(64, 5, self.invoice.invoice_number, align="R")
        pdf.set_xy(PAGE_W - MARGIN - 64, 24)
        pdf.cell(64, 5, f"Issued {_date(self.invoice.issued_at)}", align="R")

    def _parties(self):
        pdf = self.pdf
        order = self.order
        top = 49
        left_w = 100
        right_x = PAGE_W - MARGIN - 72
        right_w = 72

        # Billed-to block.
        pdf.set_xy(MARGIN, top)
        pdf.set_font("InvoiceBody", "B", 7.5)
        pdf.set_text_color(*MUTED)
        pdf.cell(left_w, 5, "BILLED TO / ডেলিভারি ঠিকানা")
        pdf.ln(6)
        pdf.set_x(MARGIN)
        pdf.set_font("InvoiceBody", "B", 12)
        pdf.set_text_color(*INK)
        pdf.multi_cell(left_w, 6.2, order.contact_name or "Guest customer")

        pdf.set_font("InvoiceBody", "", 9)
        pdf.set_text_color(*INK)
        if order.contact_phone:
            pdf.set_x(MARGIN)
            pdf.multi_cell(left_w, 5.2, f"Phone: {order.contact_phone}")
        if order.contact_email:
            pdf.set_x(MARGIN)
            pdf.multi_cell(left_w, 5.2, f"Email: {order.contact_email}")

        lines = _address_lines(order)
        if lines:
            pdf.ln(1.2)
            pdf.set_text_color(*MUTED)
            for line in lines:
                pdf.set_x(MARGIN)
                pdf.multi_cell(left_w, 5, line)

        left_bottom = pdf.get_y()

        # Order details panel. Long values (a Bangla status such as
        # \"ডেলিভারির জন্য প্রস্তুত\") must wrap inside the panel instead of
        # overflowing left over the labels, so measure the wrapped lines
        # first and size the background to the real content.
        rows = [
            ("Order", order.order_number),
            ("Date", _date(order.created_at)),
            ("Payment", "Cash on Delivery" if order.payment_method == "COD" else order.payment_method),
            ("Status", order.get_status_display()),
            ("Items", str(order.items.count())),
        ]
        panel_top = top - 1
        label_x = right_x + 5
        value_x = right_x + 30
        value_w = right_w - 35
        row_h = 5.2
        value_size = 8
        pdf.set_font("InvoiceBody", "", value_size)
        row_heights = []
        for _label, value in rows:
            wrapped = pdf.multi_cell(
                value_w, row_h, str(value), align="R",
                dry_run=True, output="LINES",
            )
            row_heights.append(row_h * max(1, len(wrapped)))
        panel_h = 10 + sum(row_heights) + 3

        pdf.set_fill_color(*SOFT)
        pdf.rect(right_x, panel_top, right_w, panel_h, style="F",
                 round_corners=True, corner_radius=2)

        pdf.set_xy(label_x, panel_top + 4)
        pdf.set_font("InvoiceBody", "B", 7.5)
        pdf.set_text_color(*MUTED)
        pdf.cell(value_w, 5, "ORDER DETAILS")
        pdf.cell(27, 5, "অর্ডার তথ্য", align="R")

        row_y = panel_top + 10
        for (label, value), height in zip(rows, row_heights):
            pdf.set_xy(label_x, row_y)
            pdf.set_font("InvoiceBody", "", value_size)
            pdf.set_text_color(*MUTED)
            pdf.cell(24, row_h, label)
            pdf.set_xy(value_x, row_y)
            pdf.set_text_color(*INK)
            pdf.set_font("InvoiceBody", "B" if label == "Order" else "", value_size)
            pdf.multi_cell(value_w, row_h, str(value), align="R")
            row_y += height

        return max(left_bottom, panel_top + panel_h) + 7

    def _items(self, y):
        pdf = self.pdf
        pdf.set_xy(MARGIN, y)
        pdf.set_font("InvoiceBody", "B", 9)
        pdf.set_text_color(*INK)
        pdf.cell(CONTENT_W, 6, "ORDER ITEMS / পণ্য")
        pdf.set_y(y + 8)

        pdf.set_font("InvoiceBody", "", 8.5)
        pdf.set_text_color(*INK)
        pdf.set_draw_color(*LINE)
        with pdf.table(
            col_widths=(10, 90, 14, 30, 34),
            text_align=("CENTER", "LEFT", "CENTER", "RIGHT", "RIGHT"),
            headings_style=FontFace(emphasis="BOLD", color=WHITE, fill_color=INK),
            borders_layout="HORIZONTAL_LINES",
            line_height=5.2,
            padding=2,
            width=CONTENT_W,
            cell_fill_color=SOFT,
            cell_fill_mode="ROWS",
        ) as table:
            header = table.row()
            for heading in ("#", "Item", "Qty", "Unit price", "Amount"):
                header.cell(heading)

            for index, item in enumerate(self.order.items.all(), start=1):
                row = table.row()
                row.cell(str(index))
                meta = [part for part in [item.sku, item.size, item.color] if part]
                label = item.product_name
                if meta:
                    label = f"{label}\n{' · '.join(meta)}"
                row.cell(label)
                row.cell(str(item.quantity))
                row.cell(_money(item.unit_price))
                row.cell(_money(item.line_total))

        return pdf.get_y() + 7

    def _totals_and_notes(self, y):
        pdf = self.pdf
        order = self.order
        box_w = 76
        box_x = PAGE_W - MARGIN - box_w
        notes_w = 90

        # Notes on the left, aligned with the totals box.
        if order.notes:
            pdf.set_xy(MARGIN, y)
            pdf.set_font("InvoiceBody", "B", 7.5)
            pdf.set_text_color(*MUTED)
            pdf.cell(notes_w, 5, "ORDER NOTES")
            pdf.ln(6)
            pdf.set_x(MARGIN)
            pdf.set_font("InvoiceBody", "", 8.5)
            pdf.set_text_color(*INK)
            pdf.multi_cell(notes_w, 5, order.notes)

        box_h = 32
        if pdf.get_y() + box_h > 250:
            pdf.add_page()
            y = pdf.get_y()

        pdf.set_fill_color(*SOFT)
        pdf.rect(box_x, y, box_w, box_h, style="F", round_corners=True, corner_radius=2)

        label_x = box_x + 5
        value_w = box_w - 10
        row_y = y + 5

        def row(label, value, bold=False, color=INK, size=8.5):
            nonlocal row_y
            pdf.set_xy(label_x, row_y)
            pdf.set_font("InvoiceBody", "B" if bold else "", size)
            pdf.set_text_color(*color)
            pdf.cell(40, 5.2, label)
            pdf.set_xy(label_x + 40, row_y)
            pdf.cell(value_w - 40, 5.2, value, align="R")
            row_y += 5.6

        row("Subtotal", _money(order.subtotal))
        row("Shipping", "Free" if Decimal(str(order.shipping_amount or 0)) == 0 else _money(order.shipping_amount))

        pdf.set_draw_color(*LINE)
        pdf.line(label_x, row_y + 0.5, label_x + value_w, row_y + 0.5)
        row_y += 2.5

        row("Total", _money(order.total_amount), bold=True, color=CORAL, size=12)
        pdf.set_xy(label_x, row_y - 1)
        pdf.set_font("InvoiceBody", "", 7)
        pdf.set_text_color(*MUTED)
        pdf.cell(value_w, 4, "Amount due on delivery", align="R")

        content_bottom = max(pdf.get_y(), y + box_h)
        pdf.set_y(content_bottom + 9)

        pdf.set_font("InvoiceBody", "", 9)
        pdf.set_text_color(*INK)
        pdf.multi_cell(
            CONTENT_W, 5.4,
            "Thank you for shopping with us. / কেনাকাটার জন্য ধন্যবাদ।",
            align="L",
        )
        pdf.set_font("InvoiceBody", "", 8)
        pdf.set_text_color(*MUTED)
        support = self.config.support_phone
        if support:
            pdf.set_x(MARGIN)
            pdf.multi_cell(CONTENT_W, 4.8, f"Questions about this invoice? Call {support}.")


def build_invoice_pdf(order, invoice) -> bytes:
    """Return the PDF bytes for ``order`` under its issued ``invoice``."""
    config = StoreConfiguration.get_solo()
    regular, bold, temporary = _invoice_font_paths(config)
    try:
        return _Doc(order, invoice, regular, bold).build()
    finally:
        # Uploaded fonts are spooled to /tmp because fpdf2 imports by path.
        # The PDF has already embedded the subsets by this point, so the
        # files can be removed before the response is streamed.
        for path in temporary:
            try:
                os.unlink(path)
            except OSError:
                pass
