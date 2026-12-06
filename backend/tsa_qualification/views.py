import uuid
import datetime
from django.utils import timezone
from django.db.models import Q
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import TsaRecord
from .serializers import TsaRecordSerializer


def get_client_ip(request):
    """Retrieve client IP behind reverse proxy / Cloudflare."""
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        return x_forwarded_for.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


class TsaRecordViewSet(viewsets.ModelViewSet):
    """REST API for saving, querying, and managing TSA Operator Qualification dossiers and active drafts."""
    queryset = TsaRecord.objects.all()
    serializer_class = TsaRecordSerializer
    permission_classes = [permissions.AllowAny]

    def _scope_queryset(self, qs):
        user = self.request.user if hasattr(self.request, 'user') and self.request.user and self.request.user.is_authenticated else None
        if user:
            return qs.filter(user=user)
        ip = get_client_ip(self.request)
        if ip:
            return qs.filter(user__isnull=True, ip_address=ip)
        return qs.filter(user__isnull=True)

    def get_queryset(self):
        qs = self._scope_queryset(TsaRecord.objects.all())

        is_draft = self.request.query_params.get('is_active_draft')
        if is_draft is not None:
            qs = qs.filter(is_active_draft=(is_draft.lower() in ['true', '1', 'yes']))
        else:
            qs = qs.filter(is_active_draft=False)

        rec_status = self.request.query_params.get('status')
        if rec_status:
            qs = qs.filter(status__iexact=rec_status)

        rec_verdict = self.request.query_params.get('verdict')
        if rec_verdict:
            qs = qs.filter(verdict__iexact=rec_verdict)

        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(rep_no__icontains=search) |
                Q(operator_name__icontains=search) |
                Q(civil_id__icontains=search) |
                Q(project_name__icontains=search) |
                Q(proj_no__icontains=search) |
                Q(client__icontains=search) |
                Q(contractor__icontains=search) |
                Q(qualification_card_no__icontains=search)
            )

        limit = self.request.query_params.get('limit')
        if limit and limit.isdigit():
            qs = qs[:int(limit)]

        return qs

    def perform_create(self, serializer):
        user = self.request.user if hasattr(self.request, 'user') and self.request.user and self.request.user.is_authenticated else None
        ip = get_client_ip(self.request)
        ua = self.request.META.get('HTTP_USER_AGENT', '')
        rep_no = serializer.validated_data.get('rep_no')
        if not rep_no:
            rep_no = f"BG-TSA-{uuid.uuid4().hex[:8].upper()}"
        serializer.save(user=user, ip_address=ip, user_agent=ua, rep_no=rep_no)

    @action(detail=False, methods=['get', 'post', 'delete'], url_path='draft')
    def handle_draft(self, request):
        """Get, save, or clear the single active working draft for this user/session."""
        user = request.user if hasattr(request, 'user') and request.user and request.user.is_authenticated else None
        ip = get_client_ip(request)
        draft_qs = TsaRecord.objects.filter(is_active_draft=True)
        if user:
            draft_qs = draft_qs.filter(user=user)
        elif ip:
            draft_qs = draft_qs.filter(user__isnull=True, ip_address=ip)
        else:
            draft_qs = draft_qs.filter(user__isnull=True)

        if request.method == 'GET':
            draft = draft_qs.first()
            if not draft:
                return Response({'detail': 'No active draft found'}, status=status.HTTP_404_NOT_FOUND)
            return Response(self.get_serializer(draft).data, status=status.HTTP_200_OK)

        if request.method == 'DELETE':
            deleted_count, _ = draft_qs.delete()
            return Response({'status': 'draft_cleared', 'deleted_count': deleted_count}, status=status.HTTP_200_OK)

        # POST upsert working draft
        payload_data = request.data.get('data', request.data)
        nested = payload_data if isinstance(payload_data, dict) else {}

        def _pick(top_key, *nested_keys, default=''):
            val = request.data.get(top_key)
            if val not in (None, ''):
                return val
            for nk in nested_keys:
                nval = nested.get(nk)
                if nval not in (None, ''):
                    return nval
            return default

        rep_no = _pick('rep_no', 'repNo', 'f-rep-no')
        operator_name = _pick('operator_name', 'operatorName', 'f-name')
        category = _pick('category', 'f-category', default='TSA Operator')
        civil_id = _pick('civil_id', 'civilId', 'f-civil')
        project_name = _pick('project_name', 'projectName', 'f-proj')
        proj_no = _pick('proj_no', 'projNo', 'f-proj-no')
        client = _pick('client', 'f-client')
        contractor = _pick('contractor', 'f-contractor')
        location = _pick('location', 'f-location')
        qualification_card_no = _pick('qualification_card_no', 'qualificationCardNo', 'f-qual-card')
        qualification_date = _pick('qualification_date', 'qualificationDate', 'f-qual-date', default=None)
        next_assessment_date = _pick('next_assessment_date', 'nextAssessmentDate', 'f-next-date', default=None)
        overall_score = _pick('overall_score', 'overallScore', 'overall', default=0.0)
        verdict = _pick('verdict', 'verdict', default='PENDING')
        rec_status = _pick('status', 'status', 'f-status', default='Draft')
        revision = _pick('revision', 'repRev', 'f-rev', default='R0')

        draft = draft_qs.first()
        if not draft:
            draft = TsaRecord(
                user=user,
                ip_address=ip,
                user_agent=request.META.get('HTTP_USER_AGENT', ''),
                rep_no=rep_no or f"DRAFT-TSA-{uuid.uuid4().hex[:8].upper()}",
                is_active_draft=True,
            )

        if rep_no:
            draft.rep_no = rep_no
        if operator_name:
            draft.operator_name = operator_name
        if category:
            draft.category = category
        if civil_id:
            draft.civil_id = civil_id
        if project_name:
            draft.project_name = project_name
        if proj_no:
            draft.proj_no = proj_no
        if client:
            draft.client = client
        if contractor:
            draft.contractor = contractor
        if location:
            draft.location = location
        if qualification_card_no:
            draft.qualification_card_no = qualification_card_no
        if qualification_date:
            try:
                draft.qualification_date = qualification_date
            except Exception:
                pass
        if next_assessment_date:
            try:
                draft.next_assessment_date = next_assessment_date
            except Exception:
                pass
        try:
            draft.overall_score = float(overall_score)
        except (ValueError, TypeError):
            pass
        if verdict:
            draft.verdict = verdict
        if rec_status:
            draft.status = rec_status
        if revision:
            draft.revision = revision
        draft.data = payload_data
        draft.save()

        return Response(self.get_serializer(draft).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='claim-guest-reports', permission_classes=[permissions.IsAuthenticated])
    def claim_guest_reports(self, request):
        """Attach guest TSA qualification dossiers and drafts to the newly authenticated user."""
        report_ids = request.data.get('report_ids', [])
        claimed_count = 0
        ip = get_client_ip(request)

        if report_ids and isinstance(report_ids, list):
            valid_ids = [i for i in report_ids if isinstance(i, int) or (isinstance(i, str) and str(i).isdigit())]
            if valid_ids:
                claimed_count += TsaRecord.objects.filter(id__in=valid_ids, user__isnull=True).update(user=request.user)

        recent_threshold = timezone.now() - datetime.timedelta(hours=24)
        if ip:
            claimed_count += TsaRecord.objects.filter(
                ip_address=ip,
                user__isnull=True,
                updated_at__gte=recent_threshold,
            ).update(user=request.user)

        return Response({'status': 'success', 'claimed_count': claimed_count}, status=status.HTTP_200_OK)
