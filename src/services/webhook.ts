import { suggestReplies } from "../ai/stub";
import { shouldGenerateSuggestions } from "../lib/ai-filter";
import { randomId } from "../lib/crypto";
import { notifyLiveHub } from "../durable-objects/LiveHub";
import type { Env } from "../env";
import { DEFAULT_ACCOUNT_ID } from "../env";
import {
  getBusinessProfile,
  recentLearningForDm,
  listMessages,
} from "../db/repositories";

export interface ZernioWebhookPayload {
  event_id: string;
  type: string;
  account_id?: string;
  conversation_id?: string;
  message?: {
    id: string;
    conversation_id: string;
    direction?: "inbound" | "outbound";
    text?: string;
    attachments?: unknown[];
    edited_at?: string;
    deleted_at?: string;
    read_at?: string;
  };
  conversation?: {
    id: string;
    participant_username: string;
    participant_name?: string;
  };
}

async function resolveLocalAccount(
  db: D1Database,
  zernioAccountId?: string,
): Promise<string> {
  if (zernioAccountId) {
    const row = await db
      .prepare(`SELECT id FROM accounts WHERE zernio_account_id = ?`)
      .bind(zernioAccountId)
      .first<{ id: string }>();
    if (row) return row.id;
  }
  return DEFAULT_ACCOUNT_ID;
}

async function findOrCreateConversation(
  db: D1Database,
  accountId: string,
  zernioConvId: string,
  username: string,
  nombre?: string,
): Promise<string> {
  const existing = await db
    .prepare(
      `SELECT id FROM conversations WHERE account_id = ? AND zernio_conversation_id = ?`,
    )
    .bind(accountId, zernioConvId)
    .first<{ id: string }>();
  if (existing) return existing.id;
  const id = randomId("conv");
  await db
    .prepare(
      `INSERT INTO conversations (id, account_id, zernio_conversation_id, participante_username, participante_nombre, ultimo_mensaje_en, no_leidos)
       VALUES (?, ?, ?, ?, ?, datetime('now'), 0)`,
    )
    .bind(id, accountId, zernioConvId, username, nombre ?? null)
    .run();
  return id;
}

async function maybeGenerateSuggestions(
  env: Env,
  accountId: string,
  conversationId: string,
  messageId: string,
  texto: string,
) {
  if (!shouldGenerateSuggestions(texto)) return;

  const profileRow = await getBusinessProfile(env.DB, accountId);
  const profile = profileRow?.contenido
    ? (JSON.parse(profileRow.contenido) as Record<string, unknown>)
    : {};
  const examples = await recentLearningForDm(env.DB, accountId);
  const history = await listMessages(env.DB, conversationId);

  const texts = await suggestReplies({
    businessProfile: profile,
    learningExamples: (examples.results ?? []) as Array<{
      contexto: string;
      resultado_final: string;
    }>,
    conversationHistory: (history.results ?? []) as Array<{
      direccion: string;
      texto: string | null;
    }>,
    incomingText: texto,
  });

  const suggestionId = randomId("sug");
  await env.DB.prepare(
    `INSERT INTO suggestions (id, conversation_id, mensaje_disparador_id, textos_sugeridos)
     VALUES (?, ?, ?, ?)`,
  )
    .bind(suggestionId, conversationId, messageId, JSON.stringify(texts))
    .run();

  await notifyLiveHub(env.LIVE_HUB, accountId, {
    type: "suggestions",
    conversationId,
    suggestionId,
    textos: texts,
  });
}

export async function processZernioWebhook(
  env: Env,
  payload: ZernioWebhookPayload,
): Promise<void> {
  const accountId = await resolveLocalAccount(env.DB, payload.account_id);

  if (payload.type === "conversation.started" && payload.conversation) {
    const convId = await findOrCreateConversation(
      env.DB,
      accountId,
      payload.conversation.id,
      payload.conversation.participant_username,
      payload.conversation.participant_name,
    );
    await notifyLiveHub(env.LIVE_HUB, accountId, {
      type: "conversation_updated",
      conversationId: convId,
    });
    return;
  }

  if (payload.type === "message.received" && payload.message) {
    const msg = payload.message;
    const conv = await env.DB.prepare(
      `SELECT id FROM conversations WHERE account_id = ? AND zernio_conversation_id = ?`,
    )
      .bind(accountId, msg.conversation_id)
      .first<{ id: string }>();

    let conversationId = conv?.id;
    if (!conversationId) {
      conversationId = await findOrCreateConversation(
        env.DB,
        accountId,
        msg.conversation_id,
        "usuario_nuevo",
      );
    }

    const messageId = randomId("msg");
    await env.DB.prepare(
      `INSERT INTO messages (id, account_id, conversation_id, zernio_message_id, direccion, texto, adjuntos, origen)
       VALUES (?, ?, ?, ?, 'entrante', ?, ?, 'cliente')`,
    )
      .bind(
        messageId,
        accountId,
        conversationId,
        msg.id,
        msg.text ?? null,
        msg.attachments ? JSON.stringify(msg.attachments) : null,
      )
      .run();

    await env.DB.prepare(
      `UPDATE conversations SET ultimo_mensaje_en = datetime('now'), ultimo_mensaje_cliente_en = datetime('now'),
       no_leidos = no_leidos + 1 WHERE id = ?`,
    )
      .bind(conversationId)
      .run();

    if (msg.text) {
      await maybeGenerateSuggestions(
        env,
        accountId,
        conversationId,
        messageId,
        msg.text,
      );
    }

    await notifyLiveHub(env.LIVE_HUB, accountId, {
      type: "message",
      conversationId,
      messageId,
      direction: "entrante",
    });
    return;
  }

  if (payload.type === "message.sent" && payload.message) {
    const msg = payload.message;
    const exists = await env.DB.prepare(
      `SELECT id FROM messages WHERE zernio_message_id = ?`,
    )
      .bind(msg.id)
      .first();
    if (exists) return;

    const conv = await env.DB.prepare(
      `SELECT id FROM conversations WHERE account_id = ? AND zernio_conversation_id = ?`,
    )
      .bind(accountId, msg.conversation_id)
      .first<{ id: string }>();
    if (!conv) return;

    const messageId = randomId("msg");
    await env.DB.prepare(
      `INSERT INTO messages (id, account_id, conversation_id, zernio_message_id, direccion, texto, origen)
       VALUES (?, ?, ?, ?, 'saliente', ?, 'app_instagram')`,
    )
      .bind(messageId, accountId, conv.id, msg.id, msg.text ?? null)
      .run();

    await env.DB.prepare(
      `UPDATE conversations SET ultimo_mensaje_en = datetime('now') WHERE id = ?`,
    )
      .bind(conv.id)
      .run();

    await notifyLiveHub(env.LIVE_HUB, accountId, {
      type: "message",
      conversationId: conv.id,
      direction: "saliente",
    });
    return;
  }

  if (payload.message) {
    const msg = payload.message;
    if (msg.deleted_at) {
      await env.DB.prepare(
        `UPDATE messages SET borrado_en = ? WHERE zernio_message_id = ?`,
      )
        .bind(msg.deleted_at, msg.id)
        .run();
    } else if (msg.edited_at) {
      await env.DB.prepare(
        `UPDATE messages SET texto = ?, editado_en = ? WHERE zernio_message_id = ?`,
      )
        .bind(msg.text ?? null, msg.edited_at, msg.id)
        .run();
    } else if (msg.read_at) {
      await env.DB.prepare(
        `UPDATE messages SET leido_en = ? WHERE zernio_message_id = ?`,
      )
        .bind(msg.read_at, msg.id)
        .run();
    }
  }
}