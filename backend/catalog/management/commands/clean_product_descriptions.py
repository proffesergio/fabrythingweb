"""Clean supplier-source promo out of product descriptions in-place.

Dry-run by default: `manage.py clean_product_descriptions` reports how
many rows would change and shows up to 3 before/after samples. Pass
`--apply` to write. The same cleaner runs in Products.save() and data
migration 0022; this command exists for ad-hoc databases (backup/merged
catalogs) that may not have run the migration yet.
"""
from django.core.management.base import BaseCommand

from catalog.description_cleaning import clean_product_description
from catalog.models import Products


class Command(BaseCommand):
    help = "Remove source-store promo from product descriptions (Fabrything rewrite)."

    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true", help="Write changes (default is dry-run).")

    def handle(self, *args, **options):
        apply = options["apply"]
        changed = []
        for product in Products.objects.exclude(description="").iterator(chunk_size=200):
            cleaned = clean_product_description(product.description, product.name or "")
            if cleaned != product.description:
                changed.append((product, cleaned))
        self.stdout.write(f"{len(changed)} product(s) would change" + ("" if apply else " (dry-run; pass --apply to write)"))
        for product, cleaned in changed[:3]:
            self.stdout.write(f"\n--- {product.name[:70]} BEFORE ---\n{(product.description or '')[:300]}")
            self.stdout.write(f"--- AFTER ---\n{cleaned[:300]}")
        if apply and changed:
            for product, cleaned in changed:
                product.description = cleaned
            Products.objects.bulk_update([p for p, _ in changed], ["description"])
            self.stdout.write(self.style.SUCCESS(f"Updated {len(changed)} product(s)."))
