"""Strip supplier-source promo from existing product descriptions.

Scraped copy from PotakaIT/CanvasIT/Arogga carries seller advertising
("Why Buy ... from Potaka IT?", showroom CTAs, "order it from Arogga")
that rendered on Fabrything product pages. This backfill applies the same
cleaner used at the Products.save() boundary and in services_import, so
existing rows match what future imports will store. Reverse is a no-op:
the removed text was another store's advertising, not catalog data.
"""
from django.db import migrations


def clean_descriptions(apps, schema_editor):
    from catalog.description_cleaning import clean_product_description

    Products = apps.get_model("catalog", "Products")
    changed = []
    for product in Products.objects.exclude(description="").iterator(chunk_size=200):
        cleaned = clean_product_description(product.description, product.name or "")
        if cleaned != product.description:
            product.description = cleaned
            changed.append(product)
    if changed:
        Products.objects.bulk_update(changed, ["description"])


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0021_floor_fractional_product_prices"),
    ]

    operations = [
        migrations.RunPython(clean_descriptions, migrations.RunPython.noop),
    ]
