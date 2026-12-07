
from django.shortcuts import get_object_or_404

from rest_framework import generics, permissions
from rest_framework.exceptions import ValidationError

from .models import StudentProfile, AcademicCourse, AcademicRecord
from .serializers import (
    StudentProfileSerializer,
    AcademicCourseSerializer,
    AcademicRecordSerializer,
)


class StudentProfileListCreateView(generics.ListCreateAPIView):
    serializer_class = StudentProfileSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return StudentProfile.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        if StudentProfile.objects.filter(user=self.request.user).exists():
            raise ValidationError(
                "You already have a profile. Please update it instead."
            )

        serializer.save(user=self.request.user)


class StudentProfileDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = StudentProfileSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return get_object_or_404(
            StudentProfile,
            user=self.request.user
        )


class AcademicCourseListCreateView(generics.ListCreateAPIView):
    serializer_class = AcademicCourseSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return AcademicCourse.objects.filter(
            profile__user=self.request.user
        )

    def perform_create(self, serializer):
        profile = get_object_or_404(
            StudentProfile,
            user=self.request.user
        )
        serializer.save(profile=profile)


class AcademicCourseDetailView(
    generics.RetrieveUpdateDestroyAPIView
):
    serializer_class = AcademicCourseSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return AcademicCourse.objects.filter(
            profile__user=self.request.user
        )


class AcademicRecordView(generics.RetrieveUpdateAPIView):
    serializer_class = AcademicRecordSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        profile = get_object_or_404(
            StudentProfile,
            user=self.request.user
        )

        record, created = AcademicRecord.objects.get_or_create(
            profile=profile
        )

        return record