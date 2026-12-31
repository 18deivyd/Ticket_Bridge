from django.core.files.uploadedfile import SimpleUploadedFile
import pytest

from tickets.models import RespuestaTicket, Ticket, TicketAdjunto, Usuario


@pytest.mark.django_db
class TestUsuarioModel:
    def test_create_user_hashes_password_and_sets_defaults(self):
        user = Usuario.objects.create_user(
            usuario_seccion='jdoe@example.com',
            clave='StrongPassword123!',
            nombre='Jane Doe',
            correo='jdoe@example.com',
        )
        assert user.check_password('StrongPassword123!')
        assert user.rol == 'cliente'
        assert user.grupo == 'tecnologia'
        assert user.activo == 1
        assert user.is_active is True
        assert user.is_staff is False
        assert str(user) == 'Jane Doe (cliente)'

    def test_create_user_requires_usuario_seccion(self):
        with pytest.raises(ValueError, match='obligatorio'):
            Usuario.objects.create_user(usuario_seccion='', clave='secret')

    def test_create_superuser_sets_flags(self):
        admin = Usuario.objects.create_superuser(
            usuario_seccion='root@example.com',
            clave='AdminPassword123!',
            nombre='Root Admin',
        )
        assert admin.is_staff is True
        assert admin.is_superuser is True
        assert admin.rol == 'admin'


@pytest.mark.django_db
class TestTicketModels:
    def test_ticket_defaults_and_str(self, cliente_tecnologia):
        ticket = Ticket.objects.create(
            asunto='Impresora sin toner',
            descripcion='Se agotó el toner en piso 2.',
            creado_por=cliente_tecnologia,
        )
        assert ticket.estado == 'abierto'
        assert ticket.prioridad == 'media'
        assert ticket.tipo == 'incidencia'
        assert ticket.grupo == 'tecnologia'
        assert ticket.en_papelera is False
        assert f'Ticket #{ticket.id_ticket}' in str(ticket)

    def test_respuesta_ticket_relation_and_mentions(
        self,
        ticket_factory,
        cliente_tecnologia,
        agente_tecnologia,
    ):
        ticket = ticket_factory(creado_por=cliente_tecnologia, asignado_a=agente_tecnologia)
        respuesta = RespuestaTicket.objects.create(
            ticket=ticket,
            usuario=agente_tecnologia,
            contenido='Revisando el incidente.',
            es_nota_interna=True,
        )
        respuesta.mencionados.add(cliente_tecnologia)

        assert ticket.respuestas.count() == 1
        assert respuesta.mencionados.count() == 1
        assert f'Ticket #{ticket.id_ticket}' in str(respuesta)

    def test_ticket_adjunto_relation(self, ticket_factory, cliente_tecnologia):
        ticket = ticket_factory(creado_por=cliente_tecnologia)
        uploaded = SimpleUploadedFile('captura.txt', b'hello world', content_type='text/plain')
        adjunto = TicketAdjunto.objects.create(
            ticket=ticket,
            archivo=uploaded,
            content_id='cid-123',
        )
        assert ticket.adjuntos.count() == 1
        assert f'Adjunto #{adjunto.id_adjunto}' in str(adjunto)
