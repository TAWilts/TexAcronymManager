import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import * as path from "node:path";
import * as vscode from "vscode";
import { DatabaseManager } from "./databaseManager";
import { EditorProfile, editorProfileFromRaw, validateEditorEntry } from "./editorModel";
import {
  checkSelection, checkWritable, readOnlyOnDevice,
  outputPathFromIntegrationState,
  readDesktopIntegrationState,
  updateDesktopIntegrationState,
} from "./desktopIntegration";
import {
  withoutLocalEntry,
  previewLocalEntries,
  renameParticipant,
  saveLocalEntries,
  saveWorkspaceProfile,
  WorkspaceConflictError,
  WorkspaceEntry,
  WorkspaceOwner, WorkspaceSnapshot,
} from "./workspace";

type SnapshotReason = "initial" | "mutation" | "external" | "selection";

interface ManagerSnapshot {
  hostKind: "vscode";
  language: "de" | "en";
  workspacePath: string;
  fragmentPath: string;
  outputPath?: string;
  legacyDatabasePath?: string;
  legacyFiles: string[];
  readOnly: boolean;
  revision: string;
  entries: Array<WorkspaceEntry & { localUid?: string; editable: boolean; sources: Array<Record<string, unknown>> }>;
  conflicts: Array<Record<string, unknown>>;
  exportBlocked: boolean;
  owner: WorkspaceOwner;
  fragmentCount: number;
  workspaceError?: string;
  profile: EditorProfile;
  profiles: Array<{ id: string; name: string }>;
}

interface Actor {
  actorId: string;
  revision: string;
}

interface SaveEntryMessage extends Actor {
  type: "saveEntry";
  entry: {
    uid?: string;
    commandId: string;
    values: Record<string, string>;
  };
}

interface DeleteEntryMessage extends Actor {
  type: "deleteEntry";
  uid: string;
}

type ManagerMessage =
  | { type: "ready" | "selectDatabase" | "selectOutput" | "openDesktop" | "dismissLegacySetup" }
  | (Actor & { type: "selectProfile"; profileId: string })
  | (Actor & { type: "renameParticipant"; displayName: string })
  | (Actor & { type: "importDatabase" })
  | (Partial<Actor> & { type: "chooseParticipant" | "selectWorkspaceFile" })
  | SaveEntryMessage
  | DeleteEntryMessage;

function nonce(): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from({ length: 32 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

function isObject(raw: unknown): raw is Record<string, unknown> {
  return Boolean(raw) && typeof raw === "object" && !Array.isArray(raw);
}

function stringRecord(raw: unknown): Record<string, string> | undefined {
  if (!isObject(raw)) return undefined;
  const entries = Object.entries(raw);
  return entries.every(([, value]) => typeof value === "string")
    ? Object.fromEntries(entries) as Record<string, string>
    : undefined;
}

function managerMessage(raw: unknown): ManagerMessage | undefined {
  if (!isObject(raw) || typeof raw.type !== "string") return undefined;
  if (["ready", "selectDatabase", "selectOutput", "openDesktop", "dismissLegacySetup"].includes(raw.type)) {
    return { type: raw.type as "ready" | "selectDatabase" | "selectOutput" | "openDesktop" | "dismissLegacySetup" };
  }
  // Startup can be awaiting a first participant, with no snapshot to bind yet.
  if ((raw.type === "chooseParticipant" || raw.type === "selectWorkspaceFile") &&
      raw.revision === undefined && raw.actorId === undefined) return { type: raw.type };
  if (typeof raw.revision !== "string" || typeof raw.actorId !== "string") return undefined;
  const actor = { actorId: raw.actorId, revision: raw.revision };
  if (raw.type === "selectProfile" && typeof raw.profileId === "string") {
    return { type: "selectProfile", profileId: raw.profileId, ...actor };
  }
  if (raw.type === "renameParticipant" && typeof raw.displayName === "string") {
    return { type: "renameParticipant", displayName: raw.displayName, ...actor };
  }
  if (raw.type === "importDatabase" || raw.type === "chooseParticipant" || raw.type === "selectWorkspaceFile") {
    return { type: raw.type, ...actor };
  }
  if (raw.type === "deleteEntry" && typeof raw.uid === "string") {
    return { type: "deleteEntry", uid: raw.uid, ...actor };
  }
  if (raw.type === "saveEntry" && isObject(raw.entry)) {
    const values = stringRecord(raw.entry.values);
    if (typeof raw.entry.commandId !== "string" || !values) return undefined;
    return {
      type: "saveEntry",
      ...actor,
      entry: {
        uid: typeof raw.entry.uid === "string" ? raw.entry.uid : undefined,
        commandId: raw.entry.commandId,
        values,
      },
    };
  }
  return undefined;
}

export class TAcroManManagerPanel implements vscode.Disposable {
  private static current: TAcroManManagerPanel | undefined;

  static async show(context: vscode.ExtensionContext, databases: DatabaseManager): Promise<void> {
    if (this.current) {
      this.current.panel.reveal(vscode.ViewColumn.Active);
      void this.current.postSnapshot("external");
      return;
    }

    const assets = vscode.Uri.joinPath(context.extensionUri, "assets", "webview");
    const panel = vscode.window.createWebviewPanel(
      "tacroman.manager",
      "TAcroMan",
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [assets],
      },
    );
    this.current = new TAcroManManagerPanel(context, databases, panel);
    await this.current.loadHtml(assets);
  }

  private readonly disposables: vscode.Disposable[] = [];
  private externalReloadTimer: NodeJS.Timeout | undefined;

  private constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly databases: DatabaseManager,
    readonly panel: vscode.WebviewPanel,
  ) {
    this.disposables.push(
      panel.onDidDispose(() => this.dispose()),
      panel.webview.onDidReceiveMessage((raw) => void this.handleMessage(raw)),
      databases.onDidChangeDatabase(() => this.scheduleExternalReload()),
    );
  }

  private async loadHtml(assets: vscode.Uri): Promise<void> {
    try {
      const templateUri = vscode.Uri.joinPath(assets, "index.html");
      const template = new TextDecoder("utf-8").decode(await vscode.workspace.fs.readFile(templateUri));
      const token = nonce();
      const stylesheet = this.panel.webview.asWebviewUri(vscode.Uri.joinPath(assets, "app.css"));
      const script = this.panel.webview.asWebviewUri(vscode.Uri.joinPath(assets, "app.js"));
      this.panel.webview.html = template
        .replaceAll("{{CSP}}", `default-src 'none'; style-src ${this.panel.webview.cspSource}; script-src 'nonce-${token}';`)
        .replaceAll("{{STYLE_URI}}", stylesheet.toString())
        .replaceAll("{{SCRIPT_URI}}", script.toString())
        .replaceAll("{{NONCE}}", token);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.panel.webview.html = `<!doctype html><html><body><h1>TAcroMan</h1><p>${this.escapeHtml(message)}</p></body></html>`;
    }
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;",
    })[character] ?? character);
  }

  dispose(): void {
    if (this.externalReloadTimer) clearTimeout(this.externalReloadTimer);
    this.externalReloadTimer = undefined;
    TAcroManManagerPanel.current = undefined;
    while (this.disposables.length) this.disposables.pop()?.dispose();
  }

  private scheduleExternalReload(): void {
    if (this.externalReloadTimer) clearTimeout(this.externalReloadTimer);
    this.externalReloadTimer = setTimeout(() => {
      this.externalReloadTimer = undefined;
      void this.postSnapshot("external");
    }, 200);
  }

  private async availableRawProfiles(
    workspace: WorkspaceSnapshot,
  ): Promise<{ profiles: Record<string, unknown>[]; warning?: string }> {
    const uri = vscode.Uri.joinPath(this.context.extensionUri, "assets", "webview", "default-profiles.json");
    const content = new TextDecoder("utf-8").decode(await vscode.workspace.fs.readFile(uri));
    const raw = JSON.parse(content) as unknown;
    if (!Array.isArray(raw)) throw new Error("The bundled TAcroMan LaTeX profiles are invalid.");
    const merged = new Map<string, Record<string, unknown>>();
    for (const item of raw) {
      if (isObject(item) && typeof item.id === "string") merged.set(item.id, item);
    }
    const filename = path.join(workspace.workspacePath, "tacroman-render-profiles.json");
    let warning: string | undefined;
    try {
      const library = JSON.parse(await readFile(filename, "utf8")) as unknown;
      if (!Array.isArray(library) || !library.every((item) =>
        isObject(item) && typeof item.id === "string" && editorProfileFromRaw(item)
      )) throw new Error("Expected a list of LaTeX profiles.");
      for (const item of library) merged.set(item.id, item);
    } catch (error) {
      // An optional broken profile library must not block opening participants.
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        warning = `${path.basename(filename)}: ${error instanceof Error ? error.message : String(error)}`;
      }
    }
    if (typeof workspace.profile.id === "string") merged.set(workspace.profile.id, workspace.profile);
    return { profiles: [...merged.values()], warning };
  }

  private async selectProfile(profileId: string, actor: Actor): Promise<void> {
    const workspace = await this.databases.loadWorkspace();
    if (!workspace) throw new Error("No TAcroMan workspace is selected.");
    const rawProfiles = await this.availableRawProfiles(workspace);
    const selected = rawProfiles.profiles.find((item) => item.id === profileId);
    if (!selected || !editorProfileFromRaw(selected)) throw new Error("The selected LaTeX profile is not available.");
    const { participantId, deviceId } = checkWritable(workspace, await readDesktopIntegrationState(), actor.revision, actor.actorId);
    await saveWorkspaceProfile(workspace.workspacePath, participantId, workspace.revision, selected, deviceId);
    this.databases.clearCache();
  }

  private async snapshot(): Promise<ManagerSnapshot> {
    const workspace = await this.databases.loadWorkspace();
    if (!workspace) throw new Error(this.databases.getWorkspaceError() ?? "Use Select Workspace or Switch Participant to get started.");
    const [state, rawProfiles, names] = await Promise.all([
      readDesktopIntegrationState(), this.availableRawProfiles(workspace), readdir(workspace.workspacePath),
    ]);
    checkSelection(workspace, state);
    const readOnly = readOnlyOnDevice(workspace, state);
    const profile = editorProfileFromRaw(workspace.profile);
    if (!profile) throw new Error("No usable TAcroMan LaTeX profile was found.");
    const profiles = rawProfiles.profiles.flatMap((item) => {
      const value = editorProfileFromRaw(item);
      return value ? [{ id: value.id, name: value.name }] : [];
    });
    return {
      hostKind: "vscode",
      language: state?.language === "de" ? "de" : "en",
      workspacePath: workspace.workspacePath,
      fragmentPath: workspace.localFragmentPath,
      outputPath: outputPathFromIntegrationState(state),
      legacyDatabasePath: typeof state?.legacyDatabasePath === "string" ? state.legacyDatabasePath : undefined,
      readOnly,
      legacyFiles: names.filter((name) => name.toLowerCase().endsWith(".vscode.json")).sort(),
      revision: workspace.revision,
      entries: workspace.entries.map((entry) => ({
        ...entry,
        editable: !readOnly && entry.editable,
        sources: entry.sources.map((source) => ({
          owner: source.owner.display_name,
          installationId: source.owner.installation_id,
          fragment: source.fragmentPath,
          uid: source.entry.uid,
        })),
      })),
      conflicts: workspace.conflicts.map((conflict) => ({
        id: conflict.id,
        label: conflict.label,
        localUids: readOnly ? [] : conflict.localUids,
        variants: conflict.variants.map((source) => ({
          uid: source.entry.uid,
          commandId: source.entry.commandId,
          values: source.entry.values,
          owner: source.owner.display_name,
          installationId: source.owner.installation_id,
          fragment: source.fragmentPath,
          editable: !readOnly && source.editable,
        })),
      })),
      exportBlocked: workspace.exportBlocked,
      owner: workspace.localOwner,
      fragmentCount: workspace.fragmentCount,
      workspaceError: this.databases.getWorkspaceError() ?? rawProfiles.warning,
      profile,
      profiles,
    };
  }

  private async postSnapshot(reason: SnapshotReason): Promise<void> {
    try {
      await this.panel.webview.postMessage({ type: "snapshot", reason, snapshot: await this.snapshot() });
    } catch (error) {
      await this.postError(error);
    }
  }

  private async postError(error: unknown): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    await this.panel.webview.postMessage({ type: "error", message });
  }

  private async mutate(message: SaveEntryMessage | DeleteEntryMessage): Promise<void> {
    const workspace = await this.databases.loadWorkspace();
    if (!workspace) throw new Error("No TAcroMan workspace is selected.");
    const { participantId, deviceId } = checkWritable(
      workspace, await readDesktopIntegrationState(), message.revision, message.actorId,
    );
    let localEntries: WorkspaceEntry[];
    if (message.type === "deleteEntry") {
      localEntries = withoutLocalEntry(workspace, message.uid);
    } else {
      localEntries = [...workspace.localEntries];
      const profile = editorProfileFromRaw(workspace.profile);
      if (!profile) throw new Error("The active LaTeX profile is invalid.");
      const uid = message.entry.uid ?? randomUUID();
      const index = localEntries.findIndex((entry) => entry.uid === uid);
      if (message.entry.uid !== undefined && index < 0) {
        throw new Error("The selected entry is read-only or no longer exists.");
      }
      const candidate = { uid, commandId: message.entry.commandId, values: message.entry.values };
      const errors = validateEditorEntry(candidate, localEntries, profile);
      if (errors.length) throw new Error(errors.join("\n"));
      if (index >= 0) localEntries[index] = candidate;
      else localEntries.push(candidate);

      const existingConflicts = new Set(workspace.conflicts.map((conflict) => conflict.id));
      if (previewLocalEntries(workspace, localEntries).conflicts.some((conflict) => !existingConflicts.has(conflict.id))) {
        throw new Error("An entry with the same profile key already exists with different values.");
      }
    }
    await saveLocalEntries(workspace.workspacePath, participantId, message.revision, localEntries, deviceId);
    this.databases.clearCache();
    await this.postSnapshot("mutation");
  }

  private async handleMessage(raw: unknown): Promise<void> {
    const message = managerMessage(raw);
    if (!message) {
      await this.postError(new Error("The TAcroMan editor received an invalid request."));
      return;
    }
    try {
      switch (message.type) {
        case "ready":
          await this.postSnapshot("initial");
          break;
        case "selectDatabase":
          if (await this.databases.selectDatabase()) await this.postSnapshot("selection");
          break;
        case "chooseParticipant":
          if (await this.databases.switchParticipant(message.revision, message.actorId)) await this.postSnapshot("selection");
          break;
        case "selectWorkspaceFile":
          if (await this.databases.openWorkspaceFile(undefined, message.revision, message.actorId)) await this.postSnapshot("selection");
          break;
        case "selectOutput":
          if (await this.databases.selectOutput()) await this.postSnapshot("selection");
          break;
        case "openDesktop":
          await vscode.commands.executeCommand("tacroman.openDesktop");
          break;
        case "dismissLegacySetup":
          await updateDesktopIntegrationState({ legacyDatabasePath: undefined, databasePath: undefined });
          break;
        case "selectProfile":
          await this.selectProfile(message.profileId, message);
          await this.postSnapshot("selection");
          break;
        case "renameParticipant": {
          const workspace = await this.databases.loadWorkspace();
          if (!workspace) throw new Error("No TAcroMan workspace is selected.");
          const state = await readDesktopIntegrationState();
          const { participantId, deviceId } = checkWritable(workspace, state, message.revision, message.actorId);
          const renamed = await renameParticipant(workspace.workspacePath, participantId, message.revision, message.displayName, deviceId);
          await updateDesktopIntegrationState({ fragmentPath: renamed.localFragmentPath }, undefined, state);
          this.databases.clearCache();
          await this.postSnapshot("selection");
          break;
        }
        case "importDatabase":
          if (await this.databases.importLegacyDatabase(message.revision, message.actorId)) await this.postSnapshot("mutation");
          break;
        case "saveEntry":
        case "deleteEntry":
          await this.mutate(message);
          break;
      }
    } catch (error) {
      if (error instanceof WorkspaceConflictError) {
        this.databases.clearCache();
        await this.postSnapshot("external");
      }
      await this.postError(error);
    }
  }

}
