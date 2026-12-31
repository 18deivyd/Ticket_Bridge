from email.message import EmailMessage as StdEmailMessage
from io import StringIO
from unittest.mock import MagicMock, patch

from django.core.management import call_command
import pytest

from tickets.models import Ticket, TicketAdjunto
from tickets.services.email_service import (
    enviar_correo_saliente,
    limpiar_texto,
    obtener_servidor_mail,
    sync_user_emails,
)


@pytest.mark.django_db
class TestTicketLifecycleEndpoints:
    def test_create_update_soft_delete_and_hard_delete_ticket(
        self,
        auth_client,
        cliente_tecnologia,
        agente_tecnologia,
        admin_tecnologia,
    ):
        client = auth_client(cliente_tecnologia)
        create_res = client.post(
            '/api/tickets/',
            {
                'asunto': 'VPN no conecta',
                'descripcion': 'Error de autenticación en VPN corporativa.',
                'prioridad': 'alta',
            },
            format='json',
        )
        assert create_res.status_code == 201
        ticket_id = create_res.data['id_ticket']
        assert create_res.data['creado_por'] == cliente_tecnologia.id_usuario
        assert create_res.data['grupo'] == 'tecnologia'
        assert create_res.data['estado'] == 'abierto'

        # Agent updates ticket status and assignment
        agent_client = auth_client(agente_tecnologia)
        patch_res = agent_client.patch(
            f'/api/tickets/{ticket_id}/',
            {
                'estado': 'en_progreso',
                'asignado_a': agente_tecnologia.id_usuario,
            },
            format='json',
        )
        assert patch_res.status_code == 200
        assert patch_res.data['estado'] == 'en_progreso'
        assert patch_res.data['asignado_a'] == agente_tecnologia.id_usuario

        # Soft-delete (papelera)
        trash_res = agent_client.patch(
            f'/api/tickets/{ticket_id}/',
            {'en_papelera': True},
            format='json',
        )
        assert trash_res.status_code == 200
        assert trash_res.data['en_papelera'] is True

        # Non-creator agent cannot hard-delete
        del_forbidden = agent_client.delete(f'/api/tickets/{ticket_id}/')
        assert del_forbidden.status_code == 403

        # Admin can hard-delete
        del_ok = auth_client(admin_tecnologia).delete(f'/api/tickets/{ticket_id}/')
        assert del_ok.status_code == 204
        assert not Ticket.objects.filter(pk=ticket_id).exists()

    def test_group_isolation_on_tickets_and_user_tickets(
        self,
        auth_client,
        superuser,
        agente_tecnologia,
        admin_legal,
        cliente_tecnologia,
        cliente_legal,
        ticket_factory,
    ):
        t_tec = ticket_factory(creado_por=cliente_tecnologia, grupo='tecnologia', asunto='Ticket Tec')
        t_leg = ticket_factory(creado_por=cliente_legal, grupo='legal', asunto='Ticket Legal')

        # Tech agent only sees tecnologia
        tec_res = auth_client(agente_tecnologia).get('/api/user-tickets/')
        assert tec_res.status_code == 200
        assert [t['id_ticket'] for t in tec_res.data] == [t_tec.id_ticket]

        # Legal admin cannot access tecnologia ticket detail
        detail_res = auth_client(admin_legal).get(f'/api/tickets/{t_tec.id_ticket}/')
        assert detail_res.status_code == 404

        # Superuser sees all and can filter by grupo
        super_all = auth_client(superuser).get('/api/user-tickets/')
        assert len(super_all.data) == 2

        super_legal = auth_client(superuser).get('/api/user-tickets/?grupo=legal')
        assert [t['id_ticket'] for t in super_legal.data] == [t_leg.id_ticket]

    def test_responder_ticket_rbac_internal_note_and_email_dispatch(
        self,
        auth_client,
        cliente_tecnologia,
        agente_tecnologia,
        admin_legal,
        ticket_factory,
    ):
        ticket = ticket_factory(creado_por=cliente_tecnologia, grupo='tecnologia')

        # Cross-group IDOR blocked
        idor_res = auth_client(admin_legal).post(
            f'/api/tickets/{ticket.id_ticket}/responder/',
            {'contenido': 'Intruso'},
            format='json',
        )
        assert idor_res.status_code == 404

        # Empty content rejected
        empty_res = auth_client(agente_tecnologia).post(
            f'/api/tickets/{ticket.id_ticket}/responder/',
            {'contenido': '   '},
            format='json',
        )
        assert empty_res.status_code == 400

        # Cliente cannot post internal note
        client_note = auth_client(cliente_tecnologia).post(
            f'/api/tickets/{ticket.id_ticket}/responder/',
            {'contenido': 'Intento nota interna', 'es_nota_interna': True},
            format='json',
        )
        assert client_note.status_code == 403

        # Agent internal note does NOT send outbound email
        with patch('tickets.views.enviar_correo_saliente') as mock_send:
            note_res = auth_client(agente_tecnologia).post(
                f'/api/tickets/{ticket.id_ticket}/responder/',
                {'contenido': 'Nota interna del equipo', 'es_nota_interna': True},
                format='json',
            )
            assert note_res.status_code == 201
            mock_send.assert_not_called()

        # Agent public reply DOES send outbound email
        with patch('tickets.views.enviar_correo_saliente', return_value=True) as mock_send:
            pub_res = auth_client(agente_tecnologia).post(
                f'/api/tickets/{ticket.id_ticket}/responder/',
                {'contenido': 'Hemos resuelto el problema.', 'es_nota_interna': False},
                format='json',
            )
            assert pub_res.status_code == 201
            mock_send.assert_called_once()

    def test_analiticas_endpoint_by_role(
        self,
        auth_client,
        superuser,
        admin_tecnologia,
        agente_tecnologia,
        cliente_tecnologia,
        cliente_legal,
        ticket_factory,
    ):
        ticket_factory(
            creado_por=cliente_tecnologia,
            asignado_a=agente_tecnologia,
            grupo='tecnologia',
            estado='resuelto',
        )
        ticket_factory(
            creado_por=cliente_legal,
            grupo='legal',
            estado='abierto',
        )

        super_res = auth_client(superuser).get('/api/analiticas/?periodo=mensual')
        assert super_res.status_code == 200
        assert super_res.data['rol'] == 'superuser'
        assert len(super_res.data['gestion_mensual']) == 12
        assert len(super_res.data['gestion_grupos']) >= 1

        admin_res = auth_client(admin_tecnologia).get('/api/analiticas/?periodo=mensual')
        assert admin_res.status_code == 200
        assert admin_res.data['rol'] == 'admin'
        assert admin_res.data['gestion_grupos'] == []
        total_agentes = sum(item['total'] for item in admin_res.data['atencion_agentes'])
        assert total_agentes == 1


@pytest.mark.django_db
class TestEmailServiceAndCommand:
    def test_limpiar_texto_and_obtener_servidor_mail(self):
        assert limpiar_texto('Hola\u200bMundo') == 'HolaMundo'
        assert obtener_servidor_mail('user@gmail.com') == 'imap.gmail.com'
        assert obtener_servidor_mail('user@outlook.com') == 'outlook.office365.com'
        assert obtener_servidor_mail('soporte@acme.org') == 'mail.acme.org'

    def test_enviar_correo_saliente_skips_without_password(self, agente_tecnologia, settings):
        settings.IMAP_PASSWORD = ''
        sent = enviar_correo_saliente(
            remitente_usuario=agente_tecnologia,
            destinatario_email='cliente@example.com',
            asunto='Prueba',
            contenido='Hola',
        )
        assert sent is False

    def test_sync_user_emails_creates_ticket_and_filters_unsafe_attachments(self, agente_tecnologia):
        raw_msg = StdEmailMessage()
        raw_msg['Message-ID'] = '<msg-001@example.com>'
        raw_msg['From'] = 'Cliente Externo <externo@example.com>'
        raw_msg['To'] = agente_tecnologia.correo
        raw_msg['Subject'] = 'Solicitud de soporte'
        raw_msg.set_content('Por favor revisar el acceso.')
        raw_msg.add_attachment(b'safe-text', maintype='text', subtype='plain', filename='log.txt')
        raw_msg.add_attachment(b'MZ-bad', maintype='application', subtype='octet-stream', filename='bad.exe')

        fake_imap = MagicMock()
        fake_imap.search.return_value = ('OK', [b'1'])
        fake_imap.fetch.side_effect = [
            ('OK', [(b'1 (BODY[HEADER])', b'Message-ID: <msg-001@example.com>\r\nTo: agente.tec@example.com\r\n')]),
            ('OK', [(b'1 (RFC822)', raw_msg.as_bytes())]),
        ]

        with patch('tickets.services.email_service.imaplib.IMAP4_SSL', return_value=fake_imap):
            created_count = sync_user_emails(agente_tecnologia, password_imap='imap-secret')

        assert created_count == 1
        ticket = Ticket.objects.get(message_id='msg-001@example.com')
        assert ticket.asunto == 'Solicitud de soporte'
        assert ticket.asignado_a == agente_tecnologia
        # Only safe log.txt saved; bad.exe filtered out
        adjuntos = list(TicketAdjunto.objects.filter(ticket=ticket))
        assert len(adjuntos) == 1
        assert adjuntos[0].archivo.name.endswith('.txt')

    def test_fetch_emails_command_handles_missing_config(self, settings):
        settings.IMAP_SERVER = ''
        settings.IMAP_USER = ''
        settings.IMAP_PASSWORD = ''
        stderr = StringIO()
        call_command('fetch_emails', stderr=stderr)
        assert 'Faltan variables de entorno' in stderr.getvalue()
