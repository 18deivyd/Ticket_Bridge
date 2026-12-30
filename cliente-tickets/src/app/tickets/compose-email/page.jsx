'use client'

import { useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import NavDashboard from '../../components/NavDashboard';
import { useTickets } from '../../../hooks/useTickets';
import { createTicket, createUser } from '../../../lib/api';

import { 
    FaBold, FaItalic, FaUnderline, FaListUl, FaListOl, FaPaperclip, FaStrikethrough, FaImage, FaTable, FaCode 
} from 'react-icons/fa';

export default function RedactarCorreoPage() {
    const router = useRouter();

    const { usuarios = [], totalSinResolver, logout, idUsuarioLogeado } = useTickets();

    const [loading, setLoading] = useState(false);
    const [mostrarCc, setMostrarCc] = useState(false);
    const [mostrarBcc, setMostrarBcc] = useState(false);

    // Estados para el autocompletar de "Para" (Contacto)
    const [busquedaContacto, setBusquedaContacto] = useState('');
    const [contactoSeleccionado, setContactoSeleccionado] = useState(null);
    const [mostrarSugerencias, setMostrarSugerencias] = useState(false);
    const wrapperRef = useRef(null);

    const agentesYAdmins = useMemo(() => {
        return usuarios.filter(u => u.rol === 'admin' || u.rol === 'agente');
    }, [usuarios]);

    // Filtrar usuarios con correo válido según lo que escriba el usuario
    const usuariosFiltrados = useMemo(() => {
        if (!busquedaContacto.trim()) return [];
        const query = busquedaContacto.toLowerCase().trim();
        return usuarios
            .filter(u => u.correo !== '' && u.correo !== null)
            .filter(u => 
                (u.nombre && u.nombre.toLowerCase().includes(query)) ||
                (u.correo && u.correo.toLowerCase().includes(query)) ||
                (u.usuario_seccion && u.usuario_seccion.toLowerCase().includes(query))
            );
    }, [usuarios, busquedaContacto]);

    const [formData, setFormData] = useState({
        de: 'Soporte',
        contacto: '',
        cc: '',
        bcc: '',
        asunto: '',
        descripcion: '',
        prioridad: 'media',
        estado: 'abierto',
        tipo: 'incidencia',
        grupo: 'tecnologia',
        asignado_a: '',
        colaborador: '',
        enviarOtro: false
    });

    const usuarioLogeado = useMemo(() => {
        const idActual = idUsuarioLogeado || (typeof window !== 'undefined' ? localStorage.getItem('id_usuario') : null);
        if (!idActual || usuarios.length === 0) return null;

        return usuarios.find(u => {
            const idUsuarioBD = u.id_usuario ?? u.id;
            return String(idUsuarioBD) === String(idActual).trim();
        });
    }, [usuarios, idUsuarioLogeado]);

    useEffect(() => {
        if (usuarioLogeado) {
            setFormData(prev => ({ 
                ...prev, 
                de: usuarioLogeado.id_usuario || usuarioLogeado.id
            }));
        }
    }, [usuarioLogeado]);

    // Cerrar lista flotante al hacer clic fuera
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

    // Selección de destinatario desde la lista
    const handleSeleccionarContacto = (usuario) => {
        const textoMostrar = usuario.nombre 
            ? `${usuario.nombre} <${usuario.correo}>` 
            : usuario.correo;
            
        setBusquedaContacto(textoMostrar);
        setContactoSeleccionado(usuario);
        setFormData((prev) => ({
            ...prev,
            contacto: usuario.id_usuario
        }));
        setMostrarSugerencias(false);
    };

    const handleContactoInputChange = (e) => {
        const val = e.target.value;
        setBusquedaContacto(val);
        setMostrarSugerencias(true);
    
        setContactoSeleccionado(null);
        setFormData((prev) => ({ ...prev, contacto: '' }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (loading) return;
        setLoading(true);

        try {
            let emailLimpio = busquedaContacto.trim();
            const matchEmail = emailLimpio.match(/<([^>]+)>/);
            if (matchEmail) {
                emailLimpio = matchEmail[1].trim();
            }

            const regexEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!regexEmail.test(emailLimpio)) {
                alert('Por favor, ingresa una dirección de correo electrónico válida para el destinatario.');
                setLoading(false);
                return;
            }

            let idContactoFinal = formData.contacto;
            if (!idContactoFinal) {
                const usuarioExistente = usuarios.find(
                    u => u.correo && u.correo.toLowerCase() === emailLimpio.toLowerCase()
                );

                if (usuarioExistente) {
                    idContactoFinal = usuarioExistente.id_usuario ?? usuarioExistente.id;
                }
            }           

            const { enviarOtro, de, cc, bcc, ...restoFormData } = formData;
            const idCreadoPor = de || usuarioLogeado?.id_usuario || usuarioLogeado?.id || (typeof window !== 'undefined' ? localStorage.getItem('id_usuario') : null);

                // 3. Construir el payload con tipos de datos parseados
            const payload = {
                asunto: restoFormData.asunto,
                descripcion: restoFormData.descripcion,
                prioridad: restoFormData.prioridad,
                estado: restoFormData.estado,
                tipo: restoFormData.tipo || 'incidencia',
                para: emailLimpio,
                contacto: idContactoFinal ? parseInt(idContactoFinal, 10) : null,
                creado_por: idCreadoPor ? parseInt(idCreadoPor, 10) : null,
                asignado_a: formData.asignado_a ? parseInt(formData.asignado_a, 10) : null,
                ...(formData.colaborador && { colaborador: parseInt(formData.colaborador, 10) }),
                ...(formData.grupo && { grupo: formData.grupo })
            };

            await createTicket(payload);

            if (enviarOtro) {
                setFormData((prev) => ({
                    ...prev,
                    asunto: '',
                    descripcion: '',
                    cc: '',
                    bcc: ''
                }));
                setBusquedaContacto('');
                setContactoSeleccionado(null);
                alert('Correo enviado exitosamente.');
            } else {
                router.push('/dashboard');
            }
        } catch (error) {
            console.error('Error al enviar el correo:', error);
            alert(error.message || 'Ocurrió un error al enviar el correo.');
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
                    <form onSubmit={handleSubmit} className='max-w-4xl space-y-5 m-auto'>
                        <h1 className='text-xl font-semibold mb-2 text-gray-900'>Enviar un correo electrónico</h1>
                        <p className='text-xs text-gray-500 mb-6'>
                            Cuando presiones enviar, el contacto recibirá un correo electrónico que se asociará a un ticket.
                        </p>

                        {/* Campo DE */}
                        <div>
                            <label className='block font-medium mb-1 text-xs'>De</label>
                            <select
                                name='de'
                                value={formData.de}
                                onChange={handleChange}
                                className='w-full p-2.5 border border-gray-300 rounded-md bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none text-xs'>
                                {usuarioLogeado ? (
                                    <option value={usuarioLogeado.id_usuario || usuarioLogeado.id}>
                                        {usuarioLogeado.usuario_seccion || usuarioLogeado.nombre || 'Usuario actual'}
                                        {usuarioLogeado.correo ? ` <${usuarioLogeado.correo}>` : ''}
                                    </option>
                                ) : (
                                    <option value=''>
                                        {usuarios.length === 0 ? 'Cargando usuario...' : 'Usuario no encontrado'}
                                    </option>
                                )}
                            </select>
                        </div>

                        {/* Campo PARA con Autocompletado */}
                        <div className="relative" ref={wrapperRef}>
                            <label className='block font-medium mb-1 text-xs'>Para <span className='text-red-500'>*</span></label>
                            <input
                                type="text"
                                value={busquedaContacto}
                                onChange={handleContactoInputChange}
                                onFocus={() => setMostrarSugerencias(true)}
                                placeholder="Escribe el nombre o correo del destinatario..."
                                autoComplete="off"
                                required
                                className="w-full p-2.5 border border-gray-300 rounded-md bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none text-xs"
                            />

                            {/* Opciones Cc / Bcc */}
                            <div className='flex justify-end gap-3 mt-1 text-xs text-blue-600'>
                                {!mostrarCc && (
                                    <button type='button' onClick={() => setMostrarCc(true)} className='hover:underline'>
                                        Agregar Cc
                                    </button>
                                )}
                                {!mostrarBcc && (
                                    <button type='button' onClick={() => setMostrarBcc(true)} className='hover:underline'>
                                        Añadir Bcc
                                    </button>
                                )}
                            </div>

                            {/* Menú Desplegable de Sugerencias */}
                            {mostrarSugerencias && usuariosFiltrados.length > 0 && (
                                <ul className="absolute z-20 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-md shadow-lg max-h-56 overflow-y-auto text-xs">
                                    {usuariosFiltrados.map((u) => (
                                        <li
                                            key={u.id_usuario}
                                            onClick={() => handleSeleccionarContacto(u)}
                                            className="px-4 py-2 hover:bg-blue-50 cursor-pointer flex justify-between items-center border-b border-gray-100 last:border-0"
                                        >
                                            <div>
                                                <p className="font-semibold text-gray-800">{u.nombre || 'Sin nombre'}</p>
                                                <p className="text-gray-500 text-[11px]">{u.correo}</p>
                                            </div>
                                            <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded capitalize">
                                                {u.rol || 'Cliente'}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>

                        {/* Campos Opcionales: Cc y Bcc */}
                        {mostrarCc && (
                            <div>
                                <label className='block font-medium mb-1'>Cc</label>
                                <select
                                    name='cc'
                                    value={formData.cc}
                                    onChange={handleChange}
                                    className='w-full p-2.5 border border-gray-300 rounded-md bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none text-xs'>
                                    <option value=''>Seleccionar destinatario...</option>
                                    {usuarios
                                        .filter(e => e.correo !== '' && e.correo !== null)
                                        .map(e => (
                                            <option 
                                                key={e.id_usuario}
                                                value={e.id_usuario}>
                                                {e.nombre ? `"${e.nombre}" <${e.correo}>` : e.correo}
                                            </option>
                                        ))}
                                </select>
                            </div>
                        )}

                        {mostrarBcc && (
                            <div>
                                <label className='block font-medium mb-1'>Bcc</label>
                                <select
                                    name='bcc'
                                    value={formData.bcc}
                                    onChange={handleChange}
                                    className='w-full p-2.5 border border-gray-300 rounded-md bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none text-xs'>
                                    <option value=''>Seleccionar destinatario...</option>
                                    {usuarios
                                        .filter(e => e.correo !== '' && e.correo !== null)
                                        .map(e => (
                                            <option
                                                key={e.id_usuario}
                                                value={e.id_usuario}>
                                                {e.nombre ? `"${e.nombre}" <${e.correo}>` : e.correo}
                                            </option>
                                        ))}
                                </select>
                            </div>
                        )}

                        {/* Asunto */}
                        <div>
                            <label className='block font-medium mb-1'>Asunto <span className='text-red-500'>*</span></label>
                            <input
                                type='text'
                                name='asunto'
                                value={formData.asunto}
                                onChange={handleChange}
                                required
                                className='w-full p-2.5 border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-none text-xs'>
                            </input>
                        </div>

                        {/* Descripción / Editor Rich Text */}
                        <div>
                            <label className='block font-medium mb-1'>Descripción <span className='text-red-500'>*</span></label>
                            <div className='border border-gray-300 rounded-md overflow-hidden bg-white'>
                                <textarea 
                                    name='descripcion'
                                    rows={7}
                                    value={formData.descripcion}
                                    onChange={handleChange}
                                    required
                                    className='w-full p-3 focus:outline-none resize-y text-xs'>
                                </textarea>
                                <div className='flex items-center gap-3 px-3 py-2 bg-gray-50 border-t border-gray-200 text-gray-500 text-xs'>
                                    <button type='button' className='hover:text-black'><FaBold /></button>
                                    <button type='button' className='hover:text-black'><FaItalic /></button>
                                    <button type='button' className='hover:text-black'><FaUnderline /></button>
                                    <button type='button' className='hover:text-black'><FaStrikethrough /></button>
                                    <span className='text-gray-300'>|</span>
                                    <button type='button' className='hover:text-black'><FaListUl /></button>
                                    <button type='button' className='hover:text-black'><FaListOl /></button>
                                    <span className='text-gray-300'>|</span>
                                    <button type='button' className='hover:text-black'><FaPaperclip /></button>
                                    <button type='button' className='hover:text-black'><FaImage /></button>
                                    <button type='button' className='hover:text-black'><FaTable /></button>
                                    <button type='button' className='hover:text-black'><FaCode /></button>
                                </div>
                            </div>
                        </div>

                        {/* Prioridad & Estado */}
                        <div className='grid grid-cols-2 md:grip-cols-2 gap-4'>
                            <div>
                                <label className='block mb-1 font-medium'>Prioridad <span className='text-red-500'>*</span></label>
                                <select 
                                    name='prioridad'
                                    value={formData.prioridad}
                                    onChange={handleChange}
                                    required
                                    className='w-full p-2.5 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs'>
                                        <option value='baja'>Baja</option>
                                        <option value='media'>Media</option>
                                        <option value='alta'>Alta</option>
                                        <option value='urgente'>Urgente</option>
                                </select>
                            </div>
                            <div>
                                <label className='block mb-1 font-medium'>Estado</label>
                                <select 
                                    name='estado'
                                    value={formData.estado}
                                    onChange={handleChange}
                                    className='w-full p-2.5 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs'>
                                        <option value='abierto'>Abierto</option>
                                        <option value='en_progreso'>En progreso</option>
                                        <option value='resuelto'>Resuelto</option>
                                        <option value='cerrado'>Cerrado</option>
                                </select>
                            </div>
                        </div>

                        {/* Grupo & Agente */}
                        <div className='grid grid-cols-2 md:grip-cols-2 gap-4'>
                            <div>
                                <label className='block mb-1 font-medium'>Grupo</label>
                                <select 
                                    name='grupo'
                                    value={formData.grupo}
                                    onChange={handleChange}
                                    className='w-full p-2.5 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs'>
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
                            <div>
                                <label className='block mb-1 font-medium'>Agente</label>
                                <select 
                                    name="asignado_a"       
                                    value={formData.asignado_a}
                                    onChange={handleChange}
                                    className='w-full border border-gray-300 rounded p-2.5 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs'>
                                    <option value=''>Sin asignar</option>
                                    {agentesYAdmins.map(u => (
                                        <option key={u.id_usuario} value={u.id_usuario}>
                                            {u.nombre || u.email || u.usuario_seccion}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Acciones del formulario */}
                        <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                            <label className="flex items-center space-x-2 text-xs font-medium cursor-pointer">
                                <input
                                    type="checkbox"
                                    name="enviarOtro"
                                    checked={formData.enviarOtro}
                                    onChange={handleChange}
                                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                />
                                <span>Enviar otro</span>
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
                                    {loading ? 'Enviando...' : 'Enviar'}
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
                        <h3 className="font-semibold text-gray-700 text-xs uppercase tracking-wider mb-2">Escala de tiempo</h3>
                        <p className="text-xs text-gray-400">No hay conversaciones. Todo está bastante tranquilo.</p>
                    </div>
                </aside>
            </div>
        </div>
    );
}