'use client'

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

export default function Sidebar({ filtroVista, setFiltroVista, busqueda = '', setBusqueda = () => {} }) {
    const pathname = usePathname();
    const router = useRouter();
    const esPerfilActivo = pathname.includes('/perfil');
    const esAnalisis = pathname.includes('/analisis');

    const handleNavegarFiltro = (nuevoFiltro) => {
        setFiltroVista(nuevoFiltro)
        if (esPerfilActivo || esAnalisis){
            router.push(`/dashboard?vista=${nuevoFiltro}`);
        }
    };

    return (
        <aside className='w-64 bg-white border-r border-gray-200 p-3 flex flex-col justify-between shrink-0'>
            <div>
                <div className='relative mb-3'>
                    <input
                        type='text'
                        placeholder='Buscar una vista'
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        className='w-full bg-slate-50 border border-gray-200 rounded px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500'
                    />
                </div>

                <div className='text-xs font-semibold text-slate-500 mb-2 flex justify-between items-center px-2'>
                    <span>Predeterminado</span>
                    <span>▴</span>
                </div>

                <nav className='space-y-0.5 text-xs'>
                    {/* Botón: Todos los tickets */}
                    <button
                        type="button"
                        onClick={() => handleNavegarFiltro('todos')}
                        className={`w-full text-left px-2.5 py-2 rounded flex items-center space-x-2 transition-colors ${!esPerfilActivo && !esAnalisis && filtroVista === 'todos' 
                            ? 'bg-blue-50 text-blue-700 font-medium' 
                            : 'text-slate-700 hover:bg-slate-100'}`}>
                        <span>⌯⌲</span>
                        <span>Todos los tickets</span>
                    </button>

                    {/* Botón: Sin resolver */}
                    <button
                        type="button"
                        onClick={() => handleNavegarFiltro('sin_resolver')}
                        className={`w-full text-left px-2.5 py-2 rounded flex items-center space-x-2 ${!esPerfilActivo && !esAnalisis && filtroVista === 'sin_resolver' 
                            ? 'bg-blue-50 text-blue-700 font-medium' 
                            : 'text-slate-700 hover:bg-slate-100'}`}>
                        <span className="text-sm">✉</span>
                        <span>Todos los tickets sin resolver</span>
                    </button>

                    {/* Botón: Papelera */}
                    <button
                        type="button"
                        onClick={() => handleNavegarFiltro('papelera')}
                        className={`w-full text-left px-2.5 py-2 rounded flex items-center space-x-2.5 mt-2 ${!esPerfilActivo && !esAnalisis && filtroVista === 'papelera' 
                            ? 'bg-blue-50 text-blue-700 font-medium' 
                            : 'text-slate-700 hover:bg-slate-100'}`}>
                        <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                        <span>Papelera</span>
                    </button>

                    <hr className='my-2 border-slate-200' />
                    
                    {/* Link: Configuración de Perfil */}
                    <Link 
                        href="/perfil" 
                        className={`w-full text-left px-2.5 py-2 rounded flex items-center space-x-2.5 mt-2 ${esPerfilActivo
                            ? 'bg-blue-50 text-blue-700 font-medium' 
                            : 'text-slate-700 hover:bg-slate-100'}`}>
                        <svg className={`w-4 h-4 ${esPerfilActivo ? 'text-blue-700' : 'text-slate-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M12 2l7 4v8l-7 4-7-4V6l7-4z" />
                            <circle cx="12" cy="10" r="3" strokeWidth="1.8" />
                        </svg>
                        <span>
                            Configuración de perfil
                        </span>
                    </Link>

                    <Link 
                        href="/analisis" 
                        className={`w-full text-left px-2.5 py-2 rounded flex items-center space-x-2.5 mt-2 ${esAnalisis
                            ? 'bg-blue-50 text-blue-700 font-medium' 
                            : 'text-slate-700 hover:bg-slate-100'}`}>
                         <svg className={`w-4 h-4 ${esAnalisis ? 'text-blue-700' : 'text-slate-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M3 3v18h18" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M18 17V9M13 17V5M8 17v-4" />
                        </svg>
                        <span>
                            Análisis
                        </span>
                    </Link>
                    
                </nav>
                
            </div>

            <div className='text-xs text-slate-400 pt-3 border-t border-gray-100'>
                Soporte TI © 2026
            </div>
        </aside>
    );
}
