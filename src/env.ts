export interface Env {
  DB: D1Database;
  LIVE_HUB: DurableObjectNamespace;
  ASSETS: Fetcher;
  PANEL_PASSWORD: string;
  ZERNIO_API_KEY: string;
  ZERNIO_WEBHOOK_SECRET: string;
  AI_API_KEY?: string;
}

export const DEFAULT_ACCOUNT_ID = "acc_demo";