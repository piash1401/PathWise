from rest_framework import serializers

from opportunities.models import Opportunity

from .checklists import build_checklist
from .models import Application


class ApplicationSerializer(serializers.ModelSerializer):
    opportunity = serializers.PrimaryKeyRelatedField(
        queryset=Opportunity.objects.filter(is_active=True)
    )
    opportunity_detail = serializers.SerializerMethodField()
    effective_deadline = serializers.SerializerMethodField()
    checklist_progress = serializers.SerializerMethodField()

    class Meta:
        model = Application
        fields = [
            'id', 'opportunity', 'opportunity_detail', 'status', 'notes',
            'deadline_override', 'effective_deadline', 'applied_on',
            'checklist', 'checklist_progress', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_opportunity_detail(self, obj):
        opp = obj.opportunity
        return {
            'id': opp.id,
            'title': opp.title,
            'institution': opp.institution,
            'country': opp.country,
            'city': opp.city,
            'deadline': opp.deadline,
            'source_url': opp.source_url,
            'verification_status': opp.verification_status,
        }

    def get_effective_deadline(self, obj):
        return obj.deadline_override or obj.opportunity.deadline

    def get_checklist_progress(self, obj):
        items = obj.checklist or []
        done = sum(1 for item in items if item.get('done'))
        return {'done': done, 'total': len(items)}

    def validate_checklist(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError('Checklist must be a list.')
        if len(value) > 60:
            raise serializers.ValidationError('Checklist is too long.')

        cleaned = []
        for item in value:
            if not isinstance(item, dict):
                raise serializers.ValidationError('Each checklist item must be an object.')
            key = str(item.get('key', ''))[:40]
            label = str(item.get('label', ''))[:200]
            if not key or not label:
                raise serializers.ValidationError('Each item needs a key and a label.')
            cleaned.append({'key': key, 'label': label, 'done': bool(item.get('done'))})
        return cleaned

    def validate_notes(self, value):
        return value[:5000]

    def validate(self, attrs):
        if self.instance is None:
            request = self.context['request']
            opportunity = attrs['opportunity']
            if Application.objects.filter(user=request.user, opportunity=opportunity).exists():
                raise serializers.ValidationError(
                    {'opportunity': 'This program is already in your tracker.'}
                )
        elif 'opportunity' in attrs and attrs['opportunity'] != self.instance.opportunity:
            raise serializers.ValidationError(
                {'opportunity': 'You cannot change the program of an application.'}
            )
        return attrs

    def create(self, validated_data):
        validated_data['user'] = self.context['request'].user
        if not validated_data.get('checklist'):
            validated_data['checklist'] = build_checklist(validated_data['opportunity'].country)
        return super().create(validated_data)
