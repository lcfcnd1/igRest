const COOKIE_NAME = "panel_session";

async function tokenForPassword(password: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode("panel-session-v1"),
  );
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k) out[k] = decodeURIComponent(v.join("="));
  }
  return out;
}

export async function createSessionCookie(password: string): Promise<string> {
  const token = await tokenForPassword(password);
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`;
}

export async function isAuthenticated(
  req: Request,
  panelPassword: string,
): Promise<boolean> {
  const cookies = parseCookies(req.headers.get("Cookie"));
  const token = cookies[COOKIE_NAME];
  if (!token) return false;
  const expected = await tokenForPassword(panelPassword);
  if (expected.length !== token.length) return false;
  let out = 0;
  for (let i = 0; i < token.length; i++) {
    out |= expected.charCodeAt(i) ^ token.charCodeAt(i);
  }
  return out === 0;
}

export async function requireAuth(
  req: Request,
  env: { PANEL_PASSWORD: string },
): Promise<Response | null> {
  if (await isAuthenticated(req, env.PANEL_PASSWORD)) return null;
  return new Response(JSON.stringify({ error: "No autorizado" }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });
}