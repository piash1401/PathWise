"""
Cost estimator.

estimate_cost() adds up every cost of studying in a country, converts it to BDT,
then estimates how much a part-time job could recover. It is deliberately
conservative: the student chooses the working hours, we subtract a job-search
period at the start, and we always show which numbers are official and which
are assumptions.
"""

from decimal import Decimal, ROUND_HALF_UP

from .models import CountryCost, ExchangeRate

D = Decimal
WEEKS_PER_MONTH = D('4.33')


class CostDataMissing(Exception):
    """Raised when the database has no cost data for a country."""


def _money(value):
    """Decimal -> float with 2 decimals (for JSON)."""
    return float(D(value).quantize(D('0.01'), rounding=ROUND_HALF_UP))


def _bdt(value):
    """Decimal -> whole BDT."""
    return int(D(value).quantize(D('1'), rounding=ROUND_HALF_UP))


def _basis(cost, field, override=None):
    return override or cost.field_basis.get(field, 'assumption')


def estimate_cost(*, opportunity=None, country=None, city='', hours_per_week=None,
                  job_search_months=3, profile=None):
    if opportunity is not None:
        country = opportunity.country
        city = city or opportunity.city

    cost = CountryCost.objects.filter(country=country).first()
    if cost is None:
        raise CostDataMissing(f'No cost data is stored for {country}.')

    rate_row = ExchangeRate.objects.filter(currency=cost.currency).first()
    if rate_row is None:
        raise CostDataMissing(f'No exchange rate is stored for {cost.currency}.')

    rate = rate_row.bdt_per_unit
    months = (opportunity.duration_months if opportunity and opportunity.duration_months else 24)
    years = D(months) / D(12)

    expensive = (city or '').strip().lower() in [c.lower() for c in cost.expensive_cities]
    warnings = []

    # ---- study costs (local currency)
    if opportunity is not None and opportunity.tuition_per_year is not None:
        tuition_year, tuition_basis = opportunity.tuition_per_year, 'program'
    else:
        tuition_year, tuition_basis = cost.typical_tuition_per_year, _basis(cost, 'typical_tuition_per_year')
        warnings.append(
            'Tuition uses a country average because this program has no tuition '
            'value saved. Check the program page. ' + (cost.notes or '')
        )

    if opportunity is not None and opportunity.fees_per_year is not None:
        fees_year, fees_basis = opportunity.fees_per_year, 'program'
    else:
        fees_year, fees_basis = cost.admin_fees_per_year, _basis(cost, 'admin_fees_per_year')

    if expensive and cost.living_per_month_high:
        living_month, living_basis = cost.living_per_month_high, _basis(cost, 'living_per_month_high')
    else:
        living_month, living_basis = cost.living_per_month, _basis(cost, 'living_per_month')

    items = [
        ('tuition', 'Tuition', tuition_year * years, tuition_basis, f'{months} months'),
        ('fees', 'Semester fees and student contribution', fees_year * years, fees_basis, ''),
        ('living', 'Living costs (rent, food, transport)', living_month * months, living_basis,
         'higher-cost city rate' if expensive and cost.living_per_month_high else ''),
        ('insurance', 'Health insurance', cost.health_insurance_per_year * years,
         _basis(cost, 'health_insurance_per_year'), ''),
        ('visa', 'Visa and permit fees (one time)', cost.visa_fees, _basis(cost, 'visa_fees'), ''),
        ('setup', 'Housing deposit and set-up (one time)', cost.one_time_setup,
         _basis(cost, 'one_time_setup'), ''),
    ]

    breakdown = []
    total_bdt = D(0)
    total_local = D(0)

    for key, label, local_amount, basis, note in items:
        bdt_amount = local_amount * rate
        total_local += local_amount
        total_bdt += bdt_amount
        breakdown.append({
            'key': key, 'label': label, 'basis': basis, 'note': note,
            'local_amount': _money(local_amount), 'bdt': _bdt(bdt_amount),
        })

    flights = cost.flight_one_way_bdt * 2
    total_bdt += flights
    breakdown.append({
        'key': 'flights', 'label': 'Flights (arrival and final return)',
        'basis': _basis(cost, 'flight_one_way_bdt'), 'note': 'Dhaka, economy',
        'local_amount': None, 'bdt': _bdt(flights),
    })

    living_bdt = living_month * months * rate

    # ---- part-time income
    max_hours = cost.part_time_max_hours_per_week
    hours = D(hours_per_week) if hours_per_week is not None else D(min(10, max_hours))
    hours = max(D(0), min(hours, D(max_hours)))

    working_weeks = max(
        D(0),
        D(cost.part_time_working_weeks_per_year) * years - D(job_search_months) * WEEKS_PER_MONTH,
    )
    gross_local = cost.part_time_hourly_wage * hours * working_weeks
    net_local = gross_local * (D(1) - cost.part_time_tax_percent / D(100))
    net_bdt = net_local * rate

    recovery = (net_bdt / total_bdt * 100) if total_bdt else D(0)
    living_recovery = (net_bdt / living_bdt * 100) if living_bdt else D(0)

    part_time = {
        'hourly_wage_local': _money(cost.part_time_hourly_wage),
        'hours_per_week': float(hours),
        'max_hours_per_week': max_hours,
        'working_weeks': float(working_weeks.quantize(D('0.1'))),
        'job_search_months': job_search_months,
        'gross_local': _money(gross_local),
        'net_local': _money(net_local),
        'net_bdt': _bdt(net_bdt),
        'covers_total_percent': float(recovery.quantize(D('0.1'))),
        'covers_living_percent': float(living_recovery.quantize(D('0.1'))),
        'basis': {
            'wage': _basis(cost, 'part_time_hourly_wage'),
            'rules': _basis(cost, 'part_time_max_hours_per_week'),
        },
        'note': cost.part_time_note,
    }

    # ---- visa proof of funds (first year)
    if expensive and cost.proof_of_funds_per_year_high:
        proof_living = cost.proof_of_funds_per_year_high
    else:
        proof_living = cost.proof_of_funds_per_year

    proof_tuition = tuition_year if cost.proof_includes_tuition else D(0)
    proof_local = proof_living + proof_tuition

    proof = {
        'living_local': _money(proof_living),
        'first_year_tuition_local': _money(proof_tuition),
        'total_local': _money(proof_local),
        'total_bdt': _bdt(proof_local * rate),
        'basis': _basis(cost, 'proof_of_funds_per_year'),
        'note': cost.proof_of_funds_note,
    }

    # ---- compare with the student's declared budget
    funding = None
    if profile is not None and profile.annual_budget_bdt:
        available = D(profile.annual_budget_bdt) * years
        shortfall = total_bdt - net_bdt - available
        funding = {
            'annual_budget_bdt': _bdt(profile.annual_budget_bdt),
            'budget_for_whole_program_bdt': _bdt(available),
            'declared_resources_bdt': _bdt(
                D(profile.savings_bdt) + D(profile.family_support_bdt) + D(profile.education_loan_bdt)
            ),
            'gap_bdt': _bdt(max(shortfall, D(0))),
            'surplus_bdt': _bdt(max(-shortfall, D(0))),
            'status': 'shortfall' if shortfall > 0 else 'within_budget',
        }

    assumed = sorted({item['label'] for item in breakdown if item['basis'] == 'assumption'})

    return {
        'country': cost.country,
        'city': city,
        'currency': cost.currency,
        'opportunity': opportunity.title if opportunity else None,
        'institution': opportunity.institution if opportunity else None,
        'duration_months': months,
        'exchange_rate': {
            'bdt_per_unit': float(rate),
            'as_of': rate_row.as_of.isoformat(),
            'source_url': rate_row.source_url,
        },
        'breakdown': breakdown,
        'total_local': _money(total_local),
        'total_bdt': _bdt(total_bdt),
        'per_year_bdt': _bdt(total_bdt / years) if years else _bdt(total_bdt),
        'part_time': part_time,
        'net_after_part_time_bdt': _bdt(total_bdt - net_bdt),
        'proof_of_funds': proof,
        'funding': funding,
        'assumed_items': assumed,
        'warnings': warnings,
        'sources': cost.sources,
        'verified_on': cost.verified_on.isoformat() if cost.verified_on else None,
        'disclaimer': (
            'This is a planning estimate, not an official quote. Items marked '
            '"assumption" must be checked against the university and embassy websites.'
        ),
    }
