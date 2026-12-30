import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { compileFunction } from "node:vm";
import * as desktop from "../src/desktopIntegration";
import type { TAcroManManagerPanel } from "../src/managerPanel";
import {
  claimParticipant, createWorkspace, DEFAULT_WORKSPACE_PROFILE, joinWorkspace, loadWorkspace, saveLocalEntries,
} from "../src/workspace";

// Inject the editor host and installation identity only into this panel instance.
// No changes to require.cache, the global module loader or the user's state file.
async function loadPanel(state: desktop.DesktopIntegrationState) {
  const filename = require.resolve("../src/managerPanel");
  const localRequire = createRequire(filename);
  const panelModule = {} as typeof import("../src/managerPanel");
  const load = compileFunction(await readFile(filename, "utf8"), ["exports", "require"], { filename });
  load(panelModule, (name: string) => {
    if (name === "./desktopIntegration") return { ...desktop, readDesktopIntegrationState: async () => state };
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
  const Panel = await loadPanel({ ...desktop.selectionChanges(before), deviceId: randomUUID(), installationId: randomUUID() });
  const panel: TAcroManManagerPanel = Reflect.construct(Panel, [{}, databases, { webview, onDidDispose: listen }]);
  t.after(() => panel.dispose());
  const remove = (uid: string, revision: string) => panel["handleMessage"]({ type: "deleteEntry", uid, revision, actorId: local });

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

test("panel switches by button, preserves a cancelled selection and rejects stale actors even at the same revision", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "tacroman-panel-switch-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const first = await createWorkspace(root, randomUUID(), DEFAULT_WORKSPACE_PROFILE);
  const local = randomUUID();
  const second = await joinWorkspace(root, local);
  await writeFile(join(root, "import.vscode.json"), "[]");
  const profile = { ...DEFAULT_WORKSPACE_PROFILE, id: "local-latex", name: "Custom LaTeX" };
  await writeFile(join(root, "tacroman-render-profiles.json"), JSON.stringify([profile]));
  const state = { ...desktop.selectionChanges(first), deviceId: randomUUID(), installationId: randomUUID() };
  const Panel = await loadPanel(state);
  const messages: { type: string; reason?: string; message?: string }[] = [];
  const listen = () => ({ dispose() {} });
  let cancel = true;
  const databases = {
    onDidChangeDatabase: listen, getWorkspaceError: () => undefined, clearCache() {},
    loadWorkspace: () => loadWorkspace(root, state.participantId),
    switchParticipant: async (revision: string, actor: string) => {
      assert.equal(actor, first.localOwner.installation_id);
      assert.equal(revision, second.revision);
      if (cancel) return false;
      Object.assign(state, desktop.selectionChanges(second));
      return true;
    },
  };
  const webview = { onDidReceiveMessage: listen, postMessage: (message: typeof messages[number]) => messages.push(message) };
  const panel: TAcroManManagerPanel = Reflect.construct(Panel, [{}, databases, { webview, onDidDispose: listen }]);
  t.after(() => panel.dispose());
  const actor = { actorId: first.localOwner.installation_id, revision: second.revision };
  const choose = () => panel["handleMessage"]({ type: "chooseParticipant", ...actor });
  await choose();
  assert.equal(messages.length, 0);
  cancel = false;
  await choose();
  assert.equal(messages.at(-1)?.reason, "selection");
  const selected = await panel["snapshot"]();
  assert.equal(selected.owner.installation_id, local);
  assert.deepEqual(selected.legacyFiles, ["import.vscode.json"]);
  assert.ok(selected.profiles.some((item) => item.id === profile.id));
  const add = { type: "saveEntry", entry: { commandId: "acronym", values: { short: "ABC", long: "Example" } } };
  await panel["handleMessage"]({ ...add, ...actor });
  assert.match(messages.at(-1)?.message ?? "", /workspace changed/);
  const handedOff = await claimParticipant(root, local, randomUUID(), second.revision);
  assert.equal((await panel["snapshot"]()).readOnly, true);
  await panel["handleMessage"]({ ...add, actorId: local, revision: handedOff.revision });
  assert.match(messages.at(-1)?.message ?? "", /Another device/);
  assert.equal((await loadWorkspace(root, local)).localEntries.length, 0);
});

test("native import previews a delta, checks the source and actor again and never overwrites existing entries", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "tacroman-preview-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const actor = randomUUID();
  const first = await createWorkspace(root, actor, DEFAULT_WORKSPACE_PROFILE);
  const local = { uid: "mine", commandId: "acronym", values: { short: "ABC", long: "Original" } };
  const initial = await saveLocalEntries(root, actor, first.revision, [local]);
  const state = { ...desktop.selectionChanges(initial), deviceId: randomUUID(), installationId: randomUUID() };
  const source = { fsPath: join(root, "legacy.vscode.json"), scheme: "file" };
  const content = JSON.stringify([
    { uid: "identical", values: local.values },
    { uid: "changed", values: { short: "ABC", long: "Replacement" } },
    { uid: "new", values: { short: "XYZ", long: "Added" } },
  ]);
  await writeFile(source.fsPath, content);
  const filename = require.resolve("../src/databaseManager");
  const localRequire = createRequire(filename);
  const databaseModule = {} as typeof import("../src/databaseManager");
  const load = compileFunction(await readFile(filename, "utf8"), ["exports", "require"], { filename });
  let beforeAccept: (() => Promise<void>) | undefined;
  let notices = 0;
  load(databaseModule, (name: string) => {
    if (name === "./desktopIntegration") return { ...desktop, readDesktopIntegrationState: async () => state };
    if (name === "./participantPicker") return {};
    if (name === "vscode") return {
      EventEmitter: class { fire() {} dispose() {} },
      workspace: { fs: { readFile: () => readFile(source.fsPath) } },
      window: {
        showInformationMessage: () => { notices++; },
        showWarningMessage: async (_message: string, options: { detail: string }, confirm: string) => {
          assert.match(options.detail, /New \(1\).*XYZ/);
          assert.match(options.detail, /Identical · 1/);
          assert.match(options.detail, /Changed, skipped \(1\).*ABC/);
          if (!beforeAccept) return undefined;
          await beforeAccept();
          return confirm;
        },
      },
    };
    return localRequire(name);
  });
  const manager = new databaseModule.DatabaseManager();
  t.after(() => manager.dispose());
  const compare = () => manager.openWorkspaceFile(source as import("vscode").Uri);
  assert.equal(await compare(), false);
  beforeAccept = () => writeFile(source.fsPath, "[]");
  await assert.rejects(compare(), /source file changed/);
  await writeFile(source.fsPath, content);
  beforeAccept = async () => { state.workspaceParticipants[initial.workspaceId] = randomUUID(); };
  await assert.rejects(compare(), /workspace changed/);
  state.workspaceParticipants[initial.workspaceId] = actor;
  assert.equal((await loadWorkspace(root, actor)).revision, initial.revision);
  beforeAccept = async () => {};
  assert.equal(await compare(), true);
  assert.equal(await compare(), false);
  assert.equal(notices, 1);
  assert.equal(await readFile(source.fsPath, "utf8"), content);
  assert.deepEqual((await loadWorkspace(root, actor)).localEntries, [
    local, { uid: "new", commandId: "acronym", values: { short: "XYZ", long: "Added" } },
  ]);
});

test("Switch Participant still opens the workspace selector after cancelling initial project detection", async (t) => {
  const temp = await mkdtemp(join(tmpdir(), "tacroman-initial-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const statePath = join(temp, "state.json");
  const fallback = join(temp, "default");
  const first = await createWorkspace(join(temp, "project"), randomUUID(), DEFAULT_WORKSPACE_PROFILE);
  const localUri = (fsPath: string) => ({ fsPath, scheme: "file" });
  const project = localUri(first.workspacePath);
  const filename = require.resolve("../src/databaseManager");
  const localRequire = createRequire(filename);
  const databaseModule = {} as typeof import("../src/databaseManager");
  const load = compileFunction(await readFile(filename, "utf8"), ["exports", "require"], { filename });
  let picks = 0;
  let folders = 0;
  load(databaseModule, (name: string) => {
    if (name === "./desktopIntegration") return {
      ...desktop,
      readDesktopIntegrationState: () => desktop.readDesktopIntegrationState(statePath),
      ensureDesktopIntegrationState: (...args: Parameters<typeof desktop.ensureDesktopIntegrationState>) =>
        desktop.ensureDesktopIntegrationState(args[0], statePath, fallback, args[3], args[4]),
      resolveParticipant: (...args: Parameters<typeof desktop.resolveParticipant>) =>
        desktop.resolveParticipant(args[0], args[1], args[2], args[3], args[4], statePath),
      updateDesktopIntegrationState: (...args: Parameters<typeof desktop.updateDesktopIntegrationState>) =>
        desktop.updateDesktopIntegrationState(args[0], statePath, args[2]),
    };
    if (name === "./participantPicker") return {
      pickParticipant: async () => ++picks === 1 ? undefined : { id: first.localOwner.installation_id },
    };
    if (name === "vscode") return {
      EventEmitter: class { fire() {} dispose() {} },
      Uri: { file: localUri },
      workspace: { workspaceFolders: [{ uri: project }], asRelativePath: () => "project" },
      window: { showOpenDialog: () => { folders++; return [project]; }, setStatusBarMessage() {} },
    };
    return localRequire(name);
  });
  const manager = new databaseModule.DatabaseManager();
  t.after(() => manager.dispose());
  await manager.initialize();
  assert.equal(picks, 1);
  assert.equal(await desktop.readDesktopIntegrationState(statePath), undefined);
  assert.equal(await manager.switchParticipant(), true);
  assert.equal(picks, 2);
  assert.equal(folders, 1);
  assert.equal((await manager.loadWorkspace())?.workspaceId, first.workspaceId);
});
