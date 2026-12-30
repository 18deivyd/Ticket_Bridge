'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { registerUser } from '../../lib/api';
import AuthHeader from '../components/AuthHeader';
import AuthFooter from '../components/AuthFooter';

export default function RegisterPage() {
    const [formData, setFormData] = useState({
        nombre:'',
        email:'',
        grupo:'',
        password: '',
        confirmPassword: '',
    });

    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);

    const router = useRouter();
    
    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value,
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (formData.password !== formData.confirmPassword){
            setError('Las contraseñas no coinciden.');
            return;
        }

        setLoading(true);

        try {
            const payload ={
                nombre: formData.nombre.trim(),
                correo: formData.email.trim().toLowerCase(),
                usuario_seccion: formData.email.trim().toLowerCase(),
                grupo: formData.grupo,
                password: formData.password,
            };

            await registerUser(payload);

            localStorage.setItem('imap_pass', formData.password);

            setSuccess(true);
            setTimeout(() => {
                router.push('/login');
            }, 2500);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className=' min-h-screen bg-[#f3f5f7] flex flex-col justify-between text-gray-800 font-sans'>
            {/* --- ENCABEZADO / NAVBAR --- */}
            <AuthHeader />

            {/* --- CONTENIDO PRINCIPAL / FORMULARIO REGISTRO --- */}
            <main className='flex-grow flex items-center justify-center py-12 px-4'>
                <div className='w-full max-w-md bg-white rounded-lg shadow-md p-8 border border-gray-100'>

                    <h2 className='text-xl font-bold text-slate-800 mb-1'>
                        Registrarse en el portal de soporte
                    </h2>

                    <p className='text-xs text-gray-600 mb-6'>
                        Cree una cuenta para dar seguimiento a sus tickets e incidencias por correo electrónico.
                    </p>

                    {/* Mensaje de Éxito */}
                    {success && (
                        <div className='mb-4 p-3 bg-green-50 border-l-4 border-green-500 text-green-700 text-sm rounded'>
                            ¡Cuenta creada con éxito! Redirigiendo al inicio de sesión...
                        </div>
                    )}

                    {/* Mensaje de Error */}
                    {error && (
                        <div className='mb-4 p-3 bg-red-50 border-l-4 border-red-500 text-red-700 text-sm rounded'>
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className='block text-xs font-semibold text-gray-700 mb-1'>
                                Nombre completo <span className='text-red-500'>*</span>
                            </label>
                            <input
                                type='text'
                                name='nombre'
                                required
                                value={formData.nombre}
                                onChange={handleChange}
                                placeholder='Ej. Juan Pérez'
                                className='w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-800 focus:border-transparent text-sm'/>
                        </div>

                        <div>
                            <label className='block text-xs font-semibold text-gray-700 mb-1'>
                                Su dirección de correo electrónico <span className='text-red-500'>*</span>
                            </label>
                            <input
                                type='email'
                                name='email'
                                required
                                value={formData.email}
                                onChange={handleChange}
                                placeholder='usuario@ejemplo.com'
                                className='w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-800 focus:border-transparent text-sm'/>
                            <p className='text-[11px] text-gray-400 mt-1'>
                                A esta dirección le llegarán todas las actualizaciones de sus solicitudes.
                            </p>
                        </div>

                        <div>
                            <label className='block text-xs font-semibold text-gray-700 mb-1'>
                                Departamento <span className='text-red-500'>*</span>
                            </label>
                            <select
                                name='grupo'
                                required
                                value={formData.grupo}
                                onChange={handleChange}
                                className='w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-800 focus:border-transparent text-sm'>
                                <option value=''>Seleccionar departamento...</option>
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

                        <div>
                            <label className='block text-xs font-semibold text-gray-700 mb-1'>
                                Contraseña <span className='text-red-500'>*</span>
                            </label>
                            <input
                                type='password'
                                name='password'
                                required
                                value={formData.password}
                                onChange={handleChange}
                                placeholder='••••••••'
                                className='w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-800 focus:border-transparent text-sm'/>
                        </div>

                        <div>
                            <label className='block text-xs font-semibold text-gray-700 mb-1'>
                                Confirmar contraseña <span className='text-red-500'>*</span>
                            </label>
                            <input
                                type='password'
                                name='confirmPassword'
                                required
                                value={formData.confirmPassword}
                                onChange={handleChange}
                                placeholder='••••••••'
                                className='w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-800 focus:border-transparent text-sm'/>
                        </div>

                        <button
                            type='submit'
                            disabled={loading || success}
                            className='w-full bg-[#12344d] hover:bg-[#0c2436] text-white font-medium py-2.5 px-4 rounded transition text-sm flex justify-center items-center'>
                                {loading ? 'Creando cuenta...' : 'Registrarse'}
                        </button>
                    </form>
                    
                </div>
            </main>

            {/* --- FOOTER / ACCESO AGENTES --- */}
            <AuthFooter />
        </div>
    );
}