
from django.contrib import admin
from .models import StudentProfile, AcademicCourse, AcademicRecord


class AcademicCourseInline(admin.TabularInline):
    model = AcademicCourse
    extra = 1


class AcademicRecordInline(admin.StackedInline):
    model = AcademicRecord
    extra = 0
    max_num = 1


@admin.register(StudentProfile)
class StudentProfileAdmin(admin.ModelAdmin):
    list_display = (
        'user',
        'field_of_study',
        'institution',
        'graduation_year'
    )

    search_fields = (
        'user__username',
        'field_of_study',
        'institution'
    )

    list_filter = ('highest_degree', 'english_test')

    inlines = [
        AcademicCourseInline,
        AcademicRecordInline,
    ]


@admin.register(AcademicCourse)
class AcademicCourseAdmin(admin.ModelAdmin):
    list_display = (
        'course_name',
        'profile',
        'category',
        'credits'
    )

    list_filter = ('category',)


@admin.register(AcademicRecord)
class AcademicRecordAdmin(admin.ModelAdmin):
    list_display = ('profile', 'thesis_completed')
