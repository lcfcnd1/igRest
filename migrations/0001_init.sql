-- Cuentas (multi-cuenta desde día uno)
CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  zernio_account_id TEXT NOT NULL UNIQUE,
  nombre_visible TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  zernio_conversation_id TEXT NOT NULL,
  participante_username TEXT NOT NULL,
  participante_nombre TEXT,
  ultimo_mensaje_en TEXT,
  ultimo_mensaje_cliente_en TEXT,
  no_leidos INTEGER NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'activa',
  UNIQUE (account_id, zernio_conversation_id)
);

CREATE INDEX idx_conversations_account_updated ON conversations (account_id, ultimo_mensaje_en DESC);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  zernio_message_id TEXT NOT NULL UNIQUE,
  direccion TEXT NOT NULL CHECK (direccion IN ('entrante', 'saliente')),
  texto TEXT,
  adjuntos TEXT,
  origen TEXT NOT NULL DEFAULT 'cliente',
  enviado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  leido_en TEXT,
  editado_en TEXT,
  borrado_en TEXT
);

CREATE INDEX idx_messages_conversation ON messages (account_id, conversation_id, creado_en);

CREATE TABLE webhook_events (
  event_id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL,
  recibido_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE suggestions (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  mensaje_disparador_id TEXT NOT NULL REFERENCES messages(id),
  textos_sugeridos TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  elegida INTEGER,
  resultado TEXT
);

CREATE TABLE business_profile (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id),
  contenido TEXT NOT NULL,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE learning_examples (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('dm', 'contenido')),
  contexto TEXT NOT NULL,
  propuesta TEXT,
  resultado_final TEXT NOT NULL,
  accion TEXT NOT NULL CHECK (accion IN ('tal_cual', 'editada', 'escrita')),
  tema TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE content_requests (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('historia', 'post')),
  tema TEXT,
  opciones TEXT NOT NULL,
  elegida INTEGER,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Datos de ejemplo neutros (cuenta demo)
INSERT INTO accounts (id, zernio_account_id, nombre_visible) VALUES
  ('acc_demo', 'zernio_acc_demo_001', 'Cuenta demo');

INSERT INTO business_profile (account_id, contenido) VALUES (
  'acc_demo',
  '{"servicios":[{"nombre":"Servicio básico","precio":"Consultar"},{"nombre":"Servicio premium","precio":"Consultar"}],"formas_pago":["transferencia","efectivo"],"no_ofrecemos":["envíos internacionales"],"tono":"cercano y profesional","estilo_visual":"minimalista, tonos neutros"}'
);

INSERT INTO conversations (id, account_id, zernio_conversation_id, participante_username, participante_nombre, ultimo_mensaje_en, ultimo_mensaje_cliente_en, no_leidos) VALUES
  ('conv_1', 'acc_demo', 'z_conv_001', 'usuario_ejemplo', 'Usuario Ejemplo', datetime('now', '-2 hours'), datetime('now', '-2 hours'), 1),
  ('conv_2', 'acc_demo', 'z_conv_002', 'consulta_general', 'Consulta General', datetime('now', '-1 day'), datetime('now', '-1 day'), 0);

INSERT INTO messages (id, account_id, conversation_id, zernio_message_id, direccion, texto, origen) VALUES
  ('msg_1', 'acc_demo', 'conv_1', 'z_msg_001', 'entrante', 'Hola, ¿tienen disponibilidad esta semana?', 'cliente'),
  ('msg_2', 'acc_demo', 'conv_1', 'z_msg_002', 'saliente', '¡Hola! Sí, tenemos lugar. ¿Qué día te vendría bien?', 'panel'),
  ('msg_3', 'acc_demo', 'conv_1', 'z_msg_003', 'entrante', '¿Cuánto sale el servicio básico?', 'cliente'),
  ('msg_4', 'acc_demo', 'conv_2', 'z_msg_004', 'entrante', 'Buen día, quería hacer una consulta.', 'cliente');

INSERT INTO learning_examples (id, account_id, tipo, contexto, propuesta, resultado_final, accion, tema) VALUES
  ('learn_1', 'acc_demo', 'dm', 'Consulta de precios', 'El básico está en nuestra ficha, te paso el detalle.', 'El servicio básico es a consulta según tu necesidad. ¿Te cuento más?', 'editada', NULL);