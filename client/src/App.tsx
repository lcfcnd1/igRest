import { useEffect, useState } from "react";
import { api } from "./api";
import Login from "./pages/Login";
import Inbox from "./pages/Inbox";
import Content from "./pages/Content";
import BusinessProfilePage from "./pages/BusinessProfile";

type Tab = "inbox" | "content" | "profile";

export default function App() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("inbox");

  useEffect(() => {
    api<{ authed: boolean }>("/api/me")
      .then((r) => setAuthed(r.authed))
      .catch(() => setAuthed(false));
  }, []);

  if (authed === null) {
    return (
      <div className="app-shell">
        <main>
          <p>Cargando…</p>
        </main>
      </div>
    );
  }

  if (!authed) {
    return <Login onSuccess={() => setAuthed(true)} />;
  }

  return (
    <div className="app-shell">
      <nav className="tabs">
        <button
          type="button"
          className={tab === "inbox" ? "active linkish" : "linkish"}
          onClick={() => setTab("inbox")}
        >
          Inbox
        </button>
        <button
          type="button"
          className={tab === "content" ? "active linkish" : "linkish"}
          onClick={() => setTab("content")}
        >
          Crear contenido
        </button>
        <button
          type="button"
          className={tab === "profile" ? "active linkish" : "linkish"}
          onClick={() => setTab("profile")}
        >
          Ficha del negocio
        </button>
        <button
          type="button"
          className="linkish"
          style={{ marginLeft: "auto" }}
          onClick={async () => {
            await api("/api/logout", { method: "POST" });
            setAuthed(false);
          }}
        >
          Salir
        </button>
      </nav>
      <main>
        {tab === "inbox" && <Inbox />}
        {tab === "content" && <Content />}
        {tab === "profile" && <BusinessProfilePage />}
      </main>
    </div>
  );
}