# El Grifo · ERP en Blood

MVP local de un ERP para grifo peruano. Toda la lógica de negocio, SQLite, la API HTTP, la autenticación y el servidor de archivos están escritos en [Blood](https://blood-lang.org). El navegador solo recibe HTML, CSS y JavaScript estáticos servidos por el mismo binario.

![Punto de venta de El Grifo](docs/screenshots/pos-operador.png)

## Cómo correr

Requisitos: Blood v0.0.22 instalado (`~/.blood/bin/blood`). Dependencias ya fijadas en `package.lock` (`sql.sqlite`, `http`).

```bash
git clone https://github.com/JDiazD33/BLOODERP.git
cd BLOODERP
export PATH="$HOME/.blood/bin:$PATH"
blood run
```

Abre <http://127.0.0.1:8080> e inicia sesión con uno de los usuarios demo. La primera ejecución crea `grifo.db`, carga la base demo, crea los usuarios iniciales si aún no existen, crea `backups/` y guarda un respaldo inicial. En la consola se imprimen los usuarios demo cuando se crean por primera vez.

> **Usuarios demo:** `admin` / `admin123` (administrador) y `ana` o `luis` / `operador123` (operador). La pantalla de login también los muestra. Cámbialos desde **Usuarios** o **Cambiar mi contraseña** antes de usar datos reales.

Consulta [`CHANGELOG.md`](CHANGELOG.md) para los cambios de la versión 0.2.0.

Para reiniciar los datos demo, detén el servidor y borra `grifo.db` y `backups/`. Si ya tienes un `grifo.db` anterior con productos de tienda, no hace falta borrarlo: todo el backend filtra solo combustibles (`category = 'combustible'`), así que esos registros quedan ocultos y las ventas nuevas solo aceptan combustibles. Al arrancar con una base existente, el backend aplica migraciones aditivas: agrega columnas nuevas a `sales` (`sale_mode`, `cash_received_cents`, `change_cents`, `ticket_number`), `pumps` (`station`), `shifts` (`user_id`, `cash_breakdown`) y `users` (`active`, `created_at`); crea las tablas `users`, `sessions`, `schema_meta`, `audit_log`, `settings` y `login_attempts` con sus índices; completa los surtidores faltantes de las estaciones 2 y 3; rellena el ticket correlativo de las ventas antiguas (`B001-000001`, `B001-000002`, …) con su índice único `idx_sales_ticket`; y registra `schema_version = 4` sin borrar datos.

### Configuración por entorno

| Variable | Default | Uso |
| --- | --- | --- |
| `PORT` | `8080` | Puerto HTTP. Si es inválido, usa `8080`. |
| `HOST` | `127.0.0.1` | Dirección IPv4 de escucha. Si es inválida, usa `127.0.0.1`. |
| `DB_PATH` | `grifo.db` | Ruta del archivo SQLite. |

```bash
PORT=8090 HOST=127.0.0.1 DB_PATH=datos/grifo.db blood run
```

## Acceso, sesiones y perfiles

La autenticación es real y vive en el servidor:

- El login (`POST /api/auth/login`) valida usuario y contraseña contra la tabla `users`. Las contraseñas se guardan con Argon2id (19 MiB, 2 iteraciones, sal aleatoria de 16 bytes) y nunca en texto plano.
- Cada sesión emite un token aleatorio de 32 bytes. En SQLite solo se guarda su hash SHA-256 (`sessions.token_hash`), con vencimiento a 12 horas. `POST /api/auth/logout` invalida la sesión en el servidor.
- El navegador guarda el token en `localStorage` (`grifo_token`) y lo envía como `Authorization: Bearer <token>`. Si el servidor responde `401`, la sesión local se limpia y vuelve la pantalla de login.
- **Límite de intentos:** 5 fallos de login en 15 minutos bloquean ese usuario por 15 minutos. Mientras está bloqueado, `POST /api/auth/login` responde `429` con `too_many_requests` y el mensaje `Demasiados intentos fallidos. Intenta de nuevo en 15 minutos.`. Un login correcto limpia el contador. El bloqueo es por usuario y también cuenta intentos contra usuarios inexistentes.
- **Limpieza de sesiones:** al iniciar sesión, al arrancar el servidor y cuando llega un token inválido se borran las sesiones vencidas y las de usuarios inactivos.
- Los permisos se verifican en el backend por rol en cada ruta. El enrutador del frontend además oculta y rechaza rutas fuera del perfil, pero eso es solo comodidad visual: la autorización real es del servidor.
- **Gestión de usuarios (admin, sección `#usuarios`):** crear cuentas, editar nombre y rol, restablecer contraseña, revocar sesiones y desactivar o reactivar usuarios. Desactivar (`active = 0`) bloquea el login y cierra las sesiones al instante; no se puede desactivar la propia cuenta ni al último administrador activo, ni quitar el rol `admin` al último administrador activo. Restablecer una contraseña revoca todas las sesiones de ese usuario.
- **Mi contraseña:** cualquier usuario puede cambiar su propia contraseña desde el ícono de llave en la tarjeta de usuario. Se exige la contraseña actual; la sesión actual se mantiene y las demás sesiones del usuario se cierran.

Usuarios demo (se crean solo si la tabla `users` está vacía):

| Usuario | Contraseña | Nombre | Rol |
| --- | --- | --- | --- |
| `admin` | `admin123` | Administrador | `admin` |
| `ana` | `operador123` | Ana Torres | `operador` |
| `luis` | `operador123` | Luis Paredes | `operador` |

Cámbialos o desactívalos antes de usar el sistema con datos reales. La pantalla de login muestra estas credenciales demo como ayuda local.

- **Operador**: despacho rápido en `#ventas`. Elige el combustible en tarjetas grandes, alterna entre **Monto en S/** (precio fijo, lo más común en Perú) y **Volumen**, ajusta con chips, botones +/− o teclado numérico, elige entre **Efectivo** o **Tarjeta** y registra con Enter. En efectivo anota cuánto dio el cliente y ve el vuelto al instante. El despacho del operador no pide cliente ni placa, y las etiquetas del valor, chips y vista previa cambian según el tipo de venta (soles o galones/m³). Al abrir turno, el servidor fuerza el nombre del operador autenticado. También puede ver tanques, registrar descargas, abrir/cerrar la caja desde el aviso de turno y cambiar su propia contraseña. Si no hay turno abierto, el formulario de venta se reemplaza por un aviso de **caja cerrada** con acceso a abrir turno. No tiene acceso al historial de turnos, clientes, reportes, precios, respaldos ni a las pantallas de usuarios, configuración o auditoría (solo lee `GET /api/settings` para la cabecera del ticket).
- **Administrador**: acceso completo a panel, ventas, tanques, combustibles y precios, turnos y caja, clientes, reportes, usuarios, configuración del grifo y auditoría. Su formulario de venta conserva los cinco medios de pago (Tarjeta, Efectivo, Yape, Plin, Crédito), cliente y placa opcionales. Puede abrir turno a nombre de cualquier operador, exportar el reporte CSV, crear respaldos y gestionar cuentas.

La **estación de trabajo** del operador (isla/zona dentro del grifo) se detecta automáticamente: usa `?estacion=2` (o `?estacion=Estación%202`) si viene en el enlace, si no la última guardada en `localStorage` (`grifo_station`) y, si no hay, la Estación 1. El chip **Estación** del encabezado permite cambiarla y queda guardado en ese equipo. El surtidor del combustible se asigna solo según la estación activa (y se puede cambiar en el selector).

La barra lateral muestra una tarjeta con el usuario autenticado y un botón para cerrar sesión. El antiguo conmutador de perfil en `localStorage` (`grifo_role`) ya no se usa.

## Qué incluye

- **Login y sesión**: pantalla de acceso con credenciales demo visibles, sesión persistente de 12 h, tarjeta de usuario con rol, cambio de contraseña propia, cierre de sesión, manejo automático de sesiones vencidas, límite de 5 intentos fallidos por 15 minutos y limpieza de sesiones vencidas o de usuarios inactivos.
- **Despacho rápido (Operador)**: tarjetas de combustible con precio y nivel, venta por monto en soles o por volumen, teclado numérico, solo Efectivo y Tarjeta como medios de pago, sin cliente ni placa, surtidor según la estación detectada, efectivo recibido con vuelto automático y vista previa que muestra el total en soles (modalidad monto) o el volumen junto al **total a pagar** destacado en soles (modalidad volumen), con el otro valor como dato secundario. Si no hay turno abierto, el formulario se bloquea y solo permite abrir caja. Al registrar la venta se abre un **ticket imprimible** con número correlativo (`B001-000001`), datos del negocio configurados y los datos de la operación; el botón **Imprimir ticket** usa la impresión del navegador y una hoja de estilos propia. El historial de ventas permite **reimprimir** cualquier ticket sin animación ni sonido de venta nueva. El sonido de venta se puede activar o desactivar desde la barra lateral.
- **Atajos del POS**: `F1` muestra la ayuda de atajos, `F2` enfoca monto/volumen, `F3` enfoca el efectivo recibido (si el pago es en efectivo), `F4` alterna Efectivo/Tarjeta, `F6` alterna Monto/Volumen, `F9` (o `Ctrl+Enter`) registra la venta y `Esc` cierra ventanas, chat o menú. La ayuda está disponible con el botón **Atajos (F1)** y en la barra de atajos sobre el formulario.
- **Avisos operativos**: aviso de **turno abierto hace más de 8 horas** (con acceso directo a cerrar caja) y aviso de **nivel bajo** para combustibles en o bajo su stock mínimo, visible en el punto de venta. La cabecera muestra el **último ticket vendido** o la última acción relevante (cierre de turno, respaldo, configuración, etc.).
- **Usuarios y accesos**: pantalla `#usuarios` solo para administradores con creación, edición de nombre y rol, restablecimiento de contraseña, revocación de sesiones y activación/desactivación de cuentas.
- **Configuración del grifo**: pantalla `#configuracion` para nombre del negocio, RUC opcional y dirección opcional, con vista previa de la cabecera del ticket. Los cambios se reflejan al instante en el menú, la cabecera y los tickets nuevos.
- **Auditoría**: pantalla `#auditoria` solo para administradores con los últimos 100 eventos: apertura y cierre de turno (incluida la diferencia de caja), cambios de precio, respaldos, configuración, gestión de usuarios, cambios de contraseña, login exitoso, login fallido/bloqueado y logout.
- **Panel**: ventas del día, caja del turno (fondo, efectivo ventas, efectivo recibido, vuelto entregado, caja esperada), crédito por cobrar, volumen despachado, alertas de stock, evolución de 7 días, últimas ventas y mix de medios de pago. Incluye botón **Respaldar** para administradores.
- **Ventas**: solo combustibles. Dos modalidades: por volumen (galón/m³) o por monto fijo en soles; el sistema calcula la cantidad equivalente y valida stock. En efectivo se registra el efectivo recibido (`cash_received_cents`) y el vuelto (`change_cents`); vacío equivale a pago exacto. El backend acepta Tarjeta, Efectivo, Yape, Plin o Crédito; el perfil administrador los muestra todos con cliente y placa, mientras el operador solo ve Efectivo y Tarjeta y su vista ni siquiera consulta la cartera de clientes.
- **Tanques y aforo**: nivel, capacidad y mínimo por tanque; descarga de carrotanque con control de capacidad, costo y proveedor.
- **Combustibles y precios**: catálogo de solo combustibles con stock y cambio de precio con vista previa.
- **Turnos y caja**: apertura con operador y fondo inicial, cierre con efectivo contado, caja esperada y faltante/sobrante; historial de turnos. El cierre incluye un **desglose opcional de billetes y monedas** que suma el efectivo contado y se guarda como JSON en `cash_breakdown`; el historial muestra el desglose bajo el monto contado. Si la diferencia (faltante o sobrante) es de **S/ 50.00 o más**, el backend responde `409` y el frontend pide una **confirmación adicional** antes de reenviar el cierre con `confirm_large_difference = 1`; el aviso previo aparece en el propio modal de cierre. La caja esperada es fondo inicial + ventas en efectivo (neto); el efectivo recibido y el vuelto entregado quedan registrados por venta para auditoría.
- **Clientes y cartera**: líneas de crédito, saldo por cobrar, registro de pagos y alertas de límite.
- **Reportes**: últimos 7 días (corte 00:00 hora Perú) por producto, medio de pago, día y descargas recientes. El botón **Exportar CSV** descarga el reporte autenticado con secciones `resumen`, `por_producto`, `por_medio_pago`, `por_dia` y `descargas`.
- **Respaldos**: copia consistente de SQLite con `VACUUM INTO` en `backups/grifo-AAAAMMDD-HHMMSS-xxxx.db`, al arrancar y bajo demanda desde el panel.
- **Gotita**: gota asistente en modo demo que responde con datos reales de SQLite (tanques, caja, cartera, precios, resumen).

## Galería de capturas

Capturas reales de la interfaz en 800×600 CSS (1600×1200 px) con los datos demo. Están en [`docs/screenshots/`](docs/screenshots/). Las capturas de las pantallas nuevas de administración (`usuarios`, `configuracion`, `auditoria`) y del rediseño de atajos/indicadores se actualizan en la próxima pasada de QA visual.

### Acceso y despacho (operador)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/login.png" alt="Login de El Grifo" width="100%"><br><sub><b>Login y sesión</b> — acceso por usuario, credenciales demo y sesión bearer de 12 h.</sub></td>
    <td width="50%"><img src="docs/screenshots/pos-operador.png" alt="Punto de venta del operador" width="100%"><br><sub><b>Despacho rápido</b> — estación detectada, turno abierto, avisos de turno largo y stock bajo.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/pos-combustibles.png" alt="Tarjetas de combustibles" width="100%"><br><sub><b>Combustibles</b> — precio, nivel y stock por producto; GLP marcado en nivel bajo.</sub></td>
    <td><img src="docs/screenshots/pos-venta.png" alt="Venta por monto" width="100%"><br><sub><b>Nueva venta</b> — modalidad monto o volumen, teclado numérico, chips y surtidor.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/pos-vuelto.png" alt="Efectivo recibido y vuelto" width="100%"><br><sub><b>Efectivo y vuelto</b> — solo Efectivo/Tarjeta para operador, efectivo recibido y vuelto automático.</sub></td>
    <td><img src="docs/screenshots/ticket.png" alt="Ticket imprimible" width="100%"><br><sub><b>Ticket imprimible</b> — comprobante con producto, surtidor, estación, operador, pago, efectivo y vuelto.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/cierre-caja.png" alt="Cierre de caja con desglose" width="100%"><br><sub><b>Cierre de caja</b> — desglose de billetes y monedas, diferencia y confirmación.</sub></td>
    <td><img src="docs/screenshots/gotita.png" alt="Asistente Gotita" width="100%"><br><sub><b>Gotita</b> — asistente demo local que responde con datos reales del grifo.</sub></td>
  </tr>
</table>

### Administración

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/menu-admin.png" alt="Menú de administración" width="100%"><br><sub><b>Navegación admin</b> — tarjeta del usuario autenticado, secciones por rol y estado del turno.</sub></td>
    <td width="50%"><img src="docs/screenshots/panel.png" alt="Panel de administración" width="100%"><br><sub><b>Panel</b> — ventas del día, caja del turno, cartera, volumen y acceso a respaldo.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/panel-ventas.png" alt="Ventas de los últimos 7 días" width="100%"><br><sub><b>Panel en detalle</b> — ventas de los últimos 7 días y últimas ventas con medio de pago.</sub></td>
    <td><img src="docs/screenshots/ventas-admin.png" alt="Venta para administrador" width="100%"><br><sub><b>Venta admin</b> — cinco medios de pago (Yape, Plin y Crédito incluidos), cliente y placa.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/tanques.png" alt="Tanques y aforo" width="100%"><br><sub><b>Tanques y aforo</b> — nivel, capacidad, mínimo y descargas por tanque.</sub></td>
    <td><img src="docs/screenshots/productos.png" alt="Combustibles y precios" width="100%"><br><sub><b>Combustibles y precios</b> — catálogo de solo combustibles, stock y cambio de precio.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/turnos.png" alt="Turnos y caja" width="100%"><br><sub><b>Turnos y caja</b> — turno en curso, fondo, ventas en efectivo, efectivo recibido, vuelto y caja esperada.</sub></td>
    <td><img src="docs/screenshots/turnos-historial.png" alt="Historial de turnos con desglose" width="100%"><br><sub><b>Historial de turnos</b> — turnos cerrados con desglose de billetes bajo el monto contado.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/clientes.png" alt="Clientes y cartera" width="100%"><br><sub><b>Clientes y cartera</b> — cartera por cobrar, línea otorgada, crédito disponible y uso.</sub></td>
    <td><img src="docs/screenshots/clientes-cartera.png" alt="Cartera de clientes" width="100%"><br><sub><b>Cartera de clientes</b> — deuda, límite, disponible y registro de pagos por cliente.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/reportes.png" alt="Reportes del grifo" width="100%"><br><sub><b>Reportes</b> — KPIs de 7 días, exportación CSV y acceso a Gotita.</sub></td>
    <td><img src="docs/screenshots/reportes-detalle.png" alt="Reportes por producto y medio de pago" width="100%"><br><sub><b>Reportes en detalle</b> — participación por producto y medios de pago.</sub></td>
  </tr>
</table>

## Respaldos, salud y registros

- Al arrancar, el servidor crea `backups/` si no existe y guarda un respaldo inicial. El botón **Respaldar** del panel (solo admin) llama a `POST /api/admin/backup` y devuelve la ruta del archivo creado. Cada respaldo queda registrado en auditoría (`backup.create`).
- `backups/` está en `.gitignore`: los respaldos contienen copia completa de la base (incluidos usuarios y sesiones) y no deben subirse al repositorio.
- **Auditoría (`audit_log`)**: tabla append-only con fecha, actor (`actor_id`, `actor_username`, `actor_role`), acción, entidad y detalle. Acciones registradas: `shift.open`, `shift.close`, `product.price`, `auth.login`, `auth.login_failed`, `auth.logout`, `auth.password_change`, `backup.create`, `settings.update`, `user.create`, `user.update`, `user.password_reset`, `user.active`, `user.revoke_sessions`. El respaldo inicial de arranque se registra con actor `sistema`.
- `GET /api/health` es público y devuelve `{ "ok": true, "service": "El Grifo ERP", "version": "0.2.0", "schema_version": 4, "assistant": "demo", "auth": "bearer" }`.
- El servidor escribe eventos en stderr con prefijos `[grifo][auth]`, `[grifo][venta]`, `[grifo][turno]`, `[grifo][respaldo]` y `[grifo][error]`. Los errores de base de datos se registran con su detalle y al cliente solo se le devuelve un mensaje genérico.
- El cliente reintenta una vez las lecturas `GET` si falla la red y muestra un mensaje claro cuando no puede conectar con el servidor local. Los `POST` no se reintentan.

## Filtros y validaciones

El frontend filtra mientras escribes y muestra errores en línea; el backend vuelve a validar todo.

- **Placa**: se convierte a mayúsculas y se enmascara a `ABC-123` (3 alfanuméricos, guion, 3 alfanuméricos). Opcional en venta y cliente; si se escribe, debe estar completa.
- **Documento**: solo dígitos, 8 (DNI) u 11 (RUC).
- **Montos y cantidades**: solo dígitos con un separador decimal y hasta 2 decimales; máximos del backend (S/ 100,000.00 en precio/venta/descarga; S/ 1,000,000.00 en caja, crédito, efectivo recibido y pagos). En venta por monto, el efectivo recibido debe ser mayor o igual al total; si no alcanza, se muestra cuánto falta y no se envía.
- **Desglose de caja**: cantidades enteras de hasta 4 dígitos por denominación; el frontend suma el contado y exige que coincida con el efectivo declarado si se llenó el desglose. El backend valida que `cash_breakdown` esté vacío o sea un objeto JSON entre `{` y `}` de hasta 900 caracteres.
- **Nombres**: razón social, cliente y operador exigen entre 3 y 80/60 caracteres con al menos una letra; proveedor/guía exige mínimo 3 caracteres con letra; nombre completo de usuario exige entre 3 y 60 con al menos una letra.
- **Usuarios y contraseñas**: usuario de 3 a 24 caracteres, empieza con letra minúscula y sigue con minúsculas, números, `.`, `_` o `-`; contraseña de 8 a 128 caracteres; rol solo `admin` u `operador`.
- **Configuración del grifo**: nombre de 2 a 60 caracteres con al menos una letra; RUC vacío o exactamente 11 dígitos; dirección de hasta 120 caracteres.
- **Cierre de caja con diferencia grande**: si `|contado − esperado| >= 5000` céntimos (S/ 50.00), se exige `confirm_large_difference = 1`; sin confirmación el backend rechaza con `409 conflict`.
- **Login**: usuario hasta 40 caracteres y contraseña hasta 128; el usuario se normaliza a minúsculas y los espacios exteriores se recortan. Tras 5 fallos en 15 minutos, el usuario queda bloqueado 15 minutos (`429 too_many_requests`).
- **Chat**: sin caracteres de control y máximo 300 caracteres.

## Datos demo

- Usuarios: `admin` (Administrador), `ana` (Ana Torres, operador) y `luis` (Luis Paredes, operador).
- Operador con turno abierto: **Ana Torres**, fondo inicial S/ 250.00.
- 15 surtidores (mangueras) repartidos en 3 estaciones: 5 por estación (Gasohol 90, Gasohol 95, Diésel B5 S-50, GLP y GNV). Las ventas históricas usan los surtidores de la Estación 1.
- 5 combustibles: Gasohol 90 (S/ 22.30), Gasohol 95 (S/ 23.90), Diésel B5 S-50 (S/ 26.10), GLP (S/ 7.90) y GNV (S/ 2.90).
- 4 clientes con línea de crédito y deuda inicial; ventas y descargas históricas de 7 días.
- Configuración inicial: nombre `El Grifo`, RUC y dirección vacíos. Las ventas históricas reciben tickets correlativos `B001-000001` en adelante durante la migración.
- Auditoría inicial: los eventos demo no se inventan; el primer evento real es el respaldo inicial de arranque (`sistema`) y los inicios de sesión de los usuarios.

## Pruebas y verificación

```bash
blood check
blood test
blood lint
```

`store_tests.blood` cubre con SQLite en memoria: carga demo solo de combustibles, 15 surtidores en 3 estaciones, migración de una base existente (columna `station`, surtidores extra y relleno de ticket correlativo en ventas antiguas), ventas al contado y crédito, venta por monto fijo con volumen equivalente y vuelto en efectivo (incluye efectivo insuficiente, monto cero, stock insuficiente, efectivo enviado con tarjeta y modalidad inválida), totales de caja del turno (efectivo recibido y vuelto), límites y pagos, stock/surtidor inválidos, descargas y capacidad, apertura/cierre de turno, ticket correlativo y su índice único, configuración del grifo, auditoría, cierre con diferencia grande que exige confirmación, precios, reportes, respuestas del asistente y validaciones de placa, documento, operador, proveedor y rechazo de productos no combustibles. `auth_tests.blood` cubre login, sesión, logout, usuarios demo, matriz de permisos por rol, migración de turnos antiguos (`user_id`, `cash_breakdown`), validación del desglose, exportación CSV, detección de turno largo (`shift_long`), creación/edición/desactivación de usuarios, restablecimiento de contraseña, cambio de contraseña propia, revocación de sesiones, límite de intentos fallidos con bloqueo, auditoría de login y limpieza de sesiones vencidas. `probe_tests.blood` valida sondeos base de SQLite y los valores por defecto de JSON en `NewSale`.

## API HTTP

Todas las rutas devuelven JSON; los errores usan `{ "code": ..., "message": ... }` (por ejemplo `bad_request`, `unauthorized`, `forbidden`, `not_found`, `conflict`, `too_many_requests`). Salvo `GET /api/health` y `POST /api/auth/login`, todas las rutas exigen `Authorization: Bearer <token>`. Las rutas marcadas **(admin)** rechazan operadores con `403`; las marcadas **(operador/admin)** aceptan ambos roles.

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/health` | Estado público: `version`, `schema_version`, `assistant`, `auth` |
| POST | `/api/auth/login` | Iniciar sesión `{ username, password }` → `{ token, expires_at, user }` (público; `429` si está bloqueado por intentos fallidos) |
| POST | `/api/auth/logout` | Cerrar la sesión actual |
| GET | `/api/auth/me` | Usuario autenticado `{ id, username, name, role, active, created_at }` |
| POST | `/api/auth/change-password` | **(operador/admin)** Cambiar contraseña propia `{ current_password, new_password }` → `{ ok }`; mantiene la sesión actual y revoca las demás |
| GET | `/api/dashboard` | Resumen operativo (incluye `shift_long` y `recent_sales` con `ticket_number`) |
| GET | `/api/products` | Catálogo con stock |
| POST | `/api/products/price` | **(admin)** Cambiar precio `{ product_id, price_cents }` |
| GET | `/api/pumps` | Surtidores con `station`, nombre y producto asociado |
| GET / POST | `/api/sales` | Listar / registrar venta (ver cuerpo abajo) |
| GET / POST | `/api/refills` | Listar / registrar descarga |
| GET | `/api/shifts` | **(admin)** Historial de turnos con `user_id` y `cash_breakdown` |
| POST | `/api/shifts/open` | Abrir turno `{ operator, opening_cash_cents }`; para operador el servidor fuerza `operator = user.name` |
| POST | `/api/shifts/close` | Cerrar turno `{ closing_cash_cents, cash_breakdown?, confirm_large_difference? }`; `409` si la diferencia es ≥ S/ 50.00 sin confirmar |
| GET / POST | `/api/customers` | **(admin)** Listar / crear cliente |
| POST | `/api/customers/pay` | **(admin)** Registrar pago `{ customer_id, amount_cents }` |
| GET | `/api/reports` | **(admin)** Reporte de 7 días |
| GET | `/api/reports/export.csv` | **(admin)** Reporte de 7 días en CSV |
| POST | `/api/assistant` | Preguntar a Gotita `{ message }` |
| POST | `/api/admin/backup` | **(admin)** Crear respaldo en `backups/` → `{ ok, file }` |
| GET | `/api/users` | **(admin)** Listar todos los usuarios `{ id, username, name, role, active, created_at }` |
| POST | `/api/users` | **(admin)** Crear usuario `{ username, name, role, password }` → `201` `UserView` |
| POST | `/api/users/update` | **(admin)** Editar nombre y rol `{ user_id, name, role }` → `UserView` |
| POST | `/api/users/password` | **(admin)** Restablecer contraseña `{ user_id, password }` → `{ ok }`; revoca las sesiones del usuario |
| POST | `/api/users/active` | **(admin)** Activar/desactivar `{ user_id, active }` → `UserView`; desactivar revoca sesiones; bloquea auto-desactivación y dejar sin admin activo |
| POST | `/api/users/revoke-sessions` | **(admin)** Revocar sesiones `{ user_id }` → `{ ok, revoked }` |
| GET | `/api/settings` | **(operador/admin)** Configuración del grifo `{ grifo_name, grifo_ruc, grifo_address }` |
| POST | `/api/settings` | **(admin)** Guardar configuración del grifo con el mismo cuerpo → `SettingsView` |
| GET | `/api/audit` | **(admin)** Últimos 100 eventos de auditoría `AuditView[]` |

Montos en céntimos de sol (`*_cents`); cantidades en centi-unidades (`*_centi`).

Cuerpo de `POST /api/sales`: `{ product_id, quantity_centi, payment_method, pump_id, customer_id, plate }` y opcionales `sale_mode` (`"volumen"` por defecto, o `"monto"`), `amount_cents` (monto fijo en soles cuando `sale_mode = "monto"`; el backend deriva `quantity_centi` y guarda `total_cents = amount_cents`) y `cash_received_cents` (solo efectivo; si es 0 se asume pago exacto). La respuesta `SaleView` incluye `sale_mode`, `cash_received_cents`, `change_cents` y `ticket_number` (`B001-000001`, `B001-000002`, …). El desglose de caja (`cash_breakdown`) es un string JSON opcional con conteos por denominación, por ejemplo `"{\"b100\":1}"`; el historial de turnos lo devuelve tal cual. `AuditView` es `{ id, created_at, actor_username, actor_role, action, entity, entity_id, detail }`.

## Asistente y Gemini (diferido)

El asistente vive en `assistant.blood` y hoy responde en modo demo local (`assistant_demo`), sin llamadas externas. La integración con Gemini está **deliberadamente diferida** para una etapa posterior: el punto de entrada `assistant_ask` deja documentado el gancho para leer `GEMINI_API_KEY` del entorno en el servidor, llamar a `generativelanguage.googleapis.com` con un modelo económico como `gemini-2.5-flash-lite` pasando el resumen de SQLite como contexto y caer a `assistant_demo` si falta la clave o falla la red.

Regla de seguridad: la clave nunca va en el navegador ni en `web/`. Solo el proceso Blood del servidor debe leerla.

## Estructura

- `main.blood`: servidor HTTP, rutas, autorización por rol, archivos estáticos y arranque configurable.
- `store.blood`: esquema SQLite, migraciones, carga demo y operaciones de negocio, incluidas configuración, auditoría, tickets y cierre con confirmación.
- `auth.blood`: hash Argon2id, usuarios, sesiones, límite de intentos, limpieza de sesiones, gestión de cuentas y autenticación por token.
- `ops.blood`: respaldos `VACUUM INTO`, versión de esquema y exportación CSV.
- `models.blood`: structs, JSON, errores de aplicación y constantes de versión.
- `assistant.blood`: asistente demo y futuro gancho Gemini.
- `store_tests.blood`, `auth_tests.blood`, `probe_tests.blood`: pruebas.
- `web/`: `index.html`, `app.css`, `app.js`, `favicon.svg` y fuentes woff2.
- `docs/screenshots/`: capturas de las pantallas principales usadas en este README.
- `CHANGELOG.md`: cambios por versión.
- `LICENSE`: licencia MIT (2026 JDiazD33).

## Licencia

MIT. Consulta [`LICENSE`](LICENSE).

## Límites conocidos

Es un MVP local de demostración: escucha por defecto solo en `127.0.0.1:8080`, la sesión viaja por HTTP sin TLS y la capa TLS/cripto de Blood no está auditada. Los usuarios demo son públicos; cámbialos o desactívalos desde **Usuarios** antes de usar el sistema con datos reales. La gestión de usuarios no permite borrar cuentas: se desactivan (`active = 0`) para conservar la trazabilidad. La auditoría guarda los últimos 100 eventos en la pantalla y no tiene exportación ni paginación. Gemini sigue diferido: Gotita responde solo con reglas demo locales. Los respaldos quedan en `backups/` en el mismo equipo. No exponer a internet ni usar con datos reales sin endurecerlo antes.
