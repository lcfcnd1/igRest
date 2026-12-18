export async function listConversations(db: D1Database, accountId: string) {
  return db
    .prepare(
      `SELECT * FROM conversations WHERE account_id = ? ORDER BY ultimo_mensaje_en DESC`,
    )
    .bind(accountId)
    .all();
}

export async function getConversation(db: D1Database, id: string) {
  return db.prepare(`SELECT * FROM conversations WHERE id = ?`).bind(id).first();
}

export async function listMessages(db: D1Database, conversationId: string) {
  return db
    .prepare(
      `SELECT * FROM messages WHERE conversation_id = ? AND borrado_en IS NULL ORDER BY creado_en ASC`,
    )
    .bind(conversationId)
    .all();
}

export async function getBusinessProfile(db: D1Database, accountId: string) {
  return db
    .prepare(`SELECT contenido FROM business_profile WHERE account_id = ?`)
    .bind(accountId)
    .first<{ contenido: string }>();
}

export async function upsertBusinessProfile(
  db: D1Database,
  accountId: string,
  contenido: string,
) {
  await db
    .prepare(
      `INSERT INTO business_profile (account_id, contenido, actualizado_en)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(account_id) DO UPDATE SET contenido = excluded.contenido, actualizado_en = datetime('now')`,
    )
    .bind(accountId, contenido)
    .run();
}

export async function recentLearningForDm(db: D1Database, accountId: string, limit = 10) {
  return db
    .prepare(
      `SELECT contexto, resultado_final FROM learning_examples
       WHERE account_id = ? AND tipo = 'dm' ORDER BY creado_en DESC LIMIT ?`,
    )
    .bind(accountId, limit)
    .all();
}

export async function recentLearningForContent(
  db: D1Database,
  accountId: string,
  limit = 10,
) {
  return db
    .prepare(
      `SELECT tema, resultado_final FROM learning_examples
       WHERE account_id = ? AND tipo = 'contenido' ORDER BY creado_en DESC LIMIT ?`,
    )
    .bind(accountId, limit)
    .all();
}

export async function insertLearningExample(
  db: D1Database,
  row: {
    id: string;
    account_id: string;
    tipo: "dm" | "contenido";
    contexto: string;
    propuesta: string | null;
    resultado_final: string;
    accion: string;
    tema: string | null;
  },
) {
  await db
    .prepare(
      `INSERT INTO learning_examples (id, account_id, tipo, contexto, propuesta, resultado_final, accion, tema)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      row.id,
      row.account_id,
      row.tipo,
      row.contexto,
      row.propuesta,
      row.resultado_final,
      row.accion,
      row.tema,
    )
    .run();
}

export async function getLatestSuggestions(db: D1Database, conversationId: string) {
  return db
    .prepare(
      `SELECT * FROM suggestions WHERE conversation_id = ? ORDER BY creado_en DESC LIMIT 1`,
    )
    .bind(conversationId)
    .first();
}