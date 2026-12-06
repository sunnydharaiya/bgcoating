from django.db import models
from django.contrib.auth.models import User


class AcademyCourse(models.Model):
    """Accredited industrial coating & corrosion LMS course."""
    code = models.CharField(max_length=50, unique=True, db_index=True)
    title = models.CharField(max_length=255)
    category = models.CharField(max_length=120, db_index=True)
    level = models.CharField(max_length=80, default='Operator Level')
    duration_hours = models.FloatField(default=8.0)
    is_pro = models.BooleanField(default=False)
    description = models.TextField(blank=True)
    modules_json = models.JSONField(default=list, blank=True)
    exam_questions_json = models.JSONField(default=list, blank=True)
    order = models.PositiveIntegerField(default=0, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        ordering = ['order', 'id']
        verbose_name = 'Academy Course'
        verbose_name_plural = 'Academy Courses'

    def __str__(self):
        return f"[{self.code}] {self.title}"


class AcademyEnrollment(models.Model):
    """User or guest enrollment and lesson completion progress for a course."""
    STATUS_CHOICES = [
        ('Enrolled', 'Enrolled'),
        ('In Progress', 'In Progress'),
        ('Completed', 'Completed'),
    ]

    user = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='academy_enrollments'
    )
    ip_address = models.GenericIPAddressField(null=True, blank=True, db_index=True)
    course = models.ForeignKey(
        AcademyCourse, on_delete=models.CASCADE, related_name='enrollments'
    )
    progress_pct = models.FloatField(default=0.0)
    completed_lessons = models.JSONField(default=list, blank=True)
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='Enrolled')
    enrolled_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at', '-id']
        verbose_name = 'Academy Enrollment'
        verbose_name_plural = 'Academy Enrollments'

    def __str__(self):
        owner = self.user.username if self.user else (self.ip_address or 'Guest')
        return f"{owner} -> {self.course.code} ({self.progress_pct:.0f}%)"


class AcademyExamAttempt(models.Model):
    """Exam attempt record and digital certificate code when passed."""
    user = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='academy_exam_attempts'
    )
    ip_address = models.GenericIPAddressField(null=True, blank=True, db_index=True)
    course = models.ForeignKey(
        AcademyCourse, on_delete=models.CASCADE, related_name='exam_attempts'
    )
    score_pct = models.FloatField(default=0.0)
    passed = models.BooleanField(default=False)
    answers_json = models.JSONField(default=dict, blank=True)
    certificate_code = models.CharField(max_length=64, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']
        verbose_name = 'Academy Exam Attempt'
        verbose_name_plural = 'Academy Exam Attempts'

    def __str__(self):
        owner = self.user.username if self.user else (self.ip_address or 'Guest')
        result = 'PASS' if self.passed else 'FAIL'
        return f"{owner} | {self.course.code} | {self.score_pct:.0f}% ({result})"
