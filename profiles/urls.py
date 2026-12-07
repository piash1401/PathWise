from django.urls import path

from .auth_views import RegisterView, LoginView, LogoutView
from .document_views import CVImportView, DocumentReviewView
from .views import (
    StudentProfileListCreateView,
    StudentProfileDetailView,
    AcademicCourseListCreateView,
    AcademicCourseDetailView,
    AcademicRecordView,
)

urlpatterns = [
    path('auth/register/', RegisterView.as_view()),
    path('auth/login/', LoginView.as_view()),
    path('auth/logout/', LogoutView.as_view()),

    path('profiles/', StudentProfileListCreateView.as_view()),
    path('profiles/me/', StudentProfileDetailView.as_view()),
    path('profiles/import-cv/', CVImportView.as_view()),

    path('documents/review/', DocumentReviewView.as_view()),

    path('academic-courses/', AcademicCourseListCreateView.as_view()),
    path('academic-courses/<int:pk>/', AcademicCourseDetailView.as_view()),

    path('academic-record/', AcademicRecordView.as_view()),
]
