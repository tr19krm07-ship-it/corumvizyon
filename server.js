import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getNews } from "./server/news.ts";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable("x-powered-by");

app.get("/api/health", (_request, response) => response.json({ status: "ok" }));
app.get("/api/news", async (request, response) => {
  response.set("Cache-Control", "no-store");
  try {
    const result = await getNews(request.query.refresh === "1");
    response.json(result);
  } catch (error) {
    console.error("[News] Haber akışları hazırlanamadı:", error);
    response.status(502).json({ error: "Haber kaynaklarına şu anda ulaşılamıyor." });
  }
});

app.get("/", (_request, response) => response.sendFile(path.join(currentDir, "index.html")));
app.get("/style.css", (_request, response) => response.sendFile(path.join(currentDir, "style.css")));
app.get("/app.js", (_request, response) => response.sendFile(path.join(currentDir, "app.js")));
app.use((_request, response) => response.status(404).send("Sayfa bulunamadı."));

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT geçersiz");
app.listen(port, "0.0.0.0", () => console.log(`ÇorumVizyon ${port} portunda çalışıyor.`));
