
from django.db import models
from django.conf import settings


class StudentProfile(models.Model):

    DESTINATION_CHOICES = [
        ('Germany', 'Germany'),
        ('UK', 'United Kingdom'),
        ('Canada', 'Canada'),
        ('USA', 'United States'),
    ]

    ENGLISH_TEST_CHOICES = [
        ('IELTS', 'IELTS'),
        ('TOEFL', 'TOEFL'),
        ('PTE', 'PTE'),
        ('Other', 'Other'),
    ]

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='student_profile'
    )

    # Academic background
    highest_degree = models.CharField(max_length=100)
    field_of_study = models.CharField(max_length=150)
    institution = models.CharField(max_length=200)
    graduation_year = models.PositiveIntegerField()
    grade = models.DecimalField(max_digits=5, decimal_places=2)
    grade_scale = models.CharField(max_length=20)

    # English test scores
    english_test = models.CharField(
        max_length=20,
        choices=ENGLISH_TEST_CHOICES,
        blank=True
    )
    overall_score = models.DecimalField(
        max_digits=4,
        decimal_places=2,
        null=True,
        blank=True
    )

    # Financial information (BDT)
    annual_budget_bdt = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )
    savings_bdt = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )
    family_support_bdt = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )
    education_loan_bdt = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    # Destination preferences
    destination_preferences = models.JSONField(default=list)

    # Extra details (filled in by the form or imported from a CV)
    phone = models.CharField(max_length=30, blank=True)
    target_field = models.CharField(max_length=150, blank=True)
    skills = models.JSONField(default=list, blank=True)
    work_experience_months = models.PositiveIntegerField(default=0)
    intake_preference = models.CharField(max_length=20, blank=True)
    profile_source = models.CharField(
        max_length=10,
        choices=[('form', 'Form'), ('cv', 'CV import')],
        default='form'
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user.username}'s Profile"


class AcademicCourse(models.Model):

    CATEGORY_CHOICES = [
        ('mathematics', 'Mathematics'),
        ('algorithms', 'Algorithms and Complexity'),
        ('programming', 'Programming'),
        ('software_technology', 'Software Technology'),
        ('information_systems', 'Information Systems'),
        ('other', 'Other'),
    ]

    profile = models.ForeignKey(
        StudentProfile,
        on_delete=models.CASCADE,
        related_name='academic_courses'
    )

    course_name = models.CharField(max_length=200)

    category = models.CharField(
        max_length=30,
        choices=CATEGORY_CHOICES
    )

    credits = models.DecimalField(
        max_digits=5,
        decimal_places=2
    )

    grade = models.CharField(max_length=20, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.course_name} - {self.profile.user.username}"


class AcademicRecord(models.Model):

    profile = models.OneToOneField(
        StudentProfile,
        on_delete=models.CASCADE,
        related_name='academic_record'
    )

    thesis_completed = models.BooleanField(null=True, blank=True)

    thesis_title = models.CharField(
        max_length=255,
        blank=True
    )

    thesis_description = models.TextField(blank=True)

    def __str__(self):
        return f"Academic record - {self.profile.user.username}"
