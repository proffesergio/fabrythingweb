from django.contrib import admin

from .models import (AdConfig, Article, Comment, FlatPage, NewsCategory,
                     Poll, PollOption, PollVote, PushCampaign, PushDevice,
                     TrendKeyword)


@admin.register(AdConfig)
class AdConfigAdmin(admin.ModelAdmin):
    """The singleton is also editable from NobleSeek → বিজ্ঞাপন. Registering
    it here means an operator who only has Django admin can still reach every
    switch and slot id."""

    fieldsets = (
        ("Network switches", {
            "fields": ("adsense_enabled", "adsterra_enabled", "hilltop_enabled",
                       "adsterra_frame_url"),
        }),
        ("AdSense slots", {
            "fields": ("adsense_client", "slot_top", "slot_inarticle_1",
                       "slot_inarticle_2", "slot_sidebar", "slot_multiplex",
                       "slot_shop_subtle"),
        }),
        ("Adsterra slots", {
            "fields": ("slot_adsterra_160x300", "slot_adsterra_160x600",
                       "slot_adsterra_300x250", "slot_adsterra_320x50",
                       "slot_adsterra_468x60", "slot_adsterra_728x90",
                       "slot_adsterra_native", "slot_adsterra_popunder"),
        }),
        ("HilltopAds formats (retired)", {
            "fields": ("hilltop_multibanner_enabled", "hilltop_multibanner_url",
                       "hilltop_inpage_enabled", "hilltop_inpage_url",
                       "hilltop_inpage_delay_ms",
                       "hilltop_video_enabled", "hilltop_video_url",
                       "hilltop_video_delay_ms",
                       "hilltop_popup_enabled", "hilltop_popup_url",
                       "hilltop_popup_frequency", "hilltop_include_blog"),
        }),
        ("News headline popup", {
            "fields": ("news_popup_enabled", "news_popup_delay_seconds",
                       "news_popup_frequency"),
        }),
        ("Placement switches — home", {
            "fields": ("placement_home_leaderboard", "placement_home_infeed",
                       "placement_home_sidebar", "placement_home_promo"),
        }),
        ("Placement switches — section/listing", {
            "fields": ("placement_list_leaderboard", "placement_list_infeed",
                       "placement_list_sidebar", "placement_list_promo",
                       "placement_list_multiplex"),
        }),
        ("Placement switches — article", {
            "fields": ("placement_article_top", "placement_article_inarticle",
                       "placement_article_sidebar", "placement_article_multiplex",
                       "placement_article_related", "placement_news_popup"),
        }),
        ("Density / legacy switches", {
            "fields": ("mobile_sidebar_enabled", "auto_ads_low_sitewide",
                       "news_detail_max_ads", "shop_ads_enabled",
                       "anchor_on_news_only", "updated_at"),
        }),
    )
    readonly_fields = ("updated_at",)

    def has_add_permission(self, request):
        return not AdConfig.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(NewsCategory)
class NewsCategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "display_order", "is_active")
    prepopulated_fields = {"slug": ("name",)}
    list_editable = ("display_order", "is_active")


@admin.register(TrendKeyword)
class TrendKeywordAdmin(admin.ModelAdmin):
    list_display = ("keyword", "geo", "traffic_score", "status", "fetched_at")
    list_filter = ("geo", "status")
    search_fields = ("keyword",)
    actions = ["mark_ignored"]

    @admin.action(description="Mark selected as ignored")
    def mark_ignored(self, request, queryset):
        queryset.update(status=TrendKeyword.Status.IGNORED)


@admin.register(Article)
class ArticleAdmin(admin.ModelAdmin):
    list_display = ("headline", "content_type", "category", "status", "is_featured",
                    "is_breaking", "view_count", "published_at")
    list_filter = ("content_type", "status", "category", "is_featured", "is_breaking")
    search_fields = ("headline", "headline_bn", "slug", "tags")
    prepopulated_fields = {"slug": ("headline",)}
    actions = ["publish_now", "unpublish"]

    @admin.action(description="Publish now")
    def publish_now(self, request, queryset):
        from django.utils import timezone
        queryset.update(status=Article.Status.PUBLISHED, published_at=timezone.now())

    @admin.action(description="Move back to draft")
    def unpublish(self, request, queryset):
        queryset.update(status=Article.Status.DRAFT)


@admin.register(FlatPage)
class FlatPageAdmin(admin.ModelAdmin):
    list_display = ("slug", "title", "is_active", "updated_at")
    list_editable = ("is_active",)


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ("article", "name", "status", "flags", "created_at")
    list_filter = ("status",)
    actions = ["approve", "reject"]

    @admin.action(description="Approve")
    def approve(self, request, queryset):
        queryset.update(status=Comment.Status.APPROVED)

    @admin.action(description="Reject")
    def reject(self, request, queryset):
        queryset.update(status=Comment.Status.REJECTED)


@admin.register(PushDevice)
class PushDeviceAdmin(admin.ModelAdmin):
    list_display = ("token", "platform", "is_active", "created_at")
    list_filter = ("platform", "is_active")


@admin.register(PushCampaign)
class PushCampaignAdmin(admin.ModelAdmin):
    list_display = ("title", "audience", "sent", "failed", "skipped", "created_at")


class PollOptionInline(admin.TabularInline):
    model = PollOption
    extra = 2


@admin.register(Poll)
class PollAdmin(admin.ModelAdmin):
    list_display = ("question", "is_active", "created_at")
    list_editable = ("is_active",)
    inlines = [PollOptionInline]
