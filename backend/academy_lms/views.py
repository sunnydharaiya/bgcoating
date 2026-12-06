import datetime
import uuid
from django.utils import timezone
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from .models import AcademyCourse, AcademyEnrollment, AcademyExamAttempt
from .serializers import (
    AcademyCourseSerializer,
    AcademyEnrollmentSerializer,
    AcademyExamAttemptSerializer,
)


def get_client_ip(request):
    """Retrieve client IP behind reverse proxy / Cloudflare."""
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        return x_forwarded_for.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


def _resolve_scope(request):
    user = request.user if hasattr(request, 'user') and request.user and request.user.is_authenticated else None
    ip = get_client_ip(request)
    return user, ip


def _filter_by_scope(model_cls, user, ip):
    qs = model_cls.objects.all()
    if user:
        return qs.filter(user=user)
    if ip:
        return qs.filter(user__isnull=True, ip_address=ip)
    return qs.filter(user__isnull=True)


DEFAULT_EXAM_QUESTIONS = [
    {
        'id': 1,
        'question': 'What is the minimum permissible temperature difference between the steel surface temperature (Ts) and ambient dew point temperature (Td) prior to abrasive blasting or painting?',
        'options': [
            'Ts ≥ Td + 1.5°C',
            'Ts ≥ Td + 3.0°C (Mandatory ISO 8502-4 / SSPC rule)',
            'Ts ≥ Td + 5.0°C',
            'Ts must equal Td',
        ],
        'correct': 1,
    },
    {
        'id': 2,
        'question': 'Under SSPC-PA 2 (Level 3), what is the allowable tolerance for an individual spot DFT measurement relative to the specified Nominal DFT (NDFT)?',
        'options': [
            '70% to 130% of NDFT',
            '80% to 120% of NDFT',
            '90% to 110% of NDFT',
            'Must exactly equal 100% of NDFT',
        ],
        'correct': 1,
    },
    {
        'id': 3,
        'question': 'In the ISO 8502-9 Bresle patch method, what is the maximum recommended soluble salt contamination threshold for immersion tank coatings?',
        'options': [
            '< 20 mg/m² (or < 2 µg/cm²)',
            '< 50 mg/m²',
            '< 100 mg/m²',
            '< 250 mg/m²',
        ],
        'correct': 0,
    },
    {
        'id': 4,
        'question': 'When performing a mandatory 180° mandrel bend test on a Twin-Wire Arc TSA coupon (ISO 2063), what indicates an acceptable pass result?',
        'options': [
            'Complete spalling and delamination along the bend',
            'Micro-cracking acceptable but zero flaking or spalling from substrate',
            'Total separation of the aluminum layer',
            'Coating must melt during bending',
        ],
        'correct': 1,
    },
]

STARTER_COURSES = [
    {
        'code': 'course-1',
        'title': 'Industrial Blaster Qualification (ISO 8501-1 & SSPC-SP 10)',
        'category': 'Surface Preparation',
        'level': 'Operator Level',
        'duration_hours': 16.0,
        'is_pro': False,
        'description': (
            'Comprehensive training on abrasive blast cleaning, nozzle hypodermic pressure testing, '
            'anchor profile Rz control, Bresle soluble salt extraction, and OSHA/ISO blast safety.'
        ),
        'modules_json': [
            'Module 1: Substrate Pre-cleaning & Solvent Degreasing (SSPC-SP 1)',
            'Module 2: Abrasive Media Selection & Mesh Grading (Garnet vs. Slag vs. Grit)',
            'Module 3: Visual Cleanliness Assessment to ISO 8501-1 Sa 2.5 & Sa 3.0',
            'Module 4: Surface Profile Comparator & Needle Gauge Evaluation',
        ],
        'exam_questions_json': DEFAULT_EXAM_QUESTIONS,
        'order': 1,
        'is_active': True,
    },
    {
        'code': 'course-2',
        'title': 'Airless Spray Painter Masterclass (SSPC-PA 2 & ASTM D4541)',
        'category': 'Application & Film Control',
        'level': 'Applicator Level',
        'duration_hours': 20.0,
        'is_pro': False,
        'description': (
            'Master multi-coat liquid coating application, 68:1 airless spray pump calibration, '
            'stripe coating protocols, WFT comb measurement, and SSPC-PA 2 Level 3 DFT distribution.'
        ),
        'modules_json': [
            'Module 1: Two-Pack Mixing, Induction Time & Pot Life Management',
            'Module 2: Airless Spray Technique & Overlap Consistency',
            'Module 3: Stripe Coating Critical Geometries (Welds, Bolts, Edges)',
            'Module 4: SSPC-PA 2 DFT Compliance & Gauge Calibration',
            'Module 5: ASTM D4541 Hydraulic Pull-off Adhesion Testing',
        ],
        'exam_questions_json': DEFAULT_EXAM_QUESTIONS,
        'order': 2,
        'is_active': True,
    },
    {
        'code': 'course-3',
        'title': 'Thermal Spray Aluminium (TSA) Specialist (ISO 2063 / NORSOK M-501)',
        'category': 'Specialized Systems',
        'level': 'Specialist Level',
        'duration_hours': 24.0,
        'is_pro': True,
        'description': (
            'Advanced Twin-Wire Arc thermal spray application for high-temperature offshore flare headers, '
            'CUI piping, 180° mandrel bend testing, and silicone sealer application.'
        ),
        'modules_json': [
            'Module 1: TSA Fundamentals & Sacrificial Cathodic Protection Mechanism',
            'Module 2: Twin-Wire Arc Equipment & Electrical Arc Tuning (Volts/Amps)',
            'Module 3: Surface Preparation for TSA: Sa 3.0 White Metal & 75-100 µm Angular Rz',
            'Module 4: 180° Mandrel Bend Test & Cut-Grid Assessment',
            'Module 5: Pull-Off Adhesion Criteria (>= 7.0 MPa)',
            'Module 6: Sealer Penetration & Overcoating Windows',
        ],
        'exam_questions_json': DEFAULT_EXAM_QUESTIONS,
        'order': 3,
        'is_active': True,
    },
    {
        'code': 'course-4',
        'title': 'Coating Inspector Pre-Exam Prep (AMPP / NACE & FROSIO)',
        'category': 'Inspection & QA/QC',
        'level': 'Inspector / QA/QC',
        'duration_hours': 32.0,
        'is_pro': True,
        'description': (
            'The industry benchmark prep course for NACE Coating Inspector Program (CIP Levels 1, 2, 3) '
            'and FROSIO certifications covering corrosion science, standards, and ITP formulation.'
        ),
        'modules_json': [
            'Module 1: Corrosion Chemistry & Environmental Classification (ISO 12944-2)',
            'Module 2: Psychrometric Readings & Dew Point Delta Calculations',
            'Module 3: Visual Standards (SSPC-VIS 1 / ISO 8501-1)',
            'Module 4: Non-Destructive Testing (DFT, Holiday Spark, Pinhole)',
            'Module 5: Destructive Adhesion & Cross-Hatch Evaluation',
            'Module 6: Quality Documentation & Daily CIR Inspection Records',
        ],
        'exam_questions_json': DEFAULT_EXAM_QUESTIONS,
        'order': 4,
        'is_active': True,
    },
]


def _seed_starter_courses():
    """Populate starter LMS courses if none exist yet."""
    for item in STARTER_COURSES:
        AcademyCourse.objects.get_or_create(code=item['code'], defaults=item)


def _resolve_course(raw_course):
    if isinstance(raw_course, AcademyCourse):
        return raw_course
    if raw_course is None or raw_course == '':
        return None
    if isinstance(raw_course, int) or (isinstance(raw_course, str) and raw_course.isdigit()):
        return AcademyCourse.objects.filter(id=int(raw_course)).first()
    return AcademyCourse.objects.filter(code=str(raw_course)).first()


def _compute_progress(course, completed_lessons):
    total = len(course.modules_json or [])
    unique_completed = sorted({int(i) for i in (completed_lessons or []) if isinstance(i, int) or str(i).isdigit()})
    if total <= 0:
        pct = 0.0
    else:
        valid = [i for i in unique_completed if 0 <= i < total]
        pct = round((len(valid) / total) * 100.0, 1)
    if pct >= 100.0:
        st = 'Completed'
    elif pct > 0.0:
        st = 'In Progress'
    else:
        st = 'Enrolled'
    return unique_completed, pct, st


class AcademyCourseViewSet(viewsets.ReadOnlyModelViewSet):
    """Public/authenticated catalog of accredited Academy LMS courses."""
    serializer_class = AcademyCourseSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        if AcademyCourse.objects.count() == 0:
            _seed_starter_courses()
        return AcademyCourse.objects.filter(is_active=True).order_by('order', 'id')


class AcademyEnrollmentViewSet(viewsets.ModelViewSet):
    """Course enrollments and lesson completion tracking for user or guest IP."""
    serializer_class = AcademyEnrollmentSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        user, ip = _resolve_scope(self.request)
        return _filter_by_scope(AcademyEnrollment, user, ip).select_related('course')

    def create(self, request, *args, **kwargs):
        user, ip = _resolve_scope(request)
        course = _resolve_course(request.data.get('course') or request.data.get('course_code'))
        if not course:
            return Response({'detail': 'Valid course is required.'}, status=status.HTTP_400_BAD_REQUEST)

        existing = _filter_by_scope(AcademyEnrollment, user, ip).filter(course=course).first()
        completed_lessons = request.data.get('completed_lessons')
        if existing:
            if completed_lessons is not None:
                cleaned, pct, st = _compute_progress(course, completed_lessons)
                existing.completed_lessons = cleaned
                existing.progress_pct = pct
                existing.status = st
                existing.save()
            return Response(self.get_serializer(existing).data, status=status.HTTP_200_OK)

        cleaned, pct, st = _compute_progress(course, completed_lessons or [])
        enrollment = AcademyEnrollment.objects.create(
            user=user,
            ip_address=ip,
            course=course,
            completed_lessons=cleaned,
            progress_pct=pct,
            status=st,
        )
        return Response(self.get_serializer(enrollment).data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()
        completed_lessons = request.data.get('completed_lessons')
        if completed_lessons is not None:
            cleaned, pct, st = _compute_progress(instance.course, completed_lessons)
            instance.completed_lessons = cleaned
            instance.progress_pct = pct
            instance.status = st
        if 'progress_pct' in request.data and completed_lessons is None:
            instance.progress_pct = float(request.data['progress_pct'])
        if 'status' in request.data and completed_lessons is None:
            instance.status = request.data['status']
        instance.save()
        return Response(self.get_serializer(instance).data, status=status.HTTP_200_OK)


class AcademyExamAttemptViewSet(viewsets.ModelViewSet):
    """Exam submissions, automated grading, and certificate code generation."""
    serializer_class = AcademyExamAttemptSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        user, ip = _resolve_scope(self.request)
        return _filter_by_scope(AcademyExamAttempt, user, ip).select_related('course')

    def create(self, request, *args, **kwargs):
        user, ip = _resolve_scope(request)
        course = _resolve_course(request.data.get('course') or request.data.get('course_code'))
        if not course:
            return Response({'detail': 'Valid course is required.'}, status=status.HTTP_400_BAD_REQUEST)

        answers = request.data.get('answers_json') or {}
        questions = course.exam_questions_json or []

        if questions:
            correct_count = 0
            for q in questions:
                q_id = str(q.get('id'))
                if q_id in answers and answers[q_id] == q.get('correct'):
                    correct_count += 1
                elif q.get('id') in answers and answers[q.get('id')] == q.get('correct'):
                    correct_count += 1
            score_pct = round((correct_count / len(questions)) * 100.0, 1)
            passed = score_pct >= 75.0
        else:
            score_pct = float(request.data.get('score_pct', 0.0))
            passed = bool(request.data.get('passed', score_pct >= 75.0))

        cert_code = ''
        if passed:
            slug = course.code.upper().replace('-', '')
            cert_code = f"BG-LMS-{slug}-{uuid.uuid4().hex[:6].upper()}"

        attempt = AcademyExamAttempt.objects.create(
            user=user,
            ip_address=ip,
            course=course,
            score_pct=score_pct,
            passed=passed,
            answers_json=answers,
            certificate_code=cert_code,
        )

        # Ensure enrollment exists if user/guest submits an exam
        enrollment = _filter_by_scope(AcademyEnrollment, user, ip).filter(course=course).first()
        if not enrollment:
            AcademyEnrollment.objects.create(
                user=user,
                ip_address=ip,
                course=course,
                progress_pct=100.0 if passed else 0.0,
                completed_lessons=list(range(len(course.modules_json or []))) if passed else [],
                status='Completed' if passed else 'In Progress',
            )

        return Response(self.get_serializer(attempt).data, status=status.HTTP_201_CREATED)


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def claim_guest_data(request):
    """Attach guest-created Academy LMS enrollments and exam attempts to the authenticated user."""
    ip = get_client_ip(request)
    recent_threshold = timezone.now() - datetime.timedelta(hours=24)
    data = request.data if isinstance(request.data, dict) else {}
    enrollment_ids = [
        int(i) for i in data.get('enrollment_ids', [])
        if isinstance(i, int) or (isinstance(i, str) and str(i).isdigit())
    ]
    attempt_ids = [
        int(i) for i in data.get('attempt_ids', [])
        if isinstance(i, int) or (isinstance(i, str) and str(i).isdigit())
    ]

    claimed_total = 0

    # Claim enrollments without duplicating (user, course)
    existing_course_ids = set(
        AcademyEnrollment.objects.filter(user=request.user).values_list('course_id', flat=True)
    )
    guest_enrollments = AcademyEnrollment.objects.filter(user__isnull=True)
    if enrollment_ids:
        qs_e = guest_enrollments.filter(id__in=enrollment_ids)
        if existing_course_ids:
            qs_e = qs_e.exclude(course_id__in=existing_course_ids)
        for enr in qs_e:
            enr.user = request.user
            enr.save(update_fields=['user', 'updated_at'])
            existing_course_ids.add(enr.course_id)
            claimed_total += 1

    if ip:
        qs_e_ip = guest_enrollments.filter(ip_address=ip, updated_at__gte=recent_threshold)
        if existing_course_ids:
            qs_e_ip = qs_e_ip.exclude(course_id__in=existing_course_ids)
        for enr in qs_e_ip:
            enr.user = request.user
            enr.save(update_fields=['user', 'updated_at'])
            existing_course_ids.add(enr.course_id)
            claimed_total += 1

    # Claim exam attempts
    if attempt_ids:
        claimed_total += AcademyExamAttempt.objects.filter(
            id__in=attempt_ids, user__isnull=True
        ).update(user=request.user)

    if ip:
        claimed_total += AcademyExamAttempt.objects.filter(
            ip_address=ip, user__isnull=True, created_at__gte=recent_threshold
        ).update(user=request.user)

    return Response({'status': 'success', 'claimed_count': claimed_total}, status=status.HTTP_200_OK)
