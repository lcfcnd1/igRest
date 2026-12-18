# Panel Inbox + Contenido (Instagram vía Zernio)

App web privada para gestionar DMs de Instagram con sugerencias de IA y una sección de creación de contenido. Pensada para Cloudflare Workers + D1 + Durable Objects; en esta versión **corre en local** con datos simulados.

## Arquitectura

```mermaid
flowchart LR
  subgraph browser [Navegador]
    UI[React Vite]
    WS[WebSocket /api/live]
  end
  subgraph worker [Worker Hono]
    API[REST /api/*]
    WH[Webhook Zernio]
  end
  D1[(D1 SQLite)]
  DO[LiveHub DO]
  Mock[Zernio mock + IA stub]

  UI --> API
  WS --> DO
  WH --> D1
  API --> D1
  API --> Mock
  WH --> DO
  API --> DO
```

- **D1**: conversaciones, mensajes, ficha, aprendizaje, eventos de webhook (idempotencia).
- **LiveHub (Durable Object)**: una instancia por `account_id`; reenvía eventos a paneles por WebSocket.
- **IA**: `src/ai/stub.ts` (`suggestReplies`, `generateContent`).
- **Zernio**: `src/zernio/mock.ts` para envío de mensajes; webhook real implementado con verificación HMAC.

## Cómo correr en local

1. Clonar el repo (Origin, privado):  
   `https://origin.cursor.com/git/lucio-016r7/tmp-308f2fcff90b2866.git`

2. `npm install`

3. Copiar secrets de ejemplo:  
   `cp .dev.vars.example .dev.vars`  
   (ya podés usar los valores por defecto de desarrollo.)

4. Aplicar migraciones D1 locales:  
   `npm run db:migrate:local`

5. Compilar frontend y levantar el Worker:  
   `npm run dev`  
   Abrí `http://127.0.0.1:8787` — contraseña: la de `PANEL_PASSWORD` en `.dev.vars` (`dev-password-cambiar`).

6. Desarrollo solo del frontend (proxy al Worker en 8787):  
   En otra terminal: `npm run dev:client` → `http://127.0.0.1:5173`

### Probar el webhook (simulado)

Calculá el HMAC-SHA256 hex del cuerpo con `ZERNIO_WEBHOOK_SECRET` y enviá:

```bash
BODY='{"event_id":"test-'"$(uuidgen)"'","type":"message.received","account_id":"zernio_acc_demo_001","message":{"id":"z_msg_test_1","conversation_id":"z_conv_001","text":"¿Tienen stock?"}}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac webhook-dev-secret | awk '{print $2}')
curl -s -X POST http://127.0.0.1:8787/api/webhooks/zernio \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Signature: $SIG" \
  -d "$BODY"
```

Deberías ver el mensaje y sugerencias nuevas en el inbox (vía WebSocket).

## Secrets (producción futura)

| Variable | Uso |
|----------|-----|
| `PANEL_PASSWORD` | Login del panel (cookie HttpOnly) |
| `ZERNIO_API_KEY` | API REST Zernio (ahora mock) |
| `ZERNIO_WEBHOOK_SECRET` | HMAC del webhook |
| `AI_API_KEY` | Proveedor de IA (ahora stub) |

## Tests

`npm test` — reglas 24 h / 7 días, filtro previo a la IA, firma del webhook.

## Despliegue (no hecho en v0.1)

1. Crear D1 y DO en la cuenta Cloudflare; actualizar `database_id` en `wrangler.jsonc`.
2. `wrangler d1 migrations apply ig-inbox-db --remote`
3. `wrangler secret put` para cada variable.
4. Configurar en Zernio la URL `POST /api/webhooks/zernio`.
5. `npm run build && wrangler deploy`

## Límites relevantes del plan gratis de Cloudflare

Valores típicos del plan **Free** (verificar en [documentación actual](https://developers.cloudflare.com/workers/platform/limits/)):

| Recurso | Free (orientativo) |
|---------|-------------------|
| **Requests Workers** | ~100 000/día |
| **D1** | Límite de almacenamiento y lecturas/escrituras diarias en tier gratis; adecuado para un panel de una persona, revisar cuotas al crecer |
| **Durable Objects** | En free: **no hay facturación de uso de DO en el mismo sentido que paid**, pero los DO consumen **duración de CPU** y **requests** del Worker; cada cuenta conectada mantiene un DO `LiveHub` activo mientras haya WebSockets |
| **DO WebSocket** | Conexiones por objeto limitadas por memoria/CPU (~cientos en práctica para un panel chico); un solo usuario = muy por debajo del límite |
| **DO storage** | SQLite embebido en DO con límites de tamaño por objeto; este proyecto no persiste estado en el DO, solo relays |
| **Tiempo CPU** | 10 ms por invocación HTTP en free (aumenta con Workers Paid); webhooks deben responder rápido (&lt;5 s para Zernio) |

**Implicación para este diseño:** un DO por `account_id` es correcto para pocas cuentas; para un SaaS con muchas cuentas simultáneas conviene revisar costos de DO y considerar SSE alternativo o agrupación. El panel de una persona en free encaja bien si el tráfico de DMs es moderado.

## Qué quedó simulado en v0.1

- Envío de mensajes a Instagram (`zernio/mock.ts`); no hay llamadas HTTP a Zernio.
- IA (`ai/stub.ts`); no usa `AI_API_KEY`.
- Datos iniciales en D1 son de ejemplo neutros; no hay sync histórica del inbox real.

## Ubicación del repo

- **Origin (privado, draft):** `https://origin.cursor.com/git/lucio-016r7/tmp-308f2fcff90b2866.git`
- **Copia local en el agente:** `/agent/repos/tmp-308f2fcff90b2866`

No se publicó en GitHub ni se desplegó en Cloudflare, según lo pedido.