"""Invoice issuance rules.

An invoice exists from the moment an order is confirmed. Downloads never
create one for orders that were never confirmed (for example an order
canceled while still pending), so a canceled order cannot silently acquire
a financial document it never earned.
"""

from .models import Invoice, Order


class InvoiceUnavailable(Exception):
    """Raised when an order is not yet eligible for an invoice."""


ELIGIBLE_STATUSES = {
    Order.Status.CONFIRMED,
    Order.Status.OUT_FOR_DELIVERY,
    Order.Status.DELIVERED,
}


def ensure_invoice(order, issued_by=None):
    """Return the order's invoice, issuing it once if needed.

    ``transition_to(CONFIRMED)`` already creates the row, so this is the
    lazy backstop for orders confirmed through other paths (a Django admin
    edit, an import, or a confirmation that predates this feature).
    """
    invoice = getattr(order, "invoice", None)
    if invoice is not None:
        return invoice
    if order.status not in ELIGIBLE_STATUSES:
        raise InvoiceUnavailable(
            "Invoice becomes available once the order is confirmed."
        )
    invoice, _ = Invoice.objects.get_or_create(
        order=order, defaults={"issued_by": issued_by},
    )
    return invoice
