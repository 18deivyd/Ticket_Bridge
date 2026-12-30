from django.contrib import admin

from .models import RespuestaTicket, Ticket, TicketAdjunto, Usuario


@admin.register(Usuario)
class UsuarioAdmin(admin.ModelAdmin):
    list_display = ('id_usuario', 'usuario_seccion', 'nombre', 'rol', 'activo', 'grupo')
    list_filter = ('rol', 'is_staff', 'grupo')
    search_fields = ('usuario_seccion', 'nombre', 'correo')

    def save_model(self, request, obj, form, change):
        if not obj.password.startswith('pbkdf2_sha256$') and not obj.password.startswith('argon2'):
            obj.set_password(obj.password)
        super().save_model(request, obj, form, change)


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = ('id_ticket', 'asunto', 'estado', 'prioridad', 'grupo', 'creado_por', 'asignado_a', 'fecha_creacion')
    list_filter = ('estado', 'prioridad', 'grupo')
    search_fields = ('asunto', 'descripcion')


@admin.register(RespuestaTicket)
class RespuestaTicketAdmin(admin.ModelAdmin):
    list_display = ('id_respuesta', 'ticket', 'usuario', 'es_nota_interna', 'fecha_creacion')
    list_filter = ('es_nota_interna',)
    search_fields = ('contenido',)


@admin.register(TicketAdjunto)
class TicketAdjuntoAdmin(admin.ModelAdmin):
    list_display = ('id_adjunto', 'ticket', 'archivo', 'content_id', 'fecha_subida')
