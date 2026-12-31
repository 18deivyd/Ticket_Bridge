import pytest


@pytest.mark.django_db
class TestHealthAndAuthentication:
    def test_health_check_is_public(self, api_client):
        res = api_client.get('/api/health/')
        assert res.status_code == 200
        assert res.data['status'] == 'ok'

    @pytest.mark.parametrize(
        'method,url',
        [
            ('get', '/api/tickets/'),
            ('get', '/api/user-tickets/'),
            ('get', '/api/usuarios/'),
            ('get', '/api/perfil/'),
            ('get', '/api/analiticas/'),
            ('post', '/api/verificar-imap/'),
            ('post', '/api/user-sync-imap/'),
        ],
    )
    def test_protected_endpoints_require_authentication(self, api_client, method, url):
        res = getattr(api_client, method)(url)
        assert res.status_code == 401

    def test_jwt_login_and_refresh_flow(self, api_client, agente_tecnologia):
        login_res = api_client.post(
            '/api/token/',
            {
                'usuario_seccion': agente_tecnologia.usuario_seccion,
                'password': 'TestPass123!',
            },
            format='json',
        )
        assert login_res.status_code == 200
        assert 'access' in login_res.data
        assert 'refresh' in login_res.data
        assert login_res.data['id_usuario'] == agente_tecnologia.id_usuario
        assert login_res.data['rol'] == 'agente'

        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res.data['access']}")
        me_res = api_client.get('/api/perfil/')
        assert me_res.status_code == 200
        assert me_res.data['id_usuario'] == agente_tecnologia.id_usuario

        refresh_res = api_client.post(
            '/api/token/refresh/',
            {'refresh': login_res.data['refresh']},
            format='json',
        )
        assert refresh_res.status_code == 200
        assert 'access' in refresh_res.data

    def test_public_register_endpoint_creates_cliente(self, api_client):
        res = api_client.post(
            '/api/register/',
            {
                'nombre': 'Nuevo Cliente',
                'correo': 'nuevo.cliente@example.com',
                'password': 'Password123!',
                'rol': 'admin',
                'grupo': 'tecnologia',
            },
            format='json',
        )
        assert res.status_code == 201
        assert res.data['rol'] == 'cliente'


@pytest.mark.django_db
class TestUserManagementRBAC:
    def test_usuarios_list_scoped_by_role(
        self,
        auth_client,
        superuser,
        admin_tecnologia,
        agente_tecnologia,
        cliente_tecnologia,
        admin_legal,
    ):
        super_res = auth_client(superuser).get('/api/usuarios/')
        assert super_res.status_code == 200
        assert len(super_res.data) == 5

        admin_res = auth_client(admin_tecnologia).get('/api/usuarios/')
        assert admin_res.status_code == 200
        grupos = {u['grupo'] for u in admin_res.data}
        assert grupos == {'tecnologia'}

        cliente_res = auth_client(cliente_tecnologia).get('/api/usuarios/')
        assert cliente_res.status_code == 200
        assert [u['id_usuario'] for u in cliente_res.data] == [cliente_tecnologia.id_usuario]

    def test_perfil_access_control(
        self,
        auth_client,
        superuser,
        admin_tecnologia,
        cliente_tecnologia,
        cliente_legal,
    ):
        # Cliente cannot view another user's profile
        res = auth_client(cliente_tecnologia).get(f'/api/perfil/{admin_tecnologia.id_usuario}/')
        assert res.status_code == 403

        # Admin can view same-group user
        res_same = auth_client(admin_tecnologia).get(f'/api/perfil/{cliente_tecnologia.id_usuario}/')
        assert res_same.status_code == 200

        # Admin cannot view other-group user or superuser
        res_other = auth_client(admin_tecnologia).get(f'/api/perfil/{cliente_legal.id_usuario}/')
        assert res_other.status_code == 403
        res_super = auth_client(admin_tecnologia).get(f'/api/perfil/{superuser.id_usuario}/')
        assert res_super.status_code == 403

        # Superuser can view anyone
        res_ok = auth_client(superuser).get(f'/api/perfil/{cliente_legal.id_usuario}/')
        assert res_ok.status_code == 200

    def test_delete_user_rbac(
        self,
        auth_client,
        superuser,
        admin_tecnologia,
        agente_tecnologia,
        cliente_tecnologia,
        cliente_legal,
    ):
        # Cannot delete self
        res_self = auth_client(admin_tecnologia).delete(f'/api/usuarios/{admin_tecnologia.id_usuario}/')
        assert res_self.status_code == 400

        # Agente forbidden
        res_agente = auth_client(agente_tecnologia).delete(f'/api/usuarios/{cliente_tecnologia.id_usuario}/')
        assert res_agente.status_code == 403

        # Admin cannot delete superuser or other-group user
        assert auth_client(admin_tecnologia).delete(f'/api/usuarios/{superuser.id_usuario}/').status_code == 403
        assert auth_client(admin_tecnologia).delete(f'/api/usuarios/{cliente_legal.id_usuario}/').status_code == 403

        # Admin can delete same-group user
        assert auth_client(admin_tecnologia).delete(f'/api/usuarios/{cliente_tecnologia.id_usuario}/').status_code == 204

        # Superuser can delete across groups
        assert auth_client(superuser).delete(f'/api/usuarios/{cliente_legal.id_usuario}/').status_code == 204
