import { describe, expect, it } from "vitest";
import { getReplyPolicy, canSendWithOrigin } from "../src/lib/meta-rules";
import { shouldGenerateSuggestions } from "../src/lib/ai-filter";
import { verifyWebhookSignature } from "../src/lib/crypto";

describe("meta messaging rules", () => {
  it("allows normal replies within 24h", () => {
    const recent = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    expect(getReplyPolicy(recent).mode).toBe("normal");
    expect(
      canSendWithOrigin(getReplyPolicy(recent), "sugerencia_tal_cual"),
    ).toBe(true);
  });

  it("requires human agent between 24h and 7d", () => {
    const t = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const policy = getReplyPolicy(t);
    expect(policy.mode).toBe("human_agent_only");
    expect(canSendWithOrigin(policy, "sugerencia_tal_cual")).toBe(false);
    expect(canSendWithOrigin(policy, "escrita")).toBe(true);
  });

  it("blocks after 7 days", () => {
    const t = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
    expect(getReplyPolicy(t).mode).toBe("blocked");
  });
});

describe("AI pre-filter", () => {
  it("skips emoji-only", () => {
    expect(shouldGenerateSuggestions("👍")).toBe(false);
  });
  it("allows product questions", () => {
    expect(shouldGenerateSuggestions("¿Cuánto sale el servicio básico?")).toBe(
      true,
    );
  });
});

describe("webhook signature", () => {
  it("accepts valid HMAC", async () => {
    const secret = "webhook-dev-secret";
    const body = '{"event_id":"e1","type":"ping"}';
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sig = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(body),
    );
    const hex = [...new Uint8Array(sig)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    expect(await verifyWebhookSignature(secret, body, hex)).toBe(true);
    expect(await verifyWebhookSignature(secret, body, "bad")).toBe(false);
  });
});