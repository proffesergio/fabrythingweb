"""Amazon pick endpoints.

Public (no auth):
  GET /api/store/amazon-picks/          active shelf, ordered
  GET /api/store/amazon-picks/<slug>/   one local detail page

Staff (IsPlatformStaff, because /api/store/ is in
core.middleware.PUBLIC_API_PREFIXES and therefore never gets the normal
ModuleUrls gate):
  GET/POST  /api/store/admin/amazon-picks/
  GET/PATCH/DELETE /api/store/admin/amazon-picks/<pk>/
  POST      /api/store/admin/amazon-picks/reorder/
  POST      /api/store/admin/amazon-picks/fetch/     preview from an ASIN/URL
  POST      /api/store/admin/amazon-picks/<pk>/refresh/
"""
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication

from core.helpers import PublicCacheMixin, renderResponse

from .models import AmazonPick
from .permissions import IsPlatformStaff
from .serializers_amazon import AmazonPickAdminSerializer, AmazonPickPublicSerializer
from .services_amazon import AmazonFetchError, fetch_amazon_product, rehost_amazon_images


class PublicAmazonPickListView(PublicCacheMixin, APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        picks = AmazonPick.objects.active()
        data = AmazonPickPublicSerializer(
            picks, many=True, context={"request": request}).data
        return renderResponse(data=data, message="Amazon picks retrieved")


class PublicAmazonPickDetailView(PublicCacheMixin, APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, slug):
        pick = get_object_or_404(AmazonPick.objects.active(), slug=slug)
        data = AmazonPickPublicSerializer(
            pick, context={"request": request}).data
        return renderResponse(data=data, message="Amazon pick retrieved")


class AdminAmazonPickListCreateView(APIView):
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsPlatformStaff]

    def get(self, request):
        picks = AmazonPick.objects.all()
        data = AmazonPickAdminSerializer(
            picks, many=True, context={"request": request}).data
        return renderResponse(data={"picks": data}, message="Amazon picks retrieved")

    def post(self, request):
        serializer = AmazonPickAdminSerializer(
            data=request.data, context={"request": request})
        if not serializer.is_valid():
            return renderResponse(
                data=serializer.errors, message="Validation error", status=400)
        serializer.save()
        return renderResponse(
            data=serializer.data, message="Amazon pick created", status=201)


class AdminAmazonPickDetailView(APIView):
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsPlatformStaff]

    def get_object(self, pk):
        return get_object_or_404(AmazonPick, pk=pk)

    def get(self, request, pk):
        obj = self.get_object(pk)
        return renderResponse(
            data=AmazonPickAdminSerializer(
                obj, context={"request": request}).data,
            message="Amazon pick retrieved",
        )

    def patch(self, request, pk):
        obj = self.get_object(pk)
        serializer = AmazonPickAdminSerializer(
            obj, data=request.data, partial=True, context={"request": request})
        if not serializer.is_valid():
            return renderResponse(
                data=serializer.errors, message="Validation error", status=400)
        serializer.save()
        return renderResponse(data=serializer.data, message="Amazon pick updated")

    def put(self, request, pk):
        return self.patch(request, pk)

    def delete(self, request, pk):
        obj = self.get_object(pk)
        obj.delete()
        return renderResponse(data=None, message="Amazon pick deleted")


class AdminAmazonPickReorderView(APIView):
    """POST {"order": [id, id, ...]} in the desired display order."""
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsPlatformStaff]

    def post(self, request):
        order = request.data.get("order")
        if not isinstance(order, list) or not order:
            return renderResponse(
                data="`order` must be a non-empty list of Amazon pick ids",
                message="Validation error", status=400)

        for index, pk in enumerate(order):
            AmazonPick.objects.filter(pk=pk).update(display_order=index)

        picks = AmazonPick.objects.all()
        return renderResponse(
            data=AmazonPickAdminSerializer(
                picks, many=True, context={"request": request}).data,
            message="Amazon picks reordered",
        )


class AdminAmazonPickFetchView(APIView):
    """POST {"url": "https://www.amazon.com/dp/B0…"} (or a bare ASIN).

    Pure preview: nothing is saved and no image is downloaded yet. The admin
    reviews the parsed title/price/bullets, edits anything Amazon words badly,
    then POSTs the row -- that save call re-hosts the images.
    """
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsPlatformStaff]

    def post(self, request):
        value = request.data.get("url") or request.data.get("asin")
        if not value:
            return renderResponse(
                data={"url": ["Paste an Amazon product URL or ASIN."]},
                message="Validation error", status=400)
        try:
            preview = fetch_amazon_product(value)
        except AmazonFetchError as exc:
            return renderResponse(
                data={"url": [str(exc)]}, message="Could not fetch that product", status=502)

        existing = AmazonPick.objects.filter(asin=preview["asin"]).first()
        return renderResponse(
            data={
                "preview": preview,
                "existing_id": existing.pk if existing else None,
                "existing_slug": existing.slug if existing else None,
            },
            message="Product fetched",
        )


class AdminAmazonPickRefreshView(APIView):
    """Re-scrape an existing pick and update its factual fields.

    Editorial fields the owner may have rewritten (slug, is_active, ordering)
    stay untouched. Images are replaced only when their download succeeds, so
    one temporarily failing CDN request cannot blank an existing card.
    """
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsPlatformStaff]

    def post(self, request, pk):
        pick = get_object_or_404(AmazonPick, pk=pk)
        try:
            fetched = fetch_amazon_product(pick.asin)
        except AmazonFetchError as exc:
            return renderResponse(
                data={"detail": [str(exc)]}, message="Could not refresh from Amazon", status=502)

        prepared = rehost_amazon_images(fetched)
        pick.title = prepared.get("title") or pick.title
        pick.brand = prepared.get("brand") or pick.brand
        pick.description = prepared.get("description") or pick.description
        pick.bullets = prepared.get("bullets") or pick.bullets
        pick.specs = prepared.get("specs") or pick.specs
        pick.category = prepared.get("category") or pick.category
        pick.price = prepared.get("price")
        pick.currency = prepared.get("currency") or pick.currency
        pick.rating = prepared.get("rating")
        pick.review_count = prepared.get("review_count")
        pick.source_url = prepared.get("source_url") or pick.source_url
        if prepared.get("image"):
            pick.image = prepared["image"]
        if prepared.get("gallery"):
            pick.gallery = prepared["gallery"]
        pick.last_fetched_at = timezone.now()
        pick.save()

        return renderResponse(
            data=AmazonPickAdminSerializer(
                pick, context={"request": request}).data,
            message="Amazon pick refreshed",
        )
