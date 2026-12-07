// ============================================================================
// RENTAPRO CONTABLE - LÓGICA DE APLICACIÓN & CONEXIÓN SUPABASE (VANILLA JS)
// ============================================================================

let supabaseClient = null;
let state = {
    clientes: [],
    servicios: [],
    activeView: 'servicios',
    quickFilter: 'todos',
    anioFilter: 'todos',
    searchServicios: '',
    searchClientes: '',
    isQuickNewClientMode: false,
    currentHistorialClienteId: null
};

// ============================================================================
// INICIALIZACIÓN Y SEGURIDAD (PIN)
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
    aplicarIdentidadDespacho();
    inicializarBloqueoPIN();
    inicializarSupabase();
    registrarEventosUI();
});

function aplicarIdentidadDespacho() {
    if (typeof APP_CONFIG === 'undefined') return;
    const hTitle = document.getElementById('headerDespachoName');
    const hSub = document.getElementById('headerContadorName');
    const pTitle = document.getElementById('pinDespachoTitle');

    if (hTitle && APP_CONFIG.DESPACHO_NOMBRE) hTitle.textContent = APP_CONFIG.DESPACHO_NOMBRE;
    if (hSub && APP_CONFIG.CONTADOR_NOMBRE) hSub.textContent = APP_CONFIG.CONTADOR_NOMBRE;
    if (pTitle && APP_CONFIG.DESPACHO_NOMBRE) pTitle.textContent = APP_CONFIG.DESPACHO_NOMBRE;
}

function obtenerPinActivo() {
    const customPin = localStorage.getItem('rentapro_custom_pin');
    if (customPin !== null) {
        return customPin.trim();
    }
    return (typeof APP_CONFIG !== 'undefined' && APP_CONFIG.ACCESS_PIN)
        ? String(APP_CONFIG.ACCESS_PIN).trim()
        : '';
}

function actualizarVisibilidadBotonBloqueo() {
    const btnLockApp = document.getElementById('btnLockApp');
    if (!btnLockApp) return;
    const activePin = obtenerPinActivo();
    if (activePin) {
        btnLockApp.classList.remove('hidden');
    } else {
        btnLockApp.classList.add('hidden');
    }
}

function inicializarBloqueoPIN() {
    const pinLockScreen = document.getElementById('pinLockScreen');
    const btnLockApp = document.getElementById('btnLockApp');
    const configuredPin = obtenerPinActivo();

    actualizarVisibilidadBotonBloqueo();

    if (!configuredPin) {
        pinLockScreen.classList.add('hidden');
    } else {
        const unlocked = sessionStorage.getItem('rentapro_unlocked') === 'true';
        if (!unlocked) {
            pinLockScreen.classList.remove('hidden');
            setTimeout(() => document.getElementById('pinInput').focus(), 100);
        }
    }

    document.getElementById('pinForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const entered = document.getElementById('pinInput').value.trim();
        const errorEl = document.getElementById('pinError');
        const currentPin = obtenerPinActivo();

        if (!currentPin || entered === currentPin) {
            sessionStorage.setItem('rentapro_unlocked', 'true');
            pinLockScreen.classList.add('hidden');
            errorEl.classList.add('hidden');
            document.getElementById('pinInput').value = '';
        } else {
            errorEl.classList.remove('hidden');
            document.getElementById('pinInput').value = '';
            document.getElementById('pinInput').focus();
        }
    });

    btnLockApp.addEventListener('click', () => {
        if (!obtenerPinActivo()) return;
        sessionStorage.removeItem('rentapro_unlocked');
        pinLockScreen.classList.remove('hidden');
        document.getElementById('pinInput').focus();
    });
}

function abrirModalCambiarPin() {
    const form = document.getElementById('formCambiarPin');
    form.reset();
    const errorEl = document.getElementById('modalPinError');
    errorEl.classList.add('hidden');

    const activePin = obtenerPinActivo();
    const groupActual = document.getElementById('groupPinActual');
    const inputActual = document.getElementById('pinActualInput');
    const btnDesactivar = document.getElementById('btnDesactivarPin');

    if (activePin) {
        groupActual.classList.remove('hidden');
        inputActual.required = true;
        btnDesactivar.classList.remove('hidden');
    } else {
        groupActual.classList.add('hidden');
        inputActual.required = false;
        btnDesactivar.classList.add('hidden');
    }

    abrirModal('modalCambiarPin');
    setTimeout(() => {
        (activePin ? inputActual : document.getElementById('pinNuevoInput')).focus();
    }, 80);
}

function guardarNuevoPin(e) {
    e.preventDefault();
    const activePin = obtenerPinActivo();
    const actual = document.getElementById('pinActualInput').value.trim();
    const nuevo = document.getElementById('pinNuevoInput').value.trim();
    const confirmar = document.getElementById('pinConfirmarInput').value.trim();
    const errorEl = document.getElementById('modalPinError');

    errorEl.classList.add('hidden');

    if (activePin && actual !== activePin) {
        errorEl.textContent = 'El PIN actual ingresado es incorrecto.';
        errorEl.classList.remove('hidden');
        document.getElementById('pinActualInput').focus();
        return;
    }

    if (!/^\d{4,8}$/.test(nuevo)) {
        errorEl.textContent = 'El nuevo PIN debe tener entre 4 y 8 dígitos numéricos.';
        errorEl.classList.remove('hidden');
        document.getElementById('pinNuevoInput').focus();
        return;
    }

    if (nuevo !== confirmar) {
        errorEl.textContent = 'La confirmación no coincide con el nuevo PIN.';
        errorEl.classList.remove('hidden');
        document.getElementById('pinConfirmarInput').focus();
        return;
    }

    localStorage.setItem('rentapro_custom_pin', nuevo);
    sessionStorage.setItem('rentapro_unlocked', 'true');
    actualizarVisibilidadBotonBloqueo();
    cerrarModal('modalCambiarPin');
    showToast('PIN de seguridad actualizado correctamente', 'success');
}

function desactivarPinSeguridad() {
    const activePin = obtenerPinActivo();
    const actual = document.getElementById('pinActualInput').value.trim();
    const errorEl = document.getElementById('modalPinError');

    if (activePin && actual !== activePin) {
        errorEl.textContent = 'Ingresa tu PIN actual para poder desactivar el bloqueo.';
        errorEl.classList.remove('hidden');
        document.getElementById('pinActualInput').focus();
        return;
    }

    localStorage.setItem('rentapro_custom_pin', '');
    sessionStorage.setItem('rentapro_unlocked', 'true');
    actualizarVisibilidadBotonBloqueo();
    cerrarModal('modalCambiarPin');
    showToast('Bloqueo por PIN desactivado', 'success');
}

function inicializarSupabase() {
    const banner = document.getElementById('configWarningBanner');
    const loading = document.getElementById('loadingServicios');

    if (
        typeof APP_CONFIG === 'undefined' ||
        !APP_CONFIG.SUPABASE_URL ||
        APP_CONFIG.SUPABASE_URL.includes('TU-PROYECTO') ||
        !APP_CONFIG.SUPABASE_ANON_KEY ||
        APP_CONFIG.SUPABASE_ANON_KEY.includes('TU-SUPABASE')
    ) {
        banner.classList.remove('hidden');
        loading.classList.add('hidden');
        document.getElementById('emptyServicios').classList.remove('hidden');
        return;
    }

    try {
        const apiKey = String(APP_CONFIG.SUPABASE_ANON_KEY || '').trim();
        const isJwtKey = apiKey.startsWith('eyJ');

        const clientOptions = isJwtKey
            ? {}
            : {
                global: {
                    fetch: (url, options = {}) => {
                        const headers = new Headers(options.headers || {});
                        headers.set('apikey', apiKey);
                        // Las claves sb_publishable_ no son JWT; enviar Authorization: Bearer provoca HTTP 401 en PostgREST
                        if (headers.has('Authorization') && !headers.get('Authorization').includes('eyJ')) {
                            headers.delete('Authorization');
                        }
                        return fetch(url, { ...options, headers });
                    }
                }
            };

        supabaseClient = window.supabase.createClient(APP_CONFIG.SUPABASE_URL.trim(), apiKey, clientOptions);
        cargarDatosGenerales();
    } catch (err) {
        console.error('Error iniciando Supabase:', err);
        showToast('Error al conectar con Supabase. Verifica config.js', 'error');
        loading.classList.add('hidden');
    }
}

// ============================================================================
// CARGA DE DATOS DESDE POSTGRESQL (SUPABASE)
// ============================================================================
async function cargarDatosGenerales() {
    if (!supabaseClient) return;
    const loading = document.getElementById('loadingServicios');
    loading.classList.remove('hidden');

    try {
        const [resClientes, resServicios] = await Promise.all([
            supabaseClient
                .from('clientes')
                .select('*')
                .order('nombre_completo', { ascending: true }),
            supabaseClient
                .from('servicios_renta')
                .select('*, clientes ( id_cliente, nombre_completo, documento, ultimos_digitos, telefono, correo )')
                .order('fecha_registro', { ascending: false })
        ]);

        if (resClientes.error) throw resClientes.error;
        if (resServicios.error) throw resServicios.error;

        state.clientes = resClientes.data || [];
        state.servicios = resServicios.data || [];

        poblarSelectorAnios();
        renderizarTodo();
    } catch (error) {
        console.error('Error cargando datos:', error?.message || error, error);
        showToast('Error al cargar los datos: ' + (error?.message || 'Error de conexión con Supabase'), 'error');
    } finally {
        loading.classList.add('hidden');
    }
}

function poblarSelectorAnios() {
    const select = document.getElementById('filterAnioSelect');
    const valorActual = select.value;
    const aniosSet = new Set([2026, 2025, 2024]);

    state.servicios.forEach(s => {
        if (s.anio_gravable) aniosSet.add(Number(s.anio_gravable));
    });

    const aniosOrdenados = Array.from(aniosSet).sort((a, b) => b - a);
    select.innerHTML = '<option value="todos">Todos los años</option>';

    aniosOrdenados.forEach(anio => {
        const opt = document.createElement('option');
        opt.value = String(anio);
        opt.textContent = `Año Gravable ${anio}`;
        select.appendChild(opt);
    });

    if ([...select.options].some(o => o.value === valorActual)) {
        select.value = valorActual;
    }
}

function renderizarTodo() {
    actualizarDashboardKPIs();
    renderizarServicios();
    renderizarDirectorioClientes();
    if (state.currentHistorialClienteId && !document.getElementById('modalHistorialCliente').classList.contains('hidden')) {
        abrirExpedienteCliente(state.currentHistorialClienteId);
    }
}

// ============================================================================
// CÁLCULO DE KPIs Y FILTRADO DE SERVICIOS
// ============================================================================
function obtenerServiciosPorAnioYBusqueda() {
    const q = normalizarTexto(state.searchServicios);
    return state.servicios.filter(srv => {
        if (state.anioFilter !== 'todos' && String(srv.anio_gravable) !== state.anioFilter) {
            return false;
        }
        if (!q) return true;

        const cli = srv.clientes || {};
        const textoBuscable = normalizarTexto([
            cli.nombre_completo,
            cli.documento,
            cli.ultimos_digitos,
            srv.tipo_servicio,
            srv.anio_gravable,
            srv.numero_radicado,
            srv.observaciones
        ].join(' '));

        return textoBuscable.includes(q);
    });
}

function obtenerServiciosFiltradosCompletos() {
    const base = obtenerServiciosPorAnioYBusqueda();
    return base.filter(srv => {
        switch (state.quickFilter) {
            case 'pendientes_hacer':
                return srv.estado_servicio !== 'completado';
            case 'completados':
                return srv.estado_servicio === 'completado';
            case 'deben':
                return Number(srv.saldo_pendiente) > 0;
            case 'pagados':
                return srv.estado_pago === 'pagado' && Number(srv.saldo_pendiente) === 0;
            default:
                return true;
        }
    });
}

function actualizarDashboardKPIs() {
    const base = obtenerServiciosPorAnioYBusqueda();

    const total = base.length;
    const completados = base.filter(s => s.estado_servicio === 'completado').length;
    const pendientes = total - completados;
    const porcentaje = total > 0 ? Math.round((completados / total) * 100) : 0;

    let pactados = 0;
    let cobrado = 0;
    let saldo = 0;
    let countDeben = 0;
    let countPagados = 0;

    base.forEach(s => {
        const hon = Number(s.valor_honorarios) || 0;
        const pag = Number(s.monto_pagado) || 0;
        const sal = Number(s.saldo_pendiente) || 0;

        pactados += hon;
        cobrado += pag;
        saldo += sal;

        if (sal > 0) countDeben++;
        if (s.estado_pago === 'pagado' && sal === 0) countPagados++;
    });

    document.getElementById('kpiTotalServicios').textContent = total;
    document.getElementById('kpiAnioLabel').textContent = state.anioFilter === 'todos' ? 'Todos los años' : `Año gravable ${state.anioFilter}`;
    document.getElementById('kpiPendientes').textContent = pendientes;
    document.getElementById('kpiCompletados').textContent = completados;
    document.getElementById('kpiProgresoTexto').textContent = `${porcentaje}% completado`;
    document.getElementById('kpiHonorariosTotales').textContent = formatearMoneda(pactados);
    document.getElementById('kpiTotalCobrado').textContent = formatearMoneda(cobrado);
    document.getElementById('kpiSaldoPendiente').textContent = formatearMoneda(saldo);
    document.getElementById('kpiClientesDeben').textContent = `${countDeben} servicio(s) con saldo`;

    // Contadores en píldoras
    document.getElementById('countTodos').textContent = total;
    document.getElementById('countPendientesHacer').textContent = pendientes;
    document.getElementById('countCompletados').textContent = completados;
    document.getElementById('countDeben').textContent = countDeben;
    document.getElementById('countPagados').textContent = countPagados;
}

// ============================================================================
// RENDERIZADO DE TABLA (PC) Y TARJETAS (MÓVIL) DE SERVICIOS
// ============================================================================
function renderizarServicios() {
    const lista = obtenerServiciosFiltradosCompletos();
    const tbody = document.getElementById('serviciosTableBody');
    const mobileList = document.getElementById('serviciosMobileList');
    const emptyBox = document.getElementById('emptyServicios');
    const tableWrapper = document.getElementById('serviciosTableWrapper');

    tbody.innerHTML = '';
    mobileList.innerHTML = '';

    if (lista.length === 0) {
        emptyBox.classList.remove('hidden');
        tableWrapper.classList.add('hidden');
        mobileList.classList.add('hidden');
        return;
    }

    emptyBox.classList.add('hidden');
    tableWrapper.classList.remove('hidden');
    mobileList.classList.remove('hidden');

    lista.forEach(srv => {
        const cli = srv.clientes || { nombre_completo: 'Cliente Eliminado', documento: '---', ultimos_digitos: '--', telefono: '' };
        const esCompletado = srv.estado_servicio === 'completado';
        const saldo = Number(srv.saldo_pendiente) || 0;
        const honorarios = Number(srv.valor_honorarios) || 0;
        const abonado = Number(srv.monto_pagado) || 0;
        const waUrl = construirUrlWhatsApp(cli, srv);

        // Fila para PC
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                <span class="cell-client-name" data-action="ver-cliente" data-cliente-id="${cli.id_cliente}">${escapeHtml(cli.nombre_completo)}</span>
                <div class="cell-sub">
                    <span>Doc: ${escapeHtml(cli.documento)}</span>
                    ${cli.ultimos_digitos ? `<span class="digit-chip" title="Últimos dígitos tributarios">Díg. ${escapeHtml(cli.ultimos_digitos)}</span>` : ''}
                </div>
            </td>
            <td>
                <span class="service-title">${escapeHtml(srv.tipo_servicio)}</span>
                <span class="year-badge">${srv.anio_gravable}</span>
                ${srv.numero_radicado ? `<div class="cell-sub">Rad: ${escapeHtml(srv.numero_radicado)}</div>` : ''}
            </td>
            <td>${renderizarVencimiento(srv.fecha_vencimiento, esCompletado)}</td>
            <td>${renderizarBadgeServicio(srv.estado_servicio)}</td>
            <td class="text-right"><strong>${formatearMoneda(honorarios)}</strong></td>
            <td class="text-right">
                <div class="text-emerald" style="font-weight:600;">${formatearMoneda(abonado)}</div>
                ${saldo > 0 ? `<div class="cell-sub" style="justify-content:flex-end;color:var(--red-600);font-weight:600;">Debe: ${formatearMoneda(saldo)}</div>` : ''}
            </td>
            <td>${renderizarBadgePago(srv.estado_pago, saldo)}</td>
            <td class="text-right">
                <div class="quick-actions">
                    <button type="button" class="act-btn act-btn-check ${esCompletado ? 'is-done' : ''}" 
                        data-action="toggle-estado" data-id="${srv.id_servicio}" 
                        title="${esCompletado ? 'Reabrir servicio' : 'Marcar como Completado'}">
                        ${esCompletado ? '✓ Hecho' : '○ Completar'}
                    </button>
                    <button type="button" class="act-btn act-btn-pay" 
                        data-action="abrir-pagos" data-id="${srv.id_servicio}" 
                        title="Registrar pago o abono">
                        $ Pago
                    </button>
                    ${waUrl ? `<a href="${waUrl}" target="_blank" rel="noopener" class="act-btn act-btn-wa" title="Enviar mensaje por WhatsApp">WA</a>` : ''}
                    <button type="button" class="act-btn" data-action="editar-servicio" data-id="${srv.id_servicio}" title="Editar servicio">
                        Editar
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);

        // Tarjeta para Móvil
        const card = document.createElement('div');
        card.className = 'm-card';
        card.innerHTML = `
            <div class="m-card-top">
                <div>
                    <div class="cell-client-name" data-action="ver-cliente" data-cliente-id="${cli.id_cliente}">${escapeHtml(cli.nombre_completo)}</div>
                    <div class="cell-sub">
                        <span>${escapeHtml(cli.documento)}</span>
                        ${cli.ultimos_digitos ? `<span class="digit-chip">Díg. ${escapeHtml(cli.ultimos_digitos)}</span>` : ''}
                    </div>
                </div>
                <span class="year-badge">${srv.anio_gravable}</span>
            </div>
            <div style="font-weight:600;font-size:13px;margin-bottom:8px;color:var(--navy-800);">
                ${escapeHtml(srv.tipo_servicio)}
                ${srv.fecha_vencimiento ? `<span style="font-weight:400;color:var(--text-muted);font-size:12px;"> • Vence: ${formatearFechaCorta(srv.fecha_vencimiento)}</span>` : ''}
            </div>
            <div class="m-card-badges">
                ${renderizarBadgeServicio(srv.estado_servicio)}
                ${renderizarBadgePago(srv.estado_pago, saldo)}
            </div>
            <div class="m-card-finance">
                <div><span>Honorarios</span><strong>${formatearMoneda(honorarios)}</strong></div>
                <div><span>Abonado</span><strong class="text-emerald">${formatearMoneda(abonado)}</strong></div>
                <div><span>Saldo</span><strong class="${saldo > 0 ? 'text-red' : ''}">${formatearMoneda(saldo)}</strong></div>
            </div>
            <div class="m-card-actions">
                <button type="button" class="act-btn act-btn-check ${esCompletado ? 'is-done' : ''}" data-action="toggle-estado" data-id="${srv.id_servicio}">
                    ${esCompletado ? '✓ Hecho' : 'Completar'}
                </button>
                <button type="button" class="act-btn act-btn-pay" data-action="abrir-pagos" data-id="${srv.id_servicio}">
                    $ Abono
                </button>
                ${waUrl ? `<a href="${waUrl}" target="_blank" rel="noopener" class="act-btn act-btn-wa">WhatsApp</a>` : `<button type="button" class="act-btn" disabled>Sin Tel.</button>`}
                <button type="button" class="act-btn" data-action="editar-servicio" data-id="${srv.id_servicio}">
                    Editar
                </button>
            </div>
        `;
        mobileList.appendChild(card);
    });
}

// ============================================================================
// ACCIONES RÁPIDAS (1 CLIC) SOBRE SERVICIOS
// ============================================================================
async function alternarEstadoCompletado(idServicio) {
    const srv = state.servicios.find(s => s.id_servicio === idServicio);
    if (!srv || !supabaseClient) return;

    const nuevoEstado = srv.estado_servicio === 'completado' ? 'pendiente' : 'completado';
    const fechaComp = nuevoEstado === 'completado' ? new Date().toISOString() : null;

    const { error } = await supabaseClient
        .from('servicios_renta')
        .update({ estado_servicio: nuevoEstado, fecha_completado: fechaComp })
        .eq('id_servicio', idServicio);

    if (error) {
        showToast('Error al actualizar estado: ' + error.message, 'error');
        return;
    }

    showToast(nuevoEstado === 'completado' ? 'Servicio marcado como completado' : 'Servicio reabierto como pendiente', 'success');
    await cargarDatosGenerales();
}

// ============================================================================
// FORMULARIO NUEVO / EDITAR SERVICIO + AUTOCOMPLETADO INTERACTIVO
// ============================================================================
function abrirModalServicio(idServicio = null, preselectedClienteId = null) {
    const form = document.getElementById('formServicio');
    form.reset();
    state.isQuickNewClientMode = false;
    document.getElementById('quickNewClientBox').classList.add('hidden');
    document.getElementById('clienteAutocompleteList').classList.add('hidden');
    document.getElementById('srvClienteSelectedTag').classList.add('hidden');

    const title = document.getElementById('modalServicioTitle');
    const btnDelete = document.getElementById('btnEliminarServicio');
    const groupAbonoInicial = document.getElementById('groupAbonoInicial');

    if (idServicio) {
        const srv = state.servicios.find(s => s.id_servicio === idServicio);
        if (!srv) return;
        const cli = srv.clientes || {};

        title.textContent = 'Editar Servicio Contable';
        btnDelete.classList.remove('hidden');
        groupAbonoInicial.classList.add('hidden'); // Los abonos de servicios existentes se gestionan en el modal de Pagos

        document.getElementById('srvId').value = srv.id_servicio;
        document.getElementById('srvClienteId').value = srv.id_cliente;
        document.getElementById('srvClienteSearch').value = `${cli.nombre_completo || ''} (${cli.documento || ''})`;
        document.getElementById('srvClienteSelectedTag').classList.remove('hidden');
        document.getElementById('srvTipo').value = srv.tipo_servicio;
        document.getElementById('srvAnio').value = srv.anio_gravable;
        document.getElementById('srvVencimiento').value = srv.fecha_vencimiento || '';
        document.getElementById('srvEstadoServicio').value = srv.estado_servicio;
        document.getElementById('srvRadicado').value = srv.numero_radicado || '';
        document.getElementById('srvHonorarios').value = srv.valor_honorarios;
        document.getElementById('srvMetodoPago').value = srv.metodo_pago || 'Transferencia / Nequi / Bancolombia';
        document.getElementById('srvObservaciones').value = srv.observaciones || '';
    } else {
        title.textContent = 'Nuevo Servicio / Declaración';
        btnDelete.classList.add('hidden');
        groupAbonoInicial.classList.remove('hidden');

        document.getElementById('srvId').value = '';
        document.getElementById('srvClienteId').value = '';
        document.getElementById('srvTipo').value = 'Declaración de Renta';
        document.getElementById('srvAnio').value = new Date().getFullYear() - 1;
        document.getElementById('srvAbonoInicial').value = 0;

        if (preselectedClienteId) {
            const cli = state.clientes.find(c => c.id_cliente === preselectedClienteId);
            if (cli) {
                seleccionarClienteEnFormulario(cli);
            }
        }
    }

    abrirModal('modalServicio');
}

function seleccionarClienteEnFormulario(cliente) {
    document.getElementById('srvClienteId').value = cliente.id_cliente;
    document.getElementById('srvClienteSearch').value = `${cliente.nombre_completo} (${cliente.documento})`;
    document.getElementById('srvClienteSelectedTag').classList.remove('hidden');
    document.getElementById('clienteAutocompleteList').classList.add('hidden');
    state.isQuickNewClientMode = false;
    document.getElementById('quickNewClientBox').classList.add('hidden');
}

function filtrarAutocompletadoClientes(texto) {
    const dropdown = document.getElementById('clienteAutocompleteList');
    const q = normalizarTexto(texto);
    document.getElementById('srvClienteId').value = '';
    document.getElementById('srvClienteSelectedTag').classList.add('hidden');

    if (!q) {
        dropdown.classList.add('hidden');
        return;
    }

    const coincidencias = state.clientes.filter(c => {
        const str = normalizarTexto(`${c.nombre_completo} ${c.documento} ${c.ultimos_digitos || ''}`);
        return str.includes(q);
    }).slice(0, 8);

    dropdown.innerHTML = '';

    coincidencias.forEach(cli => {
        const div = document.createElement('div');
        div.className = 'ac-item';
        div.innerHTML = `
            <div>
                <strong>${escapeHtml(cli.nombre_completo)}</strong>
                <div style="font-size:12px;color:var(--text-muted);">Doc: ${escapeHtml(cli.documento)} ${cli.telefono ? '• ' + escapeHtml(cli.telefono) : ''}</div>
            </div>
            ${cli.ultimos_digitos ? `<span class="digit-chip">Díg. ${escapeHtml(cli.ultimos_digitos)}</span>` : ''}
        `;
        div.addEventListener('click', () => seleccionarClienteEnFormulario(cli));
        dropdown.appendChild(div);
    });

    // Opción directa para crear cliente nuevo sin salir
    const newOption = document.createElement('div');
    newOption.className = 'ac-item ac-item-new';
    newOption.innerHTML = `+ Crear cliente nuevo: "${escapeHtml(texto)}"`;
    newOption.addEventListener('click', () => {
        dropdown.classList.add('hidden');
        state.isQuickNewClientMode = true;
        document.getElementById('quickNewClientBox').classList.remove('hidden');
        if (/^\d+$/.test(texto.trim())) {
            document.getElementById('quickCliDoc').value = texto.trim();
            document.getElementById('quickCliNombre').value = '';
            document.getElementById('quickCliNombre').focus();
        } else {
            document.getElementById('quickCliNombre').value = texto.trim();
            document.getElementById('quickCliDoc').value = '';
            document.getElementById('quickCliDoc').focus();
        }
    });
    dropdown.appendChild(newOption);
    dropdown.classList.remove('hidden');
}

async function guardarFormularioServicio(e) {
    e.preventDefault();
    if (!supabaseClient) return;

    const btnGuardar = document.getElementById('btnGuardarServicio');
    btnGuardar.disabled = true;

    try {
        const srvId = document.getElementById('srvId').value;
        let clienteId = document.getElementById('srvClienteId').value;

        // Si se activó creación rápida de cliente
        if (!clienteId && state.isQuickNewClientMode) {
            const nombreNuevo = document.getElementById('quickCliNombre').value.trim();
            const docNuevo = document.getElementById('quickCliDoc').value.trim();
            if (!nombreNuevo || !docNuevo) {
                showToast('Completa el nombre y documento del nuevo cliente.', 'error');
                btnGuardar.disabled = false;
                return;
            }

            const { data: nuevoCli, error: errCli } = await supabaseClient
                .from('clientes')
                .insert([{
                    nombre_completo: nombreNuevo,
                    documento: docNuevo,
                    telefono: document.getElementById('quickCliTel').value.trim() || null,
                    correo: document.getElementById('quickCliCorreo').value.trim() || null
                }])
                .select()
                .single();

            if (errCli) throw errCli;
            clienteId = nuevoCli.id_cliente;
        }

        if (!clienteId) {
            showToast('Selecciona un cliente de la lista o crea uno nuevo.', 'error');
            btnGuardar.disabled = false;
            return;
        }

        const estadoServicio = document.getElementById('srvEstadoServicio').value;
        const honorarios = Number(document.getElementById('srvHonorarios').value) || 0;
        const metodoPago = document.getElementById('srvMetodoPago').value;

        const payload = {
            id_cliente: clienteId,
            tipo_servicio: document.getElementById('srvTipo').value.trim() || 'Declaración de Renta',
            anio_gravable: Number(document.getElementById('srvAnio').value),
            fecha_vencimiento: document.getElementById('srvVencimiento').value || null,
            estado_servicio: estadoServicio,
            fecha_completado: estadoServicio === 'completado' ? new Date().toISOString() : null,
            numero_radicado: document.getElementById('srvRadicado').value.trim() || null,
            valor_honorarios: honorarios,
            metodo_pago: metodoPago,
            observaciones: document.getElementById('srvObservaciones').value.trim() || null
        };

        if (srvId) {
            const { error } = await supabaseClient
                .from('servicios_renta')
                .update(payload)
                .eq('id_servicio', srvId);
            if (error) throw error;
            showToast('Servicio actualizado correctamente', 'success');
        } else {
            const { data: nuevoSrv, error } = await supabaseClient
                .from('servicios_renta')
                .insert([payload])
                .select()
                .single();
            if (error) throw error;

            // Si digitó abono inicial > 0, registrarlo en abonos_servicios para disparar el trigger
            const abonoInicial = Number(document.getElementById('srvAbonoInicial').value) || 0;
            if (abonoInicial > 0) {
                const { error: errAbono } = await supabaseClient
                    .from('abonos_servicios')
                    .insert([{
                        id_servicio: nuevoSrv.id_servicio,
                        monto_abono: abonoInicial,
                        metodo_pago: metodoPago,
                        nota_abono: abonoInicial >= honorarios ? 'Pago total inicial' : 'Abono inicial'
                    }]);
                if (errAbono) throw errAbono;
            }

            showToast('Servicio registrado exitosamente', 'success');
        }

        cerrarModal('modalServicio');
        await cargarDatosGenerales();
    } catch (error) {
        console.error(error);
        showToast('Error al guardar: ' + error.message, 'error');
    } finally {
        btnGuardar.disabled = false;
    }
}

async function eliminarServicioActual() {
    const srvId = document.getElementById('srvId').value;
    if (!srvId || !supabaseClient) return;
    if (!confirm('¿Estás seguro de eliminar este servicio y su historial de pagos? Esta acción no se puede deshacer.')) return;

    const { error } = await supabaseClient.from('servicios_renta').delete().eq('id_servicio', srvId);
    if (error) {
        showToast('Error al eliminar: ' + error.message, 'error');
        return;
    }

    showToast('Servicio eliminado', 'success');
    cerrarModal('modalServicio');
    await cargarDatosGenerales();
}

// ============================================================================
// GESTIÓN DE PAGOS Y ABONOS (MODAL 2)
// ============================================================================
async function abrirModalPagos(idServicio) {
    const srv = state.servicios.find(s => s.id_servicio === idServicio);
    if (!srv || !supabaseClient) return;

    const cli = srv.clientes || {};
    const honorarios = Number(srv.valor_honorarios) || 0;
    const abonado = Number(srv.monto_pagado) || 0;
    const saldo = Number(srv.saldo_pendiente) || 0;

    document.getElementById('pagoServicioId').value = srv.id_servicio;
    document.getElementById('pagoClienteNombre').textContent = cli.nombre_completo || 'Cliente';
    document.getElementById('pagoServicioDetalle').textContent = `${srv.tipo_servicio} • Año Gravable ${srv.anio_gravable}`;
    document.getElementById('pagoTotalHonorarios').textContent = formatearMoneda(honorarios);
    document.getElementById('pagoTotalAbonado').textContent = formatearMoneda(abonado);
    document.getElementById('pagoSaldoRestante').textContent = formatearMoneda(saldo);

    const boxSaldar = document.getElementById('boxSaldarCompleto');
    if (saldo > 0) {
        boxSaldar.classList.remove('hidden');
        document.getElementById('montoSaldarBtn').textContent = formatearMoneda(saldo);
        document.getElementById('abonoMonto').value = saldo;
    } else {
        boxSaldar.classList.add('hidden');
        document.getElementById('abonoMonto').value = '';
    }

    abrirModal('modalPagos');
    await cargarHistorialAbonos(idServicio);
}

async function cargarHistorialAbonos(idServicio) {
    const contenedor = document.getElementById('listaAbonosServicio');
    contenedor.innerHTML = '<p style="font-size:12.5px;color:var(--text-muted);">Cargando abonos...</p>';

    const { data, error } = await supabaseClient
        .from('abonos_servicios')
        .select('*')
        .eq('id_servicio', idServicio)
        .order('fecha_abono', { ascending: false });

    if (error) {
        contenedor.innerHTML = '<p class="text-red">Error al cargar abonos.</p>';
        return;
    }

    if (!data || data.length === 0) {
        contenedor.innerHTML = '<p style="font-size:12.5px;color:var(--text-muted);">No hay abonos registrados todavía.</p>';
        return;
    }

    contenedor.innerHTML = '';
    data.forEach(ab => {
        const item = document.createElement('div');
        item.className = 'abono-item';
        item.innerHTML = `
            <div>
                <strong class="text-emerald">${formatearMoneda(ab.monto_abono)}</strong>
                <div style="font-size:11.5px;color:var(--text-muted);">
                    ${escapeHtml(ab.metodo_pago)} • ${formatearFechaHora(ab.fecha_abono)}
                    ${ab.nota_abono ? `<br><em>${escapeHtml(ab.nota_abono)}</em>` : ''}
                </div>
            </div>
            <button type="button" class="btn btn-ghost btn-sm text-red" data-delete-abono="${ab.id_abono}" title="Anular abono">
                Anular
            </button>
        `;
        item.querySelector('[data-delete-abono]').addEventListener('click', () => eliminarAbono(ab.id_abono, idServicio));
        contenedor.appendChild(item);
    });
}

async function registrarAbono(idServicio, monto, metodo, nota) {
    if (!supabaseClient || monto <= 0) return;

    const { error } = await supabaseClient
        .from('abonos_servicios')
        .insert([{
            id_servicio: idServicio,
            monto_abono: monto,
            metodo_pago: metodo,
            nota_abono: nota || null
        }]);

    if (error) {
        showToast('Error al registrar el pago: ' + error.message, 'error');
        return;
    }

    showToast('Pago registrado correctamente', 'success');
    await cargarDatosGenerales();
    await abrirModalPagos(idServicio);
}

async function eliminarAbono(idAbono, idServicio) {
    if (!confirm('¿Anular este abono y recalcular el saldo pendiente?')) return;

    const { error } = await supabaseClient
        .from('abonos_servicios')
        .delete()
        .eq('id_abono', idAbono);

    if (error) {
        showToast('Error al anular abono: ' + error.message, 'error');
        return;
    }

    showToast('Abono anulado y saldo actualizado', 'success');
    await cargarDatosGenerales();
    await abrirModalPagos(idServicio);
}

// ============================================================================
// DIRECTORIO DE CLIENTES Y EXPEDIENTE HISTÓRICO
// ============================================================================
function renderizarDirectorioClientes() {
    const q = normalizarTexto(state.searchClientes);
    const filtrados = state.clientes.filter(cli => {
        if (!q) return true;
        const str = normalizarTexto(`${cli.nombre_completo} ${cli.documento} ${cli.ultimos_digitos || ''} ${cli.telefono || ''} ${cli.correo || ''}`);
        return str.includes(q);
    });

    const tbody = document.getElementById('clientesTableBody');
    const mobileList = document.getElementById('clientesMobileList');
    const emptyBox = document.getElementById('emptyClientes');

    tbody.innerHTML = '';
    mobileList.innerHTML = '';

    if (filtrados.length === 0) {
        emptyBox.classList.remove('hidden');
        return;
    }
    emptyBox.classList.add('hidden');

    filtrados.forEach(cli => {
        const serviciosCli = state.servicios.filter(s => s.id_cliente === cli.id_cliente);
        const saldoTotal = serviciosCli.reduce((acc, s) => acc + (Number(s.saldo_pendiente) || 0), 0);
        const waUrl = construirUrlWhatsApp(cli, null);

        // Tabla PC
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                <span class="cell-client-name" data-action="ver-cliente" data-cliente-id="${cli.id_cliente}">${escapeHtml(cli.nombre_completo)}</span>
            </td>
            <td>${escapeHtml(cli.documento)}</td>
            <td>${cli.ultimos_digitos ? `<span class="digit-chip">${escapeHtml(cli.ultimos_digitos)}</span>` : '—'}</td>
            <td>${escapeHtml(cli.telefono || '—')}</td>
            <td>${escapeHtml(cli.correo || '—')}</td>
            <td class="text-center"><span class="badge badge-neutral">${serviciosCli.length}</span></td>
            <td class="text-right"><strong class="${saldoTotal > 0 ? 'text-red' : 'text-emerald'}">${formatearMoneda(saldoTotal)}</strong></td>
            <td class="text-right">
                <div class="quick-actions">
                    <button type="button" class="act-btn act-btn-pay" data-action="ver-cliente" data-cliente-id="${cli.id_cliente}">Historial</button>
                    ${waUrl ? `<a href="${waUrl}" target="_blank" rel="noopener" class="act-btn act-btn-wa">WA</a>` : ''}
                    <button type="button" class="act-btn" data-action="editar-cliente" data-cliente-id="${cli.id_cliente}">Editar</button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);

        // Tarjeta Móvil
        const card = document.createElement('div');
        card.className = 'm-card';
        card.innerHTML = `
            <div class="m-card-top">
                <div>
                    <div class="cell-client-name" data-action="ver-cliente" data-cliente-id="${cli.id_cliente}">${escapeHtml(cli.nombre_completo)}</div>
                    <div class="cell-sub">
                        <span>Doc: ${escapeHtml(cli.documento)}</span>
                        ${cli.ultimos_digitos ? `<span class="digit-chip">Díg. ${escapeHtml(cli.ultimos_digitos)}</span>` : ''}
                    </div>
                </div>
                <span class="badge badge-neutral">${serviciosCli.length} serv.</span>
            </div>
            <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:10px;">
                ${cli.telefono ? `Tel: ${escapeHtml(cli.telefono)} • ` : ''}
                Saldo: <strong class="${saldoTotal > 0 ? 'text-red' : 'text-emerald'}">${formatearMoneda(saldoTotal)}</strong>
            </div>
            <div class="quick-actions" style="width:100%;justify-content:stretch;">
                <button type="button" class="act-btn act-btn-pay" style="flex:1;" data-action="ver-cliente" data-cliente-id="${cli.id_cliente}">Ver Expediente</button>
                ${waUrl ? `<a href="${waUrl}" target="_blank" rel="noopener" class="act-btn act-btn-wa">WhatsApp</a>` : ''}
                <button type="button" class="act-btn" data-action="editar-cliente" data-cliente-id="${cli.id_cliente}">Editar</button>
            </div>
        `;
        mobileList.appendChild(card);
    });
}

function abrirModalCliente(idCliente = null) {
    const form = document.getElementById('formCliente');
    form.reset();
    const btnDel = document.getElementById('btnEliminarCliente');

    if (idCliente) {
        const cli = state.clientes.find(c => c.id_cliente === idCliente);
        if (!cli) return;
        document.getElementById('modalClienteTitle').textContent = 'Editar Cliente';
        btnDel.classList.remove('hidden');
        document.getElementById('cliId').value = cli.id_cliente;
        document.getElementById('cliNombre').value = cli.nombre_completo;
        document.getElementById('cliDocumento').value = cli.documento;
        document.getElementById('cliTelefono').value = cli.telefono || '';
        document.getElementById('cliCorreo').value = cli.correo || '';
        document.getElementById('cliNotas').value = cli.notas || '';
    } else {
        document.getElementById('modalClienteTitle').textContent = 'Nuevo Cliente';
        btnDel.classList.add('hidden');
        document.getElementById('cliId').value = '';
    }

    abrirModal('modalCliente');
}

async function guardarFormularioCliente(e) {
    e.preventDefault();
    if (!supabaseClient) return;

    const idCliente = document.getElementById('cliId').value;
    const payload = {
        nombre_completo: document.getElementById('cliNombre').value.trim(),
        documento: document.getElementById('cliDocumento').value.trim(),
        telefono: document.getElementById('cliTelefono').value.trim() || null,
        correo: document.getElementById('cliCorreo').value.trim() || null,
        notas: document.getElementById('cliNotas').value.trim() || null
    };

    try {
        if (idCliente) {
            const { error } = await supabaseClient.from('clientes').update(payload).eq('id_cliente', idCliente);
            if (error) throw error;
            showToast('Cliente actualizado', 'success');
        } else {
            const { error } = await supabaseClient.from('clientes').insert([payload]);
            if (error) throw error;
            showToast('Cliente creado correctamente', 'success');
        }
        cerrarModal('modalCliente');
        await cargarDatosGenerales();
    } catch (error) {
        showToast('Error: ' + error.message, 'error');
    }
}

async function eliminarClienteActual() {
    const idCliente = document.getElementById('cliId').value;
    if (!idCliente || !supabaseClient) return;
    if (!confirm('¿Eliminar este cliente y TODOS sus servicios asociados?')) return;

    const { error } = await supabaseClient.from('clientes').delete().eq('id_cliente', idCliente);
    if (error) {
        showToast('Error al eliminar cliente: ' + error.message, 'error');
        return;
    }

    showToast('Cliente eliminado', 'success');
    cerrarModal('modalCliente');
    cerrarModal('modalHistorialCliente');
    await cargarDatosGenerales();
}

function abrirExpedienteCliente(idCliente) {
    const cli = state.clientes.find(c => c.id_cliente === idCliente);
    if (!cli) return;

    state.currentHistorialClienteId = idCliente;
    const serviciosCli = state.servicios.filter(s => s.id_cliente === idCliente);

    document.getElementById('histClienteNombre').textContent = cli.nombre_completo;
    document.getElementById('histClienteMeta').textContent = `Doc: ${cli.documento} • Últimos dígitos: ${cli.ultimos_digitos || 'N/A'}`;

    const waUrl = construirUrlWhatsApp(cli, null);
    document.getElementById('histClienteContacto').innerHTML = `
        <span><strong>Tel:</strong> ${escapeHtml(cli.telefono || 'No registrado')}</span>
        <span><strong>Correo:</strong> ${escapeHtml(cli.correo || 'No registrado')}</span>
        ${waUrl ? `<a href="${waUrl}" target="_blank" rel="noopener" class="btn-link" style="color:var(--whatsapp);">Abrir WhatsApp ↗</a>` : ''}
    `;

    const notasBox = document.getElementById('histClienteNotasBox');
    if (cli.notas) {
        notasBox.textContent = `Notas del cliente: ${cli.notas}`;
        notasBox.classList.remove('hidden');
    } else {
        notasBox.classList.add('hidden');
    }

    const totalFact = serviciosCli.reduce((acc, s) => acc + (Number(s.valor_honorarios) || 0), 0);
    const totalPag = serviciosCli.reduce((acc, s) => acc + (Number(s.monto_pagado) || 0), 0);
    const totalSal = serviciosCli.reduce((acc, s) => acc + (Number(s.saldo_pendiente) || 0), 0);

    document.getElementById('histTotalServicios').textContent = serviciosCli.length;
    document.getElementById('histTotalFacturado').textContent = formatearMoneda(totalFact);
    document.getElementById('histTotalPagado').textContent = formatearMoneda(totalPag);
    document.getElementById('histSaldoPendiente').textContent = formatearMoneda(totalSal);

    const listaEl = document.getElementById('histServiciosLista');
    listaEl.innerHTML = '';

    if (serviciosCli.length === 0) {
        listaEl.innerHTML = '<p style="color:var(--text-muted);font-size:13px;">Este cliente aún no tiene declaraciones o servicios registrados.</p>';
    } else {
        serviciosCli.forEach(srv => {
            const sal = Number(srv.saldo_pendiente) || 0;
            const item = document.createElement('div');
            item.className = 'hist-service-card';
            item.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                    <div>
                        <strong>${escapeHtml(srv.tipo_servicio)}</strong>
                        <span class="year-badge">${srv.anio_gravable}</span>
                        ${srv.numero_radicado ? `<span style="font-size:12px;color:var(--text-muted);margin-left:6px;">Rad: ${escapeHtml(srv.numero_radicado)}</span>` : ''}
                    </div>
                    <div style="display:flex;gap:6px;">
                        ${renderizarBadgeServicio(srv.estado_servicio)}
                        ${renderizarBadgePago(srv.estado_pago, sal)}
                    </div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;flex-wrap:wrap;gap:8px;">
                    <div>
                        Honorarios: <strong>${formatearMoneda(srv.valor_honorarios)}</strong> • 
                        Pagado: <strong class="text-emerald">${formatearMoneda(srv.monto_pagado)}</strong> • 
                        Saldo: <strong class="${sal > 0 ? 'text-red' : ''}">${formatearMoneda(sal)}</strong>
                    </div>
                    <div style="display:flex;gap:6px;">
                        <button type="button" class="act-btn act-btn-pay" data-hist-pay="${srv.id_servicio}">$ Pagos</button>
                        <button type="button" class="act-btn" data-hist-edit="${srv.id_servicio}">Editar</button>
                    </div>
                </div>
            `;
            item.querySelector('[data-hist-pay]').addEventListener('click', () => abrirModalPagos(srv.id_servicio));
            item.querySelector('[data-hist-edit]').addEventListener('click', () => abrirModalServicio(srv.id_servicio));
            listaEl.appendChild(item);
        });
    }

    abrirModal('modalHistorialCliente');
}

// ============================================================================
// EXPORTACIÓN A CSV / EXCEL
// ============================================================================
function exportarServiciosCSV() {
    const lista = obtenerServiciosFiltradosCompletos();
    if (lista.length === 0) {
        showToast('No hay registros filtrados para exportar.', 'error');
        return;
    }

    const encabezados = [
        'Cliente',
        'Documento',
        'Ultimos Digitos',
        'Telefono',
        'Servicio',
        'Anio Gravable',
        'Vencimiento',
        'Estado Servicio',
        'Numero Radicado',
        'Valor Honorarios',
        'Monto Pagado',
        'Saldo Pendiente',
        'Estado Pago',
        'Metodo Pago',
        'Observaciones'
    ];

    const filas = lista.map(s => {
        const c = s.clientes || {};
        return [
            c.nombre_completo || '',
            c.documento || '',
            c.ultimos_digitos || '',
            c.telefono || '',
            s.tipo_servicio || '',
            s.anio_gravable || '',
            s.fecha_vencimiento || '',
            s.estado_servicio || '',
            s.numero_radicado || '',
            Number(s.valor_honorarios) || 0,
            Number(s.monto_pagado) || 0,
            Number(s.saldo_pendiente) || 0,
            s.estado_pago || '',
            s.metodo_pago || '',
            (s.observaciones || '').replace(/[\r\n]+/g, ' ')
        ].map(val => `"${String(val).replace(/"/g, '""')}"`).join(';');
    });

    // BOM UTF-8 (﻿) para que Excel en español reconozca tildes y ñ perfectamente
    const contenidoCSV = '\uFEFF' + [encabezados.join(';'), ...filas].join('\n');
    const blob = new Blob([contenidoCSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    const fechaHoy = new Date().toISOString().slice(0, 10);
    a.download = `Reporte_Contable_${state.anioFilter}_${fechaHoy}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('Archivo CSV descargado correctamente', 'success');
}

// ============================================================================
// REGISTRO DE EVENTOS GLOBALES UI
// ============================================================================
function registrarEventosUI() {
    // Navegación por pestañas
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            const view = tab.dataset.view;
            state.activeView = view;

            document.getElementById('viewServicios').classList.toggle('hidden', view !== 'servicios');
            document.getElementById('viewClientes').classList.toggle('hidden', view !== 'clientes');
        });
    });

    // Gestión de PIN de seguridad desde la barra superior
    const btnChangePin = document.getElementById('btnChangePin');
    if (btnChangePin) btnChangePin.addEventListener('click', abrirModalCambiarPin);
    const formCambiarPin = document.getElementById('formCambiarPin');
    if (formCambiarPin) formCambiarPin.addEventListener('submit', guardarNuevoPin);
    const btnDesactivarPin = document.getElementById('btnDesactivarPin');
    if (btnDesactivarPin) btnDesactivarPin.addEventListener('click', desactivarPinSeguridad);

    // Botones de creación
    document.getElementById('btnNuevoServicioTop').addEventListener('click', () => abrirModalServicio());
    document.getElementById('fabNuevoServicio').addEventListener('click', () => abrirModalServicio());
    document.getElementById('btnEmptyNuevoServicio').addEventListener('click', () => abrirModalServicio());
    document.getElementById('btnNuevoCliente').addEventListener('click', () => abrirModalCliente());

    // Búsqueda y filtros en Servicios
    document.getElementById('searchServiciosInput').addEventListener('input', (e) => {
        state.searchServicios = e.target.value;
        renderizarServicios();
        actualizarDashboardKPIs();
    });

    document.getElementById('filterAnioSelect').addEventListener('change', (e) => {
        state.anioFilter = e.target.value;
        actualizarDashboardKPIs();
        renderizarServicios();
    });

    document.querySelectorAll('#quickFilterPills .pill').forEach(pill => {
        pill.addEventListener('click', () => {
            document.querySelectorAll('#quickFilterPills .pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            state.quickFilter = pill.dataset.filter;
            renderizarServicios();
        });
    });

    // Búsqueda en Clientes
    document.getElementById('searchClientesInput').addEventListener('input', (e) => {
        state.searchClientes = e.target.value;
        renderizarDirectorioClientes();
    });

    // Exportar e Imprimir
    document.getElementById('btnExportarCSV').addEventListener('click', exportarServiciosCSV);
    document.getElementById('btnImprimirReporte').addEventListener('click', () => window.print());

    // Delegación de clics en tablas y tarjetas móviles
    document.body.addEventListener('click', (e) => {
        const target = e.target.closest('[data-action]');
        if (!target) return;

        const action = target.dataset.action;
        const id = target.dataset.id;
        const clienteId = target.dataset.clienteId;

        if (action === 'toggle-estado' && id) alternarEstadoCompletado(id);
        if (action === 'abrir-pagos' && id) abrirModalPagos(id);
        if (action === 'editar-servicio' && id) abrirModalServicio(id);
        if (action === 'ver-cliente' && clienteId) abrirExpedienteCliente(clienteId);
        if (action === 'editar-cliente' && clienteId) abrirModalCliente(clienteId);
    });

    // Autocompletado de cliente en modal Servicio
    const srvClienteSearch = document.getElementById('srvClienteSearch');
    srvClienteSearch.addEventListener('input', (e) => filtrarAutocompletadoClientes(e.target.value));
    srvClienteSearch.addEventListener('focus', (e) => {
        if (e.target.value && !document.getElementById('srvClienteId').value) {
            filtrarAutocompletadoClientes(e.target.value);
        }
    });

    document.getElementById('btnCancelQuickClient').addEventListener('click', () => {
        state.isQuickNewClientMode = false;
        document.getElementById('quickNewClientBox').classList.add('hidden');
    });

    // Formularios
    document.getElementById('formServicio').addEventListener('submit', guardarFormularioServicio);
    document.getElementById('btnEliminarServicio').addEventListener('click', eliminarServicioActual);

    document.getElementById('formCliente').addEventListener('submit', guardarFormularioCliente);
    document.getElementById('btnEliminarCliente').addEventListener('click', eliminarClienteActual);

    // Modal Pagos
    document.getElementById('btnSaldarTotalidad').addEventListener('click', () => {
        const idServicio = document.getElementById('pagoServicioId').value;
        const srv = state.servicios.find(s => s.id_servicio === idServicio);
        if (!srv) return;
        const saldo = Number(srv.saldo_pendiente) || 0;
        const metodo = document.getElementById('abonoMetodo').value;
        registrarAbono(idServicio, saldo, metodo, 'Pago total del saldo pendiente');
    });

    document.getElementById('formNuevoAbono').addEventListener('submit', (e) => {
        e.preventDefault();
        const idServicio = document.getElementById('pagoServicioId').value;
        const monto = Number(document.getElementById('abonoMonto').value) || 0;
        const metodo = document.getElementById('abonoMetodo').value;
        const nota = document.getElementById('abonoNota').value.trim();
        registrarAbono(idServicio, monto, metodo, nota);
    });

    // Botones dentro del Expediente del Cliente
    document.getElementById('btnHistNuevoServicio').addEventListener('click', () => {
        const cliId = state.currentHistorialClienteId;
        cerrarModal('modalHistorialCliente');
        abrirModalServicio(null, cliId);
    });

    document.getElementById('btnHistEditarCliente').addEventListener('click', () => {
        const cliId = state.currentHistorialClienteId;
        abrirModalCliente(cliId);
    });

    // Cerrar modales
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
        btn.addEventListener('click', () => cerrarModal(btn.dataset.closeModal));
    });

    document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) cerrarModal(backdrop.id);
        });
    });
}

// ============================================================================
// UTILIDADES DE FORMATO Y RENDERIZADO
// ============================================================================
function abrirModal(id) {
    document.getElementById(id).classList.remove('hidden');
}

function cerrarModal(id) {
    document.getElementById(id).classList.add('hidden');
}

function formatearMoneda(valor) {
    const locale = (typeof APP_CONFIG !== 'undefined' && APP_CONFIG.LOCALE) ? APP_CONFIG.LOCALE : 'es-CO';
    const currency = (typeof APP_CONFIG !== 'undefined' && APP_CONFIG.CURRENCY) ? APP_CONFIG.CURRENCY : 'COP';
    return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: currency,
        maximumFractionDigits: 0
    }).format(Number(valor) || 0);
}

function formatearFechaCorta(fechaStr) {
    if (!fechaStr) return '—';
    const [y, m, d] = fechaStr.split('T')[0].split('-');
    return `${d}/${m}/${y}`;
}

function formatearFechaHora(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
}

function renderizarVencimiento(fechaStr, esCompletado) {
    if (!fechaStr) return '<span style="color:var(--text-light);">Sin fecha</span>';
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const fechaVenc = new Date(fechaStr + 'T00:00:00');
    const diffDias = Math.ceil((fechaVenc - hoy) / (1000 * 60 * 60 * 24));

    if (esCompletado) {
        return `<span style="color:var(--text-muted);">${formatearFechaCorta(fechaStr)}</span>`;
    }
    if (diffDias < 0) {
        return `<span class="text-red" style="font-weight:600;">${formatearFechaCorta(fechaStr)} (Vencida)</span>`;
    }
    if (diffDias <= 7) {
        return `<span class="text-amber" style="font-weight:600;">${formatearFechaCorta(fechaStr)} (${diffDias}d)</span>`;
    }
    return `<span>${formatearFechaCorta(fechaStr)}</span>`;
}

function renderizarBadgeServicio(estado) {
    if (estado === 'completado') {
        return '<span class="badge badge-success">● Completado</span>';
    }
    if (estado === 'en_proceso') {
        return '<span class="badge badge-warning">◐ En proceso</span>';
    }
    return '<span class="badge badge-danger">○ Pendiente</span>';
}

function renderizarBadgePago(estadoPago, saldo) {
    if (estadoPago === 'pagado' && Number(saldo) === 0) {
        return '<span class="badge badge-success">✓ Pagado</span>';
    }
    if (estadoPago === 'parcial') {
        return '<span class="badge badge-warning">◑ Abono parcial</span>';
    }
    return '<span class="badge badge-danger">! Debe</span>';
}

function construirUrlWhatsApp(cliente, servicio) {
    if (!cliente || !cliente.telefono) return '';
    let tel = String(cliente.telefono).replace(/\D/g, '');
    if (!tel) return '';

    const prefix = (typeof APP_CONFIG !== 'undefined' && APP_CONFIG.WHATSAPP_COUNTRY_CODE) ? APP_CONFIG.WHATSAPP_COUNTRY_CODE : '57';
    if (tel.length === 10 && !tel.startsWith(prefix)) {
        tel = prefix + tel;
    }

    let mensaje = `Hola ${cliente.nombre_completo}, te saluda tu contador.`;
    if (servicio) {
        const saldo = Number(servicio.saldo_pendiente) || 0;
        mensaje = `Hola ${cliente.nombre_completo}, te escribo respecto a tu ${servicio.tipo_servicio} (Año ${servicio.anio_gravable}).`;
        if (servicio.estado_servicio === 'completado' && saldo > 0) {
            mensaje += ` Tu declaración ya fue presentada. Queda un saldo pendiente de honorarios por ${formatearMoneda(saldo)}.`;
        } else if (servicio.estado_servicio !== 'completado') {
            mensaje += ` Quedo atento a la documentación para avanzar con el trámite.`;
        }
    }

    return `https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}`;
}

function normalizarTexto(txt) {
    return String(txt || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function showToast(mensaje, tipo = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${tipo}`;
    toast.textContent = mensaje;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.25s ease';
        setTimeout(() => toast.remove(), 250);
    }, 3200);
}
