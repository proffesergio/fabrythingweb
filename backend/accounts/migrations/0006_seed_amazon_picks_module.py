"""Add the Amazon Picks manager to the admin sidebar on deploy.

``seed_admin_modules`` remains the single source of truth for the full nav,
but production only runs migrations (see ``backend/scripts/vercel_release.sh``),
not that command. This migration inserts exactly the one new entry, so a
deploy exposes the manager without re-running a seeder whose stale-row cleanup
could remove custom modules the owner added by hand.
"""
from django.db import migrations

MODULE_NAME = "Amazon Picks"


def add_module(apps, schema_editor):
    Modules = apps.get_model("accounts", "Modules")
    Modules.objects.update_or_create(
        module_name=MODULE_NAME,
        defaults={
            "module_icon": "AmazonPicks",
            "module_url": "/manage/amazon-picks",
            "display_order": 12,
            "is_menu": True,
            "is_active": True,
            "parent_id": None,
            "module": "shop",
        },
    )


def remove_module(apps, schema_editor):
    Modules = apps.get_model("accounts", "Modules")
    Modules.objects.filter(module_name=MODULE_NAME).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0005_modules_module"),
    ]

    operations = [
        migrations.RunPython(add_module, remove_module),
    ]
