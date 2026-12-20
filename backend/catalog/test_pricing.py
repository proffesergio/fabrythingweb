"""The platform markup rule: max(floor, base_price * percentage%), the same
shape as food.pricing.commission_for -- see catalog/pricing.py."""
from decimal import Decimal

from django.test import SimpleTestCase, TestCase

from core.models import StoreConfiguration
from accounts.models import Users
from catalog.models import Categories, ProductVariant, Products
from catalog.pricing import (
    apply_markup, apply_markup_with_commission, attractive_price,
    floor_fractional_to_five, markup_for, quote_supplier_price,
)


class AttractivePriceTests(SimpleTestCase):
    def test_examples_boundaries_and_half_up_ties(self):
        for raw, expected in [
            ('26', 25), ('69', 70), ('800', 799), ('273', 270),
            ('2137', 2099), ('22.5', 25), ('65', 70), ('850', 899),
            ('49.99', 50), ('50', 50), ('499.99', 500), ('500', 499),
            ('849.999', 799), ('0.01', 5), ('0', 0),
        ]:
            with self.subTest(raw=raw):
                result = attractive_price(raw)
                self.assertIsInstance(result, Decimal)
                self.assertEqual(result, Decimal(expected))

    def test_missing_invalid_and_nonfinite_prices(self):
        self.assertIsNone(attractive_price(None))
        for raw in ['-1', 'NaN', 'Infinity', '-Infinity', 'bad']:
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                attractive_price(raw)

    def test_foreign_currency_keeps_cents(self):
        for currency in ['USD', 'EUR', 'GBP']:
            with self.subTest(currency=currency):
                self.assertEqual(attractive_price('2137.45', currency=currency), Decimal('2137.45'))

    def test_explicit_revenue_minimum_moves_up_to_attractive_price(self):
        for minimum, expected in [('48', 50), ('66', 70), ('500', 599), ('1420.46', 1499)]:
            with self.subTest(minimum=minimum):
                self.assertEqual(attractive_price(minimum, minimum=Decimal(minimum)), Decimal(expected))


class MarkupRuleTests(TestCase):
    """Defaults: floor=50, percentage=3% (StoreConfiguration.get_solo())."""

    def test_the_floor_carries_a_cheap_item(self):
        # 3% of 99 is ~2.97 -- far below a floor worth having. The floor
        # must win here or a 99 BDT item earns the platform almost nothing.
        self.assertEqual(markup_for(Decimal("99")), Decimal("50.00"))
        self.assertEqual(apply_markup(Decimal("99")), 149)

    def test_the_percentage_takes_over_on_an_expensive_item(self):
        # 3% of 989,900 is 29,697 -- far above the floor.
        self.assertEqual(markup_for(Decimal("989900")), Decimal("29697.00"))
        self.assertEqual(apply_markup(Decimal("989900")), 1019597)

    def test_the_median_product_earns_the_documented_margin(self):
        # The report's worked example: 3% of 3,200 is 96, comfortably above
        # the 50 BDT floor.
        self.assertEqual(markup_for(Decimal("3200")), Decimal("96.00"))
        self.assertEqual(apply_markup(Decimal("3200")), 3296)

    def test_a_none_base_price_has_no_markup(self):
        self.assertIsNone(markup_for(None))
        self.assertIsNone(apply_markup(None))

    def test_custom_floor_and_percentage_override_the_config(self):
        self.assertEqual(apply_markup(Decimal("1000"), floor=Decimal("10"), percentage=Decimal("50")),
                        1499)

    def test_rounding_is_applied_after_markup(self):
        self.assertEqual(apply_markup('750', floor='50', percentage='0'), Decimal('800'))
        self.assertIsInstance(apply_markup('750'), Decimal)

    def test_configured_floor_survives_attractive_rounding(self):
        for cost in ('449', '450', '750', '1290', '1349', '1350'):
            with self.subTest(cost=cost):
                selling = apply_markup(cost)
                self.assertLessEqual(selling, Decimal(cost) + markup_for(cost))
                self.assertGreaterEqual(selling - Decimal(cost), Decimal('50'))
        self.assertEqual(apply_markup('1290'), Decimal('1340'))
        self.assertEqual(quote_supplier_price('1290', {})['selling_price'], Decimal('1340'))

    def test_foreign_store_currency_preserves_fractional_markup(self):
        cfg = StoreConfiguration.get_solo()
        cfg.currency = 'USD'
        self.assertEqual(apply_markup('26.25', floor='0', percentage='3', config=cfg), Decimal('27.04'))

    def test_supplier_quotes_are_decimal_and_round_converted_bdt(self):
        from django.utils import timezone
        quote = quote_supplier_price('10', {
            'source_currency': 'USD', 'fx_rate_to_bdt': '120',
            'fx_rate_observed_at': timezone.now().isoformat(),
            'fee_percent': '2', 'target_margin_percent': '10',
            'shipping_base_bdt': '50',
        })
        self.assertIsInstance(quote['base_price'], Decimal)
        self.assertIsInstance(quote['selling_price'], Decimal)
        self.assertEqual(quote['selling_price'], Decimal('1499'))
        self.assertGreaterEqual(quote['selling_price'] * Decimal('.88') -
                                quote['base_price'] - quote['shipping_cost'], Decimal('50'))

    def test_applying_markup_twice_to_the_same_base_is_idempotent(self):
        # The whole point: calling apply_markup repeatedly on the SAME
        # base_price must always return the same number.
        first = apply_markup(Decimal("3200"))
        second = apply_markup(Decimal("3200"))
        self.assertEqual(first, second)

    def test_applying_markup_to_an_already_marked_up_price_would_double_it(self):
        # This is the failure mode the whole design guards against: proof
        # that apply_markup must only ever be called on base_price, never on
        # a selling price that already has a markup baked in.
        base = Decimal("3200")
        once = apply_markup(base)
        twice = apply_markup(Decimal(str(once)))
        self.assertNotEqual(once, twice)
        self.assertGreater(twice, once)


class MarkupConfigTests(TestCase):
    """The singleton config lives on StoreConfiguration (core.models) --
    picked over a new model because platform markup is a store-wide setting
    like the fixed shipping rate, not a per-order snapshot the way
    food.models.DeliveryPricing is."""

    def test_defaults(self):
        cfg = StoreConfiguration.get_solo()
        self.assertEqual(cfg.markup_percentage, Decimal("3.00"))
        self.assertEqual(cfg.markup_floor, Decimal("50.00"))

    def test_a_custom_config_is_honoured(self):
        cfg = StoreConfiguration.get_solo()
        cfg.markup_percentage = Decimal("10.00")
        cfg.markup_floor = Decimal("20.00")
        cfg.save()
        self.assertEqual(apply_markup(Decimal("1000"), config=cfg), 1099)

    def test_negative_percentage_is_clamped_to_zero(self):
        cfg = StoreConfiguration.get_solo()
        cfg.markup_percentage = Decimal("-5.00")
        cfg.save()
        cfg.refresh_from_db()
        self.assertEqual(cfg.markup_percentage, Decimal("0.00"))

    def test_a_mistyped_over_100_percent_is_clamped(self):
        # A mis-typed 500% must not silently 6x every price on the site.
        cfg = StoreConfiguration.get_solo()
        cfg.markup_percentage = Decimal("500.00")
        cfg.save()
        cfg.refresh_from_db()
        self.assertEqual(cfg.markup_percentage, Decimal("100.00"))

    def test_a_negative_floor_is_clamped_to_zero(self):
        cfg = StoreConfiguration.get_solo()
        cfg.markup_floor = Decimal("-10.00")
        cfg.save()
        cfg.refresh_from_db()
        self.assertEqual(cfg.markup_floor, Decimal("0.00"))


class FloorFractionalPriceTests(SimpleTestCase):
    """Owner-confirmed rule: a fractional BDT price floors to the lower 5.

    Whole amounts are untouched, so this only cleans up the values that the
    markup cap used to pass through raw (21578.5) and supplier imports that
    carry paisa.
    """

    def test_confirmed_examples(self):
        for raw, expected in [
            ('21578.5', '21575'),
            ('16655.1', '16655'),
            ('29396.2', '29395'),
            ('2049', '2049'),
            ('0', '0'),
            (None, None),
        ]:
            with self.subTest(raw=raw):
                self.assertEqual(floor_fractional_to_five(raw), None if expected is None else Decimal(expected))

    def test_rejects_invalid_values(self):
        for raw in ['NaN', 'Infinity', 'bad']:
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                floor_fractional_to_five(raw)


class MarkupCapFloorTests(TestCase):
    """The min(attractive, target) cap is exactly where 21578.5 leaked out."""

    def test_apply_markup_floors_a_fractional_cap(self):
        # 20950 + 3% = 21578.5; attractive rounding would charge 21599, so the
        # cap keeps the exact target and the shelf price floors to 21575.
        self.assertEqual(apply_markup(Decimal('20950')), Decimal('21575'))

    def test_apply_markup_with_commission_floors_the_same_cap(self):
        self.assertEqual(
            apply_markup_with_commission(
                Decimal('20950'), commission_type='none'),
            Decimal('21575'),
        )

    def test_foreign_currency_keeps_the_cents(self):
        self.assertEqual(
            apply_markup(Decimal('20950'), currency='USD'),
            Decimal('21578.50'),
        )


class ProductPriceNormalizationTests(TestCase):
    def setUp(self):
        self.owner = Users.objects.create_user(
            username='pricing-owner', email='pricing@example.com',
            password='x', role='Super Admin', country='Bangladesh')
        self.category = Categories.objects.create(
            name='Pricing', slug='pricing-tests', description='')

    def _product(self, **overrides):
        values = {
            'name': 'Pricing Product', 'sku': 'PRICE-1', 'description': '',
            'category_id': self.category,
            'initial_buying_price': 1,
            'initial_selling_price': 21578.5,
            'base_price': 16655.1,
            'discount_price': 29396.2,
            'domain_user_id': self.owner,
            'added_by_user_id': self.owner,
        }
        values.update(overrides)
        return Products.objects.create(**values)

    def test_save_floors_product_level_prices(self):
        product = self._product()
        product.refresh_from_db()
        self.assertEqual(Decimal(str(product.initial_selling_price)), Decimal('21575'))
        self.assertEqual(Decimal(str(product.base_price)), Decimal('16655'))
        self.assertEqual(Decimal(str(product.discount_price)), Decimal('29395'))

    def test_update_fields_still_normalizes(self):
        product = self._product()
        product.initial_selling_price = 29396.2
        product.save(update_fields=['initial_selling_price'])
        product.refresh_from_db()
        self.assertEqual(Decimal(str(product.initial_selling_price)), Decimal('29395'))

    def test_whole_prices_are_untouched(self):
        product = self._product(
            initial_selling_price=2049, base_price=1000, discount_price=1499)
        product.refresh_from_db()
        self.assertEqual(product.initial_selling_price, 2049)
        self.assertEqual(product.base_price, 1000)
        self.assertEqual(product.discount_price, 1499)

    def test_manual_variant_fractional_price_is_not_normalized(self):
        product = self._product()
        variant = ProductVariant.objects.create(
            product=product, sku='PRICE-1-M', price=Decimal('273.45'),
            discount_price=Decimal('269.25'), stock_quantity=5)
        variant.refresh_from_db()
        self.assertEqual(variant.price, Decimal('273.45'))
        self.assertEqual(variant.discount_price, Decimal('269.25'))

