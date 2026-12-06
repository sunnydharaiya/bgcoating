import datetime
from django.utils import timezone
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import (
    ContractorSite,
    ContractorProject,
    ContractorEmployee,
    ContractorAsset,
    ContractorConsumable,
    ContractorDailyLog,
    ContractorStockTransaction,
)
from .serializers import (
    ContractorSiteSerializer,
    ContractorProjectSerializer,
    ContractorEmployeeSerializer,
    ContractorAssetSerializer,
    ContractorConsumableSerializer,
    ContractorDailyLogSerializer,
    ContractorStockTransactionSerializer,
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


def _seed_starter_workspace(user, ip):
    """Populate initial contractor workspace entities once for a new user/guest session."""
    sites_seed = [
        ('SIT-1', 'Hazira Offshore Yard', 'Surat', 'Active'),
        ('SIT-2', 'Dolvi Marine Terminal', 'Dolvi', 'Active'),
        ('SIT-3', 'Dahej Jetty Tank Farm', 'Dahej', 'Active'),
        ('SIT-4', 'Mundra Port Berth 4', 'Mundra', 'Active'),
        ('SIT-5', 'Vadodara Petrochem Complex', 'Vadodara', 'Active'),
    ]
    for code, name, city, st in sites_seed:
        ContractorSite.objects.create(
            user=user, ip_address=ip, site_code=code, name=name, city=city, status=st
        )

    projects_seed = [
        {
            'project_code': 'PRJ-101', 'code': 'DM-CC-S1',
            'name': 'L&T Hazira Yard Structural Blast & Paint',
            'client': 'L&T Hydrocarbon', 'site_name': 'Hazira Offshore Yard',
            'status': 'Active', 'start_date': '2026-06-01', 'target_end_date': '2026-11-30',
            'total_area': 14500, 'completed_prep': 3200, 'completed_coat': 2850, 'active_dpr': True,
        },
        {
            'project_code': 'PRJ-102', 'code': 'JSW-BF3',
            'name': 'JSW Steel Blast Furnace Gas Line Refurbishment',
            'client': 'JSW Steel Ltd.', 'site_name': 'Dolvi Marine Terminal',
            'status': 'Active', 'start_date': '2026-06-15', 'target_end_date': '2026-12-31',
            'total_area': 22000, 'completed_prep': 4100, 'completed_coat': 3900, 'active_dpr': False,
        },
        {
            'project_code': 'PRJ-103', 'code': 'ONGC-FL-02',
            'name': 'ONGC Offshore Flare Header TSA System',
            'client': 'ONGC India', 'site_name': 'Dahej Jetty Tank Farm',
            'status': 'Planned', 'start_date': '2026-07-15', 'target_end_date': '2027-01-20',
            'total_area': 8600, 'completed_prep': 0, 'completed_coat': 0, 'active_dpr': False,
        },
    ]
    created_projects = []
    for p in projects_seed:
        created_projects.append(ContractorProject.objects.create(user=user, ip_address=ip, **p))

    ContractorEmployee.objects.create(
        user=user, ip_address=ip, emp_code='EMP-001',
        name='Gaurav Changawala', role='Project Planner & Coordinator',
        site_name='Hazira Offshore Yard', daily_wage=1200, monthly_ctc=30084,
        status='Present Today', qualification='NACE Level 2 / Planner',
    )
    ContractorEmployee.objects.create(
        user=user, ip_address=ip, emp_code='EMP-002',
        name='Ramesh Patel', role='Lead Blaster / Operator',
        site_name='Hazira Offshore Yard', daily_wage=950, monthly_ctc=24700,
        status='On Site', qualification='OQR Certified Blaster',
    )

    ContractorAsset.objects.create(
        user=user, ip_address=ip, asset_code='AST-01',
        name='Ingersoll Rand Air Compressor 750 CFM', category='Compressor',
        serial_no='IR-750-2024-X9', site_name='Hazira Offshore Yard',
        status='Operational', last_service='2026-05-20', next_service='2026-08-20',
    )

    ContractorConsumable.objects.create(
        user=user, ip_address=ip, item_code='CSM-01',
        name='Copper Slag Grit Grade G-24', item_type='Abrasive',
        unit='MT', current_stock=48, threshold=10,
        site_name='Hazira Offshore Yard', status='Sufficient',
    )

    first_proj = created_projects[0] if created_projects else None
    ContractorDailyLog.objects.create(
        user=user, ip_address=ip, log_code='LOG-01',
        log_date='2026-06-28', action='Daily progress logged',
        details='100 m² painting/coating • DM-CC-S1 • L&T • 8.0 / Hours',
        site_name='Hazira Offshore Yard', log_type='progress',
        project=first_proj, prep_area=120, coat_area=100, hours=8, manpower=4,
    )
    ContractorStockTransaction.objects.create(
        user=user, ip_address=ip, tx_code='TX-01',
        item_name='Copper Slag Grit Grade G-24', transaction_type='Inward',
        quantity=48, unit='MT', client_ref='L&T Hazira',
        site_name='Hazira Offshore Yard', note='inward • 48 MT • L&T Hazira',
        date_label='28 Jun 2026',
    )


class _ScopedContractorMixin:
    """Shared scoping and creation defaults for contractor entities."""
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        user, ip = _resolve_scope(self.request)
        return _filter_by_scope(self.queryset.model, user, ip)

    def perform_create(self, serializer):
        user, ip = _resolve_scope(self.request)
        serializer.save(user=user, ip_address=ip)


class ContractorSiteViewSet(_ScopedContractorMixin, viewsets.ModelViewSet):
    queryset = ContractorSite.objects.all()
    serializer_class = ContractorSiteSerializer


class ContractorProjectViewSet(_ScopedContractorMixin, viewsets.ModelViewSet):
    queryset = ContractorProject.objects.all()
    serializer_class = ContractorProjectSerializer


class ContractorEmployeeViewSet(_ScopedContractorMixin, viewsets.ModelViewSet):
    queryset = ContractorEmployee.objects.all()
    serializer_class = ContractorEmployeeSerializer


class ContractorAssetViewSet(_ScopedContractorMixin, viewsets.ModelViewSet):
    queryset = ContractorAsset.objects.all()
    serializer_class = ContractorAssetSerializer


class ContractorConsumableViewSet(_ScopedContractorMixin, viewsets.ModelViewSet):
    queryset = ContractorConsumable.objects.all()
    serializer_class = ContractorConsumableSerializer


class ContractorDailyLogViewSet(_ScopedContractorMixin, viewsets.ModelViewSet):
    queryset = ContractorDailyLog.objects.all()
    serializer_class = ContractorDailyLogSerializer

    def perform_create(self, serializer):
        user, ip = _resolve_scope(self.request)
        project = serializer.validated_data.get('project')
        if not project:
            proj_code = self.request.data.get('project_code') or self.request.data.get('projectId')
            if proj_code:
                project = _filter_by_scope(ContractorProject, user, ip).filter(project_code=proj_code).first()
        log_entry = serializer.save(user=user, ip_address=ip, project=project)

        if log_entry.project and (log_entry.prep_area or log_entry.coat_area):
            proj = log_entry.project
            proj.completed_prep = (proj.completed_prep or 0) + (log_entry.prep_area or 0)
            proj.completed_coat = (proj.completed_coat or 0) + (log_entry.coat_area or 0)
            proj.active_dpr = True
            proj.save(update_fields=['completed_prep', 'completed_coat', 'active_dpr', 'updated_at'])


class ContractorStockTransactionViewSet(_ScopedContractorMixin, viewsets.ModelViewSet):
    queryset = ContractorStockTransaction.objects.all()
    serializer_class = ContractorStockTransactionSerializer

    def perform_create(self, serializer):
        user, ip = _resolve_scope(self.request)
        tx = serializer.save(user=user, ip_address=ip)

        # Update matching consumable stock
        consumables_qs = _filter_by_scope(ContractorConsumable, user, ip)
        consumable = consumables_qs.filter(name__iexact=tx.item_name, site_name__iexact=tx.site_name).first()
        if not consumable:
            consumable = consumables_qs.filter(name__iexact=tx.item_name).first()

        qty = float(tx.quantity or 0)
        if consumable and qty > 0:
            tx_type = (tx.transaction_type or '').lower()
            if tx_type == 'inward':
                consumable.current_stock = (consumable.current_stock or 0) + qty
            elif tx_type in ('outward', 'transfer'):
                consumable.current_stock = max(0.0, (consumable.current_stock or 0) - qty)
            consumable.status = 'Low Stock' if consumable.current_stock <= (consumable.threshold or 10) else 'Sufficient'
            consumable.save(update_fields=['current_stock', 'status', 'updated_at'])
        elif not consumable and (tx.transaction_type or '').lower() == 'inward' and qty > 0:
            ContractorConsumable.objects.create(
                user=user,
                ip_address=ip,
                item_code=f"CSM-{ContractorConsumable.objects.count() + 1:02d}",
                name=tx.item_name,
                item_type='Consumable',
                unit=tx.unit or 'MT',
                current_stock=qty,
                threshold=10,
                site_name=tx.site_name or 'Main Site',
                status='Sufficient',
            )

        # Write linked daily audit log
        tx_type_lower = (tx.transaction_type or '').lower()
        action_label = 'Transfer In' if tx_type_lower == 'inward' else ('Transfer Out' if tx_type_lower == 'outward' else 'Inter-Site Transfer')
        ContractorDailyLog.objects.create(
            user=user,
            ip_address=ip,
            log_code=f"LOG-{tx.tx_code or tx.id}",
            log_date=timezone.now().strftime('%Y-%m-%d'),
            action=action_label,
            details=f"{tx.item_name} • {tx.quantity} {tx.unit} • {tx.client_ref}".strip(' •'),
            site_name=tx.site_name or 'Main Site',
            log_type='transfer',
        )


class ContractorWorkspaceViewSet(viewsets.ViewSet):
    """Unified workspace bootstrap and guest-claim endpoint for Contractor Management."""
    permission_classes = [permissions.AllowAny]

    def list(self, request):
        user, ip = _resolve_scope(request)

        has_any = any([
            _filter_by_scope(ContractorSite, user, ip).exists(),
            _filter_by_scope(ContractorProject, user, ip).exists(),
            _filter_by_scope(ContractorEmployee, user, ip).exists(),
            _filter_by_scope(ContractorAsset, user, ip).exists(),
            _filter_by_scope(ContractorConsumable, user, ip).exists(),
            _filter_by_scope(ContractorDailyLog, user, ip).exists(),
            _filter_by_scope(ContractorStockTransaction, user, ip).exists(),
        ])

        if not has_any and request.query_params.get('seed', 'true').lower() != 'false':
            _seed_starter_workspace(user, ip)

        return Response({
            'sites': ContractorSiteSerializer(_filter_by_scope(ContractorSite, user, ip), many=True).data,
            'projects': ContractorProjectSerializer(_filter_by_scope(ContractorProject, user, ip), many=True).data,
            'workforce': ContractorEmployeeSerializer(_filter_by_scope(ContractorEmployee, user, ip), many=True).data,
            'assets': ContractorAssetSerializer(_filter_by_scope(ContractorAsset, user, ip), many=True).data,
            'consumables': ContractorConsumableSerializer(_filter_by_scope(ContractorConsumable, user, ip), many=True).data,
            'dailyLogs': ContractorDailyLogSerializer(_filter_by_scope(ContractorDailyLog, user, ip), many=True).data,
            'stockTransactions': ContractorStockTransactionSerializer(_filter_by_scope(ContractorStockTransaction, user, ip), many=True).data,
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='claim-guest-data', permission_classes=[permissions.IsAuthenticated])
    def claim_guest_data(self, request):
        """Attach guest-created contractor records to the newly authenticated user."""
        ip = get_client_ip(request)
        recent_threshold = timezone.now() - datetime.timedelta(hours=24)
        ids_map = request.data.get('ids', {}) if isinstance(request.data, dict) else {}

        model_specs = [
            (ContractorSite, 'sites', 'site_code'),
            (ContractorProject, 'projects', 'code'),
            (ContractorEmployee, 'workforce', 'emp_code'),
            (ContractorAsset, 'assets', 'asset_code'),
            (ContractorConsumable, 'consumables', 'item_code'),
            (ContractorDailyLog, 'dailyLogs', 'log_code'),
            (ContractorStockTransaction, 'stockTransactions', 'tx_code'),
        ]

        claimed_total = 0
        for model_cls, key, unique_code_field in model_specs:
            existing_codes = set(
                model_cls.objects.filter(user=request.user)
                .exclude(**{unique_code_field: ''})
                .values_list(unique_code_field, flat=True)
            )

            explicit_ids = ids_map.get(key, [])
            valid_ids = [i for i in explicit_ids if isinstance(i, int) or (isinstance(i, str) and str(i).isdigit())]
            if valid_ids:
                qs = model_cls.objects.filter(id__in=valid_ids, user__isnull=True)
                if existing_codes:
                    qs = qs.exclude(**{f"{unique_code_field}__in": existing_codes})
                claimed_total += qs.update(user=request.user)

            if ip:
                qs_ip = model_cls.objects.filter(
                    ip_address=ip,
                    user__isnull=True,
                    updated_at__gte=recent_threshold,
                )
                if existing_codes:
                    qs_ip = qs_ip.exclude(**{f"{unique_code_field}__in": existing_codes})
                claimed_total += qs_ip.update(user=request.user)

        return Response({'status': 'success', 'claimed_count': claimed_total}, status=status.HTTP_200_OK)
