from rest_framework import serializers
from .models import AcademyCourse, AcademyEnrollment, AcademyExamAttempt


class AcademyCourseSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademyCourse
        fields = [
            'id',
            'code',
            'title',
            'category',
            'level',
            'duration_hours',
            'is_pro',
            'description',
            'modules_json',
            'exam_questions_json',
            'order',
            'is_active',
        ]


class AcademyEnrollmentSerializer(serializers.ModelSerializer):
    course_code = serializers.CharField(source='course.code', read_only=True)
    course_title = serializers.CharField(source='course.title', read_only=True)
    enrolled_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)
    updated_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)

    class Meta:
        model = AcademyEnrollment
        fields = [
            'id',
            'user',
            'course',
            'course_code',
            'course_title',
            'progress_pct',
            'completed_lessons',
            'status',
            'enrolled_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'user', 'enrolled_at', 'updated_at']


class AcademyExamAttemptSerializer(serializers.ModelSerializer):
    course_code = serializers.CharField(source='course.code', read_only=True)
    course_title = serializers.CharField(source='course.title', read_only=True)
    created_at = serializers.DateTimeField(format='%Y-%m-%d %H:%M:%S', read_only=True)

    class Meta:
        model = AcademyExamAttempt
        fields = [
            'id',
            'user',
            'course',
            'course_code',
            'course_title',
            'score_pct',
            'passed',
            'answers_json',
            'certificate_code',
            'created_at',
        ]
        read_only_fields = ['id', 'user', 'created_at']
