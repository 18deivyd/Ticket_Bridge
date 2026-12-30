from django.conf import settings
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import RespuestaTicket, Ticket, TicketAdjunto, Usuario
from .validators import validate_attachment_upload, validate_image_upload


def _build_media_url(request, file_field) -> str | None:
    if not file_field:
        return None
    if request is not None:
        return request.build_absolute_uri(file_field.url)
    base_url = getattr(settings, 'BACKEND_BASE_URL', '').rstrip('/')
    if base_url:
        return f'{base_url}{file_field.url}'
    return file_field.url


class UsuarioMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = Usuario
        fields = ['id_usuario', 'usuario_seccion', 'nombre', 'correo', 'rol', 'grupo']


class RespuestaTicketSerializer(serializers.ModelSerializer):
    usuario_detalle = UsuarioMiniSerializer(source='usuario', read_only=True)

    class Meta:
        model = RespuestaTicket
        fields = [
            'id_respuesta',
            'ticket',
            'usuario',
            'usuario_detalle',
            'contenido',
            'es_nota_interna',
            'mencionados',
            'fecha_creacion',
        ]


class TicketAdjuntoSerializer(serializers.ModelSerializer):
    archivo_url = serializers.SerializerMethodField()

    class Meta:
        model = TicketAdjunto
        fields = ['id_adjunto', 'archivo', 'archivo_url', 'content_id', 'fecha_subida']

    def validate_archivo(self, value):
        validate_attachment_upload(value)
        return value

    def get_archivo_url(self, obj):
        return _build_media_url(self.context.get('request'), obj.archivo)


class TicketSerializer(serializers.ModelSerializer):
    creado_por_detalle = UsuarioMiniSerializer(source='creado_por', read_only=True)
    asignado_a_detalle = UsuarioMiniSerializer(source='asignado_a', read_only=True)
    colaborador_detalle = UsuarioMiniSerializer(source='colaborador', read_only=True)
    respuestas = serializers.SerializerMethodField()
    adjuntos = TicketAdjuntoSerializer(many=True, read_only=True)
    imagen = serializers.ImageField(required=False, allow_null=True)
    imagen_url = serializers.SerializerMethodField()

    class Meta:
        model = Ticket
        fields = '__all__'
        extra_kwargs = {
            'creado_por': {'required': False, 'allow_null': True},
            'asignado_a': {'required': False, 'allow_null': True},
            'colaborador': {'required': False, 'allow_null': True},
            'grupo': {'required': False, 'allow_null': True, 'allow_blank': True},
            'fecha_eliminacion': {'required': False, 'allow_null': True},
            'en_papelera': {'required': False},
        }

    def validate_imagen(self, value):
        if value is not None:
            validate_image_upload(value)
        return value

    def get_imagen_url(self, obj):
        return _build_media_url(self.context.get('request'), obj.imagen)

    def get_respuestas(self, obj):
        qs = obj.respuestas.select_related('usuario').all()
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user and getattr(user, 'is_authenticated', False):
            es_staff_o_soporte = (
                user.is_superuser
                or getattr(user, 'rol', None) in ('superuser', 'admin', 'agente')
            )
            if not es_staff_o_soporte:
                qs = qs.filter(es_nota_interna=False)
        return RespuestaTicketSerializer(qs, many=True, context=self.context).data


class TicketListSerializer(serializers.ModelSerializer):
    creado_por_detalle = UsuarioMiniSerializer(source='creado_por', read_only=True)
    asignado_a_detalle = UsuarioMiniSerializer(source='asignado_a', read_only=True)
    colaborador_detalle = UsuarioMiniSerializer(source='colaborador', read_only=True)

    class Meta:
        model = Ticket
        fields = [
            'id_ticket',
            'asunto',
            'descripcion',
            'estado',
            'prioridad',
            'grupo',
            'creado_por_detalle',
            'asignado_a',
            'asignado_a_detalle',
            'colaborador',
            'colaborador_detalle',
            'en_papelera',
            'fecha_eliminacion',
            'fecha_creacion',
        ]


class RegistroSerializer(serializers.ModelSerializer):
    correo = serializers.EmailField(required=True)
    nombre = serializers.CharField(required=True)
    password = serializers.CharField(write_only=True, required=True, min_length=6)
    grupo = serializers.ChoiceField(
        choices=Usuario.GRUPO_CHOICES,
        required=False,
        default='tecnologia',
    )

    class Meta:
        model = Usuario
        fields = ['id_usuario', 'nombre', 'correo', 'usuario_seccion', 'password', 'rol', 'grupo']
        extra_kwargs = {
            'rol': {'required': False},
            'usuario_seccion': {'required': False, 'allow_null': True, 'allow_blank': True},
        }

    def validate_correo(self, value: str) -> str:
        correo_normalizado = value.strip().lower()
        if Usuario.objects.filter(correo__iexact=correo_normalizado).exists():
            raise serializers.ValidationError('Ya existe una cuenta registrada con este correo.')
        return correo_normalizado

    def validate_usuario_seccion(self, value: str | None) -> str | None:
        if not value:
            return value
        cleaned = value.strip().lower()
        if Usuario.objects.filter(usuario_seccion__iexact=cleaned).exists():
            raise serializers.ValidationError('Este nombre de usuario ya está en uso.')
        return cleaned

    def validate(self, attrs):
        request = self.context.get('request')
        request_user = getattr(request, 'user', None)
        is_authenticated = bool(request_user and request_user.is_authenticated)
        es_superuser = is_authenticated and (
            request_user.is_superuser or getattr(request_user, 'rol', None) == 'superuser'
        )
        es_admin = is_authenticated and getattr(request_user, 'rol', None) == 'admin'

        requested_rol = attrs.get('rol')
        requested_grupo = attrs.get('grupo') or 'tecnologia'

        if es_superuser:
            attrs['rol'] = requested_rol or 'cliente'
            attrs['grupo'] = requested_grupo
        elif es_admin:
            if requested_rol == 'superuser':
                raise serializers.ValidationError(
                    {'rol': 'Un administrador no puede crear cuentas de Superusuario.'}
                )
            if requested_grupo != request_user.grupo:
                raise serializers.ValidationError(
                    {'grupo': 'Un administrador solo puede registrar usuarios en su mismo grupo.'}
                )
            attrs['rol'] = requested_rol or 'cliente'
            attrs['grupo'] = request_user.grupo
        else:
            # El registro público siempre asigna rol de mínimo privilegio ('cliente')
            attrs['rol'] = 'cliente'
            attrs['grupo'] = requested_grupo

        return attrs

    def create(self, validated_data):
        raw_password = validated_data.pop('password')
        correo = validated_data['correo']
        usuario_seccion = validated_data.pop('usuario_seccion', None) or correo

        if Usuario.objects.filter(usuario_seccion__iexact=usuario_seccion).exists():
            raise serializers.ValidationError(
                {'usuario_seccion': 'Este nombre de usuario ya está en uso.'}
            )

        return Usuario.objects.create_user(
            usuario_seccion=usuario_seccion,
            clave=raw_password,
            **validated_data,
        )


class UsuarioSerializer(serializers.ModelSerializer):
    class Meta:
        model = Usuario
        fields = ['id_usuario', 'nombre', 'correo', 'usuario_seccion', 'rol', 'grupo']


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        data['id_usuario'] = self.user.id_usuario
        data['rol'] = self.user.rol
        data['grupo'] = self.user.grupo
        return data


class ConfigPerfilSerializer(serializers.ModelSerializer):
    clave = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=True,
        min_length=6,
    )

    class Meta:
        model = Usuario
        fields = [
            'id_usuario',
            'usuario_seccion',
            'nombre',
            'clave',
            'correo',
            'rol',
            'grupo',
            'is_active',
        ]
        extra_kwargs = {
            'usuario_seccion': {'required': False, 'allow_blank': True},
            'nombre': {'required': False},
            'correo': {'required': False},
        }

    def validate(self, attrs):
        request = self.context.get('request')
        if not request or not hasattr(request, 'user'):
            return attrs

        request_user = request.user
        es_superuser = getattr(request_user, 'rol', None) == 'superuser' or request_user.is_superuser
        es_admin = getattr(request_user, 'rol', None) == 'admin'

        if not (es_superuser or es_admin):
            attrs.pop('rol', None)
            attrs.pop('grupo', None)
            attrs.pop('is_active', None)
            return attrs

        if es_admin and not es_superuser:
            nuevo_rol = attrs.get('rol')
            nuevo_grupo = attrs.get('grupo')

            if nuevo_rol == 'superuser':
                raise serializers.ValidationError(
                    {'rol': 'Un administrador no puede asignar el rol de Superusuario.'}
                )

            if nuevo_grupo and nuevo_grupo != request_user.grupo:
                raise serializers.ValidationError(
                    {'grupo': 'Solo puedes gestionar usuarios dentro de tu mismo grupo.'}
                )

        return attrs

    def update(self, instance, validated_data):
        clave = validated_data.pop('clave', None)
        if clave:
            instance.set_password(clave)
        return super().update(instance, validated_data)
