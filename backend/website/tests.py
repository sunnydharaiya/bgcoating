from django.contrib.auth.models import AnonymousUser, User
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.http import HttpResponse
from django.test import RequestFactory, TestCase, TransactionTestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from coating_calculator.models import CalculatorLog as CoatingCalculatorLog
from unit_rate_estimation.models import UnitRateRecord

from .middleware import VisitorTrackingMiddleware
from .models import CalculationLog, CalculatorActivityLog, VisitorCount
from .serializers import CalculatorActivityLogSerializer, VisitorCountSerializer
from .traffic_utils import classify_page_traffic, is_calculator_path


class TrafficClassifierTests(TestCase):
    """Tests for `classify_page_traffic` and `is_calculator_path`."""

    def test_website_routes(self):
        website_paths = [
            '',
            None,
            '/',
            '/index.html',
            '/about/',
            '/services/',
            '/services/abrasive-blasting-industrial-painting-booth-consultancy/',
            '/services/digital-coating-inspection-quality-management-solutions/',
            '/blog/',
            '/blog/painter-coating-procedure-guide/',
            '/gallery/',
            '/contact/',
            '/board/',
            '/board_frame.html',
            '/thank-you/',
            '/admin/',
            '/api/v1/visitor-logs/',
        ]
        for url in website_paths:
            with self.subTest(url=url):
                self.assertEqual(classify_page_traffic(url), ('website', ''))
                self.assertFalse(is_calculator_path(url))

    def test_canonical_and_alias_calculator_routes(self):
        cases = [
            ('/calculator/', ('calculator', 'dashboard')),
            ('/calculator', ('calculator', 'dashboard')),
            ('/calculator.html', ('calculator', 'dashboard')),
            ('/calculator/dashboard/', ('calculator', 'dashboard')),
            ('/dashboard', ('calculator', 'dashboard')),
            ('/coating-calculator', ('calculator', 'coating-calculator')),
            ('/coating-calculator/paint/wft-range', ('calculator', 'coating-calculator')),
            ('/calc/pro/vs-tds', ('calculator', 'coating-calculator')),
            ('/calculator/coating-calculator.html', ('calculator', 'coating-calculator')),
            ('/specification-reading', ('calculator', 'specification-reading')),
            ('/design/section-1', ('calculator', 'specification-reading')),
            ('/calculator/specification-reading.html', ('calculator', 'specification-reading')),
            ('/coating-procedure', ('calculator', 'coating-procedure')),
            ('/procedure', ('calculator', 'coating-procedure')),
            ('/unit-rate-estimation', ('calculator', 'unit-rate-estimation')),
            ('/cost-estimation', ('calculator', 'unit-rate-estimation')),
            ('/manpower-estimation', ('calculator', 'manpower-estimation')),
            ('/blaster-qualification', ('calculator', 'blaster-qualification')),
            ('/blaster', ('calculator', 'blaster-qualification')),
            ('/blaster-legacy-page/', ('calculator', 'blaster-qualification')),
            ('/painter-qualification', ('calculator', 'painter-qualification')),
            ('/painter', ('calculator', 'painter-qualification')),
            ('/spray-painter-qualification/report', ('calculator', 'painter-qualification')),
            ('/spray-painter', ('calculator', 'painter-qualification')),
            ('/painter-custom/', ('calculator', 'painter-qualification')),
            ('/tsa-qualification', ('calculator', 'tsa-qualification')),
            ('/tsa', ('calculator', 'tsa-qualification')),
            ('/inspection-reporting', ('calculator', 'inspection-reporting')),
            ('/qa-qc-inspection', ('calculator', 'inspection-reporting')),
            ('/calculator/qa-qc-inspection.html', ('calculator', 'inspection-reporting')),
            ('/knowledge', ('calculator', 'knowledge')),
            ('/calculator/knowledge/', ('calculator', 'knowledge')),
            ('/support', ('calculator', 'support')),
            ('/settings', ('calculator', 'settings')),
            ('/contractor-management', ('calculator', 'contractor-management')),
            ('/contractor', ('calculator', 'contractor-management')),
            ('/academy-lms', ('calculator', 'academy-lms')),
            ('https://bgcoating.com/calculator/coating-calculator/pro/vs-tds?tab=1', ('calculator', 'coating-calculator')),
        ]
        for url, expected in cases:
            with self.subTest(url=url):
                self.assertEqual(classify_page_traffic(url), expected)
                self.assertTrue(is_calculator_path(url))


class AnalyticsModelsTests(TestCase):
    """Tests for VisitorCount extensions and CalculatorActivityLog."""

    def test_visitor_count_and_activity_log_fields(self):
        user = User.objects.create_user(username='inspector1', password='secret')
        visit = VisitorCount.objects.create(
            visitor_hash='vh_user_1',
            visit_hash='visit_1',
            user=user,
            page_url='/coating-calculator/paint/dft',
            traffic_scope='calculator',
            calculator_module='coating-calculator',
        )
        self.assertEqual(visit.user, user)
        self.assertEqual(visit.traffic_scope, 'calculator')
        self.assertEqual(visit.calculator_module, 'coating-calculator')
        self.assertEqual(user.visitor_hits.count(), 1)

        event = CalculatorActivityLog.objects.create(
            visitor_hash='vh_user_1',
            visit_hash='visit_1',
            user=user,
            module_slug='coating-calculator',
            sub_tool='dft',
            action_type='calculate',
            page_url='/coating-calculator/paint/dft',
            metadata={'wft': 150, 'vs': 65},
            ip_address='127.0.0.1',
            user_agent='TestAgent/1.0',
        )
        self.assertEqual(event.action_type, 'calculate')
        self.assertEqual(event.metadata['vs'], 65)
        self.assertIn('calculate', str(event))


class VisitorCountBackfillMigrationTests(TransactionTestCase):
    """Verify 0019 backfill migration classifies pre-existing VisitorCount rows."""

    migrate_from = [('website', '0018_visitorcount_calculator_module_and_more')]
    migrate_to = [('website', '0019_backfill_visitorcount_traffic_scope')]

    def test_backfill_migration(self):
        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_from)
        old_apps = executor.loader.project_state(self.migrate_from).apps
        OldVisitorCount = old_apps.get_model('website', 'VisitorCount')

        web_row = OldVisitorCount.objects.create(page_url='/about/')
        calc_row = OldVisitorCount.objects.create(page_url='/blaster')
        nested_row = OldVisitorCount.objects.create(page_url='/calculator/coating-calculator/')

        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_to)
        new_apps = executor.loader.project_state(self.migrate_to).apps
        NewVisitorCount = new_apps.get_model('website', 'VisitorCount')

        web_after = NewVisitorCount.objects.get(pk=web_row.pk)
        calc_after = NewVisitorCount.objects.get(pk=calc_row.pk)
        nested_after = NewVisitorCount.objects.get(pk=nested_row.pk)

        self.assertEqual((web_after.traffic_scope, web_after.calculator_module), ('website', ''))
        self.assertEqual((calc_after.traffic_scope, calc_after.calculator_module), ('calculator', 'blaster-qualification'))
        self.assertEqual((nested_after.traffic_scope, nested_after.calculator_module), ('calculator', 'coating-calculator'))


class VisitorMiddlewareTests(TestCase):
    """Tests for VisitorTrackingMiddleware traffic classification and user capture."""

    def setUp(self):
        self.factory = RequestFactory()
        self.user = User.objects.create_user(username='mw_inspector', password='secret')

    def test_middleware_call_classifies_website_and_calculator_hits(self):
        def dummy_view(req):
            return HttpResponse('ok', status=200)

        middleware = VisitorTrackingMiddleware(dummy_view)

        req_web = self.factory.get('/about/', REMOTE_ADDR='127.0.0.1')
        req_web.user = AnonymousUser()
        req_web.session = type('Sess', (), {'session_key': 'sess_web_1', 'save': lambda self: None})()
        resp_web = middleware(req_web)
        self.assertEqual(resp_web.status_code, 200)
        web_hit = VisitorCount.objects.get(visit_hash=req_web.current_visit_hash)
        self.assertEqual(web_hit.traffic_scope, 'website')
        self.assertEqual(web_hit.calculator_module, '')
        self.assertIsNone(web_hit.user)

        req_calc = self.factory.get('/coating-calculator/', REMOTE_ADDR='127.0.0.1')
        req_calc.user = self.user
        req_calc.session = type('Sess', (), {'session_key': 'sess_calc_1', 'save': lambda self: None})()
        resp_calc = middleware(req_calc)
        self.assertEqual(resp_calc.status_code, 200)
        calc_hit = VisitorCount.objects.get(visit_hash=req_calc.current_visit_hash)
        self.assertEqual(calc_hit.traffic_scope, 'calculator')
        self.assertEqual(calc_hit.calculator_module, 'coating-calculator')
        self.assertEqual(calc_hit.user, self.user)

    def test_record_visit_direct_call(self):
        middleware = VisitorTrackingMiddleware(lambda r: HttpResponse('ok'))
        req = self.factory.get('/blaster', HTTP_USER_AGENT='Mozilla/5.0')
        req.user = self.user
        req.session = type('Sess', (), {'session_key': 'sess_direct'})()

        middleware.record_visit(req, '/blaster', '127.0.0.1', 'vh_direct', 'visit_direct')
        hit = VisitorCount.objects.get(visit_hash='visit_direct')
        self.assertEqual(hit.traffic_scope, 'calculator')
        self.assertEqual(hit.calculator_module, 'blaster-qualification')
        self.assertEqual(hit.user, self.user)


class IngestionAndSerializerTests(TestCase):
    """Tests for duration upsert, calculator events ingestion, and serializers."""

    def setUp(self):
        self.client = APIClient()
        self.free_user = User.objects.create_user(username='free_eng', password='secret')
        self.pro_user = User.objects.create_user(username='pro_eng', password='secret')
        self.pro_user.profile.is_pro = True
        self.pro_user.profile.save()
        self.pro_token = Token.objects.create(user=self.pro_user)

    def test_duration_upsert_hints_token_and_backfill(self):
        # 1. Generic SPA route with calculator hints and valid DRF token
        res = self.client.post(
            '/api/v1/visitors/duration/',
            {
                'visit_hash': 'visit_spa_1',
                'visitor_hash': 'vh_pro_1',
                'duration': 25,
                'page_url': '/',
                'traffic_scope': 'calculator',
                'calculator_module': 'unit-rate-estimation',
            },
            format='json',
            HTTP_AUTHORIZATION=f'Token {self.pro_token.key}',
        )
        self.assertEqual(res.status_code, 200)
        hit = VisitorCount.objects.get(visit_hash='visit_spa_1')
        self.assertEqual(hit.traffic_scope, 'calculator')
        self.assertEqual(hit.calculator_module, 'unit-rate-estimation')
        self.assertEqual(hit.user, self.pro_user)
        self.assertEqual(hit.duration_seconds, 25)

        # 2. Invalid token must NOT reject request and should remain guest
        res_bad_tok = self.client.post(
            '/api/v1/visitors/duration/',
            {
                'visit_hash': 'visit_bad_tok',
                'visitor_hash': 'vh_guest_1',
                'duration': 15,
                'page_url': '/coating-calculator/',
                'traffic_scope': 'website',  # URL calculator classification takes precedence
            },
            format='json',
            HTTP_AUTHORIZATION='Token invalid-token-123',
        )
        self.assertEqual(res_bad_tok.status_code, 200)
        hit_bad = VisitorCount.objects.get(visit_hash='visit_bad_tok')
        self.assertEqual(hit_bad.traffic_scope, 'calculator')
        self.assertEqual(hit_bad.calculator_module, 'coating-calculator')
        self.assertIsNone(hit_bad.user)

        # 3. Backfill empty fields on an existing matched hit row
        existing = VisitorCount.objects.create(
            visit_hash='visit_backfill_1',
            visitor_hash='',
            page_url='/manpower-estimation/',
            traffic_scope='website',
            calculator_module='',
            duration_seconds=5,
        )
        res_bf = self.client.post(
            '/api/v1/visitors/duration/',
            {
                'visit_hash': 'visit_backfill_1',
                'visitor_hash': 'vh_backfill',
                'duration': 42,
                'page_url': '/manpower-estimation/',
            },
            format='json',
            HTTP_AUTHORIZATION=f'Token {self.pro_token.key}',
        )
        self.assertEqual(res_bf.status_code, 200)
        existing.refresh_from_db()
        self.assertEqual(existing.duration_seconds, 42)
        self.assertEqual(existing.visitor_hash, 'vh_backfill')
        self.assertEqual(existing.traffic_scope, 'calculator')
        self.assertEqual(existing.calculator_module, 'manpower-estimation')
        self.assertEqual(existing.user, self.pro_user)

        # 4. Missing duration returns 400
        res_err = self.client.post('/api/v1/visitors/duration/', {'page_url': '/'}, format='json')
        self.assertEqual(res_err.status_code, 400)

    def test_calculator_events_endpoint_and_validation(self):
        # Guest event with module fallback from page_url
        res_guest = self.client.post(
            '/api/v1/calculator/events/',
            {
                'action_type': 'calculate',
                'visitor_hash': 'vh_evt_guest',
                'visit_hash': 'visit_evt_1',
                'sub_tool': 'wft-range',
                'page_url': '/coating-calculator/paint/wft-range',
                'metadata': {'dft': 150, 'vs': 65},
            },
            format='json',
        )
        self.assertEqual(res_guest.status_code, 201)
        body = res_guest.json()
        self.assertEqual(body['module_slug'], 'coating-calculator')
        self.assertEqual(body['action_type'], 'calculate')
        event = CalculatorActivityLog.objects.get(pk=body['id'])
        self.assertIsNone(event.user)

        # Token authenticated event + invalid token resilience
        res_auth = self.client.post(
            '/api/v1/calculator/events/',
            {
                'action_type': 'export',
                'module_slug': 'qa-qc-inspection',
                'sub_tool': 'adhesion-report',
                'page_url': '/calculator/',
                'metadata': {'format': 'pdf'},
            },
            format='json',
            HTTP_AUTHORIZATION=f'Token {self.pro_token.key}',
        )
        self.assertEqual(res_auth.status_code, 201)
        self.assertEqual(res_auth.json()['module_slug'], 'inspection-reporting')
        auth_event = CalculatorActivityLog.objects.get(pk=res_auth.json()['id'])
        self.assertEqual(auth_event.user, self.pro_user)

        res_bad_tok = self.client.post(
            '/api/v1/calculator/events/',
            {'action_type': 'module_open', 'module_slug': 'dashboard'},
            format='json',
            HTTP_AUTHORIZATION='Token not-a-real-token',
        )
        self.assertEqual(res_bad_tok.status_code, 201)

        # Validation failures
        res_no_action = self.client.post('/api/v1/calculator/events/', {'module_slug': 'dashboard'}, format='json')
        self.assertEqual(res_no_action.status_code, 400)

        res_bad_meta = self.client.post(
            '/api/v1/calculator/events/',
            {'action_type': 'calculate', 'metadata': ['invalid']},
            format='json',
        )
        self.assertEqual(res_bad_meta.status_code, 400)

    def test_serializers_expose_user_tier_and_fields(self):
        guest_hit = VisitorCount.objects.create(
            visitor_hash='vh_g', visit_hash='v_g', page_url='/about/', traffic_scope='website'
        )
        free_hit = VisitorCount.objects.create(
            visitor_hash='vh_f', visit_hash='v_f', page_url='/coating-calculator/',
            traffic_scope='calculator', calculator_module='coating-calculator', user=self.free_user,
        )
        pro_hit = VisitorCount.objects.create(
            visitor_hash='vh_p', visit_hash='v_p', page_url='/unit-rate-estimation/',
            traffic_scope='calculator', calculator_module='unit-rate-estimation', user=self.pro_user,
        )

        self.assertEqual(VisitorCountSerializer(guest_hit).data['user_tier'], 'guest')
        self.assertEqual(VisitorCountSerializer(free_hit).data['user_tier'], 'free')
        self.assertEqual(VisitorCountSerializer(free_hit).data['username'], 'free_eng')
        pro_data = VisitorCountSerializer(pro_hit).data
        self.assertEqual(pro_data['user_tier'], 'pro')
        self.assertEqual(pro_data['traffic_scope'], 'calculator')
        self.assertEqual(pro_data['calculator_module'], 'unit-rate-estimation')

        act = CalculatorActivityLog.objects.create(
            visitor_hash='vh_p',
            visit_hash='v_p',
            user=self.pro_user,
            module_slug='unit-rate-estimation',
            sub_tool='boq',
            action_type='save_project',
            page_url='/unit-rate-estimation/',
            metadata={'rows': 12},
            ip_address='10.0.0.1',
        )
        act_data = CalculatorActivityLogSerializer(act).data
        self.assertEqual(act_data['username'], 'pro_eng')
        self.assertEqual(act_data['user_tier'], 'pro')
        self.assertEqual(act_data['module_slug'], 'unit-rate-estimation')
        self.assertEqual(act_data['metadata'], {'rows': 12})


class AnalyticsViewSetsTests(TestCase):
    """Tests for VisitorCountViewSet website-only default and CalculatorTrafficViewSet."""

    def setUp(self):
        self.client = APIClient()
        self.admin_user = User.objects.create_superuser(
            username='admin_user', email='admin@bgcoating.com', password='adminpassword123'
        )
        self.free_user = User.objects.create_user(username='free_u', password='secret')
        self.pro_user = User.objects.create_user(username='pro_u', password='secret')
        self.pro_user.profile.is_pro = True
        self.pro_user.profile.save()
        self.free_token = Token.objects.create(user=self.free_user)

        # Login via /api/v1/auth/login/ to obtain admin token just like admin-panel does
        login_res = self.client.post(
            '/api/v1/auth/login/',
            {'username': 'admin_user', 'password': 'adminpassword123'},
            format='json',
        )
        self.assertEqual(login_res.status_code, 200)
        self.admin_token = login_res.json()['token']

        # Seed website and calculator hits
        VisitorCount.objects.create(
            visitor_hash='vh_web_1',
            visit_hash='v_web_1',
            page_url='/about/',
            traffic_scope='website',
            country='India',
            city='Surat',
            device_type='Desktop',
            duration_seconds=30,
        )
        VisitorCount.objects.create(
            visitor_hash='vh_calc_guest',
            visit_hash='v_calc_g1',
            page_url='/coating-calculator/',
            traffic_scope='calculator',
            calculator_module='coating-calculator',
            country='UAE',
            city='Dubai',
            device_type='Desktop',
            duration_seconds=60,
        )
        VisitorCount.objects.create(
            visitor_hash='vh_calc_free',
            visit_hash='v_calc_f1',
            user=self.free_user,
            page_url='/blaster',
            traffic_scope='calculator',
            calculator_module='blaster-qualification',
            country='India',
            city='Vadodara',
            device_type='Mobile',
            duration_seconds=120,
        )
        VisitorCount.objects.create(
            visitor_hash='vh_calc_pro',
            visit_hash='v_calc_p1',
            user=self.pro_user,
            page_url='/coating-calculator/pro/vs-tds',
            traffic_scope='calculator',
            calculator_module='coating-calculator',
            country='Singapore',
            city='Singapore',
            device_type='Desktop',
            duration_seconds=180,
        )

        # Seed CalculationLog, CoatingCalculatorLog, UnitRateRecord (draft + saved), and CalculatorActivityLog
        CalculationLog.objects.create(
            user=self.pro_user,
            calculator_type='tank_shell',
            input_data={'diameter': 10},
            result_data={'area_m2': 376.99},
            ip_address='10.1.1.1',
        )
        CoatingCalculatorLog.objects.create(
            user=self.free_user,
            tool_id='wft-range',
            tool_name='WFT Range Calculator',
            category='paint',
            inputs={'dft': 100},
            results={'wft': 154},
            ip_address='10.1.1.2',
        )
        UnitRateRecord.objects.create(
            user=self.pro_user,
            est_no='EST-1001',
            project_name='Refinery Tank',
            is_active_draft=False,
        )
        UnitRateRecord.objects.create(
            user=self.pro_user,
            est_no='DRAFT-1001',
            project_name='Working Draft',
            is_active_draft=True,
        )
        CalculatorActivityLog.objects.create(
            visitor_hash='vh_calc_pro',
            visit_hash='v_calc_p1',
            user=self.pro_user,
            module_slug='coating-calculator',
            sub_tool='vs-tds',
            action_type='calculate',
            page_url='/coating-calculator/pro/vs-tds',
            metadata={'vs': 70},
            ip_address='10.1.1.1',
        )
        CalculatorActivityLog.objects.create(
            visitor_hash='vh_calc_guest',
            visit_hash='v_calc_g1',
            user=None,
            module_slug='coating-calculator',
            sub_tool='dft',
            action_type='tool_switch',
            page_url='/coating-calculator/',
            metadata={},
            ip_address='10.1.1.3',
        )

    def test_visitor_logs_defaults_to_website_only_and_supports_scope(self):
        # Default website-only
        res = self.client.get('/api/v1/visitor-logs/')
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data['count'], 1)
        self.assertEqual(data['results'][0]['page_url'], '/about/')

        stats_web = self.client.get('/api/v1/visitor-logs/stats/').json()
        self.assertEqual(stats_web['total_visits'], 1)
        self.assertEqual(stats_web['available_countries'], ['India'])

        # Calculator scope override
        res_calc = self.client.get('/api/v1/visitor-logs/?scope=calculator')
        self.assertEqual(res_calc.json()['count'], 3)
        stats_calc = self.client.get('/api/v1/visitor-logs/stats/?scope=calculator').json()
        self.assertEqual(stats_calc['total_visits'], 3)
        self.assertEqual(stats_calc['available_countries'], ['India', 'Singapore', 'UAE'])

        # All scope override
        res_all = self.client.get('/api/v1/visitor-logs/?scope=all')
        self.assertEqual(res_all.json()['count'], 4)

    def test_calculator_traffic_requires_admin_permissions(self):
        # Unauthenticated -> 401
        self.assertEqual(self.client.get('/api/v1/calculator/traffic/').status_code, 401)
        self.assertEqual(self.client.get('/api/v1/calculator/traffic/stats/').status_code, 401)
        self.assertEqual(self.client.get('/api/v1/calculator/traffic/activity/').status_code, 401)

        # Non-staff authenticated user -> 403
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {self.free_token.key}')
        self.assertEqual(self.client.get('/api/v1/calculator/traffic/').status_code, 403)
        self.assertEqual(self.client.get('/api/v1/calculator/traffic/stats/').status_code, 403)
        self.assertEqual(self.client.get('/api/v1/calculator/traffic/activity/').status_code, 403)

    def test_calculator_traffic_list_and_filters(self):
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {self.admin_token}')

        res = self.client.get('/api/v1/calculator/traffic/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['count'], 3)

        # Filter by user_tier
        res_pro = self.client.get('/api/v1/calculator/traffic/?user_tier=pro')
        self.assertEqual(res_pro.json()['count'], 1)
        self.assertEqual(res_pro.json()['results'][0]['user_tier'], 'pro')
        self.assertEqual(res_pro.json()['results'][0]['username'], 'pro_u')

        res_free = self.client.get('/api/v1/calculator/traffic/?user_tier=free')
        self.assertEqual(res_free.json()['count'], 1)
        self.assertEqual(res_free.json()['results'][0]['calculator_module'], 'blaster-qualification')

        res_guest = self.client.get('/api/v1/calculator/traffic/?user_tier=guest')
        self.assertEqual(res_guest.json()['count'], 1)

        # Filter by module
        res_mod = self.client.get('/api/v1/calculator/traffic/?module=coating-calculator')
        self.assertEqual(res_mod.json()['count'], 2)

    def test_calculator_traffic_stats_and_activity(self):
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {self.admin_token}')

        res = self.client.get('/api/v1/calculator/traffic/stats/')
        self.assertEqual(res.status_code, 200)
        stats = res.json()

        self.assertEqual(stats['total_hits'], 3)
        self.assertEqual(stats['unique_visitors'], 3)
        self.assertEqual(stats['avg_duration_seconds'], 120)
        self.assertEqual(stats['avg_duration_display'], '2m 0s')
        # 1 CalculationLog + 1 CoatingCalculatorLog + 1 saved UnitRateRecord (draft excluded) + 1 CalculatorActivityLog(calculate)
        self.assertEqual(stats['total_calculations'], 4)
        self.assertEqual(stats['total_action_events'], 2)

        self.assertEqual(
            stats['user_breakdown'],
            {
                'guest_hits': 1,
                'free_hits': 1,
                'pro_hits': 1,
                'guest_unique': 1,
                'free_unique': 1,
                'pro_unique': 1,
            },
        )
        self.assertEqual(stats['top_calculation_types'], [{'calculator_type': 'tank_shell', 'count': 1}])
        self.assertEqual(len(stats['top_actions']), 2)
        self.assertEqual(stats['available_countries'], ['India', 'Singapore', 'UAE'])
        self.assertIn('coating-calculator', stats['available_modules'])

        # Module stats check
        mod_map = {m['module']: m for m in stats['module_stats']}
        self.assertEqual(mod_map['coating-calculator']['hits'], 2)
        self.assertEqual(mod_map['coating-calculator']['events_count'], 2)
        self.assertEqual(mod_map['coating-calculator']['calculations_count'], 3)
        self.assertEqual(mod_map['unit-rate-estimation']['calculations_count'], 1)
        self.assertEqual(mod_map['blaster-qualification']['hits'], 1)

        # Recent activity normalized keys
        self.assertEqual(len(stats['recent_activity']), 4)
        expected_keys = {
            'id', 'timestamp', 'source', 'module_slug', 'sub_tool',
            'action_type', 'summary', 'user_tier', 'username', 'ip_address',
            'page_url', 'visitor_hash', 'visit_hash', 'payload',
        }
        self.assertTrue(expected_keys.issubset(set(stats['recent_activity'][0].keys())))

        # Filter stats by user_tier=pro & module=coating-calculator
        pro_stats = self.client.get('/api/v1/calculator/traffic/stats/?user_tier=pro&module=coating-calculator').json()
        self.assertEqual(pro_stats['total_hits'], 1)
        self.assertEqual(pro_stats['total_calculations'], 2)  # 1 CalculationLog + 1 calculate activity
        self.assertEqual(pro_stats['total_action_events'], 1)

        # Activity endpoint paginated + filtered
        act_res = self.client.get('/api/v1/calculator/traffic/activity/?user_tier=pro')
        self.assertEqual(act_res.status_code, 200)
        act_data = act_res.json()
        self.assertEqual(act_data['count'], 2)
        self.assertEqual({item['source'] for item in act_data['results']}, {'calculator_activity', 'calculation_log'})
