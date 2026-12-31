'use client';

export default function TicketProperties({ ticket, agentesElegibles, onUpdatePropiedad, tiempoTranscurrido}) {
    const currentAgenteId = typeof ticket.asignado_a === 'object' &&  ticket.asignado_a !== null
        ? ticket.asignado_a.id_usuario
        : ticket.asignado_a || '';
        
    const currentColaboradorId = typeof ticket.colaborador === 'object' && ticket.colaborador !== null
        ? ticket.colaborador.id_usuario
        : ticket.colaborador || '';

    return (
        <aside className='w-80 bg-white border-l border-gray-200 p-4 shrink-0 overflow-y-auto space-y-4'>
                    
            <div>
                <span className='font-bold text-slate-800 text-sm capitalize block'>{ticket.estado || 'Pendiente'}</span>
                <span className='text-slate-400 text-[11px]'>Desde • {tiempoTranscurrido(ticket.fecha_creacion)}</span>
            </div>

            <hr className='border-gray-100' />

            <div className='space-y-3'>
                <span className='font-bold text-slate-600 text-[11px] uppercase tracking-wider block'>Propiedades</span>

                {/* TIPO */}
                <div>
                    <label className='block text-slate-500 mb-1 font-medium'>Tipo</label>
                    <select 
                        value={ticket.tipo || 'incidencia'}
                        onChange={(e) => onUpdatePropiedad('tipo', e.target.value)}
                        className='w-full border border-gray-300 rounded px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500'>
                        <option value=''>--</option>
                        <option value='incidencia'>Incidencia</option>
                        <option value='requerimiento'>Requerimiento</option>
                    </select>
                </div>

                {/* ESTADO */}
                <div>
                    <label className='block text-slate-500 mb-1 font-medium'>Estado <span className='text-red-500'>*</span></label>
                    <select 
                        value={ticket.estado || 'abierto'}
                        onChange={(e) => onUpdatePropiedad('estado', e.target.value)}
                        className='w-full border border-gray-300 rounded px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 capitalize'>
                        <option value='abierto'>Abierto</option>
                        <option value='en_progreso'>En progreso</option>
                        <option value='resuelto'>Resuelto</option>
                        <option value='cerrado'>Cerrado</option>
                    </select>
                </div>

                {/* PRIORIDAD */}
                <div>
                    <label className='block text-slate-500 mb-1 font-medium'>Prioridad</label>
                    <select 
                        value={ticket.prioridad || 'baja'}
                        onChange={(e) => onUpdatePropiedad('prioridad', e.target.value)}
                        className='w-full border border-gray-300 rounded px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 capitalize'>
                        <option value='baja'>Baja</option>
                        <option value='media'>Media</option>
                        <option value='alta'>Alta</option>
                        <option value='urgente'>Urgente</option>
                    </select>
                </div>

                {/* GRUPO */}
                <div>
                    <label className='block text-slate-500 mb-1 font-medium'>Grupo</label>
                    <select 
                        value={ticket.grupo || ''}
                        onChange={(e) => onUpdatePropiedad('grupo', e.target.value)}
                        className='w-full border border-gray-300 rounded px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500'>
                        <option value=''>Seleccionar grupo...</option>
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

                {/* AGENTE ASIGNADO */}
                <div>
                    <label className='block text-slate-500 mb-1 font-medium'>Agente</label>
                    <select 
                        value={currentAgenteId}
                        onChange={(e) => onUpdatePropiedad('asignado_a', e.target.value)}
                        className='w-full border border-gray-300 rounded px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500'>
                        <option value=''>Sin asignar</option>
                        {agentesElegibles.map(a => (
                            <option key={a.id_usuario} value={a.id_usuario}>
                                {a.nombre || a.email || a.usuario_seccion}
                            </option>
                        ))}
                    </select>
                </div>

                {/* COLABORADOR */}
                <div>
                    <label className='block text-slate-500 mb-1 font-medium'>Colaborador</label>
                    <select 
                        value={currentColaboradorId}
                        onChange={(e) => onUpdatePropiedad('colaborador', e.target.value)}
                        className='w-full border border-gray-300 rounded px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500'>
                        <option value=''>Sin colaborador</option>
                        {agentesElegibles.map(a => (
                            <option key={a.id_usuario} value={a.id_usuario}>
                                {a.nombre || a.email || a.usuario_seccion}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

        </aside>
    )
}