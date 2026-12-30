from datetime import datetime, timedelta
import email
from email.header import decode_header
from email.utils import parseaddr
import imaplib
import logging
from pathlib import Path
import unicodedata

from bs4 import BeautifulSoup
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.mail import EmailMessage, get_connection
import msal

from tickets.models import Ticket, TicketAdjunto, Usuario
from tickets.validators import ALLOWED_ATTACHMENT_EXTENSIONS, get_max_upload_size_bytes

logger = logging.getLogger(__name__)

DOMINIOS_ESPECIALES = {
    'gmail.com': 'imap.gmail.com',
    'outlook.com': 'outlook.office365.com',
}

MESES_IMAP = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]


def limpiar_texto(texto: str) -> str:
    if not texto:
        return ''
    texto = unicodedata.normalize('NFC', texto)
    texto_limpio = ''.join(
        ch for ch in texto
        if unicodedata.category(ch) not in ['Cf', 'Co', 'Cn'] or ch in ['\n', '\r', '\t']
    )
    return texto_limpio.encode('utf-8', 'ignore').decode('utf-8', 'ignore')


def obtener_servidor_mail(correo_usuario: str) -> str:
    if not correo_usuario or '@' not in correo_usuario:
        return getattr(settings, 'IMAP_SERVER', '') or getattr(settings, 'SMTP_SERVER', '')
    dominio = correo_usuario.split('@')[-1].lower().strip()
    return DOMINIOS_ESPECIALES.get(dominio, f'mail.{dominio}')


def enviar_correo_saliente(
    remitente_usuario,
    destinatario_email: str,
    asunto: str,
    contenido: str,
    ticket=None,
    cc=None,
    bcc=None,
    request=None,
) -> bool:
    if not destinatario_email:
        return False

    remitente = (
        remitente_usuario.correo
        if (remitente_usuario and remitente_usuario.correo)
        else (ticket.para if ticket else None)
    )
    if not remitente:
        return False

    smtp_host = obtener_servidor_mail(remitente)
    if not smtp_host:
        logger.warning('Envío SMTP omitido: no se pudo determinar el servidor SMTP.')
        return False

    smtp_port = getattr(settings, 'SMTP_PORT', 465)

    password_request = None
    if request is not None:
        password_request = (
            request.headers.get('X-IMAP-Password')
            or request.data.get('password_imap')
            or getattr(request, 'user_smtp_password', None)
        )

    smtp_password = password_request or getattr(settings, 'IMAP_PASSWORD', '')
    if not smtp_password:
        logger.warning('Envío SMTP omitido para %s: credenciales SMTP no configuradas.', remitente)
        return False

    headers_mail = {}
    if ticket and ticket.message_id:
        headers_mail['In-Reply-To'] = f'<{ticket.message_id}>'
        headers_mail['References'] = f'<{ticket.message_id}>'

    try:
        es_puerto_ssl = smtp_port == 465
        connection = get_connection(
            backend='django.core.mail.backends.smtp.EmailBackend',
            host=smtp_host,
            port=smtp_port,
            username=remitente,
            password=smtp_password,
            use_ssl=es_puerto_ssl,
            use_tls=not es_puerto_ssl,
            timeout=10,
            fail_silently=False,
        )

        email_msg = EmailMessage(
            subject=asunto,
            body=contenido,
            from_email=remitente,
            to=[destinatario_email],
            cc=[cc] if cc else [],
            bcc=[bcc] if bcc else [],
            headers=headers_mail,
            connection=connection,
        )
        email_msg.send(fail_silently=False)
        return True
    except Exception:
        logger.exception('Error enviando correo SMTP para %s', remitente)
        return False


def conectar_imap_outlook(correo: str, refresh_token: str):
    client_id = getattr(settings, 'AZURE_CLIENT_ID', '')
    client_secret = getattr(settings, 'AZURE_CLIENT_SECRET', '')
    tenant_id = getattr(settings, 'AZURE_TENANT_ID', 'common')

    if not client_id or not client_secret:
        raise RuntimeError('Credenciales de Azure OAuth2 no configuradas en el servidor.')

    authority = f'https://login.microsoftonline.com/{tenant_id}'
    app = msal.ConfidentialClientApplication(
        client_id,
        authority=authority,
        client_credential=client_secret,
    )

    result = app.acquire_token_by_refresh_token(
        refresh_token,
        scopes=['https://outlook.office365.com/IMAP.AccessAsUser.All'],
    )

    if 'access_token' not in result:
        raise RuntimeError(f"Error de autenticación OAuth: {result.get('error_description')}")

    access_token = result['access_token']
    auth_string = f'user={correo}\x01auth=Bearer {access_token}\x01\x01'

    mail = imaplib.IMAP4_SSL('outlook.office365.com', 993)
    mail.authenticate('XOAUTH2', lambda _x: auth_string.encode('utf-8'))
    return mail


def _decodificar_asunto(subject_header: str) -> str:
    if not subject_header:
        return 'Sin Asunto'
    subject_parts = decode_header(subject_header)
    subject_decoded, encoding = subject_parts[0]
    if isinstance(subject_decoded, bytes):
        return subject_decoded.decode(encoding or 'utf-8', errors='ignore')
    return str(subject_decoded)


def _extraer_cuerpo_y_adjuntos(msg, msg_id: str) -> tuple[str, list[dict]]:
    cuerpo = ''
    adjuntos_para_crear = []
    max_bytes = get_max_upload_size_bytes()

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
                    for script in soup(['script', 'style']):
                        script.decompose()
                    cuerpo = soup.get_text(separator='\n').strip()

            if (
                'attachment' in content_disposition
                or 'inline' in content_disposition
                or clean_cid
                or content_type.startswith('image/')
            ):
                payload = part.get_payload(decode=True)
                if not payload or len(payload) > max_bytes:
                    continue

                filename = part.get_filename()
                if not filename:
                    ext = content_type.split('/')[-1] if '/' in content_type else 'bin'
                    filename = f'inline_{msg_id[:10]}_{len(adjuntos_para_crear)}.{ext}'

                safe_name = Path(filename).name
                if Path(safe_name).suffix.lower() not in ALLOWED_ATTACHMENT_EXTENSIONS:
                    logger.info('Adjunto omitido por extensión no permitida: %s', safe_name)
                    continue

                adjuntos_para_crear.append({
                    'file': ContentFile(payload, name=safe_name),
                    'cid': clean_cid,
                })
    else:
        content_type = msg.get_content_type()
        payload = msg.get_payload(decode=True)
        if payload:
            charset = msg.get_content_charset() or 'utf-8'
            raw_text = payload.decode(charset, errors='ignore')
            if content_type == 'text/html':
                soup = BeautifulSoup(raw_text, 'html.parser')
                for script in soup(['script', 'style']):
                    script.extract()
                cuerpo = soup.get_text(separator='\n').strip()
            else:
                cuerpo = raw_text

    return limpiar_texto(cuerpo), adjuntos_para_crear


def sync_user_emails(usuario: Usuario, password_imap: str | None = None) -> int:
    if not usuario.correo:
        return 0

    imap_user = usuario.correo
    tickets_creados = 0
    correo = None

    try:
        es_microsoft = 'outlook' in usuario.correo.lower() or 'hotmail' in usuario.correo.lower()
        refresh_token = getattr(usuario, 'microsoft_refresh_token', None)

        if es_microsoft:
            if not refresh_token:
                logger.info('Sincronización omitida para %s: Microsoft requiere OAuth2.', usuario.correo)
                return 0
            correo = conectar_imap_outlook(usuario.correo, refresh_token)
        else:
            imap_server = obtener_servidor_mail(usuario.correo)
            imap_port = getattr(settings, 'IMAP_PORT', 993)

            if not imap_server or not password_imap:
                logger.info('Sincronización omitida para %s: servidor o clave IMAP no disponible.', usuario.correo)
                return 0

            correo = imaplib.IMAP4_SSL(imap_server, imap_port)
            correo.login(imap_user, password_imap)

        correo.select('INBOX')

        hace_7_dias = datetime.now() - timedelta(days=7)
        desde_fecha = f'{hace_7_dias.day:02d}-{MESES_IMAP[hace_7_dias.month - 1]}-{hace_7_dias.year}'

        _status_code, messages = correo.search(None, f'SINCE {desde_fecha}')
        correo_ids = messages[0].split() if messages and messages[0] else []

        if not correo_ids:
            correo.logout()
            return 0

        for e_id in correo_ids:
            try:
                _, msg_data = correo.fetch(e_id, '(BODY.PEEK[HEADER.FIELDS (MESSAGE-ID SUBJECT FROM TO)])')
                header_text = (
                    msg_data[0][1].decode('utf-8', errors='ignore')
                    if msg_data and msg_data[0]
                    else ''
                )
                msg_id = None
                para_header = ''

                for line in header_text.splitlines():
                    if line.lower().startswith('message-id:'):
                        val = line.split(':', 1)[1] if ':' in line else ''
                        msg_id = val.strip('<> \r\n\t') if val else None
                    elif line.lower().startswith('to:'):
                        raw_para = line.split(':', 1)[1].strip() if ':' in line else ''
                        _, correo_limpio = parseaddr(raw_para)
                        para_header = (
                            correo_limpio.lower().strip()
                            if correo_limpio
                            else raw_para.lower().strip()
                        )

                if not msg_id:
                    msg_id = f'custom_{e_id.decode()}_{usuario.id_usuario}'

                if Ticket.objects.filter(message_id=msg_id).exists():
                    continue

                _, full_msg_data = correo.fetch(e_id, '(RFC822)')

                for response_part in full_msg_data:
                    if not isinstance(response_part, tuple):
                        continue

                    msg = email.message_from_bytes(response_part[1])
                    raw_msg_id = msg.get('Message-ID') or msg.get('Message-Id')
                    real_msg_id = raw_msg_id.strip('<> \r\n\t') if raw_msg_id else msg_id

                    if Ticket.objects.filter(message_id=real_msg_id).exists():
                        continue

                    subject_clean = limpiar_texto(_decodificar_asunto(msg.get('Subject') or '')).strip()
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
                                'nombre': nombre_remitente or username_base,
                                'usuario_seccion': correo_remitente,
                            },
                        )
                        if not created and nombre_remitente and usuario_remitente.nombre != nombre_remitente:
                            usuario_remitente.nombre = nombre_remitente
                            usuario_remitente.save(update_fields=['nombre'])
                    else:
                        usuario_remitente = usuario

                    cuerpo_clean, adjuntos_para_crear = _extraer_cuerpo_y_adjuntos(msg, real_msg_id)

                    ticket = Ticket.objects.create(
                        message_id=real_msg_id,
                        para=para_header or usuario.correo,
                        asunto=subject_clean or 'Sin Asunto',
                        descripcion=cuerpo_clean or 'Sin contenido de texto',
                        creado_por=usuario_remitente,
                        asignado_a=usuario,
                        grupo=usuario.grupo or 'tecnologia',
                    )
                    tickets_creados += 1

                    for item in adjuntos_para_crear:
                        adj_obj = TicketAdjunto(ticket=ticket, content_id=item['cid'])
                        adj_obj.archivo.save(item['file'].name, item['file'], save=True)
            except Exception:
                logger.exception('Error procesando correo ID %s', e_id)
                continue

        correo.logout()
    except Exception:
        logger.exception('Error sincronizando IMAP para %s', usuario.correo)

    return tickets_creados
