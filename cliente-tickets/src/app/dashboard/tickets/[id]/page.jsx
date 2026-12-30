'use client';

import { useEffect, useState, use, useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import NavDashboard from '../../../components/NavDashboard';
import TicketSidebar from '../../../components/TicketSidebar';
import TicketProperties from '../../../components/TicketProperties';
import { getTicketById, getTickets, getUsuarios, updateTicket, responderTicket } from '../../../../lib/api';

export default function TicketDetailPage({ params }) {
    const resolvedParams = use(params);
    const ticketId = resolvedParams.id;
    const router = useRouter();

    const [ticket, setTicket] = useState(null);
    const [listaTickets, setListaTickets] = useState([]);
    const [usuarios, setUsuarios] = useState([]);
    const [respuesta, setRespuesta] = useState('');
    const [esNota, setEsNota] = useState(false);
    const [sending, setSending] = useState(false);
    const [loading, setLoading] = useState(true);

    const searchParams = useSearchParams();
    const vistaActual = searchParams.get('vista') || 'sin_resolver';

    const fetchData = useCallback(async () => {
        try {
            const ticketData = await getTicketById(ticketId);

            if (!ticketData) {
                alert('No tienes permiso para ver este ticket o no existe.');
                router.push('/dashboard');
                return;
            }

            setTicket(ticketData);
            setLoading(false); 

            Promise.all([
                getTickets(), 
                getUsuarios()
            ]).then(([listaData, usuariosData]) => {
                if (Array.isArray(listaData)) {
                    setListaTickets(listaData.filter(t => !t.en_papelera && !t.eliminado));
                }
                if (Array.isArray(usuariosData)) setUsuarios(usuariosData);
            });

        } catch (error) {
            console.error('Error cargando datos:', error);
            setLoading(false);
        }
    }, [ticketId, router]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchData]);

    const agentesElegibles = useMemo(() => {
        return usuarios.filter(u => {
            const rol = (u.rol || u.role || '').toLowerCase();
            return rol === 'admin' || rol === 'agente';
        });
    }, [usuarios]);

    const handleEnviarRespuesta = async () => {
        if (!respuesta.trim()) return;
        setSending(true);
        try {
            await responderTicket(ticketId, {
                contenido: respuesta,
                es_nota_interna: esNota,
                remitente_id: ticket.asignado_a
            });
            setRespuesta('');
            fetchData();
        } catch (e) {
            alert(e.message || 'No se pudo procesar la respuesta.');
        } finally {
            setSending(false);
        }
    };

    const handleUpdatePropiedad = useCallback(async (campo, valor) => {
        let parsedVal;
        if (campo === 'asignado_a' || campo === 'colaborador'){
            parsedVal = valor === '' || valor === null ? null : parseInt(valor, 10); 
        } else {
            parsedVal = valor === '' ? null : valor;
        }

        setTicket(prev => {
            if (!prev) return prev;
            if (campo === 'asignado_a' || campo === 'colaborador') {
                const agenteObj = agentesElegibles.find(u => u.id_usuario === parseInt(valor, 10));
                return { 
                    ...prev, 
                    [campo]: parsedVal,
                    [`${campo}_detalle`]: agenteObj || null
                };
            }
            return { ...prev, [campo]: parsedVal };
        });

        try {
            await updateTicket(ticketId, { [campo]: parsedVal });
        } catch (e) {
            console.error('Error actualizando campo:', e);
            fetchData();
        }
    }, [ticketId, agentesElegibles, fetchData]);

    const getInicial = (nombre) => nombre ? nombre.charAt(0).toUpperCase() : 'U';

    const tiempoTranscurrido = (fechaString) => {
        if (!fechaString) return 'Recientemente';
        const fecha = new Date(fechaString);
        if (isNaN(fecha.getTime())) return 'Recientemente';
        const diferenciaMs = new Date() - fecha;
        const horas = Math.floor(diferenciaMs / (1000 * 60 * 60));
        if (horas < 1) return 'Hace un momento';
        if (horas < 24) return `Hace ${horas} h`;
        return `El ${fecha.toLocaleDateString('es-ES')}`;
    };

    const obtenerUrlCompleta = (rawUrl) => {
        if (!rawUrl) return '';
        if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) return rawUrl;
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
        return `${baseUrl}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
    };

    const esImagen = (url) => {
        if (!url) return false;
        const ext = url.split('.').pop()?.toLowerCase().split('?')[0];
        return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext);
    };

    const renderContenidoConImagenes = (texto, listaAdjuntos) => {
        if (!texto) return 'Sin contenido de texto';
        const cidRegex = /\[?cid:([^\]\s]+)\]?/gi;
        const partes = texto.split(cidRegex);

        if (partes.length === 1) {
            return texto;
        }

        return partes.map((parte, idx) => {
            if (idx % 2 === 1) {
                const cidOArchivo = parte.trim();
                const adjuntoEncontrado = listaAdjuntos.find(adj => {
                    const url = typeof adj === 'string' ? adj : (adj.archivo_url || adj.archivo || adj.url || '');
                    const nombre = url.split('/').pop()?.split('?')[0] || '';
                    const cidBackend = adj.content_id || adj.cid || '';

                    return cidBackend.includes(cidOArchivo) || cidOArchivo.includes(nombre) || nombre.includes(cidOArchivo.split('@')[0]);
                });

                if (adjuntoEncontrado) {
                    const rawUrl = typeof adjuntoEncontrado === 'string' 
                        ? adjuntoEncontrado 
                        : (adjuntoEncontrado.archivo_url || adjuntoEncontrado.archivo || adjuntoEncontrado.url);
                    const fullUrl = obtenerUrlCompleta(rawUrl);

                    return (
                        <span key={idx} className="block my-2">
                            <img 
                                src={fullUrl} 
                                alt="Imagen embebida" 
                                className="max-w-full h-auto rounded border border-gray-200 shadow-sm max-h-96 my-2" 
                            />
                        </span>
                    );
                }
                return `[Imagen: ${cidOArchivo}]`;
            }

            return <span key={idx}>{parte}</span>;
        });
    };

    if (loading) return <div className='p-8 text-center text-slate-500 text-sm'>Cargando detalle del ticket...</div>;
    if (!ticket) return <div className='p-8 text-center text-red-500 text-sm'>Ticket no encontrado.</div>;

    const descripcionLimpia = ticket.descripcion || '';
    const adjuntos = Array.isArray(ticket.adjuntos) ? ticket.adjuntos : [];
    const repuestasHistorial = Array.isArray(ticket.respuestas) ? ticket.respuestas : [];

    return (
        <div className='h-screen bg-[#f8f9fa] flex flex-col text-slate-800 text-xs font-sans overflow-hidden'>

            {/* BARRA SUPERIOR DE ACCIONES */}
           <NavDashboard ticketId={ticket?.id_ticket} onLogout={() => { localStorage.clear(); router.push('/login'); }} />

            {/* CONTENEDOR TRES COLUMNAS */}
            <div className='flex-1 flex overflow-hidden h-full'>

                {/* --- COLUMNA 1: LISTA LATERAL DE TICKETS --- */}
                <TicketSidebar
                    listaTickets={listaTickets}
                    TicketActualId={ticket.id_ticket}
                    onSelectTicket={(id) => router.push(`/dashboard/tickets/${id}?vista=${vistaActual}`)}
                    getInicial={getInicial}/>

                {/* --- COLUMNA 2: CONVERSACIÓN PRINCIPAL --- */}
                <main className='flex-1 bg-[#f8f9fa] p-6 overflow-y-auto flex flex-col space-y-4 h-full'>
                    
                    {/* ENCABEZADO DEL TICKET */}
                    <div className='bg-white border border-gray-200 rounded-md p-4 shadow-sm'>
                        <div className='flex justify-between items-start mb-2'>
                            <h1 className='text-lg font-bold text-slate-800'>{ticket.asunto}</h1>
                            <span className='px-2 py-0.5 bg-blue-50 text-blue-600 rounded text-[11px] font-medium border border-blue-100'>
                                Mensaje Original
                            </span>
                        </div>

                        {/* DATOS DEL CLIENTE / SOLICITANTE */}
                        <div className='flex items-start space-x-3 pt-3 border-t border-gray-100'>
                            <div className='w-9 h-9 rounded-full bg-purple-100 text-purple-700 font-bold flex items-center justify-center text-xs shrink-0'>
                                {getInicial(ticket.creado_por_detalle?.nombre)}
                            </div>
                            <div className='flex-1'>
                                <div className='flex items-center space-x-2'>
                                    <span className='font-bold text-slate-800'>{ticket.creado_por_detalle?.nombre || 'Usuario'}</span>
                                    <span className='text-slate-500'>&lt;{ticket.creado_por_detalle?.correo}&gt;</span>
                                </div>
                                <p className='text-slate-400 text-[11px] mt-0.5'>
                                    informado por correo electrónico • {ticket.fecha_creacion ? new Date(ticket.fecha_creacion).toLocaleString('es-ES') : 'Recientemente'}
                                </p>

                                {/* TEXTO DEL CORREO INICIAL */}
                                <div className='bg-white mt-3 text-slate-700 whitespace-pre-line text-xs leading-relaxed bg-slate-50 p-3'>
                                    {renderContenidoConImagenes(descripcionLimpia, adjuntos)}
                                </div>

                                {/* IMÁGENES ADJUNTAS */}
                                {adjuntos.length > 0 && (
                                    <div className='mt-4 pt-3 border-t border-gray-100'>
                                        <p className='font-semibold text-slate-600 mb-2 flex items-center space-x-1'>
                                            <span>📎</span> <span>Archivos adjuntos ({adjuntos.length})</span>
                                        </p>
                                        <div className='flex flex-wrap gap-3'>
                                            {adjuntos.map((adj, index) => {
                                                const rawUrl = typeof adj === 'string'
                                                    ? adj
                                                    : (adj.archivo_url || adj.archivo || adj.file_url || adj.url);

                                                const urlArchivo = obtenerUrlCompleta(rawUrl);
                                                const esImg = esImagen(urlArchivo);
                                                const nombreArchivo = urlArchivo.split('/').pop()?.split('?')[0] || 'Archivo';

                                                return (
                                                    <div key={index} className='border border-gray-200 rounded-lg overflow-hidden bg-white max-w-[200px] shadow-sm flex flex-col justify-between'>
                                                        {esImg ? (
                                                            <a href={urlArchivo} target='_blank' rel='noopener noreferrer' className='block bg-slate-100 overflow-hidden'>
                                                                <img 
                                                                src={urlArchivo}
                                                                alt='Adjunto'
                                                                className='h-28 w-full object-cover hover:scale-105 transition-transform duration-200'/>
                                                            </a>
                                                        ) : (
                                                            <div className='h-20 bg-slate-50 flex items-center justify-center text-slate-400 font-bold'>
                                                                📄 FILE
                                                            </div>
                                                        )}
                                                        <div className='p-2 text-[11px] bg-white border-t border-gray-100 flex items-center justify-between'>
                                                            <span 
                                                                className='truncate text-slate-700 font-medium' 
                                                                title={nombreArchivo}>
                                                                {nombreArchivo}
                                                            </span>
                                                            <a 
                                                                href={urlArchivo}
                                                                target='_blank'
                                                                rel='noopener noreferrer'
                                                                className='text-blue-600 hover:underline shrink-0 ml-1'>
                                                                Ver
                                                            </a>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* HILO DE RESPUESTAS Y NOTAS INTERNAS */}
                    {repuestasHistorial.length > 0 ? (
                        repuestasHistorial.map((resp, idx) => {
                            const esNotaInterna = Boolean(resp.es_nota_interna);
                            const autor = resp.usuario_detalle || {}; 
                            const autorNombre = autor.nombre || autor.correo || autor.username || (esNotaInterna ? 'Agente' : 'Remitente');
                            const autorCorreo = autor.correo ? `<${autor.correo}>` : '';

                            return(
                                <div 
                                    key={resp.id_respuesta || idx}
                                    className={`border rounded-md p-4 shadow-sm transition-colors ${esNotaInterna ? 'bg-amber-50/70 border-amber-200' : 'bg-white border-gray-200'}`}>
                                    <div className='flex items-start space-x-3'>
                                        <div className={`w-8 h-8 rounded-full font-bold flex items-center justify-center text-xs shrink-0 ${esNotaInterna ? 'bg-amber-200 text-amber-900' : 'bg-blue-100 text-blue-700'}`}>
                                            {getInicial(autorNombre)}
                                        </div>
                                        <div className='flex-1'>
                                            <div className='flex items-center justify-between border-b border-gray-100/60 pb-2 mb-2'>
                                                <div className='flex items-center space-x-2'>
                                                    <span className='font-bold text-slate-800'>{autorNombre}</span>
                                                    {autorCorreo && <span
                                                    className='text-slate-400 text-[11px]'>
                                                    {autorCorreo}</span>}
                                                    {esNotaInterna ? (
                                                        <span className='text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded font-bold tranking-winder'>
                                                        📌 Nota Interna
                                                        </span>
                                                    ) : (
                                                        <span className='text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-medium'>
                                                            ✉️ Respuesta por Correo
                                                        </span>
                                                    )}
                                                </div>
                                                <span className='text-slate-400 text-[11px]'>
                                                    {resp.fecha_creacion ? new Date(resp.fecha_creacion).toLocaleString('es-ES') : 'Recientemente'}
                                                </span>
                                            </div>
                                            <div className='mt-2 text-slate-700 whitespace-pre-line text-xs leading-relaxed'>
                                                {resp.contenido}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    ) : (
                        <div className='text-center py-4 text-slate-400 text-xs italic bg-white border border-dashed border-gray-200 rounded-md'>
                            No hay respuestas ni notas registradas en este ticket aún.
                        </div>
                    )}

                    {/* CAJA DE RESPUESTA / NOTA */}
                    <div className='bg-white border border-gray-200 rounded-md p-4 shadow-sm space-y-3'>
                        <div className='flex items-center space-x-2 text-slate-500 border-b border-gray-100 pb-2'>
                            <button 
                                onClick={() => setEsNota(false)}
                                className={`font-semibold pb-1 text-xs transition-colors ${!esNota ? 'text-blue-600 border-b-2 border-blue-600' : 'text-slate-400 hover:text-slate-600'}`}>
                                Responder
                            </button>
                            <button 
                                onClick={() => setEsNota(true)}
                                className={`font-semibold pb-1 text-xs transition-colors ${esNota ? 'text-amber-600 border-b-2 border-amber-600' : 'text-slate-400 hover:text-slate-600'}`}>
                                Nota
                            </button>
                        </div>
                        <textarea
                            rows='3'
                            value={respuesta}
                            onChange={(e) => setRespuesta(e.target.value)}
                            placeholder={esNota ? 'Escriba una nota interna' : 'Escriba su respuesta que será enviada por correo electrónico...'}
                            className={`w-full p-2.5 text-xs text-slate-700 focus:outline-none resize-none rounded border ${
                                esNota ? 'focus:border-amber-400 bg-amber-50/20' : 'focus:border-blue-400'
                            }`}
                        />
                        <div className='flex justify-end items-center pt-2 border-t border-gray-100'>
                            <button 
                                onClick={handleEnviarRespuesta}
                                disabled={sending || !respuesta.trim()}
                                className={`${esNota ? 'bg-amber-600 hover:bg-amber-700' : 'bg-blue-600 hover:bg-blue-700'} text-white font-semibold px-4 py-1.5 rounded transition flex items-center space-x-1 disabled:opacity-50`}>
                                <span>{sending ? 'Enviando...' : (esNota ? 'Guardar Nota' : 'Enviar')}</span>
                            </button>
                        </div>
                    </div>

                </main>

                {/* --- COLUMNA 3: PANEL DE PROPIEDADES DERECHO --- */}
                <TicketProperties
                    ticket={ticket}
                    agentesElegibles={agentesElegibles}
                    onUpdatePropiedad={handleUpdatePropiedad}
                    tiempoTranscurrido={tiempoTranscurrido}/>
            </div>
        </div>
    );
} 