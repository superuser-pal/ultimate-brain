import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { inLanguage } from "../src/text/language.ts";
import { sendsTexts, spaceTexts } from "../src/text/space.ts";

const { hardcoded, usesCatalog } = await import(new URL("../scripts/language-check.mjs", import.meta.url).href);

const CONVERTED = ["src/commands/sync-sends.ts", "src/commands/sync.ts", "src/lib/notion-change.ts", "src/lib/notion-corrections.ts", "src/lib/notion-read.ts"];
const ENGLISH_GONE = ["Submission ID"];

test("the property of the approval that can't be proven is in no file of the Notion space (0181 §4)", () => {
  for (const path of CONVERTED) for (const text of ENGLISH_GONE) assert.ok(!readFileSync(new URL(`../${path}`, import.meta.url), "utf8").includes(text), path);
});

test("the files of the Notion space take their texts from its catalog, and hold none of their own", async () => {
  for (const path of CONVERTED) assert.ok(usesCatalog(readFileSync(new URL(`../${path}`, import.meta.url), "utf8")), path);
  assert.deepEqual((await hardcoded() as Array<{ path: string }>).filter(({ path }) => CONVERTED.includes(path)), []);
});

test("one and many each have their Spanish form, and the space's name stands where English has the key", () => {
  inLanguage("es", () => {
    assert.equal(sendsTexts().kept(1, ""), "1 tarea guardada\n");
    assert.equal(sendsTexts().kept(3, ""), "3 tareas guardadas\n");
    assert.equal(spaceTexts().incomplete("inbox", "Bandeja de entrada", "ready", 1, spaceTexts().no_answer), "La lectura de la base de datos Bandeja de entrada se detuvo antes de la última página (consulta ready, 1 página guardada): Notion no respondió. No se ha planificado nada con ella; vuelve a leer Notion o hazlo con tu agente.");
    assert.equal(spaceTexts().published(1, 1, 1, 1, "", "", null), "1 página escrita en Notion, 1 propiedad tuya conservada, 1 página espera al agente; 1 escritura sin confirmar\n");
  });
  assert.equal(spaceTexts().incomplete("inbox", "Inbox", null, 0, spaceTexts().answered(500)), "The read of the inbox database stopped before its last page (0 pages saved): Notion answered 500. Nothing was planned from it; read Notion again, or through your agent.");
});
