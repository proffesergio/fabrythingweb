"""Platform-revenue markup on product prices -- the single definition of what
a customer pays on top of a product's supplier/source price.

One rule lives here and nowhere else, the same shape as the commission rule
in ``food/pricing.py``:

    markup       = max(markup_floor, base_price * markup_percentage / 100)
    selling_price = attractive_price(base_price + markup)

The confirmed attractive-price bands are applied once after markup. The
configured absolute floor survives rounding; explicit supplier policies also
protect fees, shipping, and target margin. Existing manual
prices and order snapshots are never rounded on read or at checkout.

A flat percentage loses money on a cheap item (3% of a 99 BDT item is under
3 taka) and a flat floor gives up all upside on an expensive one (a flat 100
BDT is 0.01% margin on a 989,900 BDT laptop) -- the live catalog runs both
ends of that range, so neither alone works. ``max()`` gets both: a guaranteed
minimum margin on cheap items that scales on expensive ones.

Configuration (``markup_percentage``, ``markup_floor``) lives on
``core.models.StoreConfiguration`` (the ``get_solo()`` singleton, admin
editable, no redeploy needed) rather than an env var or a hardcoded constant --
same reasoning as ``food.models.DeliveryPricing``.

**Idempotency is the whole point of this module.** Every caller must derive
the selling price from a stored, never-mutated ``Products.base_price`` --
never from the current ``initial_selling_price``. Calling ``apply_markup``
again on an already-marked-up selling price would stack a second markup on
top of the first; calling it on ``base_price`` again always reproduces the
exact same number. See ``catalog/management/commands/apply_pricing_markup.py``
and ``catalog/services_price_sync.py`` for the two places that matters most.
"""
from decimal import Decimal, ROUND_HALF_UP, ROUND_CEILING, ROUND_FLOOR, InvalidOperation

from core.models import StoreConfiguration
from django.utils import timezone
from datetime import datetime

CENTS = Decimal("0.01")


def floor_fractional_to_five(value):
    """Lower a fractional BDT amount to the nearest 5 taka below it.

    Whole amounts pass through untouched, so 2049 stays 2049 and the rule
    only cleans up values that were never meant to carry paisa:
    16655.1 -> 16655, 29396.2 -> 29395, 21578.5 -> 21575.

    This exists because ``apply_markup`` caps the attractive price at the
    exact marked-up target (``min(rounded, target)``) to avoid overcharging;
    when the attractive price is higher than the target the cap used to
    return the raw fractional target. Every displayed price must be a whole
    taka amount, and the owner confirmed "floor to the lower 5" as the rule.
    """
    if value is None:
        return None
    try:
        amount = Decimal(str(value))
        if not amount.is_finite():
            raise ValueError('Price must be finite.')
    except (InvalidOperation, TypeError) as exc:
        raise ValueError('Price must be a valid decimal amount.') from exc
    if amount == amount.to_integral_value():
        return amount
    return (amount / Decimal("5")).to_integral_value(rounding=ROUND_FLOOR) * Decimal("5")


def attractive_price(value, *, currency="BDT", minimum=None):
    """Round a computed BDT selling price, using Decimal and half-up ties.

    Confirmed policy: choose the band BEFORE rounding:
    below 50 -> nearest 5; below 500 -> nearest 10; otherwise nearest 100
    minus 1. Positive prices have a minimum of 5, so rounding cannot make
    a product free. Zero and None survive. Other currencies retain cents.
    Only computed prices use this helper; manual and historical prices do
    not. An explicit supplier revenue minimum advances to the next attractive
    price when nearest rounding would breach the fee/shipping/margin promise.
    """
    if value is None:
        return None
    try:
        amount = Decimal(str(value))
        if not amount.is_finite() or amount < 0:
            raise ValueError('Price must be finite and non-negative.')
    except (InvalidOperation, TypeError) as exc:
        raise ValueError('Price must be a valid decimal amount.') from exc
    if currency != "BDT":
        return _q(amount)
    if not amount:
        return Decimal("0")
    step = Decimal("5") if amount < 50 else Decimal("10") if amount < 500 else Decimal("100")
    ending = Decimal("1") if amount >= 500 else Decimal("0")
    rounded = max(step, (amount / step).quantize(Decimal("1"), rounding=ROUND_HALF_UP) * step - ending)
    if minimum is not None and rounded < minimum:
        # Re-select the band at the minimum: crossing 50/500 must not leave
        # a result on the previous band's grid.
        minimum = Decimal(str(minimum))
        step = Decimal("5") if minimum < 50 else Decimal("10") if minimum < 500 else Decimal("100")
        ending = Decimal("1") if minimum >= 500 else Decimal("0")
        rounded = ((minimum + ending) / step).quantize(Decimal("1"), rounding=ROUND_CEILING) * step - ending
    return rounded


def _q(value):
    try:
        amount = Decimal(str(value))
        if not amount.is_finite() or amount < 0:
            raise ValueError('Price must be finite and non-negative.')
        return amount.quantize(CENTS, rounding=ROUND_HALF_UP)
    except (InvalidOperation, TypeError) as exc:
        raise ValueError('Price must be a valid decimal amount.') from exc


def markup_for(base_price, *, floor=None, percentage=None, config=None):
    """The markup (in taka) on one product's base (pre-markup) price.

    ``max(floor, base_price * percentage%)`` -- mirrors
    ``food.pricing.commission_for``. Returns ``None`` for a ``None``
    base_price (nothing to mark up), so callers can pass a possibly-absent
    discount straight through without a separate null check.
    """
    if base_price is None:
        return None
    cfg = config or StoreConfiguration.get_solo()
    base = Decimal(str(base_price))
    floor_v = Decimal(str(floor if floor is not None else cfg.markup_floor))
    pct = Decimal(str(percentage if percentage is not None else cfg.markup_percentage))
    if not base.is_finite() or base <= 0 or not floor_v.is_finite() or floor_v < 0 or not pct.is_finite() or pct < 0:
        raise ValueError('Price and markup configuration must be finite and non-negative.')
    by_percentage = _q(base * pct / Decimal("100"))
    return max(_q(floor_v), by_percentage)


def apply_markup(base_price, *, floor=None, percentage=None, config=None, currency=None):
    """The selling price for one base (pre-markup) price: ``base_price +
    markup_for(base_price)``.

    This is the ONLY function that should ever compute a selling price from a
    base price. Every path that sets a marked-up price -- product import,
    ``seed_store_catalog``, ``sync_source_prices``, the retroactive
    ``apply_pricing_markup`` backfill -- must call this on ``base_price``,
    never on the current ``initial_selling_price``, or the markup stacks on
    every re-run.

    Returns ``None`` for an absent base and Decimal otherwise. BDT prices
    receive attractive rounding AFTER markup; other store currencies retain
    cents. Legacy product FloatFields convert only when storing the value.
    """
    if base_price is None:
        return None
    cfg = config or StoreConfiguration.get_solo()
    base = Decimal(str(base_price))
    markup = markup_for(base_price, floor=floor, percentage=percentage, config=cfg)
    selected_currency = currency if currency is not None else cfg.currency
    # Nearest attractive rounding can erase a small markup entirely (1290 +
    # the default 50 used to become 1299). Keep the configured cash floor even
    # when the percentage target rounds down. This is product revenue only;
    # delivery fees are calculated separately and never counted here.
    minimum = base + Decimal(str(floor if floor is not None else cfg.markup_floor))
    target = _q(base + markup)
    rounded = attractive_price(target, currency=selected_currency,
                               minimum=minimum if selected_currency == 'BDT' else None)
    # Cosmetic rounding must never charge more than the configured markup.
    # In particular, 1290 + 50 stays 1340 instead of jumping to 1399. The cap
    # can land on a fractional target (21578.5); BDT shelf prices are whole
    # taka, so floor that fraction to the lower 5 (21575) instead of showing
    # paisa on the storefront or invoice.
    result = min(rounded, target)
    if selected_currency == 'BDT':
        result = floor_fractional_to_five(result)
    return result


def quote_supplier_price(source_price, policy, *, weight_grams=None):
    """Convert supplier cost to BDT and enforce shipping, fees, and margin."""
    if not policy:
        selling = apply_markup(source_price, currency='BDT')
        if _q(selling) > Decimal('99999999.99'):
            raise ValueError('Selling price exceeds the variant field limit.')
        return {'base_price': _q(source_price),
                'selling_price': selling, 'shipping_fee': None}
    currency = policy.get('source_currency', 'BDT')
    if not isinstance(currency, str) or len(currency) != 3 or not currency.isalpha() or not currency.isupper():
        raise ValueError('source_currency must be a three-letter uppercase code.')
    amount = _q(source_price)
    if amount <= 0:
        raise ValueError('Supplier price must be positive.')
    rate = Decimal('1')
    if currency != 'BDT':
        try:
            rate = Decimal(str(policy['fx_rate_to_bdt']))
            observed = datetime.fromisoformat(policy['fx_rate_observed_at'].replace('Z', '+00:00'))
            max_age = int(policy.get('fx_max_age_hours', 24))
        except (KeyError, TypeError, ValueError, InvalidOperation) as exc:
            raise ValueError('A dated FX rate is required for foreign currency.') from exc
        if observed.tzinfo is None:
            raise ValueError('FX rate timestamp must include a timezone.')
        age = timezone.now() - observed
        if not 1 <= max_age <= 168 or age.total_seconds() < 0 or age.total_seconds() > max_age * 3600:
            raise ValueError('FX rate is stale, future-dated, or missing a timezone.')
        if not rate.is_finite() or rate <= 0:
            raise ValueError('FX rate must be positive and finite.')
    def percent(key):
        try:
            value = Decimal(str(policy.get(key, 0)))
        except (InvalidOperation, TypeError) as exc:
            raise ValueError(f'{key} must be a valid percentage.') from exc
        if not value.is_finite() or value < 0 or value >= 100:
            raise ValueError(f'{key} must be between 0 and 100.')
        return value
    fee = percent('fee_percent')
    margin = percent('target_margin_percent')
    if fee + margin >= 100:
        raise ValueError('Fee and target margin must total less than 100%.')
    shipping_base = _q(policy.get('shipping_base_bdt', 0))
    shipping_per_kg = _q(policy.get('shipping_per_kg_bdt', 0))
    weight = weight_grams if weight_grams is not None else policy.get('weight_grams')
    if shipping_per_kg and weight is None:
        raise ValueError('Weight is required for per-kg shipping.')
    try:
        weight_value = Decimal(str(weight or 0))
    except (InvalidOperation, TypeError) as exc:
        raise ValueError('Weight must be numeric.') from exc
    if not weight_value.is_finite() or weight_value < 0 or weight_value > 100000:
        raise ValueError('Weight must be between 0 and 100000 grams.')
    shipping = _q(shipping_base + shipping_per_kg * weight_value / Decimal('1000'))
    cost_bdt = _q(amount * rate)
    # Checkout may waive shipping or collect it only once for a multi-item
    # cart, so do not count any customer shipping as guaranteed revenue.
    from core.models import StoreConfiguration
    absolute_floor = _q(StoreConfiguration.get_solo().markup_floor)
    target_gross = (cost_bdt + shipping + absolute_floor) / (
        Decimal('1') - (fee + margin) / Decimal('100'))
    target_item = target_gross.quantize(CENTS, rounding=ROUND_CEILING)
    selling = attractive_price(max(cost_bdt + markup_for(cost_bdt), target_item),
                               minimum=target_item)
    if selling > Decimal('99999999.99'):
        raise ValueError('Selling price exceeds the variant field limit.')
    return {'base_price': cost_bdt, 'selling_price': selling,
            'shipping_cost': shipping, 'shipping_fee': None,
            'weight_grams': int(weight_value),
            'source_currency': currency}


def round_fractional_price(base_price, *, fractional_rounding_enabled=True, currency="BDT"):
    """Round fractional prices to nearest 10 for items < 500 BDT.

    Examples:
        1833.4 -> 1830  (below 500, round to nearest 10)
        1290.7  -> 1290  (below 500, round to nearest 10)
        520.3   -> 520   (500+, uses attractive rounding below)
        1299.9  -> 1300  (500+, nearest 100)
    """
    if base_price is None:
        return None
    try:
        amount = Decimal(str(base_price))
        if not amount.is_finite() or amount < 0:
            raise ValueError('Price must be finite and non-negative.')
    except (InvalidOperation, TypeError) as exc:
        raise ValueError('Price must be a valid decimal amount.') from exc
    if not fractional_rounding_enabled:
        return attractive_price(amount, currency=currency)
    # For prices < 500 BDT, round to nearest 10
    if amount > 0 and amount < 500:
        # Round to nearest 10 using half-up
        rounded = (amount / Decimal("10")).quantize(Decimal("1"), rounding=ROUND_HALF_UP) * Decimal("10")
        return rounded
    # For prices >= 500 BDT, use the standard attractive pricing
    return attractive_price(amount, currency=currency)


def commission_for(base_price, *, commission_type="percentage", commission_value=None,
                    max_low_price_commission=None, fractional_rounding_enabled=True):
    """Calculate commission based on product price and configuration.

    Rules:
    - Products priced < 100 BDT: no additional commission (commission = 0)
    - Low-priced items (food from arogga etc.): max commission = 10 BDT
    - commission_type: 'percentage', 'fixed', or 'none'
    - commission_value: percentage (e.g. 5 for 5%) or fixed BDT amount
    """
    if base_price is None:
        return Decimal("0")
    try:
        amount = Decimal(str(base_price))
        if not amount.is_finite() or amount < 0:
            raise ValueError('Price must be finite and non-negative.')
    except (InvalidOperation, TypeError) as exc:
        raise ValueError('Price must be a valid decimal amount.') from exc
    # No commission for items under 100 BDT
    if amount < 100:
        return Decimal("0")
    # Apply max commission limit for low-priced items
    if max_low_price_commission is not None:
        max_comm = Decimal(str(max_low_price_commission))
        # We'll apply this after computing the commission
        commission_applied = None
    else:
        max_comm = None
    # Calculate commission based on type
    if commission_type == "none":
        return Decimal("0")
    elif commission_type == "percentage":
        if commission_value is None:
            # Use default from store config - 3%
            from core.models import StoreConfiguration
            cfg = StoreConfiguration.get_solo()
            commission_pct = Decimal(str(cfg.markup_percentage))
        else:
            commission_pct = Decimal(str(commission_value))
        commission = (amount * commission_pct / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        # Apply max commission limit if set
        if max_comm is not None:
            commission = min(commission, max_comm)
        return commission
    elif commission_type == "fixed":
        if commission_value is None:
            return Decimal("0")
        commission = Decimal(str(commission_value))
        # Apply max commission limit if set
        if max_comm is not None:
            commission = min(commission, max_comm)
        return commission
    else:
        return Decimal("0")


def apply_markup_with_commission(base_price, *, floor=None, percentage=None, config=None,
                                  currency=None, commission_type="percentage",
                                  commission_value=None, max_low_price_commission=None,
                                  fractional_rounding_enabled=True):
    """Apply markup AND commission to a base price.

    This is the recommended function for computing final selling prices
    when per-product commission configuration is needed.

    Flow:
    1. Compute markup from base_price (existing logic)
    2. Add markup to base_price
    3. Calculate commission on the marked-up price
    4. Add commission to get final price
    5. Apply attractive rounding (or fractional rounding)
    """
    if base_price is None:
        return None
    cfg = config or StoreConfiguration.get_solo()
    base = Decimal(str(base_price))
    # Step 1: Compute markup (existing logic)
    markup = markup_for(base_price, floor=floor, percentage=percentage, config=cfg)
    if markup is None:
        return None
    # Step 2: Add markup to base
    marked_price = base + markup
    # Step 3: Calculate commission on marked price
    comm = commission_for(
        marked_price,
        commission_type=commission_type,
        commission_value=commission_value,
        max_low_price_commission=max_low_price_commission,
        fractional_rounding_enabled=fractional_rounding_enabled
    )
    # Step 4: Add commission to marked price
    price_with_comm = marked_price + comm
    # Step 5: Apply rounding
    selected_currency = currency if currency is not None else cfg.currency
    minimum = base + Decimal(str(floor if floor is not None else cfg.markup_floor))
    rounded = attractive_price(price_with_comm, currency=selected_currency,
                               minimum=minimum if selected_currency == 'BDT' else None)
    # Cosmetic rounding must never charge more than the markup + commission
    # combined. Same whole-taka floor as apply_markup: a fractional BDT cap
    # becomes the lower 5 (21578.5 -> 21575), never a paisa price.
    target = price_with_comm
    result = min(rounded, target)
    if selected_currency == 'BDT':
        result = floor_fractional_to_five(result)
    return result
