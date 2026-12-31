from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    PerfilUsuarioView,
    TicketViewSet,
    eliminar_usuario,
    health_check,
    obtener_analiticas,
    obtener_usuarios,
    registrar_usuario,
    responder_ticket,
    sync_and_list_tickets,
    sync_imap_background,
    verificar_correo_imap,
)

router = DefaultRouter()
router.register(r'tickets', TicketViewSet, basename='ticket')

urlpatterns = [
    path('health/', health_check, name='health_check'),
    path('', include(router.urls)),
    path('register/', registrar_usuario, name='registrar_usuario'),
    path('verificar-imap/', verificar_correo_imap, name='verificar_imap'),
    path('user-tickets/', sync_and_list_tickets, name='sync_user_tickets'),
    path('user-sync-imap/', sync_imap_background, name='sync-imap'),
    path('usuarios/', obtener_usuarios, name='obtener_usuarios'),
    path('usuarios/<int:pk>/', eliminar_usuario, name='eliminar_usuario'),
    path('tickets/<int:pk>/responder/', responder_ticket, name='responder_ticket'),
    path('perfil/', PerfilUsuarioView.as_view(), name='mi_perfil'),
    path('perfil/<int:pk>/', PerfilUsuarioView.as_view(), name='editar_perfil'),
    path('analiticas/', obtener_analiticas, name='obtener_analiticas'),
]
