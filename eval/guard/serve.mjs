#!/usr/bin/env node

import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { createGuard, defaultState, loadSpace, Refused } from "./guard.mjs";

const LIMIT = 4 * 1024 * 1024;
const isWrite = (method, path) => method !== "GET" && !path.split("?")[0].endsWith("/query");

export async function serveGuard({ guard, port = 0, log = () => {} }) {
  const seen = { calls: 0, writes: 0, refused: 0, failed: 0, first: null, last: null };
  const server = createServer((request, response) => {
    const chunks = [];
    let size = 0;
    const answer = (status, body) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(typeof body === "string" ? body : JSON.stringify(body));
    };
    request.on("data", (chunk) => { size += chunk.length; if (size <= LIMIT) chunks.push(chunk); });
    request.on("end", async () => {
      const method = request.method ?? "";
      const url = request.url ?? "";
      const port = server.address()?.port;
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(String(request.headers.host ?? "").toLowerCase())) return answer(403, { object: "error", status: 403, code: "wrong_host", message: "the guard answers only requests addressed to 127.0.0.1 or localhost on its own port" });
      if (size > LIMIT) return answer(413, { object: "error", status: 413, code: "too_large", message: "the guard takes a body of 4 MiB at most" });
      if (!url.startsWith("/v1/") || !/^(GET|POST|PATCH|DELETE)$/.test(method)) return answer(404, { object: "error", status: 404, code: "not_a_notion_path", message: "the guard serves /v1/ paths only" });
      const path = url.slice(3);
      let body;
      try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : undefined; }
      catch { return answer(400, { object: "error", status: 400, code: "invalid_json", message: "the body is not JSON" }); }
      const now = Date.now();
      seen.first ??= now;
      try {
        const reply = await guard.call(method, path, body, "(serve.mjs)");
        seen.calls++;
        if (isWrite(method, path)) seen.writes++;
        answer(200, reply);
      } catch (e) {
        if (e instanceof Refused) { seen.refused++; answer(403, { object: "error", status: 403, code: "refused_by_guard", message: e.message }); }
        else if (typeof e?.status === "number") { seen.calls++; seen.failed++; answer(e.status, typeof e.reply === "string" && e.reply !== "" ? e.reply : { object: "error", status: e.status, code: "notion_error" }); }
        else { seen.failed++; log(`NO ANSWER ${method} ${path}`); answer(504, { object: "error", status: 504, code: "guard_no_answer", message: "Notion didn't answer the guard" }); }
      } finally { seen.last = Date.now(); }
    });
  });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", resolve); });
  const address = server.address();
  return {
    base: `http://127.0.0.1:${address.port}/v1`,
    seen,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i === -1 ? null : process.argv[i + 1]; };
  const state = arg("--state") || defaultState();
  const port = Number(arg("--port") ?? 0);
  if (!Number.isInteger(port) || port < 0 || port > 65535) { console.error("usage: serve.mjs [--state <folder>] [--port <n>]"); process.exit(2); }
  if (!process.env.NOTION_TOKEN) { console.error("NOTION_TOKEN is not set"); process.exit(2); }
  try {
    const { root } = loadSpace(state);
    const log = (line) => appendFileSync(join(state, "calls.log"), `${new Date().toISOString()} ${line}\n`);
    const served = await serveGuard({ guard: createGuard({ root, token: process.env.NOTION_TOKEN, log }), port, log });
    console.log(`UB_TEST_NOTION_API=${served.base}`);
    const stop = async () => { await served.close(); process.exit(0); };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
