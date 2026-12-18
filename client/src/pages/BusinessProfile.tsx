import { useEffect, useState } from "react";
import { api } from "../api";

const defaultShape = {
  servicios: [{ nombre: "", precio: "" }],
  formas_pago: [] as string[],
  no_ofrecemos: [] as string[],
  tono: "",
  estilo_visual: "",
};

export default function BusinessProfilePage() {
  const [json, setJson] = useState(defaultShape);
  const [pagoInput, setPagoInput] = useState("");
  const [noOfreceInput, setNoOfreceInput] = useState("");
  const [importText, setImportText] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api<typeof defaultShape>("/api/business-profile").then(setJson).catch(() => undefined);
  }, []);

  async function save() {
    await api("/api/business-profile", {
      method: "PUT",
      body: JSON.stringify(json),
    });
    setMsg("Ficha guardada.");
  }

  async function doImport() {
    const trimmed = importText.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("{")) {
      await api("/api/import", {
        method: "POST",
        body: trimmed,
      });
    } else {
      await api("/api/import", {
        method: "POST",
        body: trimmed,
        headers: { "Content-Type": "text/csv" },
      });
    }
    setMsg("Importación lista.");
    const profile = await api<typeof defaultShape>("/api/business-profile");
    setJson(profile);
  }

  return (
    <>
      <h1>Ficha del negocio</h1>
      <section className="panel" style={{ padding: "1rem", marginBottom: "1rem" }}>
        <label>Tono</label>
        <input
          type="text"
          value={json.tono}
          onChange={(e) => setJson({ ...json, tono: e.target.value })}
        />
        <label>Estilo visual</label>
        <input
          type="text"
          value={json.estilo_visual}
          onChange={(e) => setJson({ ...json, estilo_visual: e.target.value })}
        />
        <label>Servicios</label>
        {json.servicios.map((s, i) => (
          <motionless key={`${i}`} style={{ display: "flex", gap: "0.5rem" }}>
            <input
              placeholder="Nombre"
              value={s.nombre}
              onChange={(e) => {
                const servicios = [...json.servicios];
                servicios[i] = { ...servicios[i], nombre: e.target.value };
                setJson({ ...json, servicios });
              }}
            />
            <input
              placeholder="Precio"
              value={s.precio}
              onChange={(e) => {
                const servicios = [...json.servicios];
                servicios[i] = { ...servicios[i], precio: e.target.value };
                setJson({ ...json, servicios });
              }}
            />
          </motionless>
        ))}
        <button
          type="button"
          className="btn secondary"
          onClick={() =>
            setJson({
              ...json,
              servicios: [...json.servicios, { nombre: "", precio: "" }],
            })
          }
        >
          + Servicio
        </button>
        <label>Formas de pago</label>
        <motionless>
          {json.formas_pago.map((p) => (
            <span key={p} style={{ marginRight: "0.5rem" }}>
              {p}
            </span>
          ))}
        </motionless>
        <motionless style={{ display: "flex", gap: "0.5rem" }}>
          <input
            value={pagoInput}
            onChange={(e) => setPagoInput(e.target.value)}
            placeholder="Agregar…"
          />
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              if (!pagoInput.trim()) return;
              setJson({
                ...json,
                formas_pago: [...json.formas_pago, pagoInput.trim()],
              });
              setPagoInput("");
            }}
          >
            Agregar
          </button>
        </motionless>
        <label>Qué no ofrecemos</label>
        <motionless style={{ display: "flex", gap: "0.5rem" }}>
          <input
            value={noOfreceInput}
            onChange={(e) => setNoOfreceInput(e.target.value)}
            placeholder="Agregar…"
          />
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              if (!noOfreceInput.trim()) return;
              setJson({
                ...json,
                no_ofrecemos: [...json.no_ofrecemos, noOfreceInput.trim()],
              });
              setNoOfreceInput("");
            }}
          >
            Agregar
          </button>
        </motionless>
        <button type="button" className="btn" onClick={save}>
          Guardar ficha
        </button>
      </section>

      <section className="panel" style={{ padding: "1rem" }}>
        <h2>Importar ejemplos (CSV o JSON)</h2>
        <p style={{ fontSize: "0.9rem" }}>
          CSV con columnas: tipo, contexto, propuesta, resultado_final, accion, tema
        </p>
        <textarea
          className="field"
          rows={6}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder='{"learning_examples":[...]} o CSV'
        />
        <button type="button" className="btn secondary" onClick={doImport}>
          Importar
        </button>
      </section>
      {msg && <p>{msg}</p>}
    </>
  );
}

function motionless({
  children,
  style,
}: {
  children?: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return <div style={style}>{children}</div>;
}