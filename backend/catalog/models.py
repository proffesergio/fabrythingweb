from django.db import models, transaction
from django.utils.text import slugify

from accounts.models import Users
from decimal import Decimal

# Create your models here.
class Categories(models.Model):
    id=models.AutoField(primary_key=True)
    name=models.CharField(max_length=255)
    slug=models.SlugField(max_length=255,unique=True,blank=True)
    image=models.JSONField(blank=True,null=True)
    description=models.TextField()
    display_order=models.IntegerField(default=0)
    parent_id=models.ForeignKey('self',on_delete=models.CASCADE,blank=True,null=True)
    domain_user_id=models.ForeignKey(Users,on_delete=models.CASCADE,blank=True,null=True,related_name='domain_user_id_category')
    added_by_user_id=models.ForeignKey(Users,on_delete=models.CASCADE,blank=True,null=True,related_name='added_by_user_id_category')
    created_at=models.DateTimeField(auto_now_add=True)
    updated_at=models.DateTimeField(auto_now=True)

    def defaultkey():
        return "name"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


GENDER_CHOICES = [
    ('MEN', 'Men'),
    ('WOMEN', 'Women'),
    ('KIDS', 'Kids'),
    ('UNISEX', 'Unisex'),
]

SIZE_CHOICES = [
    ('XS', 'XS'),
    ('S', 'S'),
    ('M', 'M'),
    ('L', 'L'),
    ('XL', 'XL'),
    ('XXL', 'XXL'),
    ('XXXL', 'XXXL'),
    ('FREE', 'Free Size'),
]

# Medicine fields (for manual pharmacy entry -- see orders/services.py's
# place_cod_order for the requires_prescription checkout gate and
# core.models.StoreConfiguration.rx_sales_enabled for the master switch).
# All blank/optional so the ~200 pre-existing non-medicine products are
# completely unaffected.
DOSAGE_FORM_CHOICES = [
    ('TABLET', 'Tablet'),
    ('CAPSULE', 'Capsule'),
    ('SYRUP', 'Syrup'),
    ('INJECTION', 'Injection'),
    ('CREAM', 'Cream'),
    ('OINTMENT', 'Ointment'),
    ('DROPS', 'Drops'),
    ('INHALER', 'Inhaler'),
    ('OTHER', 'Other'),
]

class Products(models.Model):
    id=models.AutoField(primary_key=True)
    name=models.CharField(max_length=255,blank=True,null=True)
    slug=models.SlugField(max_length=255,unique=True,blank=True)
    image=models.JSONField(default=list,blank=True)
    description=models.TextField()
    specifications=models.JSONField(default=dict,blank=True)
    html_description=models.TextField(blank=True,default='')
    highlights=models.JSONField(default=list,blank=True)
    sku=models.CharField(max_length=255)
    initial_buying_price=models.FloatField()
    initial_selling_price=models.FloatField()
    # The supplier/source price BEFORE the platform markup (catalog/pricing.py
    # apply_markup). Selling price is always derived from this, never mutated
    # in place -- re-running an import/sync/backfill must be able to recompute
    # the same selling price every time instead of stacking the markup on top
    # of itself. Nullable because the 194 products that predate this feature
    # have none yet; `apply_pricing_markup` backfills it from today's
    # initial_selling_price (today's un-marked-up price) on first run.
    base_price=models.FloatField(blank=True,null=True)
    discount_price=models.FloatField(blank=True,null=True)
    # Per-product shipping override. NULL (the default) means "use the
    # store's flat rate" (core.models.StoreConfiguration.fixed_shipping_rate)
    # -- this must stay distinct from an explicit 0, which means this
    # specific product ships free. Order-level shipping is the max() of the
    # store's flat rate and every distinct per-product fee in the cart (see
    # core.models.StoreConfiguration.shipping_for) -- one delivery trip, and
    # the bulkiest/most expensive-to-ship item sets the cost.
    shipping_fee=models.DecimalField(
        max_digits=8, decimal_places=2, blank=True, null=True,
        help_text="Per-product shipping fee. Leave blank to use the store's "
                  "flat rate; 0 means this product ships free.",
    )
    # Explicit "free shipping promo" flag -- distinct from shipping_fee=0.
    # shipping_fee=0 is still just a candidate in shipping_for()'s max(), so
    # the flat rate floor can (and usually does) override it; free_shipping
    # actually waives this product's shipping outright. A cart made up
    # entirely of free_shipping products ships free; in a mixed cart the
    # promo items are excluded from the max() rather than the whole order
    # going free or the promo item dragging the charge down (see
    # core.models.StoreConfiguration.shipping_for). Defaults False so every
    # existing product is unaffected until an admin opts it in.
    free_shipping=models.BooleanField(
        default=False,
        help_text="Mark this product as an explicit free-shipping promo item.",
    )
    weight=models.FloatField(blank=True,null=True)
    dimensions=models.CharField(default='0x0x0',max_length=255,blank=True)
    uom=models.CharField(max_length=255,default='PCS',blank=True)
    color=models.CharField(max_length=255,blank=True,default='')
    tax_percentage=models.FloatField(default=0)
    brand=models.CharField(max_length=255,blank=True,default='')
    brand_model=models.CharField(max_length=255,blank=True,default='')
    status=models.CharField(max_length=255,choices=[('ACTIVE','ACTIVE'),('INACTIVE','INACTIVE')],default='ACTIVE')
    # Clothing-specific fields
    gender=models.CharField(max_length=10,choices=GENDER_CHOICES,default='UNISEX')
    available_sizes=models.JSONField(default=list,blank=True,help_text='List of available sizes, e.g. ["S","M","L","XL"]')
    size_chart=models.JSONField(default=dict,blank=True,help_text='Size measurements in inches, e.g. {"S":{"chest":36,"length":27},"M":{"chest":38,"length":28}}. Keys beyond chest/length (e.g. "sleeve") are fine -- the storefront renders whatever measurement keys are present, see catalog.scrape_parsers._extract_fabrilife_size_chart.')
    material=models.CharField(max_length=255,blank=True,default='',help_text='e.g. Cotton, Polyester, Silk')
    # Medicine-specific fields (manual pharmacy entry -- Arogga is being
    # dropped as an import source, but the owner wants the same richness on
    # hand-entered medicines). All optional so existing non-medicine products
    # are unaffected; blank/empty means "not a medicine" or "not specified".
    generic_name=models.CharField(max_length=255,blank=True,default='',help_text='Active ingredient, e.g. Paracetamol -- the primary search axis for medicines.')
    strength=models.CharField(max_length=100,blank=True,default='',help_text='e.g. "500 mg"')
    dosage_form=models.CharField(max_length=20,choices=DOSAGE_FORM_CHOICES,blank=True,default='',help_text='Tablet, capsule, syrup, injection, cream, etc.')
    manufacturer=models.CharField(max_length=255,blank=True,default='',help_text='Pharma company, e.g. Square Pharmaceuticals')
    pack_size=models.CharField(max_length=100,blank=True,default='',help_text='e.g. "10 x 10", "100 ml"')
    # Load-bearing, not just a label: see orders/services.py::place_cod_order,
    # which refuses to sell an Rx product while core.models.StoreConfiguration
    # .rx_sales_enabled is False (the owner has no DGDA licence yet).
    requires_prescription=models.BooleanField(default=False,help_text='Requires a prescription to purchase -- blocks checkout while StoreConfiguration.rx_sales_enabled is False.')
    # SEO
    seo_title=models.CharField(max_length=255,blank=True,default='')
    seo_description=models.TextField(blank=True,default='')
    seo_keywords=models.JSONField(default=list,blank=True)
    # Reseller source (partner stores we sync prices from)
    source_url=models.URLField(max_length=500,blank=True,default='')
    source_price=models.FloatField(blank=True,null=True)
    source_currency=models.CharField(max_length=3, default='BDT')
    price_synced_at=models.DateTimeField(blank=True,null=True)
    addition_details=models.JSONField(default=dict,blank=True)
    # Commission configuration per product
    commission_type=models.CharField(
        max_length=20, default="percentage",
        help_text="Type of commission: 'percentage', 'fixed', or 'none'"
    )
    commission_value=models.DecimalField(
        max_digits=8, decimal_places=2, blank=True, null=True,
        help_text="Commission value: percentage (e.g. 5 for 5%) or fixed BDT amount"
    )
    # Price normalization rules
    price_rounding_type=models.CharField(
        max_length=20, default="attractive",
        help_text="Rounding type: 'attractive' (5/10/100 bands) or 'nearest_10'"
    )
    # Fractional price handling: round to nearest 10 for items < 500 BDT
    fractional_rounding_enabled=models.BooleanField(
        default=True,
        help_text="When true, fractional prices like 1833.4 become 1830"
    )
    # Max commission BDT for low-priced items (< 100 BDT)
    max_low_price_commission=models.DecimalField(
        max_digits=8, decimal_places=2, blank=True, null=True,
        help_text="Maximum commission in BDT for items priced under 100 BDT. " +
                  "Set to 10 for food items from arogga."
    )
    category_id=models.ForeignKey(Categories,on_delete=models.CASCADE,blank=True,null=True,related_name='category_id_products')
    domain_user_id=models.ForeignKey(Users,on_delete=models.CASCADE,blank=True,null=True,related_name='domain_user_id_products')
    added_by_user_id=models.ForeignKey(Users,on_delete=models.CASCADE,blank=True,null=True,related_name='added_by_user_id_products')
    created_at=models.DateTimeField(auto_now_add=True)
    updated_at=models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        # Every shelf price is whole taka. The markup cap above can land on a
        # fractional target (21578.5), and imports/admin edits can carry paisa
        # straight from a supplier; floor those to the lower 5 taka, the rule
        # the owner confirmed (21578.5 -> 21575, 16655.1 -> 16655). Whole
        # amounts are untouched, so 2049 stays 2049. This is the write
        # boundary for the catalog: bulk updates are covered by the data
        # migration in catalog/migrations and by apply_markup for synced
        # prices, while variant/manual prices keep their documented exemption.
        from catalog.pricing import floor_fractional_to_five
        update_fields = kwargs.get('update_fields')
        normalized = set()
        for field in ('initial_selling_price', 'base_price', 'discount_price'):
            value = getattr(self, field)
            if value is None:
                continue
            floored = floor_fractional_to_five(value)
            if Decimal(str(value)) != floored:
                setattr(self, field, float(floored))
                normalized.add(field)
        # Strip supplier promo/attribution ("Buy it from Potaka IT", showroom
        # CTAs) and reflow scrape-wrapped lines on every write, so imports
        # and admin edits can never reintroduce source-store advertising.
        # See catalog.description_cleaning; existing rows are covered by
        # migration 0022 / the clean_product_descriptions command.
        if self.description:
            from catalog.description_cleaning import clean_product_description
            cleaned = clean_product_description(self.description, self.name or '')
            if cleaned != self.description:
                self.description = cleaned
                normalized.add('description')
        if normalized and update_fields is not None:
            kwargs['update_fields'] = set(update_fields) | normalized
        if self._state.adding:
            # Keep a normal autocommit product insert and its post_save image
            # jobs atomic, matching the shared import transaction.
            with transaction.atomic():
                super().save(*args, **kwargs)
        else:
            super().save(*args, **kwargs)

    def __str__(self):
        return self.name or f"Product #{self.id}"

    @property
    def total_stock(self):
        """Sellable units across all active variants."""
        return sum(v.stock_quantity for v in self.variants.filter(is_active=True))


class ProductVariant(models.Model):
    """
    A sellable SKU for a product (e.g. a specific size/color).

    ``stock_quantity`` is the authoritative sellable count that the COD
    checkout locks with select_for_update() and decrements atomically.
    """
    id = models.AutoField(primary_key=True)
    product = models.ForeignKey(
        Products, on_delete=models.CASCADE, related_name="variants"
    )
    sku = models.CharField(max_length=64, unique=True)
    size = models.CharField(max_length=16, blank=True, default="")
    color = models.CharField(max_length=32, blank=True, default="")
    price = models.DecimalField(
        max_digits=10, decimal_places=2,
        help_text="Selling price for this variant (overrides product price).",
    )
    discount_price = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True,
    )
    stock_quantity = models.PositiveIntegerField(default=0)
    weight_grams = models.PositiveIntegerField(default=0, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["product", "size", "color"], name="uq_variant_product_size_color"
            )
        ]
        indexes = [
            models.Index(fields=["sku"]),
            models.Index(fields=["product", "is_active"]),
        ]

    def __str__(self):
        bits = [self.product.name or f"Product #{self.product_id}"]
        if self.size:
            bits.append(self.size)
        if self.color:
            bits.append(self.color)
        return " / ".join(bits)

    @property
    def effective_price(self):
        return self.discount_price if self.discount_price is not None else self.price

    @property
    def in_stock(self):
        return self.is_active and self.stock_quantity > 0

class ProductQuestions(models.Model):
    id=models.AutoField(primary_key=True)
    question=models.TextField()
    answer=models.TextField()
    status=models.CharField(max_length=255,choices=[('ACTIVE','ACTIVE'),('INACTIVE','INACTIVE')],default='ACTIVE')
    product_id=models.ForeignKey(Products,on_delete=models.CASCADE,blank=True,null=True,related_name='product_id_questions')
    domain_user_id=models.ForeignKey(Users,on_delete=models.CASCADE,blank=True,null=True,related_name='domain_user_id_questions')
    question_user_id=models.ForeignKey(Users,on_delete=models.CASCADE,blank=True,null=True,related_name='questions_by_user_id_questions')
    answer_user_id=models.ForeignKey(Users,on_delete=models.CASCADE,blank=True,null=True,related_name='answer_by_user_id_questions')
    created_at=models.DateTimeField(auto_now_add=True)
    updated_at=models.DateTimeField(auto_now=True)

class ProductReviews(models.Model):
    id=models.AutoField(primary_key=True)
    review_images=models.JSONField()
    rating=models.FloatField()
    reviews=models.TextField()
    status=models.CharField(max_length=255,choices=[('ACTIVE','ACTIVE'),('INACTIVE','INACTIVE')],default='ACTIVE')
    product_id=models.ForeignKey(Products,on_delete=models.CASCADE,blank=True,null=True,related_name='product_id_reviews')
    domain_user_id=models.ForeignKey(Users,on_delete=models.CASCADE,blank=True,null=True,related_name='domain_user_id_reviews')
    review_user_id=models.ForeignKey(Users,on_delete=models.CASCADE,blank=True,null=True,related_name='added_by_user_id_reviews')
    created_at=models.DateTimeField(auto_now_add=True)


# Adapter keys are code, not admin-editable strings -- a new adapter needs a
# parser function written and registered in catalog.services_scrape_import
# (ADAPTER_REGISTRY) either way, so a source with no working adapter simply
# carries a blank adapter_key and must stay is_enabled=False (enforced in
# ImportSource.clean(), not just convention -- see the 0007 data migration's
# arogga row for the disabled-with-reason shape this is meant to support).
ADAPTER_CHOICES = [
    ('opencart', 'OpenCart (potakait/canvasit)'),
    ('fabrilife', 'Fabrilife (Algolia)'),
    ('rokomari', 'Rokomari.com'),
    ('arogga', 'Arogga.com (schema.org JSON-LD)'),
    ('', 'No adapter yet'),
]


class ImportSource(models.Model):
    """A reference site the admin can import products from. Replaces the
    hardcoded SOURCES/OPENCART_CATEGORY_PATHS/FABRILIFE_CATEGORY_PATHS dicts
    that used to live in catalog.services_scrape_import and were mirrored
    again in frontend/.../ImportProducts.js's FALLBACK_CATEGORIES -- the two
    copies could silently drift. This is now the single source of truth;
    services_scrape_import reads it at request time instead of importing a
    module constant.
    """
    id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=255, help_text="Display name, e.g. Potakait.com")
    slug = models.SlugField(max_length=64, unique=True, help_text="Stable key used in the API/URLs, e.g. potakait")
    base_url = models.URLField(max_length=500, blank=True, default='')
    adapter_key = models.CharField(
        max_length=32, choices=ADAPTER_CHOICES, blank=True, default='',
        help_text="Which parser handles this source. Blank means no adapter exists yet -- "
                  "such a source must stay disabled.",
    )
    supports_search = models.BooleanField(
        default=False,
        help_text="Whether this source has a reachable free-text search endpoint "
                  "(distinct from category browsing, which every enabled source supports).",
    )
    is_enabled = models.BooleanField(
        default=False,
        help_text="A disabled source is rejected by the import API with a clear message, "
                  "not silently skipped.",
    )
    # True ONLY for reseller-permission partners (potakait, canvasit): this
    # flags imports from this source to set Products.source_url, which is
    # what catalog.services_price_sync.sync_source_prices re-prices later.
    # Fabrilife is not a partner and must stay False -- enrolling it would
    # make sync_source_prices start re-pricing products we have no
    # reseller agreement to re-price. This distinction is load-bearing;
    # see catalog.services_import.seed_product_entry and CLAUDE.md's "Store
    # catalog seeding" note.
    sets_source_url = models.BooleanField(
        default=False,
        help_text="Set Products.source_url on import from this source (partner stores only "
                  "-- this is what the price-sync job re-prices).",
    )
    notes = models.TextField(blank=True, default='')
    last_synced_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return self.name

    def clean(self):
        from django.core.exceptions import ValidationError
        if self.is_enabled and not self.adapter_key:
            raise ValidationError(
                {'is_enabled': 'A source with no adapter_key cannot be enabled -- '
                               'there is no parser to run it through.'})


class ImportSourceCategory(models.Model):
    """One row per source category path -> our taxonomy category slug.
    Several source paths may map to the same our_category_slug (e.g.
    potakait's `earbuds` and `headphones` both -> `gadgets-earbuds`) -- that
    is intended, not a duplicate to dedupe.

    our_category_slug is stored as a plain slug rather than a FK to
    Categories: the target category is resolved by slug at import time the
    same way AdminImportProductsView already resolves an admin-supplied
    category_id/slug, and a mapping should be safe to seed even for a
    taxonomy slug that doesn't exist yet (a not-yet-created category is a
    config error to fix in the mapping, not a reason the migration should
    fail).
    """
    id = models.AutoField(primary_key=True)
    source = models.ForeignKey(ImportSource, on_delete=models.CASCADE, related_name='categories')
    source_path = models.CharField(max_length=255, help_text="Path/slug on the source site, e.g. 'laptops'")
    label = models.CharField(max_length=255, blank=True, default='', help_text="Display label, e.g. 'Laptops'")
    our_category_slug = models.SlugField(max_length=255, help_text="Target taxonomy slug, e.g. 'computers-laptops'")
    display_order = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['source_id', 'display_order', 'id']
        constraints = [
            models.UniqueConstraint(fields=['source', 'source_path'], name='uq_import_source_category_path'),
        ]

    def __str__(self):
        return f"{self.source.slug}:{self.source_path} -> {self.our_category_slug}"


class ImportRun(models.Model):
    """History of one admin-triggered import batch against an ImportSource.
    A silent import is untrustworthy -- this is what lets the owner see what
    happened on past syncs (POST /api/products/admin/import/) instead of only
    the response of the request that triggered it.
    """
    STATUS_RUNNING = 'RUNNING'
    STATUS_COMPLETED = 'COMPLETED'
    STATUS_FAILED = 'FAILED'
    STATUS_CHOICES = [
        (STATUS_RUNNING, 'Running'),
        (STATUS_COMPLETED, 'Completed'),
        (STATUS_FAILED, 'Failed'),
    ]

    id = models.AutoField(primary_key=True)
    source = models.ForeignKey(ImportSource, on_delete=models.CASCADE, related_name='runs')
    triggered_by_user_id = models.ForeignKey(
        Users, on_delete=models.SET_NULL, blank=True, null=True, related_name='triggered_import_runs')
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=STATUS_RUNNING)
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(blank=True, null=True)
    found_count = models.IntegerField(default=0, help_text="How many source_urls were requested for this run.")
    imported_count = models.IntegerField(default=0)
    skipped_count = models.IntegerField(default=0)
    failed_count = models.IntegerField(default=0)
    error_summary = models.TextField(blank=True, default='', help_text="Set when the whole run failed outright "
                                     "(e.g. a listing fetch error), not for individual per-item failures -- "
                                     "those are already counted in failed_count.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-started_at']

    def __str__(self):
        return f"{self.source.slug} run #{self.id} ({self.status})"

    def mark_finished(self, *, imported=0, skipped=0, failed=0, status=STATUS_COMPLETED, error_summary=''):
        from django.utils import timezone
        self.imported_count = imported
        self.skipped_count = skipped
        self.failed_count = failed
        self.status = status
        self.error_summary = error_summary
        self.finished_at = timezone.now()
        self.save(update_fields=[
            'imported_count', 'skipped_count', 'failed_count', 'status',
            'error_summary', 'finished_at', 'updated_at',
        ])


class SyncJob(models.Model):
    """Persistent schedule; a single pending run is claimed by a worker."""
    MODE_IMPORT = 'IMPORT'
    MODE_PRICE = 'PRICE'
    MODE_MERCHANT = 'MERCHANT'
    MODE_ANALYTICS = 'ANALYTICS'
    MODE_SEARCH_CONSOLE = 'SEARCH_CONSOLE'
    source = models.ForeignKey(ImportSource, on_delete=models.CASCADE, related_name='sync_jobs', blank=True, null=True)
    mode = models.CharField(max_length=16, choices=[(MODE_IMPORT, 'Import'), (MODE_PRICE, 'Price'),
                                                    (MODE_MERCHANT, 'Merchant'), (MODE_ANALYTICS, 'Analytics'),
                                                    (MODE_SEARCH_CONSOLE, 'Search Console')])
    category_path = models.CharField(max_length=255, blank=True, default='')
    target_category = models.ForeignKey(Categories, on_delete=models.PROTECT, blank=True, null=True)
    interval_minutes = models.PositiveIntegerField(default=1440)
    batch_limit = models.PositiveSmallIntegerField(default=12)
    pricing_policy = models.JSONField(default=dict, blank=True)
    cursor = models.PositiveIntegerField(default=0)
    is_paused = models.BooleanField(default=True)
    next_run_at = models.DateTimeField(blank=True, null=True)
    created_by = models.ForeignKey(Users, on_delete=models.SET_NULL, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [models.Index(fields=['is_paused', 'next_run_at'])]


class SyncRun(models.Model):
    STATUS_QUEUED = 'QUEUED'
    STATUS_RUNNING = 'RUNNING'
    STATUS_COMPLETED = 'COMPLETED'
    STATUS_PARTIAL = 'PARTIAL'
    STATUS_FAILED = 'FAILED'
    job = models.ForeignKey(SyncJob, on_delete=models.CASCADE, related_name='runs')
    status = models.CharField(max_length=12, default=STATUS_QUEUED)
    attempt = models.PositiveSmallIntegerField(default=0)
    scheduled_at = models.DateTimeField()
    available_at = models.DateTimeField()
    lease_until = models.DateTimeField(blank=True, null=True)
    lease_token = models.UUIDField(blank=True, null=True)
    started_at = models.DateTimeField(blank=True, null=True)
    finished_at = models.DateTimeField(blank=True, null=True)
    found_count = models.PositiveIntegerField(default=0)
    updated_count = models.PositiveIntegerField(default=0)
    skipped_count = models.PositiveIntegerField(default=0)
    failed_count = models.PositiveIntegerField(default=0)
    error_summary = models.TextField(blank=True, default='')
    result = models.JSONField(default=dict, blank=True)
    triggered_by = models.ForeignKey(Users, on_delete=models.SET_NULL, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [models.UniqueConstraint(fields=['job', 'scheduled_at'], name='uq_sync_job_slot')]
        indexes = [models.Index(fields=['status', 'available_at'])]


class ProductExternalIdentity(models.Model):
    product = models.ForeignKey(Products, on_delete=models.CASCADE, related_name='external_identities')
    provider = models.CharField(max_length=24)
    external_name = models.CharField(max_length=500)
    submitted_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['product', 'provider'], name='uq_product_provider_identity')]
