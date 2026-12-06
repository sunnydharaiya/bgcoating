from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    ContractorWorkspaceViewSet,
    ContractorSiteViewSet,
    ContractorProjectViewSet,
    ContractorEmployeeViewSet,
    ContractorAssetViewSet,
    ContractorConsumableViewSet,
    ContractorDailyLogViewSet,
    ContractorStockTransactionViewSet,
)

router = DefaultRouter()
router.register(r'workspace', ContractorWorkspaceViewSet, basename='contractor-workspace')
router.register(r'sites', ContractorSiteViewSet, basename='contractor-site')
router.register(r'projects', ContractorProjectViewSet, basename='contractor-project')
router.register(r'workforce', ContractorEmployeeViewSet, basename='contractor-workforce')
router.register(r'assets', ContractorAssetViewSet, basename='contractor-asset')
router.register(r'consumables', ContractorConsumableViewSet, basename='contractor-consumable')
router.register(r'daily-logs', ContractorDailyLogViewSet, basename='contractor-daily-log')
router.register(r'stock-transactions', ContractorStockTransactionViewSet, basename='contractor-stock-transaction')

urlpatterns = [
    path('', include(router.urls)),
]
