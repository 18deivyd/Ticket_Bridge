'use client';

import React, { useEffect, useState, useRef } from 'react';
import { getAnaliticas } from '../../lib/api';
import { useTickets } from '../../hooks/useTickets';
import NavDashboard from '../components/NavDashboard';
import Sidebar from '../components/Sidebar';
import { FileSpreadsheet, Printer, BarChart3, Users, Building2, Calendar, TypeOutline } from 'lucide-react';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import * as XLSX from 'xlsx';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

export default function AnalisisPage() {
    // 1. Extraemos tickets e idUsuarioLogeado desde useTickets
    const { 
        tickets, 
        idUsuarioLogeado, 
        usuarios,
        filtroVista, 
        setFiltroVista, 
        totalSinResolver, 
        logout, 
        loading: loadingTickets 
    } = useTickets();

    const [periodo, setPeriodo] = useState('mensual');
    const [dataAnaliticas, setDataAnaliticas] = useState(null);
    const [loading, setLoading] = useState(true);
    const dashboardRef = useRef(null);

    useEffect(() => {
        async function loadData() {
            setLoading(true);
            try {
                const res = await getAnaliticas(periodo);
                setDataAnaliticas(res);
            } catch (err) {
                console.error("Error al cargar analíticas:", err);
            } finally {
                setLoading(false);
            }
        }
        loadData();
    }, [periodo]);

    // Exportar a Excel
    const exportarExcel = () => {
        if (!dataAnaliticas) return;
        const wb = XLSX.utils.book_new();

        if (dataAnaliticas.gestion_mensual) {
            const wsMensual = XLSX.utils.json_to_sheet(dataAnaliticas.gestion_mensual);
            XLSX.utils.book_append_sheet(wb, wsMensual, "Gestion Mensual");
        }

        if (dataAnaliticas.atencion_agentes?.length > 0) {
            const wsAgentes = XLSX.utils.json_to_sheet(dataAnaliticas.atencion_agentes);
            XLSX.utils.book_append_sheet(wb, wsAgentes, "Agentes");
        }

        if (dataAnaliticas.gestion_grupos?.length > 0) {
            const wsGrupos = XLSX.utils.json_to_sheet(dataAnaliticas.gestion_grupos);
            XLSX.utils.book_append_sheet(wb, wsGrupos, "Grupos");
        }

        XLSX.writeFile(wb, `Reporte_Gestion_${new Date().toISOString().slice(0,10)}.xlsx`);
    };

    // Exportar a PDF / Imprimir
    const exportarPDF = async () => {
        if (!dashboardRef.current) return;

        try {
            const { toPng } = await import('html-to-image');
            const { default: jsPDF } = await import('jspdf');

            const dataUrl = await toPng(dashboardRef.current, { 
                quality: 0.95,
                pixelRatio: 2,
                cacheBust: true,
            });

            const img = new Image();
            img.src = dataUrl;

            await new Promise((resolve, reject) => { 
                img.onload = resolve; 
                img.onerror = reject; 
            });

            const pdf = new jsPDF('p', 'mm', 'a4');
            const imgWidth = 210;
            const imgHeight = (img.height * imgWidth) / img.width;

            pdf.addImage(dataUrl, 'PNG', 0, 0, imgWidth, imgHeight);
            pdf.save(`Analiticas_Gestion_${new Date().toISOString().slice(0,10)}.pdf`);
        } catch (err) {
            console.error('Error al generar PDF:', err);
        }
    };

    const calcularRelacion = (itemGestion) => {
        if (itemGestion.relacion) return itemGestion.relacion;
        if (itemGestion.tipo) return itemGestion.tipo;

        const currentUserId = idUsuarioLogeado || (typeof window !== 'undefined' ? parseInt(localStorage.getItem('id_usuario'), 10) : null);
        if (!currentUserId || !tickets || tickets.length === 0) return 'En Grupo';

        const getId = (val) => {
            if (!val) return null;
            if (typeof val === 'object') return parseInt(val.id_usuario ?? val.id, 10);
            return parseInt(val, 10);
        };

        const targetTicket = tickets.find(t => {
            if (itemGestion.id_ticket && t.id_ticket) {
                return parseInt(t.id_ticket, 10) === parseInt(itemGestion.id_ticket, 10);
            }
            const gestionNombre = (itemGestion.gestion || '').toLowerCase().trim();
            const asuntoTicket = (t.asunto || '').toLowerCase().trim();
            return asuntoTicket === gestionNombre;
        })
                
        if (!targetTicket) {
            return 'En Grupo';
        }

        if (getId(targetTicket.colaborador) === currentUserId) {
            return 'Colaborador';
        }

        if (getId(targetTicket.asignado_a) === currentUserId) {
            return 'Asignado a usuario';
        }

        if (getId(targetTicket.creado_por) === currentUserId) {
            return 'Creado por usuario';
        }

        return 'En Grupo';
    };

    if (loading || loadingTickets) {
        return <div className="p-8 text-center text-xs text-slate-500">Cargando analíticas...</div>;
    }

    const fechasDisponibles = Object.keys(dataAnaliticas?.gestion_diaria || {});
    const primeraFecha = fechasDisponibles[0] || null;
    const datosDiariosPrimeraFecha = primeraFecha ? dataAnaliticas.gestion_diaria[primeraFecha] : [];
    const totalDiario = datosDiariosPrimeraFecha.reduce((acc, curr) => acc + curr.total, 0);

    // Configuración Gráficos de Barras
    const chartDiarioData = {
        labels: datosDiariosPrimeraFecha.map(item => item.gestion),
        datasets: [{
            label: 'Total Gestión',
            data: datosDiariosPrimeraFecha.map(item => item.total),
            backgroundColor: '#3b82f6',
            borderRadius: 4,
        }]
    };

    const chartOptions = {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
    };

    const totalMensual = dataAnaliticas?.gestion_mensual?.reduce((acc, curr) => acc + curr.cant_gestion, 0) || 0;
    const totalResueltosMensual = dataAnaliticas?.gestion_mensual?.reduce((acc, curr) => acc + curr.cant_resueltos, 0) || 0;

    if (loading || loadingTickets){
        return <div className='p-8 text-center text-xs text-slate-500'>Cargando analíticas...</div>
    }

    return (
        <div className="flex-1 bg-slate-50 min-h-screen p-6">
            {/* ENCABEZADO SUPERIOR */}
            <NavDashboard totalTickets={totalSinResolver} onLogout={logout} />

            <div className='flex-1 flex overflow-hidden'>
                {/* MENÚ LATERAL */}
                <Sidebar filtroVista={filtroVista} setFiltroVista={setFiltroVista} />

                {/* CONTENIDO PRINCIPAL */}
                <main className='flex-1 bg-[#f8f9fa] p-4 overflow-y-auto'>
                    <div className="flex-1 bg-slate-50 min-h-screen p-6">
                        <div className='max-w-8xl mx-auto space-y-6'>

                            {/* Header y Acciones */}
                            <div className='bg-white p-5 rounded-lg border-gray-200 border shadow-sm flex items-center justify-between'>
                                <div>
                                    <h1 className='text-base font-bold text-slate-800'>Módulo de Analíticas y Gestión</h1>
                                    <p className='text-xs text-slate-500'>
                                        Rol actual: <span className="font-semibold uppercase text-slate-700">{dataAnaliticas?.rol}</span>
                                    </p>
                                </div>

                                <div className="flex items-center gap-3">
                                    <div className="flex items-center gap-2 bg-white border border-gray-300 rounded px-3 py-1.5 shadow-sm">
                                        <Calendar className="w-4 h-4 text-slate-500" />
                                        <select 
                                            value={periodo} 
                                            onChange={(e) => setPeriodo(e.target.value)}
                                            className="text-xs font-semibold text-slate-700 bg-transparent outline-none cursor-pointer"
                                        >
                                            <option value="diaria">Hoy (Diaria)</option>
                                            <option value="semanal">Últimos 7 días (Semanal)</option>
                                            <option value="mensual">Últimos 30 días (Mensual)</option>
                                            <option value="trimestral">Últimos 3 meses (Trimestral)</option>
                                            <option value="semestral">Últimos 6 meses (Semestral)</option>
                                            <option value="anual">Año en curso (Anual)</option>
                                        </select>
                                        </div>

                                    <button
                                        onClick={exportarExcel}
                                        className='flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded transition-colors shadow-sm'
                                    >
                                        <FileSpreadsheet className='w-3.5 h-3.5' />
                                        Exportar a Excel
                                    </button>
                                    <button
                                        onClick={exportarPDF}
                                        className='flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded transition-colors shadow-sm'
                                    >
                                        <Printer className='w-3.5 h-3.5' />
                                        Imprimir / Exportar PDF
                                    </button>
                                </div>
                            </div>

                            {/* Panel de visualización (Ref para PDF) */}
                            <div ref={dashboardRef} className='bg-white p-6 rounded-lg border border-gray-200 shadow-sm space-y-6'>

                                {/* 1. SECCIÓN: GESTIÓN DIARIA */}
                                <div>
                                    <div className='flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider pb-2 border-b border-gray-100 mb-4'>
                                        <Calendar className='w-4 h-4 text-slate-400' />
                                        Gestión Diaria
                                    </div>

                                    {primeraFecha ? (
                                        <div className='grid grid-cols-1 lg:grid-cols-3 gap-6 items-start'>
                                            {/* Tabla Diaria con 3 Columnas */}
                                            <div className='border border-gray-200 rounded text-xs overflow-hidden'>
                                                {/* Encabezado con 3 columnas */}
                                                <div className='bg-slate-50 font-bold p-2.5 grid grid-cols-12 gap-2 border-b border-gray-200 text-slate-700 items-center'>
                                                    <span className='col-span-5'>GESTIÓN ({primeraFecha})</span>
                                                    <span className='col-span-4 text-center'>RELACIÓN</span>
                                                    <span className='col-span-3 text-right'>TOTAL</span>
                                                </div>

                                                <div className='divide-y divide-gray-100 bg-white'>
                                                    {datosDiariosPrimeraFecha.map((item, idx) => {
                                                        // Determinar el badge / etiqueta según el tipo o estado recibido de la API
                                                        const relacionText = calcularRelacion(item);
                                                        let badgeColor = 'bg-slate-100 text-slate-700 border-slate-200';

                                                        if (/creado/i.test(relacionText)) {
                                                            badgeColor = 'bg-blue-50 text-blue-700 border-blue-200';
                                                        } else if (/asignado/i.test(relacionText)) {
                                                            badgeColor = 'bg-amber-50 text-amber-700 border-amber-200';
                                                        } else if (/colaborador/i.test(relacionText)) {
                                                            badgeColor = 'bg-purple-50 text-purple-700 border-purple-200';
                                                        } else if (/grupo/i.test(relacionText)) {
                                                            badgeColor = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                                                        }

                                                        return (
                                                            <div key={idx} className='p-2.5 grid grid-cols-12 gap-2 text-slate-600 hover:bg-slate-50 transition-colors items-center'>
                                                            {/* Columna 1: Tipo de Gestión */}
                                                            <span className='col-span-5 font-medium truncate' title={item.gestion}>
                                                                {item.gestion}
                                                            </span>

                                                            {/* Columna 2: Vínculo / Relación con el Ticket */}
                                                            <div className='col-span-4 flex justify-center'>
                                                                <span className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${badgeColor} truncate`}>
                                                                    {relacionText}
                                                                </span>
                                                            </div>

                                                            {/* Columna 3: Total */}
                                                            <span className='col-span-3 text-right font-semibold text-slate-800'>
                                                                {item.total}
                                                            </span>
                                                        </div>
                                                        );
                                                    })}
                                                </div>

                                                <div className='bg-slate-50 font-bold p-2.5 flex justify-between border-t border-gray-200 text-slate-800'>
                                                    <span>Total:</span>
                                                    <span>{totalDiario}</span>
                                                </div>
                                            </div>

                                            {/* Gráfica Diaria */}
                                            <div className='lg:col-span-2 border border-gray-200 p-4 rounded-lg bg-slate-50/50'>
                                                <div className='flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-3'>
                                                    <BarChart3 className='w-4 h-4 text-slate-400' />
                                                    <span>Distribución de Gestión</span>
                                                </div>
                                                <Bar data={chartDiarioData} options={chartOptions} height={100} />
                                            </div>
                                        </div>
                                    ) : (
                                        <p className='text-xs text-slate-500'>No hay registros de gestión diaria.</p>
                                    )}
                                </div>

                                {/* SECCIÓN DE TABLAS EN COLUMNAS HORIZONTALES */}
                                <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start pt-2 border-t border-gray-100'>

                                    {/* 2. GESTIÓN MENSUAL */}
                                    <div className='flex flex-col h-full'>
                                        <div className='flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider pb-2 border-b border-gray-100 mb-4'>
                                            <Calendar className='w-4 h-4 text-slate-400' />
                                            Gestión Mensual {new Date().getFullYear()}
                                        </div>

                                        <div className='w-full border border-gray-200 rounded text-xs overflow-hidden flex-1 flex flex-col justify-between'>
                                            <div>
                                                <div className='bg-slate-50 font-bold p-2.5 grid grid-cols-3 border-b border-gray-200 text-slate-700'>
                                                    <span>Mes</span>
                                                    <span className='text-right'>Total</span>
                                                    <span className='text-right text-emerald-600'>Resueltos</span>
                                                </div>
                                                <div className='divide-y divide-gray-100 bg-white'>
                                                    {dataAnaliticas?.gestion_mensual?.map((item, idx) => (
                                                        <div key={idx} className='p-2.5 grid grid-cols-3 text-slate-600 hover:bg-slate-50 transition-colors'>
                                                            <span>{item.mes}</span>
                                                            <span className='text-right font-semibold text-slate-800'>{item.cant_gestion}</span>
                                                            <span className='text-right font-semibold text-emerald-600'>{item.cant_resueltos || 0}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                            <div className='bg-slate-50 font-bold p-2.5 grid grid-cols-3 border-t border-gray-200 text-slate-800'>
                                                <span>Total:</span>
                                                <span className='text-right'>{totalMensual}</span>
                                                <span className='text-right text-emerald-600'>{totalResueltosMensual}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* 3. ATENCIÓN POR AGENTE (SI APLICA) */}
                                    {dataAnaliticas?.atencion_agentes?.length > 0 && (
                                        <div className='flex flex-col h-full'>
                                            <div className='flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider pb-2 border-b border-gray-100 mb-4'>
                                                <Users className='w-4 h-4 text-slate-400' />
                                                Atención por Agente
                                            </div>

                                            <div className='w-full border border-gray-200 rounded text-xs overflow-hidden'>
                                                <div className='bg-slate-50 font-bold p-2.5 grid grid-cols-3 border-b border-gray-200 text-slate-700'>
                                                    <span>Agente</span>
                                                    <span className='text-right'>Asignados</span>
                                                    <span className='text-right text-emerald-600'>Resueltos</span>
                                                </div>
                                                <div className='divide-y divide-gray-100 bg-white'>
                                                    {dataAnaliticas.atencion_agentes.map((item, idx) => {
                                                        const nombreGrupo = item.grupo || item.grupo_nombre || item.nombre_grupo || 'Sin Grupo';
                                                        return(
                                                            <div key={idx} className='p-2.5 grid grid-cols-3 text-slate-600 hover:bg-slate-50 transition-colors'>
                                                                <div className='flex flex-col sm:flex-row sm:items-center gap-1'>
                                                                    <span className='font-medium text-slate-800'>{item.agente}</span>
                                                                    <span className='inline-block w-fit px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 bg-slate-100 rounded border border-slate-200'>
                                                                        {nombreGrupo}
                                                                    </span>
                                                                </div>
                                                                <span className='text-right font-semibold text-slate-800'>{item.total}</span>
                                                                <span className='text-right font-semibold text-emerald-600'>{item.resueltos || 0}</span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* 4. GESTIÓN GLOBAL POR GRUPOS (SI APLICA) */}
                                    {dataAnaliticas?.gestion_grupos?.length > 0 && (
                                        <div className='flex flex-col h-full'>
                                            <div className='flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider pb-2 border-b border-gray-100 mb-4'>
                                                <Building2 className='w-4 h-4 text-slate-400' />
                                                Gestión por Grupos
                                            </div>

                                            <div className="w-full border border-gray-200 rounded text-xs overflow-hidden">
                                                <div className='bg-slate-50 font-bold p-2.5 grid grid-cols-2 border-b border-gray-200 text-slate-700'>
                                                    <span>Grupo</span>
                                                    <span className='text-right'>Total Solicitudes</span>
                                                </div>
                                                <div className='divide-y divide-gray-100 bg-white'>
                                                    {dataAnaliticas.gestion_grupos.map((item, idx) => (
                                                        <div key={idx} className='p-2.5 grid grid-cols-2 text-slate-600 hover:bg-slate-50 transition-colors'>
                                                            <span>{item.grupo}</span>
                                                            <span className='text-right font-semibold text-slate-800'>{item.total}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                </div>
                            </div>

                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}