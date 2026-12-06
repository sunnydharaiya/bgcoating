from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AcademyCourseViewSet,
    AcademyEnrollmentViewSet,
    AcademyExamAttemptViewSet,
    claim_guest_data,
)

router = DefaultRouter()
router.register(r'courses', AcademyCourseViewSet, basename='academy-course')
router.register(r'enrollments', AcademyEnrollmentViewSet, basename='academy-enrollment')
router.register(r'exam-attempts', AcademyExamAttemptViewSet, basename='academy-exam-attempt')

urlpatterns = [
    path('claim-guest-data/', claim_guest_data, name='academy-claim-guest-data'),
    path('', include(router.urls)),
]
