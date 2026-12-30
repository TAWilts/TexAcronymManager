import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import {
  claimParticipant, createWorkspace, DEFAULT_WORKSPACE_PROFILE, inspectWorkspace,
  joinWorkspace, loadWorkspace, MANIFEST_FILENAME, WorkspaceConflictError, WorkspaceSnapshot,
} from "./workspace";

export type OutputMode = "project" | "database" | "custom";

export interface DesktopLauncher {
  executable: string;
  args: string[];
}

export interface DesktopIntegrationState {
  version?: unknown;
  workspacePath?: unknown;
  fragmentPath?: unknown;
  installationId?: unknown;
  deviceId?: unknown;
  participantId?: unknown;
  workspaceId?: unknown;
  workspaceParticipants?: unknown;
  databasePath?: unknown;
  legacyDatabasePath?: unknown;
  outputPath?: unknown;
  outputMode?: unknown;
  profilesPath?: unknown;
  selectedProfileId?: unknown;
  language?: unknown;
  renderProfile?: unknown;
  launcher?: unknown;
  [key: string]: unknown;
}

export function desktopLaunchArguments(
  launcherArguments: readonly string[],
  extraArguments: readonly string[],
  workspacePath?: string,
  outputPath?: string,
): string[] {
  const databaseArguments = workspacePath ? ["--workspace", workspacePath] : [];
  const outputArguments = outputPath ? ["--output", outputPath] : [];
  return [...launcherArguments, ...extraArguments, ...databaseArguments, ...outputArguments];
}

export function tacromanUserDirectory(home: string = os.homedir()): string {
  return path.join(home, "TAcroMan");
}

export function desktopIntegrationStatePath(
  _platform: NodeJS.Platform = process.platform,
  _env: NodeJS.ProcessEnv = process.env,
  home: string = os.homedir(),
): string {
  return path.join(tacromanUserDirectory(home), "state.json");
}

export function defaultWorkspacePath(home: string = os.homedir()): string {
  return path.join(tacromanUserDirectory(home), "workspace");
}

function objectState(raw: unknown): DesktopIntegrationState | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return undefined;
  }
  return raw as DesktopIntegrationState;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function workspacePathFromIntegrationState(raw: unknown): string | undefined {
  return nonEmptyString(objectState(raw)?.workspacePath);
}

export function fragmentPathFromIntegrationState(raw: unknown): string | undefined {
  return nonEmptyString(objectState(raw)?.fragmentPath);
}

function uuid(value: unknown): string | undefined {
  return typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)
    ? value.toLowerCase() : undefined;
}

export function installationIdFromIntegrationState(raw: unknown): string | undefined {
  return uuid(objectState(raw)?.installationId);
}

function participantForWorkspace(state: DesktopIntegrationState, workspaceId?: string): string | undefined {
  const choices = objectState(state.workspaceParticipants);
  if (workspaceId && choices && workspaceId in choices) return uuid(choices[workspaceId]);
  if (state.workspaceId === workspaceId && state.participantId) return uuid(state.participantId);
  return installationIdFromIntegrationState(state);
}

export function participantIdFromIntegrationState(state?: DesktopIntegrationState): string | undefined {
  return state && participantForWorkspace(state, uuid(state.workspaceId));
}

export function deviceIdentity(state: DesktopIntegrationState = {}) {
  // 1.1 linked ownership to installationId. Preserve it for migration only.
  return {
    installationId: installationIdFromIntegrationState(state) ?? randomUUID(),
    deviceId: uuid(state.deviceId) ?? randomUUID(),
  };
}

export function selectionChanges(workspace: WorkspaceSnapshot) {
  const participantId = workspace.localOwner.installation_id;
  return {
    workspacePath: workspace.workspacePath,
    workspaceId: workspace.workspaceId,
    fragmentPath: workspace.localFragmentPath,
    participantId,
    workspaceParticipants: { [workspace.workspaceId]: participantId },
  };
}

export function readOnlyOnDevice(workspace: WorkspaceSnapshot, state?: DesktopIntegrationState): boolean {
  const participant = workspace.participants.find((item) => item.id === workspace.localOwner.installation_id);
  return !participant || !uuid(state?.deviceId) || Boolean(participant.deviceId && participant.deviceId !== state?.deviceId);
}

export function checkSelection(
  workspace: WorkspaceSnapshot,
  state: DesktopIntegrationState | undefined,
  expectedRevision?: string,
  actorId?: string,
): { participantId: string; deviceId: string } {
  const participantId = participantIdFromIntegrationState(state);
  const deviceId = uuid(state?.deviceId);
  if (!deviceId || !state || participantId !== workspace.localOwner.installation_id ||
      state.workspacePath !== workspace.workspacePath || state.workspaceId !== workspace.workspaceId ||
      (expectedRevision !== undefined && expectedRevision !== workspace.revision) ||
      (actorId !== undefined && actorId !== participantId)) {
    throw new WorkspaceConflictError();
  }
  return { participantId, deviceId };
}

export function checkWritable(
  workspace: WorkspaceSnapshot,
  state: DesktopIntegrationState | undefined,
  expectedRevision?: string,
  actorId?: string,
) {
  const identity = checkSelection(workspace, state, expectedRevision, actorId);
  if (readOnlyOnDevice(workspace, state)) {
    throw new Error("Another device edits this participant. Use Switch Participant to take over after synchronization.");
  }
  return identity;
}

function checkUnchanged(previous: DesktopIntegrationState, current: DesktopIntegrationState): void {
  if (previous.workspacePath !== current.workspacePath || previous.workspaceId !== current.workspaceId ||
      previous.deviceId !== current.deviceId || previous.installationId !== current.installationId ||
      participantIdFromIntegrationState(previous) !== participantIdFromIntegrationState(current)) {
    throw new WorkspaceConflictError();
  }
}

export type WorkspaceInfo = Awaited<ReturnType<typeof inspectWorkspace>>;
export type ParticipantPicker = (
  info: WorkspaceInfo, rememberedId: string | undefined, deviceId: string,
) => Promise<{ id: string } | { create: string } | undefined>;

export async function resolveParticipant(
  input: string, state: DesktopIntegrationState, deviceId: string, pick: ParticipantPicker,
  force = false, statePath = desktopIntegrationStatePath(),
): Promise<WorkspaceSnapshot | undefined> {
  const info = await inspectWorkspace(input);
  const savedId = participantForWorkspace(state, info.workspaceId);
  const remembered = info.participants.find((item) => item.id === savedId);
  if (!force && !info.suggestedId && remembered) {
    // Reopening never silently takes write access back from another computer.
    return loadWorkspace(info.workspacePath, remembered.id);
  }
  const decision = await pick(info, remembered?.id, deviceId);
  if (!decision) return undefined;
  checkUnchanged(state, await readDesktopIntegrationState(statePath) ?? {});
  if ("create" in decision) {
    if (!decision.create.trim()) throw new Error("Enter a participant name.");
    return joinWorkspace(info.workspacePath, randomUUID(), decision.create.trim(), info.revision);
  }
  if (!info.participants.some((item) => item.id === decision.id)) throw new WorkspaceConflictError();
  return claimParticipant(info.workspacePath, decision.id, deviceId, info.revision);
}

export function databasePathFromIntegrationState(raw: unknown): string | undefined {
  return nonEmptyString(objectState(raw)?.databasePath);
}

export function outputPathFromIntegrationState(raw: unknown): string | undefined {
  return nonEmptyString(objectState(raw)?.outputPath);
}

export function outputModeFromIntegrationState(raw: unknown): OutputMode | undefined {
  const mode = objectState(raw)?.outputMode;
  return mode === "project" || mode === "database" || mode === "custom" ? mode : undefined;
}

export function launcherFromIntegrationState(raw: unknown): DesktopLauncher | undefined {
  const launcher = objectState(raw)?.launcher;
  if (!launcher || typeof launcher !== "object" || Array.isArray(launcher)) {
    return undefined;
  }

  const candidate = launcher as { executable?: unknown; args?: unknown };
  if (typeof candidate.executable !== "string" || !candidate.executable.trim()) {
    return undefined;
  }

  const args = candidate.args === undefined ? [] : candidate.args;
  if (!Array.isArray(args) || !args.every((value) => typeof value === "string")) {
    return undefined;
  }

  return { executable: candidate.executable.trim(), args: [...args] };
}

async function readJsonFile(filePath: string): Promise<DesktopIntegrationState | undefined> {
  try {
    return objectState(JSON.parse(await readFile(filePath, "utf8")) as unknown);
  } catch {
    return undefined;
  }
}

export async function readDesktopIntegrationState(
  statePath: string = desktopIntegrationStatePath(),
): Promise<DesktopIntegrationState | undefined> {
  return readJsonFile(statePath);
}

async function atomicWriteJson(filePath: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, filePath);
}

export async function updateDesktopIntegrationState(
  changes: Partial<DesktopIntegrationState>,
  statePath: string = desktopIntegrationStatePath(),
  expectedState?: DesktopIntegrationState,
): Promise<DesktopIntegrationState> {
  const current = await readDesktopIntegrationState(statePath) ?? {};
  if (expectedState) checkUnchanged(expectedState, current);
  const next: DesktopIntegrationState = { ...current, ...changes, version: 2 };
  if (changes.workspaceParticipants) {
    next.workspaceParticipants = { ...objectState(current.workspaceParticipants), ...objectState(changes.workspaceParticipants) };
  }
  delete next.last_database_path;
  if (nonEmptyString(next.workspacePath)) {
    delete next.databasePath;
    delete next.profilesPath;
    delete next.selectedProfileId;
    delete next.renderProfile;
  }
  await atomicWriteJson(statePath, next);
  return next;
}

async function hasManifest(folder: string): Promise<boolean> {
  try {
    return (await stat(path.join(folder, MANIFEST_FILENAME))).isFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

export async function ensureDesktopIntegrationState(
  projectOutputPath?: string,
  statePath: string = desktopIntegrationStatePath(),
  initialWorkspacePath: string = defaultWorkspacePath(),
  pick: ParticipantPicker = async () => undefined,
  projectRoots: readonly string[] = [],
): Promise<DesktopIntegrationState> {
  await mkdir(path.dirname(statePath), { recursive: true });
  const state = await readDesktopIntegrationState(statePath) ?? {};
  const legacyDatabasePath = nonEmptyString(state.legacyDatabasePath) ?? databasePathFromIntegrationState(state);

  const identity = deviceIdentity(state);
  let input = workspacePathFromIntegrationState(state);
  if (!input) {
    // Only inspect local project roots, without scanning subfolders or joining
    // the first project in a multi-root window on the user's behalf.
    for (const root of new Set(projectRoots)) {
      if (!await hasManifest(root)) continue;
      if (input) throw new Error("Multiple projects contain TAcroMan workspaces. Use Select Workspace to choose one.");
      input = root;
    }
  }
  // A missing shared directory can be a transient sync problem. Only create a
  // workspace automatically for a brand new default installation.
  const workspace = !input && !await hasManifest(initialWorkspacePath)
    ? await createWorkspace(initialWorkspacePath, identity.installationId, DEFAULT_WORKSPACE_PROFILE)
    : await resolveParticipant(input ?? initialWorkspacePath, state, identity.deviceId, pick, false, statePath);
  if (!workspace) return state;
  const workspacePath = workspace.workspacePath;
  const existingOutput = outputPathFromIntegrationState(state);
  const outputMode = outputModeFromIntegrationState(state)
    ?? (projectOutputPath ? "project" : "database");
  const outputPath = outputMode === "project" && projectOutputPath
    ? projectOutputPath
    : outputMode === "database"
      ? path.join(workspacePath, "entries.tex")
      : existingOutput ?? projectOutputPath ?? path.join(workspacePath, "entries.tex");

  return updateDesktopIntegrationState({
    ...identity,
    ...selectionChanges(workspace),
    outputPath,
    outputMode,
    ...(legacyDatabasePath ? { legacyDatabasePath } : {}),
  }, statePath, state);
}

export async function readDesktopWorkspacePath(): Promise<string | undefined> {
  return workspacePathFromIntegrationState(await readDesktopIntegrationState());
}

export async function readDesktopOutputPath(): Promise<string | undefined> {
  return outputPathFromIntegrationState(await readDesktopIntegrationState());
}

export async function readDesktopLauncher(): Promise<DesktopLauncher | undefined> {
  return launcherFromIntegrationState(await readDesktopIntegrationState());
}
