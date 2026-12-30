from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
import pytest
from rest_framework.test import APIRequestFactory

from tickets.models import RespuestaTicket, Usuario
from tickets.serializers import (
    ConfigPerfilSerializer,
    RegistroSerializer,
    TicketAdjuntoSerializer,
    TicketSerializer,
)


def _create_test_png(name: str = 'test.png', size: tuple[int, int] = (10, 10)) -> SimpleUploadedFile:
    buf = BytesIO()
    Image.new('RGB', size, color='blue').save(buf, format='PNG')
    return SimpleUploadedFile(name, buf.getvalue(), content_type='image/png')


@pytest.mark.django_db
class TestRegistroSerializerSecurity:
    def test_public_registration_forces_cliente_role(self):
        factory = APIRequestFactory()
        request = factory.post('/api/register/')
        serializer = RegistroSerializer(
            data={
                'nombre': 'Attacker',
                'correo': 'attacker@example.com',
                'password': 'Password123!',
                'rol': 'superuser',
                'grupo': 'tecnologia',
            },
            context={'request': request},
        )
        assert serializer.is_valid(), serializer.errors
        user = serializer.save()
        assert user.rol == 'cliente'
        assert user.is_staff is False
        assert user.is_superuser is False

    def test_public_registration_blocks_existing_cliente_takeover(self, cliente_tecnologia):
        factory = APIRequestFactory()
        request = factory.post('/api/register/')
        serializer = RegistroSerializer(
            data={
                'nombre': 'Hijacker',
                'correo': cliente_tecnologia.correo,
                'password': 'NewPassword123!',
                'grupo': 'tecnologia',
            },
            context={'request': request},
        )
        assert not serializer.is_valid()
        assert 'correo' in serializer.errors
        cliente_tecnologia.refresh_from_db()
        assert cliente_tecnologia.rol == 'cliente'

    def test_admin_can_create_agente_in_same_group_only(self, admin_tecnologia):
        factory = APIRequestFactory()
        request = factory.post('/api/register/')
        request.user = admin_tecnologia

        ok_serializer = RegistroSerializer(
            data={
                'nombre': 'Nuevo Agente',
                'correo': 'nuevo.agente@example.com',
                'password': 'Password123!',
                'rol': 'agente',
                'grupo': 'tecnologia',
            },
            context={'request': request},
        )
        assert ok_serializer.is_valid(), ok_serializer.errors
        created = ok_serializer.save()
        assert created.rol == 'agente'
        assert created.grupo == 'tecnologia'

        bad_role = RegistroSerializer(
            data={
                'nombre': 'Escalado',
                'correo': 'escalado@example.com',
                'password': 'Password123!',
                'rol': 'superuser',
                'grupo': 'tecnologia',
            },
            context={'request': request},
        )
        assert not bad_role.is_valid()
        assert 'rol' in bad_role.errors

        bad_group = RegistroSerializer(
            data={
                'nombre': 'Otro Grupo',
                'correo': 'otro.grupo@example.com',
                'password': 'Password123!',
                'rol': 'agente',
                'grupo': 'legal',
            },
            context={'request': request},
        )
        assert not bad_group.is_valid()
        assert 'grupo' in bad_group.errors


@pytest.mark.django_db
class TestConfigPerfilSerializer:
    def test_non_admin_cannot_escalate_role_or_group(self, cliente_tecnologia):
        factory = APIRequestFactory()
        request = factory.patch('/api/perfil/')
        request.user = cliente_tecnologia

        serializer = ConfigPerfilSerializer(
            instance=cliente_tecnologia,
            data={'nombre': 'Nuevo Nombre', 'rol': 'superuser', 'grupo': 'legal', 'is_active': False},
            partial=True,
            context={'request': request},
        )
        assert serializer.is_valid(), serializer.errors
        updated = serializer.save()
        assert updated.nombre == 'Nuevo Nombre'
        assert updated.rol == 'cliente'
        assert updated.grupo == 'tecnologia'
        assert updated.is_active is True

    def test_password_update_hashes_clave(self, cliente_tecnologia):
        factory = APIRequestFactory()
        request = factory.patch('/api/perfil/')
        request.user = cliente_tecnologia

        serializer = ConfigPerfilSerializer(
            instance=cliente_tecnologia,
            data={'clave': 'UpdatedSecret99!'},
            partial=True,
            context={'request': request},
        )
        assert serializer.is_valid(), serializer.errors
        updated = serializer.save()
        assert updated.check_password('UpdatedSecret99!')


@pytest.mark.django_db
class TestUploadAndVisibilityValidation:
    def test_ticket_serializer_accepts_valid_png(self, cliente_tecnologia):
        png = _create_test_png('captura.png')
        serializer = TicketSerializer(
            data={
                'asunto': 'Error visual',
                'descripcion': 'Adjunto captura',
                'imagen': png,
            }
        )
        assert serializer.is_valid(), serializer.errors

    def test_ticket_adjunto_rejects_disallowed_extension(self):
        exe = SimpleUploadedFile('malware.exe', b'MZ...', content_type='application/octet-stream')
        serializer = TicketAdjuntoSerializer(data={'archivo': exe})
        assert not serializer.is_valid()
        assert 'archivo' in serializer.errors

    def test_ticket_adjunto_rejects_oversized_file(self, settings):
        settings.MAX_UPLOAD_SIZE_MB = 1
        big_pdf = SimpleUploadedFile('huge.pdf', b'x' * (1024 * 1024 + 10), content_type='application/pdf')
        serializer = TicketAdjuntoSerializer(data={'archivo': big_pdf})
        assert not serializer.is_valid()
        assert 'archivo' in serializer.errors

    def test_internal_notes_hidden_from_cliente(
        self,
        ticket_factory,
        cliente_tecnologia,
        agente_tecnologia,
    ):
        ticket = ticket_factory(creado_por=cliente_tecnologia, asignado_a=agente_tecnologia)
        RespuestaTicket.objects.create(
            ticket=ticket,
            usuario=agente_tecnologia,
            contenido='Respuesta pública',
            es_nota_interna=False,
        )
        RespuestaTicket.objects.create(
            ticket=ticket,
            usuario=agente_tecnologia,
            contenido='Nota interna confidencial',
            es_nota_interna=True,
        )

        factory = APIRequestFactory()
        client_req = factory.get(f'/api/tickets/{ticket.id_ticket}/')
        client_req.user = cliente_tecnologia
        client_data = TicketSerializer(ticket, context={'request': client_req}).data
        assert len(client_data['respuestas']) == 1
        assert client_data['respuestas'][0]['contenido'] == 'Respuesta pública'

        agent_req = factory.get(f'/api/tickets/{ticket.id_ticket}/')
        agent_req.user = agente_tecnologia
        agent_data = TicketSerializer(ticket, context={'request': agent_req}).data
        assert len(agent_data['respuestas']) == 2
