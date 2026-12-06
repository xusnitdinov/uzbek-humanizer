import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveTargets } from "../cli/lib/init.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bin = path.join(repoRoot, "cli/bin/uzhumanizer.js");

function run(args, cwd) {
  const res = spawnSync(process.execPath, [bin, ...args], {
    cwd,
    encoding: "utf8",
  });
  assert.equal(res.status, 0, `${args.join(" ")}\n${res.stderr}\n${res.stdout}`);
  return res.stdout;
}

function skillFiles(root) {
  const out = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(abs);
      else if (ent.name === "SKILL.md") out.push(path.relative(root, abs));
    }
  }
  walk(root);
  return out.sort();
}

test("grok aliases resolve to the same targets as cursor", () => {
  for (const globalInstall of [false, true]) {
    const cursor = resolveTargets("cursor", globalInstall);
    assert.deepEqual(resolveTargets("grok", globalInstall), cursor);
    assert.deepEqual(resolveTargets("grok-build", globalInstall), cursor);
    for (const t of cursor) {
      assert.equal(t.ai, "cursor");
      assert.doesNotMatch(t.base.split(path.sep).join("/"), /(^|\/)\.grok(\/|$)/);
    }
  }
  assert.deepEqual(
    resolveTargets("cursor", false).map((t) => t.base),
    [".cursor/skills", ".agents/skills"]
  );
  const globalBases = resolveTargets("cursor", true).map((t) => t.base);
  assert.equal(globalBases.length, 1);
  assert.match(globalBases[0].split(path.sep).join("/"), /\/\.cursor\/skills$/);
});

test("help labels cursor as Grok Build (Cursor)", () => {
  const out = run(["--help"], repoRoot);
  assert.match(out, /cursor is Grok Build \(Cursor\)/);
  assert.match(out, /grok and grok-build/);
  assert.match(out, /uzhumanizer init --ai cursor/);
  assert.match(out, /uzhumanizer init --ai grok/);
});

test("init --ai grok and grok-build install the same project paths as cursor", () => {
  const installs = ["cursor", "grok", "grok-build"].map((ai) => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), `uzh-${ai}-`));
    try {
      run(["init", "--ai", ai], cwd);
      const files = skillFiles(cwd);
      assert.ok(files.includes(path.join(".cursor", "skills", "uzbek-humanizer", "SKILL.md")));
      assert.ok(files.includes(path.join(".cursor", "skills", "uzbek-humanize", "SKILL.md")));
      assert.ok(files.includes(path.join(".agents", "skills", "uzbek-humanizer", "SKILL.md")));
      assert.ok(files.includes(path.join(".agents", "skills", "uzbek-humanize", "SKILL.md")));
      assert.equal(fs.existsSync(path.join(cwd, ".grok")), false);
      run(["uninstall", "--ai", ai], cwd);
      assert.deepEqual(skillFiles(cwd), []);
      return files;
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  });
  assert.deepEqual(installs[1], installs[0]);
  assert.deepEqual(installs[2], installs[0]);
});
