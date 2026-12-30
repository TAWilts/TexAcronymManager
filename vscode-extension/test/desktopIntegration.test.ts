import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import test from "node:test";
import {
  checkWritable, databasePathFromIntegrationState, deviceIdentity, participantIdFromIntegrationState,
  readOnlyOnDevice, resolveParticipant, selectionChanges,
  installationIdFromIntegrationState,
  desktopLaunchArguments,
  desktopIntegrationStatePath,
  ensureDesktopIntegrationState,
  launcherFromIntegrationState,
  outputModeFromIntegrationState,
  outputPathFromIntegrationState,
  workspacePathFromIntegrationState,
  updateDesktopIntegrationState,
} from "../src/desktopIntegration";
import {
  createWorkspace, DEFAULT_WORKSPACE_PROFILE, inspectWorkspace, joinWorkspace, loadWorkspace, WorkspaceConflictError,
} from "../src/workspace";

test("starts the desktop application without a selected workspace", () => {
  assert.deepEqual(desktopLaunchArguments(["--profile", "default"], ["--debug"]), [
    "--profile",
    "default",
    "--debug",
  ]);
});

test("passes a selected workspace to the desktop application", () => {
  assert.deepEqual(desktopLaunchArguments([], [], "D:\\Diss\\TAcroMan", "D:\\Diss\\entries.tex"), [
    "--workspace",
    "D:\\Diss\\TAcroMan",
    "--output",
    "D:\\Diss\\entries.tex",
  ]);
});

test("uses one shared TAcroMan directory in the user home", () => {
  assert.equal(
    desktopIntegrationStatePath(
      "win32",
      { APPDATA: "C:\\Users\\Thomas\\AppData\\Roaming" },
      "C:\\Users\\Thomas",
    ),
    path.join("C:\\Users\\Thomas", "TAcroMan", "state.json"),
  );
});

test("reads a valid desktop database path", () => {
  assert.equal(
    databasePathFromIntegrationState({ databasePath: " D:\\Diss\\acronyms.json " }),
    "D:\\Diss\\acronyms.json",
  );
  assert.equal(databasePathFromIntegrationState({ databasePath: "" }), undefined);
  assert.equal(databasePathFromIntegrationState({ last_database_path: "D:\\Legacy\\entries.json" }), undefined);
  assert.equal(databasePathFromIntegrationState(null), undefined);
});

test("reads workspace and installation identity", () => {
  const id = "f3181be7-a1a4-4d4c-8e4d-f24249546e45";
  assert.equal(workspacePathFromIntegrationState({ workspacePath: " D:\\Shared " }), "D:\\Shared");
  assert.equal(installationIdFromIntegrationState({ installationId: id }), id);
  assert.equal(installationIdFromIntegrationState({ installationId: "invalid" }), undefined);
});

test("reads output path and synchronization mode", () => {
  const state = { outputPath: " D:\\Paper\\entries.tex ", outputMode: "project" };
  assert.equal(outputPathFromIntegrationState(state), "D:\\Paper\\entries.tex");
  assert.equal(outputModeFromIntegrationState(state), "project");
  assert.equal(outputModeFromIntegrationState({ outputMode: "invalid" }), undefined);
});

test("creates and updates shared state without VS Code settings", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "tacroman-state-"));
  try {
    const statePath = path.join(temporary, "TAcroMan", "state.json");
    const workspacePath = path.join(temporary, "TAcroMan", "workspace");
    await mkdir(path.dirname(statePath), { recursive: true });
    const projectOutput = path.join(temporary, "paper", "entries.tex");
    const state = await ensureDesktopIntegrationState(projectOutput, statePath, workspacePath);
    assert.equal(state.workspacePath, workspacePath);
    assert.equal(typeof state.installationId, "string");
    assert.equal(typeof state.fragmentPath, "string");
    assert.equal(state.outputPath, projectOutput);
    assert.equal(state.outputMode, "project");
    assert.equal(JSON.parse(await readFile(path.join(workspacePath, ".tacroman-workspace.json"), "utf8")).format, "tacroman-workspace");

    const nextProjectOutput = path.join(temporary, "second-paper", "entries.tex");
    const moved = await ensureDesktopIntegrationState(nextProjectOutput, statePath, workspacePath);
    assert.equal(moved.outputPath, nextProjectOutput);

    await updateDesktopIntegrationState({ outputPath: "custom.tex", outputMode: "custom" }, statePath);
    const updated = JSON.parse(await readFile(statePath, "utf8")) as Record<string, unknown>;
    assert.equal(updated.workspacePath, workspacePath);
    assert.equal(updated.databasePath, undefined);
    assert.equal(updated.outputPath, "custom.tex");
    assert.equal(updated.last_database_path, undefined);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("database output mode always targets entries.tex inside the workspace", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "tacroman-database-output-"));
  try {
    const statePath = path.join(temporary, "TAcroMan", "state.json");
    const workspacePath = path.join(temporary, "TAcroMan", "workspace");
    await mkdir(path.dirname(statePath), { recursive: true });
    await writeFile(statePath, JSON.stringify({
      outputMode: "database",
      outputPath: path.join(temporary, "legacy", "entries.tex"),
    }), "utf8");
    const state = await ensureDesktopIntegrationState(undefined, statePath, workspacePath);
    assert.equal(state.outputPath, path.join(workspacePath, "entries.tex"));
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("reads a valid desktop launcher", () => {
  assert.deepEqual(
    launcherFromIntegrationState({
      launcher: {
        executable: " D:\\TAcroMan\\.venv\\Scripts\\tacroman.exe ",
        args: ["--example"],
      },
    }),
    {
      executable: "D:\\TAcroMan\\.venv\\Scripts\\tacroman.exe",
      args: ["--example"],
    },
  );
});

test("accepts a launcher without explicit args", () => {
  assert.deepEqual(
    launcherFromIntegrationState({ launcher: { executable: "tacroman" } }),
    { executable: "tacroman", args: [] },
  );
});

test("rejects invalid desktop launchers", () => {
  assert.equal(launcherFromIntegrationState({ launcher: null }), undefined);
  assert.equal(launcherFromIntegrationState({ launcher: { executable: "" } }), undefined);
  assert.equal(
    launcherFromIntegrationState({ launcher: { executable: "tacroman", args: [42] } }),
    undefined,
  );
});

test("1.1 migration preserves the participant and remembers a switch only in the selected workspace", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "tacroman-switch-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const statePath = path.join(temp, "state.json");
  const installationId = randomUUID();
  const first = await createWorkspace(path.join(temp, "one"), installationId, DEFAULT_WORKSPACE_PROFILE);
  const second = await createWorkspace(path.join(temp, "two"), installationId, DEFAULT_WORKSPACE_PROFILE);
  await writeFile(statePath, JSON.stringify({ installationId, workspacePath: first.workspacePath, version: 2 }));
  const migrated = await ensureDesktopIntegrationState(undefined, statePath);
  const { deviceId } = deviceIdentity(migrated);
  assert.notEqual(deviceId, installationId);
  assert.equal(migrated.deviceId, deviceId);
  assert.equal(migrated.participantId, installationId);
  const participant = randomUUID();
  const other = await joinWorkspace(first.workspacePath, participant, "Editor");
  const original = await readFile(other.localFragmentPath);
  const changed = await resolveParticipant(other.localFragmentPath, migrated, deviceId, async (info, saved) => {
    assert.equal(info.suggestedId, participant);
    assert.equal(saved, installationId);
    return { id: participant };
  }, false, statePath);
  assert.ok(changed);
  const switched = await updateDesktopIntegrationState(selectionChanges(changed), statePath, migrated);
  assert.equal(switched.installationId, installationId);
  assert.equal(participantIdFromIntegrationState(switched), participant);
  assert.deepEqual(await readFile(other.localFragmentPath), original);
  const next = await resolveParticipant(second.workspacePath, switched, deviceId, async () => assert.fail("unexpected picker"), false, statePath);
  assert.ok(next);
  const moved = await updateDesktopIntegrationState(selectionChanges(next), statePath, switched);
  assert.deepEqual(moved.workspaceParticipants, { [first.workspaceId]: participant, [second.workspaceId]: installationId });
  const restored = await resolveParticipant(first.workspacePath, moved, deviceId, async () => assert.fail("unexpected picker"), false, statePath);
  assert.equal(restored?.localOwner.installation_id, participant);
});

test("cancel, explicit creation, device handoff and read-only reopen never create implicit participant files", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "tacroman-handoff-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, "shared");
  const statePath = path.join(temp, "first.json");
  const otherStatePath = path.join(temp, "second.json");
  const first = await createWorkspace(root, randomUUID(), DEFAULT_WORKSPACE_PROFILE);
  const canceled = await ensureDesktopIntegrationState(undefined, statePath, root, async () => undefined);
  assert.equal(canceled.participantId, undefined);
  await assert.rejects(readFile(statePath), { code: "ENOENT" });
  assert.equal((await inspectWorkspace(root)).revision, first.revision);
  const created = await ensureDesktopIntegrationState(undefined, statePath, root, async () => ({ create: "New" }));
  const id = participantIdFromIntegrationState(created)!;
  assert.notEqual(id, first.localOwner.installation_id);
  const added = await loadWorkspace(root, id);
  assert.equal(added.localOwner.display_name, "New");
  assert.equal(added.fragmentCount, 2);
  const second = await ensureDesktopIntegrationState(undefined, otherStatePath, root, async () => ({ id }));
  const reopened = await ensureDesktopIntegrationState(undefined, statePath);
  const current = await loadWorkspace(root, id);
  assert.equal(reopened.deviceId, created.deviceId);
  assert.notEqual(reopened.deviceId, second.deviceId);
  assert.equal(current.fragmentCount, 2);
  assert.equal(readOnlyOnDevice(current, reopened), true);
  assert.throws(() => checkWritable(current, reopened), /Another device/);
  assert.equal(readOnlyOnDevice(current, second), false);
  assert.throws(() => checkWritable(current, second, current.revision, first.localOwner.installation_id), WorkspaceConflictError);
});

test("a participant switch in another frontend invalidates an open participant picker", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "tacroman-picker-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, "shared");
  const statePath = path.join(temp, "state.json");
  const state = await ensureDesktopIntegrationState(undefined, statePath, root);
  const other = await joinWorkspace(root, randomUUID());
  await assert.rejects(resolveParticipant(root, state, deviceIdentity(state).deviceId, async () => {
    await updateDesktopIntegrationState(selectionChanges(other), statePath);
    return { create: "Discard this stale request" };
  }, true, statePath), WorkspaceConflictError);
  assert.equal((await inspectWorkspace(root)).participants.length, 2);
});

test("first run discovers one local project manifest, never overwrites a choice or creates an unexpected folder", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "tacroman-discovery-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const statePath = path.join(temp, "state.json");
  const fallback = path.join(temp, "default");
  const empty = path.join(temp, "paper");
  await mkdir(empty);
  const primary = await createWorkspace(path.join(temp, "shared"), randomUUID(), DEFAULT_WORKSPACE_PROFILE);
  const other = await createWorkspace(path.join(temp, "other"), randomUUID(), DEFAULT_WORKSPACE_PROFILE);
  const roots = [empty, primary.workspacePath];
  const canceled = await ensureDesktopIntegrationState(undefined, statePath, fallback, async (info) => {
    assert.equal(info.workspaceId, primary.workspaceId);
    return undefined;
  }, roots);
  assert.equal(canceled.workspacePath, undefined);
  assert.equal((await inspectWorkspace(primary.workspacePath)).revision, primary.revision);
  await assert.rejects(ensureDesktopIntegrationState(undefined, statePath, fallback, undefined, [
    ...roots, other.workspacePath,
  ]), /Multiple projects/);
  await assert.rejects(readFile(statePath), { code: "ENOENT" });
  const selected = await ensureDesktopIntegrationState(undefined, statePath, fallback, async () => ({
    id: primary.localOwner.installation_id,
  }), roots);
  assert.equal(selected.workspaceId, primary.workspaceId);
  const restored = await ensureDesktopIntegrationState(undefined, statePath, fallback, async () => {
    assert.fail("Saved selection must take precedence");
  }, [other.workspacePath]);
  assert.equal(restored.workspaceId, primary.workspaceId);
  await assert.rejects(readFile(fallback), { code: "ENOENT" });
  const firstRun = await ensureDesktopIntegrationState(undefined, path.join(temp, "fresh.json"), fallback, undefined, [empty]);
  assert.equal(firstRun.workspacePath, fallback);
  await assert.rejects(readFile(path.join(empty, ".tacroman-workspace.json")), { code: "ENOENT" });
});
