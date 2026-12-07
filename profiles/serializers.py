
from decimal import Decimal, InvalidOperation

from rest_framework import serializers
from .models import StudentProfile, AcademicCourse, AcademicRecord

ALLOWED_DESTINATIONS = ['Germany', 'UK', 'Canada', 'USA']


class StudentProfileSerializer(serializers.ModelSerializer):
    profile_completion = serializers.SerializerMethodField()

    class Meta:
        model = StudentProfile
        exclude = ['user']

    def get_profile_completion(self, obj):
        sections = [
            bool(
                obj.highest_degree
                and obj.field_of_study
                and obj.institution
                and obj.graduation_year
                and obj.grade
                and obj.grade_scale
            ),
            bool(obj.annual_budget_bdt),
            bool(obj.english_test and obj.overall_score),
            bool(obj.destination_preferences),
            bool(obj.target_field or obj.skills),
        ]

        completed = sum(sections)
        return round((completed / len(sections)) * 100)

    def validate_destination_preferences(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError('Send a list of countries.')

        for country in value:
            if country not in ALLOWED_DESTINATIONS:
                raise serializers.ValidationError(
                    f'"{country}" is not a supported destination. '
                    f'Choose from: {", ".join(ALLOWED_DESTINATIONS)}.'
                )

        return list(dict.fromkeys(value))  # remove duplicates, keep order

    def validate_skills(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError('Send a list of skills.')

        cleaned = []
        for skill in value:
            if not isinstance(skill, str):
                raise serializers.ValidationError('Each skill must be text.')
            skill = skill.strip()
            if skill and len(skill) <= 40 and skill.lower() not in [s.lower() for s in cleaned]:
                cleaned.append(skill)

        return cleaned[:40]

    def validate(self, attrs):
        grade = attrs.get(
            'grade',
            self.instance.grade if self.instance else None
        )
        grade_scale = attrs.get(
            'grade_scale',
            self.instance.grade_scale if self.instance else None
        )

        if grade is not None and grade_scale:
            try:
                scale = Decimal(str(grade_scale))
            except InvalidOperation:
                raise serializers.ValidationError({
                    'grade_scale': 'Enter a valid numeric grade scale.'
                })

            if scale <= 0:
                raise serializers.ValidationError({
                    'grade_scale': 'Grade scale must be greater than zero.'
                })

            if grade < 0 or grade > scale:
                raise serializers.ValidationError({
                    'grade': 'Grade must be between zero and the grade scale.'
                })

        year = attrs.get(
            'graduation_year',
            self.instance.graduation_year if self.instance else None
        )

        if year is not None and not 1900 <= year <= 2100:
            raise serializers.ValidationError({
                'graduation_year': 'Enter a valid graduation year.'
            })

        test = attrs.get('english_test', self.instance.english_test if self.instance else '')
        score = attrs.get('overall_score', self.instance.overall_score if self.instance else None)

        if test and score is not None:
            limits = {'IELTS': (0, 9), 'TOEFL': (0, 120), 'PTE': (10, 90)}
            if test in limits:
                low, high = limits[test]
                if not low <= score <= high:
                    raise serializers.ValidationError({
                        'overall_score': f'{test} scores must be between {low} and {high}.'
                    })

        return attrs


class AcademicCourseSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicCourse
        fields = [
            'id',
            'course_name',
            'category',
            'credits',
            'grade',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']
        extra_kwargs = {
            'credits': {'min_value': Decimal('0.01')},
        }


class AcademicRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicRecord
        fields = [
            'thesis_completed',
            'thesis_title',
            'thesis_description',
        ]
