import 'dotenv/config';
import express from "express";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";
import { appRouter } from "./routers";
import { createContext, trpcExpress } from "./_core/trpc";
import { discordOauthRedirect, discordOauthCallback } from "./routes/oauth";
import { botApiRouter } from "./routes/botApi";
import { mpWebhookRouter } from "./routes/mpWebhook";
import { ENV } from "./_core/env";
import { getSessionCookieOptions } from "./_core/cookies";
import { COOKIE_NAME } from "../shared/const";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const server = createServer(app);

  // ── Body parsing ────────────────────────────────────────────────────────────
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  // ── Discord OAuth2 ──────────────────────────────────────────────────────────
  // /api/oauth/discord  → redirect to Discord authorization page
  // /api/oauth/callback → Discord redirects back here with ?code=
  app.get("/api/oauth/discord", discordOauthRedirect);
  app.get("/api/oauth/callback", discordOauthCallback);

  // ── Logout ──────────────────────────────────────────────────────────────────
  app.post("/api/oauth/logout", (req, res) => {
    res.clearCookie(COOKIE_NAME, { ...getSessionCookieOptions(req), maxAge: -1 });
    res.json({ ok: true });
  });

  // ── Internal bot API (protected by x-bot-secret header) ────────────────────
  app.use("/api/bot", botApiRouter);

  // ── Mercado Pago webhook (public — MP needs to reach this) ─────────────────
  app.use("/api/mp", mpWebhookRouter);

  // ── tRPC API ────────────────────────────────────────────────────────────────
  app.use(
    "/api/trpc",
    trpcExpress.createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  // ── Static files (production only) ─────────────────────────────────────────
  if (ENV.nodeEnv === "production") {
    const staticPath = path.resolve(__dirname, "public");
    app.use(express.static(staticPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(staticPath, "index.html"));
    });
  } else {
    // In development, proxy ALL non-API requests to Vite dev server (port 5173)
    const http = await import("http");
    app.use((req, res, next) => {
      if (req.url?.startsWith("/api/")) return next();
      const proxyReq = http.request(
        {
          hostname: "127.0.0.1",
          port: 5173,
          path: req.url,
          method: req.method,
          headers: { ...req.headers, host: "localhost:5173" },
        },
        (proxyRes) => {
          res.writeHead(proxyRes.statusCode ?? 200, proxyRes.headers);
          proxyRes.pipe(res, { end: true });
        }
      );
      proxyReq.on("error", () => {
        res.status(502).send("Frontend (Vite) nao esta rodando na porta 5173");
      });
      req.pipe(proxyReq, { end: true });
    });
  }

  const port = Number(ENV.port) || 3000;

  server.listen(port, () => {
    console.log(`[Server] Running on http://localhost:${port}/`);
    console.log(`[Server] Discord login → http://localhost:${port}/api/oauth/discord`);
    console.log(`[Server] tRPC          → http://localhost:${port}/api/trpc`);
    console.log(`[Server] Bot API       → http://localhost:${port}/api/bot`);
  });
}

startServer().catch(console.error);
