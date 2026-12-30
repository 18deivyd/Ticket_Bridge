'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { loginUser } from '../../lib/api';
import AuthHeader from '../components/AuthHeader';
import AuthFooter from '../components/AuthFooter';

export default function LoginPage() {
    const [usuario, setUsuario] = useState(''); 
    const [password, setPassword] = useState('');
    const [recordarme, setRecordarme] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const router = useRouter();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try { 
            const data = await loginUser(usuario, password);

            localStorage.setItem('access_token', data.access);
            localStorage.setItem('refresh_token', data.refresh);
            localStorage.setItem('token', data.access);
            localStorage.setItem('imap_pass', password);

            let idUsuario = data.id_usuario || data.user_id;

            if (!idUsuario && data.access) {
                try {
                    const payloadBase64 = data.access.split('.')[1];
                    const decodeJson = atob(payloadBase64.replace(/-/g, '+').replace(/_/g, '/'));
                    const decoded = JSON.parse(decodeJson);
                    idUsuario = decoded.user_id || decoded.id_usuario || decoded.sub;
                } catch (errPayLoad) {
                    console.error('Error al extraer ID del token:', errPayLoad);
                }
            }

            if (data.id_usuario){
                localStorage.setItem('id_usuario', String(idUsuario));
            } 
            router.push('/dashboard');
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className='min-h-screen bg-[#f3f5f7] flex flex-col justify-between text-gray-800 font-sans'>
            {/* --- ENCABEZADO / NAVBAR --- */}
            <AuthHeader />

            {/* --- CONTENIDO PRINCIPAL / FORMULARIO --- */}
            <main className='flex-grow flex items-center justify-center py-12 px-4'>
                <div className='w-full max-w-md bg-white rounded-lg shadow-md p-8 border border-gray-100'>

                    <h2 className='text-xl font-bold text-slate-800 mb-1'>
                        Iniciar sesion en el portal de soporte
                    </h2>

                    <p className='text-xs text-gray-600 mb-6'>
                        ¿Es su primera vez como usuario/a?{' '}
                        <a href='/register' className='text-blue-600 font-semibold hover:underline'>
                            Registrese con nosotros
                        </a>
                    </p>

                    {/* Mensaje de Error */}
                    {error && (
                        <div className='mb-4 p-3 bg-red-50 border-l-4 border-red-500 text-red-700 text-sm rounded'>
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className='space-y-4'>
                        <div>
                            <label className='block text-xs font-semibold text-gray-700 mb-1'>
                                Su dirección de correo electrónico<span className='text-red-500'>*</span>
                            </label>
                            <input
                                type='text'
                                required
                                value={usuario}
                                onChange={(e) => setUsuario(e.target.value)}
                                placeholder='Su dirección de correo electrónico'
                                className='w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-800 focus:border-transparent text-sm'/>
                        </div>

                        <div>
                            <label className='block text-xs font-semibold text-gray-700 mb-1'>
                                Contraseña <span className='text-red-500'>*</span>
                            </label>
                            <input
                                type='password'
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder='contraseña'
                                className='w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-800 focus:border-transparent text-sm'/>
                        </div>

                        <div className='flex items-center'>
                            <input
                                id='remember_me'
                                type='checkbox'
                                checked={recordarme}
                                onChange={(e) => setRecordarme(e.target.checked)}
                                className='h-4 w-4 text-blue-900 border-gray-300 rounded focus:ring-blue-800'/>
                            <label htmlFor='remember_me' className='ml-2 block text-xs text-gray-700'>
                                Recordarme en este equipo
                            </label>
                        </div>

                        <button
                            type='submit'
                            disabled={loading}
                            className='w-full bg-[#12344d] hover:bg-[#0c2436] text-white font-medium py-2.5 px-4 rounded transition text-sm flex justify-center items-center'>
                                {loading ? 'Iniciando sesión...' : 'Iniciar sesión'}
                        </button>
                    </form>
                    
                    <div className='mt-6 text-center'>
                        <a href='#' className='text-xs text-blue-600 hover:underline'>
                            ¿Olvidó su contraseña?
                        </a> 
                    </div>
                </div>
            </main>

            {/* --- FOOTER / ACCESO AGENTES --- */}
            <AuthFooter />
        </div>
    );
}