import imaplib
import email
import msal
import base64
import unicodedata
from email.header import decode_header
from email.utils import parseaddr
from datetime import datetime, timedelta
from bs4 import BeautifulSoup

from django.utils import timezone
from django.conf import settings
from django.shortcuts import get_object_or_404
from django.core.mail import EmailMessage, get_connection
from django.db.models import Q, Count
from django.db.models.functions import TruncMonth, TruncDate
from django.core.files.base import ContentFile

from rest_framework import viewsets, status, permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Ticket, Usuario, RespuestaTicket, TicketAdjunto
from .serializers import (
    TicketSerializer, RegistroSerializer, UsuarioSerializer, 
    RespuestaTicketSerializer, ConfigPerfilSerializer
)


def limpiar_texto(texto):
    if not texto:
        return ''
    texto = unicodedata.normalize('NFC', texto)
    texto_limpio = ''.join(
        ch for ch in texto 
        if unicodedata.category(ch) not in ['Cf', 'Co', 'Cn'] or ch in ['\n', '\r', '\t']
    ).encode('utf-8', 'ignore').decode('utf-8', 'ignore')
    return texto_limpio

DOMINIOS_ESPECIALES = {
    'gmail.com': 'imap.gmail.com',
    'outlook.com': 'outlook.office365.com',
}

def obtener_servidor_mail(correo_usuario):
    if not correo_usuario or '@' not in correo_usuario:
        return getattr(settings, 'IMAP_SERVER', 'mail.grupoloscar.net')
    dominio = correo_usuario.split('@')[-1].lower().strip()
    return DOMINIOS_ESPECIALES.get(dominio, f'mail.{dominio}')

def enviar_correo_saliente(remitente_usuario, destinatario_email, asunto, contenido, ticket=None, cc=None, bcc=None, request=None):
    if not destinatario_email:
        return False

    remitente = remitente_usuario.correo if (remitente_usuario and remitente_usuario.correo) else (ticket.para if ticket else None)
    if not remitente:
        return False

    smtp_host = obtener_servidor_mail(remitente)
    smtp_port = getattr(settings, 'SMTP_PORT', 465)

    password_request = None
    if request:
        password_request = (
            request.headers.get('X-IMAP-Password') or 
            request.data.get('password_imap') or 
            getattr(request, 'user_smtp_password', None)
        )

    smtp_password = password_request or getattr(settings, 'IMAP_PASSWORD', 'Deivy2026*')

    headers_mail = {}
    if ticket and ticket.message_id:
        headers_mail['In-Reply-To'] = f'<{ticket.message_id}>'
        headers_mail['References'] = f'<{ticket.message_id}>'

    try:
        es_puerto_ssl = (smtp_port == 465)
        connection = get_connection(
            backend='django.core.mail.backends.smtp.EmailBackend',
            host=smtp_host,
            port=smtp_port,
            username=remitente,
            password=smtp_password,
            use_ssl=es_puerto_ssl,
            use_tls=not es_puerto_ssl,
            timeout=10,
            fail_silently=False
        )

        email_msg = EmailMessage(
            subject=asunto,
            body=contenido,
            from_email=remitente,
            to=[destinatario_email],
            cc=[cc] if cc else [],
            bcc=[bcc] if bcc else [],
            headers=headers_mail,
            connection=connection
        )
        email_msg.send(fail_silently=False)
        return True
    except Exception as e:
        print(f'Error enviando correo SMTP para {remitente}: {e}')
        return False

def enviar_correo_dinamico(usuario_remitente, destinatario, asunto, mensaje):
    connection = get_connection(
        backend='django.core.mail.backends.smtp.EmailBackend',
        host='mail.grupoloscar.net',
        port=465,
        username=usuario_remitente.correo,
        password=usuario_remitente.smtp_password,
        use_ssl=True,
        use_tls=False,
    )

    email_msg = EmailMessage(
        subject=asunto,
        body=mensaje,
        from_email=usuario_remitente.correo,
        to=[destinatario],
        connection=connection
    )
    
    email.send(fail_silently=False)

# --- VISTAS ---
class TicketViewSet(viewsets.ModelViewSet):
    serializer_class = TicketSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'post', 'patch', 'put', 'delete']
    
    def perform_create(self, serializer):
        grupo_destino = self.request.data.get('grupo', None)
        serializer.save(creado_por=self.request.user, grupo=grupo_destino)
    
    def get_queryset(self):
        usuario = self.request.user
        rol = getattr(usuario, 'rol', None)

        if rol == 'superuser' or usuario.is_superuser:
            return Ticket.objects.all()

        grupo_usuario = getattr(usuario, 'grupo', None)

        if grupo_usuario:
            # Traer a todos los integrantes del grupo actual
            integrantes_grupo = Usuario.objects.filter(grupo=grupo_usuario)
            
            # Filtrar si el ticket pertenece al grupo o si fue creado, asignado o colaborado por cualquiera del grupo
            filtro_q = (
                Q(grupo=grupo_usuario) | 
                Q(creado_por__in=integrantes_grupo) | 
                Q(asignado_a__in=integrantes_grupo) | 
                Q(colaborador__in=integrantes_grupo)
            )
        else:
            filtro_q = Q(creado_por=usuario) | Q(asignado_a=usuario) | Q(colaborador=usuario)

        if usuario.correo:
            filtro_q |= Q(para__icontains=usuario.correo)

        return Ticket.objects.filter(filtro_q).distinct()

@api_view(['POST'])
@permission_classes([AllowAny])
def registrar_usuario(request):
    serializer = RegistroSerializer(data=request.data)
    if serializer.is_valid():
        usuario = serializer.save()
        return Response(
            {
                "message": "Usuario registrado o actualizado exitosamente.",
                'id_usuario': usuario.id_usuario,
                'rol': usuario.rol,
                'grupo': usuario.grupo},
            status=status.HTTP_200_OK if usuario else status.HTTP_201_CREATED
        )
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

@api_view(['POST'])
@permission_classes([AllowAny])
def verificar_correo_imap(request):
    correo = request.data.get('correo')
    password = request.data.get('password')
    
    if not correo or not password:
        return Response(
            {'error': 'Se requiere el correo y la contraseña'},
            status=status.HTTP_400_BAD_REQUEST
        )
        
    imap_server = obtener_servidor_mail(correo)
    imap_port = getattr(settings, 'IMAP_PORT', 993)
    
    try:
        mail_connection = imaplib.IMAP4_SSL(imap_server, imap_port)
        mail_connection.login(correo, password)
        mail_connection.logout()
        
        return Response({
            'message': f'Conexión exitosa con {imap_server} para {correo}'
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        return Response({'error': f'Error de autenticación IMAP en {imap_server}: {str(e)}'}, status=status.HTTP_401_UNAUTHORIZED)

def sync_user_emails(usuario, password_imap=None): 
       
    if not usuario.correo:
        return 0
    
    IMAP_USER = usuario.correo
    ticket_creado = 0
    correo = None
    
    try: 
        es_microsoft = "outlook" in usuario.correo.lower() or "hotmail" in usuario.correo.lower()
        refresh_token = getattr(usuario, 'microsoft_refresh_token', None)

        if es_microsoft:
            if not refresh_token:
                print(f"Sincronización omitida para {usuario.correo}: Microsoft requiere autenticación OAuth2.")
                return 0
            correo = conectar_imap_outlook(usuario.correo, refresh_token)
        else:
            # Conexión IMAP estándar para otros proveedores (servidores propios, cPanel, etc.)
            IMAP_SERVER = obtener_servidor_mail(usuario.correo)
            IMAP_PORT = getattr(settings, 'IMAP_PORT', 993)
            IMAP_PASSWORD = password_imap

            if not IMAP_PASSWORD:
                print(f"Sincronización omitida para {usuario.correo}: No se proporcionó clave IMAP.")
                return 0

            correo = imaplib.IMAP4_SSL(IMAP_SERVER, IMAP_PORT)
            correo.login(IMAP_USER, IMAP_PASSWORD)                          

        correo.select('INBOX')
            
        hace_7_dias = datetime.now() - timedelta(days=7)
        meses_en = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
        desde_fecha = f"{hace_7_dias.day:02d}-{meses_en[hace_7_dias.month - 1]}-{hace_7_dias.year}"
        
        status_code, messages = correo.search(None, f'SINCE {desde_fecha}')
        correo_ids = messages[0].split()
        
        if not correo_ids:
            correo.logout()
            return 0
        
        for e_id in correo_ids:
            try:
                _, msg_data = correo.fetch(e_id, '(BODY.PEEK[HEADER.FIELDS (MESSAGE-ID SUBJECT FROM TO)])')
                header_text = msg_data[0][1].decode('utf-8', errors='ignore') if msg_data and msg_data[0] else ''
                msg_id = None
                para_header = ''

                for line in header_text.splitlines():
                    if line.lower().startswith('message-id:'):
                        val = line.split(':', 1)[1] if ':' in line else ''
                        msg_id = val.strip('<> \r\n\t') if val else None
                    elif line.lower().startswith('to:'):
                        raw_para = line.split(':', 1)[1].strip() if ':' in line else ''
                        _, correo_limpio = parseaddr(raw_para)
                        para_header = correo_limpio.lower().strip() if correo_limpio else raw_para.lower().strip()

                if not msg_id:
                    msg_id = f"custom_{e_id.decode()}_{usuario.id_usuario}"
                    
                if Ticket.objects.filter(message_id=msg_id).exists():
                    continue
                
                _, full_msg_data = correo.fetch(e_id, '(RFC822)')
                
                for response_part in full_msg_data:
                    if isinstance(response_part, tuple):
                        msg = email.message_from_bytes(response_part[1])
                        
                        raw_msg_id = msg.get('Message-ID') or msg.get('Message-Id')
                        if raw_msg_id:
                            real_msg_id = raw_msg_id.strip('<> \r\n\t')
                        else:
                            real_msg_id = msg_id
                            
                        if Ticket.objects.filter(message_id=real_msg_id).exists():
                            continue
                        
                        subject_header = msg.get('Subject') or ''
                        if subject_header:
                            subject_parts = decode_header(subject_header)
                            subject_decoded, encoding = subject_parts[0]
                            if isinstance(subject_decoded, bytes):
                                subject = subject_decoded.decode(encoding or 'utf-8', errors='ignore')
                            else:
                                subject = str(subject_decoded)
                        else:
                            subject = 'Sin Asunto'

                        subject_clean = limpiar_texto(subject).strip()
                        from_header = msg.get('From') or ''

                        if 'mailer_daemon' in from_header.lower() or 'postmaster' in from_header.lower():
                            continue
                        
                        nombre_remitente, correo_remitente = parseaddr(from_header)
                        correo_remitente = (correo_remitente or '').lower().strip()

                        if correo_remitente:
                            username_base = correo_remitente.split('@')[0]
                            usuario_remitente, created = Usuario.objects.get_or_create(
                                correo=correo_remitente,
                                defaults={
                                    'nombre': nombre_remitente if nombre_remitente else username_base,
                                    'usuario_seccion': correo_remitente
                                }
                            )
                            if not created and nombre_remitente and usuario_remitente.nombre != nombre_remitente:
                                usuario_remitente.nombre = nombre_remitente
                                usuario_remitente.save(update_fields=['nombre'])
                        else:
                            usuario_remitente = usuario

                        cuerpo = ''
                        adjuntos_para_crear = []

                        if msg.is_multipart():
                            for part in msg.walk():
                                content_type = part.get_content_type()
                                content_disposition = str(part.get('Content-Disposition') or '')
                                content_id = part.get('Content-ID')
                                clean_cid = content_id.strip('<> \r\n\t') if content_id else None

                                if content_type == 'text/plain' and 'attachment' not in content_disposition and not cuerpo:
                                    payload = part.get_payload(decode=True)
                                    if payload:
                                        charset = part.get_content_charset() or 'utf-8'
                                        cuerpo = payload.decode(charset, errors='ignore')
                                elif content_type == 'text/html' and not cuerpo and 'attachment' not in content_disposition:
                                    payload = part.get_payload(decode=True)
                                    if payload:
                                        charset = part.get_content_charset() or 'utf-8'
                                        html_raw = payload.decode(charset, errors='ignore')
                                        soup = BeautifulSoup(html_raw, 'html.parser')
                                        for script in soup(["script", "style"]):
                                            script.decompose()
                                        cuerpo = soup.get_text(separator='\n').strip()

                                if 'attachment' in content_disposition or 'inline' in content_disposition or clean_cid or content_type.startswith('image/'):
                                    payload = part.get_payload(decode=True)
                                    if payload:
                                        filename = part.get_filename() 
                                        if not filename:
                                            ext = content_type.split('/')[-1] if '/' in content_type else 'bin'
                                            filename = f'inline_{msg_id[:10]}_{len(adjuntos_para_crear)}.{ext}'
                                            
                                        adjuntos_para_crear.append({
                                            'file': ContentFile(payload, name=filename),
                                            'cid': clean_cid
                                        })

                        else:
                            content_type = msg.get_content_type()
                            payload = msg.get_payload(decode=True)
                            if payload:
                                charset = msg.get_content_charset() or 'utf-8'
                                raw_text = payload.decode(charset, errors='ignore')
                                if content_type == 'text/html':
                                    soup = BeautifulSoup(raw_text, 'html.parser')
                                    for script in soup(["script", "style"]):
                                        script.extract()
                                    cuerpo = soup.get_text(separator='\n').strip()
                                else:
                                    cuerpo = raw_text

                        cuerpo_clean = limpiar_texto(cuerpo)
                        
                        ticket = Ticket(
                            message_id=real_msg_id,  
                            para=para_header or usuario.correo,
                            asunto=subject_clean,
                            descripcion=cuerpo_clean if cuerpo_clean else "Sin contenido de texto",
                            creado_por=usuario_remitente,
                            asignado_a=usuario
                        )
                        ticket.save()
                        ticket_creado += 1
                        
                        for item in adjuntos_para_crear:
                            adj_obj = TicketAdjunto(ticket=ticket, content_id=item['cid'])
                            adj_obj.archivo.save(item['file'].name, item['file'], save=True)

            except Exception as ex:
                print(f"Error procesando correo ID {e_id}: {ex}")
                continue
                
        correo.logout()
    except Exception as e:
        print(f'Error sincronizando IMAP para {usuario.correo}: {e}')
        
    return ticket_creado

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def sync_imap_background(request):
    usuario = request.user
    password_imap = (
        request.data.get('password_imap') or 
        request.headers.get('X-IMAP-Password') or 
        request.session.get('imap_password')
    )
    
    if usuario.correo:
        nuevos = sync_user_emails(usuario, password_imap=password_imap)
        return Response({'status': 'ok', 'nuevos_tickets': nuevos}, status=status.HTTP_200_OK)
    
    return Response({'status': 'no_email'}, status=status.HTTP_200_OK)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def sync_and_list_tickets(request):
    usuario = request.user
    rol = getattr(usuario, 'rol', None)
    grupo_param = request.query_params.get('grupo', None)
    
    if rol == 'superuser' or usuario.is_superuser:
        queryset = Ticket.objects.select_related('creado_por', 'asignado_a', 'colaborador')
        if grupo_param:
            queryset = queryset.filter(Q(grupo=grupo_param) | Q(asignado_a__grupo=grupo_param))
        tickets = queryset.order_by('-fecha_creacion')
        
    else:
        grupo_usuario = getattr(usuario, 'grupo', None)

        if grupo_usuario:
            integrantes_grupo = Usuario.objects.filter(grupo=grupo_usuario)
            filtro_q = (
                Q(grupo=grupo_usuario) | 
                Q(creado_por__in=integrantes_grupo) | 
                Q(asignado_a__in=integrantes_grupo) | 
                Q(colaborador__in=integrantes_grupo)
            )
        else:
            filtro_q = Q(creado_por=usuario) | Q(asignado_a=usuario) | Q(colaborador=usuario)

        if usuario.correo:
            filtro_q |= Q(para__icontains=usuario.correo)    

        tickets = Ticket.objects.select_related(
            'creado_por',
            'asignado_a',
            'colaborador'
        ).filter(filtro_q).distinct().order_by('-fecha_creacion')
    
    serializer = TicketSerializer(tickets, many=True)
    return Response(serializer.data, status=status.HTTP_200_OK)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def obtener_usuarios(request):
    usuario = request.user
    rol = getattr(usuario, 'rol', None)
    grupo_usuario = getattr(usuario, 'grupo', None)
    
    # 1. Superusuario ve a todos los usuarios
    if rol == 'superuser' or usuario.is_superuser:
        usuarios = Usuario.objects.all()
    # 2. Administrador solo ve a los usuarios de su mismo grupo
    elif rol in ['admin', 'agente'] and grupo_usuario:
        usuarios = Usuario.objects.filter(grupo=grupo_usuario)
    # 3. Agente o cliente solo se ve a sí mismo (o según requiera tu flujo)
    else:
        usuarios = Usuario.objects.filter(id_usuario=usuario.id_usuario)

    serializer = UsuarioSerializer(usuarios, many=True)
    return Response(serializer.data, status=status.HTTP_200_OK)

def conectar_imap_outlook(correo, refresh_token):
    # Se recomienda colocar credenciales globales en settings.py o variables de entorno
    client_id = settings.AZURE_CLIENT_ID
    client_secret = settings.AZURE_CLIENT_SECRET
    tenant_id = getattr(settings, 'AZURE_TENANT_ID', 'common')

    authority = f"https://login.microsoftonline.com/{tenant_id}"
    app = msal.ConfidentialClientApplication(
        client_id,
        authority=authority,
        client_credential=client_secret
    )
    
    result = app.acquire_token_by_refresh_token(
        refresh_token,
        scopes=["https://outlook.office365.com/IMAP.AccessAsUser.All"]
    )
    
    if "access_token" in result:
        access_token = result["access_token"]
        auth_string = f"user={correo}\x01auth=Bearer {access_token}\x01\x01"
        
        mail = imaplib.IMAP4_SSL("outlook.office365.com", 993)
        mail.authenticate('XOAUTH2', lambda x: auth_string.encode('utf-8'))
        return mail
    else:
        raise Exception(f"Error de autenticación OAuth: {result.get('error_description')}")
    
class UserSyncImapView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        usuario = request.user
        password_imap = (
            request.data.get('password_imap') or 
            request.headers.get('X-IMAP-Password') or 
            request.session.get('imap_password')
        )
        
        if not usuario.correo:
            return Response({'status': 'no_email', 'error': 'El usuario no tiene correo configurado'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            nuevos = sync_user_emails(usuario, password_imap=password_imap)
            return Response({'status': 'ok', 'nuevos_tickets': nuevos}, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'status': 'error', 'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def responder_ticket(request, pk):
    try:
        ticket = Ticket.objects.get(pk=pk)
    except Ticket.DoesNotExist:
        return Response({'error': 'Ticket no encontrado.'}, status=status.HTTP_404_NOT_FOUND)
    
    contenido = request.data.get('contenido', '').strip()
    es_nota = request.data.get('es_nota_interna', request.data.get('es_nota', False))
    
    if not contenido:
        return Response({'error': 'El mensaje no puede estar vacio.'}, status=status.HTTP_400_BAD_REQUEST)
    
    respuesta_obj = RespuestaTicket.objects.create(
        ticket=ticket,
        usuario=request.user,
        contenido=contenido,
        es_nota_interna=es_nota
    )
    
    if not es_nota:
        destinatario = ticket.creado_por.correo if ticket.creado_por and ticket.creado_por.correo else None
        if destinatario:
            enviar_correo_saliente(
                remitente_usuario=request.user,
                destinatario_email=destinatario,    
                asunto=f'Re: [{ticket.id_ticket}] {ticket.asunto}',
                contenido=contenido,
                ticket=ticket,
                request=request
            )
                
    serializer = RespuestaTicketSerializer(respuesta_obj)
    return Response(serializer.data, status=status.HTTP_201_CREATED)

class PerfilUsuarioView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get_target_user(self, request, pk=None):
        request_user = request.user
        es_superuser = request_user.is_superuser or getattr(request_user, 'rol', None) == 'superuser'

        if not pk or int(pk) == request_user.id_usuario:
            return request_user

        if es_superuser:
            return get_object_or_404(Usuario, pk=pk)

        if getattr(request_user, 'rol', None) == 'admin':
            target_user = get_object_or_404(Usuario, pk=pk)
            if target_user.grupo == request_user.grupo:
                return target_user

        return None

    def get(self, request, pk=None):
        target_user = self.get_target_user(request, pk)
        if not target_user:
            return Response({'error': 'No tienes permiso para acceder a este usuario.'}, status=status.HTTP_403_FORBIDDEN)
        
        serializer = ConfigPerfilSerializer(target_user)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request, pk=None):
        target_user = self.get_target_user(request, pk)
        if not target_user:
            return Response({'error': 'No tienes permiso para acceder a este usuario.'}, status=status.HTTP_403_FORBIDDEN)
        
        serializer = ConfigPerfilSerializer(
            target_user, 
            data=request.data, 
            partial=True,
            context={'request': request}
        )
        if serializer.is_valid():
            serializer.save()
            return Response({'message': 'Perfil actualizado correctamente.', 'user': serializer.data}, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def eliminar_usuario(request, pk):
    if not (request.user.is_superuser or request.user.rol in ['admin', 'superuser']):
        return Response({'error': 'No tienes permisos para realizar esta accion'}, status=status.HTTP_403_FORBIDDEN)
    
    usuario = get_object_or_404(Usuario, pk=pk)
    
    if usuario == request.user:
        return Response({'error': 'No puedes eliminar tu propia cuenta desde esta opción.'}, status=status.HTTP_400_BAD_REQUEST)
    
    usuario.delete()
    return Response({'message': 'Usuario eliminado exitosamente.'}, status=status.HTTP_204_NO_CONTENT)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def obtener_analiticas(request):
    usuario = request.user
    rol = getattr(usuario, 'rol', ['admin', 'agente'])
    grupo_usuario = getattr(usuario, 'grupo', None)
    
    # Obtener el parámetro de período desde la URL
    periodo = request.query_params.get('periodo', 'mensual')
    fecha_inicio_param = request.query_params.get('fecha_inicio')
    fecha_fin_param = request.query_params.get('fecha_fin')
    
    # Scope de tickets según el rol
    if rol == 'superuser':
        tickets_base = Ticket.objects.all()
    elif rol == 'admin':
        integrantes_grupo = Usuario.objects.filter(grupo=grupo_usuario)
        tickets_base = Ticket.objects.filter(
            Q(asignado_a__in=integrantes_grupo) | 
            Q(creado_por__in=integrantes_grupo) | 
            Q(colaborador__in=integrantes_grupo)
        ).distinct()
    else:
        tickets_base = Ticket.objects.filter(
            Q(asignado_a=usuario) | Q(creado_por=usuario) | Q(colaborador=usuario)
        ).distinct()
        
    ahora = timezone.now()
    if fecha_inicio_param and fecha_fin_param:
        tickets_base = tickets_base.filter(fecha_creacion__range=[fecha_inicio_param, fecha_fin_param])
    elif periodo == 'diaria':
        tickets_base = tickets_base.filter(fecha_creacion__date=ahora.date())
    elif periodo == 'semanal':
        hace_una_semana = ahora - timedelta(days=7)
        tickets_base = tickets_base.filter(fecha_creacion__gte=hace_una_semana)
    elif periodo == 'mensual':
        hace_un_mes = ahora - timedelta(days=30)
        tickets_base = tickets_base.filter(fecha_creacion__gte=hace_un_mes)
    elif periodo == 'trimestral':
        hace_tres_meses = ahora - timedelta(days=90)
        tickets_base = tickets_base.filter(fecha_creacion__gte=hace_tres_meses)
    elif periodo == 'semestral':
        hace_seis_meses = ahora - timedelta(days=182)
        tickets_base = tickets_base.filter(fecha_creacion__gte=hace_seis_meses)
    elif periodo == 'anual':
        tickets_base = tickets_base.filter(fecha_creacion__year=ahora.year)

    # Condición reutilizable para tickets resueltos o cerrados
    filtro_resueltos_cerrados = Q(estado__iexact='resuelto') | Q(estado__iexact='cerrado')

    # 1. Agrupación Diaria
    gestion_diaria = tickets_base.annotate(
        fecha=TruncDate('fecha_creacion')
    ).values('fecha', 'asunto').annotate(
        total=Count('id_ticket'),
        resueltos=Count('id_ticket', filter=filtro_resueltos_cerrados)
    ).order_by('-fecha')

    diaria_agrupada = {}
    for item in gestion_diaria:
        fecha_str = item['fecha'].strftime('%d/%m/%Y') if item['fecha'] else 'Sin Fecha'
        if fecha_str not in diaria_agrupada:
            diaria_agrupada[fecha_str] = []
        diaria_agrupada[fecha_str].append({
            'gestion': item['asunto'],
            'total': item['total'],
            'resueltos': item['resueltos']
        })

    # 2. Agrupación Mensual del Año Actual
    año_actual = datetime.now().year
    gestion_mensual = tickets_base.filter(
        fecha_creacion__year=año_actual
    ).annotate(
        mes=TruncMonth('fecha_creacion')
    ).values('mes').annotate(
        cant_gestion=Count('id_ticket'),
        cant_resueltos=Count('id_ticket', filter=filtro_resueltos_cerrados)
    ).order_by('mes')

    meses_nombres = {
        1: "Enero", 2: "Febrero", 3: "Marzo", 4: "Abril",
        5: "Mayo", 6: "Junio", 7: "Julio", 8: "Agosto",
        9: "Septiembre", 10: "Octubre", 11: "Noviembre", 12: "Diciembre"
    }

    mensual_formateado = []
    for m in range(1, 13):
        encontrado = next((item for item in gestion_mensual if item['mes'] and item['mes'].month == m), None)
        mensual_formateado.append({
            'mes': meses_nombres[m],
            'cant_gestion': encontrado['cant_gestion'] if encontrado else 0,
            'cant_resueltos': encontrado['cant_resueltos'] if encontrado else 0
        })

    # 3. Atención por Agente
    atencion_agentes = []
    agentes_query = tickets_base.values(
        'asignado_a__nombre',
        'asignado_a__usuario_seccion',
        'asignado_a__correo',
        'asignado_a__grupo'
    ).annotate(
        total=Count('id_ticket'),
        resueltos=Count('id_ticket', filter=filtro_resueltos_cerrados)
    ).order_by('-total')

    for item in agentes_query:
        nombre_agente = (
            item['asignado_a__nombre'] or
            item['asignado_a__usuario_seccion'] or
            item['asignado_a__correo'] or
            'Sin Asignar'
        )
        atencion_agentes.append({
            'agente': nombre_agente,
            'grupo': item['asignado_a__grupo'] or 'Sin Grupo',
            'total': item['total'],
            'resueltos': item['resueltos']
        })

    # 4. Gestión por Grupos
    gestion_grupos = []
    if rol == 'superuser':
        grupos_query = Ticket.objects.values('asignado_a__grupo').annotate(
            total=Count('id_ticket'),
            resueltos=Count('id_ticket', filter=filtro_resueltos_cerrados)
        ).order_by('-total')

        gestion_grupos = [
            {
                'grupo': item['asignado_a__grupo'] or 'Sin Grupo',
                'total': item['total'],
                'resueltos': item['resueltos']
            }
            for item in grupos_query
        ]

    return Response({
        'rol': rol,
        'gestion_diaria': diaria_agrupada,
        'gestion_mensual': mensual_formateado,
        'atencion_agentes': atencion_agentes,
        'gestion_grupos': gestion_grupos
    }, status=status.HTTP_200_OK)