import email
from email.header import decode_header
from email.utils import parseaddr
import imaplib

from django.conf import settings
from django.core.management.base import BaseCommand

from tickets.models import Ticket, Usuario
from tickets.services.email_service import limpiar_texto


class Command(BaseCommand):
    help = 'Obtiene correos electrónicos mediante IMAP y los registra como tickets.'

    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS('Iniciando la lectura de correos...'))

        imap_server = getattr(settings, 'IMAP_SERVER', '')
        imap_port = getattr(settings, 'IMAP_PORT', 993)
        imap_user = getattr(settings, 'IMAP_USER', '')
        imap_password = getattr(settings, 'IMAP_PASSWORD', '')

        if not all([imap_server, imap_user, imap_password]):
            self.stderr.write(
                self.style.ERROR(
                    'Faltan variables de entorno IMAP_SERVER, IMAP_USER o IMAP_PASSWORD.'
                )
            )
            return

        try:
            correo = imaplib.IMAP4_SSL(imap_server, imap_port)
            correo.login(imap_user, imap_password)
            correo.select('INBOX')

            _status, messages = correo.search(None, 'UNSEEN')
            correo_ids = messages[0].split() if messages and messages[0] else []

            self.stdout.write(f'Correos no leídos encontrados: {len(correo_ids)}')

            if not correo_ids:
                self.stdout.write(self.style.WARNING('No se encontraron correos nuevos para procesar.'))
                correo.logout()
                return

            usuario_admin = Usuario.objects.filter(rol='admin').first() or Usuario.objects.first()

            for e_id in correo_ids:
                try:
                    _status, msg_data = correo.fetch(e_id, '(RFC822)')
                    for response_part in msg_data:
                        if not isinstance(response_part, tuple):
                            continue

                        msg = email.message_from_bytes(response_part[1])

                        subject_header = msg.get('Subject', '(Sin Asunto)')
                        subject_decoded, encoding = decode_header(subject_header)[0]
                        if isinstance(subject_decoded, bytes):
                            subject = subject_decoded.decode(encoding or 'utf-8', errors='ignore')
                        else:
                            subject = str(subject_decoded)

                        from_header = msg.get('From', '')
                        email_remitente = parseaddr(from_header)[1]

                        creado_por_user = (
                            Usuario.objects.filter(correo=email_remitente).first()
                            or usuario_admin
                        )
                        if not creado_por_user:
                            self.stderr.write(
                                self.style.WARNING(
                                    'No existe usuario administrador para asignar el ticket; omitido.'
                                )
                            )
                            continue

                        cuerpo = ''
                        if msg.is_multipart():
                            for part in msg.walk():
                                content_type = part.get_content_type()
                                content_disposition = str(part.get('Content-Disposition') or '')
                                if content_type == 'text/plain' and 'attachment' not in content_disposition:
                                    payload = part.get_payload(decode=True)
                                    if payload:
                                        charset = part.get_content_charset() or 'utf-8'
                                        cuerpo = payload.decode(charset, errors='ignore')
                                    break
                        else:
                            payload = msg.get_payload(decode=True)
                            if payload:
                                charset = msg.get_content_charset() or 'utf-8'
                                cuerpo = payload.decode(charset, errors='ignore')

                        subject_clean = limpiar_texto(subject)
                        cuerpo_clean = limpiar_texto(cuerpo)

                        self.stdout.write(
                            f'Procesando correo de: {from_header} - Asunto: {subject_clean}'
                        )

                        ticket = Ticket.objects.create(
                            asunto=subject_clean or '(Sin Asunto)',
                            descripcion=(
                                f'De: {from_header}\n\nContenido:\n'
                                f'{cuerpo_clean if cuerpo_clean else "Sin contenido de texto"}'
                            ),
                            creado_por=creado_por_user,
                        )
                        self.stdout.write(
                            self.style.SUCCESS(f'Ticket #{ticket.id_ticket} creado exitosamente')
                        )
                except Exception as inner_e:
                    self.stderr.write(
                        self.style.ERROR(f'Error al procesar correo ID {e_id}: {inner_e}')
                    )
                    continue

            correo.logout()
        except Exception as e:
            self.stderr.write(self.style.ERROR(f'Error durante el procesamiento: {e}'))
