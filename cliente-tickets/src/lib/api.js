const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
const API_URL = `${API_BASE_URL}/api`;

const getAuthHeaders = () => {
    if (typeof window === 'undefined') return {'Content-Type': 'application/json'};
    const token = localStorage.getItem('token') || localStorage.getItem('access_token');
    const imapPass = localStorage.getItem('imap_pass') || '';

    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'X-IMAP-Password': imapPass
    };
};

export async function getUsuarios() {
    const response = await fetch(`${API_URL}/usuarios/`, { headers: getAuthHeaders() });
    if (!response.ok) return [];
    return await response.json();
}

// Sincronización en segundo plano
export async function triggerImapSync() {
    if (typeof window === 'undefined') return null;
    const token = localStorage.getItem('token') || localStorage.getItem('access_token');
    if(!token) return null;

    try {
        const response = await fetch(`${API_URL}/user-sync-imap/`, {
            method: 'POST',
            headers: getAuthHeaders()
        });
        if(!response.ok) return null;
        return await response.json();
    } catch (e) {
        console.error('Error en sincronización background:', e);
        return null;
    }
}

export async function getTicketsPaginados(page = 1) {
    const response = await fetch(`${API_URL}/user-tickets/?page=${page}`, {
        method: 'GET',
        headers: getAuthHeaders()
    });
    if (!response.ok) throw new Error('Error al obtener los tickets.');
    return await response.json();
}

export async function syncAndGetTickets() {
    const response = await fetch(`${API_URL}/user-tickets/`, {
        headers: getAuthHeaders()
    });
    if (!response.ok) throw new Error('Error al obtener los tickets.');
    const data = await response.json();
    return Array.isArray(data) ? data : (data.results || []);
}

export async function getTickets() {
    const response = await fetch(`${API_URL}/tickets/`, {
        method: 'GET',
        headers: getAuthHeaders()
    });
    if (!response.ok) return [];
    return await response.json();
}

export async function getTicketDetailData(idticket) {
    const [ticket, listaTickets, usuarios] = await Promise.all([
        getTicketById(idticket),
        getTickets(),
        getUsuarios()
    ]);
    return { ticket, listaTickets, usuarios };
}

export async function getTicketById(idTicket) {
    const response = await fetch(`${API_URL}/tickets/${idTicket}/`, {
        headers: getAuthHeaders()
    });
    if (!response.ok) return null;
    return await response.json();
}

export async function updateTicket(idTicket, payload) {
    const response = await fetch(`${API_URL}/tickets/${idTicket}/`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const mensajeError = typeof errorData === 'object'
            ? JSON.stringify(errorData)
            : 'Error al actualizar el ticket.';
        throw new Error(mensajeError);
    }
    return await response.json();
}

export async function createTicket(ticketData) {
    const response = await fetch(`${API_URL}/tickets/`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(ticketData)
    });

    const textData = await response.text();
    let data;
    try {
        data = textData ? JSON.parse(textData) : {};
    } catch (e) {
        throw new Error(`Error en el servidor (${response.status}): No se recibió una respuesta JSON válida.`);
    }

    if (!response.ok) {
        const mensajeError = typeof data === 'object'
            ? Object.values(data).flat().join(' ')
            : 'Error al crear el ticket.';
        throw new Error(mensajeError);
    }
    return data;
}

export async function responderTicket(idTicket, payload) {
    const res = await fetch(`${API_URL}/tickets/${idTicket}/responder/`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('No se pudo procesar la respuesta.');
    return await res.json();
}

export async function loginUser(usuario_seccion, password) {
    const response = await fetch(`${API_URL}/token/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario_seccion, password }),
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.detail || 'Error al iniciar sesión. Verifique sus credenciales.');  
    }
    return data;
}

export async function registerUser(userData) {
    const response = await fetch(`${API_URL}/register/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData),
    });
    const data = await response.json();
    if (!response.ok) {
        const errorMsg = typeof data === 'object'
            ? Object.values(data).flat().join(' ')
            : 'Error al registrar el usuario.';
        throw new Error(errorMsg);
    }
    return data;
}

export async function createUser(userData) {
    const res = await fetch(`${API_URL}/register/`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(userData)
    });

    const textData = await res.text();
    let data;

    try {
        data = textData ? JSON.parse(textData) : {};
    } catch (e) {
        throw new Error(`Error en el servidor (${res.status}): La respuesta no tiene formato JSON válido.`);
    }

    if (!res.ok) {
        const msg = typeof data === 'object'
            ? Object.values(data).flat().join(' ')
            : 'Error al registrar el usuario.';
        throw new Error(msg);
    }

    return data;
}

export async function getPerfil(userId = null) {
    const url = userId ? `${API_URL}/perfil/${userId}/` : `${API_URL}/perfil/`;
    const response = await fetch(url, { headers: getAuthHeaders() });
    if (!response.ok) throw new Error('Error al obtener el perfil del usuario.');
    return await response.json();
}

export async function updatePerfil(userId, payload) {
    const url = userId ? `${API_URL}/perfil/${userId}/` : `${API_URL}/perfil/`;
    const response = await fetch(url, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
    });
    if (!response.ok){
        const err = await response.json().catch(() => ({}));
        const msg = typeof err === 'object'
            ? Object.values(err).flat().join(' ')
            : 'Error al actualizar el perfil del usuario.';
        throw new Error(msg);
    } 
    return await response.json();
}

export async function deleteUsuario(userId) {
    const response = await fetch(`${API_URL}/usuarios/${userId}/`, {
        method: 'DELETE',
        headers: getAuthHeaders()
    });

    if (!response.ok){
        const err = await response.json().catch(() => ({}));
        const msg = typeof err === 'object'
            ? Object.values(err).flat().join(' ')
            : 'Error al eliminar el usuario.';
        throw new Error(msg);
    }

    if (response.status === 204) return true;
    return await response.json();
}

export async function getAnaliticas(periodo = 'mensual') {
    const response = await fetch(`${API_URL}/analiticas/?periodo=${periodo}`, { headers: getAuthHeaders() });
    if (!response.ok) throw new Error('Error al obtener los datos de analíticas');
    return await response.json();
}