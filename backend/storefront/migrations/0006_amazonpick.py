# Amazon picks shelf: model for storefront service, detail pages and admin CRUD.
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("storefront", "0005_topiccluster_journalarticle"),
    ]

    operations = [
        migrations.CreateModel(
            name="AmazonPick",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("asin", models.CharField(db_index=True, max_length=20, unique=True)),
                ("slug", models.SlugField(blank=True, max_length=200, unique=True)),
                ("title", models.CharField(max_length=300)),
                ("brand", models.CharField(blank=True, default="", max_length=120)),
                ("description", models.TextField(blank=True, default="")),
                ("bullets", models.JSONField(blank=True, default=list)),
                ("specs", models.JSONField(blank=True, default=dict)),
                ("category", models.CharField(blank=True, default="", max_length=250)),
                ("image", models.CharField(blank=True, default="", max_length=500)),
                ("gallery", models.JSONField(blank=True, default=list)),
                ("source_url", models.URLField(blank=True, default="", max_length=500)),
                ("price", models.DecimalField(blank=True, decimal_places=2, max_digits=10, null=True)),
                ("currency", models.CharField(default="USD", max_length=8)),
                ("rating", models.DecimalField(blank=True, decimal_places=2, max_digits=3, null=True)),
                ("review_count", models.PositiveIntegerField(blank=True, null=True)),
                ("is_active", models.BooleanField(default=True)),
                ("display_order", models.IntegerField(default=0)),
                ("last_fetched_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "ordering": ["display_order", "id"],
            },
        ),
    ]
