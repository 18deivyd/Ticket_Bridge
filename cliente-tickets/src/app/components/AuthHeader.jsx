'use client';

import Link from 'next/link';

export default function AuthHeader() {
    return(
        <header className='bg-white border-b border-gray-200 px-8 py-1 flex justify-between items-center shadow-sm'>
                <div className='flex items-center space-x-2'>
                    {/* Logo del Grupo Loscar */}
                    <a href='/login'>
                        <div className='text-white font-bold text-xl px-3 py-1 '>
                            <img src='/imagenes/fondo.png' alt='Fondo' width={100}/>
                        </div>
                    </a>
                </div>
                <nav className='flex items-center space-x-6 text-sm text-gray-600'>
                    <a href='/login' className='font-semibold text-gray-900'>Iniciar sesión</a>
                    <span className='text-2xl text-gray-400'>|</span>
                    <a href='/register' className='hover:text-blue-900 transition'>Registrarse</a>
                </nav>
            </header>
    )
}
