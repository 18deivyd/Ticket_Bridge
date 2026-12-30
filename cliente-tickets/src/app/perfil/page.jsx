'use client';

import React, { useState, useEffect, useCallback } from 'react';
// 1. IMPORTAR EYE Y EYEOFF
import { User, Lock, Mail, Shield, Building, UserCheck, CheckCircle, AlertCircle, Save, Eye, EyeOff, Trash2 } from 'lucide-react';
import { getPerfil, updatePerfil, getUsuarios, deleteUsuario } from '../../lib/api';
import { useTickets } from '../../hooks/useTickets';
import NavDashboard from '../components/NavDashboard';
import TicketSidebar from '../components/Sidebar';
import Sidebar from '../components/Sidebar';
import { act } from 'react';

export default function PerfilConfigPage() {
    const {filtroVista, setFiltroVista, totalSinResolver ,logout} = useTickets();

    const [usuariosLista, setUsuariosLista] = useState([]);
    const [targetUserId, setTargetUserId] = useState('');
    const [usuarioLogeado, setUsuarioLogeado] = useState(null);

    // 2. ESTADO PARA ALTERNAR VISIBILIDAD DE CONTRASEÑA
    const [mostrarClave, setMostrarClave] = useState(false);

    const [formData, setFormData] = useState({
        usuario_seccion: '',
        clave: '',
        nombre: '',
        correo: '',
        rol: 'agente',
        grupo: 'tecnologia',
        is_active: true
    });

    const [loading, setLoading] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [notificacion, setNotificacion] = useState({ tipo: '', texto: '' });

    const handleEliminarUsuario = async () => {
        if (!targetUserId) return;

        const usuarioAEliminar = usuariosLista.find(u => String(u.id_usuario) === String(targetUserId));
        const nombreConfirmacion = usuarioAEliminar ? usuarioAEliminar.nombre : 'este usuario'; 

        const confirmado = window.confirm(`¿Estas seguro de que deseas eliminar permanentemente a "${nombreConfirmacion}"? Esta acción no se puede deshacer.`);

        if (!confirmado) return;

        setGuardando(true)
        setNotificacion({ tipo: '', texto: '' });

        try {
            await deleteUsuario(targetUserId);

            setUsuariosLista(prev => prev.filter(u => String(u.id_usuario) !== String(targetUserId)));

            setTargetUserId('');
            const actual = await getPerfil();
            setFormData({
                usuario_seccion: actual.usuario_seccion || '',
                clave: '',
                nombre: actual.nombre || '',
                correo: actual.correo || '',
                rol: actual.rol || 'agente',
                grupo: actual.grupo || 'tecnologia',
                is_active: actual.is_active ?? true,
            });
            setNotificacion({ tipo: 'exito', texto: 'Usuario eliminado con exito.'});
        } catch (err) {
            setNotificacion({ tipo: 'error', texto: err.message || 'Error al eliminar al usuario.'});
        } finally{
            setGuardando(false);
        }
    };

    // Cargar datos iniciales
    useEffect(() => {
        const initData = async () => {
            try {
                const actual = await getPerfil();
                setUsuarioLogeado(actual);
                setFormData({
                    usuario_seccion: actual.usuario_seccion || '',
                    clave: '',
                    nombre: actual.nombre || '',
                    correo: actual.correo || '',
                    rol: actual.rol || 'agente',
                    grupo: actual.grupo || 'tecnologia',
                    is_active: actual.is_active ?? true
                });

                // Cargar lista de usuarios si es admin o superuser
                if (actual.rol === 'admin' || actual.rol === 'superuser' || actual.is_superuser) {
                    const todos = await getUsuarios();
                    // Admin ve solo su grupo, Superuser ve todos
                    const filtrados = (actual.rol === 'superuser' || actual.is_superuser || actual.rol === 'admin')
                        ? todos
                        : todos.filter(u => u.grupo === actual.grupo);
                    setUsuariosLista(filtrados);
                }
            } catch (err) {
                setNotificacion({ tipo: 'error', texto: err.message });
            } finally {
                setLoading(false);
            }
        };

        initData();
    }, []);

    const handleSelectUsuario = async (e) => {
        const selectId = e.target.value;
        setTargetUserId(selectId);
        setLoading(true);
        setNotificacion({ tipo: '', texto: '' });
        
        try{
            const data = await getPerfil(selectId || null);
            setFormData({
                usuario_seccion: data.usuario_seccion || '',
                clave: '',
                nombre: data.nombre || '',
                correo: data.correo || '',
                rol: data.rol || 'agente',
                grupo: data.grupo || 'tecnologia',
                is_active: data.is_active ?? true
            });
        } catch (err) {
            setNotificacion({ tipo: 'error', texto: err.message });
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setGuardando(true);
        setNotificacion({ tipo: '', texto: '' });

        const payload = { ...formData };
        if (!payload.clave) delete payload.clave;

        try {
            await updatePerfil(targetUserId || null, payload);
            setNotificacion({ tipo: 'exito', texto: 'Perfil actualizado correctamente.' });
            setFormData(prev => ({ ...prev, clave: '' }));
        } catch (err) {
            setNotificacion({ tipo: 'error', texto: err.message });
        } finally {
            setGuardando(false);
        }
    };

    const esSuperuser = usuarioLogeado?.rol === 'superuser' || usuarioLogeado?.is_superuser;
    const esAdmin = usuarioLogeado?.rol === 'admin';

    if (loading) {
        return <div className="p-8 text-center text-xs text-slate-500">Cargando datos del perfil...</div>;
    }

    return (
        <div className="flex-1 bg-slate-50 min-h-screen p-6">

            {/* 1. ENCABEZADO SUPERIOR */}
            <NavDashboard totalTickets={totalSinResolver} onLogout={logout} />

            {/* 2. CONTENEDOR PRINCIPAL */}
            <div className='flex-1 flex overflow-hidden'>

                {/* --- COLUMNA 1: MENÚ LATERAL --- */}
                <Sidebar filtroVista={filtroVista} setFiltroVista={setFiltroVista}/>
            

                <main className='flex-1 bg-[#f8f9fa] p-4 overflow-y-auto'>
                    <div className="flex-1 bg-slate-50 min-h-screen p-6">
                        <div className='max-w-6xl mx-auto space-y-6'>
                            <div className='bg-white p-5 rounded-lg border-gray-200 border shadow-sm flex items-center justify-between p-10'>
                                <div>
                                    <h1 className='text-base font-bold text-slate-800'>Configuración de Perfil</h1>
                                    <p className='text-xs text-slate-500'>Administra los parámetros de tu cuenta y permisos de usuarios</p>
                                </div>

                                {/* Selector de Usuario para Admin / Superuser */}
                                {(esSuperuser || esAdmin) &&(
                                    <div className='flex items-center gap-2'>
                                        <label className='text-xs font-semibold text-slate-600'>Editar Usuario:</label>
                                        <select
                                            value={targetUserId}
                                            onChange={handleSelectUsuario}
                                            className='bg-slate-50 border border-gray-300 rounded px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500'>
                                                <option value=''>Mi cuenta ({usuarioLogeado?.nombre})</option>
                                                {usuariosLista
                                                    .filter(u => u.id_usuario !== usuarioLogeado?.id_usuario)
                                                    .map(u => (
                                                        <option key={u.id_usuario} value={u.id_usuario}>
                                                            {u.nombre} ({u.usuario_seccion || u.correo})
                                                        </option>
                                                    ))
                                                }
                                        </select>
                                    </div>
                                )}
                            </div>

                            {/* Notificación */}
                            {notificacion.texto && (
                                <div className={`p-3 rounded-md text-xs flex items-center gap-2 ${
                                    notificacion.tipo === 'exito' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'
                                }`}>
                                    {notificacion.tipo === 'exito' ? <CheckCircle className='w-4 h-4 shrink-0' /> : <AlertCircle className='w-4 h-4 shrink-0' />}
                                    <span>{notificacion.texto}</span>
                                </div>
                            )}

                            {/* Formulario */}
                            <form onSubmit={handleSubmit} className='bg-white p-6 rounded-lg border border-gray-200 shadow-sm space-y-6'>
                                <div className='text-xs font-semibold text-slate-500 uppercase tracking-wider pb-2 border-b border-gray-100'>
                                    Información del Usuario
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-slate-700 mb-1">Nombre Completo</label>
                                        <div className="relative">
                                            <User className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                                            <input 
                                                type='text'
                                                name='nombre'
                                                value={formData.nombre}
                                                onChange={handleChange}
                                                required
                                                className='w-full bg-slate-50 border border-gray-200 rounded pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500'/>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-slate-700 mb-1">Usuario</label>
                                        <div className="relative">
                                            <UserCheck className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                                            <input 
                                                type='text'
                                                name='usuario_seccion'
                                                value={formData.usuario_seccion}
                                                onChange={handleChange}
                                                required
                                                className='w-full bg-slate-50 border border-gray-200 rounded pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500'/>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-slate-700 mb-1">Correo Electrónico</label>
                                        <div className="relative">
                                            <Mail className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                                            <input 
                                                type='email'
                                                name='correo'
                                                value={formData.correo}
                                                onChange={handleChange}
                                                className='w-full bg-slate-50 border border-gray-200 rounded pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500'/>
                                        </div>
                                    </div>

                                    {/* 3. CAMPO DE CONTRASEÑA MODIFICADO */}
                                    <div>
                                        <label className="block text-xs font-medium text-slate-700 mb-1">Nueva Contraseña (Opcional)</label>
                                        <div className="relative flex items-center">
                                            <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 pointer-events-none" />
                                            <input 
                                                type={mostrarClave ? 'text' : 'password'}
                                                name='clave'
                                                value={formData.clave}
                                                onChange={handleChange}
                                                placeholder=""
                                                autoComplete='new-password'
                                                className='w-full bg-slate-50 border border-gray-200 rounded pl-8 pr-9 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500'
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setMostrarClave(!mostrarClave)}
                                                className="absolute right-2.5 text-slate-400 hover:text-slate-600 focus:outline-none"
                                            >
                                                {mostrarClave ? (
                                                    <EyeOff className="w-4 h-4" />
                                                ) : (
                                                    <Eye className="w-4 h-4" />
                                                )}
                                            </button>
                                        </div>
                                        <p className="text-[10px] text-slate-400 mt-1">
                                            Deja este campo en blanco si no deseas modificar la contraseña actual.
                                        </p>
                                    </div>
                                </div>

                                {esSuperuser && (
                                    <>
                                        <div className='text-xs font-semibold text-slate-500 uppercase tracking-wider pt-4 border-b border-gray-100'>
                                            Ajustes de Superusuario
                                        </div>

                                        <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                                            <div>
                                                <label className="block text-xs font-medium text-slate-700 mb-1">Rol de Cuenta</label>
                                                <div className="relative">
                                                    <Shield className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                                                    <select 
                                                        name='rol'
                                                        value={formData.rol}
                                                        onChange={handleChange}
                                                        className='w-full bg-slate-50 border border-gray-200 rounded pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500'>
                                                        <option value='agente'>Agente</option>
                                                        <option value='admin'>Administrador</option>
                                                        <option value='superuser'>SuperUsuario</option>
                                                        <option value='cliente'>Cliente</option>
                                                    </select>
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-medium text-slate-700 mb-1">Grupo Asignado</label>
                                                <div className="relative">
                                                    <Shield className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                                                    <select 
                                                        name='grupo'
                                                        value={formData.grupo}
                                                        onChange={handleChange}
                                                        className='w-full bg-slate-50 border border-gray-200 rounded pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500'>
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
                                            </div>

                                            <div className='md:col-span-2 flex items-center gap-2 pt-2'>
                                                <input
                                                    type='checkbox'
                                                    id='is_active'
                                                    name='is_active'
                                                    checked={formData.is_active}
                                                    onChange={handleChange}
                                                    className='w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500'
                                                />
                                                <label htmlFor='is_active' className='text-xs font-medium text-slate-700'>
                                                    Estado Activo (Permite iniciar sesión en el sistema)
                                                </label>
                                            </div>
                                        </div>
                                    </>
                                )}

                                <div className='flex justify-between items-center pt-4 border-t border-gray-100'>
                                    {/* Botón de eliminar solo visible para superusuario */}
                                    {esSuperuser && targetUserId && targetUserId !== String(usuarioLogeado?.id_usuario) ? (
                                        <button
                                            type='button'
                                            onClick={handleEliminarUsuario}
                                            disabled={guardando}
                                            className='flex items-center gap-2 px-3 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded transition-colors shadow-sm disabled:opacity-50'>
                                                <Trash2 className='w-3.5 h-3.5'/>
                                                Eliminar Usuario
                                            </button>
                                    ):(
                                        <div></div>
                                    )}
                                    <button
                                        type='submit'
                                        disabled={guardando}
                                        className='flex items-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded transition-colors shadow-sm disabled:opacity-50'>
                                        <Save className='w-3.5 h-3.5'/>
                                        {guardando ? 'Guardando...' : 'Guardar Cambios'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}