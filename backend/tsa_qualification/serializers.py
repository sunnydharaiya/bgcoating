from rest_framework import serializers
from .models import TsaRecord


class TsaRecordSerializer(serializers.ModelSerializer):
    """Serializer for TSA qualification dossiers and drafts."""
    username = serializers.CharField(source='user.username', read_only=True)
    created_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)
    updated_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)

    class Meta:
        model = TsaRecord
        fields = [
            'id',
            'user',
            'username',
            'rep_no',
            'operator_name',
            'category',
            'civil_id',
            'project_name',
            'proj_no',
            'client',
            'contractor',
            'location',
            'qualification_card_no',
            'qualification_date',
            'next_assessment_date',
            'overall_score',
            'verdict',
            'status',
            'revision',
            'is_active_draft',
            'data',
            'notes',
            'ip_address',
            'user_agent',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'user', 'username', 'ip_address', 'user_agent', 'created_at', 'updated_at']
