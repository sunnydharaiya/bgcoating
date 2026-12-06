from rest_framework import serializers
from .models import (
    ContractorSite,
    ContractorProject,
    ContractorEmployee,
    ContractorAsset,
    ContractorConsumable,
    ContractorDailyLog,
    ContractorStockTransaction,
)


class ContractorSiteSerializer(serializers.ModelSerializer):
    created_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)
    updated_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)

    class Meta:
        model = ContractorSite
        fields = ['id', 'user', 'site_code', 'name', 'city', 'status', 'created_at', 'updated_at']
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']


class ContractorProjectSerializer(serializers.ModelSerializer):
    created_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)
    updated_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)

    class Meta:
        model = ContractorProject
        fields = [
            'id', 'user', 'project_code', 'code', 'name', 'client', 'site_name',
            'status', 'start_date', 'target_end_date', 'total_area',
            'completed_prep', 'completed_coat', 'active_dpr', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']


class ContractorEmployeeSerializer(serializers.ModelSerializer):
    created_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)
    updated_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)

    class Meta:
        model = ContractorEmployee
        fields = [
            'id', 'user', 'emp_code', 'name', 'role', 'site_name',
            'daily_wage', 'monthly_ctc', 'status', 'qualification', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']


class ContractorAssetSerializer(serializers.ModelSerializer):
    created_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)
    updated_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)

    class Meta:
        model = ContractorAsset
        fields = [
            'id', 'user', 'asset_code', 'name', 'category', 'serial_no',
            'site_name', 'status', 'last_service', 'next_service', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']


class ContractorConsumableSerializer(serializers.ModelSerializer):
    created_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)
    updated_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)

    class Meta:
        model = ContractorConsumable
        fields = [
            'id', 'user', 'item_code', 'name', 'item_type', 'unit',
            'current_stock', 'threshold', 'site_name', 'status', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']


class ContractorDailyLogSerializer(serializers.ModelSerializer):
    created_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)
    updated_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)

    class Meta:
        model = ContractorDailyLog
        fields = [
            'id', 'user', 'log_code', 'log_date', 'action', 'details',
            'site_name', 'log_type', 'project', 'prep_area', 'coat_area',
            'hours', 'manpower', 'notes', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']


class ContractorStockTransactionSerializer(serializers.ModelSerializer):
    created_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)
    updated_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)

    class Meta:
        model = ContractorStockTransaction
        fields = [
            'id', 'user', 'tx_code', 'item_name', 'transaction_type',
            'quantity', 'unit', 'client_ref', 'site_name', 'note',
            'date_label', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']
