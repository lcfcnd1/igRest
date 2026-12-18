import { useState } from "react";
import { api } from "../api";

interface ContentOption {
  overlayText: string;
  imagePrompt: string;
}

export default function Content() {
  const [tipo, setTipo] = useState<"historia" | "post">("historia");
  const [tema, setTema] = useState("");
  const [requestId, setRequestId] = useState<string | null>(null);
  const [options, setOptions] = useState<ContentOption[]>([]);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState("");

  async function generate() {
    setMsg("");
    const res = await api<{ id: string; options: ContentOption[] }>(
      "/api/content/generate",
      {
        method: "POST",
        body: JSON.stringify({ tipo, tema: tema || undefined }),
      },
    );
    setRequestId(res.id);
    setOptions(res.options.slice(0, 5));
    setEdits({});
  }

  async function choose(index: number, action: "tal_cual" | "editada" | "escrita") {
    if (!requestId) return;
    const finalOverlay = edits[index] ?? options[index]?.overlayText;
    await api(`/api/content/${requestId}/choose`, {
      method: "POST",
      body: JSON.stringify({ index, finalOverlay, action }),
    });
    setMsg("Guardamos tu elección como ejemplo de aprendizaje.");
  }

  function copyPrompt(text: string) {
    navigator.clipboard.writeText(text).then(() => setMsg("Prompt copiado."));
  }

  return (
    <>
      <h1>Crear contenido</h1>
      <Card>
        <label htmlFor="tipo">Formato</label>
        <select id="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as "historia" | "post")}>
          <option value="historia">Historia (9:16)</option>
          <option value="post">Post (4:5)</option>
        </select>
        <label htmlFor="tema">Tema (opcional)</label>
        <input
          id="tema"
          type="text"
          placeholder="Ej.: promoción de temporada"
          value={tema}
          onChange={(e) => setTema(e.target.value)}
        />
        <button type="button" className="btn" onClick={generate}>
          Generar opciones
        </button>
      </Card>

      {options.map((opt, i) => (
        <div key={opt.overlayText} className="panel option-card">
          <strong>Texto sobre la imagen</strong>
          <input
            type="text"
            className="field"
            value={edits[i] ?? opt.overlayText}
            onChange={(e) => setEdits({ ...edits, [i]: e.target.value })}
          />
          <strong>Prompt de imagen</strong>
          <pre className="code-block">{opt.imagePrompt}</pre>
          <motionless style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button type="button" className="btn secondary" onClick={() => copyPrompt(opt.imagePrompt)}>
              Copiar prompt
            </button>
            <button
              type="button"
              className="btn"
              onClick={() =>
                choose(
                  i,
                  edits[i] && edits[i] !== opt.overlayText ? "editada" : "tal_cual",
                )
              }
            >
              Usar esta opción
            </button>
          </motionless>
        </div>
      ))}
      {msg && <p>{msg}</p>}
    </>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <motionless className="panel" style={{ padding: "1rem", marginBottom: "1rem" }}>{children}</motionless>;
}

function motionless({
  children,
  className,
  style,
}: {
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={className} style={style}>
      {children}
    </div>
  );
}