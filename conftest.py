import pytest
from rest_framework.test import APIClient

from tickets.models import Ticket, Usuario


@pytest.fixture(autouse=True)
def isolated_media_root(settings, tmp_path):
    """Redirect MEDIA_ROOT to a temporary directory so tests never touch real media/."""
    settings.MEDIA_ROOT = tmp_path / 'media'
    return settings.MEDIA_ROOT


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def auth_client():
    def _make_client(user: Usuario) -> APIClient:
        client = APIClient()
        client.force_authenticate(user=user)
        return client

    return _make_client


@pytest.fixture
def user_factory(db):
    def _create_user(
        usuario_seccion: str,
        correo: str,
        password: str = 'TestPass123!',
        nombre: str = 'Test User',
        rol: str = 'cliente',
        grupo: str = 'tecnologia',
        is_staff: bool = False,
        is_superuser: bool = False,
    ) -> Usuario:
        return Usuario.objects.create_user(
            usuario_seccion=usuario_seccion,
            clave=password,
            correo=correo,
            nombre=nombre,
            rol=rol,
            grupo=grupo,
            is_staff=is_staff,
            is_superuser=is_superuser,
        )

    return _create_user


@pytest.fixture
def superuser(user_factory):
    return user_factory(
        usuario_seccion='super@example.com',
        correo='super@example.com',
        nombre='Super User',
        rol='superuser',
        grupo='tecnologia',
        is_staff=True,
        is_superuser=True,
    )


@pytest.fixture
def admin_tecnologia(user_factory):
    return user_factory(
        usuario_seccion='admin.tec@example.com',
        correo='admin.tec@example.com',
        nombre='Admin Tecnologia',
        rol='admin',
        grupo='tecnologia',
        is_staff=True,
    )


@pytest.fixture
def agente_tecnologia(user_factory):
    return user_factory(
        usuario_seccion='agente.tec@example.com',
        correo='agente.tec@example.com',
        nombre='Agente Tecnologia',
        rol='agente',
        grupo='tecnologia',
    )


@pytest.fixture
def cliente_tecnologia(user_factory):
    return user_factory(
        usuario_seccion='cliente.tec@example.com',
        correo='cliente.tec@example.com',
        nombre='Cliente Tecnologia',
        rol='cliente',
        grupo='tecnologia',
    )


@pytest.fixture
def admin_legal(user_factory):
    return user_factory(
        usuario_seccion='admin.legal@example.com',
        correo='admin.legal@example.com',
        nombre='Admin Legal',
        rol='admin',
        grupo='legal',
        is_staff=True,
    )


@pytest.fixture
def cliente_legal(user_factory):
    return user_factory(
        usuario_seccion='cliente.legal@example.com',
        correo='cliente.legal@example.com',
        nombre='Cliente Legal',
        rol='cliente',
        grupo='legal',
    )


@pytest.fixture
def ticket_factory(db):
    def _create_ticket(
        creado_por: Usuario,
        asunto: str = 'Falla de red',
        descripcion: str = 'No hay conexión en oficina central.',
        grupo: str = 'tecnologia',
        estado: str = 'abierto',
        prioridad: str = 'media',
        asignado_a: Usuario | None = None,
        colaborador: Usuario | None = None,
        **extra,
    ) -> Ticket:
        return Ticket.objects.create(
            asunto=asunto,
            descripcion=descripcion,
            grupo=grupo,
            estado=estado,
            prioridad=prioridad,
            creado_por=creado_por,
            asignado_a=asignado_a,
            colaborador=colaborador,
            **extra,
        )

    return _create_ticket
