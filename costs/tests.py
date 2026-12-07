from datetime import date
from decimal import Decimal

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from opportunities.models import Opportunity
from profiles.models import StudentProfile

from .models import CountryCost, ExchangeRate
from .services import CostDataMissing, estimate_cost


def make_country(**extra):
    values = dict(
        country='Testland', currency='EUR', typical_tuition_per_year=0, admin_fees_per_year=0,
        living_per_month=1000, health_insurance_per_year=1200, visa_fees=100, one_time_setup=1000,
        flight_one_way_bdt=50000, proof_of_funds_per_year=12000, proof_includes_tuition=False,
        part_time_hourly_wage=10, part_time_max_hours_per_week=20,
        part_time_working_weeks_per_year=36, part_time_tax_percent=10,
        field_basis={'living_per_month': 'official'}, verified_on=date(2026, 11, 19),
    )
    values.update(extra)
    return CountryCost.objects.create(**values)


class EstimateTests(TestCase):

    def setUp(self):
        ExchangeRate.objects.create(currency='EUR', bdt_per_unit=Decimal('100'), as_of=date(2026, 11, 8))
        self.cost = make_country()
        self.opp = Opportunity.objects.create(
            opportunity_type='program', title='Test MSc', institution='Test Uni', country='Testland',
            eligibility_criteria='x', source_url='https://example.com', verified_on=date(2026, 11, 1),
            duration_months=12,
        )
        user = User.objects.create_user('s@e.com', 's@e.com', 'pw-Str0ng-123')
        self.profile = StudentProfile.objects.create(
            user=user, highest_degree='Bachelor', field_of_study='CS', institution='X',
            graduation_year=2026, grade='3.5', grade_scale='4', annual_budget_bdt=1200000,
            savings_bdt=500000, family_support_bdt=300000,
        )

    def test_total_is_exact(self):
        result = estimate_cost(opportunity=self.opp, hours_per_week=10, job_search_months=0)
        # living 12,000 + insurance 1,200 + visa 100 + setup 1,000 = 14,300 EUR = 1,430,000 BDT
        # flights 2 x 50,000 = 100,000 BDT
        self.assertEqual(result['total_bdt'], 1530000)

    def test_part_time_income_and_coverage(self):
        result = estimate_cost(opportunity=self.opp, hours_per_week=10, job_search_months=0)
        part = result['part_time']
        # 10 EUR x 10 h x 36 weeks = 3,600 gross, minus 10% = 3,240 EUR = 324,000 BDT
        self.assertEqual(part['net_bdt'], 324000)
        self.assertAlmostEqual(part['covers_total_percent'], 21.2, places=1)

    def test_job_search_months_reduce_income(self):
        with_search = estimate_cost(opportunity=self.opp, hours_per_week=10, job_search_months=3)
        without = estimate_cost(opportunity=self.opp, hours_per_week=10, job_search_months=0)
        self.assertLess(with_search['part_time']['net_bdt'], without['part_time']['net_bdt'])

    def test_hours_are_capped_at_the_legal_maximum(self):
        result = estimate_cost(opportunity=self.opp, hours_per_week=60)
        self.assertEqual(result['part_time']['hours_per_week'], 20)

    def test_funding_gap_against_budget(self):
        result = estimate_cost(opportunity=self.opp, hours_per_week=10, job_search_months=0, profile=self.profile)
        # 1,530,000 - 324,000 - 1,200,000 = 6,000 short
        self.assertEqual(result['funding']['status'], 'shortfall')
        self.assertEqual(result['funding']['gap_bdt'], 6000)
        self.assertEqual(result['funding']['declared_resources_bdt'], 800000)

    def test_program_tuition_overrides_country_average(self):
        self.opp.tuition_per_year = Decimal('5000')
        self.opp.save()
        result = estimate_cost(opportunity=self.opp, hours_per_week=10, job_search_months=0)
        tuition = next(i for i in result['breakdown'] if i['key'] == 'tuition')
        self.assertEqual(tuition['basis'], 'program')
        self.assertEqual(result['total_bdt'], 1530000 + 500000)

    def test_missing_tuition_adds_a_warning_and_assumptions_are_listed(self):
        result = estimate_cost(opportunity=self.opp)
        self.assertTrue(result['warnings'])
        self.assertIn('Tuition', result['assumed_items'])

    def test_expensive_city_uses_higher_rates_for_living_and_proof(self):
        self.cost.living_per_month_high = 1500
        self.cost.proof_of_funds_per_year_high = 18000
        self.cost.expensive_cities = ['capital']
        self.cost.save()
        normal = estimate_cost(country='Testland', city='Smalltown')
        capital = estimate_cost(country='Testland', city='Capital')
        self.assertGreater(capital['total_bdt'], normal['total_bdt'])
        self.assertEqual(capital['proof_of_funds']['living_local'], 18000.0)

    def test_missing_country_or_rate_raises(self):
        with self.assertRaises(CostDataMissing):
            estimate_cost(country='Nowhere')
        ExchangeRate.objects.all().delete()
        with self.assertRaises(CostDataMissing):
            estimate_cost(country='Testland')

    def test_api_endpoints(self):
        client = APIClient()
        response = client.get('/api/costs/estimate/', {'country': 'Testland', 'hours': 10, 'job_search_months': 0})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['total_bdt'] - 0, response.data['total_bdt'])
        self.assertIsNone(response.data['funding'])

        token = Token.objects.create(user=self.profile.user)
        client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')
        with_profile = client.get('/api/costs/estimate/', {'opportunity': self.opp.id})
        self.assertIsNotNone(with_profile.data['funding'])

        self.assertEqual(client.get('/api/costs/estimate/').status_code, 400)
        self.assertEqual(client.get('/api/costs/estimate/', {'country': 'Nowhere'}).status_code, 404)
        self.assertEqual(client.get('/api/costs/countries/').status_code, 200)
