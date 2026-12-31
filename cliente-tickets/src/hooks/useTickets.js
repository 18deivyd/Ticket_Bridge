'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { syncAndGetTickets, triggerImapSync, getUsuarios, updateTicket } from '../lib/api';

export function useTickets() {
    const router = useRouter();
    
    // Estados principales
    const [tickets, setTickets] = useState([]);
    const [usuarios, setUsuarios] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [idUsuarioLogeado] = useState(() => {
        if (typeof window === 'undefined') return null;
        let idGuardado = localStorage.getItem('id_usuario');
        if (!idGuardado) {
            const jwtToken = localStorage.getItem('token') || localStorage.getItem('access_token');
            if (jwtToken) {
                try {
                    const base64Payload = jwtToken.split('.')[1];
                    const decodedPayload = JSON.parse(atob(base64Payload.replace(/-/g, '+').replace(/_/g, '/')));
                    idGuardado = decodedPayload.user_id || decodedPayload.id_usuario || decodedPayload.sub;
                    if (idGuardado) {
                        localStorage.setItem('id_usuario', String(idGuardado));
                    }
                } catch (err) {
                    console.error('Error al decodificar JWT en useTickets:', err);
                }
            }
        }
        return idGuardado ? parseInt(idGuardado, 10) : null;
    });

    // Estados para filtros
    const [filtroVista, setFiltroVista] = useState('sin_resolver');
    const [busqueda, setBusqueda] = useState('');
    const [agenteFiltro, setAgenteFiltro] = useState('todos');
    const [orden, setOrden] = useState('fecha');
    const [filtroFecha, setFiltroFecha] = useState('cualquier_momento');
    const [grupoFiltro, setGrupoFiltro] = useState('todos');

    // 1. Cargar Tickets desde la BD
    const fetchUserTickets = useCallback(async () => {
        const token = typeof window !== 'undefined' 
            ? (localStorage.getItem('token') || localStorage.getItem('access_token'))
            : null;

        if (!token) {
            router.push('/login');
            return;
        }

        try {
            const data = await syncAndGetTickets();
            setTickets(Array.isArray(data) ? data : []);
            setError('');
        } catch (err) {
            setTickets([]);
            setError(err.message || 'Error al obtener los tickets');
        } finally {
            setLoading(false);
        }
    }, [router]);

    // Cargar Lista de Usuarios/Agentes
    const fetchUsuariosList = useCallback(async () => {
        try {
            const data = await getUsuarios();
            setUsuarios(data);
        } catch (e) {
            console.error('Error cargando usuarios:', e);
        }
    }, []);

    // Setup inicial e intervalo de refresco
    useEffect(() => {
        const initTimer = setTimeout(() => {
            void fetchUserTickets();
            void fetchUsuariosList();

            triggerImapSync().then((res) => {
                if (res && res.nuevos_tickets > 0) {
                    void fetchUserTickets();
                }
            });
        }, 0);

        const INTERVALO_MS = 30000;

        // Intervalo de actualización cada 30 segundos
        const intervalId = setInterval(async () => {
            await fetchUserTickets();
            const res = await triggerImapSync();
            if (res && res.nuevos_tickets > 0) {
                void fetchUserTickets();
            }
        }, INTERVALO_MS);

        return () => {
            clearTimeout(initTimer);
            clearInterval(intervalId);
        };
    }, [fetchUserTickets, fetchUsuariosList]);

    // Mutación de Tickets
    const handleUpdateTickets = async (ticketId, campo, valor) => {
        let payload = { [campo]: valor === '' ? null : valor };

        if (campo === 'en_papelera') {
            payload.fecha_eliminacion = valor ? new Date().toISOString() : null;
        }

        setTickets(prev =>
            prev.map(t => {
                if (t.id_ticket === ticketId) {
                    if (campo === 'colaborador') {
                        const colabObj = usuarios.find(u => u.id_usuario === parseInt(valor, 10));
                        return { ...t, colaborador: valor, colaborador_detalle: colabObj || null };
                    }
                    if (campo === 'asignado_a') {
                        const agenteObj = usuarios.find(u => u.id_usuario === parseInt(valor, 10));
                        return { ...t, asignado_a: valor, asignado_a_detalle: agenteObj || null };
                    }
                    return { ...t, ...payload };
                }
                return t;
            })
        );

        try {
            await updateTicket(ticketId, payload);
        } catch (err) {
            console.error('Error actualizando ticket:', err);
            fetchUserTickets();
        }
    };

    const moverAPapelera = (ticketId) => handleUpdateTickets(ticketId, 'en_papelera', true);
    const restaurarTicket = (ticketId) => handleUpdateTickets(ticketId, 'en_papelera', false);

    const logout = () => {
        localStorage.clear();
        router.push('/login');
    };

    // Lógica de Filtrado y Ordenamiento Memoizada
    const ticketsFiltrados = useMemo(() => {
        const ahora = new Date();
        const rawUserId = idUsuarioLogeado || (typeof window !== 'undefined' ? localStorage.getItem('id_usuario') : null);
        const currentUserId = rawUserId ? parseInt(rawUserId, 10) : null;
        
        const usuarioActual = usuarios.find(u => parseInt(u.id_usuario ?? u.id, 10) === currentUserId);
        const rolActual = usuarioActual?.rol;
        const grupoActual = usuarioActual?.grupo;

        return tickets
            .filter(t => {
                const estaEnPapelera = Boolean(t.en_papelera);

                if (filtroVista === 'papelera') {
                    if (!estaEnPapelera) return false;
                    if (t.fecha_eliminacion) {
                        const fechaElim = new Date(t.fecha_eliminacion);
                        const diferenciaDias = (ahora.getTime() - fechaElim.getTime()) / (1000 * 3600 * 24);
                        if (diferenciaDias > 30) return false;
                    }
                } else {
                    if (estaEnPapelera) return false;
                }

                // Excluir resueltos/cerrados en 'sin_resolver'
                if (filtroVista === 'sin_resolver' && (t.estado === 'resuelto' || t.estado === 'cerrado')) {
                    return false;
                }

                // === CONTROL DE PERMISOS POR ROL Y GRUPO ===
                const esSuperuser = rolActual === 'superuser';
                
                
                if (!esSuperuser) {
                    const idCreadoPor = typeof t.creado_por === 'object' ? t.creado_por?.id_usuario : t.creado_por;
                    const idAsignadoA = typeof t.asignado_a === 'object' ? t.asignado_a?.id_usuario : t.asignado_a;
                    const idColaborador = typeof t.colaborador === 'object' ? t.colaborador?.id_usuario : t.colaborador;

                    const esCreador = parseInt(idCreadoPor, 10) === currentUserId;
                    const esAsignado = parseInt(idAsignadoA, 10) === currentUserId;
                    const esColaborador = parseInt(idColaborador, 10) === currentUserId;

                    const creadorObj = usuarios.find(u => parseInt(u.id_usuario ?? u.id, 10) === parseInt(idCreadoPor, 10));
                    const asignadoObj = usuarios.find(u => parseInt(u.id_usuario ?? u.id, 10) === parseInt(idAsignadoA, 10));
                    const colaboradorObj = usuarios.find(u => parseInt(u.id_usuario ?? u.id, 10) === parseInt(idColaborador, 10));

                    const grupoTicket = t.grupo;
                    const grupoCreador = t.creado_por_detalle?.grupo || creadorObj?.grupo;
                    const grupoAsignado = t.asignado_a_detalle?.grupo || asignadoObj?.grupo;
                    const grupoColaborador = t.colaborador_detalle?.grupo || colaboradorObj?.grupo;

                    // Se valida si el usuario pertenece al grupo del ticket o al grupo de cualquiera de los usuarios participantes
                    const perteneceMismoGrupo = Boolean(
                        grupoActual && (
                            grupoTicket === grupoActual ||
                            grupoCreador === grupoActual ||
                            grupoAsignado === grupoActual ||
                            grupoColaborador === grupoActual
                        )
                    );

                    // Permite visibilidad si es involucrado directo o si comparte grupo
                    if (!esCreador && !esAsignado && !esColaborador && !perteneceMismoGrupo) {
                        return false;
                    }
                }

                // Filtro por Grupo en la interfaz
                if (grupoFiltro !== 'todos') {
                    const grupoTicket = t.grupo || t.asignado_a_detalle?.grupo;
                    if (grupoTicket !== grupoFiltro) return false;
                }

                // Búsqueda por texto
                if (busqueda.trim() !== '') {
                    const query = busqueda.toLowerCase().trim();
                    const coincideAsunto = t.asunto?.toLowerCase().includes(query);
                    const coincideId = t.id_ticket?.toString().includes(query);
                    if (!coincideAsunto && !coincideId) return false;
                }

                // Filtro por agente
                if (agenteFiltro !== 'todos') {
                    const idFiltro = parseInt(agenteFiltro, 10);
                    const idAgenteTicket = typeof t.asignado_a === 'object' && t.asignado_a !== null 
                        ? parseInt(t.asignado_a.id_usuario, 10) 
                        : parseInt(t.asignado_a, 10);

                    const idAgenteColaborador = typeof t.colaborador === 'object' && t.colaborador !== null 
                        ? parseInt(t.colaborador.id_usuario, 10) 
                        : parseInt(t.colaborador, 10);

                    if (idAgenteTicket !== idFiltro && idAgenteColaborador !== idFiltro) {
                        return false;
                    }
                }

                // Filtro por fecha
                if (filtroFecha !== 'cualquier_momento' && t.fecha_creacion) {
                    const fechaTicket = new Date(t.fecha_creacion);
                    if (filtroFecha === 'hoy' && fechaTicket.toDateString() !== ahora.toDateString()) return false;
                    if (filtroFecha === 'ultimos_7_dias') {
                        const hace7Dias = new Date(ahora);
                        hace7Dias.setDate(ahora.getDate() - 7);
                        if (fechaTicket < hace7Dias) return false;
                    }
                    if (filtroFecha === 'ultimos_30_dias') {
                        const hace30Dias = new Date(ahora);
                        hace30Dias.setDate(ahora.getDate() - 30);
                        if (fechaTicket < hace30Dias) return false;
                    }
                }

                return true;
            })
            .sort((a, b) => {
                if (orden === 'prioridad') {
                    const pesos = { urgente: 4, alta: 3, media: 2, baja: 1 };
                    return (pesos[b.prioridad] || 0) - (pesos[a.prioridad] || 0);
                }
                if (orden === 'estado') return (a.estado || '').localeCompare(b.estado || '');
                return new Date(b.fecha_creacion || 0) - new Date(a.fecha_creacion || 0);
            });
    }, [tickets, filtroVista, busqueda, agenteFiltro, grupoFiltro, orden, filtroFecha, idUsuarioLogeado, usuarios]);

    const totalSinResolver = useMemo(() => {
        return tickets.filter(t => !t.en_papelera && t.estado !== 'resuelto' && t.estado !== 'cerrado').length;
    }, [tickets]);

    const totalSinResolverUsuario = useMemo(() => {
        const rawUserId = idUsuarioLogeado || (typeof window !== 'undefined' ? localStorage.getItem('id_usuario') : null);
        const currentUserId = rawUserId ? parseInt(rawUserId, 10) : null;

        if (!currentUserId) return 0;

        return tickets.filter(t => {
            const estaEnPapelera = Boolean(t.en_papelera);
            const estaResuelto = t.estado === 'resuelto' || t.estado === 'cerrado';

            if (estaEnPapelera || estaResuelto) return false;

            const idAsignadoA = typeof t.asignado_a === 'object' ? t.asignado_a?.id_usuario : t.asignado_a;
            const idColaborador = typeof t.colaborador === 'object' ? t.colaborador?.id_usuario : t.colaborador;

            const esAsignado = parseInt(idAsignadoA, 10) === currentUserId;
            const esColaborador = parseInt(idColaborador, 10) === currentUserId;

            return esAsignado || esColaborador;
        }).length;
    }, [tickets, idUsuarioLogeado]);

    return {
        tickets: ticketsFiltrados,
        totalSinResolver,
        totalSinResolverUsuario,
        usuarios,
        idUsuarioLogeado,
        loading,
        error,
        filtroVista, setFiltroVista,
        busqueda, setBusqueda,
        agenteFiltro, setAgenteFiltro,
        orden, setOrden,
        filtroFecha, setFiltroFecha,
        handleUpdateTickets,
        moverAPapelera,
        restaurarTicket,
        logout,
        grupoFiltro, setGrupoFiltro,
        refetch: fetchUserTickets
    };
}