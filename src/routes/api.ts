import { Hono } from "hono";
import type { Env } from "../env";
import { DEFAULT_ACCOUNT_ID } from "../env";
import { requireAuth, createSessionCookie, isAuthenticated } from "../lib/auth";
import { verifyWebhookSignature } from "../lib/crypto";
import { randomId } from "../lib/crypto";
import { canSendWithOrigin, getReplyPolicy } from "../lib/meta-rules";
import { processZernioWebhook, type ZernioWebhookPayload } from "../services/webhook";
import { notifyLiveHub } from "../durable-objects/LiveHub";
import { sendInstagramMessage } from "../zernio/mock";
import { suggestReplies, generateContent } from "../ai/stub";
import { shouldGenerateSuggestions } from "../lib/ai-filter";
import {
  listConversations,
  getConversation,
  listMessages,
  getBusinessProfile,
  upsertBusinessProfile,
  recentLearningForDm,
  recentLearningForContent,
  insertLearningExample,
  getLatestSuggestions,
} from "../db/repositories";

const api = new Hono<{ Bindings: Env }>();

api.post("/login", async (c) => {
  const body = await c.req.json<{ password?: string }>();
  if (body.password !== c.env.PANEL_PASSWORD) {
    return c.json({ error: "Contraseña incorrecta" }, 401);
  }
  const cookie = await createSessionCookie(c.env.PANEL_PASSWORD);
  return c.json({ ok: true }, 200, { "Set-Cookie": cookie });
});

api.post("/logout", async (c) => {
  return c.json({ ok: true }, 200, {
    "Set-Cookie": "panel_session=; Path=/; Max-Age=0",
  });
});

api.get("/me", async (c) => {
  const authed = await isAuthenticated(c.req.raw, c.env.PANEL_PASSWORD);
  return c.json({ authed, accountId: DEFAULT_ACCOUNT_ID });
});

api.use("/webhooks/*", async (c, next) => next());

api.post("/webhooks/zernio", async (c) => {
  const raw = await c.req.text();
  const sig =
    c.req.header("X-Webhook-Signature") ??
    c.req.header("X-Zernio-Signature") ??
    null;
  const valid = await verifyWebhookSignature(
    c.env.ZERNIO_WEBHOOK_SECRET,
    raw,
    sig,
  );
  if (!valid) return c.text("Unauthorized", 401);

  const payload = JSON.parse(raw) as ZernioWebhookPayload;
  if (!payload.event_id) return c.text("Bad Request", 400);

  const dup = await c.env.DB.prepare(
    `SELECT event_id FROM webhook_events WHERE event_id = ?`,
  )
    .bind(payload.event_id)
    .first();
  if (dup) return c.text("OK", 200);

  await c.env.DB.prepare(
    `INSERT INTO webhook_events (event_id, tipo) VALUES (?, ?)`,
  )
    .bind(payload.event_id, payload.type)
    .run();

  await processZernioWebhook(c.env, payload);
  return c.text("OK", 200);
});

api.use("/*", async (c, next) => {
  if (c.req.path.startsWith("/api/webhooks")) return next();
  const deny = await requireAuth(c.req.raw, c.env);
  if (deny) return deny;
  return next();
});

api.get("/conversations", async (c) => {
  const data = await listConversations(c.env.DB, DEFAULT_ACCOUNT_ID);
  return c.json(data.results ?? []);
});

api.get("/conversations/:id/messages", async (c) => {
  const id = c.req.param("id");
  const msgs = await listMessages(c.env.DB, id);
  await c.env.DB.prepare(`UPDATE conversations SET no_leidos = 0 WHERE id = ?`)
    .bind(id)
    .run();
  const suggestions = await getLatestSuggestions(c.env.DB, id);
  let textos: string[] = [];
  if (suggestions?.textos_sugeridos) {
    textos = JSON.parse(suggestions.textos_sugeridos as string);
  }
  const conv = await getConversation(c.env.DB, id);
  const policy = getReplyPolicy(
    (conv?.ultimo_mensaje_cliente_en as string) ?? null,
  );
  return c.json({ messages: msgs.results ?? [], suggestions: textos, policy });
});

api.post("/conversations/:id/suggestions", async (c) => {
  const id = c.req.param("id");
  const conv = await getConversation(c.env.DB, id);
  if (!conv) return c.json({ error: "No encontrada" }, 404);
  const msgs = await listMessages(c.env.DB, id);
  const lastIn = [...(msgs.results ?? [])]
    .reverse()
    .find((m) => m.direccion === "entrante");
  if (!lastIn?.texto || !shouldGenerateSuggestions(String(lastIn.texto))) {
    return c.json({ suggestions: [] });
  }
  const profileRow = await getBusinessProfile(c.env.DB, DEFAULT_ACCOUNT_ID);
  const profile = profileRow?.contenido
    ? JSON.parse(profileRow.contenido)
    : {};
  const examples = await recentLearningForDm(c.env.DB, DEFAULT_ACCOUNT_ID);
  const texts = await suggestReplies({
    businessProfile: profile,
    learningExamples: (examples.results ?? []) as Array<{
      contexto: string;
      resultado_final: string;
    }>,
    conversationHistory: (msgs.results ?? []) as Array<{
      direccion: string;
      texto: string | null;
    }>,
    incomingText: String(lastIn.texto),
  });
  const suggestionId = randomId("sug");
  await c.env.DB.prepare(
    `INSERT INTO suggestions (id, conversation_id, mensaje_disparador_id, textos_sugeridos)
     VALUES (?, ?, ?, ?)`,
  )
    .bind(suggestionId, id, lastIn.id, JSON.stringify(texts))
    .run();
  return c.json({ suggestions: texts });
});

api.post("/conversations/:id/reply", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{
    text: string;
    origin: "sugerencia_tal_cual" | "editada" | "escrita";
    propuesta?: string;
  }>();
  const conv = await getConversation(c.env.DB, id);
  if (!conv) return c.json({ error: "No encontrada" }, 404);

  const policy = getReplyPolicy(
    (conv.ultimo_mensaje_cliente_en as string) ?? null,
  );
  if (!canSendWithOrigin(policy, body.origin)) {
    return c.json({ error: policy.message ?? "Envío no permitido" }, 400);
  }

  const originMap = {
    sugerencia_tal_cual: "sugerencia_tal_cual",
    editada: "editada",
    escrita: "escrita",
  } as const;

  const idempotencyKey = randomId("idem");
  const zernioConvId = conv.zernio_conversation_id as string;
  const result = await sendInstagramMessage(c.env.ZERNIO_API_KEY, {
    conversationId: zernioConvId,
    text: body.text,
    idempotencyKey,
    messageTag: policy.messageTag,
  });

  const messageId = randomId("msg");
  const enviadoPor = originMap[body.origin];
  await c.env.DB.prepare(
    `INSERT INTO messages (id, account_id, conversation_id, zernio_message_id, direccion, texto, origen, enviado_por)
     VALUES (?, ?, ?, ?, 'saliente', ?, 'panel', ?)`,
  )
    .bind(
      messageId,
      DEFAULT_ACCOUNT_ID,
      id,
      result.messageId,
      body.text,
      enviadoPor,
    )
    .run();

  await c.env.DB.prepare(
    `UPDATE conversations SET ultimo_mensaje_en = datetime('now') WHERE id = ?`,
  )
    .bind(id)
    .run();

  const lastIn = await c.env.DB.prepare(
    `SELECT texto FROM messages WHERE conversation_id = ? AND direccion = 'entrante' ORDER BY creado_en DESC LIMIT 1`,
  )
    .bind(id)
    .first<{ texto: string }>();

  await insertLearningExample(c.env.DB, {
    id: randomId("learn"),
    account_id: DEFAULT_ACCOUNT_ID,
    tipo: "dm",
    contexto: lastIn?.texto ?? "",
    propuesta: body.propuesta ?? null,
    resultado_final: body.text,
    accion: body.origin === "sugerencia_tal_cual" ? "tal_cual" : body.origin,
    tema: null,
  });

  await notifyLiveHub(c.env.LIVE_HUB, DEFAULT_ACCOUNT_ID, {
    type: "message",
    conversationId: id,
    direction: "saliente",
  });

  return c.json({ ok: true, messageId, simulated: true, policy });
});

api.get("/live", async (c) => {
  const deny = await requireAuth(c.req.raw, c.env);
  if (deny) return deny;
  const id = c.env.LIVE_HUB.idFromName(DEFAULT_ACCOUNT_ID);
  const stub = c.env.LIVE_HUB.get(id);
  return stub.fetch(c.req.raw);
});

api.post("/content/generate", async (c) => {
  const body = await c.req.json<{ tipo: "historia" | "post"; tema?: string }>();
  const profileRow = await getBusinessProfile(c.env.DB, DEFAULT_ACCOUNT_ID);
  const profile = profileRow?.contenido
    ? JSON.parse(profileRow.contenido)
    : {};
  const examples = await recentLearningForContent(c.env.DB, DEFAULT_ACCOUNT_ID);
  const options = await generateContent({
    tipo: body.tipo,
    tema: body.tema,
    businessProfile: profile,
    learningExamples: (examples.results ?? []) as Array<{
      tema: string | null;
      resultado_final: string;
    }>,
  });
  const requestId = randomId("cnt");
  await c.env.DB.prepare(
    `INSERT INTO content_requests (id, account_id, tipo, tema, opciones) VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(
      requestId,
      DEFAULT_ACCOUNT_ID,
      body.tipo,
      body.tema ?? null,
      JSON.stringify(options),
    )
    .run();
  return c.json({ id: requestId, options });
});

api.post("/content/:id/choose", async (c) => {
  const reqId = c.req.param("id");
  const body = await c.req.json<{
    index: number;
    finalOverlay?: string;
    action: "tal_cual" | "editada" | "escrita";
  }>();
  const row = await c.env.DB.prepare(
    `SELECT opciones, tema, tipo FROM content_requests WHERE id = ?`,
  )
    .bind(reqId)
    .first<{ opciones: string; tema: string | null; tipo: string }>();
  if (!row) return c.json({ error: "No encontrado" }, 404);
  const options = JSON.parse(row.opciones) as Array<{
    overlayText: string;
    imagePrompt: string;
  }>;
  const chosen = options[body.index];
  if (!chosen) return c.json({ error: "Índice inválido" }, 400);
  const finalText = body.finalOverlay ?? chosen.overlayText;

  await c.env.DB.prepare(
    `UPDATE content_requests SET elegida = ? WHERE id = ?`,
  )
    .bind(body.index, reqId)
    .run();

  await insertLearningExample(c.env.DB, {
    id: randomId("learn"),
    account_id: DEFAULT_ACCOUNT_ID,
    tipo: "contenido",
    contexto: JSON.stringify({ tipo: row.tipo, tema: row.tema }),
    propuesta: chosen.overlayText,
    resultado_final: finalText,
    accion: body.action,
    tema: row.tema,
  });

  return c.json({ ok: true });
});

api.get("/business-profile", async (c) => {
  const row = await getBusinessProfile(c.env.DB, DEFAULT_ACCOUNT_ID);
  return c.json(row?.contenido ? JSON.parse(row.contenido) : {});
});

api.put("/business-profile", async (c) => {
  const body = await c.req.json();
  await upsertBusinessProfile(
    c.env.DB,
    DEFAULT_ACCOUNT_ID,
    JSON.stringify(body),
  );
  return c.json({ ok: true });
});

api.post("/import", async (c) => {
  const contentType = c.req.header("Content-Type") ?? "";
  if (contentType.includes("application/json")) {
    const data = await c.req.json<{
      business_profile?: unknown;
      learning_examples?: Array<{
        tipo: "dm" | "contenido";
        contexto: string;
        propuesta?: string;
        resultado_final: string;
        accion: "tal_cual" | "editada" | "escrita";
        tema?: string;
      }>;
    }>();
    if (data.business_profile) {
      await upsertBusinessProfile(
        c.env.DB,
        DEFAULT_ACCOUNT_ID,
        JSON.stringify(data.business_profile),
      );
    }
    for (const ex of data.learning_examples ?? []) {
      await insertLearningExample(c.env.DB, {
        id: randomId("learn"),
        account_id: DEFAULT_ACCOUNT_ID,
        tipo: ex.tipo,
        contexto: ex.contexto,
        propuesta: ex.propuesta ?? null,
        resultado_final: ex.resultado_final,
        accion: ex.accion,
        tema: ex.tema ?? null,
      });
    }
    return c.json({ ok: true, format: "json" });
  }

  const text = await c.req.text();
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) {
    return c.json({ error: "CSV vacío o sin encabezado" }, 400);
  }
  const headers = lines[0].split(",").map((h) => h.trim());
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((v) => v.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, j) => {
      row[h] = cols[j] ?? "";
    });
    if (row.tipo && row.contexto && row.resultado_final && row.accion) {
      await insertLearningExample(c.env.DB, {
        id: randomId("learn"),
        account_id: DEFAULT_ACCOUNT_ID,
        tipo: row.tipo as "dm" | "contenido",
        contexto: row.contexto,
        propuesta: row.propuesta || null,
        resultado_final: row.resultado_final,
        accion: row.accion as "tal_cual" | "editada" | "escrita",
        tema: row.tema || null,
      });
    }
  }
  return c.json({ ok: true, format: "csv", rows: lines.length - 1 });
});

export { api };