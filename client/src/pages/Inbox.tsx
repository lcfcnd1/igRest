import { useCallback, useEffect, useState } from "react";
import { api } from "../api";

interface Conversation {
  id: string;
  participante_username: string;
  no_leidos: number;
}

interface Message {
  id: string;
  direccion: string;
  texto: string | null;
}

interface Policy {
  mode: string;
  message?: string;
}

export default function Inbox() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [draft, setDraft] = useState("");
  const [pendingPropuesta, setPendingPropuesta] = useState<string | undefined>();
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [status, setStatus] = useState("");

  const loadConversations = useCallback(async () => {
    const list = await api<Conversation[]>("/api/conversations");
    setConversations(list);
  }, []);

  const loadThread = useCallback(async (id: string) => {
    const data = await api<{
      messages: Message[];
      suggestions: string[];
      policy: Policy;
    }>(`/api/conversations/${id}/messages`);
    setMessages(data.messages);
    setSuggestions(data.suggestions);
    setPolicy(data.policy);
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedId) return;
    loadThread(selectedId);
  }, [selectedId, loadThread]);

  useEffect(() => {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${window.location.host}/api/live`);
    ws.onmessage = () => {
      loadConversations();
      if (selectedId) loadThread(selectedId);
    };
    return () => ws.close();
  }, [selectedId, loadConversations, loadThread]);

  function pickConversation(id: string) {
    setSelectedId(id);
    setDraft("");
    setPendingPropuesta(undefined);
    setMobileShowChat(true);
  }

  function useSuggestion(text: string) {
    setDraft(text);
    setPendingPropuesta(text);
  }

  async function send(origin: "sugerencia_tal_cual" | "editada" | "escrita") {
    if (!selectedId || !draft.trim()) return;
    setStatus("Enviando…");
    try {
      await api(`/api/conversations/${selectedId}/reply`, {
        method: "POST",
        body: JSON.stringify({
          text: draft,
          origin,
          propuesta: pendingPropuesta,
        }),
      });
      setDraft("");
      setPendingPropuesta(undefined);
      setStatus("Mensaje enviado (simulado). Confirmá en Instagram si hace falta.");
      await loadThread(selectedId);
      await loadConversations();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error al enviar");
    }
  }

  const layoutClass =
    "inbox-layout" +
    (mobileShowChat && selectedId ? " hide-list" : "") +
    (!mobileShowChat || !selectedId ? " hide-chat" : "");

  const blocked = policy?.mode === "blocked";

  return (
    <>
      <h1>Inbox</h1>
      <div className={layoutClass}>
        <section className="panel conv-list">
          <div style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Conversaciones</div>
          {conversations.map((c) => (
            <button
              type="button"
              key={c.id}
              className={`conv-item ${c.no_leidos ? "unread" : ""}`}
              style={{ width: "100%", textAlign: "left", border: "none", background: "none" }}
              onClick={() => pickConversation(c.id)}
            >
              @{c.participante_username}
              {c.no_leidos > 0 && <span className="badge">{c.no_leidos}</span>}
            </button>
          ))}
        </section>

        <section className="panel conv-chat">
          {selectedId ? (
            <>
              <button
                type="button"
                className="btn secondary back-mobile"
                onClick={() => setMobileShowChat(false)}
              >
                ← Volver
              </button>
              <div className="messages">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`bubble ${m.direccion === "entrante" ? "in" : "out"}`}
                  >
                    {m.texto}
                  </div>
                ))}
              </div>
              {policy?.message && (
                <div style={{ padding: "0 1rem" }} className="alert">
                  {policy.message}
                </div>
              )}
              {suggestions.length > 0 && !blocked && (
                <div className="suggestions">
                  {suggestions.map((s) => (
                    <button key={s} type="button" onClick={() => useSuggestion(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
              <div className="composer">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Escribí tu respuesta…"
                  disabled={blocked}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={blocked || !draft.trim()}
                  onClick={() =>
                    send(
                      pendingPropuesta && draft === pendingPropuesta
                        ? "sugerencia_tal_cual"
                        : pendingPropuesta
                          ? "editada"
                          : "escrita",
                    )
                  }
                >
                  Enviar con confirmación
                </button>
                {status && <p style={{ fontSize: "0.85rem", color: "#52525b" }}>{status}</p>}
                <p style={{ fontSize: "0.8rem", color: "#71717a" }}>
                  Nada sale a Instagram sin que toques Enviar.
                </p>
              </div>
            </>
          ) : (
            <p style={{ padding: "1rem" }}>Elegí una conversación.</p>
          )}
        </section>
      </div>
    </>
  );
}