from rest_framework import generics, permissions

from .models import Application
from .serializers import ApplicationSerializer


class ApplicationListCreateView(generics.ListCreateAPIView):
    serializer_class = ApplicationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return (
            Application.objects
            .filter(user=self.request.user)
            .select_related('opportunity')
        )


class ApplicationDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ApplicationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # Students can only ever see and change their own applications.
        return (
            Application.objects
            .filter(user=self.request.user)
            .select_related('opportunity')
        )
