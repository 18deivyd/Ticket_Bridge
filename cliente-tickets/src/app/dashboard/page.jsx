'use client';

import Link from 'next/link';
import NavDashboard from '../components/NavDashboard';
import { useTickets } from '../../hooks/useTickets';
import { Suspense, useEffect, useState } from 'react';
import Sidebar from '../components/Sidebar';
import { useSearchParams } from 'next/navigation';

function DashboardContent() {
    const {
        tickets, totalSinResolver, usuarios, loading, error, 
        filtroVista, setFiltroVista, 
        busqueda, setBusqueda, 
        agenteFiltro, setAgenteFiltro,
        orden, setOrden,
        filtroFecha, setFiltroFecha,
        handleUpdateTickets, 
        moverAPapelera, 
        restaurarTicket, 
        logout
    } = useTickets();

    const searchParams = useSearchParams();
    const vistaParam = searchParams.get('vista');
    

    useEffect(() => {
        if (vistaParam) {
            setFiltroVista(vistaParam);
        }
    }, [vistaParam, setFiltroVista]);

    const filtroKey = `${filtroVista}|${busqueda}|${agenteFiltro}|${filtroFecha}|${orden}`;
    const [paginacion, setPaginacion] = useState({ key: filtroKey, pagina: 1 });
    const paginaActual = paginacion.key === filtroKey ? paginacion.pagina : 1;
    const setPaginaActual = (updater) => {
        setPaginacion((prev) => {
            const current = prev.key === filtroKey ? prev.pagina : 1;
            const next = typeof updater === 'function' ? updater(current) : updater;
            return { key: filtroKey, pagina: next };
        });
    };

    const ticketsPorPagina = 5;
    const getInicial = (nombre) => nombre ? nombre.charAt(0).toUpperCase() : 'U';

    const indiceUltimoItem = paginaActual * ticketsPorPagina;
    const indicePrimerItem = indiceUltimoItem - ticketsPorPagina;
    const ticketsPaginados = tickets.slice(indicePrimerItem, indiceUltimoItem);

    const totalPaginas = Math.max(1, Math.ceil(tickets.length / ticketsPorPagina));

    const formatearFechaHora = (fechaString) => {
        if (!fechaString) return 'Fecha no disponible';
        const fecha = new Date(fechaString);
        return isNaN(fecha.getTime()) ? fechaString : fecha.toDateString('es-ES',{
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit', hour12: true
        });
    };

    if (loading) return <div className='p-8 text-center text-slate-600'>Cargando y sincronizando tickets...</div>;

    return (
        <div className='min-h-screen bg-[#f8f9fa] flex flex-col text-slate-800 text-sm font-sans'>

            {/* 1. ENCABEZADO SUPERIOR */}
            <NavDashboard totalTickets={totalSinResolver} onLogout={logout} />

            {/* 2. CONTENEDOR PRINCIPAL */}
            <div className='flex-1 flex overflow-hidden'>

                {/* --- COLUMNA 1: MENÚ LATERAL --- */}
                <Sidebar filtroVista={filtroVista} setFiltroVista={setFiltroVista}/>

                {/* --- COLUMNA 2: FEED CENTRO --- */}
                <main className='flex-1 bg-[#f8f9fa] p-4 overflow-y-auto'>

                    {filtroVista === 'papelera' && (
                        <div className='mb-3 p-3 bg-amber-50 border border-amber-200 rounded text-amber-800 text-xs flex items-center justify-between'>
                            <span>Los tickets en la papelera se eliminarán automáticamente después de 30 días.</span>
                        </div>
                    )}

                    <div className='flex justify-between items-center mb-3 text-xs text-slate-600'>
                        <div className='flex items-center space-x-2'>
                            <span>Ordenar por:</span>
                            <select 
                                value={orden}
                                onChange={(e) => setOrden(e.target.value)}
                                className='bg-transparent font-medium text-slate-800 border-none focus:outline-none cursor-pointer'>
                                <option value='fecha'>Fecha de creación</option>
                                <option value='prioridad'>Prioridad</option>
                                <option value='estado'>Estado</option>
                            </select>
                        </div>
                        <span>Resultados: {tickets.length}</span>
                    </div>

                    {error && <div className='p-3 mb-3 bg-red-50 text-red-700 text-xs rounded border border-red-200'>{error}</div>}

                    <div className='space-y-2'>
                        {ticketsPaginados.length === 0 ? (
                            <div className='bg-white p-8 text-center text-slate-400 rounded border border-gray-200'>
                                {filtroVista === 'papelera'
                                ? 'No hay tickets en la papelera.'
                                : 'No hay tickets disponibles en esta vista.'}
                            </div>
                        ) : (
                            ticketsPaginados.map((t) => (
                                <div    
                                    key={t.id_ticket}
                                    className='bg-white rounded border border-gray-200 p-3.5 hover:shadow-sm transition flex items-start justify-between'>
                                    
                                    <div className='flex items-start space-x-3'>
                                        <div className='w-8 h-8 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-semibold flex items-center justify-center text-xs shrink-0'>
                                            {getInicial(t.creado_por_detalle?.nombre)}
                                        </div>

                                        <div>
                                            <Link 
                                                href={`/dashboard/tickets/${t.id_ticket}`} 
                                                className='font-semibold text-slate-800 hover:text-blue-600 text-sm block'>
                                                {t.asunto} <span className='text-slate-400 font-normal'>#{t.id_ticket}</span>
                                            </Link>

                                            <div className='text-xs text-slate-500 mt-1 flex items-center space-x-2'>
                                                <span className='font-medium text-slate-700'>
                                                    ✉ {t.creado_por_detalle?.nombre || t.creado_por_detalle?.correo || t.creado_por_detalle?.usuario_seccion || 'usuario'}
                                                </span>
                                                <span>•</span>
                                                <span>{formatearFechaHora(t.fecha_creacion)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className='text-right text-xs space-y-1 shrink-0 flex flex-col items-end justify-between self-stretch'>

                                        <div className='flex items-center justify-end space-x-1 text-slate-600'>
                                            <span className={`w-2 h-2 rounded-full ${
                                                t.prioridad === 'urgente' ? 'bg-red-500' :
                                                t.prioridad === 'alta'   ? 'bg-yellow-500' :
                                                t.prioridad === 'media'  ? 'bg-emerald-500' : 'bg-blue-500'
                                            }`} ></span>
                                            <select
                                                value={t.prioridad}
                                                onChange={(e) => handleUpdateTickets(t.id_ticket, 'prioridad', e.target.value)} 
                                                className='bg-transparent capitalize font-medium text-slate-700 focus:outline-none cursor-pointer border-none text-right pr-1'>
                                                <option value='baja'>Baja</option>
                                                <option value='media'>Media</option>
                                                <option value='alta'>Alta</option>
                                                <option value='urgente'>Urgente</option>
                                            </select>
                                        </div>

                                        <div className='text-slate-500 flex items-center justify-end space-x-1'>
                                            <span className='text-[10px] text-slate-400'>Agente:</span>
                                            <select
                                                value={t.asignado_a || ''}
                                                onChange={(e) => handleUpdateTickets(t.id_ticket, 'asignado_a', e.target.value)}
                                                className='bg-transparent text-slate-600 font-medium focus:outline-none cursor-pointer border-none text-right pr-1'>
                                                <option value=''>Sin asignar</option>
                                                {usuarios
                                                    .filter(u => u.rol === 'admin' || u.rol === 'agente')
                                                    .map((u) => (
                                                    <option key={u.id_usuario} value={u.id_usuario}>
                                                        {u.nombre || u.usuario_seccion}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className='text-slate-500 flex items-center justify-end space-x-1'>
                                            <span className='text-[10px] text-slate-400'>Colaborador:</span>
                                            <select
                                                value={t.colaborador || ''}
                                                onChange={(e) => handleUpdateTickets(t.id_ticket, 'colaborador', e.target.value)}
                                                className='bg-transparent text-slate-600 font-medium focus:outline-none cursor-pointer border-none text-right pr-1'>
                                                <option value=''>Sin colaborador</option>
                                                {usuarios
                                                    .filter(u => u.rol === 'admin' || u.rol === 'agente')
                                                    .map((u) => (
                                                    <option key={u.id_usuario} value={u.id_usuario}>
                                                        {u.nombre || u.usuario_seccion}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className='text-slate-500 flex items-center justify-end space-x-1'>
                                            <span className='text-[10px] text-slate-400'>Grupo:</span>
                                            <select
                                                value={t.grupo || ''}
                                                onChange={(e) => handleUpdateTickets(t.id_ticket, 'grupo', e.target.value)}
                                                className='bg-transparent text-slate-600 font-medium focus:outline-none cursor-pointer border-none text-right pr-1'>
                                                <option value=''>Seleccionar grupo</option>
                                                <option value='contabilidad'>Contabilidad</option>
                                                    <option value='davan_eleconstruc'>Davan y Eleconstruc</option>
                                                    <option value='gestion_humana'>Gestión Humana</option>
                                                    <option value='grupo_loscar'>Grupo LosCar</option>
                                                    <option value='legal'>Legal</option>
                                                    <option value='lompanes_alombarda'>Lompanes y Alombarda</option>
                                                    <option value='nuevo_horizonte'>Nuevo Horizonte</option>
                                                    <option value='proconsul_ipconstruc'>Proconsul y Ipconstruc</option>
                                                    <option value='salud_movil'>Salud Móvil</option>
                                                    <option value='sata'>SATA</option>
                                                    <option value='sistema'>Sistema</option>
                                                    <option value='somos_deporte'>Somos Deporte</option> 
                                                    <option value='tecnologia'>Tecnología</option>
                                            </select>
                                        </div>

                                        <div className='text-slate-700 font-medium flex items-center justify-end space-x-1'>
                                            <select
                                                value={t.estado}
                                                onChange={(e) => handleUpdateTickets(t.id_ticket, 'estado', e.target.value)}
                                                className='bg-transparent capitalize text-slate-800 font-semibold focus:outline-none cursor-pointer border-none text-right pr-1'>
                                                <option value='abierto'>Abierto</option>
                                                <option value='en_progreso'>En progreso</option>
                                                <option value='resuelto'>Resuelto</option>
                                                <option value='cerrado'>Cerrado</option>
                                            </select>
                                        </div>

                                        <div className='pt-1'>
                                            {filtroVista === 'papelera' ? (
                                                <button
                                                    onClick={() => restaurarTicket(t.id_ticket)}
                                                    className='text-xs text-blue-600 hover:underline font-medium'>
                                                    Restaurar
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={() => moverAPapelera(t.id_ticket)}
                                                    title='Mover a papelera'
                                                    className='text-slate-400 hover:text-red-600 transition p-1'>
                                                    <svg className='w-4 h-4' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                                                        <path strokeLinecap='round' strokeLinejoin='round' strokeWidth='1.8' d='M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16' />
                                                    </svg>
                                                </button>
                                            )}
                                        </div>

                                    </div>

                                </div>
                            ))
                        )}
                    </div>

                    {/* --- CONTROLES DE PAGINACIÓN --- */}
                    <div className='mt-4 flex items-center justify-between border-t bprder-gray-200 pt-3 text-xs text-slate-600'>
                        <span>
                            Página <strong className='text-slate-800'>{paginaActual}</strong> de <strong className='text-slate-800'>{totalPaginas}</strong>
                        </span>

                        <div className='flex items-center spacex-2'>
                            <button
                                type='button'
                                disabled={paginaActual === 1}
                                onClick={() => setPaginaActual((prev) => prev - 1)}
                                className='px-3 py-1.5 bg-white border border-gray-300 rounded font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 transition'>
                                Anterior
                            </button>

                            <button
                                type='button'
                                disabled={paginaActual === totalPaginas}
                                onClick={() => setPaginaActual((prev) => prev + 1)}
                                className='px-3 py-1.5 bg-white border border-gray-300 rounded font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 transition'>
                                Siguiente
                            </button>
                        </div>
                    </div>
                </main>

                {/* --- COLUMNA 3: PANEL DERECHO (FILTROS) --- */}
                <aside className='w-72 bg-white border-l border-gray-200 p-4 shrink-0 text-xs font-sans'>
                    <div className='flex justify-between items-center mb-4'>
                        <span className='font-bold text-slate-700 uppercase'>Filtros</span>
                    </div>

                    <div className='space-y-3'>
                        <div>
                            <input
                                type='text'
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                placeholder='Buscar por asunto o ID...'
                                className='w-full border border-blue-500 rounded px-2.5 py-1.5 focus:outline-none'
                            />
                        </div>

                        <div>
                            <label className='block text-slate-600 mb-1 font-medium'>Agente Incluir ▾</label>
                            <select 
                                value={agenteFiltro}
                                onChange={(e) => setAgenteFiltro(e.target.value)}
                                className='w-full border border-gray-300 rounded px-2 py-1.5 bg-white text-slate-700'>
                                <option value='todos'>Cualquier agente</option>
                                {usuarios
                                    .filter(u => u.rol === 'admin' || u.rol === 'agente')
                                    .map(u => (
                                    <option key={u.id_usuario} value={u.id_usuario}>
                                        {u.nombre || u.usuario_seccion}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className='block text-slate-600 mb-1 font-medium'>Creado</label>
                            <select 
                                value={filtroFecha}
                                onChange={(e) => setFiltroFecha(e.target.value)}
                                className='w-full border border-gray-300 rounded px-2 py-1.5 bg-white text-slate-700'>
                                <option value='cualquier_momento'>En cualquier momento</option>
                                <option value='hoy'>Hoy</option>
                                <option value='ultimos_7_dias'>Últimos 7 días</option>
                                <option value='ultimos_30_dias'>Últimos 30 días</option>
                            </select>
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    );
}

export default function DashboardPage() {
    return (
        <Suspense fallback={<div className='p-8 text-center text-slate-600'>Cargando panel...</div>}>
            <DashboardContent />
        </Suspense>
    );
}