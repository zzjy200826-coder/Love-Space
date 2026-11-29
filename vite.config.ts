import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const readRequestBody = (request: import("node:http").IncomingMessage) =>
  new Promise<string>((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_500_000) {
        reject(new Error("Request body is too large."));
        request.destroy();
      }
    });
    request.on("end", () => resolve(body));
    request.on("error", reject);
  });

const sendJson = (response: import("node:http").ServerResponse, statusCode: number, data: unknown) => {
  response.statusCode = statusCode;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.end(JSON.stringify(data));
};

const deepSeekProxy = (mode: string): Plugin => {
  const handler = async (
    request: import("node:http").IncomingMessage,
    response: import("node:http").ServerResponse,
    next: () => void
  ) => {
    if (request.url !== "/api/deepseek/chat") {
      next();
      return;
    }

    if (request.method !== "POST") {
      sendJson(response, 405, { error: "Method not allowed." });
      return;
    }

    const env = loadEnv(mode, process.cwd(), "");
    const apiKey = env.DEEPSEEK_API_KEY || process.env.DEEPSEEK_API_KEY;
    const model = env.DEEPSEEK_MODEL || process.env.DEEPSEEK_MODEL || "deepseek-chat";

    if (!apiKey) {
      sendJson(response, 500, { error: "DEEPSEEK_API_KEY is not configured." });
      return;
    }

    try {
      const rawBody = await readRequestBody(request);
      const body = JSON.parse(rawBody || "{}") as {
        messages?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
        temperature?: number;
        max_tokens?: number;
        response_format?: { type: "json_object" };
      };

      if (!Array.isArray(body.messages) || !body.messages.length) {
        sendJson(response, 400, { error: "messages is required." });
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60_000);
      const upstream = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          messages: body.messages,
          temperature: body.temperature ?? 0.35,
          max_tokens: Math.min(body.max_tokens ?? 3200, 8192),
          response_format: body.response_format ?? { type: "json_object" },
          stream: false
        })
      });
      clearTimeout(timeout);

      const upstreamText = await upstream.text();
      if (!upstream.ok) {
        sendJson(response, upstream.status, { error: upstreamText || "DeepSeek API request failed." });
        return;
      }

      const upstreamJson = JSON.parse(upstreamText) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      sendJson(response, 200, { content: upstreamJson.choices?.[0]?.message?.content ?? "" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "DeepSeek proxy failed.";
      sendJson(response, 500, { error: message });
    }
  };

  return {
    name: "love-space-deepseek-proxy",
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    }
  };
};

const privatePublicDir = fileURLToPath(new URL("./public", import.meta.url));
const localSeed = fileURLToPath(new URL("./src/seedData.local.ts", import.meta.url));
const pagesFunctionPath = fileURLToPath(new URL("./functions/api/[[route]].js", import.meta.url));
const privateStaticFiles = [
  "fonts/OFL-Cormorant.txt",
  "fonts/OFL-WenKai.txt",
  "fonts/OFL-XiaoWei.txt",
  "fonts/exhibit-cormorant-italic.woff2",
  "fonts/exhibit-cormorant-normal.woff2",
  "fonts/exhibit-display.woff2",
  "fonts/exhibit-wenkai-accent.woff2",
  "fonts/exhibit-wenkai.woff2",
  "icons/love-space-icon.svg",
  "textures/silver-grain.png",
  "manifest.webmanifest",
  "robots.txt"
];
const localOnlyFile = /(?:^|\/)(?:(?:seedData\.local|realPhotoLibrary)\.tsx?(?:$|\?)|public\/love-photo(?:s|-thumbs)\/)/;

function privateBuildAssets(pagesMode: boolean): Plugin {
  return {
    name: "love-space-private-build",
    apply: "build",
    generateBundle(_output, bundle) {
      for (const output of Object.values(bundle)) {
        const sourceFiles = output.type === "chunk" ? Object.keys(output.modules) : output.originalFileNames;
        if (sourceFiles.some((file) => localOnlyFile.test(file.replaceAll("\\", "/")))) {
          this.error("A local-only dataset or image was included in the private build.");
        }
      }

      if (!lstatSync(privatePublicDir).isDirectory()) this.error("Invalid public directory.");
      for (const fileName of privateStaticFiles) {
        const sourcePath = resolve(privatePublicDir, fileName);
        if (!lstatSync(dirname(sourcePath)).isDirectory() || !lstatSync(sourcePath).isFile()) {
          this.error(`Invalid static file: ${fileName}`);
        }
        this.emitFile({ type: "asset", fileName, source: readFileSync(sourcePath) });
      }

      if (pagesMode) {
        const api = readFileSync(pagesFunctionPath, "utf8");
        const settings = {
          "_routes.json": JSON.stringify({ version: 1, include: ["/api/*"], exclude: [] }) + "\n",
          "_redirects": "/admin / 200\n/admin/ / 200\n",
          "_worker.js": api + `\nexport default {
  fetch(request, env) {
    return new URL(request.url).pathname.startsWith("/api/")
      ? onRequest({ request, env })
      : env.ASSETS.fetch(request);
  }
};\n`,
          "_headers": [
            "/*",
            "  X-Robots-Tag: noindex, nofollow",
            "  Referrer-Policy: no-referrer",
            "  X-Content-Type-Options: nosniff",
            "  X-Frame-Options: DENY",
            "  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
            "/",
            "  Cache-Control: no-store",
            "/admin",
            "  Cache-Control: no-store",
            "/admin/",
            "  Cache-Control: no-store"
          ].join("\n") + "\n",
          "404.html": '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>页面不存在 · Love Space</title><h1>页面不存在</h1><a href="/">返回空间</a></html>\n'
        };
        for (const [fileName, source] of Object.entries(settings)) {
          this.emitFile({ type: "asset", fileName, source });
        }
      } else {
        this.emitFile({ type: "asset", fileName: ".love-space-private-build", source: "love-space-private-v1\n" });
      }
    }
  };
}

export default defineConfig(({ mode, command, isPreview }) => {
  const pagesMode = mode === "pages";
  const privateMode = mode === "private" || pagesMode;
  if (privateMode && command === "serve" && !isPreview) {
    throw new Error("The private profile only serves built files. Build before starting the private server.");
  }

  return {
    plugins: [react(), privateMode ? privateBuildAssets(pagesMode) : deepSeekProxy(mode)],
    ...(privateMode ? {
      envDir: false as const,
      envPrefix: [],
      publicDir: false as const
    } : existsSync(localSeed) ? {
      resolve: { alias: { "./seedData.private": localSeed } }
    } : {}),
    build: {
      ...(privateMode ? { outDir: pagesMode ? "dist-pages" : "dist-private", sourcemap: false, emptyOutDir: true } : {}),
      chunkSizeWarningLimit: 650,
      rollupOptions: {
        output: {
          manualChunks: {
            "vendor-3d": ["three"],
            "vendor-motion": ["motion"]
          }
        }
      }
    },
    server: {
      port: 5188
    }
  };
});
