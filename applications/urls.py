from django.urls import path

from .views import ApplicationDetailView, ApplicationListCreateView

urlpatterns = [
    path('', ApplicationListCreateView.as_view()),
    path('<int:pk>/', ApplicationDetailView.as_view()),
]
