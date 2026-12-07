from django.db import models


class ExchangeRate(models.Model):
    """How many BDT (taka) one unit of a foreign currency is worth."""

    currency = models.CharField(max_length=3, unique=True)  # USD, EUR, GBP, CAD
    bdt_per_unit = models.DecimalField(max_digits=12, decimal_places=4)
    as_of = models.DateField()
    source_url = models.URLField(blank=True)

    def __str__(self):
        return f'1 {self.currency} = {self.bdt_per_unit} BDT ({self.as_of})'


class CountryCost(models.Model):
    """
    Planning numbers for studying in one country, in that country's currency.

    Every number can be edited in the admin panel. `field_basis` says where each
    number comes from:
        "official"   - a government/visa rule or a published fee
        "assumption" - our planning estimate; replace it with real data
    """

    country = models.CharField(max_length=50, unique=True)  # Germany, UK, Canada, USA
    currency = models.CharField(max_length=3)

    # Study costs
    typical_tuition_per_year = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    admin_fees_per_year = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    living_per_month = models.DecimalField(max_digits=12, decimal_places=2)
    living_per_month_high = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    expensive_cities = models.JSONField(default=list, blank=True)  # lowercase city names
    health_insurance_per_year = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    # One-time costs
    visa_fees = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    one_time_setup = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    flight_one_way_bdt = models.DecimalField(max_digits=12, decimal_places=0, default=0)

    # Visa proof of funds
    proof_of_funds_per_year = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    proof_of_funds_per_year_high = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    proof_includes_tuition = models.BooleanField(default=True)
    proof_of_funds_note = models.TextField(blank=True)

    # Part-time work rules and pay
    part_time_hourly_wage = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    part_time_max_hours_per_week = models.PositiveSmallIntegerField(default=20)
    part_time_working_weeks_per_year = models.PositiveSmallIntegerField(default=36)
    part_time_tax_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    part_time_note = models.TextField(blank=True)

    # Transparency
    field_basis = models.JSONField(default=dict, blank=True)
    notes = models.TextField(blank=True)
    sources = models.JSONField(default=list, blank=True)  # [{"label": "...", "url": "..."}]
    verified_on = models.DateField(null=True, blank=True)

    class Meta:
        verbose_name_plural = 'country costs'

    def __str__(self):
        return f'{self.country} ({self.currency})'
