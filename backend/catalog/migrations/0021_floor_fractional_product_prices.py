"""Floor fractional product shelf prices to the lower 5 taka.

The owner confirmed the rule against live rows: 21578.5 -> 21575,
16655.1 -> 16655, 29396.2 -> 29395. Whole amounts stay untouched (2049 stays
2049), because only the paisa leftovers are wrong.

The three product-level fields are normalized here; the same rule runs in
``Products.save()`` and in ``catalog.pricing.apply_markup`` for future writes.
Variant prices are deliberately not touched: they are allowed to be manually
set to a fractional value and checkout must charge exactly what was entered
(see test_price_sync.test_manual_fractional_variant_price_is_not_rounded_at_checkout).
"""
from decimal import Decimal, ROUND_FLOOR

from django.db import migrations

PRICE_FIELDS = ("initial_selling_price", "base_price", "discount_price")
FIVE = Decimal("5")


def _floor_to_five(value):
    amount = Decimal(str(value))
    if amount == amount.to_integral_value():
        return amount
    return (amount / FIVE).to_integral_value(rounding=ROUND_FLOOR) * FIVE


def floor_prices(apps, schema_editor):
    Products = apps.get_model("catalog", "Products")
    changed = []
    for product in Products.objects.all().only("id", *PRICE_FIELDS).iterator():
        touched = False
        for field in PRICE_FIELDS:
            value = getattr(product, field)
            if value is None:
                continue
            floored = _floor_to_five(value)
            if Decimal(str(value)) != floored:
                setattr(product, field, float(floored))
                touched = True
        if touched:
            changed.append(product)
    if changed:
        Products.objects.bulk_update(changed, list(PRICE_FIELDS))


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0020_products_commission_type_products_commission_value_and_more"),
    ]

    operations = [
        migrations.RunPython(floor_prices, migrations.RunPython.noop),
    ]
