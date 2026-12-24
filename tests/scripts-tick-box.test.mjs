import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { command, fakeCommands, source, test } from "./scripts-helpers.mjs";

const BODY = "## What changed\n\nText with $& and `code`, é and 日本.  \n\n## Acceptance\n- [x] Done before — by hand\n- [ ] The first box\n- [ ] The second box `a`  \n\n## Checks\n- [ ] Leak check passes\n\n<!-- last -->\n";
const ENDPOINT = `api ${new URL(JSON.parse(readFileSync(join(source, "package.json"), "utf8")).repository.url.replace(/^git\+/, "")).pathname.replace(/^\/(.+)\.git$/, "repos/$1/pulls/12")}`;

function pullRequest(t, replies, { onWrite = "" } = {}) {
  const root = mkdtempSync(join(tmpdir(), "ultimate-brain-tick-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  replies.forEach((reply, index) => writeFileSync(join(root, `read-${index + 1}`), typeof reply === "string" ? reply : JSON.stringify(reply)));
  const path = fakeCommands(root, {
    gh: `cd '${root}'
    case "$*" in
      "${ENDPOINT}")
        n=$(cat reads 2>/dev/null || echo 0); n=$((n+1)); echo $n > reads
        if [ -f "read-$n" ]; then cat "read-$n"; elif [ -f written ]; then cat written; else echo "HTTP 502" >&2; exit 1; fi ;;
      "${ENDPOINT.replace("api ", "api --method PATCH ")} --input -") cat > written; ${onWrite} ;;
      *) echo "unexpected gh $*" >&2; exit 99 ;;
    esac`,
  });
  const tickAll = (boxes, { script = join(source, "scripts/tick-box.mjs"), cwd = root } = {}) => {
    const env = { ...process.env, PATH: path };
    delete env.UB_ROOT;
    return spawnSync(process.execPath, [script, "12", ...boxes], { cwd, encoding: "utf8", env });
  };
  const tick = (text, evidence, options) => tickAll([text, evidence], options);
  const written = () => existsSync(join(root, "written")) ? JSON.parse(readFileSync(join(root, "written"), "utf8")) : undefined;
  return { root, tick, tickAll, written };
}

function assertRefused(pr, result, reason) {
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^#12: nothing written: /);
  assert.match(result.stderr, reason);
  assert.equal(pr.written(), undefined);
}

for (const [name, body] of [["LF", BODY], ["CRLF", BODY.replaceAll("\n", "\r\n")], ["no last line end", BODY.slice(0, BODY.indexOf("  \n\n## Checks"))]]) {
  test(`tick-box ticks one box and keeps every other byte (${name}) (CC-569)`, (t) => {
    const pr = pullRequest(t, [{ body }, { body }]);
    const result = pr.tick("second box", "test \"$& $1\", `npm test`: 3 pass");
    assert.equal(result.status, 0, result.stderr);
    const line = body.split(/\r?\n/).find((candidate) => candidate.includes("second box"));
    const expected = body.split(line).join(`${line.replace("[ ]", "[x]")} — test "$& $1", \`npm test\`: 3 pass`);
    assert.deepEqual(pr.written(), { body: expected });
    assert.match(result.stdout, /^#12: ticked\n- \[x\] The second box/);
  });
}

test("tick-box writes nothing when a read fails, is no JSON or is empty (CC-569)", (t) => {
  for (const [replies, reason] of [
    [[], /cannot read the description: HTTP 502/],
    [["not json"], /not JSON/],
    [[{ body: null }], /reads as empty/],
    [[{ body: "" }], /reads as empty/],
    [[{ body: " \r\n" }], /reads as empty/],
    [[{ body: BODY }], /cannot read the description: HTTP 502/],
    [[{ body: BODY }, { body: "" }], /reads as empty/],
  ]) {
    const pr = pullRequest(t, replies);
    assertRefused(pr, pr.tick("first box", "a test"), reason);
  }
});

test("tick-box writes nothing when no open box or more than one matches (CC-569)", (t) => {
  for (const [text, reason] of [
    ["third box", /no open box holds "third box"/],
    ["Done before", /no open box/],
    ["Text with", /no open box/],
    ["box", /2 open boxes hold "box"[^]*- \[ \] The first box\n- \[ \] The second box/],
  ]) {
    const pr = pullRequest(t, [{ body: BODY }, { body: BODY }]);
    assertRefused(pr, pr.tick(text, "a test"), reason);
  }
});

test("tick-box writes nothing when the evidence is empty or holds a line break (CC-569)", (t) => {
  for (const [evidence, reason] of [["", /evidence is empty/], ["  ", /evidence is empty/], ["one\ntwo", /line break/], ["one\rtwo", /line break/]]) {
    const pr = pullRequest(t, [{ body: BODY }, { body: BODY }]);
    assertRefused(pr, pr.tick("first box", evidence), reason);
  }
});

test("tick-box asks for a box's text (CC-569)", (t) => {
  const pr = pullRequest(t, [{ body: BODY }, { body: BODY }]);
  const result = pr.tick(" ", "a test");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^Usage:/);
  assert.equal(pr.written(), undefined);
});

test("tick-box does not overwrite a description that changed between its two reads (CC-569)", (t) => {
  const pr = pullRequest(t, [{ body: BODY }, { body: `${BODY}A new line\n` }]);
  assertRefused(pr, pr.tick("first box", "a test"), /changed since it was read/);
});

test("tick-box reports a failed write and one that reads back differently (CC-569)", (t) => {
  const failed = pullRequest(t, [{ body: BODY }, { body: BODY }], { onWrite: "echo 'HTTP 403' >&2; exit 1" }).tick("first box", "a test");
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /the write failed[^]*HTTP 403/);
  for (const [after, reason] of [[{ body: BODY }, /reads back differently/], [{ body: "" }, /written, but not checked: the description reads as empty/]]) {
    const result = pullRequest(t, [{ body: BODY }, { body: BODY }, after]).tick("first box", "a test");
    assert.equal(result.status, 1);
    assert.match(result.stderr, reason);
    assert.equal(result.stdout, "");
  }
});

test("tick-box ticks several boxes in one write (CC-676)", (t) => {
  const pr = pullRequest(t, [{ body: BODY }, { body: BODY }]);
  const result = pr.tickAll(["Leak check", "CI on the head", "first box", "a \"$& $1\" test", "second box", "another [ ] box"]);
  assert.equal(result.status, 0, result.stderr);
  const body = BODY.replace("- [ ] The first box", () => '- [x] The first box — a "$& $1" test').replace("- [ ] The second box `a`  ", "- [x] The second box `a`   — another [ ] box").replace("- [ ] Leak check passes", "- [x] Leak check passes — CI on the head");
  assert.deepEqual(pr.written(), { body });
  assert.equal(readFileSync(join(pr.root, "reads"), "utf8").trim(), "3");
  assert.equal(result.stdout.split("\n").filter((line) => line.startsWith("- [x]")).length, 3);
});

test("tick-box writes no box when one of several can't be ticked (CC-676)", (t) => {
  for (const [boxes, reason] of [
    [["first box", "a test", "third box", "a test"], /no open box holds "third box"/],
    [["first box", "a test", "first box", "again"], /no open box holds "first box"/],
    [["Leak check", "a test", "box", "a test"], /2 open boxes hold "box"/],
    [["first box", "a test", "second box", " "], /evidence is empty for "second box"/],
    [["first box", "one\ntwo", "second box", "a test"], /line break for "first box"/],
  ]) {
    const pr = pullRequest(t, [{ body: BODY }, { body: BODY }]);
    assertRefused(pr, pr.tickAll(boxes), reason);
  }
  for (const boxes of [[], ["first box"], ["first box", "a test", "second box"], ["first box", "a test", " ", "a test"]]) {
    const pr = pullRequest(t, [{ body: BODY }, { body: BODY }]);
    const result = pr.tickAll(boxes);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /^Usage:/);
    assert.equal(pr.written(), undefined);
  }
});

test("tick-box does the same from a Git repository, from another folder and from the files the reviewer takes (CC-569)", (t) => {
  const instructions = readFileSync(join(source, ".claude/agents/pr-reviewer.md"), "utf8");
  const taken = /git archive origin\/main (.+?) \|/.exec(instructions)[1].split(" ");
  const results = ["repository", "plain", "taken"].map((kind) => {
    const pr = pullRequest(t, [{ body: BODY }, { body: BODY }]);
    const cwd = join(pr.root, "elsewhere");
    mkdirSync(cwd);
    if (kind === "repository") command(cwd, ["init", "-q"]);
    if (kind === "taken") for (const file of taken) {
      mkdirSync(dirname(join(pr.root, "copy", file)), { recursive: true });
      cpSync(join(source, file), join(pr.root, "copy", file));
    }
    const script = kind === "taken" ? join(pr.root, "copy/scripts/tick-box.mjs") : undefined;
    const { status, stdout, stderr } = pr.tick("first box", "a test", { cwd, script });
    return { status, stdout, stderr, written: pr.written() };
  });
  assert.equal(results[0].status, 0, results[0].stderr);
  assert.deepEqual(results[1], results[0]);
  assert.deepEqual(results[2], results[0]);
  assert.doesNotMatch(instructions, /gh pr edit/);
});
