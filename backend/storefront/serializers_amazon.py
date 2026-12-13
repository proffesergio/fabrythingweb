"""Serializers for AmazonPick: the public shelf card/detail shape and the
staff management shape.

Public responses resolve our content-addressed media paths to absolute URLs
(``/api/media/<sha>/`` is meaningless on fabrything.com) and always expose a
freshly-built affiliate URL carrying ``fabrything-20``. The admin shape also
accepts Amazon CDN image URLs and re-hosts them on save, so the database never
stores a hotlink.
"""
from urllib.parse import urlparse

from rest_framework import serializers

from core.helpers import absolutize_image_list, absolutize_media_url

from .models import AmazonPick
from .services_amazon import build_affiliate_url, rehost_amazon_images


def _normalize_media_reference(value):
    """Turn an absolute API media URL back into its stored path.

    The admin form receives absolute image URLs (the browser cannot load a
    relative ``/api/media/`` path from the frontend origin). Sending that value
    straight back would store one environment's hostname in the database, so
    the API host is stripped before validation.
    """
    if not isinstance(value, str):
        return value
    parsed = urlparse(value)
    if parsed.path.startswith("/api/media/"):
        return parsed.path
    return value


class AmazonPickAdminSerializer(serializers.ModelSerializer):
    affiliate_url = serializers.SerializerMethodField()
    image = serializers.CharField(required=False, allow_blank=True, max_length=500)
    gallery = serializers.JSONField(required=False)

    class Meta:
        model = AmazonPick
        fields = [
            "id", "asin", "slug", "title", "brand", "description",
            "bullets", "specs", "category", "image", "gallery", "source_url",
            "price", "currency", "rating", "review_count", "is_active",
            "display_order", "last_fetched_at", "affiliate_url",
            "created_at", "updated_at",
        ]
        read_only_fields = ["id", "last_fetched_at", "affiliate_url", "created_at", "updated_at"]
        extra_kwargs = {
            "slug": {"required": False, "allow_blank": True},
        }

    def get_affiliate_url(self, obj):
        return build_affiliate_url(obj.asin)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        data["image"] = absolutize_media_url(instance.image, request) if instance.image else ""
        data["gallery"] = absolutize_image_list(instance.gallery or [], request)
        return data

    def validate_asin(self, value):
        value = (value or "").strip().upper()
        if len(value) != 10 or not value.isalnum():
            raise serializers.ValidationError("An ASIN is 10 letters/digits.")
        return value

    def validate_bullets(self, value):
        if value in (None, ""):
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("Bullets must be a list of strings.")
        return [str(item).strip() for item in value if str(item).strip()][:12]

    def validate_image(self, value):
        return _normalize_media_reference(value or "")

    def validate_specs(self, value):
        if value in (None, ""):
            return {}
        if not isinstance(value, dict):
            raise serializers.ValidationError("Specs must be an object of label/value pairs.")
        cleaned = {}
        for key, item in value.items():
            label = str(key).strip()
            text = str(item).strip()
            if label and text:
                cleaned[label[:80]] = text[:600]
        return dict(list(cleaned.items())[:20])

    def validate_gallery(self, value):
        if value in (None, ""):
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("Gallery must be a list of image URLs.")
        return [
            _normalize_media_reference(str(url).strip())
            for url in value if str(url).strip()
        ][:8]

    def to_internal_value(self, data):
        mutable = data.copy()
        for field in ("price", "rating", "review_count"):
            if field in mutable and mutable.get(field) in ("", None):
                mutable[field] = None
        return super().to_internal_value(mutable)

    def create(self, validated_data):
        validated_data = rehost_amazon_images(validated_data)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        validated_data = rehost_amazon_images(validated_data)
        return super().update(instance, validated_data)


class AmazonPickPublicSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    gallery = serializers.SerializerMethodField()
    affiliate_url = serializers.SerializerMethodField()
    detail_path = serializers.SerializerMethodField()

    class Meta:
        model = AmazonPick
        fields = [
            "id", "asin", "slug", "title", "brand", "description", "bullets",
            "specs", "category", "image", "gallery", "price", "currency",
            "rating", "review_count", "display_order", "affiliate_url",
            "detail_path",
        ]
        read_only_fields = fields

    def get_image(self, obj):
        request = self.context.get("request")
        return absolutize_media_url(obj.image, request) if obj.image else ""

    def get_gallery(self, obj):
        return absolutize_image_list(obj.gallery or [], self.context.get("request"))

    def get_affiliate_url(self, obj):
        return build_affiliate_url(obj.asin)

    def get_detail_path(self, obj):
        return f"/amazon/{obj.slug}"
