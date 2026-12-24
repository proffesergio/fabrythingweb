from django.db.models import ForeignKey
from rest_framework.response import Response
from rest_framework.views import exception_handler 
from rest_framework.exceptions import AuthenticationFailed,NotAuthenticated,PermissionDenied
from rest_framework.pagination import PageNumberPagination
from django.forms.models import model_to_dict
from functools import wraps
from django.db.models import Q
from django.db import connection, models
from rest_framework import serializers
from django.urls.resolvers import URLPattern,get_resolver,URLResolver
from django.core.serializers import serialize
import json

def getDynamicFormModels():
    return {
        'product':'catalog.Products',
        'category':'catalog.Categories',
        'warehouse':'inventory.Warehouse',
        'supplier':'accounts.Users',
        'rackShelfFloor':'inventory.RackAndShelvesAndFloor',
        'users':'accounts.Users',
    }

def getSuperAdminDynamicFormModels():
    return {
        'modules':'accounts.Modules',
    }

def isPlatformScope(user):
    """The widening rule the admin list views already use
    (ProductListView/CategoryListView): Super Admins and domain-root users
    operate on the whole platform's rows, everyone else only on their domain.

    Row-visibility widening for an ALREADY-AUTHORISED staff user ONLY -- this
    must never be used alone to decide whether a request is authorized (it is
    True for any self-signed-up Customer/Rider/Restaurant too; see
    isPlatformStaff below)."""
    return user.role == 'Super Admin' or user.domain_user_id_id == user.id


# Back-office roles that may ever act as platform staff. Kept alongside
# isPlatformStaff so callers that need the role-only half of the check (e.g.
# an admin list view that must still show a legitimate domain-scoped Staff
# sub-account their OWN tenant's rows, just not the widened cross-tenant
# view) have one place to import it from rather than re-typing the tuple.
PLATFORM_STAFF_ROLES = ("Admin", "Super Admin", "Staff")


def isPlatformStaff(user):
    """The canonical authorization predicate for platform/admin-only
    endpoints -- use this, never isPlatformScope alone, to decide whether a
    request may act as platform staff.

    The trap: isPlatformScope(user) is True for ANY domain-root user, and
    Users.save() self-assigns domain_user_id = self.id for any account
    created without one -- which includes every Customer who self-signs-up
    at /api/store/auth/signup/ (and Rider/Restaurant accounts created through
    their own onboarding flows). That made a plain self-signed-up Customer
    their own domain root, so isPlatformScope(customer) was True and every
    call site that used it alone as the authorization check (admin product/
    category list, price sync, quick-update, bulk shipping, product import,
    cross-domain product/category editing) let that customer through as if
    they were an admin -- both a privilege escalation and, for the product
    list, a confidential-data leak (base_price/source_price/source_url/
    initial_buying_price).

    A back-office role (Admin/Super Admin/Staff) that is ALSO platform-scoped
    -- i.e. Super Admin, or a domain-root account holding one of those roles.
    This still excludes a Staff/Admin sub-account created *under* someone
    else's domain (isPlatformScope is False for them), which must stay
    confined to its own tenant -- matching chat.permissions.IsChatStaff and
    storefront.permissions.IsPlatformStaff, which both delegate here."""
    return user.role in PLATFORM_STAFF_ROLES and isPlatformScope(user)

def checkisFileField(field):
    return field in ['image','file','path','video','audio','profile_pic']

def getExludeFields():
    # Manage free_shipping through the product quick-update/bulk endpoints,
    # alongside is_active, rather than exposing it in the generic form schema.
    return ['id','created_at','updated_at','domain_user_id','added_by_user_id','created_by_user_id','updated_by_user_id','is_staff','is_superuser','is_active','plan_type','last_login','last_device','date_joined','last_ip','domain_name','free_shipping']

def getDynamicFormFields(model_instance,domain_user_id,skip_related=[],skip_fields=[]):
    fields={'text':[],'select':[],'checkbox':[],'radio':[],'textarea':[],'json':[],'file':[]}
    for field in model_instance._meta.fields:
        if field.name in getExludeFields() or field.name in skip_fields:
            continue

        label=field.name.replace('_',' ').title()
        fielddata={
            'name':field.name,
            'label':label,
            'placeholder':'Enter '+label,
            'default':model_instance.__dict__[field.name] if field.name in model_instance.__dict__ else '',
            'required':not field.null,
        }
        if checkisFileField(field.name):
            fielddata['type']='file'
        elif field.get_internal_type()=='TextField':
            fielddata['type']='textarea'
        elif field.get_internal_type()=='JSONField':
            fielddata['type']='json'
        elif field.get_internal_type()=='CharField' and field.choices:
            fielddata['type']='select'
            fielddata['options']=[{'id':choice[0],'value':choice[1]} for choice in field.choices]
        elif field.get_internal_type()=='CharField' or field.get_internal_type()=='IntegerField' or field.get_internal_type()=='DecimalField' or field.get_internal_type()=='FloatField':
            fielddata['type']='text'
        elif field.get_internal_type()=='BooleanField' or field.get_internal_type()=='NullBooleanField':
            fielddata['type']='checkbox'
        elif field.get_internal_type()=='DateField': 
            fielddata['type']='text'
            fielddata['isDate']=True
        elif field.get_internal_type()=='DateTimeField':
            fielddata['type']='text'
            fielddata['isDateTime']=True
        else:
            fielddata['type']='text'
            if isinstance(field,ForeignKey):
                if field.name in skip_related:
                    fields['text'].append(fielddata)
                    continue

                related_model=field.related_model
                related_key=field.name
                related_key_name=''

                if hasattr(related_model,'defaultkey'):
                    related_key_name=related_model.defaultkey()
                    options=related_model.objects.filter(domain_user_id=domain_user_id).values_list('id',related_key_name,related_model.defaultkey())
                else:
                    related_key_name=related_model._meta.pk.name
                    options=related_model.objects.filter(domain_user_id=domain_user_id).values_list('id',related_key_name,'name')

                fielddata['options']=[{'id':option[0],'value':option[1]} for option in options]
                fielddata['type']='select'
                fielddata['default']=model_to_dict(model_instance)[field.name] if field.name in model_to_dict(model_instance) else ''
        fields[fielddata['type']].append(fielddata)                
    return fields


def absolutize_media_url(value, request):
    """Turn one stored image path into a URL a client can actually load.

    ``core.storage.save_file`` returns a *relative* path
    (``/api/media/<sha256>/``) when the DB-blob fallback is used (see
    ``core/storage.py``), and that path is stored verbatim on a product or
    category. It is meaningless to a client on a different origin — the
    storefront (fabrything.com) is not the API (fabrythingweb.onrender.com) —
    so it must be made absolute at serialization time, not in the database
    (~600 rows already carry it, and a migration would hard-code one
    environment).

    Already-absolute URLs are returned unchanged: many products still carry
    ``http(s)://`` source URLs from the partner stores they were scraped
    from, and those must never be rewritten. `None`/empty values pass through
    unchanged too.

    A missing ``request`` is a bug in the calling serializer's context, not
    something to paper over — returning the relative path unchanged here
    would silently reproduce exactly the bug this helper exists to fix, so it
    raises instead of guessing. Every call site must pass
    ``context={'request': request}``.
    """
    if not value:
        return value
    if not isinstance(value, str):
        # A legacy row can carry a stray non-string entry (e.g. a dict or
        # int) in the `image` JSONField. That is malformed data, not a
        # missing-request bug -- degrade gracefully by leaving it untouched
        # instead of crashing the whole response on `.startswith()`. Matches
        # the same guard in purge_demo_catalog._is_demo_image.
        return value
    if value.startswith('http://') or value.startswith('https://'):
        return value
    if request is None:
        raise ValueError(
            f"absolutize_media_url() needs a request in serializer context to "
            f"resolve relative path {value!r} — pass context={{'request': request}}."
        )
    return request.build_absolute_uri(value)


def absolutize_image_list(images, request):
    """Apply ``absolutize_media_url`` across a product/category ``image``
    JSONField, which stores a list of paths/URLs. ``None`` or an empty list
    pass through unchanged."""
    if not images:
        return images
    return [absolutize_media_url(url, request) for url in images]


def renderResponse(data,message,status=200):
    if status>=200 and status<300:
        return Response({'data':data,'message':message},status=status)
    else:
        if isinstance(data,dict):
            # `errors` stays a flat list of messages so existing consumers keep
            # working. `field_errors` preserves which field each message belongs
            # to — without it a form can only toast "Validation error" and the
            # user has no way to learn which input the server rejected.
            return Response({'errors':parseDictToList(data),'field_errors':data,'message':message},status=status)
        elif isinstance(data,list):
            return Response({'errors':data,'message':message},status=status)
        else:
            return Response({'errors':[data],'message':message},status=status)
        
class PublicCacheMixin:
    """Edge-cache successful public GETs (catalog/config/search surfaces).

    Without this, every shopper *and crawler* hit runs Django + Postgres and
    burns Vercel CDN/function quota. `s-maxage` lets the shared CDN cache
    serve repeat hits for 1 hour (stale-while-revalidate for a day absorbs
    bot bursts without hammering the origin); browsers revalidate
    (`max-age=0`) so a logged-in session is never shown a stale private
    response. Only apply to
    AllowAny endpoints whose payload does not depend on the caller. Pair
    with `authentication_classes = []` on the view: DRF's default session
    auth makes the response `Vary: Cookie`, which shared caches (Vercel
    edge included) refuse to store.
    """

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        if request.method == 'GET' and 200 <= response.status_code < 300:
            response['Cache-Control'] = (
                'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400'
            )
        return response


def parseDictToList(data):
    values=[]
    for key,value in data.items():
        # A bare string must not be extended — that would split it into
        # characters. DRF errors are usually lists, but not always.
        if isinstance(value,(list,tuple)):
            values.extend(value)
        else:
            values.append(value)
    return values

def custom_exception_handler(exc, context):
    response=exception_handler(exc,context)

    if isinstance(exc,AuthenticationFailed):
        response_data={
            'message':exc.detail,
            'errors':exc.detail.get('messages',[])
        }
        return renderResponse(data=response_data['errors'],message=response_data['message']['detail'],status=exc.status_code)
    elif isinstance(exc,NotAuthenticated):
        return renderResponse(data='User Not Authenticated',message='User Not Authenticated',status=exc.status_code)
    elif isinstance(exc,PermissionDenied):
        return renderResponse(data="You Don't Have Permission to Access this page",message='Permission Denied',status=exc.status_code)
    return response
        
    
class CustomPageNumberPagination(PageNumberPagination):
    page_size_query_param='pageSize'
    max_page_size=100


def resolves_to_orderable_field(queryset, ordering):
    """True if `ordering` (optionally a leading '-' for descending) names a
    real field on `queryset`'s model or one of the queryset's own
    annotations -- i.e. it is safe to pass to `queryset.order_by()` without
    Django raising `FieldError`. Shared by `apply_requested_ordering` below
    and by storefront/views.py's own ordering-alias resolution so the two
    validation paths cannot drift apart.
    """
    if not ordering:
        return False

    field_name = ordering[1:] if ordering.startswith('-') else ordering
    if not field_name:
        return False

    model_field_names = {f.name for f in queryset.model._meta.get_fields()}
    annotation_names = set(queryset.query.annotations.keys())
    return field_name in model_field_names or field_name in annotation_names


def apply_requested_ordering(queryset, ordering):
    """Safely apply a user-supplied `ordering` query param to `queryset`.

    Both common_list_decorator implementations used to pass the raw query
    param straight to queryset.order_by(). That is fine for a real column
    (e.g. ``name`` or ``-created_at``) but a view's get_queryset() often maps
    *friendly* ordering names (``newest``, ``price_low``, ...) to a real field
    itself (see storefront/views.py) and only ever intended those friendly
    names to reach here -- 'newest' is not a column on any model, so
    order_by('newest') raises django.core.exceptions.FieldError, which
    surfaces as a bare 500. The same is true of any typo or garbage value a
    client sends (`?ordering=;DROP ...`).

    A query param must never be able to 500 a list endpoint. Validate the
    (optionally '-'-prefixed) field name against the queryset's model fields
    and its own annotations before ordering by it; if it doesn't resolve to
    either, leave the queryset exactly as it was handed in -- the view has
    likely already ordered it correctly (as storefront's get_queryset does)
    -- rather than raising or silently returning unordered data.
    """
    if resolves_to_orderable_field(queryset, ordering):
        return queryset.order_by(ordering)
    return queryset


class CommonListAPIMixin:
    serializer_class=None
    pagination_class=CustomPageNumberPagination

    def get_queryset(self):
        raise NotImplementedError('get_queryset method not implemented')
    
    def common_list_decorator(serializer_class):
        def decorator(list_method):
            @wraps(list_method)
            def wrapped_list_method(self,request,*args,**kwargs):
                queryset=self.get_queryset()
                search_query=self.request.query_params.get('search',None)

                if search_query:
                    search_conditions=Q()

                    for field in serializer_class.Meta.model._meta.get_fields():
                        if isinstance(field,(models.CharField,models.TextField)):
                            search_conditions|=Q(**{f"{field.name}__icontains":search_query})
                    queryset=queryset.filter(search_conditions)

                ordering=self.request.query_params.get('ordering',None)
                queryset=apply_requested_ordering(queryset,ordering)

                page=self.paginate_queryset(queryset)

                if page is not None:
                    serializer=self.get_serializer(page,many=True)
                    data=serializer.data
                    total_pages=self.paginator.page.paginator.num_pages
                    current_page=self.paginator.page.number
                    page_size=self.paginator.page.paginator.per_page
                    total_items=self.paginator.page.paginator.count
                else:
                    serializer=self.get_serializer(queryset,many=True)
                    data=serializer.data
                    total_pages=1
                    current_page=1
                    page_size=len(data)
                    total_items=len(data)

                return renderResponse(data={'data':data,'totalPages':total_pages,'currentPage':current_page,'pageSize':page_size,'totalItems':total_items},message='Data Retrieved Successfully',status=200)
            return wrapped_list_method
        return decorator


class CommonListAPIMixinWithFilter:
    serializer_class=None
    pagination_class=CustomPageNumberPagination

    def get_queryset(self):
        raise NotImplementedError('get_queryset method not implemented')
    
    def common_list_decorator(serializer_class):
        def decorator(list_method):
            @wraps(list_method)
            def wrapped_list_method(self,request,*args,**kwargs):
                queryset=self.get_queryset()
                search_query=self.request.query_params.get('search',None)

                filtered_params=self.request.query_params.dict()
                key_to_remove=['search','ordering','pageSize','page']
                for key in key_to_remove:
                    if key in filtered_params:
                        filtered_params.pop(key,None)
                
                if filtered_params:
                    search_conditions=Q()
                    for key,value in filtered_params.items():
                        search_conditions|=Q(**{f"{key}":value})
                    queryset=queryset.filter(search_conditions)

                if search_query:
                    search_conditions=Q()

                    for field in serializer_class.Meta.model._meta.get_fields():
                        if isinstance(field,(models.CharField,models.TextField)):
                            search_conditions|=Q(**{f"{field.name}__icontains":search_query})
                    queryset=queryset.filter(search_conditions)

                ordering=self.request.query_params.get('ordering',None)
                queryset=apply_requested_ordering(queryset,ordering)

                page=self.paginate_queryset(queryset)

                if page is not None:
                    serializer=self.get_serializer(page,many=True)
                    data=serializer.data
                    total_pages=self.paginator.page.paginator.num_pages
                    current_page=self.paginator.page.number
                    page_size=self.paginator.page.paginator.per_page
                    total_items=self.paginator.page.paginator.count
                else:
                    serializer=self.get_serializer(queryset,many=True)
                    data=serializer.data
                    total_pages=1
                    current_page=1
                    page_size=len(data)
                    total_items=len(data)
                filterFields=[{"key":field.name,"option":[{"id":choice[0],'value':choice[1]} for choice in field.choices] if field.choices else None } for field in serializer_class.Meta.model._meta.fields if field.name in serializer_class.Meta.fields]
                return renderResponse(data={'filterFields':filterFields,'data':data,'totalPages':total_pages,'currentPage':current_page,'pageSize':page_size,'totalItems':total_items},message='Data Retrieved Successfully',status=200)
            return wrapped_list_method
        return decorator


def createParsedCreatedAtUpdatedAt(cls):
    cls.formatted_created_at=serializers.SerializerMethodField()
    cls.formatted_updated_at=serializers.SerializerMethodField()

    def get_formatted_created_at(self,obj):
        return obj.created_at.strftime('%dth %B %Y, %H:%M')
    
    def get_formatted_updated_at(self,obj):
        return obj.updated_at.strftime('%dth %B %Y, %H:%M')
    
    cls.get_formatted_created_at=get_formatted_created_at
    cls.get_formatted_updated_at=get_formatted_updated_at

    original_to_representation=cls.to_representation

    @wraps(original_to_representation)
    def to_representation(self,obj):
        representation=original_to_representation(self,obj)
        representation['created_at']=self.get_formatted_created_at(obj)
        representation['updated_at']=self.get_formatted_updated_at(obj)
        return representation
    
    cls.to_representation=to_representation
    return cls

def list_project_urls(patterns,parent_pattern=''):
    url_list=[]
    for pattern in patterns:
        if isinstance(pattern,URLPattern):
            url_list.append("/"+parent_pattern+str(pattern.pattern))
        elif isinstance(pattern,URLResolver):
            url_list.extend(list_project_urls(pattern.url_patterns,parent_pattern+str(pattern.pattern)))
    return url_list

def convertModeltoJSON(model):
    serialized_model=serialize('json',model)
    serializers_data=json.loads(serialized_model)
    modelItems=[]
    for data in serializers_data:
        data['fields']['id']=data['pk']
        modelItems.append(data['fields'])
    return modelItems


def executeQuery(query,params):
    with connection.cursor() as cursor:
        cursor.execute(query,params)
        columns=[col[0] for col in cursor.description]
        return [dict(zip(columns,row)) for row in cursor.fetchall()]
