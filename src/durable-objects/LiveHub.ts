import { DurableObject } from "cloudflare:workers";

export class LiveHub extends DurableObject {
  private sockets = new Set<WebSocket>();

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.endsWith("/broadcast") && request.method === "POST") {
      const payload = await request.text();
      for (const ws of this.sockets) {
        try {
          ws.send(payload);
        } catch {
          this.sockets.delete(ws);
        }
      }
      return new Response("ok");
    }

    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.acceptSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  private acceptSocket(ws: WebSocket) {
    ws.accept();
    this.sockets.add(ws);
    ws.addEventListener("close", () => this.sockets.delete(ws));
    ws.addEventListener("error", () => this.sockets.delete(ws));
    ws.send(JSON.stringify({ type: "connected" }));
  }
}

export async function notifyLiveHub(
  namespace: DurableObjectNamespace,
  accountId: string,
  event: Record<string, unknown>,
): Promise<void> {
  const id = namespace.idFromName(accountId);
  const stub = namespace.get(id);
  await stub.fetch("http://internal/broadcast", {
    method: "POST",
    body: JSON.stringify(event),
  });
}