import * as vscode from "vscode";
import { ParticipantPicker } from "./desktopIntegration";

export const pickParticipant: ParticipantPicker = async (info, rememberedId, deviceId) => {
  const de = vscode.env.language.startsWith("de");
  const pick = await vscode.window.showQuickPick([
    ...info.participants.map((participant) => ({
      label: participant.name,
      description: [
        `${participant.count} ${de ? "Einträge" : "entries"}`,
        participant.deviceId && participant.deviceId !== deviceId ? (de ? "anderes Gerät" : "another device") : "",
        participant.id === rememberedId ? (de ? "zuletzt gewählt" : "last used") : "",
        participant.id === info.suggestedId ? (de ? "gewählte Datei" : "selected file") : "",
      ].filter(Boolean).join(" · "),
      detail: participant.filename,
      id: participant.id,
    })).sort((a, b) => Number(b.id === info.suggestedId) - Number(a.id === info.suggestedId)),
    { label: de ? "Neuen Teilnehmer erstellen…" : "Create new participant…", id: "" },
  ], {
    title: de ? "TAcroMan – Teilnehmer wählen" : "TAcroMan – Choose participant",
    placeHolder: info.workspacePath, matchOnDetail: true,
  });
  if (!pick) return undefined;
  if (!pick.id) {
    const name = await vscode.window.showInputBox({
      title: de ? "Neuer Teilnehmer" : "New participant",
      validateInput: (value) => value.trim() ? undefined : (de ? "Bitte Namen eingeben." : "Enter a participant name."),
    });
    return name?.trim() ? { create: name.trim() } : undefined;
  }
  const participant = info.participants.find((entry) => entry.id === pick.id)!;
  const confirm = de ? "Hier bearbeiten" : "Edit on this device";
  const action = await vscode.window.showWarningMessage(
    de ? `Als „${participant.name}“ auf diesem Gerät bearbeiten?` : `Edit as “${participant.name}” on this device?`,
    {
      modal: true,
      detail: [info.workspacePath, participant.filename, "",
        de ? "Nur eigene Teilnehmer übernehmen. Schließe TAcroMan und VS Code auf dem anderen Gerät und warte, bis die Synchronisierung abgeschlossen ist. Andere Geräte können diesen Teilnehmer danach nur noch lesen."
          : "Only choose your own participant. Close TAcroMan and VS Code on the previous device and wait for synchronization to finish. Other devices will have read-only access for this participant.",
      ].join("\n"),
    }, confirm,
  );
  return action === confirm ? { id: pick.id } : undefined;
};
