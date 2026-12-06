from django.contrib import admin
from .models import AcademyCourse, AcademyEnrollment, AcademyExamAttempt


@admin.register(AcademyCourse)
class AcademyCourseAdmin(admin.ModelAdmin):
    list_display = ('code', 'title', 'category', 'level', 'duration_hours', 'is_pro', 'order', 'is_active')
    list_filter = ('category', 'level', 'is_pro', 'is_active')
    search_fields = ('code', 'title', 'description')
    ordering = ('order', 'id')


@admin.register(AcademyEnrollment)
class AcademyEnrollmentAdmin(admin.ModelAdmin):
    list_display = ('course', 'user', 'ip_address', 'progress_pct', 'status', 'updated_at')
    list_filter = ('status', 'course')
    search_fields = ('course__code', 'course__title', 'user__username', 'ip_address')


@admin.register(AcademyExamAttempt)
class AcademyExamAttemptAdmin(admin.ModelAdmin):
    list_display = ('course', 'user', 'ip_address', 'score_pct', 'passed', 'certificate_code', 'created_at')
    list_filter = ('passed', 'course')
    search_fields = ('course__code', 'certificate_code', 'user__username', 'ip_address')
