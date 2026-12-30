'use client'

import { useState, useMemo, useRef, useEffect } from "react";
import NavDashboard from '../../components/NavDashboard';
import { useTickets } from '../../../hooks/useTickets';
import { createTicket } from "../../../lib/api";

import {
    FaBold, FaItalic, FaUnderline, FaListUl, FaListOl, FaPaperclip,
    FaStrikethrough,
    FaImage,
    FaTable,
    FaCode
} from 'react-icons/fa';
import { useRouter } from "next/navigation";

export default function NuevoTicketPage() {
    const router = useRouter();
    
    // Obtenemos la lista general de usuarios
    const {
        usuarios = [],
        totalSinResolver, 
        logout 
    } = useTickets();

    const [loading, setLoading] = useState(false);

    // Estados para el autocompletar de Contacto
    const [busquedaContacto, setBusquedaContacto] = useState('');
    const [contactoSeleccionado, setContactoSeleccionado] = useState(null);
    const [mostrarSugerencias, setMostrarSugerencias] = useState(false);
    const wrapperRef = useRef(null);

    const agentesYAdmins = useMemo(() => {
        return usuarios.filter(u => u.rol === 'admin' || u.rol === 'agente');
    }, [usuarios]);

    // Filtrar usuarios según lo escrito en el input de Contacto
    const usuariosFiltrados = useMemo(() => {
        if (!busquedaContacto.trim()) return [];
        const query = busquedaContacto.toLowerCase().trim();
        return usuarios.filter(u => 
            (u.nombre && u.nombre.toLowerCase().includes(query)) ||
            (u.correo && u.correo.toLowerCase().includes(query)) ||
            (u.usuario_seccion && u.usuario_seccion.toLowerCase().includes(query))
        );
    }, [usuarios, busquedaContacto]);

    const [formData, setFormData] = useState({
        asunto: '',
        tipo: 'incidencia',
        estado: 'abierto',
        prioridad: 'media',
        grupo: 'tecnologia',
        descripcion: '',
        crearOtro: false
    });

    // Ocultar el dropdown al hacer clic fuera del componente
    useEffect(() => {
        function handleClickOutside(event) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
                setMostrarSugerencias(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    // Selección de usuario de la lista de sugerencias
    const handleSeleccionarContacto = (usuario) => {
        const nombreMostrar = usuario.nombre || usuario.correo || usuario.usuario_seccion;
        setBusquedaContacto(nombreMostrar);
        setContactoSeleccionado(usuario);
        setFormData((prev) => ({
            ...prev,
            contacto: usuario.id_usuario
        }));
        setMostrarSugerencias(false);
    };

    // Si borra el texto manualmente, resetea la selección
    const handleContactoInputChange = (e) => {
        const val = e.target.value;
        setBusquedaContacto(val);
        setMostrarSugerencias(true);
        if (!val.trim()) {
            setContactoSeleccionado(null);
            setFormData((prev) => ({ ...prev, contacto: '' }));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (loading) return;
        setLoading(true);

        try {
            const { crearOtro, ...payload } = formData;

            // Envía los datos directamente; el backend asigna 'creado_por' según el JWT/sesión
            await createTicket(payload);

            if (crearOtro) {
                setFormData((prev) => ({ 
                    ...prev, 
                    asunto: '',
                    descripcion: ''
                }));
                alert('Ticket creado con éxito.');
            } else {
                router.push('/dashboard');
            }
        } catch (error) {
            console.error('Error al crear el ticket:', error);
            alert(error.message || 'Ocurrió un error al guardar el ticket.');
        } finally {
            setLoading(false);
        }
    };
    return (
    <div className='min-h-screen bg-[#f8f9fa] flex flex-col text-slate-800 text-xs font-sans'>
    
        {/* BARRA SUPERIOR DE ACCIONES */}
        <NavDashboard totalTickets={totalSinResolver} onLogout={logout} />
        
        <div className='flex min-h-screen bg-gray-50 text-gray-800 text-sm'>

            {/* Formulario Principal */}
            <div className='flex-1 p-8 overflow-y-auto'>

                <form onSubmit={handleSubmit} className="max-w-4xl space-y-5 m-auto">
                    <h1 className='text-xl font-semibold mb-6 text-gray-900'>Nueva solicitud</h1>

                    {/* Asunto */}
                    <div>
                        <label className="block font-medium mb-1">Asunto <span className="text-red-500">*</span></label> 
                        <input
                            type="text"
                            name="asunto"
                            value={formData.asunto}
                            onChange={handleChange}
                            required
                            className="w-full p-2.5 border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-none"
                        />
                    </div>

                    {/* Tipo & Estado */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block font-medium mb-1">Tipo</label>
                            <select
                                name='tipo'
                                value={formData.tipo}
                                onChange={handleChange}
                                className="w-full p-2.5 border border-gray-300 rounded-md bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none">
                                <option value='incidencia'>Incidencia</option>
                                <option value='requerimiento'>Requerimiento</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-medium mb-1">Estado <span className="text-red-500">*</span></label>
                            <select
                                name='estado'
                                value={formData.estado} 
                                onChange={handleChange}
                                className="w-full p-2.5 border border-gray-300 rounded-md bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none">
                                <option value='abierto'>Abierto</option>
                                <option value='en_progreso'>En progreso</option>
                                <option value='resuelto'>Resuelto</option>
                                <option value='cerrado'>Cerrado</option>
                            </select>
                        </div>
                    </div>

                    {/* Prioridad & Grupo*/}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className='block mb-1 font-medium'>Prioridad <span className="text-red-500">*</span></label>
                            <select 
                                name="prioridad"
                                value={formData.prioridad || 'media'}
                                onChange={handleChange}
                                required
                                className='w-full p-2.5 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-blue-500'>
                                <option value='baja'>Baja</option>
                                <option value='media'>Media</option>
                                <option value='alta'>Alta</option>
                                <option value='urgente'>Urgente</option>
                            </select>
                        </div>
                        <div>
                            <label className='block mb-1 font-medium'>Grupo</label>
                            <select 
                                name="grupo"
                                value={formData.grupo}
                                onChange={handleChange}
                                required
                                className='w-full border p-2.5 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-blue-500'>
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
                    </div>

                    {/* Descripción con Editor Rich Text Básico */}
                    <div>
                        <label className="block font-medium mb-1">Descripción <span className="text-red-500">*</span></label>
                        <div className="border border-gray-300 rounded-md overflow-hidden bg-white">
                            <textarea
                                name="descripcion"
                                rows={6}
                                value={formData.descripcion}
                                onChange={handleChange}
                                required
                                className="w-full p-3 focus:outline-none resize-y">
                            </textarea>
                            <div className="flex items-center gap-3 px-3 py-2 bg-gray-50 border-t border-gray-200 text-gray-500 text-xs">
                                <button type="button" className="hover:text-black"><FaBold /></button>
                                <button type="button" className="hover:text-black"><FaItalic /></button>
                                <button type="button" className="hover:text-black"><FaUnderline /></button>
                                <button type="button" className="hover:text-black"><FaStrikethrough /></button>
                                <span className="text-gray-300">|</span>
                                <button type="button" className="hover:text-black"><FaListUl /></button>
                                <button type="button" className="hover:text-black"><FaListOl /></button>
                                <span className="text-gray-300">|</span>
                                <button type="button" className="hover:text-black"><FaPaperclip /></button>
                                <button type="button" className="hover:text-black"><FaImage /></button>
                                <button type="button" className="hover:text-black"><FaTable /></button>
                                <button type="button" className="hover:text-black"><FaCode /></button>
                            </div>
                        </div>
                    </div>

                    {/* Acciones del formulario */}
                    <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                        <label className="flex items-center space-x-2 text-xs font-medium cursor-pointer">
                        <input
                            type="checkbox"
                            name="crearOtro"
                            checked={formData.crearOtro}
                            onChange={handleChange}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                            <span>Crear otro</span>
                        </label>


                        <div className="space-x-3">
                            <button
                                type="button"
                                onClick={() => router.back()}
                                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 bg-white hover:bg-gray-50 text-xs font-medium"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={loading}
                                className="px-5 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-xs font-medium disabled:opacity-50"
                            >
                                {loading ? 'Creando...' : 'Crear'}
                            </button>
                        </div>
                    </div>
                </form>
            </div>

            {/* Sidebar Derecho - Información Auxiliar */}
            <aside className="w-80 border-l border-gray-200 bg-white p-4 hidden lg:block space-y-6">
                <div>
                    <h3 className="font-semibold text-gray-700 text-xs uppercase tracking-wider mb-2">Plantillas de tickets</h3>
                    <p className="text-xs text-gray-500 mb-2">
                        Use plantillas para completar su formulario de ticket con un solo clic.{' '}
                        <button className="text-blue-600 hover:underline">Crear nuevo</button>
                    </p>
                </div>

                <hr className="border-gray-100" />

                <div>
                    <h3 className="font-semibold text-gray-700 text-xs uppercase tracking-wider mb-2">Información de contacto</h3>
                    <div className="text-center py-6 text-gray-400">
                        <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-2 text-gray-300 text-xl font-bold">
                            ?
                        </div>
                        <p className="font-medium text-xs text-gray-600">Seleccionar un contacto</p>
                        <p className="mt-1 text-xs text-gray-400">Sus datos y conversaciones recientes aparecerán aquí</p>
                    </div>
                </div>

                <hr className="border-gray-100" />

                <div>
                    <h3 className="font-semibold text-gray-700 text-xs uppercase tracking-wider mb-2">Cronología reciente</h3>
                    <p className="text-xs text-gray-400">No hay conversaciones. Todo está bastante tranquilo.</p>
                </div>
            </aside>
        </div>
    </div>
    );
}