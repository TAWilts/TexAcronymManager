import * as path from "node:path";
import * as vscode from "vscode";
import { AcronymCandidate, candidatesFromDatabase } from "./database";
import {
  checkSelection, checkWritable, DesktopIntegrationState, deviceIdentity, ensureDesktopIntegrationState,
  outputModeFromIntegrationState, outputPathFromIntegrationState, participantIdFromIntegrationState,
  readDesktopIntegrationState, resolveParticipant, selectionChanges, updateDesktopIntegrationState,
  workspacePathFromIntegrationState,
} from "./desktopIntegration";
import { pickParticipant } from "./participantPicker";
import {
  createWorkspace as createWorkspaceOnDisk, DEFAULT_WORKSPACE_PROFILE, differentialImport,
  FRAGMENT_SUFFIX, legacyEntries, loadWorkspace, MANIFEST_FILENAME, saveLocalEntries,
  WorkspaceConflictError, WorkspaceSnapshot,
} from "./workspace";

function isWorkspaceFile(file: string): boolean {
  const name = path.basename(file).toLowerCase();
  return name === MANIFEST_FILENAME || name.endsWith(FRAGMENT_SUFFIX);
}

interface CachedWorkspace {
  workspacePath: string;
  snapshot: WorkspaceSnapshot;
  candidates: AcronymCandidate[];
}

export class DatabaseManager implements vscode.Disposable {
  private cache: CachedWorkspace | undefined;
  private lastValid: CachedWorkspace | undefined;
  private workspaceError: string | undefined;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly databaseChangedEmitter = new vscode.EventEmitter<void>();

  readonly onDidChangeDatabase = this.databaseChangedEmitter.event;

  async initialize(): Promise<void> {
    try {
      const localRoots = vscode.workspace.workspaceFolders
        ?.filter(({ uri }) => uri.scheme === "file")
        .map(({ uri }) => uri.fsPath);
      await ensureDesktopIntegrationState(this.projectOutputPath(), undefined, undefined, pickParticipant, localRoots);
      await this.syncProjectOutput();
    } catch (error) {
      this.workspaceError = `TAcroMan workspace error: ${error instanceof Error ? error.message : String(error)}`;
    }
    this.clearCache();
  }

  dispose(): void {
    for (const disposable of this.disposables) disposable.dispose();
    this.databaseChangedEmitter.dispose();
  }

  clearCache(): void {
    this.cache = undefined;
    this.databaseChangedEmitter.fire();
  }

  sharedStateChanged(): void {
    this.clearCache();
  }

  getWorkspaceError(): string | undefined {
    return this.workspaceError;
  }

  setWorkspaceError(message: string | undefined): void {
    if (message === this.workspaceError) return;
    this.workspaceError = message;
    this.databaseChangedEmitter.fire();
  }

  async selectWorkspace(): Promise<vscode.Uri | undefined> {
    const current = await this.getWorkspaceUri();
    const picked = await vscode.window.showOpenDialog({
      defaultUri: current,
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      title: "Select a TAcroMan workspace folder",
    });
    if (!picked?.[0]) return undefined;
    return this.selectUri(picked[0]);
  }

  async selectDatabase(): Promise<vscode.Uri | undefined> {
    return this.selectWorkspace();
  }

  async switchParticipant(revision?: string, actorId?: string): Promise<boolean> {
    const current = await this.getWorkspaceUri();
    if (!current) return Boolean(await this.selectWorkspace());
    if (revision !== undefined) {
      const workspace = await this.loadWorkspace();
      if (!workspace) throw new WorkspaceConflictError();
      checkSelection(workspace, await readDesktopIntegrationState(), revision, actorId);
    }
    return Boolean(await this.selectUri(current, true));
  }

  async openWorkspaceFile(uri?: vscode.Uri, revision?: string, actorId?: string): Promise<boolean> {
    const file = uri ?? (await vscode.window.showOpenDialog({
      defaultUri: await this.getWorkspaceUri(), canSelectFiles: true, canSelectFolders: false,
      canSelectMany: false, filters: { "TAcroMan JSON": ["json"] },
      title: "Open a TAcroMan participant file or workspace manifest",
    }))?.[0];
    if (!file) return false;
    if (file.scheme !== "file") throw new Error("Select a local or synchronized TAcroMan file.");
    if (isWorkspaceFile(file.fsPath)) return Boolean(await this.selectUri(file));
    if (file.fsPath.toLowerCase().endsWith(".vscode.json")) return this.importLegacyDatabase(revision, actorId, file);
    throw new Error("Choose a *.tacroman.json participant or .tacroman-workspace.json. LaTeX profile lists belong in tacroman-render-profiles.json.");
  }

  async importLegacyDatabase(expectedRevision?: string, actorId?: string, uri?: vscode.Uri): Promise<boolean> {
    const workspace = await this.loadWorkspace();
    if (!workspace) throw new Error("No TAcroMan workspace is selected.");
    const state = await readDesktopIntegrationState();
    checkSelection(workspace, state, expectedRevision, actorId);
    const file = uri ?? (await vscode.window.showOpenDialog({
      defaultUri: vscode.Uri.file(typeof state?.legacyDatabasePath === "string" ? state.legacyDatabasePath : workspace.workspacePath),
      canSelectFiles: true, canSelectFolders: false, canSelectMany: false,
      filters: { "Legacy TAcroMan database": ["json"] },
      title: "Compare existing TAcroMan database",
    }))?.[0];
    if (!file) return false;
    if (isWorkspaceFile(file.fsPath)) return Boolean(await this.selectUri(file));

    const data = await vscode.workspace.fs.readFile(file);
    const raw = JSON.parse(new TextDecoder("utf8").decode(data)) as unknown;
    if (Array.isArray(raw) && raw.some((item) => item?.commands || item?.entry)) {
      throw new Error("This is a LaTeX profile list. Use tacroman-render-profiles.json in the workspace folder.");
    }
    const preview = differentialImport(workspace, legacyEntries(raw));
    const de = state?.language === "de";
    const detail = [
      file.fsPath, workspace.localFragmentPath, "",
      `${de ? "Neu" : "New"} (${preview.added.length}) · ${preview.added.join(", ")}`,
      `${de ? "Identisch" : "Identical"} · ${preview.identical}`,
      `${de ? "Abweichend, übersprungen" : "Changed, skipped"} (${preview.changed.length}) · ${preview.changed.join(", ")}`,
      "", de ? "Vorhandene Einträge und die Quelldatei bleiben unverändert."
        : "Existing entries and the source file will remain unchanged.",
    ].join("\n");
    if (!preview.added.length) {
      await vscode.window.showInformationMessage(de ? "Keine neuen Einträge." : "No new entries.", { modal: true, detail });
      return false;
    }
    checkWritable(workspace, state);
    const confirm = de ? "Nur neue importieren" : "Import new only";
    const decision = await vscode.window.showWarningMessage(
      de ? `${preview.added.length} neue Einträge als „${workspace.localOwner.display_name}“ importieren?`
        : `Import ${preview.added.length} new entries as “${workspace.localOwner.display_name}”?`,
      { modal: true, detail }, confirm,
    );
    if (decision !== confirm) return false;
    if (!Buffer.from(data).equals(await vscode.workspace.fs.readFile(file))) {
      throw new Error("The source file changed. Compare it again.");
    }
    const { participantId, deviceId } = checkWritable(workspace, await readDesktopIntegrationState());
    await saveLocalEntries(workspace.workspacePath, participantId, workspace.revision, preview.entries, deviceId);
    this.clearCache();
    if (state?.legacyDatabasePath === file.fsPath) {
      await updateDesktopIntegrationState({ legacyDatabasePath: undefined, databasePath: undefined }, undefined, state);
    }
    return true;
  }

  async createNewWorkspace(): Promise<vscode.Uri | undefined> {
    const picked = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      title: "Create a TAcroMan workspace in the selected folder",
    });
    if (!picked?.[0]) return undefined;
    const state = await readDesktopIntegrationState() ?? {};
    const identity = deviceIdentity(state);
    const active = await this.loadWorkspace();
    const snapshot = await createWorkspaceOnDisk(
      picked[0].fsPath,
      identity.installationId,
      active?.profile ?? DEFAULT_WORKSPACE_PROFILE,
    );
    await this.persistSelection(snapshot, state, identity);
    return picked[0];
  }

  async selectOutput(): Promise<vscode.Uri | undefined> {
    const workspace = await this.getWorkspaceUri();
    const current = await this.getOutputUri();
    const picked = await vscode.window.showSaveDialog({
      defaultUri: current ?? (workspace ? vscode.Uri.file(path.join(workspace.fsPath, "entries.tex")) : undefined),
      filters: { "TeX file": ["tex"] },
      title: "Select generated TeX output",
    });
    if (!picked) return undefined;
    await updateDesktopIntegrationState({ outputPath: picked.fsPath, outputMode: "custom" });
    this.clearCache();
    return picked;
  }

  async getOutputUri(): Promise<vscode.Uri | undefined> {
    const state = await readDesktopIntegrationState();
    if (outputModeFromIntegrationState(state) === "database") {
      const workspace = await this.getWorkspaceUri();
      return workspace ? vscode.Uri.file(path.join(workspace.fsPath, "entries.tex")) : undefined;
    }
    const stored = outputPathFromIntegrationState(state);
    if (stored) return vscode.Uri.file(stored);
    const workspace = await this.getWorkspaceUri();
    return workspace ? vscode.Uri.file(path.join(workspace.fsPath, "entries.tex")) : undefined;
  }

  async syncProjectOutput(document?: vscode.TextDocument): Promise<void> {
    const state = await readDesktopIntegrationState();
    if (outputModeFromIntegrationState(state) !== "project") return;
    const desired = this.projectOutputPath(document);
    if (desired && outputPathFromIntegrationState(state) !== desired) {
      await updateDesktopIntegrationState({ outputPath: desired, outputMode: "project" });
      this.clearCache();
    }
  }

  private async selectUri(uri: vscode.Uri, force = false): Promise<vscode.Uri | undefined> {
    if (uri.scheme !== "file") throw new Error("Select a local or synchronized TAcroMan workspace.");
    const state = await readDesktopIntegrationState() ?? {};
    const identity = deviceIdentity(state);
    const snapshot = await resolveParticipant(uri.fsPath, state, identity.deviceId, pickParticipant, force);
    if (!snapshot) return undefined;
    return this.persistSelection(snapshot, state, identity);
  }

  private async persistSelection(
    snapshot: WorkspaceSnapshot, state: DesktopIntegrationState, identity: ReturnType<typeof deviceIdentity>,
  ): Promise<vscode.Uri> {
    const uri = vscode.Uri.file(snapshot.workspacePath);
    const mode = outputModeFromIntegrationState(state) ?? "database";
    await updateDesktopIntegrationState({
      ...identity, ...selectionChanges(snapshot), outputMode: mode,
      ...(mode === "database" ? { outputPath: path.join(snapshot.workspacePath, "entries.tex") } : {}),
    }, undefined, state);
    this.workspaceError = undefined;
    this.clearCache();
    vscode.window.setStatusBarMessage(`TAcroMan: ${vscode.workspace.asRelativePath(uri, false)} · ${snapshot.localOwner.display_name}`, 4000);
    return uri;
  }

  async getWorkspaceUri(_activeDocument?: vscode.TextDocument): Promise<vscode.Uri | undefined> {
    const selected = workspacePathFromIntegrationState(await readDesktopIntegrationState());
    if (!selected) return undefined;
    const uri = vscode.Uri.file(selected);
    try {
      await vscode.workspace.fs.stat(uri);
      return uri;
    } catch {
      return undefined;
    }
  }

  async getDatabaseUri(activeDocument?: vscode.TextDocument): Promise<vscode.Uri | undefined> {
    return this.getWorkspaceUri(activeDocument);
  }

  async loadWorkspace(): Promise<WorkspaceSnapshot | undefined> {
    const state = await readDesktopIntegrationState();
    const workspacePath = workspacePathFromIntegrationState(state);
    const participantId = participantIdFromIntegrationState(state);
    if (!workspacePath || !participantId) return undefined;
    if (this.cache?.workspacePath === workspacePath && this.cache.snapshot.localOwner.installation_id === participantId) {
      return this.cache.snapshot;
    }
    try {
      return await this.readWorkspace(workspacePath, participantId);
    } catch (error) {
      if (this.lastValid?.workspacePath === workspacePath && this.lastValid.snapshot.localOwner.installation_id === participantId) {
        return this.lastValid.snapshot;
      }
      throw error;
    }
  }

  async reloadWorkspace(): Promise<WorkspaceSnapshot | undefined> {
    const state = await readDesktopIntegrationState();
    const workspacePath = workspacePathFromIntegrationState(state);
    const participantId = participantIdFromIntegrationState(state);
    if (!workspacePath || !participantId) return undefined;
    const previousRevision = this.lastValid?.workspacePath === workspacePath
      && this.lastValid.snapshot.localOwner.installation_id === participantId
      ? this.lastValid.snapshot.revision
      : undefined;
    this.cache = undefined;
    const snapshot = await this.readWorkspace(workspacePath, participantId);
    if (previousRevision !== snapshot.revision) this.databaseChangedEmitter.fire();
    return snapshot;
  }

  private async readWorkspace(workspacePath: string, participantId: string): Promise<WorkspaceSnapshot> {
    const snapshot = await loadWorkspace(workspacePath, participantId);
    const database = {
      entries: snapshot.entries.map((entry) => ({
        uid: entry.uid,
        command_id: entry.commandId,
        values: entry.values,
      })),
    };
    const candidates = candidatesFromDatabase(database);
    this.cache = { workspacePath, snapshot, candidates };
    this.lastValid = this.cache;
    return snapshot;
  }

  async loadCandidates(_activeDocument?: vscode.TextDocument): Promise<AcronymCandidate[]> {
    const snapshot = await this.loadWorkspace();
    if (!snapshot) return [];
    return this.cache?.candidates ?? [];
  }

  private projectOutputPath(document?: vscode.TextDocument): string | undefined {
    const activeDocument = document ?? vscode.window.activeTextEditor?.document;
    const folder = (activeDocument ? vscode.workspace.getWorkspaceFolder(activeDocument.uri) : undefined)
      ?? vscode.workspace.workspaceFolders?.[0];
    return folder ? path.join(folder.uri.fsPath, "entries.tex") : undefined;
  }
}
