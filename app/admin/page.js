'use client';
import { useState, useEffect, useCallback } from 'react';
import api from '@/lib/api';
import { format, startOfWeek, addDays, addWeeks } from 'date-fns';
import { es } from 'date-fns/locale';
import EquipoTab from './EquipoTab';
 
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
 
// Convierte una fecha date-only ("2026-06-20" o "2026-06-20T00:00:00.000Z")
// en un Date anclado al MEDIODÍA local, para que nunca se corra de día por la zona horaria (UTC-3).
const fechaLocal = (f) => new Date(String(f).split('T')[0] + 'T12:00:00');
 
export default function AdminPage() {
  const [token, setToken] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [turnos, setTurnos] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [profesionales, setProfesionales] = useState([]);
  // Agenda que se esta viendo/editando en la pestana Horarios.
  const [profHorarios, setProfHorarios] = useState(null);
  // Filtro de agenda en la pestana Turnos. null = ver las dos.
  const [filtroProfesional, setFiltroProfesional] = useState(null);
  const [horarios, setHorarios] = useState([]);
  const [bloques, setBloques] = useState([]);
  const [tab, setTab] = useState('turnos');
  const [loading, setLoading] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const AYUDA_CAMILLA = 'Hay una sola camilla en el estudio: dos servicios que la usan no pueden darse a la misma hora, ni siquiera siendo de profesionales distintas. Las uñas no la usan.';
  const SERVICIO_VACIO = { nombre: '', duracion_minutos: 30, precio_pesos: '', profesional_id: '', comision_pct: '', usa_camilla: false, intercalable: false, intercalar_desde_min: 30, servicios_compatibles: [], max_simultaneos: 2, incluye_nota: false, nota: '' };
  const [nuevoServicio, setNuevoServicio] = useState(SERVICIO_VACIO);
  const [editandoServicio, setEditandoServicio] = useState(null);
  const [nuevoBloque, setNuevoBloque] = useState({ fecha: '', motivo: '', todoElDia: true, hora_inicio: '', hora_fin: '', profesional_id: '' });
  const [editandoBloque, setEditandoBloque] = useState(null);
  const [nuevoRango, setNuevoRango] = useState({ dia_semana: 0, hora_inicio: '09:00', hora_fin: '13:00', espacio_entre_turnos_min: 10 });
  const [nuevaExcepcion, setNuevaExcepcion] = useState({ fecha: '', hora_inicio: '09:00', hora_fin: '20:00', espacio_entre_turnos_min: 10 });
  const [mostrarFormTurno, setMostrarFormTurno] = useState(false);
  const [turnoManual, setTurnoManual] = useState({ nombre: '', apellido: '', telefono: '', servicios_ids: [], fecha: '', hora_inicio: '', notificar: true });
  const [horariosDisponibles, setHorariosDisponibles] = useState([]);
  // Extras para el turno manual: disponibles por servicio y elegidos por servicio
  // (mismo patrón que el flujo público de reserva, ver reservar/page.js)
  const [extrasManualPorServicio, setExtrasManualPorServicio] = useState({});
  const [extrasManualElegidos, setExtrasManualElegidos] = useState({});
  const [editandoTurno, setEditandoTurno] = useState(null);
  const [horariosEditTurno, setHorariosEditTurno] = useState([]);
  // Calendario de turnos (semana / día, estilo Google Calendar)
  const [vistaCalendario, setVistaCalendario] = useState('semana');
  const [fechaCalendario, setFechaCalendario] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; });
  const [turnoDetalle, setTurnoDetalle] = useState(null);
  const [periodoMetricas, setPeriodoMetricas] = useState('mes');
  const [clientes, setClientes] = useState([]);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [ordenClientes, setOrdenClientes] = useState('frecuencia');
  const [clienteSeleccionado, setClienteSeleccionado] = useState(null);
  const [fichaCliente, setFichaCliente] = useState(null);
  const [loadingFicha, setLoadingFicha] = useState(false);
  const [nuevaNota, setNuevaNota] = useState('');
  const [waitlistEntries, setWaitlistEntries] = useState([]);
  const [extras, setExtras] = useState([]);
  const [nuevoExtra, setNuevoExtra] = useState({ nombre: '', descripcion: '', precio_pesos: '', minutos_adicionales: 0, servicios_ids: [], destacado: false, precio_variable: false });
  const [editandoExtra, setEditandoExtra] = useState(null);
  const [configPago, setConfigPago] = useState(null);
  const [configPagoForm, setConfigPagoForm] = useState({ sena_monto: '', hold_minutos: '', texto_checkout: '' });
  const [restricciones, setRestricciones] = useState([]);
  const [guardandoConfig, setGuardandoConfig] = useState(false);
  const [motivoRestriccion, setMotivoRestriccion] = useState('');
  const [pagos, setPagos] = useState([]);
  const [paginaPagos, setPaginaPagos] = useState(1);
  const [paginasPagos, setPaginasPagos] = useState(1);
  const [filtroPagos, setFiltroPagos] = useState({ desde: '', hasta: '', estado: '', telefono: '' });
  const [reservasPendientes, setReservasPendientes] = useState([]);
 
  useEffect(() => { const saved = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null; if (saved) setToken(saved); }, []);
  useEffect(() => { if (token) loadAll(); }, [token]);
  useEffect(() => {
    if (!turnoManual.fecha || turnoManual.servicios_ids.length === 0) { setHorariosDisponibles([]); return; }
    if (turnoManual.servicios_ids.length === 1) {
      const sid = turnoManual.servicios_ids[0];
      const exIds = (extrasManualElegidos[sid] || []).map(e => e.id);
      const extrasParam = exIds.length > 0 ? `?extras=${exIds.join(',')}&sin_minimo=1` : '?sin_minimo=1';
      api.get(`/api/turnos/disponibilidad/${turnoManual.fecha}/${sid}${extrasParam}`)
        .then(res => setHorariosDisponibles(res.data.horarios || []))
        .catch(() => setHorariosDisponibles([]));
    } else {
      api.post('/api/turnos/disponibilidad-multi', {
        fecha: turnoManual.fecha,
        sin_minimo: true,
        servicios: turnoManual.servicios_ids.map(id => ({ servicio_id: id, extras: (extrasManualElegidos[id] || []).map(e => e.id) }))
      })
        .then(res => setHorariosDisponibles(res.data.horarios || []))
        .catch(() => setHorariosDisponibles([]));
    }
  }, [turnoManual.fecha, turnoManual.servicios_ids, extrasManualElegidos]);
  // Carga los extras disponibles de cada servicio seleccionado en el turno manual
  // (mismo endpoint que usa el flujo público: GET /api/extras/servicio/:id)
  useEffect(() => {
    if (turnoManual.servicios_ids.length === 0) { setExtrasManualPorServicio({}); setExtrasManualElegidos({}); return; }
    let cancelado = false;
    (async () => {
      const mapa = {};
      for (const sid of turnoManual.servicios_ids) {
        try {
          const res = await api.get(`/api/extras/servicio/${sid}`);
          mapa[sid] = res.data || [];
        } catch { mapa[sid] = []; }
      }
      if (!cancelado) {
        setExtrasManualPorServicio(mapa);
        // Conserva los extras ya elegidos solo para servicios que siguen seleccionados
        setExtrasManualElegidos(prev => {
          const copia = {};
          turnoManual.servicios_ids.forEach(sid => { if (prev[sid]) copia[sid] = prev[sid]; });
          return copia;
        });
      }
    })();
    return () => { cancelado = true; };
  }, [turnoManual.servicios_ids]);
  // Los horarios se piden para la profesional ELEGIDA, que puede no ser la dueña
  // del servicio: es una agenda distinta, con sus propios turnos y su propio
  // horario de trabajo. Los extras entran porque alargan el turno.
  useEffect(() => {
    if (!editandoTurno?.fecha || !editandoTurno?.servicio_id || !editandoTurno?.profesional_id) { setHorariosEditTurno([]); return; }
    const extras = (editandoTurno.extras_ids || []).join(',');
    const query = `?excluir_turno_id=${editandoTurno.id}${extras ? `&extras=${extras}` : ''}`;
    api.get(`/api/admin/disponibilidad/${editandoTurno.fecha}/${editandoTurno.servicio_id}/${editandoTurno.profesional_id}${query}`, headers())
      .then(res => setHorariosEditTurno(res.data.horarios || []))
      .catch(() => setHorariosEditTurno([]));
    // `headers` se recrea en cada render y los extras del turno no cambian
    // mientras se edita: incluirlos acá dispararía la consulta en loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editandoTurno?.fecha, editandoTurno?.servicio_id, editandoTurno?.profesional_id]);
  useEffect(() => { if (tab === 'clientes' && token) loadClientes(); }, [tab, token]);
  useEffect(() => { if (tab === 'waitlist' && token) loadWaitlist(); }, [tab, token]);
  useEffect(() => { if (tab === 'extras' && token) { loadExtras(); loadServicios(); } }, [tab, token]);
  useEffect(() => { if (tab === 'cobros' && token) { loadConfigPago(); loadRestricciones(); loadReservasPendientes(); } }, [tab, token]);
  useEffect(() => { if (tab === 'cobros' && token) loadPagos(); }, [tab, token, paginaPagos, filtroPagos]);
  // Al cambiar un filtro se vuelve a la primera página, si no queda mostrando vacío.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setPaginaPagos(1); }, [filtroPagos]);
 
  const headers = () => ({ headers: { Authorization: `Bearer ${token}` } });
  const loadAll = () => { loadTurnos(); loadServicios(); loadProfesionales(); loadHorarios(); loadBloques(); };
  // Del endpoint /admin: trae comision_pct_default, que el listado publico no expone.
  const loadProfesionales = async () => {
    try {
      const res = await api.get('/api/profesionales/admin', headers());
      setProfesionales(res.data);
      // La primera activa es la agenda por defecto de la pestana Horarios.
      setProfHorarios(prev => prev ?? res.data.find(p => p.activo)?.id ?? null);
    } catch (e) {}
  };
  const loadTurnos = async () => { try { const res = await api.get('/api/admin/turnos', headers()); setTurnos(res.data); } catch (err) { if (err.response?.status === 401) handleLogout(); } };
  const loadServicios = async () => { try { const res = await api.get('/api/servicios/admin', headers()); setServicios(res.data); } catch (e) {} };
  const loadHorarios = async () => { try { const res = await api.get('/api/horarios'); setHorarios(res.data); } catch (e) {} };
  const loadBloques = async () => { try { const res = await api.get('/api/horarios/bloques-cerrados'); setBloques(res.data); } catch (e) {} };
  const loadClientes = async () => { try { const res = await api.get('/api/admin/clientes', headers()); setClientes(res.data); } catch (e) {} };
  const loadWaitlist = async () => { try { const res = await api.get('/api/waitlist/admin', headers()); setWaitlistEntries(res.data); } catch (e) {} };
  const loadExtras = async () => { try { const res = await api.get('/api/extras', headers()); setExtras(res.data); } catch (e) {} };
  const loadConfigPago = async () => { try { const res = await api.get('/api/admin/config-pago', headers()); setConfigPago(res.data); setConfigPagoForm({ sena_monto: String(res.data.sena_monto), hold_minutos: String(res.data.hold_minutos), texto_checkout: res.data.texto_checkout || '' }); } catch (e) { showErr('Error cargando la configuración de cobros'); } };
  const loadRestricciones = async () => { try { const res = await api.get('/api/admin/restricciones', headers()); setRestricciones(res.data); } catch (e) {} };
  const loadPagos = async () => {
    try {
      const params = new URLSearchParams();
      Object.entries(filtroPagos).forEach(([k, v]) => { if (v) params.set(k, v); });
      params.set('pagina', String(paginaPagos));
      const res = await api.get(`/api/admin/pagos?${params.toString()}`, headers());
      setPagos(res.data.pagos || []);
      setPaginasPagos(res.data.paginas || 1);
    } catch (e) { setPagos([]); }
  };
  const loadReservasPendientes = async () => { try { const res = await api.get('/api/admin/reservas-pendientes', headers()); setReservasPendientes(res.data); } catch (e) { setReservasPendientes([]); } };
 
  const loadFichaCliente = async (telefono) => { setLoadingFicha(true); try { const res = await api.get(`/api/admin/clientes/${telefono}`, headers()); setFichaCliente(res.data); setClienteSeleccionado(telefono); } catch (e) { showErr('Error cargando ficha'); } finally { setLoadingFicha(false); } };
  const handleAgregarNota = async () => { if (!nuevaNota.trim() || !clienteSeleccionado) return; try { await api.post(`/api/admin/clientes/${clienteSeleccionado}/notas`, { texto: nuevaNota }, headers()); setNuevaNota(''); loadFichaCliente(clienteSeleccionado); showMsg('Nota agregada'); } catch (e) { showErr('Error al agregar nota'); } };
  const handleEliminarNota = async (notaId) => { if (!confirm('¿Eliminar esta nota?')) return; try { await api.delete(`/api/admin/clientes/${clienteSeleccionado}/notas/${notaId}`, headers()); loadFichaCliente(clienteSeleccionado); showMsg('Nota eliminada'); } catch (e) { showErr('Error'); } };

  // ── Cobros ───────────────────────────────────
  const patchConfigPago = async (cambios, msg) => {
    setGuardandoConfig(true);
    try {
      const res = await api.patch('/api/admin/config-pago', cambios, headers());
      setConfigPago(res.data);
      setConfigPagoForm({ sena_monto: String(res.data.sena_monto), hold_minutos: String(res.data.hold_minutos), texto_checkout: res.data.texto_checkout || '' });
      showMsg(msg);
    } catch (e) {
      showErr(e.response?.data?.error || 'Error al guardar');
      loadConfigPago(); // revertir el formulario a lo que quedó guardado
    } finally { setGuardandoConfig(false); }
  };

  const handleToggleCobro = async () => {
    const prendiendo = !configPago.cobro_activo;
    if (prendiendo && !confirm('Al activar el cobro, las clientas van a tener que pagar para confirmar su turno desde la web. ¿Confirmás?')) return;
    await patchConfigPago({ cobro_activo: prendiendo }, prendiendo ? 'Cobro activado' : 'Cobro desactivado');
  };

  const handleGuardarMontos = async () => {
    await patchConfigPago({
      sena_monto: parseFloat(configPagoForm.sena_monto),
      hold_minutos: parseInt(configPagoForm.hold_minutos),
      texto_checkout: configPagoForm.texto_checkout
    }, 'Configuración guardada');
  };

  const handleMarcarPagoTotal = async () => {
    if (!fichaCliente) return;
    try {
      await api.post('/api/admin/restricciones', {
        telefono: clienteSeleccionado,
        nombre: fichaCliente.cliente.nombre,
        apellido: fichaCliente.cliente.apellido,
        motivo: motivoRestriccion
      }, headers());
      setMotivoRestriccion('');
      loadFichaCliente(clienteSeleccionado);
      showMsg('La clienta abona el 100% por adelantado');
    } catch (e) { showErr(e.response?.data?.error || 'Error al marcar'); }
  };

  const handleReembolsar = async (pago) => {
    const quien = pago.turnos[0]?.cliente || pago.cliente_telefono;
    if (!confirm(`¿Reembolsar $${pago.monto.toLocaleString('es-AR')} a ${quien}?`)) return;
    if (!confirm('Esta acción devuelve el dinero por Mercado Pago y NO se puede deshacer. ¿Confirmás?')) return;
    try {
      await api.post(`/api/admin/pagos/${pago.id}/reembolsar`, {}, headers());
      showMsg('Reembolso realizado');
      loadPagos();
    } catch (e) { showErr(e.response?.data?.error || 'Error al reembolsar'); }
  };

  const handleQuitarPagoTotal = async (telefono) => {
    if (!confirm('¿Sacar a esta clienta de la lista de pago total? Vuelve a abonar solo la seña.')) return;
    try {
      await api.delete(`/api/admin/restricciones/${telefono}`, headers());
      if (clienteSeleccionado === telefono) loadFichaCliente(telefono);
      loadRestricciones();
      showMsg('Clienta quitada de la lista');
    } catch (e) { showErr('Error'); }
  };
  const handleCancelarTurno = async (turno) => {
    if (!confirm(`¿Cancelar el turno de ${turno.cliente_nombre} ${turno.cliente_apellido}?\n\nSe le enviará un WhatsApp avisándole.`)) return;
    try { await api.delete(`/api/admin/turnos/${turno.id}`, headers()); showMsg(`Turno de ${turno.cliente_nombre} cancelado`); setTurnoDetalle(null); loadTurnos(); } catch (err) { showErr(err.response?.data?.error || 'Error al cancelar'); }
  };
  const handleEliminarWaitlist = async (id) => { if (!confirm('¿Eliminar de la lista de espera?')) return; try { await api.delete(`/api/waitlist/${id}`, headers()); showMsg('Eliminado de waitlist'); loadWaitlist(); } catch (e) { showErr('Error'); } };
 
  const handleCrearExtra = async (e) => {
    e.preventDefault();
    if (!nuevoExtra.nombre || nuevoExtra.precio_pesos === '') { showErr('Completá nombre y precio'); return; }
    try {
      await api.post('/api/extras', { nombre: nuevoExtra.nombre, descripcion: nuevoExtra.descripcion, precio_pesos: parseFloat(nuevoExtra.precio_pesos), minutos_adicionales: parseInt(nuevoExtra.minutos_adicionales) || 0, servicios_ids: nuevoExtra.servicios_ids, destacado: !!nuevoExtra.destacado, precio_variable: !!nuevoExtra.precio_variable }, headers());
      setNuevoExtra({ nombre: '', descripcion: '', precio_pesos: '', minutos_adicionales: 0, servicios_ids: [], destacado: false, precio_variable: false });
      showMsg('Extra creado'); loadExtras();
    } catch (err) { showErr(err.response?.data?.error || 'Error al crear extra'); }
  };
  const handleEditarExtra = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/api/extras/${editandoExtra.id}`, { nombre: editandoExtra.nombre, descripcion: editandoExtra.descripcion, precio_pesos: parseFloat(editandoExtra.precio_pesos), minutos_adicionales: parseInt(editandoExtra.minutos_adicionales) || 0, servicios_ids: Array.isArray(editandoExtra.servicios_ids) ? editandoExtra.servicios_ids.map(n => parseInt(n)) : [], destacado: !!editandoExtra.destacado, precio_variable: !!editandoExtra.precio_variable }, headers());
      setEditandoExtra(null); showMsg('Extra actualizado'); loadExtras();
    } catch (err) { showErr('Error al actualizar'); }
  };
  const handleToggleDestacado = async (extra) => { try { await api.patch(`/api/extras/${extra.id}`, { destacado: !extra.destacado }, headers()); loadExtras(); } catch (e) { showErr('Error'); } };
  const handleDesactivarExtra = async (id) => { if (!confirm('¿Desactivar este extra? Ya no aparecerá para las clientas.')) return; try { await api.delete(`/api/extras/${id}`, headers()); showMsg('Extra desactivado'); loadExtras(); } catch (e) { showErr('Error'); } };
  const handleActivarExtra = async (id) => { try { await api.patch(`/api/extras/${id}`, { activo: true }, headers()); showMsg('Extra activado'); loadExtras(); } catch (e) { showErr('Error'); } };
 
  const showMsg = (msg) => { setMensaje(msg); setError(''); setTimeout(() => setMensaje(''), 3000); };
  const showErr = (msg) => { setError(msg); setMensaje(''); setTimeout(() => setError(''), 5000); };
 
  const handleLogin = async (e) => { e.preventDefault(); setLoginError(''); setLoading(true); try { const res = await api.post('/api/admin/login', { email, password }); setToken(res.data.token); localStorage.setItem('admin_token', res.data.token); } catch (err) { setLoginError(err.response?.data?.error || 'Error al iniciar sesión'); } finally { setLoading(false); } };
  const handleLogout = () => { setToken(null); localStorage.removeItem('admin_token'); };
 
  const handleCrearServicio = async (e) => {
    e.preventDefault();
    if (!nuevoServicio.profesional_id) { showErr('Elegí de qué profesional es el servicio'); return; }
    try {
      await api.post('/api/servicios', {
        ...nuevoServicio,
        profesional_id: parseInt(nuevoServicio.profesional_id),
        comision_pct: nuevoServicio.comision_pct === '' ? null : parseFloat(nuevoServicio.comision_pct)
      }, headers());
      setNuevoServicio(SERVICIO_VACIO);
      showMsg('Servicio creado');
      loadServicios();
    } catch (err) { showErr(err.response?.data?.error || 'Error'); }
  };
  const handleDesactivarServicio = async (id) => { if (!confirm('¿Desactivar este servicio? Ya no aparecerá para reservas.')) return; try { await api.patch(`/api/servicios/${id}`, { activo: false }, headers()); showMsg('Servicio desactivado'); loadServicios(); } catch (err) { showErr('Error al desactivar'); } };
  const handleEditarServicio = async (e) => { e.preventDefault(); try { await api.patch(`/api/servicios/${editandoServicio.id}`, { nombre: editandoServicio.nombre, duracion_minutos: parseInt(editandoServicio.duracion_minutos), precio_pesos: parseFloat(editandoServicio.precio_pesos), profesional_id: parseInt(editandoServicio.profesional_id), comision_pct: editandoServicio.comision_pct === '' || editandoServicio.comision_pct === null || editandoServicio.comision_pct === undefined ? null : parseFloat(editandoServicio.comision_pct), usa_camilla: !!editandoServicio.usa_camilla, intercalable: !!editandoServicio.intercalable, intercalar_desde_min: parseInt(editandoServicio.intercalar_desde_min) || 0, servicios_compatibles: Array.isArray(editandoServicio.servicios_compatibles) ? editandoServicio.servicios_compatibles.map(n => parseInt(n)) : [], max_simultaneos: parseInt(editandoServicio.max_simultaneos) || 2, incluye_nota: !!editandoServicio.incluye_nota, nota: editandoServicio.nota || null }, headers()); setEditandoServicio(null); showMsg('Servicio actualizado'); loadServicios(); } catch (err) { showErr('Error al actualizar'); } };
 
  const handleCrearRango = async (e) => { e.preventDefault(); if (!profHorarios) { showErr('Elegí una profesional'); return; } try { await api.post('/api/horarios', { ...nuevoRango, profesional_id: profHorarios }, headers()); showMsg(`Rango agregado a ${DIAS[nuevoRango.dia_semana]}`); loadHorarios(); } catch (err) { showErr('Error'); } };
  const handleEditarRango = async (id, campo, valor) => { try { await api.patch(`/api/horarios/${id}`, { [campo]: valor }, headers()); showMsg('Actualizado'); loadHorarios(); } catch (err) { showErr('Error'); } };
  // Una excepcion es una fila de horarios_config con fecha: ese dia se atiende
  // lo que diga, en vez del horario de siempre.
  const handleCrearExcepcion = async (e) => {
    e.preventDefault();
    if (!profHorarios) { showErr('Elegí una profesional'); return; }
    if (!nuevaExcepcion.fecha) { showErr('Elegí la fecha'); return; }
    try {
      await api.post('/api/horarios', { ...nuevaExcepcion, profesional_id: profHorarios }, headers());
      setNuevaExcepcion({ fecha: '', hora_inicio: '09:00', hora_fin: '20:00', espacio_entre_turnos_min: 10 });
      showMsg('Horario especial agregado');
      loadHorarios();
    } catch (err) {
      showErr(err.response?.data?.error || 'Error');
    }
  };

  const handleEliminarRango = async (id) => { if (!confirm('¿Eliminar?')) return; try { await api.delete(`/api/horarios/${id}`, headers()); showMsg('Eliminado'); loadHorarios(); } catch (err) { showErr('Error'); } };
 
  const handleCrearBloque = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        fecha: nuevoBloque.fecha,
        motivo: nuevoBloque.motivo,
        hora_inicio: nuevoBloque.todoElDia ? '' : nuevoBloque.hora_inicio,
        hora_fin: nuevoBloque.todoElDia ? '' : nuevoBloque.hora_fin,
        // '' = todo el estudio (null en la base). Con valor, cierra solo esa agenda.
        profesional_id: nuevoBloque.profesional_id || ''
      };
      await api.post('/api/horarios/bloques-cerrados', payload, headers());
      setNuevoBloque({ fecha: '', motivo: '', todoElDia: true, hora_inicio: '', hora_fin: '', profesional_id: '' });
      showMsg('Bloqueo agregado');
      loadBloques();
    } catch (err) { showErr(err.response?.data?.error || 'Error'); }
  };
  const handleEliminarBloque = async (id) => { try { await api.delete(`/api/horarios/bloques-cerrados/${id}`, headers()); showMsg('Eliminado'); loadBloques(); } catch (err) { showErr('Error'); } };
  const handleAbrirEdicionBloque = (b) => {
    setEditandoBloque({
      id: b.id,
      fecha: b.fecha.split('T')[0],
      motivo: b.motivo || '',
      todoElDia: !(b.hora_inicio && b.hora_fin),
      hora_inicio: b.hora_inicio || '',
      hora_fin: b.hora_fin || '',
      // '' es "todo el estudio", igual que en el form de alta. Se guarda como
      // string porque el value de un <select> siempre lo es.
      profesional_id: b.profesional_id === null || b.profesional_id === undefined ? '' : String(b.profesional_id)
    });
  };
  const handleEditarBloque = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        fecha: editandoBloque.fecha,
        motivo: editandoBloque.motivo,
        hora_inicio: editandoBloque.todoElDia ? '' : editandoBloque.hora_inicio,
        hora_fin: editandoBloque.todoElDia ? '' : editandoBloque.hora_fin,
        profesional_id: editandoBloque.profesional_id
      };
      await api.patch(`/api/horarios/bloques-cerrados/${editandoBloque.id}`, payload, headers());
      setEditandoBloque(null);
      showMsg('Bloqueo actualizado');
      loadBloques();
    } catch (err) { showErr(err.response?.data?.error || 'Error al actualizar'); }
  };
 
  const toggleExtraManual = (servicioId, ex) => {
    setExtrasManualElegidos(prev => {
      const actuales = prev[servicioId] || [];
      const nuevos = actuales.some(e => e.id === ex.id)
        ? actuales.filter(e => e.id !== ex.id)
        : [...actuales, ex];
      return { ...prev, [servicioId]: nuevos };
    });
    // Cambiar los extras puede cambiar la duración total: forzamos a re-elegir la hora
    setTurnoManual(tm => ({ ...tm, hora_inicio: '' }));
  };
 
  const handleCrearTurnoManual = async (e) => {
    e.preventDefault();
    try {
      const base = {
        nombre: turnoManual.nombre,
        apellido: turnoManual.apellido,
        telefono: turnoManual.telefono,
        fecha: turnoManual.fecha,
        hora_inicio: turnoManual.hora_inicio,
        notificar: turnoManual.notificar
      };
      const res = turnoManual.servicios_ids.length === 1
        ? await api.post('/api/admin/turnos', { ...base, servicio_id: turnoManual.servicios_ids[0], extras: (extrasManualElegidos[turnoManual.servicios_ids[0]] || []).map(e => e.id) }, headers())
        : await api.post('/api/admin/turnos/multi', { ...base, servicios: turnoManual.servicios_ids.map(id => ({ servicio_id: id, extras: (extrasManualElegidos[id] || []).map(e => e.id) })) }, headers());
      setTurnoManual({ nombre: '', apellido: '', telefono: '', servicios_ids: [], fecha: '', hora_inicio: '', notificar: true });
      setExtrasManualPorServicio({});
      setExtrasManualElegidos({});
      setMostrarFormTurno(false);
      showMsg(res.data.notificado === false ? 'Turno creado (sin avisar por WhatsApp)' : 'Turno creado');
      loadTurnos();
    } catch (err) { showErr(err.response?.data?.error || 'Error'); }
  };
 
  const handleAbrirEdicion = (turno) => {
    const fechaStr = turno.fecha.split('T')[0];
    setEditandoTurno({ id: turno.id, nombre: turno.cliente_nombre, apellido: turno.cliente_apellido, telefono: turno.cliente_telefono, servicio_id: String(turno.servicio_id), profesional_id: String(turno.profesional_id), extras_ids: turno.extras_ids || [], fecha: fechaStr, hora_inicio: turno.hora_inicio, grupo_reserva: turno.grupo_reserva || null, _origFecha: fechaStr, _origServicio: String(turno.servicio_id), _origHora: turno.hora_inicio });
  };
  const handleEditarTurno = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/api/admin/turnos/${editandoTurno.id}`, { nombre: editandoTurno.nombre, apellido: editandoTurno.apellido, telefono: editandoTurno.telefono, servicio_id: editandoTurno.servicio_id, profesional_id: editandoTurno.profesional_id, fecha: editandoTurno.fecha, hora_inicio: editandoTurno.hora_inicio }, headers());
      setEditandoTurno(null); setTurnoDetalle(null); showMsg('Turno actualizado'); loadTurnos();
    } catch (err) { showErr(err.response?.data?.error || 'Error al actualizar'); }
  };
 
  // Los turnos anteriores a esta fecha son pruebas del sistema y no cuentan en Métricas.
  const INICIO_METRICAS = '2026-07-01';
  const turnosMetricas = turnos.filter(t => String(t.fecha).split('T')[0] >= INICIO_METRICAS);
  const filtrarPorPeriodo = useCallback((items) => { const ahora = new Date(); return items.filter(t => { const fecha = fechaLocal(t.fecha); if (periodoMetricas === 'semana') { const hace7 = new Date(ahora); hace7.setDate(hace7.getDate() - 7); return fecha >= hace7; } if (periodoMetricas === 'mes') { return fecha.getMonth() === ahora.getMonth() && fecha.getFullYear() === ahora.getFullYear(); } return true; }); }, [periodoMetricas]);
  const turnosFiltrados = filtrarPorPeriodo(turnosMetricas);
  const confirmadosFiltrados = turnosFiltrados.filter(t => t.estado === 'confirmado');
  const canceladosFiltrados = turnosFiltrados.filter(t => t.estado === 'cancelado');
  const tasaCancelacion = turnosFiltrados.length > 0 ? ((canceladosFiltrados.length / turnosFiltrados.length) * 100).toFixed(1) : 0;
  const precioTurno = (t) => { const sv = t.servicio || servicios.find(s => s.id === t.servicio_id); const base = sv ? parseFloat(sv.precio_pesos) : 0; const ext = (t.extras || []).reduce((a, e) => a + (parseFloat(e.precio_pesos) || 0), 0); return (isNaN(base) ? 0 : base) + ext; };
  // ingresoEstudio y no precioTurno: si no, esta tarjeta mostraba la facturacion
  // de las otras profesionales como si fuera del estudio, y contradecia al
  // grafico de "Ingresos por mes" que esta justo abajo.
  // Lo que entra al estudio por un turno.
  //
  // Si la profesional no tiene comision por defecto, es la dueña: entra todo.
  // Si la tiene, ella le cobro a la clienta y al estudio solo le corresponde la
  // comision.
  //
  // El historico NO se mueve: los turnos que ya existian quedaron con
  // profesional_id = 1 (la dueña), y para ella la formula cae en la primera
  // rama y devuelve exactamente lo que devolvia antes.
  //
  // El || 0 evita que un turno sin comision_monto propague un NaN y rompa el
  // grafico entero.
  const ingresoEstudio = (t) => {
    if (t.profesional?.comision_pct_default == null) return precioTurno(t);
    // Un turno de una profesional con comision pero SIN comision registrada es
    // un turno anterior a que esa comision existiera: su plata fue del estudio.
    // Caer al precio y no a 0 evita que cargarle un porcentaje a la dueña del
    // estudio ponga en cero todo el historico del grafico.
    //
    // La liquidacion hace lo contrario a proposito (los deja afuera y los
    // informa aparte): son dos preguntas distintas. Aca es "cuanto entro al
    // estudio"; alla es "cuanto se le puede cobrar a ella".
    if (t.comision_monto === null || t.comision_monto === undefined) return precioTurno(t);
    return Number(t.comision_monto) || 0;
  };

  const ingresoEstimado = confirmadosFiltrados.reduce((sum, t) => sum + ingresoEstudio(t), 0);
  // ── Ingresos mes a mes (histórico completo, NO depende del filtro de período) ──
  const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const hoyM = new Date(); const claveMesActual = `${hoyM.getFullYear()}-${String(hoyM.getMonth() + 1).padStart(2, '0')}`;
// Volumen que paso por el estudio pero NO es plata del estudio.
  const facturadoPorTerceras = turnosMetricas
    .filter(t => t.estado === 'confirmado')
    .filter(t => t.profesional?.comision_pct_default != null)
    .reduce((s, t) => s + precioTurno(t), 0);

  const mesesMap = {}; turnosMetricas.filter(t => t.estado === 'confirmado').forEach(t => { const f = fechaLocal(t.fecha); const clave = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}`; if (!mesesMap[clave]) mesesMap[clave] = { clave, label: `${mesesNombres[f.getMonth()]} ${String(f.getFullYear()).slice(2)}`, total: 0, cantidad: 0 }; mesesMap[clave].total += ingresoEstudio(t); mesesMap[clave].cantidad++; });
  const mesesTodos = Object.values(mesesMap).sort((a, b) => a.clave.localeCompare(b.clave));
  const mesesHistoricos = mesesTodos.filter(m => m.clave <= claveMesActual);
  const mesesFuturos = mesesTodos.filter(m => m.clave > claveMesActual);
  const mesesCerrados = mesesHistoricos.filter(m => m.clave !== claveMesActual);
  const baseParaPromedio = mesesCerrados.length > 0 ? mesesCerrados : mesesHistoricos;
  const promedioMensual = baseParaPromedio.length > 0 ? baseParaPromedio.reduce((s, m) => s + m.total, 0) / baseParaPromedio.length : 0;
  const mesesGrafico = mesesHistoricos.slice(-12);
  const maxMes = Math.max(...mesesGrafico.map(m => m.total), 1);
  const mejorMes = mesesHistoricos.length > 0 ? mesesHistoricos.reduce((a, b) => (b.total > a.total ? b : a)) : null;
  const totalHistorico = mesesHistoricos.reduce((s, m) => s + m.total, 0);
  const agendadoFuturo = mesesFuturos.reduce((s, m) => s + m.total, 0);
  const servicioCount = {}; confirmadosFiltrados.forEach(t => { const s = servicios.find(s => s.id === t.servicio_id); servicioCount[s ? s.nombre : '?'] = (servicioCount[s ? s.nombre : '?'] || 0) + 1; });
  const topServicios = Object.entries(servicioCount).sort((a, b) => b[1] - a[1]).slice(0, 5); const maxServicio = topServicios[0]?.[1] || 1;
  const diasNombres = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']; const turnosPorDia = Array(7).fill(0); confirmadosFiltrados.forEach(t => { turnosPorDia[fechaLocal(t.fecha).getDay()]++; }); const maxDia = Math.max(...turnosPorDia, 1);
  const turnosPorHora = {}; confirmadosFiltrados.forEach(t => { const h = t.hora_inicio.split(':')[0]; turnosPorHora[h] = (turnosPorHora[h] || 0) + 1; }); const horasOrdenadas = Object.entries(turnosPorHora).sort((a, b) => b[1] - a[1]).slice(0, 5); const maxHora = horasOrdenadas[0]?.[1] || 1;
  const clienteMapM = {}; confirmadosFiltrados.forEach(t => { const k = t.cliente_telefono; if (!clienteMapM[k]) clienteMapM[k] = { nombre: `${t.cliente_nombre} ${t.cliente_apellido}`, telefono: k, visitas: 0 }; clienteMapM[k].visitas++; }); const topClientesM = Object.values(clienteMapM).sort((a, b) => b.visitas - a.visitas).slice(0, 5);
 
  const clientesFiltrados = clientes.filter(c => { if (!busquedaCliente) return true; const q = busquedaCliente.toLowerCase(); return c.nombre.toLowerCase().includes(q) || c.apellido.toLowerCase().includes(q) || c.telefono.includes(q); }).sort((a, b) => { if (ordenClientes === 'frecuencia') return b.totalConfirmados - a.totalConfirmados; if (ordenClientes === 'reciente') return new Date(b.ultimaVisita) - new Date(a.ultimaVisita); if (ordenClientes === 'gasto') return b.gastoTotal - a.gastoTotal; return 0; });
 
  const waitlistPorFecha = {};
  waitlistEntries.forEach(w => { const fechaKey = w.fecha.split('T')[0]; if (!waitlistPorFecha[fechaKey]) waitlistPorFecha[fechaKey] = []; waitlistPorFecha[fechaKey].push(w); });
 
  // LOGIN
  if (!token) { return ( <div className="max-w-sm mx-auto mt-16"><div className="text-center mb-8"><span className="text-4xl">🔐</span><h2 className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#8B6F5E] mt-3">Admin</h2></div><form onSubmit={handleLogin} className="card animate-fade-up">{loginError && <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg mb-4 text-sm">{loginError}</div>}<div className="space-y-4"><div><label className="text-sm text-[#A89585] mb-1 block">Email</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} className="input-field" required /></div><div><label className="text-sm text-[#A89585] mb-1 block">Contraseña</label><input type="password" value={password} onChange={e => setPassword(e.target.value)} className="input-field" required /></div><button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Entrando...' : 'Entrar'}</button></div></form></div> ); }
 
  const hoyStr = format(new Date(), 'yyyy-MM-dd');
  const turnosProximos = turnos.filter(t => t.fecha.split('T')[0] >= hoyStr && t.estado === 'confirmado').sort((a, b) => new Date(a.fecha) - new Date(b.fecha) || a.hora_inicio.localeCompare(b.hora_inicio));
  const turnosHoy = turnos.filter(t => t.fecha.split('T')[0] === hoyStr && t.estado === 'confirmado');
  // Solo la agenda que se esta viendo: cada profesional tiene sus propios
  // rangos y su propio espacio entre turnos.
  const horariosPorDia2 = {}; DIAS.forEach((_, idx) => { horariosPorDia2[idx] = horarios.filter(h => !h.fecha && h.dia_semana === idx && h.profesional_id === profHorarios); });
  // Dias puntuales con horario especial, de hoy en adelante y de la agenda que
  // se esta viendo. Agrupados por fecha porque una fecha puede tener varias franjas.
  const excepcionesPorFecha = horarios
    .filter(h => h.fecha && h.profesional_id === profHorarios && String(h.fecha).split('T')[0] >= hoyStr)
    .reduce((acc, h) => {
      const f = String(h.fecha).split('T')[0];
      (acc[f] = acc[f] || []).push(h);
      return acc;
    }, {});
 
  // La liquidación se calcula en vivo sobre los campos congelados de cada turno,
  // así que tocar un turno de un mes ya pasado cambia un número que Daniela
  // quizá ya le compartió a la profesional. No se bloquea: se avisa.
  const esDeMesAnterior = (fechaStr) => {
    if (!fechaStr) return false;
    const [anio, mes] = fechaStr.split('-').map(Number);
    const hoy = new Date();
    return anio < hoy.getFullYear() || (anio === hoy.getFullYear() && mes < hoy.getMonth() + 1);
  };

  // Cuando el turno queda en manos de quien no es la dueña del servicio, la
  // pantalla tiene que decirlo: si no, un turno de Noemí que muestra un servicio
  // de Daniela no se explica.
  // Las opciones del select incluyen a la profesional que el turno ya tiene,
  // aunque esté desactivada: si no, el select muestra seleccionada a otra y el
  // formulario miente sobre quién atiende. Asignarle un turno a una inactiva
  // sigue estando prohibido del lado del backend.
  const profesionalesParaEditar = (edit) => {
    const activas = profesionales.filter(p => p.activo);
    const laDelTurno = profesionales.find(p => String(p.id) === String(edit.profesional_id));
    return laDelTurno && !laDelTurno.activo ? [laDelTurno, ...activas] : activas;
  };

  const duenaDelServicio = (edit) => {
    const servicio = servicios.find(s => String(s.id) === String(edit.servicio_id));
    if (!servicio || String(servicio.profesional_id) === String(edit.profesional_id)) return null;
    return profesionales.find(p => p.id === servicio.profesional_id)?.nombre || null;
  };

  // La hora original ya no se reinserta a mano: el backend excluye del listado
  // el turno que se está editando, así que su propio horario aparece solo.
  //
  // El parche anterior no sabía nada de la agenda contra la que se iba a medir:
  // al cambiar la profesional seguía ofreciendo la hora original aunque la nueva
  // no atendiera ese día, y el turno entraba igual porque la transacción no mira
  // los rangos horarios.
  const opcionesHoraEdit = horariosEditTurno;
 
  const totalTurno = (turno) => {
    const base = parseFloat(turno.servicio?.precio_pesos || 0);
    const ex = (turno.extras || []).reduce((s, e) => s + parseFloat(e.precio_pesos || 0), 0);
    return base + ex;
  };
 
  // ── Calendario de turnos (semana / día, estilo Google Calendar) ───────────────────
  // En el alta manual, en cuanto se elige un servicio los de las otras
  // profesionales desaparecen: el backend rechaza las reservas mixtas, asi que
  // mejor que Daniela no pueda armarlas.
  const profesionalDelManual = (() => {
    const primero = turnoManual.servicios_ids[0];
    if (!primero) return null;
    return servicios.find(s => String(s.id) === String(primero))?.profesional_id ?? null;
  })();
  const serviciosManualDisponibles = servicios
    .filter(s => s.activo)
    .filter(s => profesionalDelManual === null || s.profesional_id === profesionalDelManual);

  const turnosPorFechaCal = {};
  // filtroProfesional null = las dos agendas juntas, que es la vista por defecto.
  turnos
    .filter(t => t.estado === 'confirmado')
    .filter(t => filtroProfesional === null || t.profesional_id === filtroProfesional)
    .forEach(t => { const key = t.fecha.split('T')[0]; (turnosPorFechaCal[key] = turnosPorFechaCal[key] || []).push(t); });
 
  // Mismo criterio que los turnos de arriba: filtroProfesional null = todas las
  // agendas juntas. Un bloqueo del estudio entero (profesional_id null) se
  // pinta siempre; el de una profesional, solo cuando se la esta mirando. Sin
  // esto, filtrar por una mostraba igual los bloqueos de las otras.
  const bloquesPorFechaCal = {};
  bloques
    .filter(b => filtroProfesional === null || b.profesional_id === null || b.profesional_id === filtroProfesional)
    .forEach(b => { const key = b.fecha.split('T')[0]; (bloquesPorFechaCal[key] = bloquesPorFechaCal[key] || []).push(b); });
 
  const horaAMinCal = (h) => { const [hh, mm] = h.split(':').map(Number); return hh * 60 + mm; };
  const minAHoraCal = (m) => `${Math.floor(m / 60).toString().padStart(2, '0')}:00`;
 
  // Rango horario visible en la grilla: toma el horario más temprano/tardío configurado
  // (redondeado a la hora), con 09:00–20:00 como respaldo si todavía no hay horarios cargados.
  const horasAbiertas = horarios.filter(h => h.abierto !== false);
  const inicioMinCal = horasAbiertas.length > 0 ? Math.min(...horasAbiertas.map(h => horaAMinCal(h.hora_inicio))) : 9 * 60;
  const finMinCal = horasAbiertas.length > 0 ? Math.max(...horasAbiertas.map(h => horaAMinCal(h.hora_fin))) : 20 * 60;
  const GRID_INICIO = Math.floor(inicioMinCal / 60) * 60;
  const GRID_FIN = Math.min(24 * 60, Math.ceil(finMinCal / 60) * 60);
  const PX_MIN = 1.2; // 72px por hora
  const ALTURA_GRID = (GRID_FIN - GRID_INICIO) * PX_MIN;
  const horasEje = []; for (let m = GRID_INICIO; m <= GRID_FIN; m += 60) horasEje.push(m);
 
  // Colores estables por servicio (mismo servicio = mismo color siempre)
  const PALETA_CAL = ['#8B6F5E', '#6B8F6B', '#7C93C4', '#C4837C', '#B08FC4', '#C4A857', '#5FA8A0', '#C46B95'];
  const colorServicioCal = (servicioId) => PALETA_CAL[servicioId % PALETA_CAL.length];
  // Con dos agendas en paralelo, lo que hay que distinguir de un vistazo es de
  // quien es cada columna, no que servicio es.
  const PALETA_PROF = ['#8B6F5E', '#7C93C4', '#6B8F6B', '#C4837C', '#B08FC4'];
  const colorProfesionalCal = (t) => {
    const idx = profesionales.findIndex(p => p.id === t.profesional_id);
    return idx >= 0 ? PALETA_PROF[idx % PALETA_PROF.length] : colorServicioCal(t.servicio_id);
  };
 
  // Asigna "carriles" a turnos solapados dentro de un mismo día, para mostrarlos lado a lado
  // (ej. servicios intercalados de un mismo grupo_reserva, o dos clientas distintas a la misma hora)
  const layoutTurnosDia = (arr) => {
    const eventos = [...arr].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio)).map(t => ({ ...t, _fin: t.hora_fin || t.hora_inicio }));
    const columnas = [];
    eventos.forEach(ev => {
      let colocado = false;
      for (const col of columnas) {
        if (col[col.length - 1]._fin <= ev.hora_inicio) { col.push(ev); colocado = true; break; }
      }
      if (!colocado) columnas.push([ev]);
    });
    const totalCols = columnas.length || 1;
    columnas.forEach((col, colIdx) => col.forEach(ev => { ev._col = colIdx; ev._totalCols = totalCols; }));
    return eventos;
  };
 
  const inicioSemanaCal = startOfWeek(fechaCalendario, { weekStartsOn: 1 });
  const diasVisiblesCal = vistaCalendario === 'semana'
    ? Array.from({ length: 7 }).map((_, i) => addDays(inicioSemanaCal, i))
    : [fechaCalendario];
 
  // Tarjeta de turno reutilizable (con edición inline, extras y total)
  // Se apaga cuando la clienta no vino: el turno sigue confirmado pero no entra
  // en la liquidacion de la profesional.
  const handleLiquidable = async (turno, valor) => {
    try {
      await api.patch(`/api/admin/turnos/${turno.id}/liquidable`, { liquidable: valor }, headers());
      showMsg(valor ? 'El turno vuelve a liquidarse' : 'El turno queda fuera de la liquidación');
      loadTurnos();
    } catch { showErr('Error'); }
  };

  const renderTurnoCard = (turno) => (
    <div key={turno.id} className="card">{editandoTurno?.id === turno.id ? (
      <form onSubmit={handleEditarTurno} className="space-y-4">
        <div className="flex items-center justify-between"><h3 className="font-semibold text-[#8B6F5E]">Editar turno</h3><button type="button" onClick={() => setEditandoTurno(null)} className="text-xs text-[#A89585] hover:text-[#8B6F5E] cursor-pointer">✕ Cerrar</button></div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label className="text-xs text-[#A89585] mb-1 block">Nombre</label><input type="text" value={editandoTurno.nombre} onChange={e => setEditandoTurno({...editandoTurno, nombre: e.target.value})} className="input-field" required /></div>
          <div><label className="text-xs text-[#A89585] mb-1 block">Apellido</label><input type="text" value={editandoTurno.apellido} onChange={e => setEditandoTurno({...editandoTurno, apellido: e.target.value})} className="input-field" required /></div>
          <div><label className="text-xs text-[#A89585] mb-1 block">Teléfono</label><input type="tel" value={editandoTurno.telefono} onChange={e => setEditandoTurno({...editandoTurno, telefono: e.target.value.replace(/\D/g,'').slice(0,10)})} placeholder="1123456789" className="input-field" maxLength={10} required /></div>
        </div>
        {editandoTurno.grupo_reserva && (
          <p className="text-xs text-[#A89585]">Este turno es parte de una reserva de varios servicios, así que no se puede pasar a otra profesional.</p>
        )}
        {/* Se mira la fecha ORIGINAL: si el turno se corre a otro mes, el aviso
            tiene que seguir ahí, porque es justo cuando se va de la liquidación
            del mes en el que estaba. */}
        {esDeMesAnterior(editandoTurno._origFecha) && (
          <p className="text-xs text-[#C47070] bg-[#FBEAEA] rounded-lg px-3 py-2">⚠️ Es un turno de un mes anterior. Si le cambiás la profesional o el servicio, cambia la liquidación de ese mes, que quizá ya compartiste.</p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {/* La profesional se elige aparte del servicio: un turno puede quedar
              en manos de quien no es la dueña del servicio, que es justamente
              para lo que sirve reasignar. */}
          <div><label className="text-xs text-[#A89585] mb-1 block">Profesional</label><select value={editandoTurno.profesional_id} onChange={e => setEditandoTurno({...editandoTurno, profesional_id: e.target.value, hora_inicio: ''})} disabled={!!editandoTurno.grupo_reserva} className="input-field" required>{profesionalesParaEditar(editandoTurno).map(p => <option key={p.id} value={p.id}>{p.nombre}{p.activo ? '' : ' (inactiva)'}</option>)}</select></div>
          {/* Cambiar el servicio arrastra la profesional a su dueña, que es lo
              que este formulario hacía antes de que el select existiera. Si
              Daniela quiere a otra, lo dice en el select de al lado: así el
              camino viejo sigue funcionando y la comisión no cambia de manos
              sin que nadie lo haya pedido. */}
          <div><label className="text-xs text-[#A89585] mb-1 block">Servicio</label><select value={editandoTurno.servicio_id} onChange={e => { const elegido = servicios.find(s => String(s.id) === e.target.value); setEditandoTurno({...editandoTurno, servicio_id: e.target.value, profesional_id: elegido ? String(elegido.profesional_id) : editandoTurno.profesional_id, hora_inicio: ''}); }} className="input-field" required><option value="">Seleccionar...</option>{servicios.filter(s => s.activo).map(s => <option key={s.id} value={s.id}>{s.nombre} ({s.duracion_minutos}min - ${s.precio_pesos})</option>)}</select>{duenaDelServicio(editandoTurno) && <span className="text-xs text-[#A89585] mt-1 block">servicio de {duenaDelServicio(editandoTurno)}</span>}</div>
          <div><label className="text-xs text-[#A89585] mb-1 block">Fecha</label><input type="date" value={editandoTurno.fecha} onChange={e => setEditandoTurno({...editandoTurno, fecha: e.target.value, hora_inicio: ''})} className="input-field" required /></div>
          <div><label className="text-xs text-[#A89585] mb-1 block">Hora</label><select value={editandoTurno.hora_inicio} onChange={e => setEditandoTurno({...editandoTurno, hora_inicio: e.target.value})} className="input-field" required><option value="">Seleccionar...</option>{opcionesHoraEdit.map(h => <option key={h.hora_inicio} value={h.hora_inicio}>{h.hora_inicio}{h.hora_fin ? ` - ${h.hora_fin}` : ''}</option>)}</select>{editandoTurno.fecha && editandoTurno.servicio_id && opcionesHoraEdit.length === 0 && <p className="text-xs text-[#C47070] mt-1">Sin horarios</p>}</div>
        </div>
        <div className="flex gap-2"><button type="submit" disabled={!editandoTurno.hora_inicio} className="btn-primary">Guardar cambios</button><button type="button" onClick={() => setEditandoTurno(null)} className="px-3 py-2 border border-[#E8DDD3] rounded-lg text-sm text-[#8B6F5E] cursor-pointer">Cancelar</button></div>
      </form>
    ) : (
      <div className="flex items-center justify-between"><div><p className="font-semibold">{turno.cliente_nombre} {turno.cliente_apellido}</p><p className="text-sm text-[#8B6F5E]">{format(fechaLocal(turno.fecha), "EEE d MMM", {locale: es})} · {turno.hora_inicio} hs</p><p className="text-xs text-[#A89585]">{turno.servicio?.nombre}{turno.profesional?.nombre ? ` · ${turno.profesional.nombre}` : ''}</p>{turno.extras && turno.extras.length > 0 && (<p className="text-xs text-[#6B8F6B] font-medium mt-0.5">✨ {turno.extras.map(e => e.nombre).join(', ')} · Total ${totalTurno(turno).toLocaleString('es-AR')}</p>)}</div><div className="text-right"><p className="text-xs text-[#A89585]">{turno.cliente_telefono}</p><div className="flex gap-2 mt-1 justify-end"><span className="text-xs px-2 py-0.5 rounded-full bg-[#E8F5E8] text-[#6B8F6B]">confirmado</span>{turno.origen === 'manual' && <span className="text-xs px-2 py-0.5 rounded-full bg-[#F5F0EB] text-[#A89585]">manual</span>}</div>{turno.profesional?.comision_pct_default !== null && turno.profesional && (<div className="mt-1"><label className="text-xs text-[#A89585] flex items-center gap-1 justify-end cursor-pointer"><input type="checkbox" checked={turno.liquidable !== false} onChange={e => handleLiquidable(turno, e.target.checked)} className="w-3 h-3 accent-[#8B6F5E]" />se liquida</label></div>)}<div className="flex gap-3 justify-end mt-2"><button onClick={() => handleAbrirEdicion(turno)} className="text-xs text-[#8B6F5E] hover:underline cursor-pointer">Editar</button><button onClick={() => handleCancelarTurno(turno)} className="text-xs text-[#C47070] hover:underline cursor-pointer">Cancelar turno</button></div></div></div>
    )}</div>
  );
 
  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h2 className="font-[family-name:var(--font-playfair)] text-3xl font-bold text-[#8B6F5E]">Dashboard</h2>
        <button onClick={handleLogout} className="text-sm text-[#A89585] hover:text-[#8B6F5E] cursor-pointer">Cerrar sesión</button>
      </div>
      {mensaje && <div className="bg-green-50 border border-green-200 text-green-700 p-3 rounded-lg mb-4 text-sm animate-fade-up">{mensaje}</div>}
      {error && <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg mb-4 text-sm animate-fade-up">{error}</div>}
 
      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="card text-center"><p className="text-2xl font-bold text-[#8B6F5E]">{turnosHoy.length}</p><p className="text-xs text-[#A89585]">Turnos hoy</p></div>
        <div className="card text-center"><p className="text-2xl font-bold text-[#8B6F5E]">{turnosProximos.length}</p><p className="text-xs text-[#A89585]">Próximos</p></div>
        <div className="card text-center"><p className="text-2xl font-bold text-[#8B6F5E]">{servicios.length}</p><p className="text-xs text-[#A89585]">Servicios</p></div>
      </div>
 
      <div className="flex gap-1 bg-[#F5F0EB] rounded-lg p-1 mb-6 flex-wrap">
        {[{id:'turnos',label:'📋 Turnos'},{id:'servicios',label:'💅 Servicios'},{id:'extras',label:'✨ Extras'},{id:'horarios',label:'🕐 Horarios'},{id:'bloques',label:'🚫 Bloqueos'},{id:'cobros',label:'💳 Cobros'},{id:'metricas',label:'📊 Métricas'},{id:'equipo',label:'👥 Equipo'},{id:'clientes',label:'👤 Clientes'},{id:'waitlist',label:'🔔 Waitlist'}].map(t => (
          <button key={t.id} onClick={() => { setTab(t.id); setClienteSeleccionado(null); setFichaCliente(null); }} className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-colors cursor-pointer ${tab === t.id ? 'bg-white text-[#8B6F5E] shadow-sm' : 'text-[#A89585]'}`}>{t.label}</button>
        ))}
      </div>
 
      {/* TURNOS */}
      {tab === 'turnos' && (<div className="animate-fade-up">
        <div className="mb-6"><button onClick={() => setMostrarFormTurno(!mostrarFormTurno)} className={`btn-primary ${mostrarFormTurno ? 'opacity-70' : ''}`}>{mostrarFormTurno ? '✕ Cancelar' : '➕ Agregar turno manual'}</button></div>
        {mostrarFormTurno && (<div className="card mb-6"><h3 className="font-semibold mb-4 text-[#8B6F5E]">Nuevo turno manual</h3><form onSubmit={handleCrearTurnoManual} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div><label className="text-xs text-[#A89585] mb-1 block">Nombre</label><input type="text" value={turnoManual.nombre} onChange={e => setTurnoManual({...turnoManual, nombre: e.target.value})} className="input-field" required /></div>
            <div><label className="text-xs text-[#A89585] mb-1 block">Apellido</label><input type="text" value={turnoManual.apellido} onChange={e => setTurnoManual({...turnoManual, apellido: e.target.value})} className="input-field" required /></div>
            <div><label className="text-xs text-[#A89585] mb-1 block">Teléfono</label><input type="tel" value={turnoManual.telefono} onChange={e => setTurnoManual({...turnoManual, telefono: e.target.value.replace(/\D/g,'').slice(0,10)})} placeholder="1123456789" className="input-field" maxLength={10} required /></div>
          </div>
          <div>
            <label className="text-xs text-[#A89585] mb-2 block">Servicios (elegí uno o varios)</label>
            <div className="flex flex-wrap gap-2">
              {/* Una reserva es de una sola profesional. En cuanto se elige un
                  servicio, los de las demas quedan fuera: asi no se puede armar
                  una reserva mixta que el backend va a rechazar. */}
              {serviciosManualDisponibles.map(s => {
                const idStr = String(s.id);
                const checked = turnoManual.servicios_ids.includes(idStr);
                return (
                  <label key={s.id} className={`px-3 py-1.5 rounded-full text-xs cursor-pointer border ${checked ? 'bg-[#8B6F5E] text-white border-[#8B6F5E]' : 'bg-white text-[#8B6F5E] border-[#E8DDD3]'}`}>
                    <input type="checkbox" checked={checked} onChange={e => {
                      const next = e.target.checked ? [...turnoManual.servicios_ids, idStr] : turnoManual.servicios_ids.filter(id => id !== idStr);
                      setTurnoManual({...turnoManual, servicios_ids: next, hora_inicio: ''});
                    }} className="hidden" />
                    {s.nombre} ({s.duracion_minutos}min - ${s.precio_pesos})
                  </label>
                );
              })}
            </div>
            {turnoManual.servicios_ids.length > 1 && (
              <p className="text-xs text-[#6B8F6B] mt-2">✨ Si alguno de estos servicios está configurado como compatible con otro (ej. PRP + Pies), se van a agendar en simultáneo sin sumar tiempo.</p>
            )}
          </div>
          {Object.values(extrasManualPorServicio).some(arr => arr.length > 0) && (
            <div>
              <label className="text-xs text-[#A89585] mb-2 block">✨ Extras (opcional)</label>
              <div className="space-y-3">
                {turnoManual.servicios_ids.map(sid => {
                  const disponibles = extrasManualPorServicio[sid] || [];
                  if (disponibles.length === 0) return null;
                  const servicioNombre = servicios.find(s => String(s.id) === String(sid))?.nombre;
                  return (
                    <div key={sid}>
                      {turnoManual.servicios_ids.length > 1 && (
                        <p className="text-xs font-medium text-[#8B6F5E] mb-1">{servicioNombre}</p>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {disponibles.map(ex => {
                          const checked = (extrasManualElegidos[sid] || []).some(e => e.id === ex.id);
                          return (
                            <label key={ex.id} className={`px-3 py-1.5 rounded-full text-xs cursor-pointer border ${checked ? 'bg-[#8B6F5E] text-white border-[#8B6F5E]' : 'bg-white text-[#8B6F5E] border-[#E8DDD3]'}`}>
                              <input type="checkbox" checked={checked} onChange={() => toggleExtraManual(sid, ex)} className="hidden" />
                              {ex.nombre} ({ex.precio_variable ? `desde $${ex.precio_pesos}` : `+$${ex.precio_pesos}`}{ex.minutos_adicionales > 0 ? `, +${ex.minutos_adicionales}min` : ''})
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="text-xs text-[#A89585] mb-1 block">Fecha</label><input type="date" value={turnoManual.fecha} onChange={e => setTurnoManual({...turnoManual, fecha: e.target.value, hora_inicio: ''})} className="input-field" required /></div>
            <div><label className="text-xs text-[#A89585] mb-1 block">Hora</label><select value={turnoManual.hora_inicio} onChange={e => setTurnoManual({...turnoManual, hora_inicio: e.target.value})} className="input-field" required><option value="">Seleccionar...</option>{horariosDisponibles.map(h => <option key={h.hora_inicio} value={h.hora_inicio}>{h.hora_inicio} - {h.hora_fin}</option>)}</select>{turnoManual.fecha && turnoManual.servicios_ids.length > 0 && horariosDisponibles.length === 0 && <p className="text-xs text-[#C47070] mt-1">Sin horarios</p>}</div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={turnoManual.notificar} onChange={e => setTurnoManual({...turnoManual, notificar: e.target.checked})} className="w-4 h-4 accent-[#8B6F5E]" /><span className="text-sm text-[#8B6F5E]">📲 Avisar por WhatsApp a la clienta</span></label>
          <button type="submit" disabled={!turnoManual.hora_inicio || turnoManual.servicios_ids.length === 0} className="btn-primary">Crear turno</button>
        </form></div>)}
 
        {/* Calendario semana / día */}
        <div className="card mb-4">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <button onClick={() => setFechaCalendario(f => vistaCalendario === 'semana' ? addWeeks(f, -1) : addDays(f, -1))} className="w-9 h-9 rounded-lg border border-[#E8DDD3] text-[#8B6F5E] text-lg flex items-center justify-center hover:border-[#8B6F5E] cursor-pointer">‹</button>
              <button onClick={() => { const d = new Date(); d.setHours(0, 0, 0, 0); setFechaCalendario(d); }} className="px-3 h-9 rounded-lg border border-[#E8DDD3] text-xs font-medium text-[#8B6F5E] hover:border-[#8B6F5E] cursor-pointer">Hoy</button>
              <button onClick={() => setFechaCalendario(f => vistaCalendario === 'semana' ? addWeeks(f, 1) : addDays(f, 1))} className="w-9 h-9 rounded-lg border border-[#E8DDD3] text-[#8B6F5E] text-lg flex items-center justify-center hover:border-[#8B6F5E] cursor-pointer">›</button>
              <h3 className="font-semibold text-[#8B6F5E] capitalize ml-1">
                {vistaCalendario === 'semana'
                  ? `${format(inicioSemanaCal, "d MMM", { locale: es })} – ${format(addDays(inicioSemanaCal, 6), "d MMM yyyy", { locale: es })}`
                  : format(fechaCalendario, "EEEE d 'de' MMMM", { locale: es })}
              </h3>
            </div>
            <div className="flex gap-1 bg-[#F5F0EB] rounded-lg p-1">
              <button onClick={() => setVistaCalendario('semana')} className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${vistaCalendario === 'semana' ? 'bg-white text-[#8B6F5E] shadow-sm' : 'text-[#A89585]'}`}>Semana</button>
              <button onClick={() => setVistaCalendario('dia')} className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${vistaCalendario === 'dia' ? 'bg-white text-[#8B6F5E] shadow-sm' : 'text-[#A89585]'}`}>Día</button>
            </div>
            {profesionales.filter(p => p.activo).length > 1 && (
              <div className="flex gap-1 bg-[#F5F0EB] rounded-lg p-1">
                <button onClick={() => setFiltroProfesional(null)} className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${filtroProfesional === null ? 'bg-white text-[#8B6F5E] shadow-sm' : 'text-[#A89585]'}`}>Todas</button>
                {profesionales.filter(p => p.activo).map((p, i) => (
                  <button key={p.id} onClick={() => setFiltroProfesional(p.id)} className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer flex items-center gap-1.5 ${filtroProfesional === p.id ? 'bg-white text-[#8B6F5E] shadow-sm' : 'text-[#A89585]'}`}>
                    <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: PALETA_PROF[i % PALETA_PROF.length] }} />
                    {p.nombre}
                  </button>
                ))}
              </div>
            )}
          </div>
 
          <div className="overflow-x-auto">
            <div className="flex" style={{ minWidth: vistaCalendario === 'semana' ? '640px' : '260px' }}>
              {/* Eje de horas */}
              <div className="shrink-0 w-12 text-right pr-2">
                <div style={{ height: '30px' }} />
                {horasEje.map(m => (
                  <div key={m} style={{ height: `${PX_MIN * 60}px` }} className="text-[10px] text-[#A89585] -translate-y-2">{minAHoraCal(m)}</div>
                ))}
              </div>
 
              {/* Columnas de días */}
              <div className="flex-1 grid" style={{ gridTemplateColumns: `repeat(${diasVisiblesCal.length}, minmax(0, 1fr))` }}>
                {diasVisiblesCal.map(dia => {
                  const key = format(dia, 'yyyy-MM-dd');
                  const esHoy = key === hoyStr;
                  const eventosDia = layoutTurnosDia(turnosPorFechaCal[key] || []);
                  const bloqueosDia = bloquesPorFechaCal[key] || [];
                  const bloqueoCompleto = bloqueosDia.find(b => !b.hora_inicio || !b.hora_fin);
                  return (
                    <div key={key} className="border-l border-[#F0E9E1] first:border-l-0 relative">
                      <div className={`h-[30px] flex flex-col items-center justify-center ${esHoy ? 'text-[#8B6F5E] font-bold' : bloqueoCompleto ? 'text-[#C47070]' : 'text-[#A89585]'}`}>
                        <span className="text-[10px] uppercase leading-none">{format(dia, 'EEE', { locale: es })}</span>
                        <span className={`text-xs leading-none mt-0.5 ${esHoy ? 'bg-[#8B6F5E] text-white rounded-full w-5 h-5 flex items-center justify-center' : ''}`}>{format(dia, 'd')}</span>
                      </div>
                      <div className="relative" style={{ height: `${ALTURA_GRID}px` }}>
                        {horasEje.map(m => (
                          <div key={m} className="absolute left-0 right-0 border-t border-[#F5F0EB]" style={{ top: `${(m - GRID_INICIO) * PX_MIN}px` }} />
                        ))}
                        {bloqueoCompleto && (
                          <button onClick={() => { if (confirm(`¿Eliminar el bloqueo${bloqueoCompleto.motivo ? ` de "${bloqueoCompleto.motivo}"` : ''}?`)) handleEliminarBloque(bloqueoCompleto.id); }}
                            className="absolute inset-0 z-0 flex items-start justify-center pt-2 cursor-pointer"
                            style={{ backgroundImage: 'repeating-linear-gradient(45deg, rgba(196,112,112,0.12), rgba(196,112,112,0.12) 6px, rgba(196,112,112,0.22) 6px, rgba(196,112,112,0.22) 12px)' }}
                            title="Tocá para eliminar el bloqueo">
                            <span className="text-[9px] font-semibold text-[#C47070] bg-white/80 rounded px-1.5 py-0.5">🚫 {bloqueoCompleto.motivo || 'Bloqueado'}</span>
                          </button>
                        )}
                        {!bloqueoCompleto && bloqueosDia.filter(b => b.hora_inicio && b.hora_fin).map(b => {
                          const top = Math.max((horaAMinCal(b.hora_inicio) - GRID_INICIO) * PX_MIN, 0);
                          const altura = Math.max((horaAMinCal(b.hora_fin) - horaAMinCal(b.hora_inicio)) * PX_MIN, 14);
                          return (
                            <button key={b.id} onClick={() => { if (confirm(`¿Eliminar el bloqueo de ${b.hora_inicio} a ${b.hora_fin}${b.motivo ? ` (${b.motivo})` : ''}?`)) handleEliminarBloque(b.id); }}
                              className="absolute left-0 right-0 z-0 rounded-sm px-1 py-0.5 text-left cursor-pointer overflow-hidden"
                              style={{ top: `${top}px`, height: `${altura}px`, backgroundImage: 'repeating-linear-gradient(45deg, rgba(196,112,112,0.18), rgba(196,112,112,0.18) 6px, rgba(196,112,112,0.3) 6px, rgba(196,112,112,0.3) 12px)', border: '1px solid rgba(196,112,112,0.4)' }}
                              title={`Bloqueado${b.motivo ? `: ${b.motivo}` : ''}`}>
                              <span className="text-[9px] font-semibold text-[#C47070] truncate block">🚫 {b.motivo || 'Bloqueado'}</span>
                            </button>
                          );
                        })}
                        {eventosDia.map(ev => {
                          const top = (horaAMinCal(ev.hora_inicio) - GRID_INICIO) * PX_MIN;
                          const altura = Math.max((horaAMinCal(ev.hora_fin || ev.hora_inicio) - horaAMinCal(ev.hora_inicio)) * PX_MIN, 18);
                          const anchoPct = 100 / ev._totalCols;
                          return (
                            <button key={ev.id} onClick={() => setTurnoDetalle(ev)}
                              className="absolute z-10 rounded-md px-1.5 py-0.5 text-left text-white text-[10px] leading-tight overflow-hidden shadow-sm cursor-pointer hover:brightness-95"
                              style={{ top: `${top}px`, height: `${altura}px`, left: `${ev._col * anchoPct}%`, width: `calc(${anchoPct}% - 2px)`, backgroundColor: colorProfesionalCal(ev) }}>
                              <p className="font-semibold truncate">{ev.hora_inicio} {ev.cliente_nombre}</p>
                              {altura > 28 && <p className="truncate opacity-90">{ev.servicio?.nombre}</p>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <p className="text-xs text-[#A89585] mt-3 text-center">Tocá un turno para ver el detalle o editarlo</p>
        </div>
 
        {/* Modal de detalle / edición de turno */}
        {turnoDetalle && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50 animate-fade-up" onClick={() => { setTurnoDetalle(null); setEditandoTurno(null); }}>
            <div className="max-w-lg w-full" onClick={e => e.stopPropagation()}>
              {renderTurnoCard(turnos.find(t => t.id === turnoDetalle.id) || turnoDetalle)}
              <button onClick={() => { setTurnoDetalle(null); setEditandoTurno(null); }} className="mt-3 w-full text-center text-xs text-white/80 hover:text-white cursor-pointer">✕ Cerrar</button>
            </div>
          </div>
        )}
      </div>)}
 
      {/* SERVICIOS */}
      {tab === 'servicios' && (<div className="animate-fade-up">
        <div className="card mb-6">
          <h3 className="font-semibold mb-4 text-[#8B6F5E]">➕ Nuevo servicio</h3>
          <form onSubmit={handleCrearServicio} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div><label className="text-xs text-[#A89585] mb-1 block">Nombre</label><input type="text" value={nuevoServicio.nombre} onChange={e => setNuevoServicio({...nuevoServicio, nombre: e.target.value})} placeholder="Ej: Manicura gel" className="input-field" required /></div>
              <div><label className="text-xs text-[#A89585] mb-1 block">Duración (min)</label><input type="number" value={nuevoServicio.duracion_minutos} onChange={e => setNuevoServicio({...nuevoServicio, duracion_minutos: parseInt(e.target.value)||0})} min="15" step="15" className="input-field" required /></div>
              <div><label className="text-xs text-[#A89585] mb-1 block">Precio ($)</label><input type="number" value={nuevoServicio.precio_pesos} onChange={e => setNuevoServicio({...nuevoServicio, precio_pesos: e.target.value})} placeholder="500" className="input-field" required /></div>
              <div><label className="text-xs text-[#A89585] mb-1 block">Profesional</label><select value={nuevoServicio.profesional_id ?? ''} onChange={e => setNuevoServicio({...nuevoServicio, profesional_id: e.target.value})} className="input-field" required><option value="">Seleccionar...</option>{profesionales.filter(p => p.activo).map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
              {profesionales.find(p => String(p.id) === String(nuevoServicio.profesional_id))?.comision_pct_default !== null && nuevoServicio.profesional_id && (
                <div><label className="text-xs text-[#A89585] mb-1 block">Comisión (%)</label><input type="number" value={nuevoServicio.comision_pct ?? ''} onChange={e => setNuevoServicio({...nuevoServicio, comision_pct: e.target.value})} min="0" max="100" step="0.5" placeholder="hereda" className="input-field" /></div>
              )}
              <div className="flex items-end"><button type="submit" className="btn-primary w-full">Crear</button></div>
            </div>
            <div>
              <label className="flex items-center gap-2 cursor-pointer mb-2">
                <input type="checkbox" checked={nuevoServicio.incluye_nota} onChange={e => setNuevoServicio({...nuevoServicio, incluye_nota: e.target.checked})} className="w-4 h-4 accent-[#8B6F5E]" />
                <span className="text-sm font-medium text-[#8B6F5E]">Incluye nota informativa para clientas</span>
              </label>
              {nuevoServicio.incluye_nota && (
                <div className="pl-6">
                  <input type="text" value={nuevoServicio.nota} onChange={e => setNuevoServicio({...nuevoServicio, nota: e.target.value})} placeholder="Ej: Incluye 2 diseños simples de uñas" className="input-field" />
                  <p className="text-xs text-[#A89585] mt-1">Se muestra a la clienta al reservar y se le recuerda por WhatsApp.</p>
                </div>
              )}
            </div>
            <div className="border-t border-[#F5F0EB] pt-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" aria-describedby="ayuda-camilla-nuevo" checked={nuevoServicio.usa_camilla} onChange={e => setNuevoServicio({...nuevoServicio, usa_camilla: e.target.checked})} className="w-4 h-4 accent-[#8B6F5E]" />
                <span className="text-sm font-medium text-[#8B6F5E]">Usa la camilla</span>
              </label>
              <p id="ayuda-camilla-nuevo" className="text-xs text-[#A89585] mt-1 pl-6">{AYUDA_CAMILLA}</p>
            </div>
            <div className="border-t border-[#F5F0EB] pt-4">
              <label className="flex items-center gap-2 cursor-pointer mb-3">
                <input type="checkbox" checked={nuevoServicio.intercalable} onChange={e => setNuevoServicio({...nuevoServicio, intercalable: e.target.checked})} className="w-4 h-4 accent-[#8B6F5E]" />
                <span className="text-sm font-medium text-[#8B6F5E]">Permitir intercalar con otros servicios</span>
              </label>
              {nuevoServicio.intercalable && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-6">
                  <div><label className="text-xs text-[#A89585] mb-1 block">Intercalar desde el minuto</label><input type="number" value={nuevoServicio.intercalar_desde_min} onChange={e => setNuevoServicio({...nuevoServicio, intercalar_desde_min: parseInt(e.target.value)||0})} min="0" step="5" className="input-field" /></div>
                  <div><label className="text-xs text-[#A89585] mb-1 block">Máximo simultáneos</label><input type="number" value={nuevoServicio.max_simultaneos} onChange={e => setNuevoServicio({...nuevoServicio, max_simultaneos: parseInt(e.target.value)||1})} min="1" step="1" className="input-field" /></div>
                  {servicios.length > 0 && (
                    <div className="sm:col-span-2">
                      <label className="text-xs text-[#A89585] mb-2 block">Servicios compatibles</label>
                      <div className="flex flex-wrap gap-2">
                        {servicios.map(sc => {
                          const checked = nuevoServicio.servicios_compatibles.includes(sc.id);
                          return (
                            <label key={sc.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs cursor-pointer border ${checked ? 'bg-[#8B6F5E] text-white border-[#8B6F5E]' : 'bg-white text-[#8B6F5E] border-[#E8DDD3]'}`}>
                              <input type="checkbox" checked={checked} onChange={e => { const next = e.target.checked ? [...nuevoServicio.servicios_compatibles, sc.id] : nuevoServicio.servicios_compatibles.filter(id => id !== sc.id); setNuevoServicio({...nuevoServicio, servicios_compatibles: next}); }} className="hidden" />
                              {sc.nombre}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </form>
        </div>
        <div className="space-y-3">{servicios.map(s => (
          <div key={s.id} className="card">{editandoServicio?.id === s.id ? (
            <form onSubmit={handleEditarServicio} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div><label className="text-xs text-[#A89585] mb-1 block">Nombre</label><input type="text" value={editandoServicio.nombre} onChange={e => setEditandoServicio({...editandoServicio, nombre: e.target.value})} className="input-field" /></div>
                <div><label className="text-xs text-[#A89585] mb-1 block">Duración</label><input type="number" value={editandoServicio.duracion_minutos} onChange={e => setEditandoServicio({...editandoServicio, duracion_minutos: e.target.value})} className="input-field" /></div>
                <div><label className="text-xs text-[#A89585] mb-1 block">Precio</label><input type="number" value={editandoServicio.precio_pesos} onChange={e => setEditandoServicio({...editandoServicio, precio_pesos: e.target.value})} className="input-field" /></div>
                <div><label className="text-xs text-[#A89585] mb-1 block">Profesional</label><select value={editandoServicio.profesional_id ?? ''} onChange={e => setEditandoServicio({...editandoServicio, profesional_id: e.target.value})} className="input-field" required><option value="">Seleccionar...</option>{profesionales.filter(p => p.activo).map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
                {profesionales.find(p => String(p.id) === String(editandoServicio.profesional_id))?.comision_pct_default !== null && editandoServicio.profesional_id && (
                  <div><label className="text-xs text-[#A89585] mb-1 block">Comisión (%)</label><input type="number" value={editandoServicio.comision_pct ?? ''} onChange={e => setEditandoServicio({...editandoServicio, comision_pct: e.target.value})} min="0" max="100" step="0.5" placeholder="hereda" className="input-field" /></div>
                )}
                <div className="flex gap-2"><button type="submit" className="btn-primary flex-1">Guardar</button><button type="button" onClick={() => setEditandoServicio(null)} className="px-3 py-2 border border-[#E8DDD3] rounded-lg text-sm cursor-pointer">✕</button></div>
              </div>
              <div>
                <label className="flex items-center gap-2 cursor-pointer mb-2">
                  <input type="checkbox" checked={!!editandoServicio.incluye_nota} onChange={e => setEditandoServicio({...editandoServicio, incluye_nota: e.target.checked})} className="w-4 h-4 accent-[#8B6F5E]" />
                  <span className="text-sm font-medium text-[#8B6F5E]">Incluye nota informativa para clientas</span>
                </label>
                {editandoServicio.incluye_nota && (
                  <div className="pl-6">
                    <input type="text" value={editandoServicio.nota || ''} onChange={e => setEditandoServicio({...editandoServicio, nota: e.target.value})} placeholder="Ej: Incluye 2 diseños simples de uñas" className="input-field" />
                    <p className="text-xs text-[#A89585] mt-1">Se muestra a la clienta al reservar y se le recuerda por WhatsApp.</p>
                  </div>
                )}
              </div>
              <div className="border-t border-[#F5F0EB] pt-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" aria-describedby="ayuda-camilla-editar" checked={!!editandoServicio.usa_camilla} onChange={e => setEditandoServicio({...editandoServicio, usa_camilla: e.target.checked})} className="w-4 h-4 accent-[#8B6F5E]" />
                  <span className="text-sm font-medium text-[#8B6F5E]">Usa la camilla</span>
                </label>
                <p id="ayuda-camilla-editar" className="text-xs text-[#A89585] mt-1 pl-6">{AYUDA_CAMILLA}</p>
              </div>
              <div className="border-t border-[#F5F0EB] pt-4">
                <label className="flex items-center gap-2 cursor-pointer mb-3">
                  <input type="checkbox" checked={!!editandoServicio.intercalable} onChange={e => setEditandoServicio({...editandoServicio, intercalable: e.target.checked})} className="w-4 h-4 accent-[#8B6F5E]" />
                  <span className="text-sm font-medium text-[#8B6F5E]">Permitir intercalar con otros servicios</span>
                </label>
                {editandoServicio.intercalable && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-6">
                    <div><label className="text-xs text-[#A89585] mb-1 block">Intercalar desde el minuto</label><input type="number" value={editandoServicio.intercalar_desde_min ?? 0} onChange={e => setEditandoServicio({...editandoServicio, intercalar_desde_min: parseInt(e.target.value)||0})} min="0" step="5" className="input-field" /></div>
                    <div><label className="text-xs text-[#A89585] mb-1 block">Máximo simultáneos</label><input type="number" value={editandoServicio.max_simultaneos ?? 2} onChange={e => setEditandoServicio({...editandoServicio, max_simultaneos: parseInt(e.target.value)||1})} min="1" step="1" className="input-field" /></div>
                    <div className="sm:col-span-2">
                      <label className="text-xs text-[#A89585] mb-2 block">Servicios compatibles</label>
                      <div className="flex flex-wrap gap-2">
                        {servicios.filter(sc => sc.id !== editandoServicio.id).map(sc => {
                          const actuales = Array.isArray(editandoServicio.servicios_compatibles) ? editandoServicio.servicios_compatibles : [];
                          const checked = actuales.includes(sc.id);
                          return (
                            <label key={sc.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs cursor-pointer border ${checked ? 'bg-[#8B6F5E] text-white border-[#8B6F5E]' : 'bg-white text-[#8B6F5E] border-[#E8DDD3]'}`}>
                              <input type="checkbox" checked={checked} onChange={e => { const next = e.target.checked ? [...actuales, sc.id] : actuales.filter(id => id !== sc.id); setEditandoServicio({...editandoServicio, servicios_compatibles: next}); }} className="hidden" />
                              {sc.nombre}
                            </label>
                          );
                        })}
                        {servicios.filter(sc => sc.id !== editandoServicio.id).length === 0 && <p className="text-xs text-[#A89585]">No hay otros servicios para seleccionar</p>}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">
                  {s.nombre}
                  {!s.activo && <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-[#FBEAEA] text-[#C47070]">inactivo</span>}
                </p>
                <p className="text-sm text-[#A89585]">
                  {s.profesional?.nombre ?? 'sin profesional'} · {s.duracion_minutos} min · ${Number(s.precio_pesos).toLocaleString('es-AR')}
                  {s.profesional?.comision_pct_default !== null && s.profesional && (
                    <> · comisión {s.comision_pct === null || s.comision_pct === undefined ? `${Number(s.profesional.comision_pct_default)}% (heredada)` : `${Number(s.comision_pct)}%`}</>
                  )}
                </p>
                {s.incluye_nota && s.nota && (
                  <p className="text-xs text-[#6B8F6B] font-medium mt-1">✨ {s.nota}</p>
                )}
                {(s.usa_camilla || s.intercalable) && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {s.usa_camilla && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[#F5F0EB] text-[#8B6F5E]">🛏️ Usa la camilla</span>
                    )}
                    {s.intercalable && (<>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[#F5F0EB] text-[#8B6F5E]">🔀 Intercalable desde min {s.intercalar_desde_min ?? 0}</span>
                    {Array.isArray(s.servicios_compatibles) && s.servicios_compatibles.length > 0 && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[#F5F0EB] text-[#8B6F5E]">Con: {s.servicios_compatibles.map(id => servicios.find(x => x.id === id)?.nombre).filter(Boolean).join(', ')}</span>
                    )}
                    {s.max_simultaneos > 1 && (<span className="text-xs px-2 py-0.5 rounded-full bg-[#F5F0EB] text-[#8B6F5E]">Máx {s.max_simultaneos} a la vez</span>)}
                    </>)}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-4">
                <p className="text-lg font-bold text-[#8B6F5E]">${s.precio_pesos}</p>
                <button onClick={() => setEditandoServicio({...s, servicios_compatibles: Array.isArray(s.servicios_compatibles) ? [...s.servicios_compatibles] : [], intercalar_desde_min: s.intercalar_desde_min ?? 0, max_simultaneos: s.max_simultaneos ?? 2, intercalable: !!s.intercalable, profesional_id: s.profesional_id ?? '', comision_pct: s.comision_pct ?? ''})} className="text-sm text-[#8B6F5E] hover:underline cursor-pointer">Editar</button>
                <button onClick={() => handleDesactivarServicio(s.id)} className="text-sm text-[#C47070] hover:underline cursor-pointer">Desactivar</button>
              </div>
            </div>
          )}</div>
        ))}</div>
      </div>)}
 
      {/* EXTRAS */}
      {tab === 'extras' && (<div className="animate-fade-up">
        <p className="text-sm text-[#A89585] mb-4">Adicionales que la clienta puede sumar a un servicio (suman precio y tiempo). Asigná cada extra a los servicios donde se ofrece.</p>
        <div className="card mb-6">
          <h3 className="font-semibold mb-4 text-[#8B6F5E]">➕ Nuevo extra</h3>
          <form onSubmit={handleCrearExtra} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2"><label className="text-xs text-[#A89585] mb-1 block">Nombre</label><input type="text" value={nuevoExtra.nombre} onChange={e => setNuevoExtra({...nuevoExtra, nombre: e.target.value})} placeholder="Ej: Nail art" className="input-field" required /></div>
              <div><label className="text-xs text-[#A89585] mb-1 block">Precio ($)</label><input type="number" value={nuevoExtra.precio_pesos} onChange={e => setNuevoExtra({...nuevoExtra, precio_pesos: e.target.value})} placeholder="2000" className="input-field" required /></div>
              <div><label className="text-xs text-[#A89585] mb-1 block">+ Minutos</label><input type="number" value={nuevoExtra.minutos_adicionales} onChange={e => setNuevoExtra({...nuevoExtra, minutos_adicionales: parseInt(e.target.value)||0})} min="0" step="5" className="input-field" /></div>
            </div>
            <div><label className="text-xs text-[#A89585] mb-1 block">Descripción (opcional)</label><input type="text" value={nuevoExtra.descripcion} onChange={e => setNuevoExtra({...nuevoExtra, descripcion: e.target.value})} placeholder="Una frase corta y atractiva para la clienta" className="input-field" /></div>
            <div>
              <label className="text-xs text-[#A89585] mb-2 block">¿En qué servicios se ofrece?</label>
              <div className="flex flex-wrap gap-2">
                {servicios.map(sc => {
                  const checked = nuevoExtra.servicios_ids.includes(sc.id);
                  return (
                    <label key={sc.id} className={`px-3 py-1.5 rounded-full text-xs cursor-pointer border ${checked ? 'bg-[#8B6F5E] text-white border-[#8B6F5E]' : 'bg-white text-[#8B6F5E] border-[#E8DDD3]'}`}>
                      <input type="checkbox" checked={checked} onChange={e => { const next = e.target.checked ? [...nuevoExtra.servicios_ids, sc.id] : nuevoExtra.servicios_ids.filter(id => id !== sc.id); setNuevoExtra({...nuevoExtra, servicios_ids: next}); }} className="hidden" />
                      {sc.nombre}
                    </label>
                  );
                })}
                {servicios.length === 0 && <p className="text-xs text-[#A89585]">Primero creá servicios</p>}
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={nuevoExtra.precio_variable} onChange={e => setNuevoExtra({...nuevoExtra, precio_variable: e.target.checked})} className="w-4 h-4 accent-[#8B6F5E]" /><span className="text-sm text-[#8B6F5E]">💡 Precio variable (se muestra como "desde $X", puede variar según diseño)</span></label>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={nuevoExtra.destacado} onChange={e => setNuevoExtra({...nuevoExtra, destacado: e.target.checked})} className="w-4 h-4 accent-[#D4A843]" /><span className="text-sm text-[#8B6F5E]">⭐ Destacar (sello "más pedido")</span></label>
              <button type="submit" className="btn-primary">Crear extra</button>
            </div>
          </form>
        </div>
        {extras.length === 0 ? <p className="text-center text-[#A89585] py-8">Todavía no hay extras</p> : (<div className="space-y-3">{extras.map(ex => (
          <div key={ex.id} className={`card ${!ex.activo ? 'opacity-60' : ''}`}>{editandoExtra?.id === ex.id ? (
            <form onSubmit={handleEditarExtra} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2"><label className="text-xs text-[#A89585] mb-1 block">Nombre</label><input type="text" value={editandoExtra.nombre} onChange={e => setEditandoExtra({...editandoExtra, nombre: e.target.value})} className="input-field" /></div>
                <div><label className="text-xs text-[#A89585] mb-1 block">Precio ($)</label><input type="number" value={editandoExtra.precio_pesos} onChange={e => setEditandoExtra({...editandoExtra, precio_pesos: e.target.value})} className="input-field" /></div>
                <div><label className="text-xs text-[#A89585] mb-1 block">+ Minutos</label><input type="number" value={editandoExtra.minutos_adicionales} onChange={e => setEditandoExtra({...editandoExtra, minutos_adicionales: parseInt(e.target.value)||0})} min="0" step="5" className="input-field" /></div>
              </div>
              <div><label className="text-xs text-[#A89585] mb-1 block">Descripción</label><input type="text" value={editandoExtra.descripcion || ''} onChange={e => setEditandoExtra({...editandoExtra, descripcion: e.target.value})} className="input-field" /></div>
              <div>
                <label className="text-xs text-[#A89585] mb-2 block">¿En qué servicios se ofrece?</label>
                <div className="flex flex-wrap gap-2">
                  {servicios.map(sc => {
                    const actuales = Array.isArray(editandoExtra.servicios_ids) ? editandoExtra.servicios_ids : [];
                    const checked = actuales.includes(sc.id);
                    return (
                      <label key={sc.id} className={`px-3 py-1.5 rounded-full text-xs cursor-pointer border ${checked ? 'bg-[#8B6F5E] text-white border-[#8B6F5E]' : 'bg-white text-[#8B6F5E] border-[#E8DDD3]'}`}>
                        <input type="checkbox" checked={checked} onChange={e => { const next = e.target.checked ? [...actuales, sc.id] : actuales.filter(id => id !== sc.id); setEditandoExtra({...editandoExtra, servicios_ids: next}); }} className="hidden" />
                        {sc.nombre}
                      </label>
                    );
                  })}
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={!!editandoExtra.precio_variable} onChange={e => setEditandoExtra({...editandoExtra, precio_variable: e.target.checked})} className="w-4 h-4 accent-[#8B6F5E]" /><span className="text-sm text-[#8B6F5E]">💡 Precio variable (se muestra como "desde $X")</span></label>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={!!editandoExtra.destacado} onChange={e => setEditandoExtra({...editandoExtra, destacado: e.target.checked})} className="w-4 h-4 accent-[#D4A843]" /><span className="text-sm text-[#8B6F5E]">⭐ Destacar</span></label>
                <div className="flex gap-2"><button type="submit" className="btn-primary">Guardar</button><button type="button" onClick={() => setEditandoExtra(null)} className="px-3 py-2 border border-[#E8DDD3] rounded-lg text-sm cursor-pointer">✕</button></div>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">{ex.destacado && '⭐ '}{ex.nombre}{!ex.activo && <span className="text-xs text-[#A89585] ml-2">(inactivo)</span>}</p>
                {ex.descripcion && <p className="text-sm text-[#A89585]">{ex.descripcion}</p>}
                <div className="flex flex-wrap gap-1 mt-1.5">
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[#E8F5E8] text-[#6B8F6B]">{ex.precio_variable ? `desde $${ex.precio_pesos}` : `+$${ex.precio_pesos}`}</span>
                  {ex.minutos_adicionales > 0 && <span className="text-xs px-2 py-0.5 rounded-full bg-[#F5F0EB] text-[#8B6F5E]">+{ex.minutos_adicionales} min</span>}
                  {Array.isArray(ex.servicios_ids) && ex.servicios_ids.length > 0 ? (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[#F5F0EB] text-[#8B6F5E]">En: {ex.servicios_ids.map(id => servicios.find(x => x.id === id)?.nombre).filter(Boolean).join(', ')}</span>
                  ) : <span className="text-xs px-2 py-0.5 rounded-full bg-[#FBEAEA] text-[#C47070]">Sin servicios asignados</span>}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button onClick={() => handleToggleDestacado(ex)} className="text-sm text-[#D4A843] hover:underline cursor-pointer">{ex.destacado ? 'Quitar ⭐' : 'Destacar'}</button>
                <button onClick={() => setEditandoExtra({...ex, servicios_ids: Array.isArray(ex.servicios_ids) ? [...ex.servicios_ids] : []})} className="text-sm text-[#8B6F5E] hover:underline cursor-pointer">Editar</button>
                {ex.activo ? <button onClick={() => handleDesactivarExtra(ex.id)} className="text-sm text-[#C47070] hover:underline cursor-pointer">Desactivar</button> : <button onClick={() => handleActivarExtra(ex.id)} className="text-sm text-[#6B8F6B] hover:underline cursor-pointer">Activar</button>}
              </div>
            </div>
          )}</div>
        ))}</div>)}
      </div>)}
 
      {/* HORARIOS */}
      {tab === 'horarios' && (<div className="animate-fade-up">
        <div className="flex gap-2 mb-4 flex-wrap">
          {profesionales.filter(p => p.activo).map(p => (
            <button
              key={p.id}
              onClick={() => setProfHorarios(p.id)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium cursor-pointer transition-colors ${profHorarios === p.id ? 'bg-[#8B6F5E] text-white' : 'bg-[#F5F0EB] text-[#A89585]'}`}
            >{p.nombre}</button>
          ))}
        </div>
        <p className="text-xs text-[#A89585] mb-4">Cada profesional tiene su propia agenda: los rangos que cargues acá son solo de {profesionales.find(p => p.id === profHorarios)?.nombre ?? 'ella'}.</p>
        <div className="card mb-6">
          <h3 className="font-semibold mb-4 text-[#8B6F5E]">➕ Agregar rango horario</h3>
          <form onSubmit={handleCrearRango} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
            <div><label className="text-xs text-[#A89585] mb-1 block">Día</label><select value={nuevoRango.dia_semana} onChange={e => setNuevoRango({...nuevoRango, dia_semana: parseInt(e.target.value)})} className="input-field">{DIAS.map((d, i) => <option key={i} value={i}>{d}</option>)}</select></div>
            <div><label className="text-xs text-[#A89585] mb-1 block">Desde</label><input type="time" value={nuevoRango.hora_inicio} onChange={e => setNuevoRango({...nuevoRango, hora_inicio: e.target.value})} className="input-field" /></div>
            <div><label className="text-xs text-[#A89585] mb-1 block">Hasta</label><input type="time" value={nuevoRango.hora_fin} onChange={e => setNuevoRango({...nuevoRango, hora_fin: e.target.value})} className="input-field" /></div>
            <div><label className="text-xs text-[#A89585] mb-1 block">Espacio (min)</label><input type="number" value={nuevoRango.espacio_entre_turnos_min} onChange={e => setNuevoRango({...nuevoRango, espacio_entre_turnos_min: parseInt(e.target.value)||0})} min="0" step="5" className="input-field" /></div>
            <button type="submit" className="btn-primary">Agregar</button>
          </form>
        </div>
        {/* Horario especial para una fecha puntual. Reemplaza al semanal ese dia. */}
        <div className="card mb-6">
          <h3 className="font-semibold mb-1 text-[#8B6F5E]">📅 Horario especial para una fecha</h3>
          <p className="text-xs text-[#A89585] mb-4">
            Para un día puntual en el que {profesionales.find(p => p.id === profHorarios)?.nombre ?? 'ella'} atiende
            distinto. Reemplaza al horario de siempre solo ese día: sirve para alargarlo, acortarlo,
            o abrir un día que normalmente está cerrado. Para cerrar, usá Bloqueos.
          </p>
          <form onSubmit={handleCrearExcepcion} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
            <div>
              <label className="text-xs text-[#A89585] mb-1 block">Fecha</label>
              <input type="date" value={nuevaExcepcion.fecha} onChange={e => setNuevaExcepcion({...nuevaExcepcion, fecha: e.target.value})} min={hoyStr} className="input-field" required />
            </div>
            <div>
              <label className="text-xs text-[#A89585] mb-1 block">Desde</label>
              <input type="time" value={nuevaExcepcion.hora_inicio} onChange={e => setNuevaExcepcion({...nuevaExcepcion, hora_inicio: e.target.value})} className="input-field" required />
            </div>
            <div>
              <label className="text-xs text-[#A89585] mb-1 block">Hasta</label>
              <input type="time" value={nuevaExcepcion.hora_fin} onChange={e => setNuevaExcepcion({...nuevaExcepcion, hora_fin: e.target.value})} className="input-field" required />
            </div>
            <div>
              <label className="text-xs text-[#A89585] mb-1 block">Espacio (min)</label>
              <input type="number" value={nuevaExcepcion.espacio_entre_turnos_min} onChange={e => setNuevaExcepcion({...nuevaExcepcion, espacio_entre_turnos_min: parseInt(e.target.value)||0})} className="input-field" />
            </div>
            <button type="submit" className="btn-primary">Agregar</button>
          </form>

          {Object.keys(excepcionesPorFecha).length > 0 && (
            <div className="mt-5 space-y-3">
              {Object.entries(excepcionesPorFecha).sort().map(([fecha, rangos]) => (
                <div key={fecha} className="bg-[#F5F0EB] rounded-lg p-3">
                  <p className="font-semibold text-sm text-[#8B6F5E] capitalize mb-2">
                    {format(fechaLocal(fecha), "EEEE d 'de' MMMM", { locale: es })}
                    <span className="ml-2 text-xs font-normal text-[#A89585]">reemplaza al horario de siempre</span>
                  </p>
                  <div className="space-y-2">
                    {rangos.map(r => (
                      <div key={r.id} className="flex items-center gap-3 text-sm">
                        <span className="text-[#3A3A3A]">{r.hora_inicio} → {r.hora_fin}</span>
                        <span className="text-xs text-[#A89585]">espacio {r.espacio_entre_turnos_min} min</span>
                        <button onClick={() => handleEliminarRango(r.id)} className="ml-auto text-sm text-[#C47070] hover:underline cursor-pointer">Eliminar</button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">{DIAS.map((dia, idx) => (
          <div key={idx} className="card">
            <h4 className="font-semibold text-[#8B6F5E] mb-3">{dia}</h4>
            {horariosPorDia2[idx]?.length > 0 ? (
              <div className="space-y-2">{horariosPorDia2[idx].map(h => (
                <div key={h.id} className="flex items-center gap-3 bg-[#F5F0EB] rounded-lg p-3">
                  <input type="time" defaultValue={h.hora_inicio} onBlur={e => e.target.value !== h.hora_inicio && handleEditarRango(h.id, 'hora_inicio', e.target.value)} className="bg-white border border-[#E8DDD3] rounded px-2 py-1 text-sm" />
                  <span className="text-[#A89585]">→</span>
                  <input type="time" defaultValue={h.hora_fin} onBlur={e => e.target.value !== h.hora_fin && handleEditarRango(h.id, 'hora_fin', e.target.value)} className="bg-white border border-[#E8DDD3] rounded px-2 py-1 text-sm" />
                  <span className="text-xs text-[#A89585] ml-2">Espacio:</span>
                  <input type="number" defaultValue={h.espacio_entre_turnos_min} onBlur={e => parseInt(e.target.value) !== h.espacio_entre_turnos_min && handleEditarRango(h.id, 'espacio_entre_turnos_min', parseInt(e.target.value))} min="0" step="5" className="bg-white border border-[#E8DDD3] rounded px-2 py-1 text-sm w-16" />
                  <span className="text-xs text-[#A89585]">min</span>
                  <button onClick={() => handleEliminarRango(h.id)} className="ml-auto text-sm text-[#C47070] hover:underline cursor-pointer">Eliminar</button>
                </div>
              ))}</div>
            ) : <p className="text-sm text-[#A89585]">Cerrado</p>}
          </div>
        ))}</div>
      </div>)}
 
      {/* BLOQUEOS */}
      {tab === 'bloques' && (<div className="animate-fade-up">
        <div className="card mb-6">
          <h3 className="font-semibold mb-4 text-[#8B6F5E]">🚫 Bloquear agenda</h3>
          <form onSubmit={handleCrearBloque} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div><label className="text-xs text-[#A89585] mb-1 block">Fecha</label><input type="date" value={nuevoBloque.fecha} onChange={e => setNuevoBloque({...nuevoBloque, fecha: e.target.value})} className="input-field" required /></div>
              <div><label className="text-xs text-[#A89585] mb-1 block">A quién afecta</label><select value={nuevoBloque.profesional_id} onChange={e => setNuevoBloque({...nuevoBloque, profesional_id: e.target.value})} className="input-field"><option value="">Todo el estudio</option>{profesionales.filter(p => p.activo).map(p => <option key={p.id} value={p.id}>Solo {p.nombre}</option>)}</select></div>
              <div><label className="text-xs text-[#A89585] mb-1 block">Motivo</label><input type="text" value={nuevoBloque.motivo} onChange={e => setNuevoBloque({...nuevoBloque, motivo: e.target.value})} placeholder="Ej: Feriado" className="input-field" /></div>
              <button type="submit" className="btn-primary">Bloquear</button>
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={nuevoBloque.todoElDia} onChange={e => setNuevoBloque({...nuevoBloque, todoElDia: e.target.checked})} className="w-4 h-4 accent-[#8B6F5E]" />
              <span className="text-sm text-[#8B6F5E]">Todo el día</span>
            </label>
            {!nuevoBloque.todoElDia && (
              <div className="grid grid-cols-2 gap-3 pl-6">
                <div><label className="text-xs text-[#A89585] mb-1 block">Desde</label><input type="time" value={nuevoBloque.hora_inicio} onChange={e => setNuevoBloque({...nuevoBloque, hora_inicio: e.target.value})} className="input-field" required={!nuevoBloque.todoElDia} /></div>
                <div><label className="text-xs text-[#A89585] mb-1 block">Hasta</label><input type="time" value={nuevoBloque.hora_fin} onChange={e => setNuevoBloque({...nuevoBloque, hora_fin: e.target.value})} className="input-field" required={!nuevoBloque.todoElDia} /></div>
              </div>
            )}
          </form>
        </div>
        <div className="space-y-3">{bloques.length === 0 ? <p className="text-center text-[#A89585] py-8">No hay bloqueos cargados</p> : bloques.map(b => (
          <div key={b.id} className="card">{editandoBloque?.id === b.id ? (
            <form onSubmit={handleEditarBloque} className="space-y-4">
              <div className="flex items-center justify-between"><h4 className="font-semibold text-[#8B6F5E]">Editar bloqueo</h4><button type="button" onClick={() => setEditandoBloque(null)} className="text-xs text-[#A89585] hover:text-[#8B6F5E] cursor-pointer">✕ Cerrar</button></div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div><label className="text-xs text-[#A89585] mb-1 block">Fecha</label><input type="date" value={editandoBloque.fecha} onChange={e => setEditandoBloque({...editandoBloque, fecha: e.target.value})} className="input-field" required /></div>
                {/* Una profesional dada de baja se sigue ofreciendo si el bloqueo es suyo:
                    si no, el select caeria en "Todo el estudio" sin que nadie lo haya elegido. */}
                <div><label className="text-xs text-[#A89585] mb-1 block">A quién afecta</label><select value={editandoBloque.profesional_id} onChange={e => setEditandoBloque({...editandoBloque, profesional_id: e.target.value})} className="input-field"><option value="">Todo el estudio</option>{profesionales.filter(p => p.activo || String(p.id) === String(editandoBloque.profesional_id)).map(p => <option key={p.id} value={p.id}>Solo {p.nombre}{p.activo ? '' : ' (inactiva)'}</option>)}</select></div>
                <div><label className="text-xs text-[#A89585] mb-1 block">Motivo</label><input type="text" value={editandoBloque.motivo} onChange={e => setEditandoBloque({...editandoBloque, motivo: e.target.value})} placeholder="Ej: Feriado" className="input-field" /></div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editandoBloque.todoElDia} onChange={e => setEditandoBloque({...editandoBloque, todoElDia: e.target.checked})} className="w-4 h-4 accent-[#8B6F5E]" />
                <span className="text-sm text-[#8B6F5E]">Todo el día</span>
              </label>
              {!editandoBloque.todoElDia && (
                <div className="grid grid-cols-2 gap-3 pl-6">
                  <div><label className="text-xs text-[#A89585] mb-1 block">Desde</label><input type="time" value={editandoBloque.hora_inicio} onChange={e => setEditandoBloque({...editandoBloque, hora_inicio: e.target.value})} className="input-field" required={!editandoBloque.todoElDia} /></div>
                  <div><label className="text-xs text-[#A89585] mb-1 block">Hasta</label><input type="time" value={editandoBloque.hora_fin} onChange={e => setEditandoBloque({...editandoBloque, hora_fin: e.target.value})} className="input-field" required={!editandoBloque.todoElDia} /></div>
                </div>
              )}
              <div className="flex gap-2"><button type="submit" className="btn-primary">Guardar cambios</button><button type="button" onClick={() => setEditandoBloque(null)} className="px-3 py-2 border border-[#E8DDD3] rounded-lg text-sm text-[#8B6F5E] cursor-pointer">Cancelar</button></div>
            </form>
          ) : (
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">{format(fechaLocal(b.fecha), "EEEE d 'de' MMMM yyyy", {locale: es})}</p>
                <p className="text-sm text-[#8B6F5E]">{b.hora_inicio && b.hora_fin ? `⏰ De ${b.hora_inicio} a ${b.hora_fin} hs` : '🚫 Todo el día'}</p>
                <p className="text-xs mt-0.5">
                  {b.profesional_id === null
                    ? <span className="px-2 py-0.5 rounded-full bg-[#FBEAEA] text-[#C47070]">Todo el estudio</span>
                    : <span className="px-2 py-0.5 rounded-full bg-[#F5F0EB] text-[#8B6F5E]">Solo {b.profesional?.nombre ?? `profesional #${b.profesional_id}`}</span>}
                </p>
                {b.motivo && <p className="text-sm text-[#A89585]">{b.motivo}</p>}
              </div>
              <div className="flex items-center gap-3">
                <button onClick={() => handleAbrirEdicionBloque(b)} className="text-sm text-[#8B6F5E] hover:underline cursor-pointer">Editar</button>
                <button onClick={() => handleEliminarBloque(b.id)} className="text-sm text-[#C47070] hover:underline cursor-pointer">Eliminar</button>
              </div>
            </div>
          )}</div>
        ))}</div>
      </div>)}
 
      {/* MÉTRICAS */}
      {tab === 'metricas' && (<div className="animate-fade-up">
        <div className="flex gap-2 mb-2">
          {[{id:'semana',label:'Última semana'},{id:'mes',label:'Este mes'},{id:'todo',label:'Todo'}].map(p => (
            <button key={p.id} onClick={() => setPeriodoMetricas(p.id)} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${periodoMetricas === p.id ? 'bg-[#8B6F5E] text-white' : 'bg-[#F5F0EB] text-[#8B6F5E]'}`}>{p.label}</button>
          ))}
        </div>
        <p className="text-xs text-[#A89585] mb-6">Las métricas cuentan desde julio 2026. Los turnos anteriores eran pruebas del sistema y quedan afuera.</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
          <div className="card text-center"><p className="text-2xl font-bold text-[#6B8F6B]">{confirmadosFiltrados.length}</p><p className="text-xs text-[#A89585]">Confirmados</p></div>
          <div className="card text-center"><p className="text-2xl font-bold text-[#C47070]">{canceladosFiltrados.length}</p><p className="text-xs text-[#A89585]">Cancelados</p></div>
          <div className="card text-center"><p className="text-2xl font-bold text-[#8B6F5E]">{tasaCancelacion}%</p><p className="text-xs text-[#A89585]">Tasa cancelación</p></div>
          <div className="card text-center"><p className="text-2xl font-bold text-[#8B6F5E]">${Math.round(ingresoEstimado).toLocaleString('es-AR')}</p><p className="text-xs text-[#A89585]">Ingreso estimado</p></div>
        </div>
        <div className="card mb-6">
          <div className="flex items-start justify-between flex-wrap gap-2 mb-4">
            <h4 className="font-semibold text-[#8B6F5E]">📈 Ingresos por mes</h4>
            <span className="text-xs text-[#A89585]">Histórico completo · no depende del filtro de arriba</span>
          </div>
          {facturadoPorTerceras > 0 && (
            <div className="bg-[#F5F0EB] rounded-lg p-3 mb-4">
              <p className="text-sm text-[#8B6F5E]">
                Facturado por otras profesionales:{' '}
                <span className="font-bold">${Math.round(facturadoPorTerceras).toLocaleString('es-AR')}</span>
              </p>
              <p className="text-xs text-[#A89585] mt-0.5">
                Volumen que pasó por el estudio pero que cobran ellas. Los números de arriba cuentan solo lo que entra al estudio: tus servicios completos, más la comisión de los suyos.
              </p>
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
            <div className="text-center bg-[#F5F0EB] rounded-lg p-3">
              <p className="text-xl font-bold text-[#8B6F5E]">${Math.round(promedioMensual).toLocaleString('es-AR')}</p>
              <p className="text-xs text-[#A89585]">Promedio mensual</p>
              <p className="text-[10px] text-[#A89585] mt-0.5">{baseParaPromedio.length} {baseParaPromedio.length === 1 ? 'mes' : 'meses'}{mesesCerrados.length > 0 ? ' cerrados' : ' (en curso)'}</p>
            </div>
            <div className="text-center bg-[#F5F0EB] rounded-lg p-3">
              <p className="text-xl font-bold text-[#6B8F6B]">${mejorMes ? Math.round(mejorMes.total).toLocaleString('es-AR') : '0'}</p>
              <p className="text-xs text-[#A89585]">Mejor mes</p>
              <p className="text-[10px] text-[#A89585] mt-0.5">{mejorMes ? mejorMes.label : '—'}</p>
            </div>
            <div className="text-center bg-[#F5F0EB] rounded-lg p-3">
              <p className="text-xl font-bold text-[#8B6F5E]">${Math.round(totalHistorico).toLocaleString('es-AR')}</p>
              <p className="text-xs text-[#A89585]">Total histórico</p>
              <p className="text-[10px] text-[#A89585] mt-0.5">{mesesHistoricos.length} {mesesHistoricos.length === 1 ? 'mes' : 'meses'} con turnos</p>
            </div>
            <div className="text-center bg-[#F5F0EB] rounded-lg p-3">
              <p className="text-xl font-bold text-[#D4A843]">${Math.round(agendadoFuturo).toLocaleString('es-AR')}</p>
              <p className="text-xs text-[#A89585]">Ya agendado</p>
              <p className="text-[10px] text-[#A89585] mt-0.5">meses próximos</p>
            </div>
          </div>
          {mesesGrafico.length === 0 ? <p className="text-sm text-[#A89585]">Sin datos</p> : <div className="space-y-3">{mesesGrafico.map(m => (
            <div key={m.clave}>
              <div className="flex justify-between items-center text-sm mb-1 gap-2">
                <span>{m.label}{m.clave === claveMesActual && <span className="ml-2 text-[10px] text-[#D4A843] font-medium">en curso</span>}</span>
                <span className="text-[#A89585] text-xs whitespace-nowrap">${Math.round(m.total).toLocaleString('es-AR')} · {m.cantidad} turno{m.cantidad === 1 ? '' : 's'}</span>
              </div>
              <div className="h-2 bg-[#F5F0EB] rounded-full overflow-hidden"><div className={`h-full rounded-full ${m.clave === claveMesActual ? 'bg-[#D4A843]' : 'bg-[#8B6F5E]'}`} style={{width: `${(m.total / maxMes) * 100}%`}} /></div>
            </div>
          ))}</div>}
          <p className="text-[11px] text-[#A89585] mt-4 leading-relaxed">Calculado sobre turnos confirmados con la lista de precios actual (servicio + extras). Los meses pasados se valorizan a precio de hoy.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="card">
            <h4 className="font-semibold text-[#8B6F5E] mb-4">💅 Servicios más pedidos</h4>
            {topServicios.length === 0 ? <p className="text-sm text-[#A89585]">Sin datos</p> : <div className="space-y-3">{topServicios.map(([nombre, count]) => (
              <div key={nombre}><div className="flex justify-between text-sm mb-1"><span>{nombre}</span><span className="text-[#A89585]">{count}</span></div><div className="h-2 bg-[#F5F0EB] rounded-full overflow-hidden"><div className="h-full bg-[#8B6F5E] rounded-full" style={{width: `${(count/maxServicio)*100}%`}} /></div></div>
            ))}</div>}
          </div>
          <div className="card">
            <h4 className="font-semibold text-[#8B6F5E] mb-4">📅 Por día de semana</h4>
            <div className="space-y-3">{turnosPorDia.map((count, i) => (
              <div key={i}><div className="flex justify-between text-sm mb-1"><span>{diasNombres[i]}</span><span className="text-[#A89585]">{count}</span></div><div className="h-2 bg-[#F5F0EB] rounded-full overflow-hidden"><div className="h-full bg-[#6B8F6B] rounded-full" style={{width: `${(count/maxDia)*100}%`}} /></div></div>
            ))}</div>
          </div>
          <div className="card">
            <h4 className="font-semibold text-[#8B6F5E] mb-4">🕐 Horarios más pedidos</h4>
            {horasOrdenadas.length === 0 ? <p className="text-sm text-[#A89585]">Sin datos</p> : <div className="space-y-3">{horasOrdenadas.map(([hora, count]) => (
              <div key={hora}><div className="flex justify-between text-sm mb-1"><span>{hora}:00 hs</span><span className="text-[#A89585]">{count}</span></div><div className="h-2 bg-[#F5F0EB] rounded-full overflow-hidden"><div className="h-full bg-[#D4A843] rounded-full" style={{width: `${(count/maxHora)*100}%`}} /></div></div>
            ))}</div>}
          </div>
          <div className="card">
            <h4 className="font-semibold text-[#8B6F5E] mb-4">👤 Clientes frecuentes</h4>
            {topClientesM.length === 0 ? <p className="text-sm text-[#A89585]">Sin datos</p> : <div className="space-y-2">{topClientesM.map(c => (
              <div key={c.telefono} className="flex justify-between items-center bg-[#F5F0EB] rounded-lg p-2"><span className="text-sm font-medium">{c.nombre}</span><span className="text-xs text-[#A89585]">{c.visitas} visita{c.visitas > 1 ? 's' : ''}</span></div>
            ))}</div>}
          </div>
        </div>
      </div>)}
 
      {/* CLIENTES */}
      {tab === 'clientes' && (<div className="animate-fade-up">
        {!clienteSeleccionado ? (<>
          <div className="card mb-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="text-xs text-[#A89585] mb-1 block">Buscar</label><input type="text" value={busquedaCliente} onChange={e => setBusquedaCliente(e.target.value)} placeholder="Nombre, apellido o teléfono" className="input-field" /></div>
              <div><label className="text-xs text-[#A89585] mb-1 block">Ordenar por</label><select value={ordenClientes} onChange={e => setOrdenClientes(e.target.value)} className="input-field"><option value="frecuencia">Más turnos</option><option value="reciente">Visita más reciente</option><option value="gasto">Mayor gasto</option></select></div>
            </div>
          </div>
          {clientesFiltrados.length === 0 ? <p className="text-center text-[#A89585] py-8">No hay clientes</p> : (<div className="space-y-3">{clientesFiltrados.map(c => (
            <button key={c.telefono} onClick={() => loadFichaCliente(c.telefono)} className="card w-full text-left hover:border-[#8B6F5E] transition-colors cursor-pointer">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">{c.nombre} {c.apellido}</p>
                  <p className="text-sm text-[#A89585]">{c.telefono}</p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[#E8F5E8] text-[#6B8F6B]">{c.totalConfirmados} confirmado{c.totalConfirmados !== 1 ? 's' : ''}</span>
                    {c.totalCancelados > 0 && <span className="text-xs px-2 py-0.5 rounded-full bg-[#FBEAEA] text-[#C47070]">{c.totalCancelados} cancelado{c.totalCancelados !== 1 ? 's' : ''}</span>}
                    {c.tieneNotas && <span className="text-xs px-2 py-0.5 rounded-full bg-[#F5F0EB] text-[#8B6F5E]">📝 Con notas</span>}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-[#8B6F5E]">${(c.gastoTotal || 0).toLocaleString('es-AR')}</p>
                  <p className="text-xs text-[#A89585]">Última: {c.ultimaVisita ? format(fechaLocal(c.ultimaVisita), "d MMM", {locale: es}) : '-'}</p>
                </div>
              </div>
            </button>
          ))}</div>)}
        </>) : loadingFicha ? <p className="text-center text-[#A89585] py-8">Cargando ficha...</p> : fichaCliente ? (<>
          <button onClick={() => { setClienteSeleccionado(null); setFichaCliente(null); }} className="text-sm text-[#8B6F5E] hover:underline mb-4 cursor-pointer">← Volver a clientes</button>
          <div className="card mb-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#8B6F5E]">{fichaCliente.cliente.nombre} {fichaCliente.cliente.apellido}</h3>
                <p className="text-[#A89585]">{fichaCliente.cliente.telefono}</p>
              </div>
              <div className="text-right">
                <p className="text-xl font-bold text-[#8B6F5E]">${(fichaCliente.stats.gastoTotal || 0).toLocaleString('es-AR')}</p>
                <p className="text-xs text-[#A89585]">gastado en total</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 mt-4">
              <div className="bg-[#F5F0EB] rounded-lg p-3 text-center"><p className="text-lg font-bold text-[#6B8F6B]">{fichaCliente.stats.totalConfirmados}</p><p className="text-xs text-[#A89585]">Confirmados</p></div>
              <div className="bg-[#F5F0EB] rounded-lg p-3 text-center"><p className="text-lg font-bold text-[#C47070]">{fichaCliente.stats.totalCancelados}</p><p className="text-xs text-[#A89585]">Cancelados</p></div>
              <div className="bg-[#F5F0EB] rounded-lg p-3 text-center"><p className="text-lg font-bold text-[#8B6F5E]">{fichaCliente.stats.primeraVisita ? format(fechaLocal(fichaCliente.stats.primeraVisita), "MMM yy", {locale: es}) : '-'}</p><p className="text-xs text-[#A89585]">Cliente desde</p></div>
            </div>
          </div>
          <div className="card mb-4">
            <h4 className="font-semibold text-[#8B6F5E] mb-3">💳 Pago por adelantado</h4>
            {fichaCliente.restriccion ? (<div className="bg-[#FBEAEA] rounded-lg p-3">
              <p className="text-sm font-medium text-[#C47070]">Abona el 100% del servicio al reservar</p>
              {fichaCliente.restriccion.motivo && <p className="text-xs text-[#A89585] mt-1">Motivo: {fichaCliente.restriccion.motivo}</p>}
              <p className="text-xs text-[#A89585] mt-1">Marcada el {format(new Date(fichaCliente.restriccion.updated_at), "d MMM yyyy", {locale: es})}</p>
              <button onClick={() => handleQuitarPagoTotal(clienteSeleccionado)} className="text-xs text-[#8B6F5E] hover:underline mt-2 cursor-pointer">Quitar de la lista</button>
            </div>) : (<>
              <p className="text-sm text-[#A89585] mb-3">Si la marcás, al reservar desde la web va a tener que abonar el servicio completo en lugar de la seña. Canceló el {fichaCliente.stats.tasaCancelacion}% de sus turnos ({fichaCliente.stats.totalCancelados} de {fichaCliente.stats.totalTurnos}).</p>
              <div className="flex gap-2">
                <input type="text" value={motivoRestriccion} onChange={e => setMotivoRestriccion(e.target.value)} placeholder="Motivo (opcional): canceló 3 veces seguidas..." className="input-field flex-1" />
                <button onClick={handleMarcarPagoTotal} className="btn-primary whitespace-nowrap">Marcar</button>
              </div>
            </>)}
          </div>
          <div className="card mb-4">
            <h4 className="font-semibold text-[#8B6F5E] mb-3">📝 Notas privadas</h4>
            <div className="flex gap-2 mb-4">
              <input type="text" value={nuevaNota} onChange={e => setNuevaNota(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAgregarNota()} placeholder="Ej: Alérgica al esmalte X, prefiere tonos nude..." className="input-field flex-1" />
              <button onClick={handleAgregarNota} className="btn-primary">Agregar</button>
            </div>
            {fichaCliente.notas.length === 0 ? <p className="text-sm text-[#A89585]">Sin notas todavía</p> : (<div className="space-y-2">{fichaCliente.notas.map(n => (
              <div key={n.id} className="flex items-start justify-between bg-[#F5F0EB] rounded-lg p-3">
                <div><p className="text-sm">{n.texto}</p><p className="text-xs text-[#A89585] mt-1">{format(new Date(n.created_at), "d MMM yyyy", {locale: es})}</p></div>
                <button onClick={() => handleEliminarNota(n.id)} className="text-xs text-[#C47070] hover:underline ml-3 cursor-pointer">Eliminar</button>
              </div>
            ))}</div>)}
          </div>
          <div className="card">
            <h4 className="font-semibold text-[#8B6F5E] mb-3">📅 Historial de turnos</h4>
            {fichaCliente.historial.length === 0 ? <p className="text-sm text-[#A89585]">Sin turnos</p> : (<div className="space-y-2">{fichaCliente.historial.map(t => (
              <div key={t.id} className="flex items-center justify-between bg-[#F5F0EB] rounded-lg p-3">
                <div>
                  <p className="text-sm font-medium">{t.servicio?.nombre}</p>
                  <p className="text-xs text-[#A89585]">{format(fechaLocal(t.fecha), "EEE d MMM yyyy", {locale: es})} · {t.hora_inicio} hs</p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${t.estado === 'confirmado' ? 'bg-[#E8F5E8] text-[#6B8F6B]' : 'bg-[#FBEAEA] text-[#C47070]'}`}>{t.estado}</span>
              </div>
            ))}</div>)}
          </div>
        </>) : null}
      </div>)}
 
      {/* COBROS */}
      {tab === 'cobros' && (<div className="animate-fade-up">
        {!configPago ? <p className="text-center text-[#A89585] py-8">Cargando configuración...</p> : (<>

          {/* Estado del cobro: tiene que quedar clarísimo cuando está apagado */}
          <div className={'card mb-6 border-2 ' + (configPago.cobro_activo ? 'border-[#6B8F6B]' : 'border-[#C47070]')}>
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <p className={'font-semibold text-lg ' + (configPago.cobro_activo ? 'text-[#6B8F6B]' : 'text-[#C47070]')}>
                  {configPago.cobro_activo ? '🟢 Cobro activado' : '🔴 Cobro desactivado'}
                </p>
                <p className="text-sm text-[#A89585] mt-1 max-w-xl">
                  {configPago.cobro_activo
                    ? 'Las clientas abonan al reservar desde la web. El turno se confirma recién cuando el pago está aprobado.'
                    : 'Las clientas reservan sin pagar, como siempre. Nada de lo de abajo tiene efecto todavía.'}
                </p>
              </div>
              <button onClick={handleToggleCobro} disabled={guardandoConfig} className="btn-primary whitespace-nowrap">
                {configPago.cobro_activo ? 'Desactivar cobro' : 'Activar cobro'}
              </button>
            </div>
          </div>

          {/* Montos y tiempos */}
          <div className="card mb-6">
            <h4 className="font-semibold text-[#8B6F5E] mb-4">Configuración de cobro</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-[#A89585] mb-1 block">Monto de la seña</label>
                <input type="number" min="1" max="200000" step="100" value={configPagoForm.sena_monto} onChange={e => setConfigPagoForm({ ...configPagoForm, sena_monto: e.target.value })} className="input-field" />
                <p className="text-xs text-[#A89585] mt-1">Monto fijo, una sola seña por reserva.</p>
              </div>
              <div>
                <label className="text-xs text-[#A89585] mb-1 block">Minutos para completar el pago</label>
                <input type="number" min="5" max="60" value={configPagoForm.hold_minutos} onChange={e => setConfigPagoForm({ ...configPagoForm, hold_minutos: e.target.value })} className="input-field" />
                <p className="text-xs text-[#A89585] mt-1">Cuánto se le reserva el horario mientras paga. Después se libera solo.</p>
              </div>
            </div>
            <div className="mt-4">
              <label className="text-xs text-[#A89585] mb-1 block">Texto para la clienta antes de pagar (opcional)</label>
              <input type="text" value={configPagoForm.texto_checkout} onChange={e => setConfigPagoForm({ ...configPagoForm, texto_checkout: e.target.value })} placeholder="Ej: La seña se descuenta del total al momento del turno." className="input-field" />
            </div>
            <button onClick={handleGuardarMontos} disabled={guardandoConfig} className="btn-primary mt-4">
              {guardandoConfig ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>

          {/* Clientas con pago total anticipado */}
          <div className="card">
            <h4 className="font-semibold text-[#8B6F5E] mb-1">Clientas que abonan el 100% por adelantado</h4>
            <p className="text-sm text-[#A89585] mb-4">Estas clientas pagan el servicio completo al reservar, en lugar de la seña. Para agregar una, entrá a su ficha desde la pestaña Clientes.</p>
            {restricciones.length === 0 ? <p className="text-sm text-[#A89585]">No hay ninguna clienta marcada.</p> : (<div className="space-y-2">{restricciones.map(r => (
              <div key={r.id} className="flex items-start justify-between bg-[#F5F0EB] rounded-lg p-3 gap-3">
                <div>
                  <p className="text-sm font-medium">{r.cliente_nombre || '(sin nombre)'} {r.cliente_apellido || ''}</p>
                  <p className="text-xs text-[#A89585]">{r.cliente_telefono}</p>
                  {r.motivo && <p className="text-xs text-[#A89585] mt-1">Motivo: {r.motivo}</p>}
                </div>
                <div className="text-right whitespace-nowrap">
                  <p className="text-xs text-[#A89585]">{format(new Date(r.updated_at), "d MMM yyyy", {locale: es})}</p>
                  <button onClick={() => handleQuitarPagoTotal(r.cliente_telefono)} className="text-xs text-[#C47070] hover:underline cursor-pointer mt-1">Quitar</button>
                </div>
              </div>
            ))}</div>)}
          </div>
          {/* Holds activos: pagos en curso que están ocupando un horario */}
          {reservasPendientes.length > 0 && (
            <div className="card mt-6 border-2 border-[#E8B84B]">
              <h4 className="font-semibold text-[#8B6F5E] mb-1">⏳ Pagos en curso ({reservasPendientes.length})</h4>
              <p className="text-sm text-[#A89585] mb-3">
                Estas clientas están pagando ahora. Su horario está reservado hasta que termine el tiempo;
                si no completan el pago, se libera solo.
              </p>
              <div className="space-y-2">{reservasPendientes.map(r => (
                <div key={r.id} className="flex items-center justify-between bg-[#F5F0EB] rounded-lg p-3 gap-3">
                  <div>
                    <p className="text-sm font-medium">{r.cliente_nombre} {r.cliente_apellido}</p>
                    <p className="text-xs text-[#A89585]">
                      {format(fechaLocal(r.fecha), "EEE d MMM", {locale: es})} · {r.hora_inicio} a {r.hora_fin} hs · {r.cliente_telefono}
                    </p>
                  </div>
                  <div className="text-right whitespace-nowrap">
                    <p className="text-sm font-bold text-[#8B6F5E]">${r.monto.toLocaleString('es-AR')}</p>
                    <p className="text-xs text-[#A89585]">vence {format(new Date(r.expira_at), "HH:mm")}</p>
                  </div>
                </div>
              ))}</div>
            </div>
          )}

          {/* Historial de pagos */}
          <div className="card mt-6">
            <h4 className="font-semibold text-[#8B6F5E] mb-3">💰 Pagos recibidos</h4>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
              <div>
                <label className="text-xs text-[#A89585] mb-1 block">Desde</label>
                <input type="date" value={filtroPagos.desde} onChange={e => setFiltroPagos({ ...filtroPagos, desde: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="text-xs text-[#A89585] mb-1 block">Hasta</label>
                <input type="date" value={filtroPagos.hasta} onChange={e => setFiltroPagos({ ...filtroPagos, hasta: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="text-xs text-[#A89585] mb-1 block">Estado</label>
                <select value={filtroPagos.estado} onChange={e => setFiltroPagos({ ...filtroPagos, estado: e.target.value })} className="input-field">
                  <option value="">Todos</option>
                  <option value="approved">Aprobados</option>
                  <option value="refunded">Reembolsados</option>
                  <option value="rejected">Rechazados</option>
                  <option value="cancelled">Cancelados</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#A89585] mb-1 block">Teléfono</label>
                <input type="text" value={filtroPagos.telefono} onChange={e => setFiltroPagos({ ...filtroPagos, telefono: e.target.value })} placeholder="1123456789" className="input-field" />
              </div>
            </div>

            {pagos.length === 0 ? (
              <p className="text-sm text-[#A89585]">No hay pagos registrados con esos filtros.</p>
            ) : (<div className="space-y-2">{pagos.map(p => (
              <div key={p.id} className="bg-[#F5F0EB] rounded-lg p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">
                      {p.turnos[0]?.cliente || p.cliente_telefono}
                      <span className={'ml-2 text-xs px-2 py-0.5 rounded-full ' + (
                        p.estado === 'approved' ? 'bg-[#E8F5E8] text-[#6B8F6B]'
                          : p.estado === 'refunded' ? 'bg-[#FFF3E0] text-[#B8860B]'
                          : 'bg-[#FBEAEA] text-[#C47070]')}>
                        {p.estado}
                      </span>
                      <span className="ml-1 text-xs px-2 py-0.5 rounded-full bg-white text-[#8B6F5E]">
                        {p.tipo === 'total' ? 'pago total' : 'seña'}
                      </span>
                    </p>
                    <p className="text-xs text-[#A89585] mt-0.5">
                      {format(new Date(p.created_at), "d MMM yyyy HH:mm", {locale: es})} · {p.cliente_telefono}
                      {p.metodo ? ' · ' + p.metodo : ''}
                    </p>
                    {p.turnos.map(t => (
                      <p key={t.id} className="text-xs text-[#8B6F5E] mt-0.5">
                        {t.servicio}{t.fecha ? ' · ' + format(fechaLocal(t.fecha), "d MMM", {locale: es}) + ' ' + t.hora_inicio + ' hs' : ''}
                        {t.estado === 'cancelado' && <span className="text-[#C47070]"> (turno cancelado)</span>}
                      </p>
                    ))}
                  </div>
                  <div className="text-right whitespace-nowrap">
                    <p className="text-sm font-bold text-[#8B6F5E]">${p.monto.toLocaleString('es-AR')}</p>
                    {p.estado === 'approved' && (
                      <button onClick={() => handleReembolsar(p)} className="text-xs text-[#C47070] hover:underline cursor-pointer mt-1">
                        Reembolsar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}</div>)}

            {paginasPagos > 1 && (
              <div className="flex items-center justify-center gap-3 mt-4">
                <button disabled={paginaPagos <= 1} onClick={() => setPaginaPagos(paginaPagos - 1)} className="text-sm text-[#8B6F5E] disabled:text-[#D6CFC7] cursor-pointer">‹ Anterior</button>
                <span className="text-xs text-[#A89585]">{paginaPagos} de {paginasPagos}</span>
                <button disabled={paginaPagos >= paginasPagos} onClick={() => setPaginaPagos(paginaPagos + 1)} className="text-sm text-[#8B6F5E] disabled:text-[#D6CFC7] cursor-pointer">Siguiente ›</button>
              </div>
            )}
          </div>
        </>)}
      </div>)}

      {/* WAITLIST */}
      {tab === 'waitlist' && (<div className="animate-fade-up">
        <p className="text-sm text-[#A89585] mb-4">Clientas anotadas esperando que se libere un turno. Cuando canceles uno, podés avisarles.</p>
        {Object.keys(waitlistPorFecha).length === 0 ? <p className="text-center text-[#A89585] py-8">No hay nadie en lista de espera</p> : (<div className="space-y-6">{Object.entries(waitlistPorFecha).sort((a, b) => a[0].localeCompare(b[0])).map(([fecha, entries]) => (
          <div key={fecha}>
            <h4 className="font-semibold text-[#8B6F5E] mb-2 capitalize">{format(fechaLocal(fecha), "EEEE d 'de' MMMM", {locale: es})}</h4>
            <div className="space-y-2">{entries.map(w => (
              <div key={w.id} className="card flex items-center justify-between">
                <div>
                  <p className="font-semibold">{w.cliente_nombre} {w.cliente_apellido}</p>
                  <p className="text-sm text-[#A89585]">{w.cliente_telefono}</p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[#F5F0EB] text-[#8B6F5E]">{w.servicio?.nombre || 'Servicio'}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[#F5F0EB] text-[#8B6F5E]">{w.franja === 'manana' ? '☀️ Mañana' : '🌙 Tarde'}</span>
                  </div>
                </div>
                <a href={`https://wa.me/549${w.cliente_telefono}`} target="_blank" rel="noopener noreferrer" className="text-sm text-[#6B8F6B] hover:underline cursor-pointer">WhatsApp →</a>
              </div>
            ))}</div>
          </div>
        ))}</div>)}
      </div>)}

      {tab === 'equipo' && <EquipoTab token={token} showMsg={showMsg} showErr={showErr} />}

    </div>
  );
}
 
