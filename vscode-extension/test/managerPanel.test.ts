import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { compileFunction } from "node:vm";
import * as desktop from "../src/desktopIntegration";
import type { TAcroManManagerPanel } from "../src/managerPanel";
import {
  createWorkspace, DEFAULT_WORKSPACE_PROFILE, joinWorkspace, loadWorkspace, saveLocalEntries,
} from "../src/workspace";

// Inject the editor host and installation identity only into this panel instance.
// No changes to require.cache, the global module loader or the user's state file.
async function loadPanel(installationId: string) {
  const filename = require.resolve("../src/managerPanel");
  const localRequire = createRequire(filename);
  const panelModule = {} as typeof import("../src/managerPanel");
  const load = compileFunction(await readFile(filename, "utf8"), ["exports", "require"], { filename });
  load(panelModule, (name: string) => {
    if (name === "./desktopIntegration") return { ...desktop, readDesktopIntegrationState: async () => ({ installationId }) };
    if (name === "vscode") return {
      Uri: { joinPath: () => "default-profiles.json" },
      workspace: { fs: { readFile: async () => Buffer.from("[]") } },
    };
    return localRequire(name);
  });
  return panelModule.TAcroManManagerPanel;
}

test("panel deletes one local conflict variant, rejects foreign and stale requests and keeps errors visible", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "tacroman-panel-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const local = randomUUID();
  const entry = (uid: string) => ({ uid, commandId: "acronym", values: { short: "ABC", long: uid } });
  const first = await createWorkspace(root, local, DEFAULT_WORKSPACE_PROFILE);
  await saveLocalEntries(root, local, first.revision, [entry("mine")]);
  for (const uid of ["second", "third"]) {
    const other = randomUUID();
    const joined = await joinWorkspace(root, other);
    await saveLocalEntries(root, other, joined.revision, [entry(uid)]);
  }

  const before = await loadWorkspace(root, local);
  const messages: { type: string; reason?: string; message?: string }[] = [];
  const listen = () => ({ dispose() {} });
  let cached: typeof before | undefined = before;
  const databases = {
    onDidChangeDatabase: listen, getWorkspaceError: () => undefined,
    loadWorkspace: async () => cached ??= await loadWorkspace(root, local),
    clearCache: () => { cached = undefined; },
  };
  const webview = { onDidReceiveMessage: listen, postMessage: (message: typeof messages[number]) => messages.push(message) };
  const Panel = await loadPanel(local);
  const panel: TAcroManManagerPanel = Reflect.construct(Panel, [{}, databases, { webview, onDidDispose: listen }]);
  t.after(() => panel.dispose());
  const remove = (uid: string, revision: string) => panel["handleMessage"]({ type: "deleteEntry", uid, revision });

  await remove("second", before.revision);
  assert.match(messages.at(-1)?.message ?? "", /read-only/);
  await remove("mine", "obsolete");
  assert.deepEqual(messages.slice(-2).map((item) => item.reason ?? item.type), ["external", "error"]);

  // The host cache still matches the panel, but another writer has updated the fragment.
  const extra = { ...entry("new"), values: { short: "XYZ", long: "new" } };
  const updated = await saveLocalEntries(root, local, before.revision, [entry("mine"), extra]);
  await remove("mine", before.revision);
  assert.match(messages.at(-1)?.message ?? "", /workspace changed/);
  assert.equal((await loadWorkspace(root, local)).revision, updated.revision);

  await remove("mine", updated.revision);
  assert.equal(messages.at(-1)?.reason, "mutation");
  const after = await loadWorkspace(root, local);
  assert.deepEqual(after.localEntries, [extra]);
  assert.deepEqual(after.conflicts[0].variants.map((source) => source.entry.uid).sort(), ["second", "third"]);
});
