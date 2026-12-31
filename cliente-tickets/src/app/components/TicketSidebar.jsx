'use client';

export default function TicketSidebar({ listaTickets, TicketActualId, onSelectTicket, getInicial }) {
    return (
        <aside className='w-72 bg-white border-r border-gray-200 flex flex-col shrink-0 h-full overflow-hidden'>
            <div className='p-2.5 border-b border-gray-100 text-slate-500 font-semibold flex justify-between items-center shrink-0'>
                <span>Lista de Tickets</span>
            </div>
            <div className='divide-y divide-gray-100 overflow-y-auto flex-1'>
                {listaTickets.map((t) => (
                    <div 
                        key={t.id_ticket}
                        onClick={() => onSelectTicket(t.id_ticket)}
                        className={`p-3 cursor-pointer hover:bg-slate-50 flex items-start space-x-2.5 transition-colors ${
                            t.id_ticket === TicketActualId ? 'bg-blue-50/50 border-l-4 border-blue-600' : ''
                        }`}>
                        <div className='w-7 h-7 rounded-full bg-purple-100 text-purple-700 font-bold flex items-center justify-center shrink-0 text-xs'>
                            {getInicial(t.creado_por_detalle?.nombre)}
                        </div>
                        <div className='overflow-hidden flex-1'>
                            <p className='font-semibold text-slate-800 truncate'>{t.creado_por_detalle?.correo || t.creado_por_detalle?.nombre}</p>
                            <p className='font-bold text-slate-900 truncate'>{t.asunto}</p>
                            <p className='text-[11px] text-slate-400 truncate mt-0.5'>{t.descripcion}</p>
                        </div>
                    </div>
                ))}
            </div>
        </aside>
    );
}