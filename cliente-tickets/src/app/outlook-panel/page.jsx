'use client';
import { useCallback, useEffect, useState } from "react";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const APP_BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export default function OutlookPanel() {
    const [userEmail, setUserEmail] = useState("");
    const [emailData, setEmailData] = useState(null);
    const [isRegistered, setIsRegistered] = useState(false);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState("crear"); // "crear" | "dashboard" | "analitica"
    const [userTickets, setUserTickets] = useState([]);
    const [analytics, setAnalytics] = useState(null);

    const fetchDashboardData = useCallback(async (email) => {
        try {
            const resTickets = await fetch(`${API_BASE_URL}/api/v1/tickets/my-tickets/?email=${encodeURIComponent(email)}`);
            const dataTickets = await resTickets.json();
            setUserTickets(dataTickets);

            // Cargar analítica personal
            const resAnalytics = await fetch(`${API_BASE_URL}/api/v1/tickets/my-analytics/?email=${encodeURIComponent(email)}`);
            const dataAnalytics = await resAnalytics.json();
            setAnalytics(dataAnalytics);
        } catch (error) {
            console.error("Error al obtener datos del dashboard:", error);
        }
    }, []);

    const verificarUsuarioYCargarDatos = useCallback(async (email) => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/v1/outlook/user-check/?email=${encodeURIComponent(email)}`);
            if (res.ok) {
                const data = await res.json();
                setIsRegistered(data.is_registered);
                
                if (data.is_registered) {
                    // Cargar tickets del usuario y métricas
                    fetchDashboardData(email);
                }
            }
        } catch (error) {
            console.error("Error al validar usuario:", error);
        } finally {
            setLoading(false);
        }
    }, [fetchDashboardData]);

    useEffect(() => {
        const script = document.createElement('script');
        script.src = "https://appsforoffice.microsoft.com/lib/1/hosted/office.js";
        script.async = true;
        script.onload = () => {
            Office.onReady((info) => {
                if (info.host === Office.HostType.Outlook) {
                    const currentUserEmail = Office.context.mailbox.userProfile.emailAddress;
                    const item = Office.context.mailbox.item;

                    setUserEmail(currentUserEmail);
                    if (item) {
                        setEmailData({
                            asunto: item.subject,
                            de: item.from ? item.from.emailAddress : "",
                            messageId: item.itemId
                        });
                    }
                    verificarUsuarioYCargarDatos(currentUserEmail);
                }
            });
        };
        document.head.appendChild(script);
    }, [verificarUsuarioYCargarDatos]);

    const handleCrearTicket = async () => {
        try {
            const payload = {
                asunto: emailData.asunto,
                remitente: emailData.de,
                creado_por: userEmail,
                message_id: emailData.messageId
            };
            const res = await fetch(`${API_BASE_URL}/api/v1/tickets/create/`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                alert("Ticket creado con éxito");
            }
        } catch (err){
            console.error("Error creando ticket:", err);
        }
    };

    if (loading) return <div style={{ padding: 15 }}>Cargando datos de Outlook...</div>

    return (
        <div style={{ padding: 15, fontFamily: 'sans-serif', fontSize: 13 }}>
            {/* Header y Link Externo */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
                <h3 style={{ margin: 0 }}>Gestión de Tickets</h3>
                <a 
                    href={`${APP_BASE_URL}/login`} 
                    target="_blank" 
                    rel="noreferrer"
                    style={{ fontSize: 11, color: '#0078d4', fontWeight: 'bold' }}
                >
                    Abrir Sistema ↗
                </a>
            </div>

            {/* Menú de Navegación del Taskpane */}
            <div style={{ display: 'flex', gap: 5, marginBottom: 15, borderBottom: '1px solid #ccc', paddingBottom: 5 }}>
                <button onClick={() => setActiveTab("crear")} style={{ fontWeight: activeTab === "crear" ? "bold" : "normal" }}>Crear</button>
                {isRegistered && (
                    <>
                        <button onClick={() => setActiveTab("dashboard")} style={{ fontWeight: activeTab === "dashboard" ? "bold" : "normal" }}>Mis Tickets</button>
                        <button onClick={() => setActiveTab("analitica")} style={{ fontWeight: activeTab === "analitica" ? "bold" : "normal" }}>Analítica</button>
                    </>
                )}
            </div>

            {/* TAB 1: CREAR TICKET */}
            {activeTab === "crear" && (
                <div>
                    <h4>Convertir Correo</h4>
                    {emailData ? (
                        <div>
                            <p><strong>De:</strong> {emailData.de}</p>
                            <p><strong>Asunto:</strong> {emailData.asunto}</p>
                            <button onClick={handleCrearTicket} style={{ width: '100%', padding: '8px', background: '#0078d4', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer' }}>
                                Crear Ticket
                            </button>
                        </div>
                    ) : (
                        <p>Selecciona un correo para convertirlo en ticket.</p>
                    )}
                </div>
            )}

            {/* TAB 2: DASHBOARD DE TICKETS */}
            {activeTab === "dashboard" && isRegistered && (
                <div>
                    <h4>Mis Tickets ({userTickets.length})</h4>
                    <ul style={{ listStyle: 'none', padding: 0 }}>
                        {userTickets.map(ticket => (
                            <li key={ticket.id} style={{ borderBottom: '1px solid #eee', padding: '8px 0' }}>
                                <strong>#{ticket.id} - {ticket.asunto}</strong>
                                <br />
                                <small>Estado: {ticket.estado} | Rol: {ticket.rol_relacion}</small>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {/* TAB 3: ANALÍTICA */}
            {activeTab === "analitica" && isRegistered && (
                <div>
                    <h4>Métricas</h4>
                    {analytics ? (
                        <div>
                            <p><strong>Tickets Asignados:</strong> {analytics.asignados}</p>
                            <p><strong>Resueltos:</strong> {analytics.resueltos}</p>
                            <p><strong>Pendientes:</strong> {analytics.pendientes}</p>
                        </div>
                    ) : (
                        <p>Cargando analítica...</p>
                    )}
                </div>
            )}
            {!isRegistered && activeTab !== 'crear' && (
                <p style={{ color: 'red' }}>Su cuenta ({userEmail}) no está registrada en el sistema de tickets.</p>
            )}
        </div>
    );
}