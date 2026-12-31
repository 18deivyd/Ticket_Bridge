from datetime import timedelta

from django.db.models import Count, Q, QuerySet
from django.db.models.functions import TruncDate, TruncMonth
from django.utils import timezone

from tickets.models import Ticket, Usuario

MESES_NOMBRES = {
    1: 'Enero', 2: 'Febrero', 3: 'Marzo', 4: 'Abril',
    5: 'Mayo', 6: 'Junio', 7: 'Julio', 8: 'Agosto',
    9: 'Septiembre', 10: 'Octubre', 11: 'Noviembre', 12: 'Diciembre',
}


def es_superuser_usuario(usuario: Usuario) -> bool:
    return bool(usuario.is_superuser or getattr(usuario, 'rol', None) == 'superuser')


def get_visible_tickets_queryset(usuario: Usuario, grupo_param: str | None = None) -> QuerySet[Ticket]:
    base_qs = Ticket.objects.select_related('creado_por', 'asignado_a', 'colaborador')

    if es_superuser_usuario(usuario):
        if grupo_param:
            return base_qs.filter(Q(grupo=grupo_param) | Q(asignado_a__grupo=grupo_param))
        return base_qs

    grupo_usuario = getattr(usuario, 'grupo', None)

    if grupo_usuario and getattr(usuario, 'rol', None) in ('admin', 'agente'):
        integrantes_grupo = Usuario.objects.filter(grupo=grupo_usuario)
        filtro_q = (
            Q(grupo=grupo_usuario)
            | Q(creado_por__in=integrantes_grupo)
            | Q(asignado_a__in=integrantes_grupo)
            | Q(colaborador__in=integrantes_grupo)
        )
    else:
        filtro_q = Q(creado_por=usuario) | Q(asignado_a=usuario) | Q(colaborador=usuario)

    if usuario.correo:
        filtro_q |= Q(para__icontains=usuario.correo)

    return base_qs.filter(filtro_q).distinct()


def calcular_analiticas(
    usuario: Usuario,
    periodo: str = 'mensual',
    fecha_inicio: str | None = None,
    fecha_fin: str | None = None,
) -> dict:
    rol = 'superuser' if es_superuser_usuario(usuario) else getattr(usuario, 'rol', 'cliente')
    grupo_usuario = getattr(usuario, 'grupo', None)

    if rol == 'superuser':
        tickets_base = Ticket.objects.all()
    elif rol == 'admin' and grupo_usuario:
        integrantes_grupo = Usuario.objects.filter(grupo=grupo_usuario)
        tickets_base = Ticket.objects.filter(
            Q(grupo=grupo_usuario)
            | Q(asignado_a__in=integrantes_grupo)
            | Q(creado_por__in=integrantes_grupo)
            | Q(colaborador__in=integrantes_grupo)
        ).distinct()
    else:
        tickets_base = Ticket.objects.filter(
            Q(asignado_a=usuario) | Q(creado_por=usuario) | Q(colaborador=usuario)
        ).distinct()

    ahora = timezone.now()
    if fecha_inicio and fecha_fin:
        tickets_base = tickets_base.filter(fecha_creacion__range=[fecha_inicio, fecha_fin])
    elif periodo == 'diaria':
        tickets_base = tickets_base.filter(fecha_creacion__date=ahora.date())
    elif periodo == 'semanal':
        tickets_base = tickets_base.filter(fecha_creacion__gte=ahora - timedelta(days=7))
    elif periodo == 'mensual':
        tickets_base = tickets_base.filter(fecha_creacion__gte=ahora - timedelta(days=30))
    elif periodo == 'trimestral':
        tickets_base = tickets_base.filter(fecha_creacion__gte=ahora - timedelta(days=90))
    elif periodo == 'semestral':
        tickets_base = tickets_base.filter(fecha_creacion__gte=ahora - timedelta(days=182))
    elif periodo == 'anual':
        tickets_base = tickets_base.filter(fecha_creacion__year=ahora.year)

    filtro_resueltos_cerrados = Q(estado__iexact='resuelto') | Q(estado__iexact='cerrado')

    # 1. Agrupación Diaria
    gestion_diaria = (
        tickets_base.annotate(fecha=TruncDate('fecha_creacion'))
        .values('fecha', 'asunto')
        .annotate(
            total=Count('id_ticket'),
            resueltos=Count('id_ticket', filter=filtro_resueltos_cerrados),
        )
        .order_by('-fecha')
    )

    diaria_agrupada: dict[str, list[dict]] = {}
    for item in gestion_diaria:
        fecha_str = item['fecha'].strftime('%d/%m/%Y') if item['fecha'] else 'Sin Fecha'
        diaria_agrupada.setdefault(fecha_str, []).append({
            'gestion': item['asunto'],
            'total': item['total'],
            'resueltos': item['resueltos'],
        })

    # 2. Agrupación Mensual del Año Actual
    gestion_mensual = (
        tickets_base.filter(fecha_creacion__year=ahora.year)
        .annotate(mes=TruncMonth('fecha_creacion'))
        .values('mes')
        .annotate(
            cant_gestion=Count('id_ticket'),
            cant_resueltos=Count('id_ticket', filter=filtro_resueltos_cerrados),
        )
        .order_by('mes')
    )

    mensual_por_mes = {
        item['mes'].month: item
        for item in gestion_mensual
        if item['mes'] is not None
    }
    mensual_formateado = [
        {
            'mes': MESES_NOMBRES[m],
            'cant_gestion': mensual_por_mes[m]['cant_gestion'] if m in mensual_por_mes else 0,
            'cant_resueltos': mensual_por_mes[m]['cant_resueltos'] if m in mensual_por_mes else 0,
        }
        for m in range(1, 13)
    ]

    # 3. Atención por Agente
    agentes_query = (
        tickets_base.values(
            'asignado_a__nombre',
            'asignado_a__usuario_seccion',
            'asignado_a__correo',
            'asignado_a__grupo',
        )
        .annotate(
            total=Count('id_ticket'),
            resueltos=Count('id_ticket', filter=filtro_resueltos_cerrados),
        )
        .order_by('-total')
    )

    atencion_agentes = [
        {
            'agente': (
                item['asignado_a__nombre']
                or item['asignado_a__usuario_seccion']
                or item['asignado_a__correo']
                or 'Sin Asignar'
            ),
            'grupo': item['asignado_a__grupo'] or 'Sin Grupo',
            'total': item['total'],
            'resueltos': item['resueltos'],
        }
        for item in agentes_query
    ]

    # 4. Gestión por Grupos (solo superuser)
    gestion_grupos = []
    if rol == 'superuser':
        grupos_query = (
            tickets_base.values('asignado_a__grupo')
            .annotate(
                total=Count('id_ticket'),
                resueltos=Count('id_ticket', filter=filtro_resueltos_cerrados),
            )
            .order_by('-total')
        )
        gestion_grupos = [
            {
                'grupo': item['asignado_a__grupo'] or 'Sin Grupo',
                'total': item['total'],
                'resueltos': item['resueltos'],
            }
            for item in grupos_query
        ]

    return {
        'rol': rol,
        'gestion_diaria': diaria_agrupada,
        'gestion_mensual': mensual_formateado,
        'atencion_agentes': atencion_agentes,
        'gestion_grupos': gestion_grupos,
    }
