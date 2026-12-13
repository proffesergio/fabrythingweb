from django.contrib import admin

from .models import Cart, CartItem, AmazonPick
from .journal_models import TopicCluster, JournalArticle


@admin.register(AmazonPick)
class AmazonPickAdmin(admin.ModelAdmin):
    list_display = ("title", "asin", "brand", "price", "rating", "is_active", "display_order")
    list_filter = ("is_active", "brand")
    search_fields = ("title", "asin", "brand", "category")
    prepopulated_fields = {"slug": ("title",)}
    readonly_fields = ("last_fetched_at", "created_at", "updated_at")


@admin.register(TopicCluster)
class TopicClusterAdmin(admin.ModelAdmin):
    list_display = ('name', 'level', 'parent', 'active')
    list_filter = ('level', 'active')
    prepopulated_fields = {'slug': ('name',)}


@admin.register(JournalArticle)
class JournalArticleAdmin(admin.ModelAdmin):
    list_display = ('article', 'cluster', 'intent', 'created_at')
    readonly_fields = ('source_key', 'payload_hash', 'created_at', 'blocks', 'products', 'sources', 'editorial')


class CartItemInline(admin.TabularInline):
    model = CartItem
    extra = 0


@admin.register(Cart)
class CartAdmin(admin.ModelAdmin):
    list_display = ("user", "updated_at")
    inlines = [CartItemInline]
