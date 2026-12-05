# El servidor de `olibia dev`

El contrato HTTP entre `olibia dev` y Olibia. Lo implementa
`packages/cli/src/dev/server.ts` y lo consume el «Modo desarrollador» del
anfitrión (olibia-web). Si cambia el código, cambia este archivo en el mismo
cambio.

- **Versión del contrato:** 1 (el `protocol` que responde `status`).
- **Quién llama:** la página de Olibia, con un `fetch` directo y
  `credentials: 'omit'`. Nunca el marco aislado de la app, y nunca con las
  cabeceras de sesión de Olibia.
- **Qué resuelve:** cargar la app que alguien tiene en su máquina, recargarla
  cuando guarda, y correr en esa máquina lo que en una app subida corre en el
  servidor de Olibia (funciones `*.server.ts` y llamadas firmadas).

## Resumen

| Método | Ruta | Qué hace |
| --- | --- | --- |
| `GET` | `/<código>/status` | Qué app es y cómo salió la última compilación |
| `GET` | `/<código>/manifest.json` | El manifiesto de la última compilación buena |
| `GET` | `/<código>/client.js` | El código del cliente de esa compilación |
| `GET` | `/<código>/events` | Avisos de cada compilación, por SSE |
| `POST` | `/<código>/server/call` | Corre una función de servidor en la máquina de quien programa |
| `POST` | `/<código>/fetch` | Hace una llamada firmada, solo a un host declarado |
| `OPTIONS` | cualquiera de las anteriores | La consulta previa de CORS |

## Dirección y emparejamiento

`olibia dev` escucha solo en la máquina de quien programa (`127.0.0.1` y
`::1`). El puerto por defecto es **4747**; si está ocupado prueba los 19
siguientes. Con `--port <n>` usa ese y falla si está ocupado.

Al arrancar imprime lo que hay que llevar a Olibia:

```text
  Dirección   http://localhost:4747/k7qf-2m9x-tb4d-hz6p
  Código      k7qf-2m9x-tb4d-hz6p
```

- **El código de emparejamiento** son 16 caracteres en cuatro grupos
  (`[a-z2-9]{4}` separados por guion). Va como primer segmento de **todas**
  las rutas. Se compara sin distinguir mayúsculas y sin contar los guiones.
- **La base** de todas las rutas es `<origen>/<código>`: la «Dirección» que
  imprime el comando. Con la dirección alcanza; con el código y el puerto
  también, porque el origen local siempre es `http://localhost:<puerto>`.
- El código se guarda en `.olibia/dev.json` del proyecto (que no va al repo):
  reiniciar `olibia dev` no obliga a emparejar otra vez. Borrar ese archivo lo
  cambia.
- Con `--public-url https://host` (un túnel propio) la dirección que se
  imprime es `https://host/<código>`. Las rutas no cambian: el túnel tiene que
  apuntar a la raíz del servidor local.

Sin el código correcto la respuesta es `404` en texto, sin cabeceras de CORS:
no se puede saber desde afuera si hay un servidor de desarrollo.

## Quién puede leer (CORS)

El servidor responde `Access-Control-Allow-Origin` con el origen del pedido
cuando ese origen está permitido:

| Origen | Permitido |
| --- | --- |
| `https://app.olibia.com` | Siempre |
| `http://localhost:<puerto>`, `http://127.0.0.1:<puerto>`, `http://[::1]:<puerto>` | Siempre (Olibia corriendo en la misma máquina) |
| Los de `--origin <url>` (se puede repetir) y los de `OLIBIA_APP_ORIGIN` (separados por coma) | Cuando se pasan |
| Cualquier otro | `403`, sin cabeceras de CORS. La terminal avisa una vez por origen y dice cómo permitirlo |

Un pedido sin cabecera `Origin` (por ejemplo, `curl`) se atiende: el código de
emparejamiento es lo que protege.

Además se revisa la cabecera `Host`: tiene que ser `localhost:<puerto>`,
`127.0.0.1:<puerto>`, `[::1]:<puerto>` o el host de `--public-url`. Cualquier
otro recibe `403` (frena el reenlace de DNS).

La consulta previa (`OPTIONS`) responde `204` con:

```text
Access-Control-Allow-Origin: <el origen del pedido>
Access-Control-Allow-Methods: GET, POST, OPTIONS
Access-Control-Allow-Headers: Content-Type
Access-Control-Allow-Private-Network: true
Access-Control-Max-Age: 600
Vary: Origin
```

`Access-Control-Allow-Private-Network: true` es lo que Chrome pide para que
una página https llame a `localhost`.

Las respuestas con contenido llevan `Cache-Control: no-store`. Las que tienen
una compilación detrás llevan `X-Olibia-Build-Id` (expuesta con
`Access-Control-Expose-Headers`).

## Errores

Toda respuesta de error que pasa el emparejamiento es JSON con esta forma:

```jsonc
{
  "code": "host_not_permitted",  // un código del puente (`ErrorCode` del protocolo)
  "detail": "redirect_not_permitted", // el motivo exacto, en snake_case
  "message": "…",                // para mostrarle a quien programa, en español
  "issues": []                   // solo en `build_failed`: los problemas de la compilación
}
```

`code` es siempre uno de los códigos del puente (`invalid`, `not_found`,
`host_not_permitted`, `timeout`, `unavailable`, `internal`): el anfitrión
puede responderle a la app con ese mismo código, sin traducir.

## `GET /<código>/status`

Para comprobar el emparejamiento y saber cómo está la app.

```jsonc
// 200
{
  "name": "olibia-dev",
  "cli": "0.1.0",          // la versión del comando
  "protocol": 1,           // la versión del protocolo del puente
  "slug": "cobranza",
  "version": "1.0.0",
  "buildId": "b_3f9a1c2e5d7b8a90", // `null` si todavía no compiló nunca
  "ok": true,              // cómo salió la última compilación
  "issues": []             // sus problemas: `{ code, severity, file, line, message }`
}
```

## `GET /<código>/manifest.json`

El manifiesto de la última compilación buena, tal como iría dentro de un
`.olibia`: pasa `parseManifest` del protocolo. `bundle.sha256` y
`bundle.bytes` son los del `client.js` que sirve este mismo servidor.

- `200` con `Content-Type: application/json` y `X-Olibia-Build-Id`.
- `503` con `code: "unavailable"`, `detail: "build_failed"` e `issues`, si la
  app todavía no compiló ninguna vez.

Si la última compilación falló pero hubo una buena antes, se sigue sirviendo
la buena (`status` y `events` dicen que la última falló).

## `GET /<código>/client.js`

El código del cliente de esa misma compilación: un script clásico (IIFE) que
se le pasa al runtime como `bundle` en el mensaje de carga. No trae `react`
ni el SDK. En desarrollo no va minificado.

- `200` con `Content-Type: text/javascript` y `X-Olibia-Build-Id`.
- `503` con `detail: "build_failed"`, igual que el manifiesto.

Para cargar una versión coherente: leer `manifest.json`, leer `client.js` y
comprobar que la huella del código coincide con `bundle.sha256`. Si no
coincide, hubo una compilación en el medio: se repite.

## `GET /<código>/events`

Un flujo de eventos (`text/event-stream`). Al conectar manda el estado de
ese momento, y después un evento por cada compilación:

```text
retry: 1000

event: build
data: {"buildId":"b_3f9a1c2e5d7b8a90","ok":true,"issues":[]}

event: build
data: {"buildId":"b_3f9a1c2e5d7b8a90","ok":false,"issues":[{"code":"bundle_failed","severity":"error","file":"src/app/pages/resumen/page.tsx","line":12,"message":"…"}]}
```

- `buildId` identifica lo que se sirve: cambia cuando cambia el manifiesto,
  el código del cliente o el de las funciones de servidor. Es la clave para
  recargar: un `buildId` nuevo con `ok: true` cierra el marco de la app y lo
  vuelve a abrir con el código nuevo.
- `ok: false` significa que lo último que se guardó no compila. `buildId`
  sigue siendo el de la última compilación buena (o `null`), y `issues` trae
  los errores para mostrarlos en la insignia de desarrollo.
- Cada 20 segundos va un comentario (`: ping`) para mantener la conexión.

Si el navegador no puede usar SSE, el respaldo es consultar `status` cada
pocos segundos y comparar `buildId`.

## `POST /<código>/server/call`

Corre una función de un `*.server.ts` en la máquina de quien programa. Es lo
que el anfitrión hace cuando la app pide `server.call` por el puente.

```jsonc
// Pedido
{
  "fn": "lib/payment-plan",   // el nombre que figura en `manifest.server.functions`
  "args": ["900123456"],      // solo JSON
  "context": {                // opcional: quién disparó la función
    "user": { "id": "…", "name": "Ana Ruiz", "email": "…", "role": "…" }
  }
}
```

| Respuesta | Cuándo |
| --- | --- |
| `200 { "result": <JSON>, "durationMs": 12 }` | La función terminó. `undefined` vuelve como `null` |
| `200 { "error": { "name": "Error", "message": "…" }, "durationMs": 8 }` | La función lanzó un error, o devolvió algo que no es JSON. Es un dato, no un fallo del servidor |
| `404`, `code: "not_found"`, `detail: "unknown_function"` | No hay una función con ese nombre |
| `400`, `code: "invalid"` | El pedido no es `{ fn, args }` o los argumentos no son JSON |
| `504`, `code: "timeout"`, `detail: "function_timeout"` | Pasó de 30 segundos |

El nombre de una función es la ruta de su archivo desde `src/`, sin
`.server.ts`: `src/lib/payment-plan.server.ts` es `lib/payment-plan`.

Qué tiene la función a mano (lo que `olibia/server` encuentra en
`globalThis.__OLIBIA_SERVER__`):

| API | En `olibia dev` |
| --- | --- |
| `getCurrentUser()` | El `context.user` del pedido. Sin él, `{ id: "dev", name: "Desarrollo" }` |
| `getWorkspaceConnection(key)`, `getUserConnection(key)` | El valor de `OLIBIA_CONNECTION_<KEY>` (ver abajo). Si falta, un error que dice qué variable poner |
| `kv` | En memoria: dura mientras corre `olibia dev` |
| `Settings.getSettings`, `Settings.setSettings` | En memoria. No son los ajustes que guarda el anfitrión |
| `getUserToken()` | El valor de `OLIBIA_DEV_USER_TOKEN`, si está. Si no, `server_functions_unavailable` |
| `getAppToken()`, webhooks entrantes | `server_functions_unavailable` |
| `process.env` | Lo de `.env` y `.env.local` del proyecto, más el entorno de la terminal |

No reproduce el aislamiento ni la salida cerrada del servidor de Olibia: es
Node, en la máquina de quien programa.

## `POST /<código>/fetch`

Hace la llamada firmada que la app pidió con `fetch` de `olibia/client`
(`fetch.signed` en el puente). Sale desde la máquina de quien programa.

```jsonc
// Pedido: la carga de `fetch.signed`, tal cual, más `identity` si se quiere
{
  "url": "https://erp.example.com/api/saldos/900123456",
  "method": "GET",                       // GET, POST, PUT, PATCH o DELETE. Por defecto, GET
  "headers": { "Accept": "application/json" },
  "body": { "taxId": "900123456" },      // JSON. No en un GET
  "connection": "erp",                   // una `key` de `connections`
  "timeoutMs": 15000,                    // por defecto 15000; el tope es 30000
  "identity": { "appId": "…", "workspaceId": "…", "userId": "…" } // opcional
}
// 200: el destino respondió, con el estado que dio
{
  "status": 200,
  "headers": { "content-type": "application/json" },
  "body": { "saldo": 1250000 },   // JSON si el destino respondió JSON; si no, el texto
  "durationMs": 312
}
```

Lo que hace, en este orden:

1. **Valida el destino.** Solo `https`, sin usuario ni contraseña, y bajo
   alguno de los prefijos de `permittedHosts.fetch` de `olibia.config.ts`:
   mismo origen y la ruta como prefijo (`https://erp.example.com/api/` cubre
   `/api/pagos`, no `/apiv2`). **Nunca acepta otro host**, tampoco por una
   redirección: cada salto se valida igual y se siguen 5 como máximo.
2. **Filtra las cabeceras.** Pasan `Accept`, `Content-Type`,
   `Accept-Language`, `Idempotency-Key` y las que empiezan con `X-App-`. Una
   `Authorization` o una `X-Olibia-` puestas por la app se descartan.
3. **Agrega la credencial** de la conexión: `Authorization: Bearer <valor>`,
   con el valor de `OLIBIA_CONNECTION_<KEY>` (la `key` en mayúsculas y con
   `_` en lugar de `-`: `erp` es `OLIBIA_CONNECTION_ERP`). Si el valor trae
   un espacio se usa entero, como viene (`Basic …`).
4. **Agrega la identidad y firma.** Siempre `X-Olibia-Request-Id`; las de
   `identity` como `X-Olibia-App-Id`, `X-Olibia-Workspace-Id` y
   `X-Olibia-User-Id` (sin `identity`, `X-Olibia-App-Id` es el slug). Si hay
   `OLIBIA_SIGNING_SECRET`, también `X-Olibia-Timestamp` y
   `X-Olibia-Signature: v1=<hex>`, un HMAC-SHA256 sobre
   `v1:{timestamp}:{MÉTODO}:{url}:{sha256 del cuerpo en hex}`. En desarrollo
   no hay `X-Olibia-User-Token`.
5. **Llama y devuelve** el estado, el `content-type` y el cuerpo.

Un destino que responde `500` vuelve como `200` con `status: 500`: no es un
error del servidor de desarrollo.

| Error | Estado | `code` | `detail` |
| --- | --- | --- | --- |
| La URL no es https o no se puede leer | 400 | `invalid` | `invalid_url` |
| El destino no está en `permittedHosts.fetch` | 403 | `host_not_permitted` | `host_not_permitted` |
| Una redirección sale de los destinos declarados | 403 | `host_not_permitted` | `redirect_not_permitted` |
| La conexión no está en `connections` | 403 | `invalid` | `connection_not_declared` |
| Falta la credencial en `.env.local` | 409 | `unavailable` | `connection_missing` |
| El cuerpo del pedido pasa de 1 MB | 413 | `invalid` | `payload_too_large` |
| La respuesta pasa de 1 MB | 502 | `internal` | `response_too_large` |
| El destino no respondió a tiempo | 504 | `timeout` | `upstream_timeout` |
| No se pudo llegar al destino | 502 | `unavailable` | `upstream_unreachable` |

## Variables de entorno

Se leen de `.env` y de `.env.local` en la raíz del proyecto (el segundo pisa
al primero; lo que ya está en el entorno de la terminal pisa a los dos) y se
vuelven a leer con cada compilación.

| Variable | Para qué |
| --- | --- |
| `OLIBIA_CONNECTION_<KEY>` | La credencial de la conexión `<key>`, para `fetch` y para `getWorkspaceConnection` |
| `OLIBIA_SIGNING_SECRET` | El secreto con que se firman las llamadas salientes |
| `OLIBIA_DEV_USER_TOKEN` | Un token para `getUserToken()` |
| `OLIBIA_APP_ORIGIN` | Orígenes de Olibia permitidos, además de los de siempre |

## Qué vuelve a compilar

Un cambio en `src/`, `olibia.config.ts`, `package.json`, `tsconfig.json`,
`.env` o `.env.local`. Se compila una vez a la vez; lo que cambie mientras
tanto dispara otra compilación al terminar. En desarrollo no se revisan los
tipos: para eso está `olibia validate`.

## Lo que el anfitrión hace con esto

1. Pide `status` para comprobar el emparejamiento.
2. Lee `manifest.json` y `client.js`, comprueba la huella y abre el marco de
   la app con `dev: true`, con la clave `dev:<puerto>:<buildId>`.
3. Escucha `events`. Con un `buildId` nuevo, cierra el marco y vuelve al
   paso 2. Con `ok: false`, muestra los problemas en la insignia.
4. Cuando la app pide `server.call` o `fetch.signed` por el puente, lo
   reenvía a `server/call` o a `fetch` y responde con `result`, o con el
   `code` del error.
