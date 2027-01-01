# Changelog

Todos los cambios relevantes de El Grifo ERP se registran en este archivo. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa versionado semántico.

## [0.2.0] - 2026-01-01

### Agregado

- Autenticación real en el servidor con usuarios, sesiones bearer de 12 h y roles `admin` / `operador`; contraseñas con Argon2id y tokens guardados solo como hash SHA-256.
- Límite de intentos de login: 5 fallos en 15 minutos bloquean el usuario 15 minutos (`429 too_many_requests`). Limpieza de sesiones vencidas y de usuarios inactivos al iniciar sesión, arrancar y recibir tokens inválidos.
- Gestión de usuarios para administradores en `#usuarios`: crear cuentas, editar nombre y rol, restablecer contraseña, revocar sesiones y desactivar o reactivar usuarios. Protección contra auto-desactivación y contra dejar el sistema sin administrador activo.
- Cambio de contraseña propia para todos los usuarios desde la tarjeta de usuario; mantiene la sesión actual y revoca las demás.
- Configuración del grifo en `#configuracion` (nombre, RUC opcional y dirección opcional) con vista previa del ticket. Los datos se reflejan en menú, cabecera y tickets.
- Tickets con número correlativo (`B001-000001`, …), migración y relleno de ventas antiguas con índice único `idx_sales_ticket`, y reimpresión desde el historial de ventas.
- Auditoría append-only (`audit_log`) y pantalla `#auditoria` (admin) con los últimos 100 eventos: turnos, precios, respaldos, configuración, usuarios, contraseñas, logins exitosos/fallidos/bloqueados y logout.
- Operación de caja: bloqueo del formulario de venta cuando no hay turno abierto, confirmación adicional en el cierre con diferencia de S/ 50.00 o más (`confirm_large_difference`), y aviso previo en el modal de cierre.
- POS: atajos de teclado (`F1` ayuda, `F2` valor, `F3` efectivo, `F4` alternar pago, `F6` alternar modalidad, `F9`/`Ctrl+Enter` registrar, `Esc` cerrar) y barra de ayuda visible.
- Indicador de actividad en la cabecera con el último ticket vendido o la última acción relevante.
- Pantalla de login con credenciales demo visibles y bloque destacado en el README.
- Endpoints nuevos: `/api/auth/change-password`, `/api/users` (POST), `/api/users/update`, `/api/users/password`, `/api/users/active`, `/api/users/revoke-sessions`, `/api/settings` (GET/POST) y `/api/audit`.
- Esquema SQLite versión 4 con tablas `audit_log`, `settings` y `login_attempts`, y migraciones aditivas sin borrar datos.

### Cambiado

- `GET /api/users` devuelve todos los usuarios, incluidos los inactivos, con `active` y `created_at`.
- Los cierres de turno guardan el desglose de efectivo y registran la diferencia en auditoría; las ventas nuevas guardan número de ticket.
- El panel y las vistas administrativas incorporan estilos y estados para usuarios, configuración, auditoría, atajos y actividad reciente.
- Documentación actualizada: autenticación, operación, API, validaciones, datos demo y capturas.

### Seguridad

- Bloqueo temporal de login por usuario y auditoría de intentos fallidos.
- Revocación inmediata de sesiones al desactivar un usuario, restablecer su contraseña o revocarla manualmente.
- Validación estricta de nombres de usuario, contraseñas, roles, RUC y configuración del grifo en frontend y backend.

### Diferido

- Integración con Gemini: Gotita sigue respondiendo en modo demo local (`assistant_demo`). El gancho para `GEMINI_API_KEY` queda documentado en `assistant.blood` y en el README.
- Capturas de las pantallas nuevas de administración y del rediseño de atajos/indicadores: se actualizarán en una pasada de QA visual posterior.
