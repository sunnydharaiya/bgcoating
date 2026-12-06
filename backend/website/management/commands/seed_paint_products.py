from django.core.management.base import BaseCommand
from website.models import PaintProduct


PAINT_PRODUCTS = [
    {
        'manufacturer': 'Jotun',
        'name': 'Jotamastic 90',
        'volume_solids_pct': 80.0,
        'specific_gravity': 1.45,
        'default_dft_microns': 150,
        'description': 'Two-component polyamine cured epoxy mastic coating, surface tolerant and abrasion resistant.',
        'order': 1,
    },
    {
        'manufacturer': 'Jotun',
        'name': 'Penguard Primer',
        'volume_solids_pct': 51.0,
        'specific_gravity': 1.40,
        'default_dft_microns': 75,
        'description': 'Two-component polyamide cured high molecular weight epoxy primer for steel and non-ferrous substrates.',
        'order': 2,
    },
    {
        'manufacturer': 'Jotun',
        'name': 'Hardtop XP',
        'volume_solids_pct': 63.0,
        'specific_gravity': 1.30,
        'default_dft_microns': 60,
        'description': 'Two-component aliphatic acrylic polyurethane topcoat with high gloss and color retention.',
        'order': 3,
    },
    {
        'manufacturer': 'Hempel',
        'name': 'Hempadur 15570',
        'volume_solids_pct': 54.0,
        'specific_gravity': 1.40,
        'default_dft_microns': 100,
        'description': 'Two-component polyamide adduct cured epoxy primer/intermediate coat with good wetting properties.',
        'order': 4,
    },
    {
        'manufacturer': 'Hempel',
        'name': 'Hempadur Mastic 45880',
        'volume_solids_pct': 80.0,
        'specific_gravity': 1.45,
        'default_dft_microns': 150,
        'description': 'High solids self-priming surface-tolerant epoxy mastic for maintenance and heavy-duty steel.',
        'order': 5,
    },
    {
        'manufacturer': 'Hempel',
        'name': 'Hempathane HS 55610',
        'volume_solids_pct': 65.0,
        'specific_gravity': 1.35,
        'default_dft_microns': 60,
        'description': 'High-solids two-component polyurethane topcoat cured with aliphatic isocyanate.',
        'order': 6,
    },
    {
        'manufacturer': 'International',
        'name': 'Interzinc 52',
        'volume_solids_pct': 59.0,
        'specific_gravity': 2.25,
        'default_dft_microns': 75,
        'description': 'Two-component metallic zinc-rich epoxy primer complying with SSPC-Paint 20 Level 2.',
        'order': 7,
    },
    {
        'manufacturer': 'International',
        'name': 'Intergard 475HS',
        'volume_solids_pct': 80.0,
        'specific_gravity': 1.55,
        'default_dft_microns': 150,
        'description': 'Low VOC, high-solids two-component epoxy barrier intermediate/build coat.',
        'order': 8,
    },
    {
        'manufacturer': 'International',
        'name': 'Interthane 990',
        'volume_solids_pct': 57.0,
        'specific_gravity': 1.25,
        'default_dft_microns': 50,
        'description': 'Two-component acrylic polyurethane finish providing excellent durability and recoatability.',
        'order': 9,
    },
    {
        'manufacturer': 'Carboline',
        'name': 'Carbozinc 11',
        'volume_solids_pct': 65.0,
        'specific_gravity': 2.30,
        'default_dft_microns': 75,
        'description': 'Two-component solvent-based inorganic ethyl silicate zinc-rich primer for severe environments.',
        'order': 10,
    },
    {
        'manufacturer': 'Carboline',
        'name': 'Carboguard 890',
        'volume_solids_pct': 75.0,
        'specific_gravity': 1.45,
        'default_dft_microns': 125,
        'description': 'Self-priming, high-build cycloaliphatic amine epoxy for chemical and marine exposure.',
        'order': 11,
    },
    {
        'manufacturer': 'Carboline',
        'name': 'Carbothane 134 HG',
        'volume_solids_pct': 67.0,
        'specific_gravity': 1.30,
        'default_dft_microns': 60,
        'description': 'High-gloss aliphatic acrylic-polyester polyurethane topcoat with superior UV resistance.',
        'order': 12,
    },
    {
        'manufacturer': 'Asian Paints',
        'name': 'Apcodur CF600',
        'volume_solids_pct': 55.0,
        'specific_gravity': 1.40,
        'default_dft_microns': 100,
        'description': 'Two-component polyamide cured epoxy high-build primer/intermediate coating.',
        'order': 13,
    },
    {
        'manufacturer': 'Asian Paints',
        'name': 'Apcothane CF675',
        'volume_solids_pct': 55.0,
        'specific_gravity': 1.25,
        'default_dft_microns': 50,
        'description': 'Two-component aliphatic polyurethane finish coat for exterior industrial structures.',
        'order': 14,
    },
]


class Command(BaseCommand):
    help = 'Idempotently seed standard industrial PaintProduct catalog entries.'

    def handle(self, *args, **options):
        created_count = 0
        updated_count = 0

        for item in PAINT_PRODUCTS:
            _, created = PaintProduct.objects.update_or_create(
                name=item['name'],
                manufacturer=item['manufacturer'],
                defaults={
                    'volume_solids_pct': item['volume_solids_pct'],
                    'specific_gravity': item['specific_gravity'],
                    'default_dft_microns': item['default_dft_microns'],
                    'description': item['description'],
                    'order': item['order'],
                },
            )
            if created:
                created_count += 1
            else:
                updated_count += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"PaintProduct seeding complete: {created_count} created, {updated_count} updated "
                f"(total {len(PAINT_PRODUCTS)})."
            )
        )
