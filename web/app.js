(() => {
  'use strict';

  /* ---------- helpers ---------- */
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const nfMoney = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nfInt = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });
  const money = (cents) => 'S/ ' + nfMoney.format((Number(cents) || 0) / 100);
  const moneyShort = (cents) => {
    const v = (Number(cents) || 0) / 100;
    if (v >= 1000) return 'S/ ' + (v / 1000).toLocaleString('es-PE', { maximumFractionDigits: 1 }) + 'k';
    return 'S/ ' + nfInt.format(v);
  };
  const signedMoney = (cents) => (cents < 0 ? '−' + money(-cents) : (cents > 0 ? '+' + money(cents) : money(0)));
  const qty = (centi, unit) => nfMoney.format((Number(centi) || 0) / 100) + ' ' + esc(unit || '');
  const qtyShort = (centi, unit) => nfInt.format(Math.round((Number(centi) || 0) / 100)) + ' ' + esc(unit || '');
  const pctOf = (a, b) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a * 100) / b))) : 0);
  const levelOf = (p) => (p.capacity_centi > 0 ? Math.max(0, Math.min(100, (p.stock_centi * 100) / p.capacity_centi)) : 0);
  const oneLine = (s, max = 42) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > max ? t.slice(0, max - 1) + '…' : t; };
  const ticketNo = (sale) => (sale && sale.ticket_number) || `B001-${String((sale && sale.id) || 0).padStart(6, '0')}`;

  const dtFmt = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const timeFmt = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hour12: false });
  const clockFmt = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const dateLongFmt = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', weekday: 'long', day: 'numeric', month: 'long' });
  const dayKeyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' });
  const wdShortFmt = new Intl.DateTimeFormat('es-PE', { timeZone: 'UTC', weekday: 'short' });

  const parseDate = (iso) => { if (!iso) return null; const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : d; };
  const fmtTime = (iso) => { const d = parseDate(iso); return d ? timeFmt.format(d) : '—'; };
  const fmtDT = (iso) => { const d = parseDate(iso); return d ? dtFmt.format(d) : '—'; };
  const dayKey = (date) => dayKeyFmt.format(date);
  const wdShort = (key) => { try { return wdShortFmt.format(new Date(key + 'T12:00:00Z')).replace('.', '').toUpperCase(); } catch { return key.slice(5); } };
  const dateLong = (date = new Date()) => { const s = dateLongFmt.format(date); return s.charAt(0).toUpperCase() + s.slice(1); };

  const parseMoney = (raw) => {
    if (raw === null || raw === undefined) return NaN;
    const s = String(raw).replace(/S\//gi, '').replace(/\s/g, '').replace(',', '.');
    if (s === '' || !/^-?\d+(\.\d*)?$/.test(s)) return NaN;
    return Math.round(Number(s) * 100);
  };
  const parseQty = (raw) => {
    const s = String(raw ?? '').trim().replace(',', '.');
    if (s === '' || !/^-?\d+(\.\d*)?$/.test(s)) return NaN;
    return Math.round(Number(s) * 100);
  };

  /* ---------- input filters & validators (server re-validates) ---------- */
  const MAX_MONEY_CENTS = 10000000;
  const MAX_CASH_CENTS = 100000000;
  const LARGE_DIFF_CENTS = 5000;
  const hasLetter = (s) => /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(String(s || ''));
  const validPlate = (s) => /^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(String(s || ''));
  const validDocument = (s) => /^(\d{8}|\d{11})$/.test(String(s || ''));
  const validName = (s) => { const t = String(s || '').trim(); return t.length >= 3 && t.length <= 80 && hasLetter(t); };
  const validOperator = (s) => { const t = String(s || '').trim(); return t.length >= 3 && t.length <= 60 && hasLetter(t); };
  const validSupplier = (s) => { const t = String(s || '').trim(); return t.length >= 3 && t.length <= 80 && hasLetter(t); };
  const validUserFullName = (s) => { const t = String(s || '').trim(); return t.length >= 3 && t.length <= 60 && hasLetter(t); };
  const validUsername = (s) => /^[a-z][a-z0-9._-]{2,23}$/.test(String(s || '').trim());
  const validNewPassword = (s) => { const t = String(s || ''); return t.length >= 8 && t.length <= 128; };
  const validRuc = (s) => { const t = String(s || '').trim(); return t === '' || /^\d{11}$/.test(t); };
  const validGrifoName = (s) => { const t = String(s || '').trim(); return t.length >= 2 && t.length <= 60 && hasLetter(t); };
  const FILTERS = {
    decimal(v) {
      let s = String(v ?? '').replace(/,/g, '.').replace(/[^\d.]/g, '');
      const dot = s.indexOf('.');
      let intPart = dot >= 0 ? s.slice(0, dot) : s;
      let decPart = dot >= 0 ? s.slice(dot + 1).replace(/\./g, '').slice(0, 2) : '';
      intPart = intPart.replace(/^0+(?=\d)/, '').slice(0, 6);
      if (intPart === '' && dot >= 0) intPart = '0';
      return dot >= 0 ? `${intPart}.${decPart}` : intPart;
    },
    plate(v) {
      const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      return s.length > 3 ? `${s.slice(0, 3)}-${s.slice(3)}` : s;
    },
    document(v) {
      return String(v ?? '').replace(/\D/g, '').slice(0, 11);
    },
    name(v) {
      return String(v ?? '').replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ .&'-]/g, '').replace(/\s{2,}/g, ' ').slice(0, 80);
    },
    supplier(v) {
      return String(v ?? '').replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .\-·/#°°,&()]/g, '').replace(/\s{2,}/g, ' ').slice(0, 80);
    },
    chat(v) {
      return String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 300);
    },
    count(v) {
      return String(v ?? '').replace(/\D/g, '').slice(0, 4);
    },
    businessName(v) {
      return String(v ?? '').replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .&'\-]/g, '').replace(/\s{2,}/g, ' ').slice(0, 60);
    },
    address(v) {
      return String(v ?? '').replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .,#°º/\-]/g, '').replace(/\s{2,}/g, ' ').slice(0, 120);
    },
  };
  function applyFilter(input) {
    if (!(input instanceof HTMLInputElement)) return;
    const fn = FILTERS[input.dataset.filter || ''];
    if (!fn) return;
    const next = fn(input.value);
    if (next !== input.value) input.value = next;
  }
  function setInvalid(el, bad) {
    if (!el) return;
    el.classList.toggle('is-invalid', !!bad);
    if (bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
  }

  const PAYMENTS = [['tarjeta', 'Tarjeta'], ['efectivo', 'Efectivo'], ['yape', 'Yape'], ['plin', 'Plin'], ['credito', 'Crédito']];
  const OPERATOR_PAYMENTS = [['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta']];
  const PAY_LABEL = Object.fromEntries(PAYMENTS);
  const payLabel = (m) => PAY_LABEL[m] || m || 'Otro';
  const TONE = { red: 'tone-red', pink: 'tone-pink', yellow: 'tone-yellow', lav: 'tone-lav', cream: 'tone-cream', green: 'tone-green' };
  const toneOf = (color) => TONE[color] || 'tone-red';
  const ROUTES = {
    panel: { crumb: 'Panel' },
    ventas: { crumb: 'Ventas' },
    tanques: { crumb: 'Tanques' },
    productos: { crumb: 'Combustibles' },
    turnos: { crumb: 'Turnos y caja' },
    clientes: { crumb: 'Clientes' },
    reportes: { crumb: 'Reportes' },
    usuarios: { crumb: 'Usuarios' },
    configuracion: { crumb: 'Configuración' },
    auditoria: { crumb: 'Auditoría' },
  };
  const ROLES = {
    operador: { label: 'Operador', home: 'ventas', routes: ['ventas', 'tanques'] },
    admin: { label: 'Administrador', home: 'panel', routes: ['panel', 'ventas', 'tanques', 'productos', 'turnos', 'clientes', 'reportes', 'usuarios', 'configuracion', 'auditoria'] },
  };
  const TOKEN_KEY = 'grifo_token';
  const SOUND_KEY = 'grifo_sound';
  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
  const setToken = (token) => { try { if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY); } catch { /* noop */ } };
  const soundEnabled = () => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } };
  const saveSound = (on) => { try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* noop */ } };

  const ICONS = {
    drop: { vb: '0 0 200 220', fill: true, body: '<path d="M100 10 C 132 62 168 110 168 150 A 68 68 0 1 1 32 150 C 32 110 68 62 100 10 Z" fill="currentColor"/>' },
    grid: { body: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>' },
    receipt: { body: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3z"/><path d="M9 8h6M9 12h6M9 16h3"/>' },
    tank: { body: '<path d="M4 21V7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v14"/><path d="M2.5 21h15"/><path d="M8 8h4M8 12h4"/><path d="M16 10h2.5a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V9l-3-3"/>' },
    tag: { body: '<path d="M20.6 13.4 12.4 21.6a2 2 0 0 1-2.8 0l-7.2-7.2A2 2 0 0 1 2 13V4a2 2 0 0 1 2-2h9a2 2 0 0 1 1.4.6l6.2 6.2a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>' },
    wallet: { body: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><circle cx="17" cy="15" r="1.3"/>' },
    users: { body: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
    chart: { body: '<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/>' },
    plus: { body: '<path d="M12 5v14M5 12h14"/>' },
    arrow: { body: '<path d="M4 12h15M13 6l6 6-6 6"/>' },
    x: { body: '<path d="M6 6l12 12M18 6L6 18"/>' },
    check: { body: '<path d="M4 12.5l5 5L20 6.5"/>' },
    alert: { body: '<path d="M12 3 2.5 20h19L12 3z"/><path d="M12 9v5M12 17h.01"/>' },
    info: { body: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>' },
    clock: { body: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' },
    trend: { body: '<path d="M3 17l6-6 4 4 7-8"/><path d="M14 7h6v6"/>' },
    coins: { body: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10h5M9.5 14h5"/>' },
    card: { body: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>' },
    bolt: { body: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z"/>' },
    fuel: { body: '<path d="M14 3H7a2 2 0 0 0-2 2v16h10V5a2 2 0 0 0-1-2z"/><path d="M5 11h10"/><path d="M14 8h2l3 3v7a1.5 1.5 0 0 1-3 0v-4h-2"/>' },
    download: { body: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 21h16"/>' },
    lock: { body: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><path d="M12 15v2.5"/>' },
    refresh: { body: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>' },
    key: { body: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.8 12.2 20 3M15.5 7.5l3 3M12.5 10.5l2 2"/>' },
    trash: { body: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>' },
  };
  const icon = (name) => {
    const it = ICONS[name];
    if (!it) return '';
    if (it.fill) return `<svg viewBox="${it.vb}" aria-hidden="true" focusable="false">${it.body}</svg>`;
    return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${it.body}</svg>`;
  };
  const emptyState = (title, text, iconName = 'drop') => `<div class="empty">${icon(iconName)}<strong>${esc(title)}</strong><p>${esc(text)}</p></div>`;
  const paymentBadge = (method) => `<span class="badge badge-${esc(method)}">${esc(payLabel(method))}</span>`;
  const ROLE_LABEL = { admin: 'Administrador', operador: 'Operador' };
  const roleLabel = (role) => ROLE_LABEL[role] || role || '—';
  const AUDIT_LABEL = {
    'shift.open': 'Apertura de turno',
    'shift.close': 'Cierre de turno',
    'product.price': 'Cambio de precio',
    'auth.login': 'Inicio de sesión',
    'auth.login_failed': 'Login fallido',
    'auth.logout': 'Cierre de sesión',
    'auth.password_change': 'Cambio de contraseña',
    'backup.create': 'Respaldo',
    'settings.update': 'Configuración',
    'user.create': 'Usuario creado',
    'user.update': 'Usuario editado',
    'user.password_reset': 'Contraseña restablecida',
    'user.active': 'Estado de usuario',
    'user.revoke_sessions': 'Sesiones revocadas',
  };
  const auditLabel = (action) => AUDIT_LABEL[action] || action || '—';
  const auditTone = (action) => {
    if (action === 'auth.login_failed') return 'red';
    if (action === 'shift.close' || action === 'product.price' || action === 'backup.create') return 'yellow';
    if (action.startsWith('user.') || action === 'settings.update') return 'pink';
    if (action === 'auth.login' || action === 'shift.open') return 'green';
    return 'lav';
  };

  /* ---------- state ---------- */
  const STATION_KEY = 'grifo_station';
  const state = {
    role: 'operador',
    user: null,
    station: '',
    route: null,
    dashboard: null,
    products: [],
    pumps: [],
    customers: [],
    sales: [],
    shifts: [],
    refills: [],
    report: null,
    users: [],
    audit: [],
    settings: { grifo_name: 'El Grifo', grifo_ruc: '', grifo_address: '' },
    activity: null,
    pendingClose: null,
    sale: { product_id: 0, mode: 'monto', amount: '20', quantity: '10', qty_fresh: true, payment_method: 'efectivo', cash_received: '', pump_id: 0, customer_id: 0, plate: '' },
    chat: { open: false, busy: false, greeted: false, messages: [], suggestions: ['¿Cómo están los tanques?', '¿Cuánto vendimos hoy?', 'Resumen del turno', '¿Quién debe más?'] },
    renderToken: 0,
  };

  /* ---------- api ---------- */
  async function api(path, opts = {}) {
    const token = getToken();
    const init = { method: opts.method || 'GET', headers: { Accept: 'application/json' } };
    if (token) init.headers.Authorization = `Bearer ${token}`;
    if (opts.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    const tries = (init.method === 'GET' && opts.retry !== false) ? 2 : 1;
    let res = null;
    let netErr = null;
    for (let i = 0; i < tries; i += 1) {
      try {
        res = await fetch(path, init);
        netErr = null;
        break;
      } catch {
        netErr = new Error('No se pudo conectar con el servidor local. Revisa que Blood esté encendido.');
        if (i + 1 < tries) await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }
    if (!res) {
      if (netErr) netErr.network = true;
      throw netErr || new Error('No se pudo conectar con el servidor local');
    }
    let data = null;
    const text = await res.text();
    if (text) { try { data = JSON.parse(text); } catch { data = null; } }
    if (!res.ok) {
      const msg = (data && (data.message || (data.error && data.error.message) || data.detail)) || `Error ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      if (res.status === 401 && path !== '/api/auth/login') handleUnauthorized();
      throw err;
    }
    return data;
  }

  /* ---------- toast ---------- */
  function toast(message, kind = 'ok') {
    const host = $('#toast');
    if (!host) return;
    const el = document.createElement('div');
    el.className = 'toast' + (kind === 'error' ? ' is-error' : '');
    el.textContent = message;
    host.appendChild(el);
    setTimeout(() => { el.classList.add('is-out'); setTimeout(() => el.remove(), 300); }, 4200);
  }

  /* ---------- modal ---------- */
  let lastFocus = null;
  function openModal(html) {
    lastFocus = document.activeElement;
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-backdrop" data-backdrop="1"><section class="modal" role="dialog" aria-modal="true">${html}</section></div>`;
    const focusable = root.querySelector('input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea, button');
    if (focusable) setTimeout(() => { try { focusable.focus({ preventScroll: true }); } catch { /* noop */ } }, 30);
  }
  function closeModal() {
    const root = $('#modal-root');
    if (!root) return;
    const hadModal = root.children.length > 0;
    root.innerHTML = '';
    let restored = false;
    if (lastFocus && typeof lastFocus.focus === 'function' && document.contains(lastFocus)) {
      try { lastFocus.focus({ preventScroll: true }); restored = document.activeElement === lastFocus; } catch { /* noop */ }
    }
    lastFocus = null;
    const active = document.activeElement;
    const lostFocus = !active || active === document.body || !restored;
    if (hadModal && lostFocus && !document.body.classList.contains('is-locked') && state.route === 'ventas' && document.getElementById('saleValue')) refocusSaleEl('saleValue');
  }
  const modalShell = (title, sub, body) => `
    <header class="modal-head">
      <h2>${esc(title)}</h2>
      <button class="icon-btn" type="button" data-action="close-modal" aria-label="Cerrar">${icon('x')}</button>
    </header>
    ${sub ? `<p class="modal-sub">${sub}</p>` : ''}
    ${body}`;

  /* ---------- ticket, sonido y exportación ---------- */
  let audioCtx = null;
  function playSaleSound() {
    if (!soundEnabled()) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = audioCtx || new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      [880, 1318.5].forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const t0 = now + i * 0.09;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.07, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.2);
      });
    } catch { /* audio opcional */ }
  }
  function toggleSound() {
    const next = !soundEnabled();
    saveSound(next);
    updateSoundToggle();
    toast(next ? 'Sonido de venta activado' : 'Sonido de venta desactivado');
    if (next) playSaleSound();
  }
  function settingsTicketBrandHTML(settings, preview = false) {
    const cfg = settings || state.settings || {};
    const name = String(cfg.grifo_name || 'El Grifo').trim() || 'El Grifo';
    const ruc = String(cfg.grifo_ruc || '').trim();
    const address = String(cfg.grifo_address || '').trim();
    return `<div class="ticket-brand">
      <strong>${esc(name.toUpperCase())}</strong>
      <span>Estación de servicio · comprobante de venta</span>
      ${ruc ? `<span class="ticket-brand-meta">RUC ${esc(ruc)}</span>` : ''}
      ${address ? `<span class="ticket-brand-meta">${esc(preview ? oneLine(address, 48) : address)}</span>` : ''}
    </div>`;
  }
  function ticketHTML(sale) {
    const isCash = sale.payment_method === 'efectivo';
    const who = state.user ? state.user.name : '';
    const station = state.station ? `<div class="ticket-line ticket-sub"><span>Estación</span><span>${esc(state.station)}</span></div>` : '';
    const pump = sale.pump_name ? `<div class="ticket-line ticket-sub"><span>Surtidor</span><span>${esc(sale.pump_name)}</span></div>` : '';
    const customer = sale.customer_name
      ? `<div class="ticket-line ticket-sub"><span>Cliente</span><span>${esc(oneLine(sale.customer_name, 28))}${sale.plate ? ` · ${esc(sale.plate)}` : ''}</span></div>`
      : (sale.plate ? `<div class="ticket-line ticket-sub"><span>Placa</span><span>${esc(sale.plate)}</span></div>` : '');
    const cash = isCash && sale.cash_received_cents > 0
      ? `<div class="ticket-line ticket-sub"><span>Efectivo recibido</span><span>${money(sale.cash_received_cents)}</span></div><div class="ticket-line ticket-sub"><span>Vuelto</span><span>${money(sale.change_cents)}</span></div>`
      : '';
    return `<div class="ticket-sheet" id="ticketSheet">
      ${settingsTicketBrandHTML(state.settings)}
      <div class="ticket-meta"><span>${esc(ticketNo(sale))}</span><span>${esc(fmtDT(sale.created_at))}</span></div>
      <div class="ticket-lines">
        <div class="ticket-line"><span>${esc(sale.product_name)} (${esc(sale.product_tag)})</span></div>
        <div class="ticket-line"><span>${qty(sale.quantity_centi, sale.unit)} × ${money(sale.unit_price_cents)}</span><b>${money(sale.total_cents)}</b></div>
        <div class="ticket-line ticket-sub"><span>Pago</span><span>${esc(payLabel(sale.payment_method))}</span></div>
        ${cash}
        ${pump}${station}${customer}
        ${who ? `<div class="ticket-line ticket-sub"><span>Atendido por</span><span>${esc(oneLine(who, 26))}</span></div>` : ''}
      </div>
      <div class="ticket-total"><span>TOTAL</span><strong>${money(sale.total_cents)}</strong></div>
      <p class="ticket-thanks">¡Gracias por su compra!</p>
    </div>`;
  }
  function openTicketModal(sale, opts = {}) {
    const reprint = !!opts.reprint;
    openModal(modalShell(reprint ? 'Reimprimir ticket' : 'Venta registrada', `Recibo ${esc(ticketNo(sale))} · ${money(sale.total_cents)}`, `
      ${reprint ? '' : '<div class="ticket-success" aria-hidden="true"><span><svg viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5"/></svg></span></div>'}
      ${ticketHTML(sale)}
      <div class="modal-actions ticket-actions">
        <button class="btn btn-ghost" type="button" data-action="close-modal">${reprint ? 'Cerrar' : 'Nueva venta'}</button>
        <button class="btn btn-primary" type="button" data-action="print-ticket">${icon('receipt')}Imprimir ticket</button>
      </div>
    `));
    const modal = $('#modal-root .modal');
    if (modal) modal.classList.add('modal-ticket');
    if (!reprint) playSaleSound();
  }
  function findSale(id) {
    const n = Number(id);
    const groups = [state.sales, (state.dashboard && state.dashboard.recent_sales) || []];
    for (const list of groups) {
      const found = (list || []).find((s) => s.id === n);
      if (found) return found;
    }
    return null;
  }
  async function downloadReportCsv() {
    const token = getToken();
    try {
      const res = await fetch('/api/reports/export.csv', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (res.status === 401) { handleUnauthorized(); return; }
      if (!res.ok) {
        let msg = `Error ${res.status}`;
        try { const j = await res.json(); msg = j.message || msg; } catch { /* noop */ }
        throw new Error(msg);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'reporte-grifo.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('Reporte CSV descargado');
    } catch (err) {
      toast(err.message || 'No se pudo exportar el reporte', 'error');
    }
  }
  async function runBackup() {
    try {
      const res = await api('/api/admin/backup', { method: 'POST' });
      noteAction('Respaldo creado · ' + res.file);
      toast(`Respaldo creado: ${res.file}`);
    } catch (err) {
      toast(err.message || 'No se pudo crear el respaldo', 'error');
    }
  }

  /* ---------- shell ---------- */
  function setTopActivity(kind, text) {
    if (!text) return;
    state.activity = { kind, text };
    const host = $('#topActivity');
    const label = $('#topActivityText');
    if (!host || !label) return;
    host.dataset.kind = kind;
    label.textContent = text;
    host.title = text;
    host.hidden = false;
  }
  const noteAction = (text) => setTopActivity('action', text);
  const noteSale = (sale) => setTopActivity('sale', `Última venta ${ticketNo(sale)} · ${money(sale.total_cents)}`);
  function applySettings() {
    const s = state.settings || {};
    const name = String(s.grifo_name || 'El Grifo').trim() || 'El Grifo';
    $$('[data-brand-name]').forEach((el) => { el.textContent = name.toUpperCase(); });
    const crumbBrand = $('#crumbBrand');
    if (crumbBrand) crumbBrand.textContent = oneLine(name, 28);
    const role = ROLES[state.role] ? state.role : 'operador';
    document.title = `${name} · ${role === 'operador' ? 'Despacho rápido' : 'ERP en Blood'}`;
  }
  async function loadSettings() {
    try {
      const s = await api('/api/settings', { retry: false });
      state.settings = {
        grifo_name: s.grifo_name || 'El Grifo',
        grifo_ruc: s.grifo_ruc || '',
        grifo_address: s.grifo_address || '',
      };
    } catch { /* usa valores por defecto si no hay sesión o red */ }
    applySettings();
  }
  function updateClock() {
    const el = $('#clock');
    if (el) el.textContent = clockFmt.format(new Date()).replace(',', ' ·');
  }
  function closeSidebar() {
    const sb = $('#sidebar'); const sc = $('#scrim'); const btn = $('.menu-btn');
    if (sb) sb.classList.remove('open');
    if (sc) sc.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }
  function openSidebar() {
    const sb = $('#sidebar'); const sc = $('#scrim'); const btn = $('.menu-btn');
    if (sb) sb.classList.add('open');
    if (sc) sc.hidden = false;
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }
  function renderShellShift() {
    const host = $('#sideShift');
    if (!host) return;
    const d = state.dashboard;
    if (!d) { host.innerHTML = '<strong><span class="dot"></span>Caja</strong><p>Consultando…</p>'; return; }
    if (d.shift_open) {
      host.className = 'side-shift is-open';
      host.innerHTML = `<strong><span class="dot"></span>Turno abierto</strong><p>${esc(d.shift_operator)} · desde ${esc(fmtTime(d.shift_opened_at))}</p><p>Caja esperada <b>${money(d.shift_expected_cash_cents)}</b></p>`;
    } else {
      host.className = 'side-shift';
      host.innerHTML = '<strong><span class="dot"></span>Caja cerrada</strong><p>No hay turno abierto.</p><p>Abre caja para registrar ventas.</p>';
    }
  }
  async function refreshShell() {
    try {
      const d = await api('/api/dashboard');
      state.dashboard = d;
      renderShellShift();
      if (!state.activity && d.recent_sales && d.recent_sales.length) noteSale(d.recent_sales[0]);
    } catch { /* shell stays as-is */ }
  }
  function updateSoundToggle() {
    const b = $('#soundToggle');
    if (!b) return;
    const on = soundEnabled();
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? 'Sonido de venta: sí' : 'Sonido de venta: no';
  }
  function applyRole() {
    const role = ROLES[state.role] ? state.role : 'operador';
    state.role = role;
    const conf = ROLES[role];
    const user = state.user;
    document.body.dataset.role = role;
    $$('.nav-item').forEach((a) => { a.hidden = !conf.routes.includes(a.dataset.nav); });
    $$('[data-admin-only]').forEach((el) => { el.hidden = role !== 'admin'; });
    const card = $('#userCard');
    if (card) card.hidden = !user;
    if (user) {
      const name = user.name || user.username || 'Usuario';
      const av = $('#userAvatar'); if (av) av.textContent = (name.trim().charAt(0) || 'G').toUpperCase();
      const nm = $('#userName'); if (nm) nm.textContent = oneLine(name, 22);
      const rl = $('#userRole'); if (rl) rl.textContent = `${conf.label} · @${user.username}`;
    }
    const brand = $('#brandLink');
    if (brand) brand.setAttribute('href', '#' + conf.home);
    const ventasLabel = $('[data-nav-label="ventas"]');
    if (ventasLabel) ventasLabel.textContent = role === 'operador' ? 'Despacho' : 'Ventas';
    applySettings();
    updateSoundToggle();
  }
  function clearTopActivity() {
    state.activity = null;
    const host = $('#topActivity');
    if (host) { host.hidden = true; host.removeAttribute('data-kind'); }
    const label = $('#topActivityText');
    if (label) label.textContent = '';
  }
  function showLogin(message = '') {
    state.user = null;
    state.role = 'operador';
    state.route = null;
    state.shifts = [];
    state.customers = [];
    state.users = [];
    state.audit = [];
    state.pendingClose = null;
    clearTopActivity();
    setToken('');
    closeModal();
    closeSidebar();
    toggleChat(false);
    const loginEl = $('#login');
    if (loginEl) loginEl.hidden = false;
    document.body.classList.add('is-locked');
    const card = $('#userCard'); if (card) card.hidden = true;
    setView('');
    const err = $('#loginError');
    if (err) { err.hidden = !message; err.textContent = message || ''; }
    const form = $('#loginForm');
    if (form) form.reset();
    const userInput = $('#loginUser');
    if (userInput) setTimeout(() => { try { userInput.focus({ preventScroll: true }); } catch { /* noop */ } }, 40);
  }
  function handleUnauthorized() {
    if (!state.user) return;
    showLogin('Tu sesión expiró o no es válida. Ingresa de nuevo.');
  }
  async function enterApp(user) {
    state.user = user;
    state.role = user.role === 'admin' ? 'admin' : 'operador';
    state.activity = null;
    const loginEl = $('#login');
    if (loginEl) loginEl.hidden = true;
    document.body.classList.remove('is-locked');
    applyRole();
    await Promise.all([loadSettings(), refreshShell()]);
    applySettings();
    await renderRoute();
  }
  async function submitLogin(form) {
    const fd = new FormData(form);
    const username = String(fd.get('username') || '').trim();
    const password = String(fd.get('password') || '');
    const errBox = $('#loginError');
    const btn = $('#loginSubmit');
    const showErr = (msg) => { if (errBox) { errBox.hidden = false; errBox.textContent = msg; } };
    if (!username || !password) {
      showErr('Escribe tu usuario y contraseña.');
      const empty = username ? $('#loginPass') : $('#loginUser');
      if (empty) empty.focus();
      return;
    }
    if (errBox) { errBox.hidden = true; errBox.textContent = ''; }
    if (btn) { btn.disabled = true; btn.textContent = 'Ingresando…'; }
    try {
      const res = await api('/api/auth/login', { method: 'POST', body: { username, password }, retry: false });
      setToken(res.token);
      await enterApp(res.user);
      toast(`Bienvenido, ${res.user.name}`);
    } catch (err) {
      setToken('');
      showErr(err && err.message ? err.message : 'No se pudo iniciar sesión');
      const pass = $('#loginPass');
      if (pass) { pass.value = ''; pass.focus(); }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Entrar'; }
    }
  }
  async function doLogout() {
    try { await api('/api/auth/logout', { method: 'POST', retry: false }); } catch { /* la sesión local se limpia igual */ }
    showLogin();
  }
  function setActiveNav(route) {
    $$('.nav-item').forEach((a) => {
      if (a.dataset.nav === route) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    const crumb = $('#crumb');
    if (crumb) crumb.textContent = route === 'ventas' && state.role === 'operador' ? 'Despacho rápido' : (ROUTES[route] || ROUTES.panel).crumb;
  }
  function setView(html) {
    const view = $('#view');
    if (view) view.innerHTML = html;
  }

  /* ---------- router ---------- */
  const RENDERERS = {};
  async function renderRoute() {
    if (!state.user) return;
    const conf = ROLES[state.role];
    const raw = (location.hash || ('#' + conf.home)).replace(/^#\/?/, '').split('?')[0] || conf.home;
    let route = ROUTES[raw] ? raw : conf.home;
    if (!conf.routes.includes(route)) {
      const home = '#' + conf.home;
      if (location.hash === home) route = conf.home;
      else { location.hash = home; return; }
    }
    closeSidebar();
    if (state.route !== route) closeModal();
    state.route = route;
    setActiveNav(route);
    const token = ++state.renderToken;
    const view = $('#view');
    if (view && !view.querySelector('.page-head')) {
      view.innerHTML = '<div class="loading"><span class="loading-drop" aria-hidden="true"></span><p>Cargando el grifo…</p></div>';
    }
    try {
      await RENDERERS[route](token);
    } catch (err) {
      if (token !== state.renderToken) return;
      if (!state.user || (err && err.status === 401)) return;
      setView(`<div class="page-head"><div><p class="overline">Algo salió mal</p><h1>Sin conexión</h1><p class="page-desc">${esc(err.message || String(err))}</p></div><div class="page-actions"><button class="btn btn-primary" type="button" data-action="reload">Reintentar</button></div></div>`);
    }
  }
  function go(route) {
    const target = '#' + route;
    if (location.hash === target) renderRoute(); else location.hash = target;
  }

  /* ---------- shared render pieces ---------- */
  function weekRows(week) {
    const map = new Map((week || []).map((d) => [d.day, d]));
    const todayKey = dayKey(new Date());
    const out = [];
    const now = Date.now();
    for (let i = 6; i >= 0; i -= 1) {
      const k = dayKey(new Date(now - i * 86400000));
      const row = map.get(k) || { day: k, total_cents: 0, quantity_centi: 0, count: 0 };
      out.push({ ...row, isToday: k === todayKey, label: wdShort(k) });
    }
    return out;
  }
  function weekBarsHTML(rows) {
    const max = Math.max(1, ...rows.map((r) => r.total_cents || 0));
    return `<div class="bars">${rows.map((r) => {
      const h = r.total_cents > 0 ? Math.max(5, Math.round((r.total_cents * 100) / max)) : 4;
      return `<div class="bar-col${r.isToday ? ' is-today' : ''}${r.total_cents > 0 ? '' : ' is-empty'}">
        <span class="bar-val">${r.total_cents > 0 ? moneyShort(r.total_cents) : '—'}</span>
        <div class="bar-fill" style="--h:${h}%"></div>
        <span class="bar-day">${esc(r.isToday ? 'HOY' : r.label)}</span>
      </div>`;
    }).join('')}</div>`;
  }
  function tankRowsHTML(tanks) {
    if (!tanks.length) return emptyState('Sin tanques', 'No hay combustibles con tanque asignado.', 'tank');
    return `<div class="tank-list">${tanks.map((t) => {
      const pct = levelOf(t);
      const low = t.min_stock_centi > 0 && t.stock_centi <= t.min_stock_centi;
      return `<div class="tank-row">
        <div class="tank-id"><strong>${esc(t.name)}</strong><span>${esc(t.tank_code)} · ${esc(t.tag)}</span></div>
        <div class="bar ${toneOf(t.color)}${low ? ' is-low' : ''}" role="img" aria-label="${Math.round(pct)}% de nivel"><i style="--w:${pct}%"></i></div>
        <div class="tank-pct${low ? ' is-low' : ''}"><b>${Math.round(pct)}%</b> · ${qtyShort(t.stock_centi, t.unit)}</div>
      </div>`;
    }).join('')}</div>`;
  }
  function mixHTML(mix) {
    if (!mix || !mix.length) return emptyState('Sin ventas hoy', 'El mix de pagos aparecerá cuando registres la primera venta del día.', 'card');
    const total = mix.reduce((acc, m) => acc + (m.total_cents || 0), 0) || 1;
    const toneFor = { efectivo: 'tone-green', tarjeta: 'tone-lav', yape: 'tone-pink', plin: 'tone-yellow', credito: 'tone-red' };
    return mix.map((m) => {
      const pct = Math.max(2, Math.round((m.total_cents * 100) / total));
      const tone = toneFor[m.method] || 'tone-cream';
      return `<div class="mix-row">
        <span>${esc(payLabel(m.method))}</span>
        <div class="bar ${tone}"><i style="--w:${pct}%"></i></div>
        <b title="${m.count} ventas">${money(m.total_cents)}</b>
      </div>`;
    }).join('');
  }
  function salesTableHTML(sales, compact = false) {
    if (!sales || !sales.length) return emptyState('Aún no hay ventas', 'Registra la primera venta del turno desde la sección Ventas.', 'receipt');
    if (compact) {
      return `<div class="table-wrap"><table class="data">
        <thead><tr><th>Recibo</th><th>Producto</th><th class="num">Total</th><th>Pago</th><th></th></tr></thead>
        <tbody>${sales.map((s) => `<tr>
          <td class="nowrap"><div class="cell-main"><strong>${esc(ticketNo(s))}</strong></div><span class="cell-sub">${esc(fmtTime(s.created_at))}</span></td>
          <td><div class="cell-main"><strong>${esc(s.product_name)}</strong><span class="tag">${esc(s.product_tag)}</span></div><span class="cell-sub">${qty(s.quantity_centi, s.unit)}${s.customer_name ? ' · ' + esc(oneLine(s.customer_name, 26)) : ''}${s.plate ? ' · ' + esc(s.plate) : ''}</span></td>
          <td class="num cell-amt">${money(s.total_cents)}${s.payment_method === 'efectivo' && s.change_cents > 0 ? `<span class="cell-sub">Vuelto ${money(s.change_cents)}</span>` : ''}</td>
          <td>${paymentBadge(s.payment_method)}</td>
          <td class="num"><button class="panel-link reprint-link" type="button" data-action="reprint-sale" data-id="${s.id}" aria-label="Reimprimir ticket ${esc(ticketNo(s))}">Reimprimir</button></td>
        </tr>`).join('')}</tbody>
      </table></div>`;
    }
    return `<div class="table-wrap table-wrap--scroll"><table class="data">
      <thead><tr><th>Recibo</th><th>Producto</th><th class="num">Cantidad</th><th class="num">Total</th><th>Pago</th><th>Cliente / placa</th><th>Surtidor</th><th></th></tr></thead>
      <tbody>${sales.map((s) => `<tr>
        <td class="nowrap"><div class="cell-main"><strong>${esc(ticketNo(s))}</strong></div><span class="cell-sub">${esc(fmtDT(s.created_at))}</span></td>
        <td><div class="cell-main"><strong>${esc(s.product_name)}</strong><span class="tag">${esc(s.product_tag)}</span></div><span class="cell-sub">${money(s.unit_price_cents)} / ${esc(s.unit)}</span></td>
        <td class="num">${qty(s.quantity_centi, s.unit)}</td>
        <td class="num cell-amt">${money(s.total_cents)}</td>
        <td>${paymentBadge(s.payment_method)}${s.payment_method === 'efectivo' && s.cash_received_cents > s.total_cents ? `<span class="cell-sub">Recibió ${money(s.cash_received_cents)} · Vuelto ${money(s.change_cents)}</span>` : ''}</td>
        <td>${s.customer_name ? `<div class="cell-main"><strong>${esc(oneLine(s.customer_name, 28))}</strong></div>` : '<span class="muted">—</span>'}${s.plate ? `<span class="cell-sub">${esc(s.plate)}</span>` : ''}</td>
        <td class="nowrap muted">${esc(s.pump_name || 'Mostrador')}</td>
        <td class="num"><button class="btn btn-soft btn-sm" type="button" data-action="reprint-sale" data-id="${s.id}">Reimprimir</button></td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  }
  function kpiHTML({ tone, tag, ico, value, sub }, i) {
    return `<article class="kpi kpi--${tone} reveal" style="--i:${i}">
      <div class="kpi-tag"><span>${esc(tag)}</span>${icon(ico)}</div>
      <div class="kpi-value">${value}</div>
      <div class="kpi-sub">${sub}</div>
    </article>`;
  }
  function currentShiftPanelHTML(d) {
    if (!d.shift_open) {
      return `<section class="panel shift-card reveal" style="--i:2">
        <div class="panel-head"><h3>Turno en curso</h3><span class="badge badge-closed">Cerrado</span></div>
        <p class="page-desc" style="margin-top:0">No hay caja abierta. Abre un turno para registrar ventas y controlar el efectivo.</p>
        <div class="page-actions" style="margin-top:16px">
          <button class="btn btn-primary" type="button" data-action="open-shift-modal">Abrir turno</button>
          <button class="btn btn-ghost" type="button" data-action="go" data-route="turnos">Ver turnos</button>
        </div>
      </section>`;
    }
    return `<section class="panel shift-card reveal" style="--i:2">
      <div class="panel-head"><h3>Turno en curso</h3><span class="badge badge-open">Abierto · #${d.shift_id}</span></div>
      <div class="shift-op"><strong>${esc(d.shift_operator)}</strong><span class="tag tag--yellow">Desde ${esc(fmtTime(d.shift_opened_at))}</span></div>
      <p class="shift-meta">Fondo inicial ${money(d.shift_opening_cash_cents)} · ${d.shift_sales_count} ventas registradas</p>
      <div class="stat-grid">
        <div class="stat"><span>Efectivo ventas</span><strong>${money(d.shift_cash_sales_cents)}</strong></div>
        <div class="stat"><span>Efectivo recibido</span><strong>${money(d.shift_cash_received_cents)}</strong></div>
        <div class="stat"><span>Vuelto entregado</span><strong>${money(d.shift_change_cents)}</strong></div>
        <div class="stat"><span>Caja esperada</span><strong>${money(d.shift_expected_cash_cents)}</strong></div>
        <div class="stat"><span>Ventas totales</span><strong>${money(d.shift_total_sales_cents)}</strong></div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" type="button" data-action="close-shift-modal">Cerrar caja</button>
        <button class="btn btn-ghost" type="button" data-action="go" data-route="turnos">Ver turnos</button>
      </div>
    </section>`;
  }

  /* ---------- view: panel ---------- */
  RENDERERS.panel = async (token) => {
    const d = await api('/api/dashboard');
    if (token !== state.renderToken) return;
    state.dashboard = d;
    renderShellShift();
    const avgTicket = d.today_tx > 0 ? Math.round(d.today_sales_cents / d.today_tx) : 0;
    const week = weekRows(d.week);
    const weekTotal = week.reduce((a, r) => a + (r.total_cents || 0), 0);
    const alerts = d.alerts || [];
    const shiftDesc = d.shift_open
      ? `Turno de <b style="color:var(--ink)">${esc(d.shift_operator)}</b> abierto desde las ${esc(fmtTime(d.shift_opened_at))}.`
      : 'Caja cerrada. Abre un turno para empezar a vender.';
    setView(`
      <div class="page-head reveal" style="--i:0">
        <div>
          <p class="overline">Resumen operativo</p>
          <h1>El grifo, <em>en vivo</em></h1>
          <p class="page-desc">${esc(dateLong())}. ${shiftDesc}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-ghost" type="button" data-action="backup-db">${icon('download')}Respaldar</button>
          <button class="btn btn-ghost" type="button" data-action="toggle-chat">${icon('drop')}Preguntar a Gotita</button>
          <button class="btn btn-primary" type="button" data-action="go" data-route="ventas">${icon('plus')}Nueva venta</button>
        </div>
      </div>
      ${!d.shift_open ? `<div class="notice notice-red reveal" style="--i:1"><span><strong>No hay turno abierto.</strong> Abre la caja para registrar ventas.</span><button class="btn btn-sm btn-primary" type="button" data-action="open-shift-modal">Abrir turno</button></div>` : ''}
      ${longShiftNoticeHTML(d)}
      ${alerts.length ? `<div class="notice notice-red reveal" style="--i:1"><span><strong>${alerts.length} producto${alerts.length === 1 ? '' : 's'} en nivel crítico:</strong> ${alerts.map((a) => esc(a.name)).join(', ')}.</span><button class="btn btn-sm btn-ghost" type="button" data-action="go" data-route="tanques">Revisar tanques</button></div>` : ''}
      <div class="kpis">
        ${kpiHTML({ tone: 'red', tag: 'Ventas de hoy', ico: 'receipt', value: money(d.today_sales_cents), sub: `<b>${d.today_tx}</b> ticket${d.today_tx === 1 ? '' : 's'} · prom. <b>${money(avgTicket)}</b>` }, 1)}
        ${kpiHTML({ tone: d.shift_open ? 'green' : 'pink', tag: 'Caja del turno', ico: 'wallet', value: d.shift_open ? money(d.shift_expected_cash_cents) : '<small>Sin turno</small>', sub: d.shift_open ? `Fondo ${money(d.shift_opening_cash_cents)} + efectivo <b>${money(d.shift_cash_sales_cents)}</b>` : 'Abre caja para empezar' }, 2)}
        ${kpiHTML({ tone: 'yellow', tag: 'Crédito por cobrar', ico: 'users', value: money(d.credit_outstanding_cents), sub: `<b>${d.customers_count}</b> cliente${d.customers_count === 1 ? '' : 's'} en cartera` }, 3)}
        ${kpiHTML({ tone: 'lav', tag: 'Volumen de hoy', ico: 'fuel', value: `${qtyShort(d.today_volume_centi, '')}<small> gal eq.</small>`, sub: `Combustible despachado · <b>${d.tanks.length}</b> tanque${d.tanks.length === 1 ? '' : 's'}` }, 4)}
      </div>
      <div class="dash-grid">
        <div class="stack">
          <section class="panel reveal" style="--i:3">
            <div class="panel-head"><h2>Ventas últimos 7 días</h2><span class="hint">Total ${money(weekTotal)}</span></div>
            ${weekBarsHTML(week)}
          </section>
          <section class="panel reveal" style="--i:4">
            <div class="panel-head"><h2>Últimas ventas</h2><button class="panel-link" type="button" data-action="go" data-route="ventas">Ver todas</button></div>
            ${salesTableHTML(d.recent_sales, true)}
          </section>
        </div>
        <div class="stack">
          ${currentShiftPanelHTML(d)}
          <section class="panel reveal" style="--i:3">
            <div class="panel-head"><h2>Nivel de tanques</h2><button class="panel-link" type="button" data-action="go" data-route="tanques">Gestionar</button></div>
            ${tankRowsHTML(d.tanks)}
          </section>
          <section class="panel reveal" style="--i:4">
            <div class="panel-head"><h2>Mix de pagos de hoy</h2><span class="hint">${d.payment_mix.reduce((a, m) => a + m.count, 0)} ventas</span></div>
            ${mixHTML(d.payment_mix)}
          </section>
        </div>
      </div>
    `);
  };

  /* ---------- view: ventas ---------- */
  const isFuel = (p) => p && p.category === 'combustible';
  const defaultQtyFor = () => '10';
  const defaultAmountFor = () => '20';
  const MODE_CHIPS = { monto: ['10', '20', '30', '50', '100'], volumen: ['5', '10', '15', '20'] };
  function pumpsFor(productId) { return state.pumps.filter((p) => p.product_id === productId); }
  function stationNames() {
    const out = [];
    for (const p of state.pumps) {
      const st = p.station || 'Estación 1';
      if (!out.includes(st)) out.push(st);
    }
    return out;
  }
  function matchStation(raw) {
    const names = stationNames();
    const q = String(raw || '').trim().toLowerCase();
    if (!q) return '';
    const exact = names.find((n) => n.toLowerCase() === q);
    if (exact) return exact;
    const m = q.match(/^(?:estacion|estación|est|e)[\s_-]*(\d+)$/);
    const idx = m ? Number(m[1]) : (/^\d+$/.test(q) ? Number(q) : NaN);
    if (Number.isInteger(idx) && idx >= 1 && idx <= names.length) return names[idx - 1];
    return '';
  }
  function saveStation(name) {
    try { localStorage.setItem(STATION_KEY, name); } catch { /* almacenamiento no disponible */ }
  }
  function ensureStation() {
    const names = stationNames();
    if (!names.length) { state.station = ''; return; }
    let urlRaw = '';
    try {
      const params = new URLSearchParams(location.search);
      urlRaw = params.get('estacion') || params.get('station') || '';
    } catch { urlRaw = ''; }
    const fromUrl = matchStation(urlRaw);
    if (fromUrl) { state.station = fromUrl; saveStation(fromUrl); return; }
    let saved = '';
    try { saved = localStorage.getItem(STATION_KEY) || ''; } catch { saved = ''; }
    const fromSaved = matchStation(saved);
    if (fromSaved) { state.station = fromSaved; return; }
    state.station = names[0];
    saveStation(state.station);
  }
  function stationPumps(productId) {
    const st = state.station;
    return state.pumps.filter((p) => p.product_id === productId && (!st || (p.station || 'Estación 1') === st));
  }
  function salePumpsFor(productId) {
    return state.role === 'operador' ? stationPumps(productId) : pumpsFor(productId);
  }
  function normalizeSaleDraft() {
    const s = state.sale;
    const product = state.products.find((p) => p.id === s.product_id) || state.products[0];
    if (!product) { s.product_id = 0; return; }
    if (s.product_id !== product.id) {
      s.product_id = product.id;
      s.quantity = defaultQtyFor();
      s.amount = defaultAmountFor();
      s.qty_fresh = true;
    }
    if (s.mode !== 'monto' && s.mode !== 'volumen') s.mode = 'monto';
    if (typeof s.amount !== 'string') s.amount = defaultAmountFor();
    if (typeof s.quantity !== 'string') s.quantity = defaultQtyFor();
    if (typeof s.cash_received !== 'string') s.cash_received = '';
    const pumps = salePumpsFor(product.id);
    if (!pumps.some((p) => p.id === s.pump_id)) s.pump_id = pumps.length ? pumps[0].id : 0;
    if (state.role === 'operador') {
      if (!OPERATOR_PAYMENTS.some(([val]) => val === s.payment_method)) s.payment_method = 'efectivo';
      s.customer_id = 0;
      s.plate = '';
    } else {
      if (!PAY_LABEL[s.payment_method]) s.payment_method = 'efectivo';
      if (!state.customers.some((c) => c.id === s.customer_id)) s.customer_id = 0;
    }
  }
  function saleCommonFieldsHTML(product, compact = false) {
    const s = state.sale;
    const pumps = salePumpsFor(product.id);
    const pumpSelect = pumps.length
      ? `<select class="input" id="salePump" name="pump_id">${compact
          ? pumps.map((p) => `<option value="${p.id}"${p.id === s.pump_id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')
          : stationNames().map((st) => {
              const list = pumps.filter((p) => (p.station || 'Estación 1') === st);
              return list.length
                ? `<optgroup label="${esc(st)}">${list.map((p) => `<option value="${p.id}"${p.id === s.pump_id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>`
                : '';
            }).join('')}</select>`
      : `<select class="input" id="salePump" disabled aria-label="Surtidor no aplica"><option>${compact ? 'Sin surtidor en esta estación' : 'Mostrador (sin surtidor)'}</option></select>`;
    const methods = compact ? OPERATOR_PAYMENTS : PAYMENTS;
    const payOpts = methods.map(([val, label], idx) => {
      const cls = compact ? 'pay-opt pay-opt--big' : `pay-opt${idx < 2 ? ' pay-opt--main' : ''}`;
      return `<label class="${cls}"><input class="sr-only" type="radio" name="payment_method" value="${val}"${s.payment_method === val ? ' checked' : ''}><span>${label}</span></label>`;
    }).join('');
    const contactHTML = compact ? '' : `
      <div class="field-row">
        <div class="field">
          <label class="lbl" for="saleCustomer">Cliente <span class="opt" id="customerOpt">· opcional</span></label>
          <select class="input" id="saleCustomer" name="customer_id">
            <option value="0"${s.customer_id === 0 ? ' selected' : ''}>Público general</option>
            ${state.customers.map((c) => `<option value="${c.id}"${c.id === s.customer_id ? ' selected' : ''}>${esc(oneLine(c.name, 30))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="lbl" for="salePlate">Placa <span class="opt">· opcional</span></label>
          <input class="input" id="salePlate" name="plate" type="text" maxlength="7" value="${esc(s.plate)}" placeholder="A4D-220" autocomplete="off" autocapitalize="characters" spellcheck="false" data-filter="plate" aria-describedby="salePreview">
        </div>
      </div>`;
    return `
      <div class="field">
        <label class="lbl" for="salePump">${compact ? 'Surtidor' : 'Surtidor / manguera'}</label>
        ${pumpSelect}
      </div>

      <div class="field">
        <span class="lbl" id="payLbl">Medio de pago</span>
        <div class="pay-grid${compact ? ' pay-grid--two' : ''}" role="radiogroup" aria-labelledby="payLbl">
          ${payOpts}
        </div>
      </div>

      <div class="field" id="saleCashField"${s.payment_method !== 'efectivo' ? ' hidden' : ''}>
        <label class="lbl" for="saleCash">Efectivo recibido <span class="opt">· ¿cuánto dio? vacío = exacto</span></label>
        <div class="input-affix"><span>S/</span><input class="input" id="saleCash" name="cash_received" type="text" inputmode="decimal" maxlength="9" data-filter="decimal" value="${esc(s.cash_received || '')}" placeholder="Ej. 50.00" autocomplete="off" aria-describedby="saleChange"></div>
        <div class="chip-row cash-chips">
          <button class="chip" type="button" data-action="cash-exact">Monto exacto</button>
          <button class="chip" type="button" data-action="cash-val" data-val="20">S/ 20</button>
          <button class="chip" type="button" data-action="cash-val" data-val="50">S/ 50</button>
          <button class="chip" type="button" data-action="cash-val" data-val="100">S/ 100</button>
        </div>
        <div class="change-box" id="saleChangeBox" hidden>
          <span id="saleChangeLbl">Vuelto</span>
          <strong id="saleChange" aria-live="polite">S/ 0.00</strong>
        </div>
      </div>${contactHTML}`;
  }
  function salePreviewHTML(product) {
    const monto = state.sale.mode !== 'volumen';
    return `<div class="preview" id="salePreview" aria-live="polite">
        <div class="preview-main" id="salePreviewMain">${monto ? 'S/ 0.00' : `0.00 ${esc(product.unit)}`}</div>
        <div class="preview-total" id="salePreviewTotal"${monto ? ' hidden' : ''}><span>Total a pagar</span><strong id="salePreviewTotalVal">S/ 0.00</strong></div>
        <div class="preview-sub" id="salePreviewSub">${monto ? 'Ingresa el monto en soles.' : `Ingresa el volumen en ${esc(product.unit)}.`}</div>
      </div>`;
  }
  function saleModeHTML(product) {
    const m = state.sale.mode === 'volumen' ? 'volumen' : 'monto';
    return `<div class="field">
        <span class="lbl" id="saleModeLbl">Tipo de venta</span>
        <div class="seg" role="radiogroup" aria-labelledby="saleModeLbl">
          <label><input class="sr-only" type="radio" name="sale_mode" value="monto"${m === 'monto' ? ' checked' : ''}><span>Monto en S/</span></label>
          <label><input class="sr-only" type="radio" name="sale_mode" value="volumen"${m === 'volumen' ? ' checked' : ''}><span>Volumen (${esc(product.unit)})</span></label>
        </div>
      </div>`;
  }
  function saleValueFieldHTML(product) {
    const s = state.sale;
    const monto = s.mode === 'monto';
    const val = monto ? s.amount : s.quantity;
    const chips = MODE_CHIPS[monto ? 'monto' : 'volumen'];
    const stepLbl = monto ? 'S/ 1' : `1 ${esc(product.unit)}`;
    return `<div class="field">
        <label class="lbl" for="saleValue">${monto ? 'Monto' : 'Cantidad'} <span class="opt">· ${monto ? 'precio fijo en soles' : `volumen en ${esc(product.unit)}`}</span></label>
        <div class="qty-row">
          <button class="qty-step" type="button" data-action="sale-step" data-delta="-1" aria-label="Restar ${stepLbl}">−</button>
          <div class="qty-affix"><span>${monto ? 'S/' : esc(product.unit)}</span><input class="input qty-input" id="saleValue" name="sale_value" type="text" inputmode="decimal" maxlength="9" data-filter="decimal" value="${esc(val)}" placeholder="0.00" autocomplete="off" aria-describedby="salePreview"></div>
          <button class="qty-step" type="button" data-action="sale-step" data-delta="1" aria-label="Sumar ${stepLbl}">+</button>
        </div>
        <div class="chip-row">
          ${chips.map((n) => `<button class="chip" type="button" data-action="sale-qty" data-val="${n}">${monto ? 'S/ ' + n : n + ' ' + esc(product.unit)}</button>`).join('')}
          <span class="chip-hint">Stock: ${qty(product.stock_centi, product.unit)}</span>
        </div>
      </div>`;
  }
  function saleFormHTML() {
    const s = state.sale;
    const product = state.products.find((p) => p.id === s.product_id) || state.products[0];
    if (!product) return emptyState('Sin combustibles', 'No hay combustibles cargados en el sistema.', 'fuel');
    const opt = (p) => `<option value="${p.id}"${p.id === product.id ? ' selected' : ''}>${esc(p.name)} · ${money(p.price_cents)} / ${esc(p.unit)}</option>`;
    return `<form data-form="sale" id="saleForm" autocomplete="off" novalidate>
      <div class="field">
        <label class="lbl" for="saleProduct">Combustible</label>
        <select class="input" id="saleProduct" name="product_id">
          <optgroup label="Combustibles">${state.products.map(opt).join('')}</optgroup>
        </select>
      </div>

      ${saleModeHTML(product)}
      <div id="saleValueField" data-mode="${s.mode === 'volumen' ? 'volumen' : 'monto'}">${saleValueFieldHTML(product)}</div>

      ${saleCommonFieldsHTML(product)}

      ${salePreviewHTML(product)}

      <button class="btn btn-primary btn-block" id="saleSubmit" type="submit">${icon('check')}Registrar venta</button>
    </form>`;
  }
  function applySaleMode(mode) {
    const next = mode === 'volumen' ? 'volumen' : 'monto';
    const field = $('#saleValueField');
    const rendered = field ? field.dataset.mode || '' : '';
    state.sale.mode = next;
    if (field && rendered !== next) {
      state.sale.qty_fresh = true;
      const product = state.products.find((p) => p.id === state.sale.product_id) || state.products[0];
      if (product) {
        field.dataset.mode = next;
        field.innerHTML = saleValueFieldHTML(product);
      }
    }
    updateSalePreview();
    refocusSaleEl('saleValue');
  }
  function updateSalePreview() {
    const form = $('#saleForm');
    if (!form) return;
    const product = state.products.find((p) => p.id === state.sale.product_id) || state.products[0];
    const box = $('#salePreview'); const main = $('#salePreviewMain'); const sub = $('#salePreviewSub'); const btn = $('#saleSubmit');
    const totalBox = $('#salePreviewTotal', form); const totalVal = $('#salePreviewTotalVal', form);
    if (!product || !box || !main || !sub || !btn) return;
    const s = state.sale;
    const modeEl = form.querySelector('input[name="sale_mode"]:checked');
    const monto = (modeEl ? modeEl.value : s.mode) === 'monto';
    s.mode = monto ? 'monto' : 'volumen';
    const valInput = $('#saleValue', form);
    const rawVal = valInput ? valInput.value : (monto ? s.amount : s.quantity);
    if (monto) s.amount = rawVal; else s.quantity = rawVal;
    const methodEl = form.querySelector('input[name="payment_method"]:checked');
    const method = methodEl ? methodEl.value : s.payment_method;
    s.payment_method = method;
    const customerId = Number(($('#saleCustomer', form) || {}).value || 0);
    s.customer_id = customerId;
    s.plate = (($('#salePlate', form) || {}).value || '');
    const pumpEl = $('#salePump', form);
    if (pumpEl && pumpEl.value) s.pump_id = Number(pumpEl.value) || 0;
    const cashField = $('#saleCashField', form);
    if (cashField) cashField.hidden = method !== 'efectivo';
    const cashInput = $('#saleCash', form);
    const cashRaw = method === 'efectivo' && cashInput ? String(cashInput.value || '').trim() : '';
    s.cash_received = method === 'efectivo' && cashInput ? cashInput.value : '';
    const optLbl = $('#customerOpt');
    if (optLbl) optLbl.textContent = method === 'credito' ? '· obligatorio' : '· opcional';

    const plateRaw = String(s.plate || '').trim().toUpperCase();
    const plateInput = $('#salePlate', form);
    const plateBad = plateRaw.length > 0 && !validPlate(plateRaw);
    setInvalid(plateInput, plateBad);

    const bad = [];
    let qtyCenti = 0;
    let total = 0;
    if (monto) {
      const amountCents = parseMoney(rawVal);
      const amountOk = Number.isFinite(amountCents) && amountCents > 0;
      let inputBad = !amountOk;
      if (!amountOk) {
        bad.push('Ingresa un monto mayor que cero.');
      } else if (amountCents > MAX_MONEY_CENTS) {
        inputBad = true;
        bad.push('El monto es demasiado grande (máx. S/ 100,000.00).');
      } else {
        qtyCenti = Math.floor((amountCents * 100 + Math.floor(product.price_cents / 2)) / product.price_cents);
        total = amountCents;
        if (qtyCenti <= 0) {
          inputBad = true;
          bad.push('El monto es muy bajo para este combustible.');
        } else if (qtyCenti > product.stock_centi) {
          inputBad = true;
          qtyCenti = 0;
          bad.push(`Stock insuficiente: quedan ${qty(product.stock_centi, product.unit)}.`);
        }
      }
      setInvalid(valInput, inputBad);
    } else {
      const qc = parseQty(rawVal);
      const qOk = Number.isFinite(qc) && qc > 0;
      if (!qOk) {
        bad.push('Ingresa una cantidad mayor que cero.');
      } else if (qc > 10000000) {
        bad.push('La cantidad es demasiado grande (máx. 100,000.00).');
        total = Math.floor((product.price_cents * qc) / 100);
      } else if (qc > product.stock_centi) {
        bad.push(`Stock insuficiente: quedan ${qty(product.stock_centi, product.unit)}.`);
        total = Math.floor((product.price_cents * qc) / 100);
      } else {
        qtyCenti = qc;
        total = Math.floor((product.price_cents * qc) / 100);
      }
      setInvalid(valInput, !qOk || qc > 10000000 || (qOk && qc > product.stock_centi));
    }

    const cashBox = $('#saleChangeBox', form);
    const cashChange = $('#saleChange', form);
    const cashLbl = $('#saleChangeLbl', form);
    if (cashBox && cashChange && cashLbl) {
      const showCash = method === 'efectivo' && total > 0 && Number.isFinite(total);
      cashBox.hidden = !showCash;
      cashBox.classList.remove('is-bad', 'is-ok');
      setInvalid(cashInput, false);
      if (showCash) {
        let received = total;
        let cashErr = '';
        let short = 0;
        if (cashRaw !== '') {
          const rc = parseMoney(cashRaw);
          if (!Number.isFinite(rc) || rc <= 0) cashErr = 'El efectivo recibido no es válido.';
          else if (rc > MAX_CASH_CENTS) cashErr = 'El efectivo recibido es demasiado alto.';
          else {
            received = rc;
            if (rc < total) short = total - rc;
          }
        }
        if (cashErr || short > 0) {
          cashLbl.textContent = short > 0 ? 'Falta' : 'Vuelto';
          cashChange.textContent = short > 0 ? money(short) : money(0);
          cashBox.classList.add('is-bad');
          setInvalid(cashInput, true);
          bad.push(short > 0 ? `El efectivo recibido no alcanza el total (faltan ${money(short)}).` : cashErr);
        } else {
          const change = received - total;
          cashLbl.textContent = change > 0 ? 'Vuelto' : 'Vuelto · pago exacto';
          cashChange.textContent = money(change);
          if (change > 0) cashBox.classList.add('is-ok');
        }
      }
    }

    if (plateBad) bad.push('Placa incompleta: usa formato ABC-123.');
    let extra = '';
    if (method === 'credito') {
      const c = state.customers.find((x) => x.id === customerId);
      if (!c) {
        bad.push('Elige un cliente para venta a crédito.');
      } else if (c.credit_limit_cents <= 0) {
        bad.push(`${oneLine(c.name, 28)} no tiene línea de crédito.`);
      } else {
        const available = c.credit_limit_cents - c.balance_cents;
        if (total > available) bad.push(`Límite de crédito excedido: disponible ${money(Math.max(0, available))}.`);
        else if (total > 0) extra = ` · Crédito disponible luego: ${money(available - total)}`;
      }
    }
    if (state.dashboard && !state.dashboard.shift_open) bad.push('No hay turno abierto. Abre la caja primero.');

    box.classList.toggle('is-bad', bad.length > 0);
    if (monto) {
      main.textContent = total > 0 ? money(total) : money(0);
    } else {
      const shownQc = parseQty(rawVal);
      main.textContent = qty(Number.isFinite(shownQc) && shownQc > 0 ? shownQc : 0, product.unit);
    }
    if (totalBox && totalVal) {
      const showTotal = !monto && total > 0;
      totalBox.hidden = !showTotal;
      if (showTotal) totalVal.textContent = money(total);
    }
    if (bad.length) {
      sub.textContent = bad[0];
    } else if (total <= 0) {
      sub.textContent = monto
        ? `Ingresa el monto en soles por ${product.name}.`
        : `Ingresa el volumen en ${product.unit} de ${product.name} (${money(product.price_cents)} / ${product.unit}).`;
    } else if (monto) {
      sub.textContent = `Precio fijo en soles · equivalen a ${qty(qtyCenti, product.unit)} de ${product.name} (${money(product.price_cents)} / ${product.unit})${extra}`;
    } else {
      sub.textContent = `${qty(qtyCenti, product.unit)} × ${money(product.price_cents)} / ${product.unit} · ${product.name}${extra}`;
    }
    btn.disabled = bad.length > 0;
  }
  async function submitSale(form) {
    if (state.dashboard && !state.dashboard.shift_open) throw new Error('No hay turno abierto. Abre la caja primero.');
    const product = state.products.find((p) => p.id === state.sale.product_id);
    if (!product) throw new Error('Elige un combustible');
    const fd = new FormData(form);
    const operator = state.role === 'operador';
    const mode = String(fd.get('sale_mode') || state.sale.mode) === 'volumen' ? 'volumen' : 'monto';
    const rawMethod = String(fd.get('payment_method') || 'efectivo');
    const method = operator
      ? (OPERATOR_PAYMENTS.some(([val]) => val === rawMethod) ? rawMethod : 'efectivo')
      : rawMethod;
    const customerId = operator ? 0 : Number(fd.get('customer_id') || 0);
    const pumpId = Number(fd.get('pump_id') || 0);
    const plate = operator ? '' : String(fd.get('plate') || '').trim().toUpperCase();
    const rawVal = fd.get('sale_value');
    const payload = {
      product_id: product.id,
      quantity_centi: 0,
      payment_method: method,
      pump_id: pumpId,
      customer_id: customerId,
      plate,
      sale_mode: mode,
      amount_cents: 0,
      cash_received_cents: 0,
    };
    if (mode === 'monto') {
      const amountCents = parseMoney(rawVal);
      if (!Number.isFinite(amountCents) || amountCents <= 0) throw new Error('El monto debe ser mayor que cero');
      if (amountCents > MAX_MONEY_CENTS) throw new Error('El monto es demasiado grande');
      payload.amount_cents = amountCents;
    } else {
      const qtyCenti = parseQty(rawVal);
      if (!Number.isFinite(qtyCenti) || qtyCenti <= 0) throw new Error('La cantidad debe ser mayor que cero');
      payload.quantity_centi = qtyCenti;
    }
    if (plate.length > 0 && !validPlate(plate)) throw new Error('Placa no válida (usa formato ABC-123)');
    if (method === 'credito' && customerId <= 0) throw new Error('Elige un cliente para venta a crédito');
    if (method === 'efectivo') {
      const cashRaw = String(fd.get('cash_received') || '').trim();
      if (cashRaw !== '') {
        const cashCents = parseMoney(cashRaw);
        if (!Number.isFinite(cashCents) || cashCents <= 0) throw new Error('El efectivo recibido no es válido');
        if (cashCents > MAX_CASH_CENTS) throw new Error('El efectivo recibido es demasiado alto');
        payload.cash_received_cents = cashCents;
      }
    }
    const btn = $('#saleSubmit');
    if (btn) { btn.disabled = true; btn.innerHTML = 'Registrando…'; }
    try {
      const sale = await api('/api/sales', { method: 'POST', body: payload });
      const vuelto = sale.change_cents > 0 ? ` · Vuelto ${money(sale.change_cents)}` : '';
      noteSale(sale);
      toast(`Venta ${ticketNo(sale)} registrada · ${money(sale.total_cents)}${vuelto}`);
      state.sale = { product_id: product.id, mode, amount: defaultAmountFor(), quantity: defaultQtyFor(), qty_fresh: true, payment_method: 'efectivo', cash_received: '', pump_id: pumpId, customer_id: 0, plate: '' };
      await renderRoute();
      refreshShell();
      openTicketModal(sale);
    } catch (err) {
      toast(err.message || 'No se pudo registrar la venta', 'error');
      if (btn) { btn.disabled = false; btn.innerHTML = `${icon('check')}Registrar venta`; }
      updateSalePreview();
    }
  }
  function posFuelHTML(p) {
    const active = p.id === state.sale.product_id;
    const pct = Math.round(levelOf(p));
    const low = p.min_stock_centi > 0 && p.stock_centi <= p.min_stock_centi;
    const count = stationPumps(p.id).length;
    return `<button class="fuel-tile tone-${esc(p.color)}${active ? ' is-active' : ''}${low ? ' is-low' : ''}" type="button" data-action="sale-product" data-id="${p.id}" aria-pressed="${active}">
      <span class="fuel-tile-top"><span class="tag tag--${esc(p.color)}">${esc(p.tag)}</span><span class="fuel-tile-pump">${count ? `${count} manguera${count === 1 ? '' : 's'}` : 'Sin surtidor'}</span></span>
      <strong class="fuel-tile-name">${esc(p.name)}</strong>
      <span class="fuel-tile-price">${money(p.price_cents)}<small> / ${esc(p.unit)}</small></span>
      <span class="bar ${toneOf(p.color)}${low ? ' is-low' : ''}" aria-hidden="true"><i style="--w:${pct}%"></i></span>
      <span class="fuel-tile-stock"><span>${low ? 'Nivel bajo' : `Nivel ${pct}%`}</span><span>${qtyShort(p.stock_centi, p.unit)}</span></span>
    </button>`;
  }
  function lowStockProducts() {
    return state.products.filter((p) => p.min_stock_centi > 0 && p.stock_centi <= p.min_stock_centi);
  }
  function lowStockNoticeHTML() {
    const low = lowStockProducts();
    if (!low.length) return '';
    return `<div class="notice notice-red reveal" style="--i:1"><span><strong>Nivel bajo:</strong> ${low.map((p) => `${esc(p.name)} (${Math.round(levelOf(p))}%)`).join(', ')}. Avisa al administrador para programar una descarga.</span></div>`;
  }
  function longShiftNoticeHTML(d) {
    if (!d || !d.shift_open || !d.shift_long) return '';
    return `<div class="notice reveal" style="--i:1"><span><strong>Turno abierto hace más de 8 horas.</strong> Revisa la caja y considera cerrar el turno.</span><button class="btn btn-sm btn-ghost" type="button" data-action="close-shift-modal">Cerrar caja</button></div>`;
  }
  function stationPickerHTML() {
    const names = stationNames();
    if (!names.length) return '';
    return `<label class="station-pick" title="Estación detectada en este equipo">
            <span>Estación</span>
            <select id="stationSelect" aria-label="Estación de trabajo">${names.map((n) => `<option value="${esc(n)}"${n === state.station ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
          </label>`;
  }
  const POS_SHORTCUTS = [
    { keys: ['F1'], desc: 'Mostrar esta ayuda de atajos' },
    { keys: ['F2'], desc: 'Enfocar el monto o volumen de la venta' },
    { keys: ['F3'], desc: 'Enfocar el efectivo recibido (si el pago es en efectivo)' },
    { keys: ['F4'], desc: 'Alternar medio de pago entre Efectivo y Tarjeta' },
    { keys: ['F6'], desc: 'Alternar tipo de venta entre Monto y Volumen' },
    { keys: ['F9'], desc: 'Registrar la venta si los datos son válidos (también Ctrl+Enter)' },
    { keys: ['Enter'], desc: 'Confirmar el formulario activo' },
    { keys: ['Esc'], desc: 'Cerrar una ventana, el asistente o el menú' },
  ];
  function shortcutHintHTML() {
    return `<p class="shortcut-bar" aria-label="Atajos de teclado del POS">
      <span><kbd>F1</kbd> Atajos</span>
      <span><kbd>F2</kbd> Valor</span>
      <span><kbd>F4</kbd> Efectivo / Tarjeta</span>
      <span><kbd>F6</kbd> Modo</span>
      <span><kbd>F9</kbd> Registrar</span>
    </p>`;
  }
  function posLockHTML() {
    return `<div class="pos-lock" role="status">
      <span class="pos-lock-icon" aria-hidden="true">${icon('lock')}</span>
      <strong>Caja cerrada</strong>
      <p>No hay turno abierto. El despacho está bloqueado hasta abrir caja.</p>
      <button class="btn btn-primary" type="button" data-action="open-shift-modal">${icon('plus')}Abrir turno</button>
    </div>`;
  }
  function openShortcutsModal() {
    if (!state.user || state.route !== 'ventas') return;
    openModal(modalShell('Atajos del POS', 'Teclado para despachar más rápido en la pantalla de ventas.', `
      <div class="shortcut-list">
        ${POS_SHORTCUTS.map((s) => `<div class="shortcut-row"><span>${esc(s.desc)}</span><span class="shortcut-keys">${s.keys.map((k) => `<kbd>${esc(k)}</kbd>`).join('')}</span></div>`).join('')}
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary" type="button" data-action="close-modal">Entendido</button>
      </div>
    `));
  }
  function posHTML(d) {
    const s = state.sale;
    const product = state.products.find((p) => p.id === s.product_id) || state.products[0];
    if (!product) return `<div class="page-head"><div><p class="overline">Despacho rápido</p><h1>Vende <em>al toque</em></h1></div></div>${emptyState('Sin combustibles', 'No hay combustibles cargados en el sistema.', 'fuel')}`;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const formHTML = `<form data-form="sale" id="saleForm" autocomplete="off" novalidate>
            ${saleModeHTML(product)}
            <div id="saleValueField" data-mode="${s.mode === 'volumen' ? 'volumen' : 'monto'}">${saleValueFieldHTML(product)}</div>
            <div class="keypad" role="group" aria-label="Teclado numérico">
              ${keys.map((k) => `<button class="key" type="button" data-action="keypad" data-key="${k}">${k}</button>`).join('')}
              <button class="key key--soft" type="button" data-action="keypad" data-key="clear">C</button>
              <button class="key" type="button" data-action="keypad" data-key="0">0</button>
              <button class="key key--soft" type="button" data-action="keypad" data-key="del" aria-label="Borrar último dígito">⌫</button>
            </div>
            ${saleCommonFieldsHTML(product, true)}
            ${salePreviewHTML(product)}
            <button class="btn btn-primary btn-block pos-submit" id="saleSubmit" type="submit">${icon('check')}Registrar venta</button>
          </form>`;
    return `
      <div class="page-head reveal" style="--i:0">
        <div>
          <p class="overline">Despacho rápido · perfil operador</p>
          <h1>Vende <em>al toque</em></h1>
          <p class="page-desc">Elige combustible, monto o volumen y medio de pago. En efectivo calcula el vuelto al toque. Presiona <kbd>F1</kbd> para ver los atajos o <kbd>F9</kbd> para registrar la venta.</p>
        </div>
        <div class="page-actions">
          ${stationPickerHTML()}
          ${d.shift_open ? `<span class="badge badge-open">Turno #${d.shift_id} · ${esc(oneLine(d.shift_operator, 18))}</span>` : ''}
          <button class="btn btn-ghost" type="button" data-action="toggle-chat">${icon('drop')}Gotita</button>
        </div>
      </div>
      ${!d.shift_open ? `<div class="notice notice-red reveal" style="--i:1"><span><strong>No hay turno abierto.</strong> Abre la caja para poder vender.</span><button class="btn btn-sm btn-primary" type="button" data-action="open-shift-modal">Abrir turno</button></div>` : ''}
      ${longShiftNoticeHTML(d)}
      ${lowStockNoticeHTML()}
      <div class="pos-grid">
        <div class="stack">
          <section class="pos-fuels reveal" style="--i:1" role="group" aria-label="Elige combustible">
            ${state.products.map(posFuelHTML).join('')}
          </section>
          <section class="panel reveal" style="--i:3">
            <div class="panel-head"><h2>Últimas ventas</h2><span class="hint">${state.sales.length} venta${state.sales.length === 1 ? '' : 's'}</span></div>
            ${salesTableHTML(state.sales.slice(0, 8), true)}
          </section>
        </div>
        <section class="panel pos-ticket reveal" style="--i:2">
          <div class="panel-head">
            <h2>Nueva venta</h2>
            <div class="pos-head-tools">
              <span class="hint">${esc(product.tag)} · ${esc(product.unit)}</span>
              <button class="panel-link" type="button" data-action="shortcuts-modal">Atajos (F1)</button>
            </div>
          </div>
          ${shortcutHintHTML()}
          ${d.shift_open ? formHTML : posLockHTML()}
        </section>
      </div>`;
  }
  function adminVentasHTML(d) {
    const sales = state.sales;
    return `
      <div class="page-head reveal" style="--i:0">
        <div>
          <p class="overline">Caja · mostrador y surtidor</p>
          <h1>Punto de <em>venta</em></h1>
          <p class="page-desc">Registra despachos de combustible. El stock, la cartera y la caja se actualizan al instante.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-ghost" type="button" data-action="go" data-route="turnos">${icon('wallet')}Turnos y caja</button>
        </div>
      </div>
      ${!d.shift_open ? `<div class="notice notice-red reveal" style="--i:1"><span><strong>No hay turno abierto.</strong> Abre la caja para poder registrar ventas.</span><button class="btn btn-sm btn-primary" type="button" data-action="open-shift-modal">Abrir turno</button></div>` : ''}
      ${longShiftNoticeHTML(d)}
      ${lowStockNoticeHTML()}
      <div class="sale-grid">
        <section class="panel reveal" style="--i:1">
          <div class="panel-head">
            <h2>Nueva venta</h2>
            <div class="pos-head-tools">
              <span class="hint">${d.shift_open ? `Turno #${d.shift_id} · ${esc(oneLine(d.shift_operator, 18))}` : 'Caja cerrada'}</span>
              <button class="panel-link" type="button" data-action="shortcuts-modal">Atajos (F1)</button>
            </div>
          </div>
          ${shortcutHintHTML()}
          <div id="saleFormWrap">${d.shift_open ? saleFormHTML() : posLockHTML()}</div>
        </section>
        <section class="panel reveal" style="--i:2">
          <div class="panel-head"><h2>Historial reciente</h2><span class="hint">${sales.length} venta${sales.length === 1 ? '' : 's'}</span></div>
          ${salesTableHTML(sales, false)}
        </section>
      </div>`;
  }
  function paintVentas() {
    const d = state.dashboard;
    if (!d) return;
    normalizeSaleDraft();
    setView(state.role === 'operador' ? posHTML(d) : adminVentasHTML(d));
    updateSalePreview();
  }
  RENDERERS.ventas = async (token) => {
    const calls = [api('/api/products'), api('/api/pumps'), api('/api/sales'), api('/api/dashboard')];
    if (state.role === 'admin') calls.push(api('/api/customers'));
    const [products, pumps, sales, d, customers = []] = await Promise.all(calls);
    if (token !== state.renderToken) return;
    state.products = products; state.pumps = pumps; state.customers = customers; state.sales = sales; state.dashboard = d;
    ensureStation();
    renderShellShift();
    paintVentas();
  };

  /* ---------- view: tanques ---------- */
  RENDERERS.tanques = async (token) => {
    const [products, refills, d] = await Promise.all([api('/api/products'), api('/api/refills'), api('/api/dashboard')]);
    if (token !== state.renderToken) return;
    state.products = products; state.refills = refills; state.dashboard = d;
    renderShellShift();
    const tanks = products.filter((p) => p.tank_code);
    setView(`
      <div class="page-head reveal" style="--i:0">
        <div>
          <p class="overline">Inventario · aforo y descargas</p>
          <h1>Tanques y <em>aforo</em></h1>
          <p class="page-desc">Nivel en tiempo real de cada tanque. Registra las descargas de carrotanque para mantener el stock al día.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary" type="button" data-action="refill-modal">${icon('download')}Registrar descarga</button>
        </div>
      </div>
      ${tanks.length ? `<div class="tank-grid">${tanks.map((t, i) => {
        const pct = levelOf(t);
        const low = t.min_stock_centi > 0 && t.stock_centi <= t.min_stock_centi;
        const reserve = !low && pct <= 30;
        const badge = low ? '<span class="badge badge-alert">Nivel crítico</span>' : (reserve ? '<span class="badge badge-plin">Reserva</span>' : '<span class="badge badge-open">Óptimo</span>');
        return `<article class="tank-card ${toneOf(t.color)} reveal${low ? ' is-low' : ''}" style="--i:${i + 1}">
          <div class="tank-card-top">
            <div><span class="tag tag--${esc(t.color)}">${esc(t.tank_code)} · ${esc(t.tag)}</span><h3>${esc(t.name)}</h3></div>
            <div class="tank-card-pct">${Math.round(pct)}<small>%</small></div>
          </div>
          <div class="bar bar--lg ${toneOf(t.color)}${low ? ' is-low' : ''}" role="img" aria-label="${Math.round(pct)}% de nivel"><i style="--w:${pct}%"></i></div>
          <div class="tank-card-meta"><span><b style="color:var(--ink)">${qty(t.stock_centi, t.unit)}</b> de ${qty(t.capacity_centi, t.unit)}</span><span>${money(t.price_cents)} / ${esc(t.unit)}</span></div>
          <div class="tank-card-foot">
            <span>Mínimo <b>${qty(t.min_stock_centi, t.unit)}</b> · ${badge}</span>
            <button class="panel-link" type="button" data-action="refill-modal" data-id="${t.id}">Descargar</button>
          </div>
        </article>`;
      }).join('')}</div>` : emptyState('Sin tanques', 'No hay combustibles con tanque asignado.', 'tank')}
      <section class="panel reveal" style="--i:5">
        <div class="panel-head"><h2>Descargas recientes</h2><span class="hint">${refills.length} registro${refills.length === 1 ? '' : 's'}</span></div>
        ${refills.length ? `<div class="table-wrap"><table class="data">
          <thead><tr><th>Recibo</th><th>Fecha</th><th>Producto</th><th class="num">Cantidad</th><th class="num">Costo unit.</th><th class="num">Total</th><th>Proveedor / guía</th></tr></thead>
          <tbody>${refills.map((r) => `<tr>
            <td><strong>#${r.id}</strong></td>
            <td class="nowrap muted">${esc(fmtDT(r.created_at))}</td>
            <td><div class="cell-main"><strong>${esc(r.product_name)}</strong></div></td>
            <td class="num">${qty(r.quantity_centi, r.unit)}</td>
            <td class="num muted">${money(r.unit_cost_cents)}</td>
            <td class="num cell-amt">${money(r.total_cents)}</td>
            <td>${esc(r.supplier)}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : emptyState('Sin descargas', 'Cuando registres una descarga de carrotanque aparecerá aquí.', 'download')}
      </section>
    `);
  };
  function openRefillModal(productId = 0) {
    const tanks = state.products.filter((p) => p.tank_code);
    if (!tanks.length) { toast('No hay tanques disponibles', 'error'); return; }
    const sel = tanks.find((t) => t.id === Number(productId)) || tanks[0];
    openModal(modalShell('Registrar descarga', 'Suma stock al tanque y deja constancia del costo y proveedor.', `
      <form data-form="refill" id="refillForm" autocomplete="off" novalidate>
        <div class="field">
          <label class="lbl" for="refillProduct">Tanque / producto</label>
          <select class="input" id="refillProduct" name="product_id">
            ${tanks.map((t) => `<option value="${t.id}"${t.id === sel.id ? ' selected' : ''}>${esc(t.name)} · ${esc(t.tank_code)} (${qtyShort(t.stock_centi, t.unit)} / ${qtyShort(t.capacity_centi, t.unit)})</option>`).join('')}
          </select>
        </div>
        <div class="field-row">
          <div class="field">
            <label class="lbl" for="refillQty">Cantidad <span class="opt" id="refillUnitLbl">· ${esc(sel.unit)}</span></label>
            <div class="input-affix"><span id="refillUnit">${esc(sel.unit)}</span><input class="input" id="refillQty" name="quantity" type="text" inputmode="decimal" maxlength="9" data-filter="decimal" placeholder="0.00" autocomplete="off"></div>
          </div>
          <div class="field">
            <label class="lbl" for="refillCost">Costo por ${esc(sel.unit)}</label>
            <div class="input-affix"><span>S/</span><input class="input" id="refillCost" name="unit_cost" type="text" inputmode="decimal" maxlength="9" data-filter="decimal" placeholder="0.00" autocomplete="off"></div>
          </div>
        </div>
        <div class="field">
          <label class="lbl" for="refillSupplier">Proveedor o guía de descarga</label>
          <input class="input" id="refillSupplier" name="supplier" type="text" maxlength="80" data-filter="supplier" placeholder="Ej. Petroperú · guía 004-8821" autocomplete="off">
        </div>
        <div class="preview" id="refillPreview" aria-live="polite">
          <div class="preview-main" id="refillPreviewMain">Nuevo nivel: —</div>
          <div class="preview-sub" id="refillPreviewSub">Ingresa la cantidad descargada para ver el nivel resultante.</div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button>
          <button class="btn btn-primary" id="refillSubmit" type="submit">${icon('check')}Registrar descarga</button>
        </div>
      </form>
    `));
    updateRefillPreview();
  }
  function updateRefillPreview() {
    const form = $('#refillForm');
    if (!form) return;
    const product = state.products.find((p) => p.id === Number(($('#refillProduct') || {}).value));
    const box = $('#refillPreview'); const main = $('#refillPreviewMain'); const sub = $('#refillPreviewSub'); const btn = $('#refillSubmit');
    if (!product || !box || !main || !sub || !btn) return;
    const uh = $('#refillUnit'); const ul = $('#refillUnitLbl');
    if (uh) uh.textContent = product.unit;
    if (ul) ul.textContent = '· ' + product.unit;
    const qtyCenti = parseQty(($('#refillQty') || {}).value);
    const cost = parseMoney(($('#refillCost') || {}).value);
    const supplierRaw = String(($('#refillSupplier') || {}).value || '');
    const supplier = supplierRaw.trim();
    const qtyOk = Number.isFinite(qtyCenti) && qtyCenti > 0;
    const costOk = Number.isFinite(cost) && cost >= 0;
    const supplierOk = validSupplier(supplier);
    setInvalid($('#refillQty', form), !qtyOk);
    setInvalid($('#refillCost', form), !costOk || cost > MAX_MONEY_CENTS);
    setInvalid($('#refillSupplier', form), supplierRaw.length > 0 && !supplierOk);
    const bad = [];
    if (!qtyOk) bad.push('Ingresa una cantidad mayor que cero.');
    else if (qtyCenti > MAX_MONEY_CENTS) bad.push('La cantidad es demasiado grande (máx. 100,000.00).');
    else if (product.stock_centi + qtyCenti > product.capacity_centi) bad.push(`Excede la capacidad por ${qty(product.stock_centi + qtyCenti - product.capacity_centi, product.unit)}.`);
    if (!costOk) bad.push('Ingresa un costo unitario válido.');
    else if (cost > MAX_MONEY_CENTS) bad.push('El costo es demasiado alto (máx. S/ 100,000.00).');
    if (!supplier) bad.push('Indica el proveedor o guía de descarga.');
    else if (!supplierOk) bad.push('Escribe un proveedor o guía válido (mín. 3 caracteres con letras).');
    const validCost = costOk && cost <= MAX_MONEY_CENTS;
    const validQty = qtyOk && qtyCenti <= MAX_MONEY_CENTS;
    const total = validCost && validQty ? Math.floor((cost * qtyCenti) / 100) : 0;
    const newStock = validQty ? product.stock_centi + qtyCenti : product.stock_centi;
    const pct = product.capacity_centi > 0 ? Math.round((newStock * 100) / product.capacity_centi) : 0;
    box.classList.toggle('is-bad', bad.length > 0);
    if (bad.length) {
      main.textContent = 'Revisa la descarga';
      sub.textContent = bad[0];
    } else if (!validQty) {
      main.textContent = `Nivel actual: ${Math.round(levelOf(product))}%`;
      sub.textContent = `${qty(product.stock_centi, product.unit)} de ${qty(product.capacity_centi, product.unit)} · costo total ${money(0)}`;
    } else {
      main.textContent = `Nuevo nivel: ${pct}%`;
      sub.textContent = `${qty(product.stock_centi, product.unit)} + ${qty(qtyCenti, product.unit)} = ${qty(newStock, product.unit)} de ${qty(product.capacity_centi, product.unit)} · costo total ${money(total)}`;
    }
    btn.disabled = bad.length > 0;
  }
  async function submitRefill(form) {
    const fd = new FormData(form);
    const productId = Number(fd.get('product_id') || 0);
    const qtyCenti = parseQty(fd.get('quantity'));
    const cost = parseMoney(fd.get('unit_cost'));
    const supplier = String(fd.get('supplier') || '').trim();
    if (!Number.isFinite(qtyCenti) || qtyCenti <= 0) throw new Error('La cantidad debe ser mayor que cero');
    if (qtyCenti > MAX_MONEY_CENTS) throw new Error('La cantidad es demasiado grande');
    if (!Number.isFinite(cost) || cost < 0) throw new Error('El costo no puede ser negativo');
    if (cost > MAX_MONEY_CENTS) throw new Error('El costo es demasiado alto');
    if (!supplier) throw new Error('Indica el proveedor o guía de descarga');
    if (!validSupplier(supplier)) throw new Error('Escribe un proveedor o guía válido');
    const product = state.products.find((p) => p.id === productId);
    const btn = $('#refillSubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Registrando…'; }
    try {
      const updated = await api('/api/refills', { method: 'POST', body: { product_id: productId, quantity_centi: qtyCenti, unit_cost_cents: cost, supplier } });
      toast(`Descarga registrada · ${updated.name} al ${Math.round(levelOf(updated))}%`);
      closeModal();
      await renderRoute();
      refreshShell();
    } catch (err) {
      toast(err.message || 'No se pudo registrar la descarga', 'error');
      updateRefillPreview();
    }
  }

  /* ---------- view: productos ---------- */
  RENDERERS.productos = async (token) => {
    const [products, d] = await Promise.all([api('/api/products'), api('/api/dashboard')]);
    if (token !== state.renderToken) return;
    state.products = products; state.dashboard = d;
    renderShellShift();
    setView(`
      <div class="page-head reveal" style="--i:0">
        <div>
          <p class="overline">Catálogo · combustibles y precios</p>
          <h1>Combustibles y <em>precios</em></h1>
          <p class="page-desc">Precios vigentes por galón o metro cúbico. El cambio de precio aplica solo a las ventas nuevas.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-ghost" type="button" data-action="go" data-route="tanques">${icon('tank')}Ver tanques</button>
        </div>
      </div>
      <section class="panel reveal" style="--i:1">
        <div class="panel-head"><h2>Lista de precios</h2><span class="hint">${products.length} combustible${products.length === 1 ? '' : 's'}</span></div>
        <div class="table-wrap"><table class="data">
          <thead><tr><th>Producto</th><th class="num">Precio</th><th>Stock / nivel</th><th class="num">Mínimo</th><th>Tanque</th><th></th></tr></thead>
          <tbody>${products.map((p) => {
            const pct = levelOf(p);
            const low = p.min_stock_centi > 0 && p.stock_centi <= p.min_stock_centi;
            return `<tr>
              <td><div class="cell-main"><strong>${esc(p.name)}</strong><span class="tag tag--${esc(p.color)}">${esc(p.tag)}</span></div></td>
              <td class="num"><strong>${money(p.price_cents)}</strong><span class="cell-sub">por ${esc(p.unit)}</span></td>
              <td>
                <div class="cell-main"><strong>${qty(p.stock_centi, p.unit)}</strong>${low ? '<span class="badge badge-alert">Bajo mínimo</span>' : ''}</div>
                <div class="bar ${toneOf(p.color)}${low ? ' is-low' : ''}" style="margin-top:7px;max-width:150px"><i style="--w:${pct}%"></i></div><span class="cell-sub">${Math.round(pct)}% de ${qty(p.capacity_centi, p.unit)}</span>
              </td>
              <td class="num muted">${qty(p.min_stock_centi, p.unit)}</td>
              <td class="nowrap muted">${p.tank_code ? esc(p.tank_code) : '—'}</td>
              <td class="num"><button class="btn btn-soft btn-sm" type="button" data-action="price-modal" data-id="${p.id}">Cambiar precio</button></td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>
      </section>
    `);
  };
  function openPriceModal(productId) {
    const p = state.products.find((x) => x.id === Number(productId));
    if (!p) { toast('Producto no encontrado', 'error'); return; }
    openModal(modalShell('Cambiar precio', `${esc(p.name)} · ${esc(p.tag)} · por ${esc(p.unit)}`, `
      <form data-form="price" id="priceForm" autocomplete="off" novalidate>
        <input type="hidden" name="product_id" value="${p.id}">
        <div class="field">
          <label class="lbl" for="priceInput">Nuevo precio (S/)</label>
          <div class="input-affix"><span>S/</span><input class="input" id="priceInput" name="price" type="text" inputmode="decimal" maxlength="9" data-filter="decimal" value="${(p.price_cents / 100).toFixed(2)}" autocomplete="off"></div>
        </div>
        <div class="preview" id="pricePreview" aria-live="polite">
          <div class="preview-main" id="pricePreviewMain">${money(p.price_cents)} <small style="font-family:var(--f-body);font-size:12px;color:var(--ink-2)">/ ${esc(p.unit)}</small></div>
          <div class="preview-sub" id="pricePreviewSub">Precio actual ${money(p.price_cents)} por ${esc(p.unit)}.</div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button>
          <button class="btn btn-primary" id="priceSubmit" type="submit">${icon('check')}Guardar precio</button>
        </div>
      </form>
    `));
    updatePricePreview();
  }
  function updatePricePreview() {
    const form = $('#priceForm');
    if (!form) return;
    const pid = Number(($('[name="product_id"]', form) || {}).value || 0);
    const p = state.products.find((x) => x.id === pid);
    const box = $('#pricePreview'); const main = $('#pricePreviewMain'); const sub = $('#pricePreviewSub'); const btn = $('#priceSubmit');
    if (!p || !box || !main || !sub || !btn) return;
    const priceInput = $('#priceInput', form);
    const cents = parseMoney(priceInput ? priceInput.value : '');
    const empty = !priceInput || priceInput.value.trim() === '';
    const bad = !Number.isFinite(cents) || cents <= 0;
    const tooHigh = !bad && cents > MAX_MONEY_CENTS;
    setInvalid(priceInput, bad || tooHigh);
    box.classList.toggle('is-bad', bad || tooHigh);
    if (bad || tooHigh) {
      main.textContent = 'Precio no válido';
      sub.textContent = empty ? 'Ingresa un precio mayor que cero.' : (tooHigh ? 'El precio es demasiado alto (máx. S/ 100,000.00).' : 'Ingresa un monto mayor que cero.');
      btn.disabled = true;
      return;
    }
    const diff = cents - p.price_cents;
    const pct = p.price_cents > 0 ? (diff * 100) / p.price_cents : 0;
    const sign = diff > 0 ? '+' : '−';
    const absPct = Math.abs(pct).toLocaleString('es-PE', { maximumFractionDigits: 1 });
    main.innerHTML = `${money(cents)} <small style="font-family:var(--f-body);font-size:12px;color:var(--ink-2)">/ ${esc(p.unit)}</small>`;
    sub.textContent = diff === 0 ? 'Es el mismo precio actual.' : `${sign}${money(Math.abs(diff))} (${sign}${absPct}%) respecto a ${money(p.price_cents)}.`;
    btn.disabled = false;
  }
  async function submitPrice(form) {
    const fd = new FormData(form);
    const productId = Number(fd.get('product_id') || 0);
    const cents = parseMoney(fd.get('price'));
    if (!Number.isFinite(cents) || cents <= 0) throw new Error('El precio debe ser mayor que cero');
    if (cents > MAX_MONEY_CENTS) throw new Error('El precio es demasiado alto');
    const p = state.products.find((x) => x.id === productId);
    const btn = $('#priceSubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
    try {
      const updated = await api('/api/products/price', { method: 'POST', body: { product_id: productId, price_cents: cents } });
      toast(`Precio de ${updated.name} actualizado a ${money(updated.price_cents)}`);
      closeModal();
      await renderRoute();
      refreshShell();
    } catch (err) {
      toast(err.message || 'No se pudo actualizar el precio', 'error');
      updatePricePreview();
    }
  }

  /* ---------- view: turnos ---------- */
  const DENOMS = [
    ['b200', 20000, 'S/ 200'], ['b100', 10000, 'S/ 100'], ['b50', 5000, 'S/ 50'], ['b20', 2000, 'S/ 20'], ['b10', 1000, 'S/ 10'],
    ['m5', 500, 'S/ 5'], ['m2', 200, 'S/ 2'], ['m1', 100, 'S/ 1'], ['c050', 50, 'S/ 0.50'], ['c020', 20, 'S/ 0.20'], ['c010', 10, 'S/ 0.10'],
  ];
  const DENOM_LABEL = Object.fromEntries(DENOMS.map(([k, , l]) => [k, l]));
  function formatBreakdown(raw) {
    if (!raw) return '';
    try {
      const obj = JSON.parse(raw);
      return Object.keys(obj).filter((k) => obj[k] > 0 && DENOM_LABEL[k]).map((k) => `${obj[k]}×${DENOM_LABEL[k]}`).join(' · ');
    } catch { return ''; }
  }
  RENDERERS.turnos = async (token) => {
    const [shifts, d] = await Promise.all([api('/api/shifts'), api('/api/dashboard')]);
    if (token !== state.renderToken) return;
    state.shifts = shifts; state.dashboard = d;
    renderShellShift();
    const current = d.shift_open ? `
      <section class="panel shift-card reveal" style="--i:1">
        <div class="panel-head"><h2>Turno abierto</h2><span class="badge badge-open">#${d.shift_id} · En curso</span></div>
        <div class="shift-op"><strong>${esc(d.shift_operator)}</strong><span class="tag tag--yellow">Desde ${esc(fmtDT(d.shift_opened_at))}</span></div>
        <p class="shift-meta">La caja esperada suma el fondo inicial y las ventas en efectivo del turno. El efectivo recibido y el vuelto entregado quedan registrados por venta.</p>
        <div class="stat-grid">
          <div class="stat"><span>Fondo inicial</span><strong>${money(d.shift_opening_cash_cents)}</strong></div>
          <div class="stat"><span>Ventas en efectivo</span><strong>${money(d.shift_cash_sales_cents)}</strong></div>
          <div class="stat"><span>Efectivo recibido</span><strong>${money(d.shift_cash_received_cents)}</strong></div>
          <div class="stat"><span>Vuelto entregado</span><strong>${money(d.shift_change_cents)}</strong></div>
          <div class="stat"><span>Caja esperada</span><strong>${money(d.shift_expected_cash_cents)}</strong></div>
          <div class="stat"><span>Ventas totales</span><strong>${money(d.shift_total_sales_cents)}</strong></div>
          <div class="stat"><span>Tickets</span><strong>${d.shift_sales_count}</strong></div>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary" type="button" data-action="close-shift-modal">Cerrar caja</button>
          <button class="btn btn-ghost" type="button" data-action="go" data-route="ventas">Ir a ventas</button>
        </div>
      </section>` : `
      <section class="panel reveal" style="--i:1">
        <div class="panel-head"><h2>Caja cerrada</h2><span class="badge badge-closed">Sin turno</span></div>
        ${emptyState('No hay turno abierto', 'Abre un turno con el nombre del operador y el fondo inicial para comenzar a vender.', 'wallet')}
        <div class="page-actions" style="margin-top:16px;justify-content:center">
          <button class="btn btn-primary" type="button" data-action="open-shift-modal">Abrir turno</button>
        </div>
      </section>`;
    setView(`
      <div class="page-head reveal" style="--i:0">
        <div>
          <p class="overline">Operación · caja y arqueo</p>
          <h1>Turnos y <em>caja</em></h1>
          <p class="page-desc">Controla el fondo, las ventas en efectivo y la diferencia al cierre de cada turno.</p>
        </div>
        <div class="page-actions">
          ${d.shift_open
            ? `<button class="btn btn-primary" type="button" data-action="close-shift-modal">${icon('check')}Cerrar caja</button>`
            : `<button class="btn btn-primary" type="button" data-action="open-shift-modal">${icon('plus')}Abrir turno</button>`}
        </div>
      </div>
      ${longShiftNoticeHTML(d)}
      ${current}
      <section class="panel reveal" style="--i:2;margin-top:16px">
        <div class="panel-head"><h2>Historial de turnos</h2><span class="hint">${shifts.length} turno${shifts.length === 1 ? '' : 's'}</span></div>
        ${shifts.length ? `<div class="table-wrap"><table class="data">
          <thead><tr><th>Turno</th><th>Operador</th><th>Apertura</th><th>Cierre</th><th class="num">Fondo</th><th class="num">Ventas</th><th class="num">Esperado</th><th class="num">Contado</th><th class="num">Diferencia</th><th>Estado</th></tr></thead>
          <tbody>${shifts.map((s) => {
            const open = s.status === 'open';
            const diffCls = s.difference_cents < 0 ? 'neg' : (s.difference_cents > 0 ? 'pos' : 'muted');
            return `<tr>
              <td><strong>#${s.id}</strong></td>
              <td><strong>${esc(s.operator)}</strong></td>
              <td class="nowrap muted">${esc(fmtDT(s.opened_at))}</td>
              <td class="nowrap muted">${open ? '—' : esc(fmtDT(s.closed_at))}</td>
              <td class="num">${money(s.opening_cash_cents)}</td>
              <td class="num">${money(s.total_sales_cents)}<span class="cell-sub">${s.sales_count} ventas</span></td>
              <td class="num">${open ? '—' : money(s.expected_cash_cents)}</td>
              <td class="num">${open ? '—' : `${money(s.closing_cash_cents)}${formatBreakdown(s.cash_breakdown) ? `<span class="cell-sub">${esc(formatBreakdown(s.cash_breakdown))}</span>` : ''}`}</td>
              <td class="num ${open ? 'muted' : diffCls}">${open ? '—' : `<strong>${signedMoney(s.difference_cents)}</strong>`}</td>
              <td>${open ? '<span class="badge badge-open">Abierto</span>' : '<span class="badge badge-closed">Cerrado</span>'}</td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>` : emptyState('Sin turnos', 'Abre el primer turno para empezar.', 'wallet')}
      </section>
    `);
  };
  function openShiftModal() {
    const isOperator = state.role === 'operador';
    const ownName = state.user && state.user.name ? state.user.name : '';
    const suggested = isOperator
      ? ownName
      : ((state.dashboard && state.dashboard.shift_operator) || (state.shifts[0] && state.shifts[0].operator) || '');
    const sub = isOperator
      ? 'Tu usuario abre la caja. Define con cuánto efectivo arranca el turno.'
      : 'Define quién atiende la caja y con cuánto efectivo arranca.';
    openModal(modalShell('Abrir turno', sub, `
      <form data-form="open-shift" id="openShiftForm" autocomplete="off" novalidate>
        <div class="field">
          <label class="lbl" for="openOperator">Operador</label>
          <input class="input" id="openOperator" name="operator" type="text" maxlength="60" data-filter="name" value="${esc(suggested)}" placeholder="Ej. Ana Torres" autocomplete="off"${isOperator ? ' readonly aria-readonly="true"' : ''}>
        </div>
        <div class="field">
          <label class="lbl" for="openCash">Fondo inicial de caja (S/)</label>
          <div class="input-affix"><span>S/</span><input class="input" id="openCash" name="opening_cash" type="text" inputmode="decimal" maxlength="9" data-filter="decimal" value="250.00" autocomplete="off"></div>
        </div>
        <div class="preview" id="openShiftPreview" aria-live="polite">
          <div class="preview-main" id="openShiftPreviewMain">Fondo S/ 250.00</div>
          <div class="preview-sub" id="openShiftPreviewSub">Será la base para calcular la caja esperada al cierre.</div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button>
          <button class="btn btn-primary" id="openShiftSubmit" type="submit">${icon('check')}Abrir turno</button>
        </div>
      </form>
    `));
    updateOpenShiftPreview();
    if (isOperator) {
      const cashInput = $('#openCash');
      if (cashInput) setTimeout(() => { try { cashInput.focus({ preventScroll: true }); cashInput.select(); } catch { /* noop */ } }, 40);
    }
  }
  function updateOpenShiftPreview() {
    const form = $('#openShiftForm');
    if (!form) return;
    const opInput = $('#openOperator', form);
    const cashInput = $('#openCash', form);
    const operatorRaw = String(opInput ? opInput.value : '');
    const operator = operatorRaw.trim();
    const cash = parseMoney(cashInput ? cashInput.value : '');
    const box = $('#openShiftPreview'); const main = $('#openShiftPreviewMain'); const sub = $('#openShiftPreviewSub'); const btn = $('#openShiftSubmit');
    if (!box || !main || !sub || !btn) return;
    const opOk = validOperator(operator);
    const cashBad = !Number.isFinite(cash) || cash < 0;
    const cashHigh = !cashBad && cash > MAX_CASH_CENTS;
    setInvalid(opInput, operatorRaw.length > 0 ? !opOk : false);
    setInvalid(cashInput, cashBad || cashHigh);
    const bad = [];
    if (!operator) bad.push('Escribe el nombre del operador.');
    else if (!opOk) bad.push('Nombre de operador no válido (mín. 3 letras).');
    if (cashBad) bad.push('El fondo de caja no puede ser negativo.');
    else if (cashHigh) bad.push('El fondo de caja es demasiado alto.');
    box.classList.toggle('is-bad', bad.length > 0);
    if (bad.length) {
      main.textContent = 'Faltan datos';
      sub.textContent = bad[0];
      btn.disabled = true;
      return;
    }
    main.textContent = `Fondo ${money(cash)}`;
    sub.textContent = `${operator} abrirá el turno con ${money(cash)} en caja.`;
    btn.disabled = false;
  }
  async function submitOpenShift(form) {
    const fd = new FormData(form);
    const operator = String(fd.get('operator') || '').trim();
    const cash = parseMoney(fd.get('opening_cash'));
    if (!operator) throw new Error('Escribe el nombre del operador');
    if (!validOperator(operator)) throw new Error('Nombre de operador no válido (mínimo 3 letras)');
    if (!Number.isFinite(cash) || cash < 0) throw new Error('El fondo de caja no puede ser negativo');
    if (cash > MAX_CASH_CENTS) throw new Error('El fondo de caja es demasiado alto');
    const btn = $('#openShiftSubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Abriendo…'; }
    try {
      const shift = await api('/api/shifts/open', { method: 'POST', body: { operator, opening_cash_cents: cash } });
      noteAction(`Turno #${shift.id} abierto · ${shift.operator}`);
      toast(`Turno #${shift.id} abierto para ${shift.operator}`);
      closeModal();
      await renderRoute();
      if (state.user && state.route === 'ventas') refocusSaleEl('saleValue');
    } catch (err) {
      toast(err.message || 'No se pudo abrir el turno', 'error');
      updateOpenShiftPreview();
    }
  }
  function openCloseShiftModal() {
    const d = state.dashboard;
    if (!d || !d.shift_open) { toast('No hay turno abierto para cerrar', 'error'); return; }
    const draft = state.pendingClose;
    state.pendingClose = null;
    const draftCounts = {};
    if (draft && draft.breakdown && draft.breakdown.json) {
      try {
        const parsed = JSON.parse(draft.breakdown.json);
        Object.keys(parsed).forEach((k) => { draftCounts[k] = parsed[k]; });
      } catch { /* sin desglose */ }
    }
    const closeValue = draft ? (draft.closing / 100).toFixed(2) : (d.shift_expected_cash_cents / 100).toFixed(2);
    openModal(modalShell('Cerrar caja', `Turno #${d.shift_id} · ${esc(d.shift_operator)} · abierto ${esc(fmtDT(d.shift_opened_at))}`, `
      <form data-form="close-shift" id="closeShiftForm" autocomplete="off" novalidate>
        <div class="stat-grid" style="margin-top:0">
          <div class="stat"><span>Fondo inicial</span><strong>${money(d.shift_opening_cash_cents)}</strong></div>
          <div class="stat"><span>Efectivo ventas</span><strong>${money(d.shift_cash_sales_cents)}</strong></div>
          <div class="stat"><span>Efectivo recibido</span><strong>${money(d.shift_cash_received_cents)}</strong></div>
          <div class="stat"><span>Vuelto entregado</span><strong>${money(d.shift_change_cents)}</strong></div>
          <div class="stat"><span>Caja esperada</span><strong>${money(d.shift_expected_cash_cents)}</strong></div>
        </div>
        <div class="field">
          <label class="lbl" for="closeCash">Efectivo contado en caja (S/)</label>
          <div class="input-affix"><span>S/</span><input class="input" id="closeCash" name="closing_cash" type="text" inputmode="decimal" maxlength="9" data-filter="decimal" value="${closeValue}" autocomplete="off"></div>
        </div>
        <div class="field">
          <span class="lbl">Desglose de billetes y monedas <span class="opt">· opcional, suma el contado</span></span>
          <div class="denom-grid">
            ${DENOMS.map(([key, cents, label]) => `<label class="denom"><span>${label}</span><input class="input" type="text" inputmode="numeric" maxlength="4" data-filter="count" data-denom="${key}" data-cents="${cents}" placeholder="0" value="${Object.prototype.hasOwnProperty.call(draftCounts, key) ? esc(draftCounts[key]) : ''}" autocomplete="off" aria-label="Cantidad de ${label}"></label>`).join('')}
          </div>
        </div>
        <div class="notice notice-red close-large-notice" id="closeLargeNotice" hidden><span><strong>Diferencia de ${money(LARGE_DIFF_CENTS)} o más.</strong> Se pedirá una confirmación adicional antes de cerrar el turno.</span></div>
        <div class="preview" id="closeShiftPreview" aria-live="polite">
          <div class="preview-main" id="closeShiftPreviewMain">Diferencia S/ 0.00</div>
          <div class="preview-sub" id="closeShiftPreviewSub">Caja cuadrada.</div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button>
          <button class="btn btn-primary" id="closeShiftSubmit" type="submit">${icon('check')}Cerrar turno</button>
        </div>
      </form>
    `));
    updateCloseShiftPreview();
  }
  function onCloseShiftInput(target) {
    if (target instanceof HTMLInputElement && target.dataset.denom) recalcCloseBreakdown();
    else updateCloseShiftPreview();
  }
  function recalcCloseBreakdown() {
    const form = $('#closeShiftForm');
    if (!form) return;
    let total = 0;
    let any = false;
    $$('[data-denom]', form).forEach((inp) => {
      const n = Number(String(inp.value || '').replace(/\D/g, '')) || 0;
      if (n > 0) { any = true; total += n * Number(inp.dataset.cents || 0); }
    });
    const closeInput = $('#closeCash', form);
    if (any && closeInput) closeInput.value = (total / 100).toFixed(2);
    updateCloseShiftPreview();
  }
  function collectBreakdown() {
    const out = {};
    let total = 0;
    let any = false;
    $$('#closeShiftForm [data-denom]').forEach((inp) => {
      const n = Math.max(0, Math.min(9999, Number(String(inp.value || '').replace(/\D/g, '')) || 0));
      if (n > 0) { out[inp.dataset.denom] = n; any = true; total += n * Number(inp.dataset.cents || 0); }
    });
    return { json: any ? JSON.stringify(out) : '', total, any, count: Object.keys(out).length };
  }
  function updateCloseShiftPreview() {
    const d = state.dashboard;
    const form = $('#closeShiftForm');
    if (!d || !form) return;
    const closeInput = $('#closeCash', form);
    const closing = parseMoney(closeInput ? closeInput.value : '');
    const box = $('#closeShiftPreview'); const main = $('#closeShiftPreviewMain'); const sub = $('#closeShiftPreviewSub'); const btn = $('#closeShiftSubmit'); const largeNotice = $('#closeLargeNotice', form);
    if (!box || !main || !sub || !btn) return;
    const invalid = !Number.isFinite(closing) || closing < 0;
    const tooHigh = !invalid && closing > MAX_CASH_CENTS;
    setInvalid(closeInput, invalid || tooHigh);
    if (invalid || tooHigh) {
      box.classList.add('is-bad');
      box.classList.remove('is-large');
      if (largeNotice) largeNotice.hidden = true;
      main.textContent = 'Monto no válido';
      sub.textContent = tooHigh ? 'El efectivo contado es demasiado alto.' : 'El efectivo contado no puede ser negativo.';
      btn.disabled = true;
      return;
    }
    const diff = closing - d.shift_expected_cash_cents;
    const large = Math.abs(diff) >= LARGE_DIFF_CENTS;
    box.classList.toggle('is-bad', diff < 0);
    box.classList.toggle('is-large', large);
    if (largeNotice) largeNotice.hidden = !large;
    if (diff === 0) {
      main.textContent = 'Diferencia S/ 0.00';
      sub.textContent = 'Caja cuadrada. El turno se cerrará sin faltante ni sobrante.';
    } else if (diff < 0) {
      main.textContent = `Faltante ${money(-diff)}`;
      sub.textContent = `Contaste ${money(closing)} y se esperaban ${money(d.shift_expected_cash_cents)}.`;
    } else {
      main.textContent = `Sobrante ${money(diff)}`;
      sub.textContent = `Contaste ${money(closing)} y se esperaban ${money(d.shift_expected_cash_cents)}.`;
    }
    btn.disabled = false;
  }
  async function submitCloseShift(form) {
    const fd = new FormData(form);
    const closing = parseMoney(fd.get('closing_cash'));
    if (!Number.isFinite(closing) || closing < 0) throw new Error('El efectivo contado no puede ser negativo');
    if (closing > MAX_CASH_CENTS) throw new Error('El efectivo contado es demasiado alto');
    const breakdown = collectBreakdown();
    if (breakdown.any && breakdown.total !== closing) throw new Error('El efectivo contado no coincide con el desglose de billetes. Corrige el contado o ajusta el desglose.');
    const d = state.dashboard;
    const expected = d ? d.shift_expected_cash_cents : 0;
    const diff = closing - expected;
    const confirmed = String(fd.get('confirm_large_difference') || '0') === '1';
    if (!confirmed && Math.abs(diff) >= LARGE_DIFF_CENTS) {
      openLargeDiffConfirmModal({ closing, breakdown, diff });
      return;
    }
    await finishCloseShift(closing, breakdown, confirmed);
  }
  function openLargeDiffConfirmModal(payload) {
    const d = state.dashboard;
    if (!d) return;
    state.pendingClose = payload;
    const diff = payload.diff;
    const neg = diff < 0;
    openModal(modalShell('Confirmar cierre con diferencia', `Turno #${d.shift_id} · ${esc(d.shift_operator)}`, `
      <div class="confirm-diff ${neg ? 'is-neg' : 'is-pos'}">
        <span class="confirm-diff-label">${neg ? 'Faltante' : 'Sobrante'}</span>
        <strong>${money(Math.abs(diff))}</strong>
        <p>Contaste ${money(payload.closing)} y la caja esperada era ${money(d.shift_expected_cash_cents)}.</p>
      </div>
      <div class="notice notice-red"><span><strong>Diferencia de ${money(LARGE_DIFF_CENTS)} o más.</strong> Al confirmar, el cierre quedará registrado en auditoría con esta diferencia.</span></div>
      <form data-form="close-shift-confirm" id="largeDiffForm" autocomplete="off" novalidate>
        <input type="hidden" name="closing_cash_cents" value="${payload.closing}">
        <input type="hidden" name="cash_breakdown" value="${esc(payload.breakdown.json || '')}">
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-shift-modal">Volver y corregir</button>
          <button class="btn btn-danger" id="closeShiftConfirmSubmit" type="submit">${icon('check')}Confirmar cierre</button>
        </div>
      </form>
    `));
  }
  async function submitCloseShiftConfirm(form) {
    const fd = new FormData(form);
    const closing = Number(fd.get('closing_cash_cents') || 0);
    if (!Number.isFinite(closing) || closing < 0) throw new Error('El efectivo contado no puede ser negativo');
    const rawBreakdown = String(fd.get('cash_breakdown') || '');
    let breakdown = { json: '', total: 0, any: false, count: 0 };
    if (rawBreakdown) {
      try {
        const parsed = JSON.parse(rawBreakdown);
        const keys = Object.keys(parsed || {});
        if (keys.length) breakdown = { json: rawBreakdown, total: 0, any: true, count: keys.length };
      } catch { /* sin desglose */ }
    }
    await finishCloseShift(closing, breakdown, true);
  }
  async function finishCloseShift(closing, breakdown, confirmed) {
    const btn = $('#closeShiftConfirmSubmit') || $('#closeShiftSubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Cerrando…'; }
    try {
      const shift = await api('/api/shifts/close', { method: 'POST', body: { closing_cash_cents: closing, cash_breakdown: breakdown.json, confirm_large_difference: confirmed ? 1 : 0 } });
      const diffText = shift.difference_cents === 0
        ? 'caja cuadrada'
        : (shift.difference_cents < 0 ? `faltante ${money(-shift.difference_cents)}` : `sobrante ${money(shift.difference_cents)}`);
      state.pendingClose = null;
      noteAction(`Turno #${shift.id} cerrado · ${diffText}`);
      toast(`Turno #${shift.id} cerrado · ${diffText}`);
      closeModal();
      await renderRoute();
      refreshShell();
      if (state.user && state.route === 'ventas') refocusSaleEl('saleValue');
    } catch (err) {
      toast(err.message || 'No se pudo cerrar el turno', 'error');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `${icon('check')}${confirmed ? 'Confirmar cierre' : 'Cerrar turno'}`;
      }
      if ($('#closeShiftForm')) updateCloseShiftPreview();
      if (!confirmed && err && err.status === 409 && /Confirma el cierre/i.test(err.message || '')) {
        await refreshShell();
        const d = state.dashboard;
        if (d) openLargeDiffConfirmModal({ closing, breakdown, diff: closing - d.shift_expected_cash_cents });
      }
    }
  }

  /* ---------- view: clientes ---------- */
  RENDERERS.clientes = async (token) => {
    const [customers, d] = await Promise.all([api('/api/customers'), api('/api/dashboard')]);
    if (token !== state.renderToken) return;
    state.customers = customers; state.dashboard = d;
    renderShellShift();
    const totalDebt = customers.reduce((a, c) => a + c.balance_cents, 0);
    const totalLimit = customers.reduce((a, c) => a + c.credit_limit_cents, 0);
    const available = customers.reduce((a, c) => a + Math.max(0, c.credit_limit_cents - c.balance_cents), 0);
    setView(`
      <div class="page-head reveal" style="--i:0">
        <div>
          <p class="overline">Cartera · crédito y cobranzas</p>
          <h1>Clientes y <em>cartera</em></h1>
          <p class="page-desc">Empresas y flotas con línea de crédito. Registra pagos y vigila quién se acerca a su límite.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary" type="button" data-action="customer-modal">${icon('plus')}Nuevo cliente</button>
        </div>
      </div>
      <div class="kpis">
        ${kpiHTML({ tone: 'yellow', tag: 'Cartera por cobrar', ico: 'coins', value: money(totalDebt), sub: `<b>${customers.filter((c) => c.balance_cents > 0).length}</b> con deuda pendiente` }, 1)}
        ${kpiHTML({ tone: 'lav', tag: 'Línea total otorgada', ico: 'card', value: money(totalLimit), sub: `<b>${customers.length}</b> cliente${customers.length === 1 ? '' : 's'} registrado${customers.length === 1 ? '' : 's'}` }, 2)}
        ${kpiHTML({ tone: 'green', tag: 'Crédito disponible', ico: 'wallet', value: money(available), sub: 'Saldo libre para nuevas ventas' }, 3)}
        ${kpiHTML({ tone: 'pink', tag: 'Uso de la cartera', ico: 'chart', value: `${totalLimit > 0 ? Math.round((totalDebt * 100) / totalLimit) : 0}<small>%</small>`, sub: 'De la línea total otorgada' }, 4)}
      </div>
      ${customers.length ? `<div class="cust-grid">${customers.map((c, i) => {
        const used = c.credit_limit_cents > 0 ? Math.round((c.balance_cents * 100) / c.credit_limit_cents) : 0;
        const near = c.credit_limit_cents > 0 && used >= 80;
        const badge = c.credit_limit_cents <= 0
          ? '<span class="badge badge-closed">Sin línea</span>'
          : near ? '<span class="badge badge-alert">Límite alto</span>'
            : (c.balance_cents > 0 ? '<span class="badge badge-credito">Con deuda</span>' : '<span class="badge badge-open">Sin deuda</span>');
        return `<article class="cust-card reveal" style="--i:${i + 1}">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
            <div><div class="cust-name">${esc(c.name)}</div><div class="cust-meta" style="margin-top:6px">Doc ${esc(c.document)}${c.plate ? ` · Placa ${esc(c.plate)}` : ''}</div></div>
            ${badge}
          </div>
          <div>
            <div class="cust-balance"><strong>${money(c.balance_cents)}</strong><span>de ${money(c.credit_limit_cents)}</span></div>
            <div class="bar ${near ? 'tone-red' : 'tone-yellow'}" style="margin-top:10px" role="img" aria-label="${used}% de la línea usada"><i style="--w:${Math.min(100, Math.max(0, used))}%"></i></div>
            <div class="cust-limit"><span>${used}% usado</span><span>Disponible ${money(Math.max(0, c.credit_limit_cents - c.balance_cents))}</span></div>
          </div>
          <div class="cust-foot">
            <span class="cust-meta">Cliente desde ${esc(fmtDT(c.created_at).split(',')[0])}</span>
            <button class="btn btn-soft btn-sm" type="button" data-action="pay-modal" data-id="${c.id}"${c.balance_cents <= 0 ? ' disabled' : ''}>Registrar pago</button>
          </div>
        </article>`;
      }).join('')}</div>` : emptyState('Sin clientes', 'Registra tu primer cliente con línea de crédito.', 'users')}
    `);
  };
  function openCustomerModal() {
    openModal(modalShell('Nuevo cliente', 'Crea una cuenta de crédito para empresas o flotas.', `
      <form data-form="customer" id="customerForm" autocomplete="off" novalidate>
        <div class="field">
          <label class="lbl" for="custName">Razón social o nombre</label>
          <input class="input" id="custName" name="name" type="text" maxlength="80" data-filter="name" placeholder="Ej. Transportes Moche SAC" autocomplete="off">
        </div>
        <div class="field-row">
          <div class="field">
            <label class="lbl" for="custDoc">Documento <span class="opt">· RUC o DNI</span></label>
            <input class="input" id="custDoc" name="document" type="text" maxlength="11" data-filter="document" placeholder="20123456789" autocomplete="off" inputmode="numeric">
          </div>
          <div class="field">
            <label class="lbl" for="custPlate">Placa <span class="opt">· opcional</span></label>
            <input class="input" id="custPlate" name="plate" type="text" maxlength="7" data-filter="plate" placeholder="T3B-912" autocomplete="off" autocapitalize="characters">
          </div>
        </div>
        <div class="field">
          <label class="lbl" for="custLimit">Línea de crédito (S/)</label>
          <div class="input-affix"><span>S/</span><input class="input" id="custLimit" name="credit_limit" type="text" inputmode="decimal" maxlength="9" data-filter="decimal" value="1000.00" autocomplete="off"></div>
        </div>
        <div class="preview" id="customerPreview" aria-live="polite">
          <div class="preview-main" id="customerPreviewMain">Nuevo cliente</div>
          <div class="preview-sub" id="customerPreviewSub">Completa los datos para crear la cuenta de crédito.</div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button>
          <button class="btn btn-primary" id="customerSubmit" type="submit">${icon('check')}Crear cliente</button>
        </div>
      </form>
    `));
    updateCustomerPreview();
  }
  function updateCustomerPreview() {
    const form = $('#customerForm');
    if (!form) return;
    const nameInput = $('#custName', form); const docInput = $('#custDoc', form);
    const plateInput = $('#custPlate', form); const limitInput = $('#custLimit', form);
    const box = $('#customerPreview'); const main = $('#customerPreviewMain'); const sub = $('#customerPreviewSub'); const btn = $('#customerSubmit');
    if (!box || !main || !sub || !btn) return;
    const nameRaw = nameInput ? nameInput.value : '';
    const name = nameRaw.trim();
    const doc = docInput ? docInput.value.trim() : '';
    const plate = plateInput ? plateInput.value.trim().toUpperCase() : '';
    const limit = parseMoney(limitInput ? limitInput.value : '');
    const nameBad = !validName(name);
    const docBad = !validDocument(doc);
    const plateBad = plate.length > 0 && !validPlate(plate);
    const limitBad = !Number.isFinite(limit) || limit < 0;
    const limitHigh = !limitBad && limit > MAX_CASH_CENTS;
    setInvalid(nameInput, nameRaw.length > 0 && nameBad);
    setInvalid(docInput, doc.length > 0 && docBad);
    setInvalid(plateInput, plateBad);
    setInvalid(limitInput, limitBad || limitHigh);
    const bad = [];
    if (!name) bad.push('El nombre es obligatorio.');
    else if (!validName(name)) bad.push('El nombre debe tener entre 3 y 80 caracteres con letras.');
    if (!doc) bad.push('El documento es obligatorio.');
    else if (!validDocument(doc)) bad.push('El documento debe tener 8 dígitos (DNI) u 11 (RUC).');
    if (plateBad) bad.push('Placa no válida: usa formato ABC-123.');
    if (limitBad) bad.push('El límite de crédito no puede ser negativo.');
    else if (limitHigh) bad.push('El límite de crédito es demasiado alto.');
    box.classList.toggle('is-bad', bad.length > 0);
    if (bad.length) {
      main.textContent = 'Revisa los datos';
      sub.textContent = bad[0];
      btn.disabled = true;
      return;
    }
    main.textContent = oneLine(name, 30);
    sub.textContent = `Doc ${doc}${plate ? ` · Placa ${plate}` : ''} · Línea ${money(limit)}.`;
    btn.disabled = false;
  }
  async function submitCustomer(form) {
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const document = String(fd.get('document') || '').trim();
    const plate = String(fd.get('plate') || '').trim().toUpperCase();
    const limit = parseMoney(fd.get('credit_limit'));
    if (!name) throw new Error('El nombre es obligatorio');
    if (!validName(name)) throw new Error('El nombre debe tener al menos 3 letras');
    if (!document) throw new Error('El documento es obligatorio');
    if (!validDocument(document)) throw new Error('El documento debe tener 8 dígitos (DNI) u 11 (RUC)');
    if (plate && !validPlate(plate)) throw new Error('Placa no válida (usa formato ABC-123)');
    if (!Number.isFinite(limit) || limit < 0) throw new Error('El límite de crédito no puede ser negativo');
    if (limit > MAX_CASH_CENTS) throw new Error('El límite de crédito es demasiado alto');
    const btn = $('#customerSubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Creando…'; }
    try {
      const c = await api('/api/customers', { method: 'POST', body: { name, document, plate, credit_limit_cents: limit } });
      toast(`Cliente ${c.name} creado`);
      closeModal();
      await renderRoute();
    } catch (err) {
      toast(err.message || 'No se pudo crear el cliente', 'error');
      updateCustomerPreview();
    }
  }
  function openPayModal(customerId) {
    const c = state.customers.find((x) => x.id === Number(customerId));
    if (!c) { toast('Cliente no encontrado', 'error'); return; }
    if (c.balance_cents <= 0) { toast('Este cliente no tiene deuda pendiente'); return; }
    openModal(modalShell('Registrar pago', `${esc(c.name)} · deuda actual ${money(c.balance_cents)}`, `
      <form data-form="pay" id="payForm" autocomplete="off" novalidate>
        <input type="hidden" name="customer_id" value="${c.id}">
        <div class="field">
          <label class="lbl" for="payAmount">Monto del pago (S/)</label>
          <div class="input-affix"><span>S/</span><input class="input" id="payAmount" name="amount" type="text" inputmode="decimal" maxlength="9" data-filter="decimal" value="${(c.balance_cents / 100).toFixed(2)}" autocomplete="off"></div>
          <div class="chip-row">
            <button class="chip" type="button" data-action="pay-full" data-id="${c.id}">Pagar deuda total</button>
            <button class="chip" type="button" data-action="pay-half" data-id="${c.id}">Mitad</button>
            <span class="chip-hint">Línea ${money(c.credit_limit_cents)}</span>
          </div>
        </div>
        <div class="preview" id="payPreview" aria-live="polite">
          <div class="preview-main" id="payPreviewMain">Deuda restante S/ 0.00</div>
          <div class="preview-sub" id="payPreviewSub">Pago total de la deuda.</div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button>
          <button class="btn btn-primary" id="paySubmit" type="submit">${icon('check')}Registrar pago</button>
        </div>
      </form>
    `));
    updatePayPreview();
  }
  function updatePayPreview() {
    const form = $('#payForm');
    if (!form) return;
    const cid = Number(($('[name="customer_id"]', form) || {}).value || 0);
    const c = state.customers.find((x) => x.id === cid);
    const box = $('#payPreview'); const main = $('#payPreviewMain'); const sub = $('#payPreviewSub'); const btn = $('#paySubmit');
    if (!c || !box || !main || !sub || !btn) return;
    const amountInput = $('#payAmount', form);
    const amount = parseMoney(amountInput ? amountInput.value : '');
    let bad = '';
    if (!Number.isFinite(amount) || amount <= 0) bad = 'El pago debe ser mayor que cero.';
    else if (amount > MAX_CASH_CENTS) bad = 'El pago es demasiado alto.';
    else if (amount > c.balance_cents) bad = `El pago excede la deuda (${money(c.balance_cents)}).`;
    setInvalid(amountInput, !!bad);
    box.classList.toggle('is-bad', !!bad);
    if (bad) {
      main.textContent = 'Monto no válido';
      sub.textContent = bad;
      btn.disabled = true;
      return;
    }
    const remaining = c.balance_cents - amount;
    main.textContent = `Deuda restante ${money(remaining)}`;
    sub.textContent = `${money(c.balance_cents)} − ${money(amount)}${remaining === 0 ? ' · deuda cancelada' : ''}`;
    btn.disabled = false;
  }
  async function submitPay(form) {
    const fd = new FormData(form);
    const customerId = Number(fd.get('customer_id') || 0);
    const amount = parseMoney(fd.get('amount'));
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('El pago debe ser mayor que cero');
    if (amount > MAX_CASH_CENTS) throw new Error('El pago es demasiado alto');
    const btn = $('#paySubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Registrando…'; }
    try {
      const c = await api('/api/customers/pay', { method: 'POST', body: { customer_id: customerId, amount_cents: amount } });
      toast(c.balance_cents === 0 ? `Pago registrado · ${c.name} canceló su deuda` : `Pago registrado · ${c.name} debe ${money(c.balance_cents)}`);
      closeModal();
      await renderRoute();
      refreshShell();
    } catch (err) {
      toast(err.message || 'No se pudo registrar el pago', 'error');
      updatePayPreview();
    }
  }

  /* ---------- view: reportes ---------- */
  const SHARE_TONES = ['red', 'pink', 'yellow', 'lav', 'cream', 'green'];
  RENDERERS.reportes = async (token) => {
    const [r, d] = await Promise.all([api('/api/reports'), api('/api/dashboard')]);
    if (token !== state.renderToken) return;
    state.report = r; state.dashboard = d;
    renderShellShift();
    const avg = r.total_count > 0 ? Math.round(r.total_sales_cents / r.total_count) : 0;
    const total7 = r.total_sales_cents || 1;
    const maxProd = Math.max(1, ...r.by_product.map((p) => p.total_cents));
    const week = weekRows(r.by_day);
    setView(`
      <div class="page-head reveal" style="--i:0">
        <div>
          <p class="overline">Análisis · últimos 7 días</p>
          <h1>Reportes del <em>grifo</em></h1>
          <p class="page-desc">Ventas por producto, medios de pago y evolución diaria de los últimos siete días, cerrados a las 00:00 hora Perú.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-ghost" type="button" data-action="export-csv">${icon('download')}Exportar CSV</button>
          <button class="btn btn-ghost" type="button" data-action="go" data-route="ventas">${icon('receipt')}Ver ventas</button>
          <button class="btn btn-primary" type="button" data-action="toggle-chat">${icon('drop')}Preguntar a Gotita</button>
        </div>
      </div>
      <div class="kpis">
        ${kpiHTML({ tone: 'red', tag: 'Ventas 7 días', ico: 'receipt', value: money(r.total_sales_cents), sub: `<b>${r.total_count}</b> venta${r.total_count === 1 ? '' : 's'} registrada${r.total_count === 1 ? '' : 's'}` }, 1)}
        ${kpiHTML({ tone: 'lav', tag: 'Volumen vendido', ico: 'fuel', value: `${qtyShort(r.total_volume_centi, '')}<small> gal eq.</small>`, sub: 'Combustible despachado en 7 días' }, 2)}
        ${kpiHTML({ tone: 'pink', tag: 'Ticket promedio', ico: 'trend', value: money(avg), sub: 'Venta promedio del periodo' }, 3)}
        ${kpiHTML({ tone: 'yellow', tag: 'Compras 7 días', ico: 'download', value: money(r.refills_total_cents), sub: `${r.refills.length} descarga${r.refills.length === 1 ? '' : 's'} reciente${r.refills.length === 1 ? '' : 's'}` }, 4)}
      </div>
      <div class="report-grid">
        <section class="panel reveal" style="--i:1">
          <div class="panel-head"><h2>Ventas por producto</h2><span class="hint">${r.by_product.length} producto${r.by_product.length === 1 ? '' : 's'}</span></div>
          ${r.by_product.length ? r.by_product.map((p, i) => {
            const w = Math.max(3, Math.round((p.total_cents * 100) / maxProd));
            const share = ((p.total_cents * 100) / total7).toFixed(1);
            return `<div class="share-row">
              <div class="share-name"><strong>${esc(p.name)}</strong><span>${qty(p.quantity_centi, p.unit)} · ${esc(p.tag)}</span></div>
              <div class="bar tone-${SHARE_TONES[i % SHARE_TONES.length]}"><i style="--w:${w}%"></i></div>
              <div class="share-amt">${money(p.total_cents)}<small>${share}% del total</small></div>
            </div>`;
          }).join('') : emptyState('Sin ventas en 7 días', 'Cuando registres ventas verás aquí el ranking por producto.', 'chart')}
        </section>
        <section class="panel reveal" style="--i:2">
          <div class="panel-head"><h2>Medios de pago</h2><span class="hint">${r.by_payment.length} medio${r.by_payment.length === 1 ? '' : 's'}</span></div>
          ${r.by_payment.length ? r.by_payment.map((m, i) => {
            const w = Math.max(3, Math.round((m.total_cents * 100) / total7));
            const share = ((m.total_cents * 100) / total7).toFixed(1);
            return `<div class="share-row">
              <div class="share-name"><strong>${esc(payLabel(m.method))}</strong><span>${m.count} venta${m.count === 1 ? '' : 's'}</span></div>
              <div class="bar tone-${SHARE_TONES[(i + 1) % SHARE_TONES.length]}"><i style="--w:${w}%"></i></div>
              <div class="share-amt">${money(m.total_cents)}<small>${share}% del total</small></div>
            </div>`;
          }).join('') : emptyState('Sin pagos en 7 días', 'El mix de medios de pago aparecerá con las primeras ventas.', 'card')}
        </section>
      </div>
      <section class="panel reveal" style="--i:3;margin-bottom:16px">
        <div class="panel-head"><h2>Ventas por día</h2><span class="hint">Total ${money(r.total_sales_cents)}</span></div>
        ${weekBarsHTML(week)}
      </section>
      <section class="panel reveal" style="--i:4">
        <div class="panel-head"><h2>Descargas recientes</h2><span class="hint">Compras 7 días ${money(r.refills_total_cents)}</span></div>
        ${r.refills.length ? `<div class="table-wrap"><table class="data">
          <thead><tr><th>Recibo</th><th>Fecha</th><th>Producto</th><th class="num">Cantidad</th><th class="num">Costo unit.</th><th class="num">Total</th><th>Proveedor / guía</th></tr></thead>
          <tbody>${r.refills.map((x) => `<tr>
            <td><strong>#${x.id}</strong></td>
            <td class="nowrap muted">${esc(fmtDT(x.created_at))}</td>
            <td><strong>${esc(x.product_name)}</strong></td>
            <td class="num">${qty(x.quantity_centi, x.unit)}</td>
            <td class="num muted">${money(x.unit_cost_cents)}</td>
            <td class="num cell-amt">${money(x.total_cents)}</td>
            <td>${esc(x.supplier)}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : emptyState('Sin descargas recientes', 'Registra una descarga desde Tanques para verla aquí.', 'download')}
      </section>
    `);
  };

  /* ---------- view: usuarios ---------- */
  const userById = (id) => state.users.find((u) => u.id === Number(id));
  RENDERERS.usuarios = async (token) => {
    const [users, d] = await Promise.all([api('/api/users'), api('/api/dashboard')]);
    if (token !== state.renderToken) return;
    state.users = users; state.dashboard = d;
    renderShellShift();
    const active = users.filter((u) => u.active === 1).length;
    const admins = users.filter((u) => u.active === 1 && u.role === 'admin').length;
    const operators = users.filter((u) => u.active === 1 && u.role === 'operador').length;
    const me = state.user ? state.user.id : 0;
    setView(`
      <div class="page-head reveal" style="--i:0">
        <div>
          <p class="overline">Administración · accesos y contraseñas</p>
          <h1>Usuarios y <em>accesos</em></h1>
          <p class="page-desc">Crea cuentas, cambia roles y revoca sesiones. Desactivar un usuario bloquea su ingreso y cierra sus sesiones al instante.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary" type="button" data-action="user-modal" data-id="0">${icon('plus')}Nuevo usuario</button>
        </div>
      </div>
      <div class="kpis">
        ${kpiHTML({ tone: 'red', tag: 'Usuarios totales', ico: 'users', value: `${users.length}`, sub: `<b>${active}</b> activo${active === 1 ? '' : 's'} · <b>${users.length - active}</b> inactivo${users.length - active === 1 ? '' : 's'}` }, 1)}
        ${kpiHTML({ tone: 'yellow', tag: 'Administradores', ico: 'lock', value: `${admins}`, sub: 'Roles activos con acceso total' }, 2)}
        ${kpiHTML({ tone: 'lav', tag: 'Operadores activos', ico: 'receipt', value: `${operators}`, sub: 'Acceso limitado a ventas y tanques' }, 3)}
        ${kpiHTML({ tone: 'green', tag: 'Sesiones', ico: 'key', value: '12 h', sub: 'Duración máxima · tokens revocables' }, 4)}
      </div>
      <section class="panel reveal" style="--i:1">
        <div class="panel-head"><h2>Cuentas del grifo</h2><span class="hint">${users.length} usuario${users.length === 1 ? '' : 's'}</span></div>
        ${users.length ? `<div class="table-wrap table-wrap--scroll"><table class="data">
          <thead><tr><th>Usuario</th><th>Rol</th><th>Estado</th><th>Creado</th><th>Acciones</th></tr></thead>
          <tbody>${users.map((u) => {
            const activeUser = u.active === 1;
            const isMe = u.id === me;
            const canDeactivate = activeUser && !isMe;
            return `<tr>
              <td><div class="cell-main"><strong>${esc(u.name)}</strong>${isMe ? '<span class="tag tag--cream">Tú</span>' : ''}</div><span class="cell-sub">@${esc(u.username)} · ID ${u.id}</span></td>
              <td>${u.role === 'admin' ? '<span class="badge badge-credito">Administrador</span>' : '<span class="badge badge-tarjeta">Operador</span>'}</td>
              <td>${activeUser ? '<span class="badge badge-open">Activo</span>' : '<span class="badge badge-closed">Inactivo</span>'}</td>
              <td class="nowrap muted">${esc(fmtDT(u.created_at))}</td>
              <td>
                <div class="row-actions">
                  <button class="btn btn-soft btn-sm" type="button" data-action="user-modal" data-id="${u.id}">Editar</button>
                  <button class="btn btn-soft btn-sm" type="button" data-action="user-password-modal" data-id="${u.id}">Contraseña</button>
                  <button class="btn btn-ghost btn-sm" type="button" data-action="user-revoke-modal" data-id="${u.id}">Revocar sesiones</button>
                  ${activeUser
                    ? `<button class="btn btn-danger btn-sm" type="button" data-action="user-active-modal" data-id="${u.id}" ${canDeactivate ? '' : 'disabled title="No puedes desactivar tu propia cuenta"'}>Desactivar</button>`
                    : `<button class="btn btn-soft btn-sm" type="button" data-action="user-active-modal" data-id="${u.id}">Reactivar</button>`}
                </div>
              </td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>` : emptyState('Sin usuarios', 'Crea el primer usuario para dar acceso al sistema.', 'users')}
      </section>
    `);
  };
  function openUserModal(userId = 0) {
    const editing = Number(userId) > 0;
    const u = editing ? userById(userId) : null;
    if (editing && !u) { toast('Usuario no encontrado', 'error'); return; }
    openModal(modalShell(editing ? 'Editar usuario' : 'Nuevo usuario', editing ? `@${esc(u.username)} · ID ${u.id}` : 'Crea una cuenta con rol de operador o administrador.', `
      <form data-form="user" id="userForm" autocomplete="off" novalidate>
        <input type="hidden" name="user_id" value="${editing ? u.id : 0}">
        <div class="field">
          <label class="lbl" for="userUsername">Usuario</label>
          <input class="input" id="userUsername" name="username" type="text" maxlength="24" value="${editing ? esc(u.username) : ''}" placeholder="ej. carlos" autocapitalize="none" spellcheck="false" autocomplete="off"${editing ? ' disabled' : ''}>
          <span class="form-hint">${editing ? 'El nombre de usuario no se puede cambiar.' : '3 a 24 caracteres: minúsculas, números, punto, guion o guion bajo.'}</span>
        </div>
        <div class="field">
          <label class="lbl" for="userFullName">Nombre completo</label>
          <input class="input" id="userFullName" name="name" type="text" maxlength="60" data-filter="name" value="${editing ? esc(u.name) : ''}" placeholder="Ej. Carlos Ramírez" autocomplete="off">
        </div>
        <div class="field">
          <label class="lbl" for="userRoleSelect">Rol</label>
          <select class="input" id="userRoleSelect" name="role">
            <option value="operador"${(!editing || u.role === 'operador') ? ' selected' : ''}>Operador · ventas y tanques</option>
            <option value="admin"${(editing && u.role === 'admin') ? ' selected' : ''}>Administrador · acceso total</option>
          </select>
        </div>
        ${editing ? '' : `<div class="field">
          <label class="lbl" for="userPassword">Contraseña inicial</label>
          <input class="input" id="userPassword" name="password" type="password" maxlength="128" autocomplete="new-password" placeholder="Mínimo 8 caracteres">
          <span class="form-hint">Mínimo 8 caracteres. El usuario podrá cambiarla al entrar.</span>
        </div>`}
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button>
          <button class="btn btn-primary" id="userSubmit" type="submit">${icon('check')}${editing ? 'Guardar cambios' : 'Crear usuario'}</button>
        </div>
      </form>
    `));
  }
  async function submitUser(form) {
    const fd = new FormData(form);
    const userId = Number(fd.get('user_id') || 0);
    const editing = userId > 0;
    const nameRaw = String(fd.get('name') || '');
    const name = nameRaw.trim();
    const role = String(fd.get('role') || '');
    const nameInput = $('#userFullName', form);
    setInvalid(nameInput, false);
    if (!validUserFullName(name)) { setInvalid(nameInput, true); throw new Error('Nombre completo no válido (3 a 60 caracteres con letras)'); }
    if (role !== 'admin' && role !== 'operador') throw new Error('Elige un rol válido');
    if (!editing) {
      const username = String(fd.get('username') || '').trim().toLowerCase();
      const pass = String(fd.get('password') || '');
      const usernameInput = $('#userUsername', form);
      const passInput = $('#userPassword', form);
      setInvalid(usernameInput, false); setInvalid(passInput, false);
      if (!validUsername(username)) { setInvalid(usernameInput, true); throw new Error('Usuario no válido (3 a 24: minúsculas, números, . _ -)'); }
      if (!validNewPassword(pass)) { setInvalid(passInput, true); throw new Error('La contraseña debe tener entre 8 y 128 caracteres'); }
      const btn = $('#userSubmit');
      if (btn) { btn.disabled = true; btn.textContent = 'Creando…'; }
      try {
        const created = await api('/api/users', { method: 'POST', body: { username, name, role, password: pass } });
        noteAction(`Usuario creado · @${created.username}`);
        toast(`Usuario @${created.username} creado`);
        closeModal();
        await renderRoute();
        refreshShell();
      } catch (err) {
        if (btn) { btn.disabled = false; btn.innerHTML = `${icon('check')}Crear usuario`; }
        throw err;
      }
      return;
    }
    const btn = $('#userSubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
    try {
      const updated = await api('/api/users/update', { method: 'POST', body: { user_id: userId, name, role } });
      noteAction(`Usuario actualizado · @${updated.username}`);
      toast(`Usuario @${updated.username} actualizado`);
      if (state.user && updated.id === state.user.id) {
        state.user = { ...state.user, ...updated };
        state.role = updated.role === 'admin' ? 'admin' : 'operador';
        applyRole();
        if (!ROLES[state.role].routes.includes(state.route)) { closeModal(); go(ROLES[state.role].home); return; }
      }
      closeModal();
      await renderRoute();
      refreshShell();
    } catch (err) {
      if (btn) { btn.disabled = false; btn.innerHTML = `${icon('check')}Guardar cambios`; }
      throw err;
    }
  }
  function openUserPasswordModal(userId) {
    const u = userById(userId);
    if (!u) { toast('Usuario no encontrado', 'error'); return; }
    openModal(modalShell('Restablecer contraseña', `@${esc(u.username)} · ${esc(u.name)}`, `
      <div class="notice"><span><strong>Se cerrarán todas las sesiones activas</strong> de este usuario al guardar.</span></div>
      <form data-form="user-password" id="userPasswordForm" autocomplete="off" novalidate>
        <input type="hidden" name="user_id" value="${u.id}">
        <div class="field">
          <label class="lbl" for="resetPass">Nueva contraseña</label>
          <input class="input" id="resetPass" name="password" type="password" maxlength="128" autocomplete="new-password" placeholder="Mínimo 8 caracteres">
        </div>
        <div class="field">
          <label class="lbl" for="resetPass2">Confirmar contraseña</label>
          <input class="input" id="resetPass2" name="password_confirm" type="password" maxlength="128" autocomplete="new-password" placeholder="Repite la contraseña">
        </div>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button>
          <button class="btn btn-primary" id="userPasswordSubmit" type="submit">${icon('key')}Restablecer contraseña</button>
        </div>
      </form>
    `));
  }
  async function submitUserPassword(form) {
    const fd = new FormData(form);
    const userId = Number(fd.get('user_id') || 0);
    const pass = String(fd.get('password') || '');
    const confirm = String(fd.get('password_confirm') || '');
    const u = userById(userId);
    if (!u) throw new Error('Usuario no encontrado');
    const passInput = $('#resetPass', form);
    const pass2Input = $('#resetPass2', form);
    setInvalid(passInput, false); setInvalid(pass2Input, false);
    if (!validNewPassword(pass)) { setInvalid(passInput, true); throw new Error('La contraseña debe tener entre 8 y 128 caracteres'); }
    if (pass !== confirm) { setInvalid(pass2Input, true); throw new Error('Las contraseñas no coinciden'); }
    const btn = $('#userPasswordSubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Actualizando…'; }
    try {
      await api('/api/users/password', { method: 'POST', body: { user_id: userId, password: pass } });
      if (state.user && userId === state.user.id) { closeModal(); showLogin('Contraseña actualizada. Ingresa con tu nueva contraseña.'); return; }
      noteAction(`Contraseña restablecida · @${u.username}`);
      toast(`Contraseña de @${u.username} actualizada`);
      closeModal();
      await renderRoute();
      refreshShell();
    } catch (err) {
      if (btn) { btn.disabled = false; btn.innerHTML = `${icon('key')}Restablecer contraseña`; }
      throw err;
    }
  }
  function openUserActiveModal(userId) {
    const u = userById(userId);
    if (!u) { toast('Usuario no encontrado', 'error'); return; }
    const activate = u.active !== 1;
    const copy = activate
      ? `La cuenta @${u.username} volverá a poder iniciar sesión con su contraseña actual.`
      : `La cuenta @${u.username} no podrá iniciar sesión y sus sesiones activas se cerrarán al instante.`;
    openModal(modalShell(activate ? 'Reactivar usuario' : 'Desactivar usuario', `@${esc(u.username)} · ${esc(u.name)}`, `
      <p class="confirm-copy">${esc(copy)}</p>
      <form data-form="user-active" id="userActiveForm" autocomplete="off" novalidate>
        <input type="hidden" name="user_id" value="${u.id}">
        <input type="hidden" name="active" value="${activate ? 1 : 0}">
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button>
          <button class="btn ${activate ? 'btn-primary' : 'btn-danger'}" id="userActiveSubmit" type="submit">${icon('check')}${activate ? 'Reactivar' : 'Desactivar'}</button>
        </div>
      </form>
    `));
  }
  async function submitUserActive(form) {
    const fd = new FormData(form);
    const userId = Number(fd.get('user_id') || 0);
    const active = Number(fd.get('active') || 0) === 1 ? 1 : 0;
    const u = userById(userId);
    if (!u) throw new Error('Usuario no encontrado');
    const btn = $('#userActiveSubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
    try {
      const updated = await api('/api/users/active', { method: 'POST', body: { user_id: userId, active } });
      const label = updated.active === 1 ? 'reactivado' : 'desactivado';
      noteAction(`Usuario ${label} · @${updated.username}`);
      toast(`Usuario @${updated.username} ${label}`);
      closeModal();
      await renderRoute();
      refreshShell();
    } catch (err) {
      if (btn) { btn.disabled = false; btn.innerHTML = `${icon('check')}${active === 1 ? 'Reactivar' : 'Desactivar'}`; }
      throw err;
    }
  }
  function openUserRevokeModal(userId) {
    const u = userById(userId);
    if (!u) { toast('Usuario no encontrado', 'error'); return; }
    const isMe = state.user && u.id === state.user.id;
    const copy = isMe
      ? `Se cerrarán todas las sesiones de @${u.username}, incluida la tuya actual. Tendrás que iniciar sesión de nuevo.`
      : `Se cerrarán todas las sesiones activas de @${u.username}. Si está usando el sistema, tendrá que iniciar sesión otra vez.`;
    openModal(modalShell('Revocar sesiones', `@${esc(u.username)} · ${esc(u.name)}`, `
      <p class="confirm-copy">${esc(copy)}</p>
      <form data-form="user-revoke" id="userRevokeForm" autocomplete="off" novalidate>
        <input type="hidden" name="user_id" value="${u.id}">
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button>
          <button class="btn btn-primary" id="userRevokeSubmit" type="submit">${icon('refresh')}Revocar sesiones</button>
        </div>
      </form>
    `));
  }
  async function submitUserRevoke(form) {
    const fd = new FormData(form);
    const userId = Number(fd.get('user_id') || 0);
    const u = userById(userId);
    if (!u) throw new Error('Usuario no encontrado');
    const btn = $('#userRevokeSubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Revocando…'; }
    try {
      const res = await api('/api/users/revoke-sessions', { method: 'POST', body: { user_id: userId } });
      if (state.user && userId === state.user.id) { closeModal(); showLogin('Sesiones revocadas. Ingresa de nuevo.'); return; }
      noteAction(`Sesiones revocadas · @${u.username}`);
      toast(`Se revocaron ${res.revoked} sesión${res.revoked === 1 ? '' : 'es'} de @${u.username}`);
      closeModal();
      await renderRoute();
      refreshShell();
    } catch (err) {
      if (btn) { btn.disabled = false; btn.innerHTML = `${icon('refresh')}Revocar sesiones`; }
      throw err;
    }
  }
  function openChangePasswordModal() {
    if (!state.user) return;
    openModal(modalShell('Cambiar mi contraseña', `@${esc(state.user.username)} · ${esc(state.user.name)}`, `
      <form data-form="change-password" id="changePasswordForm" autocomplete="off" novalidate>
        <div class="field">
          <label class="lbl" for="currentPass">Contraseña actual</label>
          <input class="input" id="currentPass" name="current_password" type="password" maxlength="128" autocomplete="current-password">
        </div>
        <div class="field">
          <label class="lbl" for="newPass">Nueva contraseña</label>
          <input class="input" id="newPass" name="new_password" type="password" maxlength="128" autocomplete="new-password" placeholder="Mínimo 8 caracteres">
          <span class="form-hint">Al cambiarla se cerrarán tus otras sesiones. Esta sesión actual se mantiene.</span>
        </div>
        <div class="field">
          <label class="lbl" for="newPass2">Confirmar nueva contraseña</label>
          <input class="input" id="newPass2" name="new_password_confirm" type="password" maxlength="128" autocomplete="new-password">
        </div>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button>
          <button class="btn btn-primary" id="changePasswordSubmit" type="submit">${icon('key')}Actualizar contraseña</button>
        </div>
      </form>
    `));
  }
  async function submitChangePassword(form) {
    const fd = new FormData(form);
    const current = String(fd.get('current_password') || '');
    const next = String(fd.get('new_password') || '');
    const confirm = String(fd.get('new_password_confirm') || '');
    const currentInput = $('#currentPass', form);
    const nextInput = $('#newPass', form);
    const confirmInput = $('#newPass2', form);
    setInvalid(currentInput, false); setInvalid(nextInput, false); setInvalid(confirmInput, false);
    if (!current) { setInvalid(currentInput, true); throw new Error('Escribe tu contraseña actual'); }
    if (!validNewPassword(next)) { setInvalid(nextInput, true); throw new Error('La nueva contraseña debe tener entre 8 y 128 caracteres'); }
    if (next === current) { setInvalid(nextInput, true); throw new Error('La nueva contraseña debe ser distinta a la actual'); }
    if (next !== confirm) { setInvalid(confirmInput, true); throw new Error('Las contraseñas nuevas no coinciden'); }
    const btn = $('#changePasswordSubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Actualizando…'; }
    try {
      await api('/api/auth/change-password', { method: 'POST', body: { current_password: current, new_password: next } });
      noteAction('Contraseña actualizada');
      toast('Contraseña actualizada. Tus otras sesiones se cerraron.');
      closeModal();
    } catch (err) {
      if (btn) { btn.disabled = false; btn.innerHTML = `${icon('key')}Actualizar contraseña`; }
      throw err;
    }
  }

  /* ---------- view: configuración ---------- */
  RENDERERS.configuracion = async (token) => {
    const s = await api('/api/settings');
    if (token !== state.renderToken) return;
    state.settings = {
      grifo_name: s.grifo_name || 'El Grifo',
      grifo_ruc: s.grifo_ruc || '',
      grifo_address: s.grifo_address || '',
    };
    applySettings();
    setView(`
      <div class="page-head reveal" style="--i:0">
        <div>
          <p class="overline">Administración · identidad del negocio</p>
          <h1>Configuración del <em>grifo</em></h1>
          <p class="page-desc">Nombre, RUC y dirección se imprimen en cada ticket. Los cambios se aplican al instante en la interfaz y en las próximas ventas.</p>
        </div>
      </div>
      <div class="settings-grid">
        <section class="panel reveal" style="--i:1">
          <div class="panel-head"><h2>Datos del negocio</h2><span class="hint">Ticket y cabecera</span></div>
          <form data-form="settings" id="settingsForm" autocomplete="off" novalidate>
            <div class="field">
              <label class="lbl" for="settingsName">Nombre del grifo</label>
              <input class="input" id="settingsName" name="grifo_name" type="text" maxlength="60" data-filter="businessName" value="${esc(state.settings.grifo_name)}" placeholder="Ej. Grifo San Martín" autocomplete="off">
              <span class="form-hint">Entre 2 y 60 caracteres. Aparece en el menú, la cabecera y los tickets.</span>
            </div>
            <div class="field">
              <label class="lbl" for="settingsRuc">RUC <span class="opt">· opcional</span></label>
              <input class="input" id="settingsRuc" name="grifo_ruc" type="text" inputmode="numeric" maxlength="11" data-filter="document" value="${esc(state.settings.grifo_ruc)}" placeholder="11 dígitos" autocomplete="off">
              <span class="form-hint">Si lo dejas vacío, el ticket no muestra RUC.</span>
            </div>
            <div class="field">
              <label class="lbl" for="settingsAddress">Dirección <span class="opt">· opcional</span></label>
              <input class="input" id="settingsAddress" name="grifo_address" type="text" maxlength="120" data-filter="address" value="${esc(state.settings.grifo_address)}" placeholder="Av. Principal 123, Lima" autocomplete="off">
              <span class="form-hint">Máximo 120 caracteres. Se imprime debajo del RUC.</span>
            </div>
            <div class="modal-actions" style="justify-content:flex-start">
              <button class="btn btn-primary" id="settingsSubmit" type="submit">${icon('check')}Guardar cambios</button>
            </div>
          </form>
        </section>
        <section class="panel reveal" style="--i:2">
          <div class="panel-head"><h2>Vista previa del ticket</h2><span class="hint">Cabecera</span></div>
          <div class="settings-ticket-preview">
            <div class="ticket-sheet" id="settingsTicketPreview">${settingsTicketBrandHTML(state.settings, true)}</div>
          </div>
          <p class="form-hint settings-preview-note" id="settingsPreviewNote" role="status">Así se verá la cabecera de tus tickets.</p>
        </section>
      </div>
    `);
    updateSettingsPreview();
  };
  function updateSettingsPreview() {
    const form = $('#settingsForm');
    if (!form) return;
    const nameInput = $('#settingsName', form);
    const rucInput = $('#settingsRuc', form);
    const addressInput = $('#settingsAddress', form);
    const preview = $('#settingsTicketPreview');
    const note = $('#settingsPreviewNote');
    const btn = $('#settingsSubmit');
    if (!nameInput || !rucInput || !addressInput) return;
    const nameRaw = String(nameInput.value || '');
    const name = nameRaw.trim();
    const rucRaw = String(rucInput.value || '');
    const ruc = rucRaw.trim();
    const address = String(addressInput.value || '').trim();
    const nameBad = !validGrifoName(name);
    const rucBad = !validRuc(ruc);
    const addressBad = address.length > 120;
    setInvalid(nameInput, nameRaw.trim().length > 0 && nameBad);
    setInvalid(rucInput, rucRaw.trim().length > 0 && rucBad);
    setInvalid(addressInput, addressBad);
    if (preview) preview.innerHTML = settingsTicketBrandHTML({ grifo_name: name || 'El Grifo', grifo_ruc: rucBad ? '' : ruc, grifo_address: addressBad ? '' : address }, true);
    if (note) {
      if (nameBad) note.textContent = 'El nombre debe tener entre 2 y 60 caracteres y al menos una letra.';
      else if (rucBad) note.textContent = 'El RUC debe tener 11 dígitos o quedar vacío.';
      else if (addressBad) note.textContent = 'La dirección es demasiado larga (máx. 120).';
      else note.textContent = 'Así se verá la cabecera de tus tickets.';
    }
    if (btn) btn.disabled = nameBad || rucBad || addressBad;
  }
  async function submitSettings(form) {
    const fd = new FormData(form);
    const nameRaw = String(fd.get('grifo_name') || '');
    const name = nameRaw.trim();
    const ruc = String(fd.get('grifo_ruc') || '').trim();
    const address = String(fd.get('grifo_address') || '').trim();
    const nameInput = $('#settingsName', form);
    const rucInput = $('#settingsRuc', form);
    setInvalid(nameInput, false); setInvalid(rucInput, false);
    if (!validGrifoName(name)) { setInvalid(nameInput, true); throw new Error('El nombre del grifo debe tener 2 a 60 caracteres y al menos una letra'); }
    if (!validRuc(ruc)) { setInvalid(rucInput, true); throw new Error('El RUC debe tener 11 dígitos o quedar vacío'); }
    if (address.length > 120) throw new Error('La dirección es demasiado larga (máx. 120)');
    const btn = $('#settingsSubmit');
    if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
    try {
      const updated = await api('/api/settings', { method: 'POST', body: { grifo_name: name, grifo_ruc: ruc, grifo_address: address } });
      state.settings = {
        grifo_name: updated.grifo_name || 'El Grifo',
        grifo_ruc: updated.grifo_ruc || '',
        grifo_address: updated.grifo_address || '',
      };
      applySettings();
      noteAction('Configuración actualizada');
      toast('Configuración guardada');
      await renderRoute();
      refreshShell();
    } catch (err) {
      if (btn) { btn.disabled = false; btn.innerHTML = `${icon('check')}Guardar cambios`; }
      throw err;
    }
  }

  /* ---------- view: auditoría ---------- */
  RENDERERS.auditoria = async (token) => {
    const [logs, d] = await Promise.all([api('/api/audit'), api('/api/dashboard')]);
    if (token !== state.renderToken) return;
    state.audit = logs; state.dashboard = d;
    renderShellShift();
    const failed = logs.filter((l) => l.action === 'auth.login_failed').length;
    const sensitive = logs.filter((l) => ['product.price', 'settings.update', 'user.create', 'user.update', 'user.password_reset', 'user.active', 'user.revoke_sessions', 'auth.password_change', 'backup.create'].includes(l.action)).length;
    const last = logs.length ? logs[0] : null;
    setView(`
      <div class="page-head reveal" style="--i:0">
        <div>
          <p class="overline">Administración · trazabilidad</p>
          <h1>Auditoría del <em>sistema</em></h1>
          <p class="page-desc">Registro de accesos, ventas de caja, precios, respaldos y cambios administrativos. Se muestran los últimos 100 eventos.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-ghost" type="button" data-action="reload">${icon('refresh')}Actualizar</button>
        </div>
      </div>
      <div class="kpis">
        ${kpiHTML({ tone: 'red', tag: 'Eventos mostrados', ico: 'clock', value: `${logs.length}`, sub: 'Últimos 100 registros de auditoría' }, 1)}
        ${kpiHTML({ tone: 'yellow', tag: 'Último evento', ico: 'bolt', value: last ? esc(fmtTime(last.created_at)) : '—', sub: last ? `${esc(auditLabel(last.action))} · ${esc(fmtDT(last.created_at))}` : 'Sin eventos registrados' }, 2)}
        ${kpiHTML({ tone: 'pink', tag: 'Login fallidos', ico: 'lock', value: `${failed}`, sub: 'Intentos rechazados o bloqueados' }, 3)}
        ${kpiHTML({ tone: 'lav', tag: 'Cambios sensibles', ico: 'alert', value: `${sensitive}`, sub: 'Precios, usuarios, configuración y respaldos' }, 4)}
      </div>
      <section class="panel reveal" style="--i:1">
        <div class="panel-head"><h2>Registro de actividad</h2><span class="hint">${logs.length} evento${logs.length === 1 ? '' : 's'}</span></div>
        ${logs.length ? `<div class="table-wrap table-wrap--scroll"><table class="data data-audit">
          <thead><tr><th>Fecha y hora</th><th>Actor</th><th>Acción</th><th>Entidad</th><th>Detalle</th></tr></thead>
          <tbody>${logs.map((l) => `<tr>
            <td class="nowrap muted">${esc(fmtDT(l.created_at))}</td>
            <td><strong>${esc(l.actor_username || '—')}</strong><span class="cell-sub">${l.actor_role ? esc(roleLabel(l.actor_role)) : 'Sin sesión'}</span></td>
            <td><span class="tag tag--${auditTone(l.action)}">${esc(auditLabel(l.action))}</span></td>
            <td class="nowrap muted">${esc(l.entity || '—')}${l.entity_id > 0 ? ` #${l.entity_id}` : ''}</td>
            <td class="audit-detail">${esc(l.detail || '—')}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : emptyState('Sin actividad registrada', 'Las acciones importantes del sistema aparecerán aquí.', 'clock')}
      </section>
    `);
  };

  /* ---------- assistant chat ---------- */
  function renderChat() {
    const c = state.chat;
    const chat = $('#chat'), log = $('#chatLog'), suggest = $('#chatSuggest'), input = $('#chatInput');
    if (!chat || !log || !suggest) return;
    const typing = c.busy ? '<div class="msg msg-bot msg-typing" role="status" aria-label="Gotita está escribiendo"><i></i><i></i><i></i></div>' : '';
    log.innerHTML = c.messages.map((m) => `<div class="msg msg-${m.role === 'user' ? 'user' : 'bot'}">${esc(m.text)}</div>`).join('') + typing;
    log.scrollTop = log.scrollHeight;
    suggest.innerHTML = c.busy ? '' : c.suggestions.map((s) => `<button class="chip" type="button" data-action="chat-suggest" data-text="${esc(s)}">${esc(s)}</button>`).join('');
    if (input) input.disabled = c.busy;
  }
  function toggleChat(force) {
    const c = state.chat;
    const open = typeof force === 'boolean' ? force : !c.open;
    c.open = open;
    const chat = $('#chat'), wrap = $('#mascotWrap'), btn = $('#mascotBtn');
    if (chat) chat.hidden = !open;
    if (wrap) wrap.classList.toggle('chat-open', open);
    if (btn) btn.setAttribute('aria-expanded', String(open));
    if (open) {
      if (!c.greeted) {
        c.greeted = true;
        c.messages.push({ role: 'bot', text: '¡Hola! Soy Gotita, la gota del grifo. Te cuento cómo van las ventas, la caja, los tanques o la cartera. ¿Qué revisamos?' });
      }
      renderChat();
      setTimeout(() => { const input = $('#chatInput'); if (input && !c.busy) { try { input.focus({ preventScroll: true }); } catch { /* noop */ } } }, 80);
    }
  }
  async function sendChat(rawText) {
    const c = state.chat;
    const text = String(rawText || '').trim();
    if (!text || c.busy) return;
    if (!c.open) toggleChat(true);
    c.messages.push({ role: 'user', text });
    if (c.messages.length > 60) c.messages.splice(0, c.messages.length - 60);
    c.busy = true;
    c.suggestions = [];
    const input = $('#chatInput');
    if (input) input.value = '';
    renderChat();
    const wrap = $('#mascotWrap');
    if (wrap) wrap.classList.add('is-thinking');
    try {
      const res = await api('/api/assistant', { method: 'POST', body: { message: text } });
      c.messages.push({ role: 'bot', text: res.reply || 'Listo.' });
      c.suggestions = Array.isArray(res.suggestions) ? res.suggestions.slice(0, 4) : [];
    } catch (err) {
      c.messages.push({ role: 'bot', text: `Uy, no pude responder: ${err.message || 'error inesperado'}. Intenta de nuevo.` });
      c.suggestions = ['Resumen de ventas de hoy', '¿Cómo están los tanques?', '¿Quién debe crédito?'];
    } finally {
      c.busy = false;
      if (wrap) wrap.classList.remove('is-thinking');
      renderChat();
      const inp = $('#chatInput');
      if (inp && c.open) { try { inp.focus({ preventScroll: true }); } catch { /* noop */ } }
    }
  }
  async function clickChatSuggestion(text) {
    const navMap = { 'ver tanques': 'tanques', 'ver clientes': 'clientes', 'ver turnos': 'turnos', 'ver productos': 'productos', 'ver reportes': 'reportes', 'ver ventas': 'ventas' };
    const dest = navMap[String(text || '').trim().toLowerCase()];
    if (dest) {
      toggleChat(false);
      go(dest);
      return;
    }
    await sendChat(text);
  }

  /* ---------- global events ---------- */
  function refocusSaleEl(id) {
    const el = document.getElementById(id);
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
      const n = typeof el.value === 'string' ? el.value.length : 0;
      if (typeof el.setSelectionRange === 'function') el.setSelectionRange(n, n);
    } catch { /* noop */ }
  }
  function setSaleValue(value) {
    const input = $('#saleValue');
    if (!input) return;
    input.value = value;
    updateSalePreview();
  }
  async function onClick(e) {
    const bd = e.target.closest('[data-backdrop]');
    if (bd && e.target === bd) { closeModal(); return; }
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    switch (action) {
      case 'toggle-chat': toggleChat(); break;
      case 'logout': doLogout(); break;
      case 'toggle-sound': toggleSound(); break;
      case 'print-ticket':
        try { window.print(); } catch { toast('No se pudo abrir la impresión', 'error'); }
        break;
      case 'export-csv': downloadReportCsv(); break;
      case 'backup-db': runBackup(); break;
      case 'shortcuts-modal': openShortcutsModal(); break;
      case 'reprint-sale': {
        const sale = findSale(el.dataset.id);
        if (!sale) { toast('No se encontró la venta para reimprimir', 'error'); break; }
        openTicketModal(sale, { reprint: true });
        break;
      }
      case 'change-password-modal': openChangePasswordModal(); break;
      case 'user-modal': openUserModal(Number(el.dataset.id || 0)); break;
      case 'user-password-modal': openUserPasswordModal(Number(el.dataset.id || 0)); break;
      case 'user-active-modal': openUserActiveModal(Number(el.dataset.id || 0)); break;
      case 'user-revoke-modal': openUserRevokeModal(Number(el.dataset.id || 0)); break;
      case 'sale-product': {
        const p = state.products.find((x) => x.id === Number(el.dataset.id));
        if (!p) break;
        state.sale.product_id = p.id;
        state.sale.qty_fresh = true;
        const pumps = stationPumps(p.id);
        state.sale.pump_id = pumps.length ? pumps[0].id : 0;
        if (state.role === 'operador') {
          paintVentas();
          refocusSaleEl('saleValue');
        }
        break;
      }
      case 'sale-step': {
        const delta = Number(el.dataset.delta || 0);
        const input = $('#saleValue');
        const cur = input ? parseQty(input.value) : NaN;
        const base = Number.isFinite(cur) ? cur : 0;
        const next = Math.min(MAX_MONEY_CENTS, Math.max(100, base + delta * 100));
        state.sale.qty_fresh = false;
        setSaleValue(String(next / 100));
        refocusSaleEl('saleValue');
        break;
      }
      case 'keypad': {
        const input = $('#saleValue');
        if (!input) break;
        const key = el.dataset.key || '';
        let v = input.value;
        if (key === 'clear') { v = ''; state.sale.qty_fresh = false; }
        else if (key === 'del') { v = v.slice(0, -1); state.sale.qty_fresh = false; }
        else if (/^[0-9]$/.test(key)) {
          v = (state.sale.qty_fresh || v === '0' || v === '') ? key : v + key;
          state.sale.qty_fresh = false;
        }
        setSaleValue(FILTERS.decimal(v));
        refocusSaleEl('saleValue');
        break;
      }
      case 'toggle-menu': {
        const sb = $('#sidebar');
        if (sb && sb.classList.contains('open')) closeSidebar(); else openSidebar();
        break;
      }
      case 'go': go(el.dataset.route); break;
      case 'reload': renderRoute(); break;
      case 'close-modal': closeModal(); break;
      case 'open-shift-modal': openShiftModal(); break;
      case 'close-shift-modal': openCloseShiftModal(); break;
      case 'refill-modal': openRefillModal(Number(el.dataset.id || 0)); break;
      case 'price-modal': openPriceModal(Number(el.dataset.id || 0)); break;
      case 'customer-modal': openCustomerModal(); break;
      case 'pay-modal': openPayModal(Number(el.dataset.id || 0)); break;
      case 'pay-full': {
        const c = state.customers.find((x) => x.id === Number(el.dataset.id));
        const input = $('#payAmount');
        if (c && input) { input.value = (c.balance_cents / 100).toFixed(2); updatePayPreview(); }
        break;
      }
      case 'pay-half': {
        const c = state.customers.find((x) => x.id === Number(el.dataset.id));
        const input = $('#payAmount');
        if (c && input) { input.value = (Math.max(1, Math.floor(c.balance_cents / 2)) / 100).toFixed(2); updatePayPreview(); }
        break;
      }
      case 'sale-qty': {
        const input = $('#saleValue');
        if (input) {
          input.value = el.dataset.val || '';
          state.sale.qty_fresh = true;
          updateSalePreview();
          refocusSaleEl('saleValue');
        }
        break;
      }
      case 'cash-exact': {
        const input = $('#saleCash');
        if (input) { input.value = ''; updateSalePreview(); refocusSaleEl('saleValue'); }
        break;
      }
      case 'cash-val': {
        const input = $('#saleCash');
        if (input) { input.value = el.dataset.val || ''; updateSalePreview(); refocusSaleEl('saleValue'); }
        break;
      }
      case 'chat-suggest': clickChatSuggestion(el.dataset.text || ''); break;
      default: break;
    }
  }

  function onChange(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t instanceof HTMLInputElement) applyFilter(t);
    if (t instanceof HTMLInputElement && t.name === 'sale_mode') {
      applySaleMode(t.value);
      return;
    }
    if (t.id === 'stationSelect' && t instanceof HTMLSelectElement) {
      state.station = t.value;
      saveStation(state.station);
      const product = state.products.find((p) => p.id === state.sale.product_id) || state.products[0];
      if (product) {
        const ps = stationPumps(product.id);
        state.sale.pump_id = ps.length ? ps[0].id : 0;
      }
      paintVentas();
      refocusSaleEl('saleValue');
      return;
    }
    if (t.id === 'saleProduct') {
      const product = state.products.find((p) => p.id === Number(t.value));
      if (!product) return;
      state.sale.product_id = product.id;
      state.sale.quantity = defaultQtyFor(product);
      state.sale.amount = defaultAmountFor();
      state.sale.qty_fresh = true;
      state.sale.pump_id = isFuel(product) ? ((salePumpsFor(product.id)[0] || {}).id || 0) : 0;
      if (!isFuel(product)) state.sale.pump_id = 0;
      const wrap = $('#saleFormWrap');
      if (wrap) wrap.innerHTML = saleFormHTML();
      updateSalePreview();
      refocusSaleEl('saleValue');
      return;
    }
    if (t.id === 'salePlate' && t instanceof HTMLInputElement) t.value = t.value.toUpperCase();
    if (t.closest('#saleForm')) { updateSalePreview(); return; }
    if (t.closest('#refillForm')) { updateRefillPreview(); return; }
    if (t.closest('#priceForm')) { updatePricePreview(); return; }
    if (t.closest('#payForm')) { updatePayPreview(); return; }
    if (t.closest('#customerForm')) { updateCustomerPreview(); return; }
    if (t.closest('#openShiftForm')) { updateOpenShiftPreview(); return; }
    if (t.closest('#closeShiftForm')) { onCloseShiftInput(t); return; }
    if (t.closest('#settingsForm')) { updateSettingsPreview(); return; }
  }

  function onInput(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.tagName === 'SELECT') return;
    if (t instanceof HTMLInputElement && t.name === 'sale_mode') { applySaleMode(t.value); return; }
    if (t instanceof HTMLInputElement) applyFilter(t);
    if (t.id === 'chatInput') return;
    if (t.id === 'saleValue') state.sale.qty_fresh = false;
    if (t.closest('#saleForm')) { updateSalePreview(); return; }
    if (t.closest('#refillForm')) { updateRefillPreview(); return; }
    if (t.closest('#priceForm')) { updatePricePreview(); return; }
    if (t.closest('#payForm')) { updatePayPreview(); return; }
    if (t.closest('#customerForm')) { updateCustomerPreview(); return; }
    if (t.closest('#openShiftForm')) { updateOpenShiftPreview(); return; }
    if (t.closest('#closeShiftForm')) { onCloseShiftInput(t); return; }
    if (t.closest('#settingsForm')) { updateSettingsPreview(); return; }
  }

  async function onSubmit(e) {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    const kind = form.dataset.form;
    if (!kind) return;
    e.preventDefault();
    if (kind === 'assistant') {
      const input = $('#chatInput');
      if (input) await sendChat(input.value);
      return;
    }
    if (kind === 'login') {
      await submitLogin(form);
      return;
    }
    try {
      if (kind === 'sale') await submitSale(form);
      else if (kind === 'refill') await submitRefill(form);
      else if (kind === 'price') await submitPrice(form);
      else if (kind === 'open-shift') await submitOpenShift(form);
      else if (kind === 'close-shift') await submitCloseShift(form);
      else if (kind === 'close-shift-confirm') await submitCloseShiftConfirm(form);
      else if (kind === 'user') await submitUser(form);
      else if (kind === 'user-password') await submitUserPassword(form);
      else if (kind === 'user-active') await submitUserActive(form);
      else if (kind === 'user-revoke') await submitUserRevoke(form);
      else if (kind === 'change-password') await submitChangePassword(form);
      else if (kind === 'settings') await submitSettings(form);
      else if (kind === 'customer') await submitCustomer(form);
      else if (kind === 'pay') await submitPay(form);
    } catch (err) {
      toast(err.message || 'Revisa los datos ingresados', 'error');
      if (kind === 'customer') updateCustomerPreview();
    }
  }

  function trapTab(e) {
    const modal = $('.modal');
    if (!modal) return;
    const items = $$('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href]', modal)
      .filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0]; const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function onKeydown(e) {
    if (e.key === 'Escape') {
      if ($('#modal-root') && $('#modal-root').children.length) { closeModal(); return; }
      if (state.chat.open) { toggleChat(false); const btn = $('#mascotBtn'); if (btn) btn.focus(); return; }
      closeSidebar();
      return;
    }
    if (e.key === 'Tab') { trapTab(e); return; }
    const modalOpen = !!($('#modal-root') && $('#modal-root').children.length);
    if (modalOpen || !state.user || state.route !== 'ventas' || document.body.classList.contains('is-locked')) return;
    const key = e.key;
    if (key === 'F1') {
      e.preventDefault();
      openShortcutsModal();
      return;
    }
    const form = $('#saleForm');
    if (!form) return;
    if (key === 'F2') {
      e.preventDefault();
      refocusSaleEl('saleValue');
      return;
    }
    if (key === 'F3') {
      const cashField = $('#saleCashField');
      if (cashField && !cashField.hidden) {
        e.preventDefault();
        refocusSaleEl('saleCash');
      }
      return;
    }
    if (key === 'F4') {
      const methodEl = form.querySelector('input[name="payment_method"]:checked');
      const current = methodEl ? methodEl.value : state.sale.payment_method;
      const next = current === 'efectivo' ? 'tarjeta' : 'efectivo';
      const radio = form.querySelector(`input[name="payment_method"][value="${next}"]`);
      if (!radio) return;
      e.preventDefault();
      radio.checked = true;
      state.sale.payment_method = next;
      updateSalePreview();
      return;
    }
    if (key === 'F6') {
      const next = state.sale.mode === 'volumen' ? 'monto' : 'volumen';
      const radio = form.querySelector(`input[name="sale_mode"][value="${next}"]`);
      if (!radio) return;
      e.preventDefault();
      radio.checked = true;
      applySaleMode(next);
      return;
    }
    if (key === 'F9' || ((e.ctrlKey || e.metaKey) && key === 'Enter')) {
      e.preventDefault();
      const submit = $('#saleSubmit', form);
      if (submit && !submit.disabled) {
        try { form.requestSubmit(); } catch { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }
      }
    }
  }

  async function init() {
    updateClock();
    setInterval(updateClock, 1000);
    applyRole();
    window.addEventListener('hashchange', renderRoute);
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onInput);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('keydown', onKeydown);
    const scrim = $('#scrim');
    if (scrim) scrim.addEventListener('click', closeSidebar);
    const token = getToken();
    if (!token) { showLogin(); return; }
    try {
      const me = await api('/api/auth/me', { retry: false });
      await enterApp(me);
    } catch (err) {
      if (err && err.status === 401) showLogin('Tu sesión expiró. Ingresa de nuevo.');
      else showLogin(err && err.message ? err.message : 'No se pudo conectar con el servidor local');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
