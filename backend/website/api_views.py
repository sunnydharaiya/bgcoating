import base64
import json
import re
from django.utils import timezone
from rest_framework import viewsets, mixins, status, filters
from rest_framework.response import Response
from rest_framework.decorators import action, api_view, permission_classes, authentication_classes, parser_classes
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.authentication import TokenAuthentication
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from rest_framework.authtoken.models import Token
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.db import models
from django.http import Http404
from django.views.decorators.csrf import csrf_exempt

from .models import (
    SiteSettings,
    PageSEO,
    NavigationItem,
    ServiceCategory,
    Service,
    BlogPost,
    ProjectGallery,
    BoardMember,
    EducationItem,
    CertificationItem,
    ClientTestimonial,
    TechnicalStandard,
    Industry,
    ContactSubmission,
    UserProject,
    CalculationLog,
    PaintProduct,
    UserProfile,
    VisitorCount,
    CalculatorActivityLog,
    UserCoatingSystem,
    QualityTestItem,
)
from .serializers import (
    SiteSettingsSerializer,
    PageSEOSerializer,
    NavigationItemSerializer,
    ServiceCategorySerializer,
    ServiceSerializer,
    BlogPostListSerializer,
    BlogPostDetailSerializer,
    ProjectGallerySerializer,
    BoardMemberSerializer,
    EducationItemSerializer,
    CertificationItemSerializer,
    ClientTestimonialSerializer,
    TechnicalStandardSerializer,
    IndustrySerializer,
    ContactSubmissionSerializer,
    UserProjectSerializer,
    CalculationLogSerializer,
    PaintProductSerializer,
    UserSerializer,
    UserProfileSerializer,
    UserRegistrationSerializer,
    UserProfileUpdateSerializer,
    VisitorCountSerializer,
    CalculatorActivityLogSerializer,
    UserCoatingSystemSerializer,
    QualityTestItemSerializer,
    resolve_user_tier,
)
from .traffic_utils import (
    CANONICAL_CALCULATOR_MODULES,
    TRAFFIC_SCOPE_CALCULATOR,
    TRAFFIC_SCOPE_WEBSITE,
    classify_page_traffic,
    normalize_calculator_module,
    resolve_traffic_classification,
)
from . import calculator_engine
from coating_calculator.models import CalculatorLog as CoatingCalculatorLog
from unit_rate_estimation.models import UnitRateRecord
from manpower_estimation.models import ManpowerRecord
from blaster_qualification.models import BlasterRecord
from painter_qualification.models import PainterRecord
from specification_reading.models import SpecificationRecord
from coating_procedure.models import ProcedureRecord
from inspection_reporting.models import InspectionRecord
from tsa_qualification.models import TsaRecord
from contractor_management.models import (
    ContractorSite,
    ContractorProject,
    ContractorEmployee,
    ContractorAsset,
    ContractorConsumable,
    ContractorDailyLog,
    ContractorStockTransaction,
)


def get_client_ip(request):
    """Utility to retrieve client IP from request headers or remote addr."""
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        return x_forwarded_for.split(',')[0].strip()
    x_real_ip = request.META.get('HTTP_X_REAL_IP')
    if x_real_ip:
        return x_real_ip.strip()
    return request.META.get('REMOTE_ADDR')


def _parse_json_payload(request):
    """Parse request body as a dict, supporting JSON and sendBeacon text payloads."""
    data = request.data
    if not data and request.body:
        try:
            data = json.loads(request.body.decode('utf-8'))
        except Exception:
            data = {}
    return data if isinstance(data, dict) else {}


def _resolve_optional_user(request):
    """
    Resolve an authenticated User from DRF TokenAuthentication or Django session
    without rejecting anonymous or invalid-token requests.
    """
    try:
        auth_result = TokenAuthentication().authenticate(request)
        if auth_result:
            token_user, _ = auth_result
            if token_user and token_user.is_authenticated:
                return token_user
    except Exception:
        pass

    django_request = getattr(request, '_request', request)
    session_user = getattr(django_request, 'user', None)
    if session_user and session_user.is_authenticated:
        return session_user

    req_user = getattr(request, 'user', None)
    if req_user and req_user.is_authenticated:
        return req_user

    return None


def verify_google_credential(credential_str):
    """
    Verifies a Google ID token string using google.oauth2.id_token.
    Falls back to safe decoding of JWT claims for local development/staging if needed.
    """
    if not credential_str or not isinstance(credential_str, str):
        return None

    # 1. Attempt official Google token verification
    try:
        from google.oauth2 import id_token
        from google.auth.transport import requests as google_requests
        id_info = id_token.verify_oauth2_token(credential_str, google_requests.Request())
        return id_info
    except Exception:
        pass

    # 2. Fallback: Parse claims directly from JWT payload
    try:
        parts = credential_str.split('.')
        if len(parts) == 3:
            payload_segment = parts[1]
            padded = payload_segment + '=' * (4 - len(payload_segment) % 4)
            decoded_bytes = base64.urlsafe_b64decode(padded)
            return json.loads(decoded_bytes.decode('utf-8'))
    except Exception:
        pass

    return None


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
def api_register(request):
    """
    Register a new user with email, password, and initial profile details.
    """
    serializer = UserRegistrationSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    user = serializer.save()
    profile = user.profile
    profile.last_login_at = timezone.now()
    profile.last_login_ip = get_client_ip(request)
    profile.save()

    user.refresh_from_db()
    token, _ = Token.objects.get_or_create(user=user)
    user_data = UserSerializer(user).data

    return Response({
        "message": "User registered successfully.",
        "token": token.key,
        "user_id": user.pk,
        "username": user.username,
        "email": user.email,
        "is_pro": profile.is_pro,
        "role": profile.role,
        "company": profile.company,
        "user": user_data,
        "profile": user_data.get('profile', {})
    }, status=status.HTTP_201_CREATED)


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
def api_login(request):
    """
    Authentication API endpoint returning Auth Token and full profile details.
    Accepts username or email along with password.
    """
    raw_username = request.data.get('username') or request.data.get('email')
    password = request.data.get('password')

    if not raw_username or not password:
        return Response(
            {"error": "Both username/email and password are required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    username_input = str(raw_username).strip()
    password_input = str(password).strip()

    # 1. Direct authentication with provided username
    user = authenticate(username=username_input, password=password_input)

    # 2. If direct auth fails, check if input is an email address
    if not user and '@' in username_input:
        matched_user = User.objects.filter(email__iexact=username_input).first()
        if matched_user:
            user = authenticate(username=matched_user.username, password=password_input)

    # 3. If still not matched, check case-insensitive username lookup
    if not user:
        matched_user = User.objects.filter(username__iexact=username_input).first()
        if matched_user:
            user = authenticate(username=matched_user.username, password=password_input)

    if not user:
        return Response(
            {"error": "Invalid email/username or password."},
            status=status.HTTP_401_UNAUTHORIZED
        )

    # Ensure profile exists and record login activity
    profile, _ = UserProfile.objects.get_or_create(user=user)
    profile.last_login_at = timezone.now()
    profile.last_login_ip = get_client_ip(request)
    profile.save()

    user.refresh_from_db()
    token, _ = Token.objects.get_or_create(user=user)
    user_data = UserSerializer(user).data

    return Response({
        "token": token.key,
        "user_id": user.pk,
        "username": user.username,
        "email": user.email,
        "is_superuser": user.is_superuser,
        "is_pro": profile.is_pro,
        "role": profile.role if not user.is_superuser else "SUPERADMIN",
        "company": profile.company,
        "user": user_data,
        "profile": user_data.get('profile', {})
    })


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
def api_google_auth(request):
    """
    Google Authentication endpoint.
    Accepts:
    - 'credential': ID token from Google Identity Services
    OR
    - 'token' / direct payload: {'email', 'name', 'picture', 'google_id', 'sub'}
    """
    credential = request.data.get('credential') or request.data.get('token')
    claims = {}

    if credential and isinstance(credential, str) and '.' in credential:
        verified_claims = verify_google_credential(credential)
        if verified_claims:
            claims = verified_claims

    # Allow fallback fields directly from request body
    email = claims.get('email') or request.data.get('email')
    name = claims.get('name') or request.data.get('name')
    picture = claims.get('picture') or request.data.get('avatar_url') or request.data.get('picture')
    google_id = claims.get('sub') or request.data.get('google_id') or request.data.get('sub')

    if not email:
        return Response(
            {"error": "Valid Google authentication payload or email is required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    email = str(email).strip().lower()

    # Find existing user by email or google_id
    user = None
    if google_id:
        existing_profile = UserProfile.objects.filter(google_id=google_id).select_related('user').first()
        if existing_profile:
            user = existing_profile.user

    if not user:
        user = User.objects.filter(email__iexact=email).first()

    if user:
        profile, _ = UserProfile.objects.get_or_create(user=user)
        if google_id and not profile.google_id:
            profile.google_id = google_id
        if picture and not profile.avatar_url:
            profile.avatar_url = picture
        if profile.auth_provider != 'google':
            profile.auth_provider = 'google'
        profile.last_login_at = timezone.now()
        profile.last_login_ip = get_client_ip(request)
        profile.save()
    else:
        # Create new Google authenticated user
        base_username = email.split('@')[0]
        clean_base = re.sub(r'[^a-zA-Z0-9_]', '', base_username) or 'google_user'
        username = clean_base
        counter = 1
        while User.objects.filter(username=username).exists():
            username = f"{clean_base}{counter}"
            counter += 1

        name_str = name.strip() if name else ''
        first_name = name_str.split(' ')[0] if name_str else ''
        last_name = ' '.join(name_str.split(' ')[1:]) if name_str and len(name_str.split(' ')) > 1 else ''

        user = User.objects.create_user(
            username=username,
            email=email,
            first_name=first_name,
            last_name=last_name
        )
        user.set_unusable_password()
        user.save()

        profile, _ = UserProfile.objects.get_or_create(user=user)
        profile.auth_provider = 'google'
        profile.google_id = google_id
        profile.avatar_url = picture
        profile.full_name = name_str or username
        profile.role = request.data.get('role', 'Coating Inspector')
        profile.company = request.data.get('company', 'BG CoatingOS Workspace')
        profile.last_login_at = timezone.now()
        profile.last_login_ip = get_client_ip(request)
        profile.save()

    user.refresh_from_db()
    token, _ = Token.objects.get_or_create(user=user)
    user_data = UserSerializer(user).data

    return Response({
        "message": "Google authentication successful.",
        "token": token.key,
        "user_id": user.pk,
        "username": user.username,
        "email": user.email,
        "is_pro": user.profile.is_pro,
        "role": user.profile.role,
        "company": user.profile.company,
        "user": user_data,
        "profile": user_data.get('profile', {})
    }, status=status.HTTP_200_OK)


@api_view(['GET', 'PUT', 'PATCH'])
@permission_classes([AllowAny])
def api_user_profile(request):
    """
    Get or update the authenticated user's profile and calculation preferences.
    Supports Token/Session auth as well as user_id / email query parameter fallbacks.
    """
    user = request.user if request.user and request.user.is_authenticated else None

    if not user:
        user_id = request.query_params.get('user_id') or request.data.get('user_id')
        email = request.query_params.get('email') or request.data.get('email')
        if user_id:
            user = User.objects.filter(pk=user_id).first()
        elif email:
            user = User.objects.filter(email__iexact=email).first()

    if not user:
        return Response({"error": "Authentication required."}, status=status.HTTP_401_UNAUTHORIZED)

    profile, _ = UserProfile.objects.get_or_create(user=user)

    if request.method == 'GET':
        serializer = UserSerializer(user)
        return Response(serializer.data)

    elif request.method in ['PUT', 'PATCH']:
        serializer = UserProfileUpdateSerializer(
            instance=profile,
            data=request.data,
            partial=True
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        serializer.save()
        updated_user = UserSerializer(request.user).data
        return Response({
            "message": "Profile updated successfully.",
            "user": updated_user,
            "profile": updated_user.get('profile', {})
        })


class UserViewSet(mixins.DestroyModelMixin, viewsets.ReadOnlyModelViewSet):
    """
    API endpoint for viewing and managing registered users and their profiles (used by Admin Panel).
    """
    queryset = User.objects.all().select_related('profile').order_by('-date_joined')
    serializer_class = UserSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        qs = super().get_queryset()
        search_query = self.request.query_params.get('search') or self.request.query_params.get('q')
        provider = self.request.query_params.get('provider')
        role = self.request.query_params.get('role')

        if search_query:
            q = search_query.strip()
            qs = qs.filter(
                models.Q(username__icontains=q) |
                models.Q(email__icontains=q) |
                models.Q(profile__full_name__icontains=q) |
                models.Q(profile__company__icontains=q) |
                models.Q(profile__mobile__icontains=q) |
                models.Q(profile__designation__icontains=q)
            )

        if provider:
            qs = qs.filter(profile__auth_provider=provider)

        if role:
            qs = qs.filter(profile__role__icontains=role)

        return qs

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.is_superuser:
            return Response(
                {"error": "Superuser accounts cannot be deleted from this portal."},
                status=status.HTTP_400_BAD_REQUEST
            )
        user_id = instance.id
        username = instance.username
        instance.delete()
        return Response(
            {"message": f"User #{user_id} ({username}) successfully deleted."},
            status=status.HTTP_200_OK
        )

    @action(detail=True, methods=['post', 'patch'], url_path='toggle-pro')
    def toggle_pro(self, request, pk=None):
        return api_toggle_user_pro(request, pk)


@api_view(['POST', 'DELETE'])
@permission_classes([AllowAny])
def api_delete_user(request, user_id):
    """
    Direct endpoint to permanently delete a user account.
    """
    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        return Response({"error": "User not found."}, status=status.HTTP_404_NOT_FOUND)

    if user.is_superuser:
        return Response(
            {"error": "Superuser accounts cannot be deleted from this portal."},
            status=status.HTTP_400_BAD_REQUEST
        )

    username = user.username
    user.delete()
    return Response({
        "message": f"User #{user_id} ({username}) successfully deleted.",
        "user_id": user_id
    }, status=status.HTTP_200_OK)


@api_view(['POST', 'DELETE'])
@permission_classes([AllowAny])
def api_user_avatar(request):
    """
    Upload or update avatar photo for the user.
    Supports:
    - Multipart file upload ('avatar')
    - JSON payload ('avatar_url')
    - DELETE / action='remove' to clear avatar
    """
    user = request.user if request.user and request.user.is_authenticated else None

    if not user:
        # Fallback to user_id in data if called by admin or client with user_id
        user_id = request.data.get('user_id') or request.query_params.get('user_id')
        if user_id:
            try:
                user = User.objects.get(pk=user_id)
            except User.DoesNotExist:
                pass

    if not user:
        return Response({"error": "Authentication required to update avatar."}, status=status.HTTP_401_UNAUTHORIZED)

    profile, _ = UserProfile.objects.get_or_create(user=user)

    if request.method == 'DELETE' or request.data.get('action') == 'remove':
        profile.avatar_url = None
        profile.save()
        user.refresh_from_db()
        return Response({
            "message": "Avatar removed successfully.",
            "avatar_url": None,
            "user": UserSerializer(user).data
        }, status=status.HTTP_200_OK)

    # 1. File Upload
    if 'avatar' in request.FILES:
        import os
        from django.conf import settings
        from django.core.files.storage import default_storage

        avatar_file = request.FILES['avatar']
        ext = os.path.splitext(avatar_file.name)[1].lower() or '.png'
        filename = f"avatars/user_{user.id}_{int(timezone.now().timestamp())}{ext}"

        saved_path = default_storage.save(filename, avatar_file)
        file_url = default_storage.url(saved_path)
        full_url = request.build_absolute_uri(file_url)

        profile.avatar_url = full_url
        profile.save()
        user.refresh_from_db()

        return Response({
            "message": "Avatar uploaded successfully.",
            "avatar_url": full_url,
            "user": UserSerializer(user).data
        }, status=status.HTTP_200_OK)

    # 2. Direct URL or Data URI
    new_url = request.data.get('avatar_url')
    if new_url is not None:
        profile.avatar_url = new_url
        profile.save()
        user.refresh_from_db()

        return Response({
            "message": "Avatar updated successfully.",
            "avatar_url": profile.avatar_url,
            "user": UserSerializer(user).data
        }, status=status.HTTP_200_OK)

    return Response({"error": "No avatar file or URL provided."}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST', 'PATCH'])
@permission_classes([AllowAny])
def api_toggle_user_pro(request, user_id):
    """
    Toggle or explicitly set Pro membership for a user.
    Accessible by Admin Panel or internal management.
    """
    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        return Response({"error": "User not found."}, status=status.HTTP_404_NOT_FOUND)

    profile, _ = UserProfile.objects.get_or_create(user=user)

    if 'is_pro' in request.data:
        val = request.data.get('is_pro')
        if isinstance(val, str):
            profile.is_pro = val.lower() in ('true', '1', 'yes')
        else:
            profile.is_pro = bool(val)
    else:
        profile.is_pro = not profile.is_pro

    if profile.is_pro:
        profile.pro_activated_at = timezone.now()
    else:
        profile.pro_activated_at = None

    profile.save()

    return Response({
        "message": f"User Pro status set to {'ACTIVE' if profile.is_pro else 'INACTIVE'}.",
        "user_id": user.pk,
        "username": user.username,
        "is_pro": profile.is_pro,
        "pro_activated_at": profile.pro_activated_at,
        "user": UserSerializer(user).data
    }, status=status.HTTP_200_OK)


class SiteSettingsViewSet(viewsets.ModelViewSet):
    """API endpoint for global site settings (Singleton)."""
    queryset = SiteSettings.objects.all()
    serializer_class = SiteSettingsSerializer
    permission_classes = [AllowAny]

    def list(self, request, *args, **kwargs):
        settings = SiteSettings.load()
        serializer = self.get_serializer(settings)
        return Response(serializer.data)


class PageSEOViewSet(viewsets.ModelViewSet):
    """API endpoint for page SEO metadata."""
    queryset = PageSEO.objects.all()
    serializer_class = PageSEOSerializer
    permission_classes = [AllowAny]
    lookup_field = 'page_identifier'

    def get_queryset(self):
        queryset = super().get_queryset()
        page_id = self.request.query_params.get('page')
        if page_id:
            queryset = queryset.filter(page_identifier=page_id)
        return queryset


class NavigationItemViewSet(viewsets.ModelViewSet):
    """API endpoint for navigation items."""
    queryset = NavigationItem.objects.filter(parent__isnull=True).prefetch_related('children')
    serializer_class = NavigationItemSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        queryset = super().get_queryset()
        section = self.request.query_params.get('section')
        if section == 'header':
            queryset = queryset.filter(is_header=True)
        elif section == 'footer':
            queryset = queryset.filter(is_footer=True)
        return queryset


class ServiceCategoryViewSet(viewsets.ModelViewSet):
    """API endpoint for service categories."""
    queryset = ServiceCategory.objects.all().prefetch_related('services')
    serializer_class = ServiceCategorySerializer
    permission_classes = [AllowAny]
    lookup_field = 'slug'

    def get_object(self):
        queryset = self.filter_queryset(self.get_queryset())
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        val = self.kwargs.get(lookup_url_kwarg)
        obj = None
        if val is not None:
            if str(val).isdigit():
                obj = queryset.filter(id=int(val)).first()
            if not obj:
                obj = queryset.filter(slug=val).first()
        if not obj:
            raise Http404("No ServiceCategory matches the given query.")
        self.check_object_permissions(self.request, obj)
        return obj


class ServiceViewSet(viewsets.ModelViewSet):
    """API endpoint for detailed service offerings."""
    queryset = Service.objects.select_related('category').all()
    serializer_class = ServiceSerializer
    permission_classes = [AllowAny]
    lookup_field = 'slug'

    def get_object(self):
        queryset = self.filter_queryset(self.get_queryset())
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        val = self.kwargs.get(lookup_url_kwarg)
        obj = None
        if val is not None:
            if str(val).isdigit():
                obj = queryset.filter(id=int(val)).first()
            if not obj:
                obj = queryset.filter(slug=val).first()
        if not obj:
            raise Http404("No Service matches the given query.")
        self.check_object_permissions(self.request, obj)
        return obj

    def get_queryset(self):
        queryset = super().get_queryset()
        cat_slug = self.request.query_params.get('category')
        featured = self.request.query_params.get('featured')
        if cat_slug:
            queryset = queryset.filter(category__slug=cat_slug)
        if featured == 'true':
            queryset = queryset.filter(is_featured=True)
        return queryset


class BlogPostViewSet(viewsets.ModelViewSet):
    """API endpoint for technical blog articles with search and category filtering."""
    queryset = BlogPost.objects.all()
    permission_classes = [AllowAny]
    lookup_field = 'slug'

    def get_serializer_class(self):
        if self.action == 'list':
            return BlogPostListSerializer
        return BlogPostDetailSerializer

    def get_object(self):
        queryset = self.filter_queryset(self.get_queryset())
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        val = self.kwargs.get(lookup_url_kwarg)
        obj = None
        if val is not None:
            if str(val).isdigit():
                obj = queryset.filter(id=int(val)).first()
            if not obj:
                obj = queryset.filter(slug=val).first()
        if not obj:
            raise Http404("No BlogPost matches the given query.")
        self.check_object_permissions(self.request, obj)
        return obj

    def get_queryset(self):
        queryset = super().get_queryset()
        category = self.request.query_params.get('category')
        search = self.request.query_params.get('search')
        featured = self.request.query_params.get('featured')

        if category and category != 'all':
            queryset = queryset.filter(category_name__iexact=category)
        if featured == 'true':
            queryset = queryset.filter(is_featured=True)
        if search:
            search_query = search.strip().lower()
            queryset = queryset.filter(
                models.Q(title__icontains=search_query) |
                models.Q(excerpt__icontains=search_query) |
                models.Q(search_keywords__icontains=search_query) |
                models.Q(category_name__icontains=search_query)
            )
        return queryset


class ProjectGalleryViewSet(viewsets.ModelViewSet):
    """API endpoint for project gallery items and visual standards."""
    queryset = ProjectGallery.objects.all()
    serializer_class = ProjectGallerySerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        queryset = super().get_queryset()
        tag = self.request.query_params.get('tag')
        if tag and tag != 'all':
            queryset = queryset.filter(filter_tag__iexact=tag)
        return queryset


class BoardMemberViewSet(viewsets.ModelViewSet):
    """API endpoint for board team members."""
    queryset = BoardMember.objects.all()
    serializer_class = BoardMemberSerializer
    permission_classes = [AllowAny]


class EducationItemViewSet(viewsets.ModelViewSet):
    """API endpoint for education timeline items."""
    queryset = EducationItem.objects.all()
    serializer_class = EducationItemSerializer
    permission_classes = [AllowAny]


class CertificationItemViewSet(viewsets.ModelViewSet):
    """API endpoint for certification gallery items."""
    queryset = CertificationItem.objects.all()
    serializer_class = CertificationItemSerializer
    permission_classes = [AllowAny]



class ClientTestimonialViewSet(viewsets.ModelViewSet):
    """API endpoint for client testimonials."""
    queryset = ClientTestimonial.objects.all()
    serializer_class = ClientTestimonialSerializer
    permission_classes = [AllowAny]


class TechnicalStandardViewSet(viewsets.ModelViewSet):
    """API endpoint for technical certifying standards."""
    queryset = TechnicalStandard.objects.all()
    serializer_class = TechnicalStandardSerializer
    permission_classes = [AllowAny]


class IndustryViewSet(viewsets.ModelViewSet):
    """API endpoint for target industry sectors."""
    queryset = Industry.objects.all()
    serializer_class = IndustrySerializer
    permission_classes = [AllowAny]
    lookup_field = 'slug'

    def get_object(self):
        queryset = self.filter_queryset(self.get_queryset())
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        val = self.kwargs.get(lookup_url_kwarg)
        obj = None
        if val is not None:
            if str(val).isdigit():
                obj = queryset.filter(id=int(val)).first()
            if not obj:
                obj = queryset.filter(slug=val).first()
        if not obj:
            raise Http404("No Industry matches the given query.")
        self.check_object_permissions(self.request, obj)
        return obj


class ContactSubmissionViewSet(viewsets.ModelViewSet):
    """API endpoint for contact submissions."""
    queryset = ContactSubmission.objects.all()
    serializer_class = ContactSubmissionSerializer
    permission_classes = [AllowAny]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        if serializer.is_valid():
            submission = serializer.save()
            return Response(
                {
                    "status": "success",
                    "message": "Thank you! Your enquiry has been received. Our technical team will reach out shortly.",
                    "data": serializer.data
                },
                status=status.HTTP_201_CREATED
            )
        return Response(
            {
                "status": "error",
                "errors": serializer.errors
            },
            status=status.HTTP_400_BAD_REQUEST
        )


@api_view(['POST'])
@permission_classes([AllowAny])
def api_calculate(request):
    """
    POST API Endpoint executing calculation math, saving an audit log entry,
    and returning computed results.
    """
    calc_type = request.data.get('type', 'tank_shell')
    project_id = request.data.get('project_id')

    user = request.user if request.user.is_authenticated else None
    project = UserProject.objects.filter(pk=project_id).first() if project_id else None

    # Get client IP & User Agent
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        ip = x_forwarded_for.split(',')[0]
    else:
        ip = request.META.get('REMOTE_ADDR')
    user_agent = request.META.get('HTTP_USER_AGENT', '')

    result = {}
    if calc_type == 'tank_shell':
        diameter = float(request.data.get('diameter', 10.0))
        height = float(request.data.get('height', 12.0))
        vs = float(request.data.get('volume_solids', 65.0))
        dft = float(request.data.get('dft', 100))
        loss = float(request.data.get('loss_pct', 30.0))
        unit = request.data.get('unit_system', 'metric')
        result = calculator_engine.calculate_tank_shell(diameter, height, vs, dft, loss, unit)

    elif calc_type == 'tank_roof':
        roof_type = request.data.get('roof_type', 'conical')
        diameter = float(request.data.get('diameter', 10.0))
        roof_h = float(request.data.get('roof_height', 2.5))
        vs = float(request.data.get('volume_solids', 65.0))
        dft = float(request.data.get('dft', 100))
        loss = float(request.data.get('loss_pct', 30.0))
        result = calculator_engine.calculate_tank_roof(roof_type, diameter, roof_h, vs, dft, loss)

    elif calc_type == 'pipe_spool':
        od_mm = float(request.data.get('outer_diameter_mm', 323.9))
        length_m = float(request.data.get('length_m', 6.0))
        qty = int(request.data.get('quantity', 10))
        vs = float(request.data.get('volume_solids', 65.0))
        dft = float(request.data.get('dft', 100))
        loss = float(request.data.get('loss_pct', 30.0))
        result = calculator_engine.calculate_pipe_spool(od_mm, length_m, qty, vs, dft, loss)

    elif calc_type == 'abrasive_blasting':
        area = float(request.data.get('surface_area_m2', 500.0))
        ab_type = request.data.get('abrasive_type', 'garnet')
        cond = request.data.get('initial_condition', 'B')
        result = calculator_engine.calculate_abrasive_blasting(area, ab_type, cond)

    else:
        return Response({'error': f'Unsupported calculation type: {calc_type}'}, status=status.HTTP_400_BAD_REQUEST)

    # Record Audit Log Entry in Database
    log_entry = CalculationLog.objects.create(
        user=user,
        project=project,
        calculator_type=calc_type,
        input_data=request.data,
        result_data=result,
        ip_address=ip,
        user_agent=user_agent
    )

    return Response({
        'status': 'success',
        'log_id': log_entry.id,
        'calculator_type': calc_type,
        'input': request.data,
        'result': result,
        'logged_at': log_entry.created_at.strftime('%Y-%m-%d %H:%M:%S')
    })


class UserProjectViewSet(viewsets.ModelViewSet):
    """API endpoint for managing user calculation projects."""
    serializer_class = UserProjectSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        if self.request.user.is_authenticated:
            return UserProject.objects.filter(owner=self.request.user)
        return UserProject.objects.filter(owner__isnull=True)

    def perform_create(self, serializer):
        user = self.request.user if self.request.user.is_authenticated else None
        serializer.save(owner=user)


class CalculationLogViewSet(viewsets.ReadOnlyModelViewSet):
    """API endpoint for retrieving calculation audit logs."""
    serializer_class = CalculationLogSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        queryset = CalculationLog.objects.all()
        calc_type = self.request.query_params.get('type')
        if calc_type:
            queryset = queryset.filter(calculator_type=calc_type)
        if self.request.user.is_authenticated:
            queryset = queryset.filter(user=self.request.user)
        return queryset


class PaintProductViewSet(viewsets.ModelViewSet):
    """API endpoint for paint product spec lookup."""
    queryset = PaintProduct.objects.all()
    serializer_class = PaintProductSerializer
    permission_classes = [AllowAny]


class UserCoatingSystemViewSet(viewsets.ModelViewSet):
    """API endpoint for managing coating systems in user library."""
    serializer_class = UserCoatingSystemSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        user = self.request.user if hasattr(self.request, 'user') and self.request.user and self.request.user.is_authenticated else None
        if user:
            return UserCoatingSystem.objects.filter(models.Q(user=user) | models.Q(is_standard=True))
        return UserCoatingSystem.objects.filter(models.Q(user__isnull=True) | models.Q(is_standard=True))

    def perform_create(self, serializer):
        user = self.request.user if hasattr(self.request, 'user') and self.request.user and self.request.user.is_authenticated else None
        serializer.save(user=user)


class QualityTestItemViewSet(viewsets.ModelViewSet):
    """API endpoint for managing qualification & inspection quality test items."""
    serializer_class = QualityTestItemSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        user = self.request.user if hasattr(self.request, 'user') and self.request.user and self.request.user.is_authenticated else None
        qs = QualityTestItem.objects.all()
        category = self.request.query_params.get('category')
        if category:
            qs = qs.filter(category=category)
        if user:
            return qs.filter(models.Q(user=user) | models.Q(is_standard=True))
        return qs.filter(models.Q(user__isnull=True) | models.Q(is_standard=True))

    def perform_create(self, serializer):
        user = self.request.user if hasattr(self.request, 'user') and self.request.user and self.request.user.is_authenticated else None
        serializer.save(user=user)


def _apply_scope_filter(qs, scope_param):
    """Filter VisitorCount queryset by traffic_scope ('website', 'calculator', or 'all')."""
    scope = (scope_param or TRAFFIC_SCOPE_WEBSITE).strip().lower()
    if scope in (TRAFFIC_SCOPE_WEBSITE, TRAFFIC_SCOPE_CALCULATOR):
        return qs.filter(traffic_scope=scope)
    if scope == 'all':
        return qs
    return qs.filter(traffic_scope=TRAFFIC_SCOPE_WEBSITE)


def _apply_date_filter(qs, field_name, date_from, date_to):
    """Apply optional inclusive YYYY-MM-DD date range bounds to a datetime field."""
    if date_from:
        qs = qs.filter(**{f'{field_name}__date__gte': date_from})
    if date_to:
        qs = qs.filter(**{f'{field_name}__date__lte': date_to})
    return qs


def _apply_user_tier_filter(qs, user_tier):
    """Filter any queryset with a nullable `user` FK by 'guest', 'free', or 'pro'."""
    tier = (user_tier or '').strip().lower()
    if tier == 'guest':
        return qs.filter(user__isnull=True)
    if tier == 'pro':
        return qs.filter(user__isnull=False, user__profile__is_pro=True)
    if tier == 'free':
        return qs.filter(user__isnull=False).exclude(user__profile__is_pro=True)
    return qs


def _format_duration_display(seconds):
    """Format duration in seconds into a human-readable string."""
    secs = int(seconds or 0)
    mins = secs // 60
    rem_secs = secs % 60
    return f"{mins}m {rem_secs}s" if mins else f"{rem_secs}s"


MODULAR_CALC_RUN_SOURCES = (
    ('coating-calculator', CoatingCalculatorLog, {}),
    ('unit-rate-estimation', UnitRateRecord, {'is_active_draft': False}),
    ('manpower-estimation', ManpowerRecord, {'is_active_draft': False}),
    ('blaster-qualification', BlasterRecord, {'is_active_draft': False}),
    ('painter-qualification', PainterRecord, {'is_active_draft': False}),
    ('specification-reading', SpecificationRecord, {'is_active_draft': False}),
    ('coating-procedure', ProcedureRecord, {'is_active_draft': False}),
    ('inspection-reporting', InspectionRecord, {'is_active_draft': False}),
)


@csrf_exempt
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
def api_update_visitor_duration(request):
    """
    Heartbeat & beacon endpoint updating visitor page stay duration (in seconds)
    for a given visit_hash. Upserts visit record if not yet recorded so duration is never dropped.
    """
    try:
        data = _parse_json_payload(request)

        visit_hash = str(data.get('visit_hash') or request.POST.get('visit_hash') or '').strip()
        visitor_hash = str(data.get('visitor_hash') or request.POST.get('visitor_hash') or '').strip()
        duration = data.get('duration') if data.get('duration') is not None else request.POST.get('duration')
        page_url = str(data.get('page_url') or request.POST.get('page_url') or '').strip()[:255]
        traffic_scope_hint = str(data.get('traffic_scope') or request.POST.get('traffic_scope') or '').strip()
        calculator_module_hint = str(
            data.get('calculator_module')
            or data.get('module_slug')
            or request.POST.get('calculator_module')
            or request.POST.get('module_slug')
            or ''
        ).strip()

        if duration is None:
            return Response({'error': 'duration is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            duration_sec = int(duration)
        except (ValueError, TypeError):
            return Response({'error': 'Invalid duration format.'}, status=status.HTTP_400_BAD_REQUEST)

        if duration_sec < 0:
            duration_sec = 0

        traffic_scope, calculator_module = resolve_traffic_classification(
            page_url,
            traffic_scope_hint=traffic_scope_hint,
            calculator_module_hint=calculator_module_hint,
        )
        user = _resolve_optional_user(request)

        # 1. Try matching hit directly by visit_hash
        hit = None
        if visit_hash:
            hit = VisitorCount.objects.filter(visit_hash=visit_hash).order_by('-visited_at').first()

        # 2. Fallback matching by session_key or IP
        session_key = getattr(request.session, 'session_key', '') or ''
        ip = get_client_ip(request) or ''
        user_agent = request.META.get('HTTP_USER_AGENT', '')

        if not hit and session_key:
            hit = VisitorCount.objects.filter(session_key=session_key, page_url=page_url).order_by('-visited_at').first()

        if not hit and ip and page_url:
            hit = VisitorCount.objects.filter(ip_address=ip, page_url=page_url).order_by('-visited_at').first()

        # 3. Update existing hit duration and backfill classification/user when empty
        if hit:
            update_fields = []
            if duration_sec > hit.duration_seconds:
                hit.duration_seconds = duration_sec
                update_fields.append('duration_seconds')
            if not hit.visitor_hash and visitor_hash:
                hit.visitor_hash = visitor_hash
                update_fields.append('visitor_hash')
            if hit.user_id is None and user is not None:
                hit.user = user
                update_fields.append('user')
            if not hit.traffic_scope or (
                traffic_scope == TRAFFIC_SCOPE_CALCULATOR and hit.traffic_scope != TRAFFIC_SCOPE_CALCULATOR
            ):
                hit.traffic_scope = traffic_scope
                update_fields.append('traffic_scope')
            if not hit.calculator_module and calculator_module:
                hit.calculator_module = calculator_module
                update_fields.append('calculator_module')
            if update_fields:
                update_fields.append('updated_at')
                hit.save(update_fields=update_fields)
            return Response({
                'status': 'success',
                'visit_hash': hit.visit_hash,
                'visitor_hash': hit.visitor_hash,
                'duration_seconds': hit.duration_seconds,
                'traffic_scope': hit.traffic_scope,
                'calculator_module': hit.calculator_module,
            }, status=status.HTTP_200_OK)

        # 4. Upsert new hit record if visit wasn't pre-recorded
        from .geo_utils import get_ip_location, parse_device_info, generate_visit_hash, generate_visitor_hash
        loc = get_ip_location(ip)
        dev = parse_device_info(user_agent)
        computed_visitor_hash = visitor_hash or generate_visitor_hash(ip, user_agent, session_key)
        final_hash = visit_hash or generate_visit_hash(computed_visitor_hash, page_url or '/')

        hit = VisitorCount.objects.create(
            visitor_hash=computed_visitor_hash,
            visit_hash=final_hash,
            user=user,
            page_url=page_url or '/',
            traffic_scope=traffic_scope,
            calculator_module=calculator_module,
            ip_address=ip or None,
            session_key=session_key or None,
            duration_seconds=duration_sec,
            country=loc.get('country', '')[:100],
            country_code=loc.get('country_code', '')[:10],
            city=loc.get('city', '')[:100],
            region=loc.get('region', '')[:100],
            device_type=dev.get('device_type', 'Desktop')[:50],
            browser=dev.get('browser', '')[:50],
            os_name=dev.get('os_name', '')[:50],
            user_agent=user_agent[:500],
        )

        return Response({
            'status': 'created',
            'visit_hash': hit.visit_hash,
            'visitor_hash': hit.visitor_hash,
            'duration_seconds': hit.duration_seconds,
            'traffic_scope': hit.traffic_scope,
            'calculator_module': hit.calculator_module,
        }, status=status.HTTP_200_OK)
    except Exception as ex:
        return Response({'error': str(ex)}, status=status.HTTP_400_BAD_REQUEST)


@csrf_exempt
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
def api_track_calculator_event(request):
    """
    Ingestion endpoint for client-side CoatingOS / calculator interactions
    (module_open, tool_switch, calculate, preset_apply, export, save_project, etc.).
    """
    data = _parse_json_payload(request)

    raw_action = data.get('action_type')
    if not isinstance(raw_action, str) or not raw_action.strip():
        return Response({'error': 'action_type is required.'}, status=status.HTTP_400_BAD_REQUEST)
    action_type = raw_action.strip()[:64]

    metadata = data.get('metadata')
    if metadata is None:
        metadata = {}
    elif not isinstance(metadata, dict):
        return Response({'error': 'metadata must be a JSON object.'}, status=status.HTTP_400_BAD_REQUEST)

    visitor_hash = str(data.get('visitor_hash') or '').strip()[:64]
    visit_hash = str(data.get('visit_hash') or '').strip()[:64]
    sub_tool = str(data.get('sub_tool') or '').strip()[:120]
    page_url = str(data.get('page_url') or '').strip()[:255]

    raw_module = str(data.get('module_slug') or data.get('calculator_module') or '').strip()
    if raw_module:
        module_slug = normalize_calculator_module(raw_module) or raw_module.lower()[:80]
    else:
        _, module_slug = classify_page_traffic(page_url)

    user = _resolve_optional_user(request)
    ip_address = get_client_ip(request) or None
    user_agent = request.META.get('HTTP_USER_AGENT', '')

    entry = CalculatorActivityLog.objects.create(
        visitor_hash=visitor_hash,
        visit_hash=visit_hash,
        user=user,
        module_slug=module_slug[:80],
        sub_tool=sub_tool,
        action_type=action_type,
        page_url=page_url,
        metadata=metadata,
        ip_address=ip_address,
        user_agent=user_agent,
    )

    return Response(
        {
            'status': 'created',
            'id': entry.id,
            'module_slug': entry.module_slug,
            'action_type': entry.action_type,
        },
        status=status.HTTP_201_CREATED,
    )


class VisitorCountViewSet(viewsets.ReadOnlyModelViewSet):
    """
    API endpoint for retrieving visitor traffic logs and aggregated analytics.
    Defaults to website traffic (`scope=website`), with `scope=calculator` or `scope=all` overrides.
    """
    serializer_class = VisitorCountSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        qs = VisitorCount.objects.select_related('user', 'user__profile').order_by('-visited_at')
        params = self.request.query_params

        qs = _apply_scope_filter(qs, params.get('scope'))
        qs = _apply_date_filter(qs, 'visited_at', params.get('date_from'), params.get('date_to'))

        country = params.get('country')
        if country:
            qs = qs.filter(country__iexact=country)

        city = params.get('city')
        if city:
            qs = qs.filter(city__iexact=city)

        visitor_hash = params.get('visitor_hash')
        if visitor_hash:
            qs = qs.filter(visitor_hash=visitor_hash)

        device_type = params.get('device_type')
        if device_type:
            qs = qs.filter(device_type__iexact=device_type)

        search = params.get('search')
        if search:
            qs = qs.filter(
                models.Q(page_url__icontains=search) |
                models.Q(ip_address__icontains=search) |
                models.Q(visitor_hash__icontains=search) |
                models.Q(visit_hash__icontains=search) |
                models.Q(city__icontains=search) |
                models.Q(country__icontains=search) |
                models.Q(referer__icontains=search)
            )

        return qs

    @action(detail=False, methods=['get'])
    def stats(self, request):
        """
        Return comprehensive visitor analytics summary for the selected period and scope.
        """
        from django.db.models import Count, Avg

        qs = self.get_queryset()

        total_visits = qs.count()
        unique_visitors = qs.exclude(visitor_hash='').values('visitor_hash').distinct().count()

        avg_val = qs.filter(duration_seconds__gt=0).aggregate(avg=Avg('duration_seconds'))['avg']
        avg_duration = round(avg_val or 0)

        top_pages = list(
            qs.order_by()
            .exclude(page_url='')
            .values('page_url')
            .annotate(hits=Count('id'), avg_stay=Avg('duration_seconds'))
            .order_by('-hits')[:10]
        )
        for tp in top_pages:
            tp['avg_stay'] = round(tp['avg_stay'] or 0)

        top_locations = list(
            qs.order_by()
            .exclude(country__in=['', 'Unknown'])
            .values('country', 'city')
            .annotate(hits=Count('id'))
            .order_by('-hits')[:10]
        )

        device_stats = list(
            qs.order_by()
            .exclude(device_type='')
            .values('device_type')
            .annotate(count=Count('id'))
            .order_by('-count')
        )

        countries_qs = _apply_scope_filter(VisitorCount.objects.all(), request.query_params.get('scope'))
        available_countries = list(
            countries_qs.exclude(country__in=['', 'Unknown'])
            .values_list('country', flat=True)
            .distinct()
            .order_by('country')
        )

        return Response({
            'total_visits': total_visits,
            'unique_visitors': unique_visitors,
            'avg_duration_seconds': avg_duration,
            'avg_duration_display': _format_duration_display(avg_duration),
            'top_pages': top_pages,
            'top_locations': top_locations,
            'devices': device_stats,
            'available_countries': available_countries,
        })


class CalculatorTrafficPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 200


class CalculatorTrafficViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Admin-only analytics API for CoatingOS / calculator traffic, user tier breakdowns,
    per-module metrics, and combined calculation/activity feeds.
    """
    serializer_class = VisitorCountSerializer
    permission_classes = [IsAdminUser]
    pagination_class = CalculatorTrafficPagination

    def _normalized_module_param(self):
        raw = (self.request.query_params.get('module') or '').strip()
        if not raw:
            return ''
        return normalize_calculator_module(raw) or raw.lower()

    def get_queryset(self):
        params = self.request.query_params
        qs = (
            VisitorCount.objects
            .filter(traffic_scope=TRAFFIC_SCOPE_CALCULATOR)
            .select_related('user', 'user__profile')
            .order_by('-visited_at')
        )
        qs = _apply_date_filter(qs, 'visited_at', params.get('date_from'), params.get('date_to'))

        module_slug = self._normalized_module_param()
        if module_slug:
            qs = qs.filter(calculator_module=module_slug)

        qs = _apply_user_tier_filter(qs, params.get('user_tier'))

        country = params.get('country')
        if country:
            qs = qs.filter(country__iexact=country)

        city = params.get('city')
        if city:
            qs = qs.filter(city__iexact=city)

        device_type = params.get('device_type')
        if device_type:
            qs = qs.filter(device_type__iexact=device_type)

        visitor_hash = params.get('visitor_hash')
        if visitor_hash:
            qs = qs.filter(visitor_hash=visitor_hash)

        search = (params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                models.Q(page_url__icontains=search) |
                models.Q(calculator_module__icontains=search) |
                models.Q(ip_address__icontains=search) |
                models.Q(visitor_hash__icontains=search) |
                models.Q(visit_hash__icontains=search) |
                models.Q(city__icontains=search) |
                models.Q(country__icontains=search) |
                models.Q(referer__icontains=search) |
                models.Q(user__username__icontains=search) |
                models.Q(user__email__icontains=search) |
                models.Q(user__profile__full_name__icontains=search)
            )

        return qs

    def _get_activity_queryset(self):
        params = self.request.query_params
        qs = CalculatorActivityLog.objects.select_related('user', 'user__profile').order_by('-created_at')
        qs = _apply_date_filter(qs, 'created_at', params.get('date_from'), params.get('date_to'))

        module_slug = self._normalized_module_param()
        if module_slug:
            qs = qs.filter(module_slug=module_slug)

        qs = _apply_user_tier_filter(qs, params.get('user_tier'))

        visitor_hash = params.get('visitor_hash')
        if visitor_hash:
            qs = qs.filter(visitor_hash=visitor_hash)

        action_type = (params.get('action_type') or '').strip()
        if action_type:
            qs = qs.filter(action_type__iexact=action_type)

        search = (params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                models.Q(module_slug__icontains=search) |
                models.Q(sub_tool__icontains=search) |
                models.Q(action_type__icontains=search) |
                models.Q(page_url__icontains=search) |
                models.Q(visitor_hash__icontains=search) |
                models.Q(visit_hash__icontains=search) |
                models.Q(ip_address__icontains=search) |
                models.Q(user__username__icontains=search) |
                models.Q(user__email__icontains=search)
            )

        return qs

    def _get_calc_logs_queryset(self):
        params = self.request.query_params
        module_slug = self._normalized_module_param()
        if module_slug and module_slug != 'coating-calculator':
            return CalculationLog.objects.none()
        if params.get('visitor_hash'):
            return CalculationLog.objects.none()

        qs = CalculationLog.objects.select_related('user', 'user__profile').order_by('-created_at')
        qs = _apply_date_filter(qs, 'created_at', params.get('date_from'), params.get('date_to'))
        qs = _apply_user_tier_filter(qs, params.get('user_tier'))

        action_type = (params.get('action_type') or '').strip().lower()
        if action_type and action_type != 'calculate':
            return CalculationLog.objects.none()

        search = (params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                models.Q(calculator_type__icontains=search) |
                models.Q(ip_address__icontains=search) |
                models.Q(user__username__icontains=search) |
                models.Q(user__email__icontains=search)
            )

        return qs

    def _get_coating_calc_logs_queryset(self):
        params = self.request.query_params
        module_slug = self._normalized_module_param()
        if module_slug and module_slug != 'coating-calculator':
            return CoatingCalculatorLog.objects.none()
        if params.get('visitor_hash'):
            return CoatingCalculatorLog.objects.none()

        qs = CoatingCalculatorLog.objects.select_related('user', 'user__profile').order_by('-created_at')
        qs = _apply_date_filter(qs, 'created_at', params.get('date_from'), params.get('date_to'))
        qs = _apply_user_tier_filter(qs, params.get('user_tier'))

        action_type = (params.get('action_type') or '').strip().lower()
        if action_type and action_type != 'calculate':
            return CoatingCalculatorLog.objects.none()

        search = (params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                models.Q(tool_id__icontains=search) |
                models.Q(tool_name__icontains=search) |
                models.Q(category__icontains=search) |
                models.Q(project_name__icontains=search) |
                models.Q(ip_address__icontains=search) |
                models.Q(user__username__icontains=search) |
                models.Q(user__email__icontains=search)
            )

        return qs

    def _get_modular_calc_counts(self):
        params = self.request.query_params
        if params.get('visitor_hash'):
            return {}, 0

        date_from = params.get('date_from')
        date_to = params.get('date_to')
        user_tier = params.get('user_tier')
        module_filter = self._normalized_module_param()

        per_module = {}
        total = 0
        for module_slug, model_cls, base_filters in MODULAR_CALC_RUN_SOURCES:
            if module_filter and module_slug != module_filter:
                continue
            qs = model_cls.objects.filter(**base_filters)
            qs = _apply_date_filter(qs, 'created_at', date_from, date_to)
            qs = _apply_user_tier_filter(qs, user_tier)
            count = qs.count()
            if count:
                per_module[module_slug] = per_module.get(module_slug, 0) + count
                total += count
        return per_module, total

    def _build_combined_activity(self, limit=None):
        source_filter = (self.request.query_params.get('source') or '').strip().lower()
        entries = []

        if not source_filter or source_filter == 'calculator_activity':
            act_qs = self._get_activity_queryset()
            if limit:
                act_qs = act_qs[:limit]
            for item in act_qs:
                target = item.sub_tool or item.module_slug or 'calculator'
                entries.append({
                    '_sort_ts': item.created_at,
                    'id': item.id,
                    'timestamp': item.created_at.isoformat() if item.created_at else None,
                    'source': 'calculator_activity',
                    'module_slug': item.module_slug or '',
                    'sub_tool': item.sub_tool or '',
                    'action_type': item.action_type,
                    'summary': f"{item.action_type} · {target}",
                    'user_tier': resolve_user_tier(item.user),
                    'username': item.user.username if item.user else None,
                    'ip_address': item.ip_address,
                    'page_url': item.page_url or '',
                    'visitor_hash': item.visitor_hash or '',
                    'visit_hash': item.visit_hash or '',
                    'payload': item.metadata if isinstance(item.metadata, dict) else {},
                })

        if not source_filter or source_filter == 'calculation_log':
            calc_qs = self._get_calc_logs_queryset()
            if limit:
                calc_qs = calc_qs[:limit]
            for item in calc_qs:
                entries.append({
                    '_sort_ts': item.created_at,
                    'id': item.id,
                    'timestamp': item.created_at.isoformat() if item.created_at else None,
                    'source': 'calculation_log',
                    'module_slug': 'coating-calculator',
                    'sub_tool': item.calculator_type,
                    'action_type': 'calculate',
                    'summary': f"Calculated {item.get_calculator_type_display()}",
                    'user_tier': resolve_user_tier(item.user),
                    'username': item.user.username if item.user else None,
                    'ip_address': item.ip_address,
                    'page_url': '',
                    'visitor_hash': '',
                    'visit_hash': '',
                    'payload': {
                        'calculator_type': item.calculator_type,
                        'input_data': item.input_data,
                        'result_data': item.result_data,
                    },
                })

        if not source_filter or source_filter == 'coating_calculator_log':
            cc_qs = self._get_coating_calc_logs_queryset()
            if limit:
                cc_qs = cc_qs[:limit]
            for item in cc_qs:
                entries.append({
                    '_sort_ts': item.created_at,
                    'id': item.id,
                    'timestamp': item.created_at.isoformat() if item.created_at else None,
                    'source': 'coating_calculator_log',
                    'module_slug': 'coating-calculator',
                    'sub_tool': item.tool_id,
                    'action_type': 'calculate',
                    'summary': f"Calculated {item.tool_name or item.tool_id}",
                    'user_tier': resolve_user_tier(item.user),
                    'username': item.user.username if item.user else None,
                    'ip_address': item.ip_address,
                    'page_url': '',
                    'visitor_hash': '',
                    'visit_hash': '',
                    'payload': {
                        'tool_id': item.tool_id,
                        'tool_name': item.tool_name,
                        'category': item.category,
                        'inputs': item.inputs,
                        'results': item.results,
                    },
                })

        entries.sort(key=lambda row: (row['_sort_ts'], row['id']), reverse=True)
        if limit:
            entries = entries[:limit]
        for row in entries:
            row.pop('_sort_ts', None)
        return entries

    @action(detail=False, methods=['get'])
    def activity(self, request):
        """Return paginated combined & filtered calculator activity and calculation logs."""
        items = self._build_combined_activity()
        page = self.paginate_queryset(items)
        if page is not None:
            return self.get_paginated_response(page)
        return Response(items)

    @action(detail=False, methods=['get'])
    def stats(self, request):
        """Return aggregated calculator traffic, user tier breakdown, and module metrics."""
        from django.db.models import Avg, Count, Q

        hits_qs = self.get_queryset()
        activity_qs = self._get_activity_queryset()
        calc_logs_qs = self._get_calc_logs_queryset()
        modular_counts, modular_total = self._get_modular_calc_counts()

        total_hits = hits_qs.count()
        unique_visitors = hits_qs.exclude(visitor_hash='').values('visitor_hash').distinct().count()

        avg_val = hits_qs.filter(duration_seconds__gt=0).aggregate(avg=Avg('duration_seconds'))['avg']
        avg_duration = round(avg_val or 0)

        total_action_events = activity_qs.count()
        activity_calc_count = activity_qs.filter(action_type='calculate').count()
        calc_logs_count = calc_logs_qs.count()
        total_calculations = calc_logs_count + modular_total + activity_calc_count

        guest_qs = hits_qs.filter(user__isnull=True)
        pro_qs = hits_qs.filter(user__isnull=False, user__profile__is_pro=True)
        free_qs = hits_qs.filter(user__isnull=False).exclude(user__profile__is_pro=True)

        user_breakdown = {
            'guest_hits': guest_qs.count(),
            'free_hits': free_qs.count(),
            'pro_hits': pro_qs.count(),
            'guest_unique': guest_qs.exclude(visitor_hash='').values('visitor_hash').distinct().count(),
            'free_unique': free_qs.exclude(visitor_hash='').values('visitor_hash').distinct().count(),
            'pro_unique': pro_qs.exclude(visitor_hash='').values('visitor_hash').distinct().count(),
        }

        hits_by_module = {
            row['calculator_module']: row
            for row in (
                hits_qs.order_by()
                .exclude(calculator_module='')
                .values('calculator_module')
                .annotate(
                    hits=Count('id'),
                    unique_visitors=Count('visitor_hash', distinct=True, filter=~Q(visitor_hash='')),
                    avg_stay=Avg('duration_seconds'),
                )
            )
        }
        activity_by_module = {
            row['module_slug']: row
            for row in (
                activity_qs.order_by()
                .exclude(module_slug='')
                .values('module_slug')
                .annotate(
                    events_count=Count('id'),
                    calc_events=Count('id', filter=Q(action_type='calculate')),
                )
            )
        }

        all_module_keys = set(hits_by_module.keys()) | set(activity_by_module.keys()) | set(modular_counts.keys())
        if calc_logs_count > 0:
            all_module_keys.add('coating-calculator')

        module_stats = []
        for mod in all_module_keys:
            hit_info = hits_by_module.get(mod, {})
            act_info = activity_by_module.get(mod, {})
            mod_calcs = (
                act_info.get('calc_events', 0)
                + (calc_logs_count if mod == 'coating-calculator' else 0)
                + modular_counts.get(mod, 0)
            )
            module_stats.append({
                'module': mod,
                'hits': hit_info.get('hits', 0),
                'unique_visitors': hit_info.get('unique_visitors', 0),
                'avg_stay': round(hit_info.get('avg_stay') or 0),
                'events_count': act_info.get('events_count', 0),
                'calculations_count': mod_calcs,
            })

        module_stats.sort(
            key=lambda m: (-m['hits'], -m['calculations_count'], -m['events_count'], m['module'])
        )

        top_calculation_types = list(
            calc_logs_qs.order_by()
            .values('calculator_type')
            .annotate(count=Count('id'))
            .order_by('-count')[:10]
        )

        top_actions = list(
            activity_qs.order_by()
            .values('action_type')
            .annotate(count=Count('id'))
            .order_by('-count')[:10]
        )

        top_locations = list(
            hits_qs.order_by()
            .exclude(country__in=['', 'Unknown'])
            .values('country', 'city')
            .annotate(hits=Count('id'))
            .order_by('-hits')[:10]
        )

        devices = list(
            hits_qs.order_by()
            .exclude(device_type='')
            .values('device_type')
            .annotate(count=Count('id'))
            .order_by('-count')
        )

        available_countries = list(
            VisitorCount.objects.filter(traffic_scope=TRAFFIC_SCOPE_CALCULATOR)
            .exclude(country__in=['', 'Unknown'])
            .values_list('country', flat=True)
            .distinct()
            .order_by('country')
        )

        db_modules = set(
            VisitorCount.objects.filter(traffic_scope=TRAFFIC_SCOPE_CALCULATOR)
            .exclude(calculator_module='')
            .values_list('calculator_module', flat=True)
            .distinct()
        ) | set(
            CalculatorActivityLog.objects.exclude(module_slug='')
            .values_list('module_slug', flat=True)
            .distinct()
        )
        available_modules = list(CANONICAL_CALCULATOR_MODULES) + sorted(
            m for m in db_modules if m not in CANONICAL_CALCULATOR_MODULES
        )

        recent_activity = self._build_combined_activity(limit=20)

        from django.db.models.functions import TruncDate
        daily_hits_map = {
            row['day'].isoformat(): row['hits']
            for row in (
                hits_qs.order_by()
                .annotate(day=TruncDate('visited_at'))
                .values('day')
                .annotate(hits=Count('id'))
            )
            if row['day']
        }
        daily_calcs_map = {}
        for qs_src in (calc_logs_qs, activity_qs.filter(action_type='calculate')):
            date_field = 'created_at'
            for row in (
                qs_src.order_by()
                .annotate(day=TruncDate(date_field))
                .values('day')
                .annotate(cnt=Count('id'))
            ):
                if row['day']:
                    d_key = row['day'].isoformat()
                    daily_calcs_map[d_key] = daily_calcs_map.get(d_key, 0) + row['cnt']

        all_days = sorted(set(daily_hits_map.keys()) | set(daily_calcs_map.keys()))[-14:]
        daily_trend = [
            {
                'date': d,
                'hits': daily_hits_map.get(d, 0),
                'calculations': daily_calcs_map.get(d, 0),
            }
            for d in all_days
        ]

        return Response({
            'total_hits': total_hits,
            'unique_visitors': unique_visitors,
            'avg_duration_seconds': avg_duration,
            'avg_duration_display': _format_duration_display(avg_duration),
            'total_calculations': total_calculations,
            'total_action_events': total_action_events,
            'user_breakdown': user_breakdown,
            'module_stats': module_stats,
            'top_calculation_types': top_calculation_types,
            'top_actions': top_actions,
            'top_locations': top_locations,
            'devices': devices,
            'available_countries': available_countries,
            'available_modules': available_modules,
            'daily_trend': daily_trend,
            'recent_activity': recent_activity,
        })


def _scope_dashboard_qs(qs, user, ip_address):
    """Scope a model queryset to authenticated user or guest IP address."""
    if user and getattr(user, 'is_authenticated', False):
        return qs.filter(user=user)
    if ip_address:
        return qs.filter(user__isnull=True, ip_address=ip_address)
    return qs.none()


def _format_ist_dt(dt):
    """Safely convert naive/aware datetime to Asia/Kolkata naive sort key and ISO string."""
    if not dt:
        return None, None
    try:
        from zoneinfo import ZoneInfo
        ist = ZoneInfo('Asia/Kolkata')
        if timezone.is_aware(dt):
            dt_ist = dt.astimezone(ist)
            return dt_ist.replace(tzinfo=None), dt_ist.isoformat()
        return dt, dt.replace(tzinfo=ist).isoformat()
    except Exception:
        try:
            naive = dt.replace(tzinfo=None) if getattr(dt, 'tzinfo', None) else dt
            return naive, dt.isoformat()
        except Exception:
            return None, None


@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
def api_dashboard_summary(request):
    """
    Return saved record counts across all 10 CoatingOS modules and the top 10
    most recent activity items scoped to the authenticated user or guest IP.
    """
    user = _resolve_optional_user(request)
    ip_address = get_client_ip(request) or ''

    counts = {
        'coating_calculator': 0,
        'specification_reading': 0,
        'coating_procedure': 0,
        'unit_rate_estimation': 0,
        'manpower_estimation': 0,
        'blaster_qualification': 0,
        'painter_qualification': 0,
        'tsa_qualification': 0,
        'inspection_reporting': 0,
        'contractor_management': 0,
    }
    activity_items = []

    def _add_activity(module_key, item_id, dt, title, subtitle, item_status, page, sub_tool=''):
        sort_dt, iso_dt = _format_ist_dt(dt)
        if not sort_dt:
            return
        activity_items.append({
            '_sort_dt': sort_dt,
            '_sort_id': int(item_id or 0),
            'module': module_key,
            'title': str(title or '').strip()[:140],
            'subtitle': str(subtitle or '').strip()[:160],
            'status': str(item_status or '').strip()[:60],
            'updated_at': iso_dt,
            'page': page,
            'sub_tool': str(sub_tool or '').strip()[:100],
        })

    # 1. Coating Calculator
    try:
        qs = _scope_dashboard_qs(CoatingCalculatorLog.objects.all(), user, ip_address)
        counts['coating_calculator'] = qs.count()
        for row in qs.order_by('-updated_at', '-id')[:10]:
            _add_activity(
                'coating_calculator',
                row.id,
                row.updated_at or row.created_at,
                row.tool_name or row.tool_id or 'Coating Calculation',
                row.project_name or row.category or 'Coating Calculator',
                'Calculated',
                'coating-calculator',
                row.tool_id or '',
            )
    except Exception:
        pass

    # 2-9. Standard draft-aware module record tables
    standard_modules = (
        (
            'specification_reading',
            SpecificationRecord,
            'specification-reading',
            lambda r: r.proj_desc or r.spec_id or r.din_no or 'Specification Record',
            lambda r: r.cust_name or r.proj_no or r.spec_id or 'Specification Reading',
            lambda r: r.status or 'Draft',
            lambda r: r.spec_id or '',
        ),
        (
            'coating_procedure',
            ProcedureRecord,
            'coating-procedure',
            lambda r: r.doc_title or r.doc_no or 'Coating Procedure',
            lambda r: r.project_name or r.client_name or r.doc_no or 'Coating Procedure',
            lambda r: r.status or 'Draft',
            lambda r: r.doc_no or '',
        ),
        (
            'unit_rate_estimation',
            UnitRateRecord,
            'unit-rate-estimation',
            lambda r: r.project_name or r.est_no or 'Unit Rate Estimation',
            lambda r: r.customer or r.est_no or 'Unit Rate Estimation',
            lambda r: r.status or 'Draft',
            lambda r: r.est_no or '',
        ),
        (
            'manpower_estimation',
            ManpowerRecord,
            'manpower-estimation',
            lambda r: r.project_name or r.est_no or 'Manpower Estimation',
            lambda r: r.customer or r.est_no or 'Manpower Estimation',
            lambda r: r.status or 'Draft',
            lambda r: r.est_no or '',
        ),
        (
            'blaster_qualification',
            BlasterRecord,
            'blaster-qualification',
            lambda r: r.operator_name or r.rep_no or 'Blaster Qualification',
            lambda r: r.project_name or r.rep_no or 'Blaster Qualification',
            lambda r: r.verdict or r.status or 'PENDING',
            lambda r: r.rep_no or '',
        ),
        (
            'painter_qualification',
            PainterRecord,
            'painter-qualification',
            lambda r: r.operator_name or r.rep_no or 'Painter Qualification',
            lambda r: r.project_name or r.rep_no or 'Painter Qualification',
            lambda r: r.verdict or r.status or 'PENDING',
            lambda r: r.rep_no or '',
        ),
        (
            'tsa_qualification',
            TsaRecord,
            'tsa-qualification',
            lambda r: r.operator_name or r.rep_no or 'TSA Qualification',
            lambda r: r.project_name or r.rep_no or 'TSA Qualification',
            lambda r: r.verdict or r.status or 'PENDING',
            lambda r: r.rep_no or '',
        ),
        (
            'inspection_reporting',
            InspectionRecord,
            'inspection-reporting',
            lambda r: r.project_name or r.report_no or 'Inspection Report',
            lambda r: r.customer or r.report_no or 'Inspection & Reporting',
            lambda r: r.verdict or r.status or 'Draft',
            lambda r: r.report_no or '',
        ),
    )

    for mod_key, model_cls, page_key, title_fn, sub_fn, status_fn, tool_fn in standard_modules:
        try:
            qs = _scope_dashboard_qs(model_cls.objects.filter(is_active_draft=False), user, ip_address)
            counts[mod_key] = qs.count()
            for row in qs.order_by('-updated_at', '-id')[:10]:
                _add_activity(
                    mod_key,
                    row.id,
                    row.updated_at or row.created_at,
                    title_fn(row),
                    sub_fn(row),
                    status_fn(row),
                    page_key,
                    tool_fn(row),
                )
        except Exception:
            pass

    # 10. Contractor Management (aggregate across contractor models)
    contractor_total = 0
    contractor_models = (
        ContractorProject,
        ContractorSite,
        ContractorEmployee,
        ContractorAsset,
        ContractorConsumable,
        ContractorDailyLog,
        ContractorStockTransaction,
    )
    for c_model in contractor_models:
        try:
            c_qs = _scope_dashboard_qs(c_model.objects.all(), user, ip_address)
            contractor_total += c_qs.count()
        except Exception:
            pass
    counts['contractor_management'] = contractor_total

    try:
        proj_qs = _scope_dashboard_qs(ContractorProject.objects.all(), user, ip_address)
        for row in proj_qs.order_by('-updated_at', '-id')[:5]:
            _add_activity(
                'contractor_management',
                row.id,
                row.updated_at or row.created_at,
                row.name or row.code or 'Contractor Project',
                row.client or row.site_name or 'Contractor Management',
                row.status or 'Active',
                'contractor-management',
                row.code or row.project_code or '',
            )
    except Exception:
        pass

    try:
        dpr_qs = _scope_dashboard_qs(ContractorDailyLog.objects.all(), user, ip_address)
        for row in dpr_qs.order_by('-updated_at', '-id')[:5]:
            _add_activity(
                'contractor_management',
                row.id,
                row.updated_at or row.created_at,
                row.action or row.log_code or 'Daily Progress Log',
                row.site_name or row.log_date or 'Contractor DPR',
                row.log_type or 'progress',
                'contractor-management',
                row.log_code or '',
            )
    except Exception:
        pass

    activity_items.sort(key=lambda x: (x['_sort_dt'], x['_sort_id']), reverse=True)
    recent_activity = []
    for item in activity_items[:10]:
        item.pop('_sort_dt', None)
        item.pop('_sort_id', None)
        recent_activity.append(item)

    total_records = sum(counts.values())

    return Response({
        'scope': 'user' if user else 'guest',
        'counts': counts,
        'total_records': total_records,
        'recent_activity': recent_activity,
    })


ALLOWED_MEDIA_EXTENSIONS = {
    '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg',
    '.pdf', '.doc', '.docx', '.xls', '.xlsx',
}
MAX_MEDIA_UPLOAD_BYTES = 10 * 1024 * 1024


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@parser_classes([MultiPartParser, FormParser])
def api_upload_media(request):
    """Upload a media file (image or document) to MEDIA_ROOT/coating_os/<folder>/."""
    import os
    from uuid import uuid4
    from django.conf import settings
    from django.core.files.storage import default_storage

    uploaded_file = request.FILES.get('file')
    if not uploaded_file:
        return Response(
            {'error': 'No file provided.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if uploaded_file.size > MAX_MEDIA_UPLOAD_BYTES:
        return Response(
            {'error': 'File size exceeds 10 MB limit.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    ext = os.path.splitext(uploaded_file.name)[1].lower()
    if ext not in ALLOWED_MEDIA_EXTENSIONS:
        return Response(
            {'error': f'Unsupported file extension: {ext or "none"}.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    raw_folder = request.data.get('folder') or 'general'
    folder = re.sub(r'[^a-zA-Z0-9_-]', '', str(raw_folder)) or 'general'

    base_name = os.path.basename(uploaded_file.name)
    safe_filename = re.sub(r'[^a-zA-Z0-9._-]', '_', base_name) or f'upload{ext}'
    storage_key = f'coating_os/{folder}/{uuid4().hex[:12]}_{safe_filename}'

    saved_path = default_storage.save(storage_key, uploaded_file)
    media_url_prefix = settings.MEDIA_URL if settings.MEDIA_URL.endswith('/') else f'{settings.MEDIA_URL}/'
    relative_url = f'{media_url_prefix}{saved_path.lstrip("/")}'
    absolute_url = request.build_absolute_uri(relative_url)

    return Response(
        {
            'url': relative_url,
            'absolute_url': absolute_url,
            'path': saved_path,
            'filename': uploaded_file.name,
            'content_type': getattr(uploaded_file, 'content_type', '') or '',
            'size': uploaded_file.size,
        },
        status=status.HTTP_201_CREATED,
    )


def _call_gemini_generate_content(prompt_text, system_instruction=''):
    """Call Gemini generateContent REST API via urllib.request if GEMINI_API_KEY is configured."""
    import os
    import urllib.request
    import urllib.error

    api_key = os.environ.get('GEMINI_API_KEY', '').strip()
    if not api_key:
        return None

    model = os.environ.get('GEMINI_MODEL', 'gemini-2.0-flash').strip() or 'gemini-2.0-flash'
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}'

    payload = {
        'contents': [
            {
                'role': 'user',
                'parts': [{'text': prompt_text}],
            }
        ],
        'generationConfig': {
            'temperature': 0.3,
            'maxOutputTokens': 1024,
        },
    }
    if system_instruction:
        payload['systemInstruction'] = {
            'parts': [{'text': system_instruction}]
        }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read().decode('utf-8', errors='replace')
            data = json.loads(raw)
            candidates = data.get('candidates') or []
            if not candidates:
                return None
            parts = (candidates[0].get('content') or {}).get('parts') or []
            text_chunks = [p.get('text', '') for p in parts if isinstance(p, dict) and p.get('text')]
            return '\n'.join(text_chunks).strip() or None
    except Exception:
        return None


def _deterministic_ai_assistant_reply(prompt, context=None):
    """Deterministic coating-engineering knowledge fallback when GEMINI_API_KEY is not set."""
    q = (prompt or '').lower()

    if any(k in q for k in ('dft', 'wft', 'thickness', 'pa 2', 'pa2', '19840', 'volume solid', 'vs', 'coverage', 'spreading')):
        return (
            "DFT & Film Thickness Guidance (SSPC-PA 2 / ISO 19840):\n"
            "• SSPC-PA 2 Level 3: Average of spot readings must be 80%–120% of specified NDFT; no single gauge reading below 80%.\n"
            "• Wet Film Thickness (WFT): WFT = (DFT × 100) / Volume Solids (%).\n"
            "• Theoretical Spreading Rate (TSR): TSR (m²/L) = (Volume Solids % × 10) / DFT (µm).\n"
            "• Practical Coverage: Practical = TSR × (1 - Loss Factor / 100).\n"
            "Tip: Use CoatingOS → Coating Calculator (WFT/DFT & Paint Consumption) to run exact multi-coat calculations."
        )

    if any(k in q for k in ('dew', 'humidity', 'rh', '8502-4', 'climate', 'weather', 'ambient', 'condensation')):
        return (
            "Environmental & Dew Point Control (ISO 8502-4 / SSPC-PA 7):\n"
            "• Steel substrate temperature must be at least 3°C (5°F) above the dew point.\n"
            "• Relative humidity should generally stay below 85% during abrasive blasting and coating application.\n"
            "• Monitor ambient temp, steel temp, RH%, and dew point every 4 hours or whenever weather shifts.\n"
            "Tip: Log and verify ambient conditions in CoatingOS → Inspection Master."
        )

    if any(k in q for k in ('blast', 'sa 2.5', 'sa2.5', 'sa 3', 'sp 10', 'sp10', 'profile', 'abrasive', '8501', '4417', 'salt', 'bresle', '8502-9')):
        return (
            "Surface Preparation & Contamination Standards:\n"
            "• ISO 8501-1 Sa 2.5 / SSPC-SP 10 (NACE No. 2): Near-white metal blast cleaning; at least 95% of each unit area free of visible residues.\n"
            "• Anchor Profile (ASTM D4417 Method B/C): Typically 50–75 µm (2–3 mils) for epoxy/zinc systems, or 75–100 µm for TSA/high-build linings.\n"
            "• Soluble Salts (ISO 8502-9 Bresle): Typically ≤ 20–50 mg/m² (≤ 2–5 µg/cm²) depending on immersion/atmospheric service.\n"
            "Tip: Use CoatingOS → Abrasive Matrix & Salt Contamination ISO 8502-9 tools."
        )

    if any(k in q for k in ('12944', 'c5', 'cx', 'primer', 'ioz', 'zinc', 'epoxy', 'polyurethane', 'tsa', 'pfp', 'intumescent')):
        return (
            "Coating System & Standard Selection (ISO 12944 / NACE / AMPP):\n"
            "• C5 / CX High-Durability Systems: Typically 3-coat system — Zinc-rich primer (IOZ or Epoxy Zinc, 60–75 µm) + High-build Epoxy MIO intermediate (125–150 µm) + Aliphatic Polyurethane topcoat (50–75 µm), Total NDFT ~240–320 µm.\n"
            "• Thermal Spray Aluminium (TSA): ISO 2063 / SSPC-CS 23, typically 200–250 µm Al + silicone/epoxy sealer.\n"
            "• Passive Fire Protection (PFP): Epoxy intumescent thickness depends on Hp/A section factor and fire rating (UL 1709 / ISO 22899).\n"
            "Tip: Use CoatingOS → Specification Reading to structure project coating systems, or TSA / PFP Suites."
        )

    if any(k in q for k in ('module', 'coatingos', 'calculator', 'spec', 'contractor', 'lcc', 'how to', 'guide')):
        return (
            "BG CoatingOS™ Module Guide:\n"
            "• Coating Calculator: WFT/DFT, Volume Solids, Theoretical & Practical Coverage, SSPC-PA 2, Salt ISO 8502-9, TSA & PFP suites.\n"
            "• Surface Area Geometry: Structural steel, pipes, tanks, and BOQ take-off.\n"
            "• Specification Reading: Structured spec intake (Sections A–I, N) with AI Smart Extract and PDF report export.\n"
            "• Inspection Master & Contractor Management: Daily progress logs, NCRs, and QA/QC tracking."
        )

    ctx_note = ''
    if isinstance(context, dict) and context.get('page'):
        ctx_note = f" (Current module: {context.get('page')})"
    return (
        f"BG CoatingOS™ Engineering Assistant{ctx_note}:\n"
        "I can help with SSPC-PA 2 / ISO 19840 DFT rules, ISO 8501-1 / SSPC-SP 10 blast prep, "
        "ISO 8502-4 dew point margins (≥ 3°C above dew point), DFT/WFT/VS formulas (WFT = DFT × 100 / VS%), "
        "and CoatingOS module workflows. Ask a specific question about your coating system or standard!"
    )


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
def api_ai_assistant(request):
    """AI Coating Engineering Assistant endpoint (Gemini with deterministic coating fallback)."""
    data = request.data if isinstance(request.data, dict) else {}
    prompt = str(data.get('prompt') or '').strip()
    if not prompt:
        return Response(
            {'error': 'Prompt is required.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    history = data.get('history') if isinstance(data.get('history'), list) else []
    context = data.get('context') if isinstance(data.get('context'), dict) else {}

    history_lines = []
    for item in history[-6:]:
        if isinstance(item, dict):
            role = item.get('sender') or item.get('role') or 'user'
            txt = str(item.get('text') or item.get('content') or '').strip()
            if txt:
                history_lines.append(f"{role}: {txt}")

    system_instruction = (
        "You are the BG CoatingOS™ AI Coating Engineering Assistant. "
        "Provide concise, accurate, practical answers grounded in SSPC, NACE/AMPP, ISO 12944, "
        "ISO 8501/8502, ISO 19840, and ASTM coating standards, DFT/WFT/VS formulas, and CoatingOS modules."
    )
    full_prompt = prompt
    if context:
        full_prompt = f"Context: {json.dumps(context)}\n\n{full_prompt}"
    if history_lines:
        full_prompt = "Recent conversation:\n" + "\n".join(history_lines) + "\n\nUser question:\n" + full_prompt

    gemini_reply = _call_gemini_generate_content(full_prompt, system_instruction=system_instruction)
    if gemini_reply:
        return Response({
            'reply': gemini_reply,
            'answer': gemini_reply,
            'source': 'gemini',
        })

    fallback_reply = _deterministic_ai_assistant_reply(prompt, context=context)
    return Response({
        'reply': fallback_reply,
        'answer': fallback_reply,
        'source': 'deterministic-fallback',
    })


def _extract_text_from_uploaded_spec(uploaded_file):
    """Extract text from uploaded TXT or PDF file without requiring heavy external deps."""
    if not uploaded_file:
        return ''
    raw_bytes = uploaded_file.read()
    filename = (getattr(uploaded_file, 'name', '') or '').lower()

    if filename.endswith('.pdf') or raw_bytes[:4] == b'%PDF':
        try:
            import io
            from pypdf import PdfReader  # optional if installed
            reader = PdfReader(io.BytesIO(raw_bytes))
            pages = [p.extract_text() or '' for p in reader.pages]
            joined = '\n'.join(pages).strip()
            if joined:
                return joined
        except Exception:
            pass

        # Fallback: extract readable text runs / parentheses strings from PDF bytes
        decoded = raw_bytes.decode('latin-1', errors='ignore')
        paren_chunks = re.findall(r'\(([^()]{3,200})\)', decoded)
        if paren_chunks:
            cleaned = ' '.join(c.replace('\\n', ' ').replace('\\r', ' ') for c in paren_chunks)
            if len(cleaned.strip()) > 30:
                return cleaned.strip()
        ascii_runs = re.findall(r'[A-Za-z0-9][A-Za-z0-9\s.,;:/\-()%µ°+]{5,}', decoded)
        return '\n'.join(ascii_runs[:200]).strip()

    return raw_bytes.decode('utf-8', errors='replace').strip()


def _deterministic_extract_spec(text):
    """Deterministic regex/keyword extraction of coating specification fields."""
    src = text or ''

    def _find(patterns, default=''):
        for pat in patterns:
            m = re.search(pat, src, flags=re.IGNORECASE | re.MULTILINE)
            if m:
                val = m.group(1).strip(' :-–—\t\r\n')
                if val:
                    return val[:250]
        return default

    project_name = _find([
        r'(?:project\s*(?:name|title|description)?)\s*[:\-]\s*([^\n\r]{3,160})',
        r'(?:subject|title)\s*[:\-]\s*([^\n\r]{3,160})',
    ])
    client = _find([
        r'(?:client|customer|owner|company|end\s*user)\s*[:\-]\s*([^\n\r]{2,140})',
    ])
    std_matches = re.findall(
        r'\b(?:ISO\s*\d+(?:-\d+)?(?:\s*[A-Z0-9\-]+)?|SSPC-[A-Z0-9\s\-]+|NACE\s*(?:No\.?\s*\d+|[A-Z0-9]+)|ASTM\s*[A-Z]\d+|SAES-[A-Z]-\d+)\b',
        src,
        flags=re.IGNORECASE,
    )
    standard = ', '.join(dict.fromkeys(s.strip() for s in std_matches[:5])) if std_matches else _find([
        r'(?:standard|specification|spec\s*ref|code)\s*[:\-]\s*([^\n\r]{2,140})',
    ])
    surface_prep = _find([
        r'(?:surface\s*prep(?:aration)?|blast(?:ing)?|cleaning)\s*[:\-]\s*([^\n\r]{3,180})',
        r'(\b(?:Sa\s*2\.5|Sa\s*3|SSPC-SP\s*\d+|NACE\s*No\.?\s*\d+)[^\n\r]{0,120})',
    ])
    primer = _find([
        r'(?:primer|1st\s*coat|first\s*coat)\s*[:\-]\s*([^\n\r]{3,160})',
    ])
    intermediate = _find([
        r'(?:intermediate|mid\s*coat|2nd\s*coat|second\s*coat)\s*[:\-]\s*([^\n\r]{3,160})',
    ])
    topcoat = _find([
        r'(?:top\s*coat|finish\s*coat|3rd\s*coat|final\s*coat)\s*[:\-]\s*([^\n\r]{3,160})',
    ])
    total_dft = _find([
        r'(?:total\s*dft|total\s*ndft|total\s*thickness|nominal\s*dft)\s*[:\-]\s*([^\n\r]{1,60})',
        r'(\b\d{2,4}\s*(?:µm|um|microns?|mils)\b)',
    ])
    notes = _find([
        r'(?:notes?|remarks?|comments?)\s*[:\-]\s*([^\n\r]{3,240})',
    ])

    return {
        'projectName': project_name,
        'client': client,
        'standard': standard,
        'surfacePrep': surface_prep,
        'primer': primer,
        'intermediate': intermediate,
        'topcoat': topcoat,
        'totalDft': total_dft,
        'notes': notes,
    }


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@parser_classes([MultiPartParser, FormParser, JSONParser])
def api_ai_spec_extract(request):
    """Extract structured coating specification fields from pasted text or uploaded txt/pdf file."""
    text = str(request.data.get('text') or '').strip() if hasattr(request, 'data') else ''
    uploaded_file = request.FILES.get('file') if hasattr(request, 'FILES') else None

    if uploaded_file:
        file_text = _extract_text_from_uploaded_spec(uploaded_file)
        if file_text:
            text = f"{text}\n{file_text}".strip() if text else file_text

    if not text:
        return Response(
            {'error': 'Provide specification text or upload a TXT/PDF file.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    expected_keys = [
        'projectName', 'client', 'standard', 'surfacePrep',
        'primer', 'intermediate', 'topcoat', 'totalDft', 'notes',
    ]

    gemini_prompt = (
        "Extract coating specification details from the following text and return ONLY valid JSON "
        "with exact keys: projectName, client, standard, surfacePrep, primer, intermediate, topcoat, totalDft, notes. "
        "Use empty string \"\" for any missing field.\n\n"
        f"Specification Text:\n{text[:12000]}"
    )
    gemini_raw = _call_gemini_generate_content(gemini_prompt)
    if gemini_raw:
        try:
            cleaned_json = re.sub(r'^```(?:json)?\s*|\s*```$', '', gemini_raw.strip(), flags=re.IGNORECASE)
            parsed = json.loads(cleaned_json)
            if isinstance(parsed, dict):
                extracted = {k: str(parsed.get(k) or '').strip() for k in expected_keys}
                return Response({'extracted': extracted, 'source': 'gemini'})
        except Exception:
            pass

    extracted = _deterministic_extract_spec(text)
    return Response({'extracted': extracted, 'source': 'deterministic-fallback'})


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
def api_upgrade_plan(request):
    """Activate Pro plan for authenticated users or record a plan/sales inquiry."""
    data = request.data if isinstance(request.data, dict) else {}
    plan = str(data.get('plan') or 'Standard').strip() or 'Standard'
    mode = str(data.get('mode') or 'upgrade').strip().lower()
    user = _resolve_optional_user(request)

    full_name = str(data.get('full_name') or data.get('name') or '').strip()
    email = str(data.get('email') or '').strip()
    company = str(data.get('company') or '').strip()
    phone = str(data.get('phone') or '').strip()
    note_message = str(data.get('message') or '').strip()

    def _record_inquiry(default_name='Guest User', default_email='guest@bgcoating.com'):
        ContactSubmission.objects.create(
            full_name=(full_name or default_name)[:150],
            company=company[:150],
            email=(email or default_email)[:254],
            phone=(phone or 'Not Provided')[:50],
            service_of_interest=f'BG CoatingOS {plan} Plan Inquiry'[:150],
            message=note_message or f'Plan upgrade / inquiry request for {plan} plan (mode={mode}).',
        )

    if user is not None:
        profile, _ = UserProfile.objects.get_or_create(user=user)
        if mode == 'inquiry':
            _record_inquiry(
                default_name=profile.full_name or user.get_full_name() or user.username,
                default_email=user.email or 'user@bgcoating.com',
            )
            return Response({
                'status': 'inquiry_recorded',
                'is_pro': profile.is_pro,
                'plan': plan,
                'message': f'Your {plan} plan inquiry has been logged. Our team will reach out shortly.',
            }, status=status.HTTP_201_CREATED)

        profile.is_pro = True
        profile.pro_activated_at = timezone.now()
        profile.save()
        return Response({
            'status': 'ok',
            'is_pro': profile.is_pro,
            'plan': plan,
            'message': f'{plan} plan activated! Executive PRO modules are now unlocked.',
        })

    if email or full_name:
        _record_inquiry()

    return Response({
        'status': 'inquiry_recorded',
        'is_pro': False,
        'plan': plan,
        'message': (
            f'Your {plan} plan request has been recorded. Sign in or create an account to activate Pro immediately.'
        ),
    }, status=status.HTTP_200_OK)



