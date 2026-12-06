from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import TsaRecordViewSet

router = DefaultRouter()
router.register(r'records', TsaRecordViewSet, basename='tsa-record')

urlpatterns = [
    path('', include(router.urls)),
]
