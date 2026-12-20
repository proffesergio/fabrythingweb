"""Staff API for the invoice's optional custom Unicode font.

The PDF itself is still rendered on demand; this endpoint only stores the
uploaded TTF/OTF bytes on the StoreConfiguration singleton. Validation is
deliberately strict because a bad file would break every invoice download:

* 4 MB cap (the bundled Bengali face is ~143 KB; a full Unicode face with
  Latin + Bengali is still well under 1 MB).
* .ttf/.otf extension *and* real font magic bytes.
* fontTools must be able to parse it.
* It must contain Bengali glyphs, since the PDF uses it for every Bengali
  name/address. A Latin-only upload is rejected instead of silently drawing
  tofu boxes.
"""
from pathlib import Path

from django.utils import timezone
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication

from core.helpers import renderResponse
from core.models import StoreConfiguration
from storefront.permissions import IsPlatformStaff

MAX_FONT_BYTES = 4 * 1024 * 1024
FONT_MAGIC = (b"\x00\x01\x00\x00", b"OTTO", b"true", b"ttcf")
BENGALI_PROBES = (0x0995, 0x09CD)  # ক (KA) and the virama


class InvoiceFontError(ValueError):
    pass


def _validate_font(upload):
    if upload is None:
        return None
    name = Path(upload.name or "").name[:255]
    if Path(name).suffix.lower() not in (".ttf", ".otf"):
        raise InvoiceFontError("Upload a .ttf or .otf file.")
    data = upload.read(MAX_FONT_BYTES + 1)
    if len(data) > MAX_FONT_BYTES:
        raise InvoiceFontError("Font files must be 4 MB or smaller.")
    if not data.startswith(FONT_MAGIC):
        raise InvoiceFontError("That file is not a TrueType/OpenType font.")
    try:
        from fontTools.ttLib import TTFont
        font = TTFont(__import__("io").BytesIO(data), fontNumber=0)
        cmap = font.getBestCmap() or {}
    except Exception as exc:  # noqa: BLE001 - report a useful message
        raise InvoiceFontError("The font could not be read. Try another TTF/OTF.") from exc
    if not all(code in cmap for code in BENGALI_PROBES):
        raise InvoiceFontError(
            "The font has no Bengali glyphs. Upload a Unicode Bengali font so "
            "invoice names and addresses stay readable."
        )
    return name, data


def _payload(config):
    return {
        "regular_name": config.invoice_font_regular_name or "",
        "bold_name": config.invoice_font_bold_name or "",
        "has_regular": bool(config.invoice_font_regular),
        "has_bold": bool(config.invoice_font_bold),
        "effective_regular": config.invoice_font_regular_name or "Noto Sans Bengali (bundled)",
        "effective_bold": config.invoice_font_bold_name or "Noto Sans Bengali Bold (bundled)",
        "updated_at": config.invoice_font_updated_at,
        "max_bytes": MAX_FONT_BYTES,
    }


class InvoiceFontSettingsView(APIView):
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated, IsPlatformStaff]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        return renderResponse(data=_payload(StoreConfiguration.get_solo()),
                              message="Invoice font settings")

    def post(self, request):
        config = StoreConfiguration.get_solo()
        regular = request.FILES.get("regular") or request.FILES.get("font")
        bold = request.FILES.get("bold")
        if regular is None and bold is None:
            return renderResponse(data=None, status=400,
                                  message="Choose a regular and/or bold font file.")
        try:
            parsed_regular = _validate_font(regular)
            parsed_bold = _validate_font(bold)
        except InvoiceFontError as exc:
            return renderResponse(data=None, status=400, message=str(exc))

        if parsed_regular:
            name, data = parsed_regular
            config.invoice_font_regular = data
            config.invoice_font_regular_name = name
        if parsed_bold:
            name, data = parsed_bold
            config.invoice_font_bold = data
            config.invoice_font_bold_name = name
        config.invoice_font_updated_at = timezone.now()
        config.save(update_fields=[
            "invoice_font_regular", "invoice_font_regular_name",
            "invoice_font_bold", "invoice_font_bold_name",
            "invoice_font_updated_at", "updated_at",
        ])
        return renderResponse(data=_payload(config), message="Invoice font saved")

    def delete(self, request):
        config = StoreConfiguration.get_solo()
        config.invoice_font_regular = None
        config.invoice_font_regular_name = ""
        config.invoice_font_bold = None
        config.invoice_font_bold_name = ""
        config.invoice_font_updated_at = timezone.now()
        config.save(update_fields=[
            "invoice_font_regular", "invoice_font_regular_name",
            "invoice_font_bold", "invoice_font_bold_name",
            "invoice_font_updated_at", "updated_at",
        ])
        return renderResponse(data=_payload(config),
                              message="Bundled Noto Sans Bengali restored")
