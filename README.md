# Solicitudes de vacaciones en la nube

El proyecto reemplaza la lectura y la actualización de PostgreSQL del workflow de vacaciones. n8n Cloud llama a una API HTTPS alojada en Render y la API se conecta a la tabla `public.dias_libres` de Neon.

## 1. Preparar Neon y desplegar la API

1. Abre el proyecto de Neon y selecciona la misma base y rama donde ya existe `public.dias_libres`. Ejecuta el contenido de [sql/01_descuentos.sql](sql/01_descuentos.sql) en **SQL Editor**. La tabla nueva conserva qué descuentos se aplicaron y el saldo resultante de cada uno.
2. Sube el contenido de esta carpeta a un repositorio de GitHub. Incluye `package-lock.json` y conserva `.gitignore`.
3. En [Render](https://dashboard.render.com/) abre **New → Web Service** y selecciona el repositorio. Usa **Node** como runtime, `npm ci` como build command y `npm start` como start command. En **Health Check Path** coloca `/health`.
4. En **Environment Variables** agrega `DATABASE_URL` con la cadena de **Connect** de Neon, incluidos los parámetros TLS. Agrega `API_KEY` con un valor aleatorio. En PowerShell puedes generarlo con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Guarda la clave para la credencial de n8n.
5. Despliega y abre `https://TU-SERVICIO.onrender.com/health`. Si la API puede consultar Neon, devuelve `{"ok":true}`.

## 2. Pasar el workflow a n8n Cloud

1. En [n8n Cloud](https://app.n8n.cloud/), abre un workflow y usa **⋯ → Import from File** para cargar [Vacaciones_n8n_Cloud.json](Vacaciones_n8n_Cloud.json). Los dos HTTP Request ya están conectados.
2. En **Consultar saldo por API** y **Descontar saldo por API**, reemplaza `REEMPLAZA-TU-SERVICIO.onrender.com` por el dominio HTTPS de tu servicio en Render.
3. En ambos nodos, bajo **Authentication → Generic Credential Type → Header Auth**, selecciona la misma credencial. Créala con **Name** `X-API-Key` y **Value** igual a la `API_KEY` de Render.
4. En los tres nodos Gmail vuelve a seleccionar o autorizar tu credencial de Google. En Google Calendar, autoriza la cuenta que tenga permiso de escritura y selecciona **Tiempo libre de empleados**. Si usas OAuth propio, registra en Google Cloud la **OAuth Redirect URL** que muestra la credencial de n8n Cloud.
5. Instala la credencial de Discord del siguiente apartado y guarda el workflow.

El JSON conserva el formulario, las validaciones y los correos de tu práctica. El IF de saldo lee `puedeContinuar` directamente de la API. Al aprobar, el flujo ordena el descuento, el evento y el correo. Una espera que se vence sin decisión termina la revisión. La regla de anticipación de este workflow sigue contando siete días naturales, igual que en tu exportación.

## 3. Poner el Discord del ingeniero

1. El ingeniero o quien tenga permiso para administrar webhooks abre **Ajustes del servidor → Integraciones → Webhooks** y crea un webhook para su canal de revisión.
2. Pega esa URL directamente en la credencial de Discord en n8n Cloud. El webhook apunta al canal del servidor. La URL de aprobación se genera por separado para cada solicitud.
3. En **Enviar mensaje a recursos humanos**, conserva el enlace dinámico en **Expression**.

   ```text
   [Aprobar o rechazar vacaciones]({{ $execution.resumeFormUrl }})
   ```

4. Usa un canal con acceso restringido al ingeniero y a quienes deban revisar solicitudes. Publica el workflow y comparte con el solicitante la **Production URL** del formulario inicial. Al llegar un aviso, el ingeniero abre el enlace del mensaje y responde **Aprobar** o **Rechazar** en el formulario de n8n.

## 4. Pruebas de entrega

Usa datos de prueba y una fecha de inicio que pase las validaciones del flujo.

| Prueba | Resultado esperado |
|---|---|
| Solicitar 5 días con saldo de 4 | La API devuelve `puedeContinuar: false`; llega el correo por saldo insuficiente. |
| Solicitar 2 días con saldo de 4 y aprobar desde Discord | Quedan 2 días, se crea el evento y llega el correo de aprobación en la misma ejecución. |
| Enviar otra solicitud válida y rechazar desde Discord | Llega el correo con el motivo; se conserva el saldo. |
| Revisar la ejecución en n8n Cloud | Las consultas a Neon aparecen como HTTP Request y la liga de aprobación usa el dominio de n8n Cloud. |

Si Calendar falla después del descuento, revisa ese nodo y el correo pendiente en la misma solicitud. La API reconoce un reintento con el mismo correo y `solicitudId` y devuelve el resultado registrado sin otro descuento. Un envío nuevo del formulario genera otra solicitud.

## Rutas de la API

| Método y ruta | Cuerpo | Resultado |
|---|---|---|
| `POST /api/vacaciones/consultar` | `email`, `diasSolicitados` | Saldo, `encontrado`, `puedeContinuar` y `message`. |
| `POST /api/vacaciones/descontar` | `email`, `diasSolicitados`, `solicitudId` | Saldo nuevo; responde 409 si el saldo cambió y ya no alcanza. |
| `GET /health` | Sin cuerpo | Estado de la conexión a la base. |

Las dos rutas de vacaciones requieren `X-API-Key`. Guarda las claves en las credenciales de n8n y en las variables de Render.

## Documentación

- [Publicar una API en Render](https://render.com/docs/deploy-node-express-app)
- [Importar un workflow en n8n](https://docs.n8n.io/workflows/export-import/)
- [Crear un webhook en Discord](https://support.discord.com/hc/en-us/articles/228383668-Intro-to-Webhooks)
