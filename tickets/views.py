import imaplib
import logging

from django.conf import settings
from django.db import connection
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import RespuestaTicket, Usuario
from .serializers import (
    ConfigPerfilSerializer,
    CustomTokenObtainPairSerializer,
    RegistroSerializer,
    RespuestaTicketSerializer,
    TicketSerializer,
    UsuarioSerializer,
)
from .services import (
    calcular_analiticas,
    enviar_correo_saliente,
    es_superuser_usuario,
    get_visible_tickets_queryset,
    obtener_servidor_mail,
    sync_user_emails,
)

logger = logging.getLogger(__name__)


class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


@api_view(['GET'])
@permission_classes([AllowAny])
def health_check(request):
    try:
        connection.ensure_connection()
        return Response({'status': 'ok', 'database': 'connected'}, status=status.HTTP_200_OK)
    except Exception:
        logger.exception('Health check database connectivity error')
        return Response(
            {'status': 'degraded', 'database': 'unavailable'},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )


class TicketViewSet(viewsets.ModelViewSet):
    serializer_class = TicketSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'post', 'patch', 'put', 'delete']

    def get_queryset(self):
        return get_visible_tickets_queryset(self.request.user)

    def perform_create(self, serializer):
        grupo_destino = (
            serializer.validated_data.get('grupo')
            or getattr(self.request.user, 'grupo', None)
            or 'tecnologia'
        )
        serializer.save(creado_por=self.request.user, grupo=grupo_destino)

    def perform_destroy(self, instance):
        user = self.request.user
        puede_eliminar = (
            es_superuser_usuario(user)
            or getattr(user, 'rol', None) == 'admin'
            or instance.creado_por_id == user.id_usuario
        )
        if not puede_eliminar:
            raise PermissionDenied('No tienes permiso para eliminar este ticket.')
        instance.delete()


@api_view(['POST'])
@permission_classes([AllowAny])
def registrar_usuario(request):
    serializer = RegistroSerializer(data=request.data, context={'request': request})
    if serializer.is_valid():
        usuario = serializer.save()
        return Response(
            {
                'message': 'Usuario registrado exitosamente.',
                'id_usuario': usuario.id_usuario,
                'rol': usuario.rol,
                'grupo': usuario.grupo,
            },
            status=status.HTTP_201_CREATED,
        )
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def verificar_correo_imap(request):
    correo = (request.data.get('correo') or '').strip()
    password = request.data.get('password')

    if not correo or not password:
        return Response(
            {'error': 'Se requiere el correo y la contraseña.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    imap_server = obtener_servidor_mail(correo)
    if not imap_server:
        return Response(
            {'error': 'No se pudo determinar el servidor IMAP.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    imap_port = getattr(settings, 'IMAP_PORT', 993)

    try:
        mail_connection = imaplib.IMAP4_SSL(imap_server, imap_port)
        mail_connection.login(correo, password)
        mail_connection.logout()
        return Response(
            {'message': f'Conexión exitosa con {imap_server} para {correo}'},
            status=status.HTTP_200_OK,
        )
    except Exception:
        logger.warning('Fallo de autenticación IMAP en %s para %s', imap_server, correo)
        return Response(
            {'error': f'Error de autenticación IMAP en {imap_server}.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def sync_imap_background(request):
    usuario = request.user
    password_imap = (
        request.data.get('password_imap')
        or request.headers.get('X-IMAP-Password')
        or request.session.get('imap_password')
    )

    if usuario.correo:
        nuevos = sync_user_emails(usuario, password_imap=password_imap)
        return Response({'status': 'ok', 'nuevos_tickets': nuevos}, status=status.HTTP_200_OK)

    return Response({'status': 'no_email'}, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def sync_and_list_tickets(request):
    grupo_param = request.query_params.get('grupo')
    tickets = get_visible_tickets_queryset(request.user, grupo_param=grupo_param).order_by(
        '-fecha_creacion'
    )
    serializer = TicketSerializer(tickets, many=True, context={'request': request})
    return Response(serializer.data, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def obtener_usuarios(request):
    usuario = request.user
    rol = getattr(usuario, 'rol', None)
    grupo_usuario = getattr(usuario, 'grupo', None)

    if es_superuser_usuario(usuario):
        usuarios = Usuario.objects.all()
    elif rol in ('admin', 'agente') and grupo_usuario:
        usuarios = Usuario.objects.filter(grupo=grupo_usuario)
    else:
        usuarios = Usuario.objects.filter(id_usuario=usuario.id_usuario)

    serializer = UsuarioSerializer(usuarios, many=True)
    return Response(serializer.data, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def responder_ticket(request, pk):
    ticket = get_visible_tickets_queryset(request.user).filter(pk=pk).first()
    if not ticket:
        return Response(
            {'error': 'Ticket no encontrado o sin permisos de acceso.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    contenido = (request.data.get('contenido') or '').strip()
    es_nota = bool(request.data.get('es_nota_interna', request.data.get('es_nota', False)))

    if not contenido:
        return Response(
            {'error': 'El mensaje no puede estar vacío.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if es_nota and not (
        es_superuser_usuario(request.user)
        or getattr(request.user, 'rol', None) in ('admin', 'agente')
    ):
        return Response(
            {'error': 'Solo agentes o administradores pueden crear notas internas.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    respuesta_obj = RespuestaTicket.objects.create(
        ticket=ticket,
        usuario=request.user,
        contenido=contenido,
        es_nota_interna=es_nota,
    )

    if not es_nota:
        destinatario = (
            ticket.creado_por.correo
            if ticket.creado_por and ticket.creado_por.correo
            else None
        )
        if destinatario:
            enviar_correo_saliente(
                remitente_usuario=request.user,
                destinatario_email=destinatario,
                asunto=f'Re: [{ticket.id_ticket}] {ticket.asunto}',
                contenido=contenido,
                ticket=ticket,
                request=request,
            )

    serializer = RespuestaTicketSerializer(respuesta_obj)
    return Response(serializer.data, status=status.HTTP_201_CREATED)


class PerfilUsuarioView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get_target_user(self, request, pk=None):
        request_user = request.user
        es_superuser = es_superuser_usuario(request_user)

        if not pk or int(pk) == request_user.id_usuario:
            return request_user

        if es_superuser:
            return get_object_or_404(Usuario, pk=pk)

        if getattr(request_user, 'rol', None) == 'admin':
            target_user = get_object_or_404(Usuario, pk=pk)
            if target_user.grupo == request_user.grupo and not es_superuser_usuario(target_user):
                return target_user

        return None

    def get(self, request, pk=None):
        target_user = self.get_target_user(request, pk)
        if not target_user:
            return Response(
                {'error': 'No tienes permiso para acceder a este usuario.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = ConfigPerfilSerializer(target_user)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request, pk=None):
        target_user = self.get_target_user(request, pk)
        if not target_user:
            return Response(
                {'error': 'No tienes permiso para acceder a este usuario.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = ConfigPerfilSerializer(
            target_user,
            data=request.data,
            partial=True,
            context={'request': request},
        )
        if serializer.is_valid():
            serializer.save()
            return Response(
                {'message': 'Perfil actualizado correctamente.', 'user': serializer.data},
                status=status.HTTP_200_OK,
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def eliminar_usuario(request, pk):
    es_superuser = es_superuser_usuario(request.user)
    es_admin = getattr(request.user, 'rol', None) == 'admin'

    if not (es_superuser or es_admin):
        return Response(
            {'error': 'No tienes permisos para realizar esta acción.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    usuario = get_object_or_404(Usuario, pk=pk)

    if usuario == request.user:
        return Response(
            {'error': 'No puedes eliminar tu propia cuenta desde esta opción.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if not es_superuser:
        if es_superuser_usuario(usuario) or usuario.grupo != request.user.grupo:
            return Response(
                {'error': 'No tienes permisos para eliminar usuarios de otro grupo o superusuarios.'},
                status=status.HTTP_403_FORBIDDEN,
            )

    usuario.delete()
    return Response({'message': 'Usuario eliminado exitosamente.'}, status=status.HTTP_204_NO_CONTENT)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def obtener_analiticas(request):
    data = calcular_analiticas(
        usuario=request.user,
        periodo=request.query_params.get('periodo', 'mensual'),
        fecha_inicio=request.query_params.get('fecha_inicio'),
        fecha_fin=request.query_params.get('fecha_fin'),
    )
    return Response(data, status=status.HTTP_200_OK)
