from django.contrib import admin
from .models import (
    ContractorSite,
    ContractorProject,
    ContractorEmployee,
    ContractorAsset,
    ContractorConsumable,
    ContractorDailyLog,
    ContractorStockTransaction,
)


@admin.register(ContractorSite)
class ContractorSiteAdmin(admin.ModelAdmin):
    list_display = ('site_code', 'name', 'city', 'status', 'user', 'updated_at')
    list_filter = ('status', 'city')
    search_fields = ('site_code', 'name', 'city')


@admin.register(ContractorProject)
class ContractorProjectAdmin(admin.ModelAdmin):
    list_display = ('code', 'name', 'client', 'site_name', 'total_area', 'completed_prep', 'completed_coat', 'status', 'user')
    list_filter = ('status', 'active_dpr')
    search_fields = ('code', 'name', 'client', 'site_name')


@admin.register(ContractorEmployee)
class ContractorEmployeeAdmin(admin.ModelAdmin):
    list_display = ('emp_code', 'name', 'role', 'site_name', 'daily_wage', 'monthly_ctc', 'status', 'user')
    list_filter = ('role', 'status')
    search_fields = ('emp_code', 'name', 'role', 'site_name', 'qualification')


@admin.register(ContractorAsset)
class ContractorAssetAdmin(admin.ModelAdmin):
    list_display = ('asset_code', 'name', 'category', 'serial_no', 'site_name', 'status')
    list_filter = ('category', 'status')
    search_fields = ('asset_code', 'name', 'serial_no', 'site_name')


@admin.register(ContractorConsumable)
class ContractorConsumableAdmin(admin.ModelAdmin):
    list_display = ('item_code', 'name', 'item_type', 'current_stock', 'unit', 'site_name', 'status')
    list_filter = ('item_type', 'status')
    search_fields = ('item_code', 'name', 'site_name')


@admin.register(ContractorDailyLog)
class ContractorDailyLogAdmin(admin.ModelAdmin):
    list_display = ('log_code', 'log_date', 'action', 'site_name', 'log_type', 'prep_area', 'coat_area', 'user')
    list_filter = ('log_type', 'log_date')
    search_fields = ('log_code', 'action', 'details', 'site_name')


@admin.register(ContractorStockTransaction)
class ContractorStockTransactionAdmin(admin.ModelAdmin):
    list_display = ('tx_code', 'item_name', 'transaction_type', 'quantity', 'unit', 'site_name', 'date_label')
    list_filter = ('transaction_type',)
    search_fields = ('tx_code', 'item_name', 'client_ref', 'site_name', 'note')
