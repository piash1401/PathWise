from django.conf import settings
from django.db import models

from opportunities.models import Opportunity


class Application(models.Model):

    STATUS_CHOICES = [
        ('shortlisted', 'Shortlisted'),
        ('preparing', 'Preparing documents'),
        ('applied', 'Applied'),
        ('interview', 'Interview'),
        ('offer', 'Offer received'),
        ('rejected', 'Rejected'),
        ('withdrawn', 'Withdrawn'),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='applications'
    )
    opportunity = models.ForeignKey(
        Opportunity,
        on_delete=models.CASCADE,
        related_name='applications'
    )

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='shortlisted')
    notes = models.TextField(blank=True)
    deadline_override = models.DateField(null=True, blank=True)
    applied_on = models.DateField(null=True, blank=True)
    checklist = models.JSONField(default=list, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'opportunity'],
                name='unique_user_opportunity_application'
            )
        ]

    def __str__(self):
        return f'{self.user} - {self.opportunity.title} ({self.status})'
