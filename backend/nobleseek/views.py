"""Public NobleSeek API — AllowAny, published-only, cached lists."""
import re

from django.core.cache import cache
from django.db import models, transaction
from django.db.models import Count, Q
from django.http import HttpResponse, HttpResponseBadRequest
from django.utils import timezone
from django.views.decorators.clickjacking import xframe_options_exempt
from django.views.decorators.http import require_GET
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.helpers import CustomPageNumberPagination, renderResponse

from .models import AdConfig, Article, Comment, FlatPage, NewsCategory, Poll, PublishingSettings, PushDevice
from .serializers import (AdConfigSerializer, ArticleDetailSerializer,
                          ArticleListSerializer, CommentSerializer,
                          FlatPageSerializer, NewsCategorySerializer,
                          PollResultsSerializer, PushDeviceSerializer)


def _visible_qs(content_type=Article.ContentType.NEWS):
    """Published AND already live. Editors can schedule a future
    published_at — those stay hidden until the timestamp passes."""
    return Article.objects.filter(content_type=content_type, status=Article.Status.PUBLISHED,
                                  published_at__lte=timezone.now())


class NewsCategoryListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = NewsCategorySerializer
    pagination_class = None

    def get_queryset(self):
        return NewsCategory.objects.filter(is_active=True).annotate(
            article_count=Count("articles",
                                filter=Q(articles__status=Article.Status.PUBLISHED,
                                         articles__content_type=Article.ContentType.NEWS,
                                         articles__published_at__lte=timezone.now()))).order_by("display_order", "id")

    def list(self, request, *args, **kwargs):
        data = cache.get("nobleseek:categories")
        if data is None:
            data = self.get_serializer(self.get_queryset(), many=True).data
            cache.set("nobleseek:categories", data, 600)
        return renderResponse(data=data, message="News categories")


class ArticleListView(generics.ListAPIView):
    content_type = Article.ContentType.NEWS
    permission_classes = [AllowAny]
    serializer_class = ArticleListSerializer
    pagination_class = CustomPageNumberPagination

    def get_queryset(self):
        qs = _visible_qs(self.content_type).select_related("category")
        p = self.request.query_params
        if p.get("popular") == "1":
            qs = qs.order_by("-view_count", "-published_at")
        else:
            qs = qs.order_by("-published_at", "-created_at")
        if p.get("category"):
            qs = qs.filter(category__slug=p["category"])
        if p.get("search"):
            # NOTE: tags is a JSONField — __icontains on JSONB is backend
            # fragile (can 500 on Postgres), so search text columns only.
            qs = qs.filter(Q(headline__icontains=p["search"]) |
                           Q(headline_bn__icontains=p["search"]) |
                           Q(excerpt__icontains=p["search"]))
        if p.get("featured") == "1":
            qs = qs.filter(is_featured=True)
        if p.get("breaking") == "1":
            qs = qs.filter(is_breaking=True)
        return qs


class ArticleDetailView(APIView):
    content_type = Article.ContentType.NEWS
    permission_classes = [AllowAny]

    def get(self, request, slug):
        try:
            a = _visible_qs(self.content_type).select_related("category").get(slug=slug)
        except Article.DoesNotExist:
            return Response({"message": "Article not found"}, status=404)
        # lightweight view counter (1 per 30 min per IP via cache)
        ip = request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[0].strip() \
            or request.META.get("REMOTE_ADDR", "")
        key = f"nobleseek:view:{a.pk}:{ip}"
        if cache.add(key, 1, 1800):
            Article.objects.filter(pk=a.pk).update(view_count=models.F("view_count") + 1)
            a.refresh_from_db(fields=["view_count"])
        ser = ArticleDetailSerializer(a, context={"request": request})
        return renderResponse(data=ser.data, message="Article detail")


class BlogListView(ArticleListView):
    content_type = Article.ContentType.BLOG

    def get_queryset(self):
        qs = super().get_queryset()
        topic = self.request.query_params.get('topic')
        if topic:
            from storefront.journal_models import TopicCluster
            cluster = TopicCluster.objects.filter(slug=topic, active=True).first()
            if not cluster:
                return qs.none()
            ids, frontier = [cluster.pk], [cluster.pk]
            for _ in range(4):
                frontier = list(TopicCluster.objects.filter(parent_id__in=frontier, active=True).values_list('id', flat=True))
                ids.extend(frontier)
            qs = qs.filter(journal__cluster_id__in=ids)
        intent = self.request.query_params.get('intent')
        if intent:
            qs = qs.filter(journal__intent=intent)
        return qs


class BlogDetailView(ArticleDetailView):
    content_type = Article.ContentType.BLOG


class RelatedArticlesView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, slug):
        try:
            cur = _visible_qs().select_related("category").get(slug=slug)
        except Article.DoesNotExist:
            return Response({"message": "Article not found"}, status=404)
        qs = _visible_qs().exclude(pk=cur.pk)
        if cur.category_id:
            same = list(qs.filter(category_id=cur.category_id)
                        .order_by("-published_at")[:4])
        else:
            same = []
        others = list(qs.exclude(pk__in=[x.pk for x in same])
                      .order_by("-published_at")[: max(0, 4 - len(same))])
        ser = ArticleListSerializer(same + others, many=True,
                                    context={"request": request})
        return renderResponse(data=ser.data, message="Related articles")


class LatestStripView(APIView):
    """Tiny payload for shop homepage strip (4 latest)."""
    permission_classes = [AllowAny]

    def get(self, request):
        data = cache.get("nobleseek:latest4")
        if data is None:
            qs = (_visible_qs()
                  .select_related("category").order_by("-published_at")[:4])
            data = ArticleListSerializer(qs, many=True,
                                             context={"request": request}).data
            cache.set("nobleseek:latest4", data, 300)
        return renderResponse(data=data, message="Latest news")


class NewsSitemapView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        base = PublishingSettings.current().news_site_url.rstrip("/")
        urls = [f"{base}/nobleseek",
                f"{base}/nobleseek/about",
                f"{base}/nobleseek/contact"]
        for a in _visible_qs().order_by(
                "-published_at")[:500].only("slug", "updated_at"):
            urls.append({"loc": a.get_canonical_url(base),
                         "lastmod": a.updated_at.date().isoformat()})
        return renderResponse(data={"urls": urls}, message="News sitemap")


class NewsRssView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        base = PublishingSettings.current().news_site_url.rstrip("/")
        items = ArticleDetailSerializer(
            _visible_qs()
            .select_related("category").order_by("-published_at")[:20],
            many=True, context={"request": request}).data
        return renderResponse(data={"site": base, "items": items},
                              message="News RSS")


class AdConfigPublicView(APIView):
    """Frontend reads slot ids + density flags (no secrets)."""
    permission_classes = [AllowAny]

    def get(self, request):
        cfg = AdConfig.get_solo()
        return renderResponse(data=AdConfigSerializer(cfg).data,
                              message="Ad config")


_AD_FRAME_SIZES = {
    "160x300": (160, 300),
    "160x600": (160, 600),
    "300x250": (300, 250),
    "320x50": (320, 50),
    "468x60": (468, 60),
    "728x90": (728, 90),
}
_AD_FRAME_KEY = re.compile(r"^[a-f0-9]{32}$", re.IGNORECASE)
_AD_FRAME_TEMPLATE = """<!DOCTYPE HTML>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;padding:0;width:100%;height:100%;background:transparent;overflow:hidden;display:flex;align-items:center;justify-content:center}</style>
</head>
<body>
<script>
(function () {
  var size = '__SIZE__';
  var settled = false;
  function notify(type) {
    try { window.parent.postMessage({ source: 'ns-adsterra', type: type, size: size }, '*'); } catch (e) {}
  }
  function hasCreative() { return !!document.querySelector('iframe, img, a'); }
  function check() {
    if (!settled && hasCreative()) { settled = true; notify('filled'); }
  }
  var observer = window.MutationObserver ? new MutationObserver(check) : null;
  if (observer) observer.observe(document.documentElement, { childList: true, subtree: true });
  var poll = setInterval(check, 500);
  setTimeout(function () {
    if (settled) return;
    settled = true;
    clearInterval(poll);
    if (observer) observer.disconnect();
    notify(hasCreative() ? 'filled' : 'empty');
  }, 6000);
})();
</script>
<script>atOptions={"key":"__KEY__","format":"iframe","height":__HEIGHT__,"width":__WIDTH__,"params":{}};</script>
<script src="https://www.highperformanceformat.com/__KEY__/invoke.js"></script>
</body>
</html>
"""


@require_GET
@xframe_options_exempt
def ad_frame(request):
    """Cross-origin Adsterra wrapper. The banner script needs its own real
    origin (cookies/storage), so it runs on the API host inside an iframe the
    news bundle embeds. It reports fill status back via postMessage so the
    parent can collapse empty slots instead of leaving blank boxes."""
    key = str(request.GET.get("key", "")).strip()
    size = str(request.GET.get("size", "")).strip()
    dimensions = _AD_FRAME_SIZES.get(size)
    if not _AD_FRAME_KEY.match(key) or not dimensions:
        return HttpResponseBadRequest("invalid ad frame parameters")
    width, height = dimensions
    doc = (_AD_FRAME_TEMPLATE
           .replace("__KEY__", key)
           .replace("__SIZE__", size)
           .replace("__WIDTH__", str(width))
           .replace("__HEIGHT__", str(height)))
    response = HttpResponse(doc, content_type="text/html; charset=utf-8")
    response["Cache-Control"] = "public, max-age=300"
    return response


class FlatPagePublicView(APIView):
    """Editable trust pages. Inactive/missing slug → 404 and the portal
    falls back to its built-in copy (never a blank page)."""
    permission_classes = [AllowAny]

    def get(self, request, slug):
        try:
            page = FlatPage.objects.get(slug=slug, is_active=True)
        except FlatPage.DoesNotExist:
            return Response({"message": "Page not found"}, status=404)
        return renderResponse(data=FlatPageSerializer(page).data,
                              message="Info page")


class CommentListCreateView(APIView):
    """GET ?article=<id> → approved comments only. POST creates PENDING
    (desk approves; never public on arrival — spam safety)."""
    permission_classes = [AllowAny]

    def get(self, request):
        try:
            article_id = int(request.query_params.get("article", 0))
        except (TypeError, ValueError):
            return Response({"message": "article id required"}, status=400)
        qs = Comment.objects.filter(
            article_id=article_id,
            status=Comment.Status.APPROVED).order_by("-created_at")[:100]
        return renderResponse(data=CommentSerializer(qs, many=True).data,
                              message="Comments")

    def post(self, request):
        name = str(request.data.get("name", "")).strip()[:80]
        text = str(request.data.get("text", "")).strip()[:500]
        try:
            article_id = int(request.data.get("article", 0))
        except (TypeError, ValueError):
            article_id = 0
        if len(name) < 2 or len(text) < 2:
            return Response({"message": "Name and comment required"}, status=400)
        if not _visible_qs().filter(pk=article_id).exists():
            return Response({"message": "Article not found"}, status=404)
        # Light spam guard: one comment per 30s per IP.
        ip = request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[0].strip() \
            or request.META.get("REMOTE_ADDR", "")
        key = f"nobleseek:comment:{ip}"
        if cache.get(key):
            return Response(
                {"message": "A little slower — please wait a few seconds"},
                status=429)
        cache.set(key, 1, 30)
        c = Comment.objects.create(article_id=article_id, name=name, text=text)
        return renderResponse(data=CommentSerializer(c).data,
                              message="Received — visible after review", status=201)


class CommentFlagView(APIView):
    """Reader reports a comment; moderation queue sorts by flags."""
    permission_classes = [AllowAny]

    def post(self, request, pk):
        updated = Comment.objects.filter(pk=pk).update(
            flags=models.F("flags") + 1)
        if not updated:
            return Response({"message": "Comment not found"}, status=404)
        return renderResponse(data={"id": pk}, message="Reported — thanks")


class PollListView(APIView):
    """Active polls with live aggregates (no voter identity leaks)."""
    permission_classes = [AllowAny]

    def get(self, request):
        polls = Poll.objects.filter(is_active=True).prefetch_related("options")[:5]
        data = PollResultsSerializer([p.results() for p in polls], many=True).data
        return renderResponse(data=data, message="Active polls")


class PollVoteView(APIView):
    """One vote per browser (client UUID). Repeat votes → 400, not silent."""
    permission_classes = [AllowAny]

    def post(self, request, pk):
        try:
            poll = Poll.objects.prefetch_related("options").get(
                pk=pk, is_active=True)
        except Poll.DoesNotExist:
            return Response({"message": "Poll closed"}, status=404)
        try:
            option_id = int(request.data.get("option_id", 0))
        except (TypeError, ValueError):
            option_id = 0
        session_key = str(request.data.get("session_key", ""))[:64]
        if not session_key or not poll.options.filter(pk=option_id).exists():
            return Response({"message": "Pick an option"}, status=400)
        from django.db import IntegrityError
        from .models import PollVote
        try:
            with transaction.atomic():
                PollVote.objects.create(poll=poll, option_id=option_id,
                                        session_key=session_key)
        except IntegrityError:
            return Response({"message": "Already voted"}, status=400)
        return renderResponse(data=poll.results(), message="Vote counted")


class PushSubscribeView(APIView):
    """Store/refresh a push token (app today, web tomorrow). Idempotent."""
    permission_classes = [AllowAny]

    def post(self, request):
        token = str(request.data.get("token", ""))[:255].strip()
        if not token:
            return Response({"message": "token required"}, status=400)
        platform = str(request.data.get("platform", "android"))[:16]
        topics = request.data.get("topics", [])
        if not isinstance(topics, list):
            topics = []
        PushDevice.objects.update_or_create(
            token=token,
            defaults={"platform": platform, "topics": topics[:10],
                      "is_active": True})
        return renderResponse(data={"subscribed": True},
                              message="Subscribed to breaking alerts")
