from urllib.parse import quote
from urllib.parse import urlsplit
from xml.etree.ElementTree import Element, SubElement, tostring

from django.http import HttpResponse
from django.utils import timezone
from catalog.models import Products
from nobleseek.models import Article, PublishingSettings
from storefront.models import AmazonPick


def sitemap(request):
    """Current public URLs; newly published products need no frontend rebuild."""
    root = Element('urlset', xmlns='http://www.sitemaps.org/schemas/sitemap/0.9')
    paths = ['/', '/shop', '/deals', '/amazon', '/custom-printing', '/food',
             '/food/restaurants', '/food/partner', '/about', '/privacy',
             '/terms', '/shipping', '/blog', '/contact', '/disclosure']
    from .journal_views import public_topics
    paths.extend('/blog/topic/' + t.slug for t in public_topics())
    paths.extend('/amazon/' + quote(slug, safe='') for slug in
                 AmazonPick.objects.filter(is_active=True).exclude(slug='').values_list('slug', flat=True))
    paths.extend('/product/' + quote(slug, safe='') for slug in
                 Products.objects.filter(status='ACTIVE').exclude(slug='').values_list('slug', flat=True))
    for path in paths:
        SubElement(SubElement(root, 'url'), 'loc').text = 'https://www.fabrything.com' + path
    news_base = PublishingSettings.current().news_site_url.rstrip('/')
    for path in ('/nobleseek', '/nobleseek/about', '/nobleseek/contact',
                 '/nobleseek/privacy', '/nobleseek/disclaimer', '/nobleseek/ethics'):
        if urlsplit(news_base).hostname == 'www.fabrything.com':
            SubElement(SubElement(root, 'url'), 'loc').text = news_base + path
    for article in Article.objects.filter(status=Article.Status.PUBLISHED,
                                           published_at__lte=timezone.now()).only('slug', 'content_type', 'updated_at'):
        canonical = article.get_canonical_url(news_base)
        if urlsplit(canonical).hostname != 'www.fabrything.com':
            continue  # NobleSeek has its own sitemap on its canonical host.
        item = SubElement(root, 'url')
        SubElement(item, 'loc').text = canonical
        SubElement(item, 'lastmod').text = article.updated_at.date().isoformat()
    response = HttpResponse(tostring(root, encoding='utf-8', xml_declaration=True), content_type='application/xml')
    response['Cache-Control'] = 'public, max-age=0, s-maxage=3600, stale-while-revalidate=3600'
    return response
