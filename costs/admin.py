from django.contrib import admin

from .models import CountryCost, ExchangeRate


@admin.register(ExchangeRate)
class ExchangeRateAdmin(admin.ModelAdmin):
    list_display = ('currency', 'bdt_per_unit', 'as_of')


@admin.register(CountryCost)
class CountryCostAdmin(admin.ModelAdmin):
    list_display = ('country', 'currency', 'living_per_month', 'typical_tuition_per_year', 'verified_on')
