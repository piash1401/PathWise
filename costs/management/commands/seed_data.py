"""
Load the starter dataset from the data/ folder.

    python manage.py seed_data

Safe to run many times:
  * exchange rates and country costs are updated from the JSON files,
  * programs/scholarships are only ADDED, or have their EMPTY fields filled in.
    Anything you already edited or verified is never overwritten.
"""

import json
from datetime import date
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand

from costs.models import CountryCost, ExchangeRate
from opportunities.models import Opportunity, OpportunitySource

DATA_DIR = settings.BASE_DIR / 'data'

COST_DECIMAL_FIELDS = [
    'typical_tuition_per_year', 'admin_fees_per_year', 'living_per_month',
    'living_per_month_high', 'health_insurance_per_year', 'visa_fees', 'one_time_setup',
    'flight_one_way_bdt', 'proof_of_funds_per_year', 'proof_of_funds_per_year_high',
    'part_time_hourly_wage', 'part_time_tax_percent',
]


def load(name):
    with open(DATA_DIR / name, encoding='utf-8') as handle:
        return json.load(handle)


class Command(BaseCommand):
    help = 'Load exchange rates, country costs and starter programs from data/*.json'

    def handle(self, *args, **options):
        for row in load('exchange_rates.json'):
            ExchangeRate.objects.update_or_create(
                currency=row['currency'],
                defaults={
                    'bdt_per_unit': Decimal(row['bdt_per_unit']),
                    'as_of': date.fromisoformat(row['as_of']),
                    'source_url': row.get('source_url', ''),
                },
            )
        self.stdout.write('Exchange rates loaded.')

        for row in load('country_costs.json'):
            values = dict(row)
            country = values.pop('country')
            for field in COST_DECIMAL_FIELDS:
                if values.get(field) is not None:
                    values[field] = Decimal(values[field])
            if values.get('verified_on'):
                values['verified_on'] = date.fromisoformat(values['verified_on'])
            CountryCost.objects.update_or_create(country=country, defaults=values)
        self.stdout.write('Country costs loaded.')

        added, filled = 0, 0
        for row in load('opportunities.json'):
            values = dict(row)
            sources = values.pop('sources', [])
            title, institution = values.pop('title'), values.pop('institution')
            values.setdefault('verified_on', date.today())

            opportunity, created = Opportunity.objects.get_or_create(
                title=title, institution=institution, defaults=values,
            )

            if created:
                added += 1
            else:
                changed = False
                for field, value in values.items():
                    current = getattr(opportunity, field)
                    if current in (None, '', [], {}) and value not in (None, '', [], {}):
                        setattr(opportunity, field, value)
                        changed = True
                if changed:
                    opportunity.save()
                    filled += 1

            for source in sources:
                OpportunitySource.objects.get_or_create(
                    opportunity=opportunity,
                    fact_type=source['fact_type'],
                    source_url=source['source_url'],
                    defaults={'source_label': source.get('source_label', '')},
                )

        self.stdout.write(self.style.SUCCESS(
            f'Done. {added} program(s)/scholarship(s) added, {filled} existing record(s) filled in.'
        ))
