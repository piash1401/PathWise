from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from opportunities.models import Opportunity
from profiles.models import StudentProfile

from .models import CountryCost, ExchangeRate
from .services import CostDataMissing, estimate_cost


def _int_param(request, name, default, low, high):
    try:
        value = int(request.query_params.get(name, default))
    except (TypeError, ValueError):
        return default
    return max(low, min(high, value))


class CountryCostListView(APIView):
    """Public: the country cost data and exchange rates behind the estimator."""
    permission_classes = [AllowAny]

    def get(self, request):
        countries = []
        for cost in CountryCost.objects.order_by('country'):
            countries.append({
                'country': cost.country,
                'currency': cost.currency,
                'living_per_month': float(cost.living_per_month),
                'part_time_max_hours_per_week': cost.part_time_max_hours_per_week,
                'part_time_hourly_wage': float(cost.part_time_hourly_wage),
                'expensive_cities': cost.expensive_cities,
                'verified_on': cost.verified_on,
                'sources': cost.sources,
                'notes': cost.notes,
            })

        rates = [
            {'currency': r.currency, 'bdt_per_unit': float(r.bdt_per_unit), 'as_of': r.as_of,
             'source_url': r.source_url}
            for r in ExchangeRate.objects.order_by('currency')
        ]
        return Response({'countries': countries, 'rates': rates})


class CostEstimateView(APIView):
    """
    GET /api/costs/estimate/?opportunity=ID  or  ?country=Germany
        &hours=10&job_search_months=3&city=London
    Log in (send the token) to also compare the result with your budget.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        opportunity = None
        opportunity_id = request.query_params.get('opportunity')
        country = request.query_params.get('country')

        if opportunity_id:
            opportunity = get_object_or_404(Opportunity, id=opportunity_id, is_active=True)
        elif not country:
            return Response(
                {'error': 'Send either opportunity=<id> or country=<name>.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        hours = request.query_params.get('hours')
        try:
            hours = float(hours) if hours not in (None, '') else None
        except ValueError:
            hours = None

        profile = None
        if request.user.is_authenticated:
            profile = StudentProfile.objects.filter(user=request.user).first()

        try:
            result = estimate_cost(
                opportunity=opportunity,
                country=country,
                city=request.query_params.get('city', ''),
                hours_per_week=hours,
                job_search_months=_int_param(request, 'job_search_months', 3, 0, 12),
                profile=profile,
            )
        except CostDataMissing as error:
            return Response({'error': str(error)}, status=status.HTTP_404_NOT_FOUND)

        return Response(result)
