"""Seed the first two hand-picked Amazon products, with real images/specs
captured from the Amazon listings on 2026-12-10.

The JPEGs under ``seed_assets/amazon/`` are the downloaded Amazon gallery
images, resized once for the web. At migration time they are pushed through
``core.storage.save_file`` so the database holds our own content-addressed
copies. There is deliberately no hotlink fallback: the storefront must never
render an Amazon CDN URL, so a storage failure leaves the image empty for the
admin's "Refresh from Amazon" action instead.

ASINs:
  B0HF7D3XN5  CIDER 2-piece fleece pajama set
  B09YKYJX7Y  Sony WI-C100 wireless in-ear headphones
"""
from pathlib import Path

from django.db import migrations
from django.utils import timezone

CIDER_BULLETS = [
    "Cozy Pajama Set: A button-front shirt and straight-leg pants in a variety of festive "
    "prints, from classic polka dots to holiday motifs. Perfect for cozy nights at home",
    "Soft Fleece Fabric: Made from lightweight fleece that feels warm and gentle against the "
    "skin, with a breathable feel for comfortable all-night wear",
    "Relaxed Lounge Fit: The loose button-front shirt features a notched collar, and the pants "
    "have a stretchy elastic waistband for an easy, flexible fit that moves with you",
    "Red Piping Accents: Contrast red trim along the collar, placket, cuffs, and leg openings "
    "adds a polished, festive finishing touch",
    "Holiday Set: Great for Christmas morning, family photos, pajama parties, or gifting to "
    "someone special",
]

CIDER_SPECS = {
    "Fabric type": "100% Polyester",
    "Care instructions": "Machine wash in laundry bag (iron after opening the vacuum package)",
    "Origin": "Imported",
    "Fit": "Relaxed",
    "Pieces": "2 (button-front shirt + straight-leg pants)",
    "Waist": "Stretchy elastic waistband",
    "Pockets": "Yes",
    "Available colors": "Baby Blue, Pink, White, Blue, Cream, Light Pink, Peach Pink",
    "Available sizes": "X-Small to X-Large",
    "Pattern": "Festive prints (polka dots, Christmas trees and holiday motifs)",
}

SONY_BULLETS = [
    "Long battery life of up to 25 hours",
    "DSEE restores high frequency sounds lost in compression",
    "Splash-proof and sweat-proof with an IPX4 rating",
    "Easier, clearer hands-free calling",
    "Fine-tune your sound using the Sony | Headphones Connect app",
    "Buttons to play and pause, skip tracks and adjust the volume",
    "A well-balanced shape around the neck ensures a stable fit",
    "A flexible neckband that fits to you",
    "Sync your headphones easily with Fast Pair",
]

SONY_SPECS = {
    "Brand": "Sony",
    "Color": "White",
    "Ear Placement": "In Ear",
    "Form Factor": "In Ear",
    "Impedance": "35 ohm",
    "Battery Life": "Up to 25 hours",
    "Water Resistance": "IPX4 (splash and sweat resistant)",
    "Connectivity": "Bluetooth",
    "Microphone": "Built-in",
    "App": "Sony Headphones Connect",
}

PICKS = [
    {
        "asin": "B0HF7D3XN5",
        "slug": "cider-fleece-pajama-set",
        "title": "CIDER Women's 2 Piece Fleece Pajama Set Printed Button Down Lounge Set",
        "brand": "CIDER",
        "description": (
            "A two-piece fleece pajama set with a relaxed button-front shirt and straight-leg "
            "pants in festive prints. The lightweight fleece feels warm without the bulk, and "
            "contrast red piping along the collar, placket, cuffs and leg openings gives it a "
            "polished holiday finish. Cut for easy lounging, with a notched collar, an elastic "
            "waistband and pockets. Machine wash in a laundry bag."
        ),
        "bullets": CIDER_BULLETS,
        "specs": CIDER_SPECS,
        "category": (
            "Clothing, Shoes & Jewelry › Women › Clothing › Lingerie, Sleep & Lounge › "
            "Sleep & Lounge › Sets"
        ),
        "price": "39.99",
        "currency": "USD",
        "rating": "4.20",
        "review_count": 28,
        "source_url": "https://www.amazon.com/dp/B0HF7D3XN5/",
        "display_order": 0,
        "image_file": "cider-main.jpg",
        "gallery_files": ["cider-2.jpg", "cider-3.jpg", "cider-4.jpg", "cider-5.jpg"],
    },
    {
        "asin": "B09YKYJX7Y",
        "slug": "sony-wi-c100-wireless-headphones",
        "title": "Sony WI-C100 Wireless in-Ear Bluetooth Headphones with Built-in Mic, White",
        "brand": "Sony",
        "description": (
            "The Sony WI-C100 is a wireless in-ear neckband headphone built for everyday "
            "listening and calls. It delivers up to 25 hours of battery life, IPX4 splash and "
            "sweat resistance, DSEE sound restoration and clearer hands-free calling. The "
            "flexible neckband and well-balanced shape keep it stable, while on-board buttons "
            "control playback and volume and the Sony Headphones Connect app lets you fine-tune "
            "the sound."
        ),
        "bullets": SONY_BULLETS,
        "specs": SONY_SPECS,
        "category": (
            "Electronics › Headphones, Earbuds & Accessories › Headphones & Earbuds › "
            "Earbud Headphones"
        ),
        "price": None,
        "currency": "USD",
        "rating": "4.10",
        "review_count": 15515,
        "source_url": "https://www.amazon.com/dp/B09YKYJX7Y/",
        "display_order": 1,
        "image_file": "sony-main.jpg",
        "gallery_files": ["sony-2.jpg", "sony-3.jpg", "sony-4.jpg", "sony-5.jpg"],
    },
]


def _store_image(base_dir, filename):
    from core.storage import save_file

    path = base_dir / filename
    if not path.exists():
        return ""
    try:
        return save_file(f"amazon/{filename}", path.read_bytes(), "image/jpeg")
    except Exception:  # noqa: BLE001 -- a storage outage must not fail the deploy
        return ""


def seed_picks(apps, schema_editor):
    AmazonPick = apps.get_model("storefront", "AmazonPick")
    base_dir = Path(__file__).resolve().parent / "seed_assets" / "amazon"

    for entry in PICKS:
        if AmazonPick.objects.filter(asin=entry["asin"]).exists():
            continue
        image = _store_image(base_dir, entry["image_file"])
        gallery = [
            _store_image(base_dir, filename)
            for filename in entry["gallery_files"]
        ]
        AmazonPick.objects.create(
            asin=entry["asin"],
            slug=entry["slug"],
            title=entry["title"],
            brand=entry["brand"],
            description=entry["description"],
            bullets=entry["bullets"],
            specs=entry["specs"],
            category=entry["category"],
            image=image,
            gallery=gallery,
            source_url=entry["source_url"],
            price=entry["price"],
            currency=entry["currency"],
            rating=entry["rating"],
            review_count=entry["review_count"],
            is_active=True,
            display_order=entry["display_order"],
            last_fetched_at=timezone.now(),
        )


def unseed_picks(apps, schema_editor):
    AmazonPick = apps.get_model("storefront", "AmazonPick")
    AmazonPick.objects.filter(asin__in=[entry["asin"] for entry in PICKS]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("storefront", "0006_amazonpick"),
        ("core", "0002_imageblob"),
    ]

    operations = [
        migrations.RunPython(seed_picks, unseed_picks),
    ]
