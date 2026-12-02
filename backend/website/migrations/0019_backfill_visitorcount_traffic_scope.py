from django.db import migrations

from website.traffic_utils import classify_page_traffic


def backfill_visitorcount_traffic(apps, schema_editor):
    """Classify existing VisitorCount rows into traffic_scope and calculator_module."""
    VisitorCount = apps.get_model('website', 'VisitorCount')
    batch = []
    batch_size = 500

    for row in VisitorCount.objects.only('id', 'page_url', 'traffic_scope', 'calculator_module').iterator(chunk_size=batch_size):
        scope, module = classify_page_traffic(row.page_url)
        if row.traffic_scope != scope or row.calculator_module != module:
            row.traffic_scope = scope
            row.calculator_module = module
            batch.append(row)

        if len(batch) >= batch_size:
            VisitorCount.objects.bulk_update(batch, ['traffic_scope', 'calculator_module'])
            batch.clear()

    if batch:
        VisitorCount.objects.bulk_update(batch, ['traffic_scope', 'calculator_module'])


def reverse_backfill_visitorcount_traffic(apps, schema_editor):
    """Reset backfilled traffic classification fields to schema defaults."""
    VisitorCount = apps.get_model('website', 'VisitorCount')
    VisitorCount.objects.update(traffic_scope='website', calculator_module='')


class Migration(migrations.Migration):

    dependencies = [
        ('website', '0018_visitorcount_calculator_module_and_more'),
    ]

    operations = [
        migrations.RunPython(backfill_visitorcount_traffic, reverse_backfill_visitorcount_traffic),
    ]
