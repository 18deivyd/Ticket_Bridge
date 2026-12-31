// NavDashboard_4.jsx
'use client';

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { User, LogOut } from 'lucide-react';
import NewActionDropdown from './NewActionDropdown';
import { useTickets } from '../../hooks/useTickets';

export default function NavDashboard({ ticketId = null, onLogout }) {
    const pathname = usePathname();
    const router = useRouter();

    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    const esDetalleTicket = useMemo(() => pathname.includes('/dashboard/tickets/'), [pathname]);

    // Consumir directamente los datos del hook
    const { usuarios = [], idUsuarioLogeado, totalSinResolverUsuario } = useTickets();

    const usuarioLogeado = useMemo(() => {
        const idActual = idUsuarioLogeado || (typeof window !== 'undefined' ? localStorage.getItem('id_usuario') : null);
        if (!idActual || usuarios.length === 0) return null;

        return usuarios.find(u => String(u.id_usuario ?? u.id) === String(idActual).trim());
    }, [usuarios, idUsuarioLogeado]);

    const inicialNombre = useMemo(() => {
        return usuarioLogeado?.nombre ? usuarioLogeado.nombre.charAt(0).toUpperCase() : 'U';
    }, [usuarioLogeado]);

    const handleActionSelect = useCallback((actionType) => {
        switch (actionType) {
            case 'ticket':
                router.push('/tickets/nuevo');
                break;
            case 'email':
                router.push('/tickets/compose-email');
                break;
            default:
                break;
        }
    }, [router]);

    const handleLogout = (e) => {
        e.preventDefault();
        setIsOpen(false);
        if (onLogout) {
            onLogout();
        } else {
            localStorage.removeItem('id_usuario');
            router.push('/login');
        }
    };

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <header className='bg-white border-b border-gray-200 px-4 py-2.5 flex items-center justify-between sticky top-0 z-10'>
            {/* Logo y sección izquierda */}
            <div className='flex items-center space-x-3'>
                <button 
                    onClick={() => router.push('/dashboard')}
                    className="flex items-center focus:outline-none"
                    type="button"
                >
                    <Image 
                        src='/Imagenes/fondo.png' 
                        width={100} 
                        height={32} 
                        alt='Logo' 
                        className='object-contain h-auto'
                    />
                </button>

                <div className='flex items-center space-x-2'>
                    {esDetalleTicket ? (
                        <button 
                            onClick={() => router.push('/dashboard')} 
                            className='p-1.5 text-slate-600 hover:text-slate-900 rounded font-semibold text-sm flex items-center gap-1 transition-colors'
                        >
                            ← Mis tickets {ticketId ? `#${ticketId}` : ''}
                        </button>
                    ) : (
                        <>
                            <button 
                                onClick={() => router.push('/dashboard')} 
                                className='p-1.5 text-slate-600 hover:text-slate-900 rounded font-semibold text-sm flex items-center gap-1 transition-colors'
                            >
                                Mis tickets sin resolver
                            </button>
                            <span className='bg-slate-800 text-white text-sm font-semibold px-2 py-0.5 rounded-full'>
                                {totalSinResolverUsuario}
                            </span>
                        </>
                    )}
                </div>
            </div>

            {/* Acciones y menú de usuario */}
            <div className='flex items-center space-x-3 text-xs relative'>
                <div className='flex items-center gap-4'>
                    <NewActionDropdown onSelectAction={handleActionSelect} />
                </div>

                {/* Avatar y Menú Desplegable */}
                <div className='relative' ref={dropdownRef}>
                    <button 
                        type='button'
                        onClick={() => setIsOpen((prev) => !prev)}
                        className='inline-flex items-center justify-center w-10 h-10 rounded-full bg-slate-100 text-slate-600 border border-slate-300 font-bold text-sm shrink-0 hover:bg-slate-200 transition-colors focus:outline-none'
                        aria-expanded={isOpen}
                    >
                        {inicialNombre}
                    </button>

                    {isOpen && (
                        <div className='absolute right-0 top-12 z-50 w-64 rounded-md bg-white shadow-lg ring-1 ring-black ring-opacity-5 border border-slate-100 py-1 focus:outline-none transition-all'>
                            <div className='px-4 py-2 text-sm text-slate-700'>
                                <div className='font-semibold truncate'>
                                    {usuarioLogeado?.nombre || 'Usuario'}
                                </div>
                                <div className='text-xs text-slate-500 truncate'>
                                    {usuarioLogeado?.correo || 'Sin correo registrado'}
                                </div>
                            </div>

                            <hr className='my-1 border-slate-200' />
                            
                            <Link 
                                href='/perfil'
                                onClick={() => setIsOpen(false)}
                                className='flex items-center w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors gap-3'
                            >
                                <User className='w-4 h-4 text-slate-500' />
                                <span>Configuración de perfil</span>
                            </Link>

                            <button
                                type='button'
                                onClick={handleLogout}
                                className='flex items-center w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors gap-3 text-left'
                            >
                                <LogOut className='w-4 h-4 text-red-600' />
                                <span>Cerrar sesión</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}