from django.urls import path

from .views import CostEstimateView, CountryCostListView

urlpatterns = [
    path('countries/', CountryCostListView.as_view()),
    path('estimate/', CostEstimateView.as_view()),
]
