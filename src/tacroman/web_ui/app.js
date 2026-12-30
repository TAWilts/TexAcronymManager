(function () {
  "use strict";

  const vscode = typeof acquireVsCodeApi === "function" ? acquireVsCodeApi() : null;
  const queuedDesktopMessages = [];
  const bridge = window.tacromanHost || {
    postMessage(message) {
      if (vscode) {
        vscode.postMessage(message);
        return;
      }
      if (window.pywebview?.api?.post_message) {
        window.pywebview.api.post_message(JSON.stringify(message));
        return;
      }
      queuedDesktopMessages.push(message);
    },
  };

  // The host checks both who was editing and which workspace revision was shown.
  const host = {
    postMessage(message) {
      const actorId = snapshot?.owner?.installation_id;
      bridge.postMessage(actorId ? { ...message, actorId } : message);
    },
  };

  const elements = {};
  let snapshot = null;
  let picker = null;
  let selectedEntry = null;
  let pendingDelete = null;
  let deciding = false;
  let draftCommandId = null;
  let dirty = false;
  let deferredSnapshot = null;
  let language = "en";
  let profileEditorState = null;
  let citationState = null;
  let auditState = null;
  let promptedLegacyPath = null;

  const texts = {
    en: {
      menuFile: "File", openDatabase: "Open workspace…", newDatabase: "New workspace…",
      importDatabase: "Import existing database…",
      importTex: "Import TeX file…", writeOutput: "Write output file", exit: "Exit",
      menuProfiles: "LaTeX profiles", editProfile: "Edit active LaTeX profile…", selectProfiles: "Choose LaTeX profile file…",
      latexProfile: "LaTeX profile", profileHelp: "Choose the output format for everyone in this workspace.",
      menuTools: "Tools", citationMigration: "Migrate citation keys…", referenceAudit: "Audit references…",
      menuLanguage: "Language", menuHelp: "Help", help: "Help", about: "About TAcroMan", close: "Close",
      helpTitle: "TAcroMan help",
      helpText: "Open the workspace folder, its .tacroman-workspace.json file or a participant’s .tacroman.json file. Choose your participant to edit your own entries. This computer remembers the choice for each workspace.\n\nThe LaTeX profile controls the output format for everyone. Profile files contain a list of formats.",
      aboutText: "TAcroMan merges profile-defined LaTeX entries from participant-owned workspace fragments.",
      windowHelp: "What is this window for?",
      generalHelpTooltip: "This window gives you a brief overview of the normal workflow. Read the instructions, close the window, then select a workspace to start editing.",
      aboutHelpTooltip: "This window explains the purpose of TAcroMan and the shared workspace model. No action is required.",
      databaseLabel: "Workspace:", participantLabel: "Participant:", outputLabel: "Output:", selectDatabase: "Open folder…",
      openWorkspaceFile: "Open file…", workspaceFileTitle: "Open a workspace manifest or participant file…",
      switchParticipant: "Switch participant…", rename: "Rename", chooseParticipant: "Choose a participant",
      participantHelp: "Choose your own participant or start with an empty file. This computer remembers your choice for this workspace.",
      currentParticipant: "Current", participantEntries: "{count} entries", participantEntry: "1 entry",
      newParticipant: "Create a new participant", useParticipant: "Use participant", takeOver: "Move editing here",
      oneDevice: "Edit your entries on one computer at a time. Wait for synchronization before changing computers.",
      otherDevice: "Another computer has editing access. Moving it here will make the other copy read-only after synchronization.",
      confirmHandoff: "I stopped editing on the other computer and waited for synchronization.",
      readOnlyParticipant: "Read-only. Choose a participant to edit on this computer.",
      legacyCount: "Older VS Code files found ({count})", compareLegacy: "Compare file…",
      renameParticipant: "Rename participant", participantPrompt: "Participant name",
      conflictCenter: "Workspace conflicts", openConflicts: "Resolve conflicts",
      conflictHelp: "Different participant fragments contain the same profile key with different values. Edit, align, rename, or delete only your own variant. Output remains at the last conflict-free state.",
      conflictCount: "Conflicting entries block output generation.", readOnly: "Read-only",
      workspaceError: "Workspace error", actionRequired: "Action required",
      alignVariant: "Align my variant", editOwn: "Edit my variant", changeKey: "Change key", deleteOwn: "Delete my variant",
      selectOutput: "Select output", desktopApp: "Desktop app", searchEntries: "Search entries",
      conflict: "The workspace changed outside this editor.", reload: "Reload", newEntry: "New entry",
      editEntry: "Edit entry", type: "Type", save: "Save", new: "New", delete: "Delete", loading: "Loading…",
      noOutput: "No generated output selected", noMatches: "No matching entries", noEntries: "No entries yet",
      untitled: "Untitled entry", discard: "Discard the unsaved changes?", unsupported: "This entry type is not part of the active profile.",
      unsaved: "Unsaved changes", saved: "Saved", reloaded: "Workspace reloaded", ready: "Ready",
      saving: "Saving…", deleting: "Deleting…", deleteConfirm: "Delete this entry?", changingProfile: "Changing profile…",
      importing: "Importing…",
      importPreview: "Compare with workspace", newItems: "New entries", identicalItems: "Identical entries skipped",
      changedItems: "Different versions skipped", importNew: "Import new entries",
      importTarget: "Add only new entries to {name}. Existing entries and the source file will stay unchanged.",
      nothingToImport: "No new entries to import. All files remain unchanged.",
      legacySetup: "TAcroMan now uses workspace folders. Your previous database was found at:\n\n{path}\n\nSelect it now for an explicit import? The original file will remain unchanged.",
      profileEditorTitle: "Edit LaTeX profiles", citationToolTitle: "Migrate citation keys",
      auditToolTitle: "Audit references", profileFile: "LaTeX profile file", duplicateProfile: "Duplicate profile",
      profileEditorHelp: "Use this window to define how TAcroMan stores and renders command types.\n\n1. Select an existing profile or duplicate one.\n2. Edit its metadata, output settings, and command schema.\n3. Save the profile. TAcroMan validates it and immediately regenerates the output with the selected profile.",
      citationToolHelp: "Use this window when citation keys changed between two bibliography files.\n\n1. Select the old and new bibliography.\n2. Analyse the proposed mappings and correct them if necessary.\n3. Add the TeX files or a project folder.\n4. Keep backups enabled and update the TeX files.",
      auditToolHelp: "Use this window to check which bibliography entries are used in a LaTeX project.\n\n1. Select the project folder.\n2. Select one of the discovered bibliography files.\n3. Run the audit.\n4. Review used, unused, and unknown citation keys; use the search field to narrow the results.",
      profileId: "Profile ID", profileName: "Name", description: "Description", preamble: "Preamble hint",
      header: "Header", footer: "Footer", separator: "Separator", sortBy: "Sort by", escapeMode: "Escape mode",
      usageTemplate: "Usage template", commandSchema: "Command schema (JSON)", saveProfile: "Save profile",
      choose: "Choose…", oldBibliography: "Old bibliography", newBibliography: "New bibliography",
      texFiles: "TeX files", addFiles: "Add files…", addFolder: "Add folder…", analyse: "Analyse mappings",
      createBackups: "Create .bak backups", applyMigration: "Update TeX files", addMapping: "Add mapping",
      use: "Use", oldKey: "Old key", newKey: "New key", status: "Status", method: "Method", title: "Title",
      projectFolder: "Project folder", referenceFile: "Reference file", audit: "Run audit",
      bibliography: "Bibliography", unusedReferences: "Unused references", citationOccurrences: "Citation occurrences", unknownKeys: "Unknown keys",
      key: "Key", author: "Author", file: "File", line: "Line", excerpt: "Excerpt",
      noResults: "No results", invalidJson: "The command schema is not valid JSON.",
      importConfirm: "Import acronym definitions from a TeX file?",
      cancel: "Cancel", discardAction: "Discard", importAction: "Import", skip: "Skip import",
      merge: "Merge", replace: "Replace", importMode: "Merge the imported acronyms or replace all entries in your own fragment?",
      mappingConflict: "Conflicting mappings for", deleted: "Entry deleted",
      deleteCopy: "Only your copy will be deleted. Other copies will remain visible.",
      copyDeleted: "Your copy was deleted. Another copy remains visible.",
      readOnlyEntry: "Read-only. This entry belongs to another participant.",
      exitConfirm: "Close TAcroMan?",
    },
    de: {
      menuFile: "Datei", openDatabase: "Workspace öffnen…", newDatabase: "Neuer Workspace…",
      importDatabase: "Bestehende Datenbank importieren…",
      importTex: "TeX-Datei importieren…", writeOutput: "Ausgabedatei schreiben", exit: "Beenden",
      menuProfiles: "LaTeX-Profile", editProfile: "Aktives LaTeX-Profil bearbeiten…", selectProfiles: "LaTeX-Profildatei auswählen…",
      latexProfile: "LaTeX-Profil", profileHelp: "Wähle das Ausgabeformat für alle Teilnehmer dieses Workspace.",
      menuTools: "Werkzeuge", citationMigration: "Zitationsschlüssel migrieren…", referenceAudit: "Referenzen prüfen…",
      menuLanguage: "Sprache", menuHelp: "Hilfe", help: "Hilfe", about: "Über TAcroMan", close: "Schließen",
      helpTitle: "TAcroMan-Hilfe",
      helpText: "Öffne den Workspace-Ordner, die Datei .tacroman-workspace.json oder eine Teilnehmerdatei mit der Endung .tacroman.json. Wähle deinen Teilnehmer, um deine Einträge zu bearbeiten. Dieser Rechner merkt sich die Auswahl für jeden Workspace.\n\nDas LaTeX-Profil bestimmt das Ausgabeformat für alle Teilnehmer. Eine Profildatei enthält eine Liste von Ausgabeformaten.",
      aboutText: "TAcroMan führt profildefinierte LaTeX-Einträge aus nutzereigenen Workspace-Fragmenten zusammen.",
      windowHelp: "Wofür ist dieses Fenster da?",
      generalHelpTooltip: "Dieses Fenster gibt dir einen kurzen Überblick über den normalen Arbeitsablauf. Lies die Hinweise, schließe das Fenster und wähle danach einen Workspace aus, um mit der Bearbeitung zu beginnen.",
      aboutHelpTooltip: "Dieses Fenster erklärt den Zweck von TAcroMan und das gemeinsame Workspace-Modell. Du musst hier nichts einstellen.",
      databaseLabel: "Workspace:", participantLabel: "Teilnehmer:", outputLabel: "Ausgabe:", selectDatabase: "Ordner öffnen…",
      openWorkspaceFile: "Datei öffnen…", workspaceFileTitle: "Workspace- oder Teilnehmerdatei öffnen…",
      switchParticipant: "Teilnehmer wechseln…", rename: "Umbenennen", chooseParticipant: "Teilnehmer wählen",
      participantHelp: "Wähle deinen Teilnehmer oder starte mit einer leeren Datei. Dieser Rechner merkt sich die Auswahl für diesen Workspace.",
      currentParticipant: "Aktiv", participantEntries: "{count} Einträge", participantEntry: "1 Eintrag",
      newParticipant: "Neuen Teilnehmer anlegen", useParticipant: "Teilnehmer verwenden", takeOver: "Bearbeitung übernehmen",
      oneDevice: "Bearbeite deine Einträge immer nur auf einem Rechner. Warte vor dem Wechsel, bis die Synchronisierung abgeschlossen ist.",
      otherDevice: "Die Bearbeitung ist auf einem anderen Rechner aktiv. Nach der Übernahme und der Synchronisierung kann der andere Rechner nur noch lesen.",
      confirmHandoff: "Ich habe die Bearbeitung auf dem anderen Rechner beendet und die Synchronisierung abgewartet.",
      readOnlyParticipant: "Schreibgeschützt. Wähle einen Teilnehmer, um auf diesem Rechner zu bearbeiten.",
      legacyCount: "Ältere VS-Code-Dateien gefunden ({count})", compareLegacy: "Datei vergleichen…",
      renameParticipant: "Teilnehmer umbenennen", participantPrompt: "Teilnehmername",
      conflictCenter: "Workspace-Konflikte", openConflicts: "Konflikte lösen",
      conflictHelp: "Verschiedene Teilnehmerfragmente enthalten denselben Profilschlüssel mit unterschiedlichen Werten. Du kannst nur deine eigene Variante bearbeiten, angleichen, umbenennen oder löschen. Die letzte konfliktfreie Ausgabe bleibt bestehen.",
      conflictCount: "Widersprüchliche Einträge blockieren die Ausgabe.",
      workspaceError: "Workspace-Fehler", actionRequired: "Aktion erforderlich",
      readOnly: "Schreibgeschützt", alignVariant: "Meine Variante angleichen", changeKey: "Schlüssel ändern",
      editOwn: "Meine Variante bearbeiten", deleteOwn: "Meine Variante löschen",
      selectOutput: "Ausgabe auswählen", desktopApp: "Desktop-App", searchEntries: "Einträge durchsuchen",
      conflict: "Der Workspace wurde außerhalb dieses Editors geändert.", reload: "Neu laden", newEntry: "Neuer Eintrag",
      editEntry: "Eintrag bearbeiten", type: "Typ", save: "Speichern", new: "Neu", delete: "Löschen", loading: "Laden…",
      noOutput: "Keine Ausgabedatei ausgewählt", noMatches: "Keine passenden Einträge", noEntries: "Noch keine Einträge",
      untitled: "Unbenannter Eintrag", discard: "Ungespeicherte Änderungen verwerfen?", unsupported: "Dieser Eintragstyp gehört nicht zum aktiven Profil.",
      unsaved: "Ungespeicherte Änderungen", saved: "Gespeichert", reloaded: "Workspace neu geladen", ready: "Bereit",
      saving: "Wird gespeichert…", deleting: "Wird gelöscht…", deleteConfirm: "Diesen Eintrag löschen?", changingProfile: "Profil wird gewechselt…",
      importing: "Import läuft…",
      importPreview: "Mit dem Workspace vergleichen", newItems: "Neue Einträge", identicalItems: "Identische Einträge übersprungen",
      changedItems: "Abweichende Einträge übersprungen", importNew: "Neue Einträge importieren",
      importTarget: "Nur neue Einträge zu {name} hinzufügen. Vorhandene Einträge und die Quelldatei bleiben unverändert.",
      nothingToImport: "Keine neuen Einträge zum Importieren. Alle Dateien bleiben unverändert.",
      legacySetup: "TAcroMan verwendet jetzt Workspace-Ordner. Deine bisherige Datenbank wurde hier gefunden:\n\n{path}\n\nMöchtest du sie jetzt ausdrücklich importieren? Die Ursprungsdatei bleibt unverändert.",
      profileEditorTitle: "LaTeX-Profile bearbeiten", citationToolTitle: "Zitationsschlüssel migrieren",
      auditToolTitle: "Referenzen prüfen", profileFile: "LaTeX-Profildatei", duplicateProfile: "Profil duplizieren",
      profileEditorHelp: "In diesem Fenster legst du fest, wie TAcroMan Befehlstypen speichert und ausgibt.\n\n1. Wähle ein vorhandenes Profil oder dupliziere es.\n2. Bearbeite Metadaten, Ausgabeoptionen und das Befehlsschema.\n3. Speichere das Profil. TAcroMan prüft es und erzeugt die Ausgabe sofort mit dem gewählten Profil neu.",
      citationToolHelp: "Dieses Fenster verwendest du, wenn sich Zitationsschlüssel zwischen zwei Bibliographien geändert haben.\n\n1. Wähle die alte und die neue Bibliographie.\n2. Analysiere die vorgeschlagenen Zuordnungen und korrigiere sie bei Bedarf.\n3. Füge die TeX-Dateien oder einen Projektordner hinzu.\n4. Lasse die Sicherungen aktiviert und aktualisiere die TeX-Dateien.",
      auditToolHelp: "Mit diesem Fenster prüfst du, welche Bibliographieeinträge in einem LaTeX-Projekt verwendet werden.\n\n1. Wähle den Projektordner.\n2. Wähle eine der gefundenen Bibliographiedateien.\n3. Starte die Prüfung.\n4. Kontrolliere verwendete, ungenutzte und unbekannte Zitationsschlüssel; mit der Suche grenzt du die Ergebnisse ein.",
      profileId: "Profil-ID", profileName: "Name", description: "Beschreibung", preamble: "Präambel-Hinweis",
      header: "Kopf", footer: "Fuß", separator: "Trennzeichen", sortBy: "Sortierung", escapeMode: "Maskierung",
      usageTemplate: "Verwendungsvorlage", commandSchema: "Befehlsschema (JSON)", saveProfile: "Profil speichern",
      choose: "Auswählen…", oldBibliography: "Alte Bibliographie", newBibliography: "Neue Bibliographie",
      texFiles: "TeX-Dateien", addFiles: "Dateien hinzufügen…", addFolder: "Ordner hinzufügen…", analyse: "Zuordnungen analysieren",
      createBackups: ".bak-Sicherungen anlegen", applyMigration: "TeX-Dateien aktualisieren", addMapping: "Zuordnung hinzufügen",
      use: "Nutzen", oldKey: "Alter Schlüssel", newKey: "Neuer Schlüssel", status: "Status", method: "Methode", title: "Titel",
      projectFolder: "Projektordner", referenceFile: "Referenzdatei", audit: "Prüfung starten",
      bibliography: "Bibliographie", unusedReferences: "Ungenutzte Referenzen", citationOccurrences: "Zitationsvorkommen", unknownKeys: "Unbekannte Schlüssel",
      key: "Schlüssel", author: "Autor", file: "Datei", line: "Zeile", excerpt: "Ausschnitt",
      noResults: "Keine Ergebnisse", invalidJson: "Das Befehlsschema ist kein gültiges JSON.",
      importConfirm: "Akronymdefinitionen aus einer TeX-Datei importieren?",
      cancel: "Abbrechen", discardAction: "Verwerfen", importAction: "Importieren", skip: "Import überspringen",
      merge: "Zusammenführen", replace: "Ersetzen", importMode: "Importierte Akronyme zusammenführen oder alle Einträge im eigenen Fragment ersetzen?",
      mappingConflict: "Widersprüchliche Zuordnungen für", deleted: "Eintrag gelöscht",
      deleteCopy: "Nur deine Kopie wird gelöscht. Andere Kopien bleiben sichtbar.",
      copyDeleted: "Deine Kopie wurde gelöscht. Eine weitere Kopie bleibt sichtbar.",
      readOnlyEntry: "Schreibgeschützt. Dieser Eintrag gehört zu einem anderen Teilnehmer.",
      exitConfirm: "TAcroMan schließen?",
    },
  };

  function text(key) {
    return texts[language]?.[key] || texts.en[key] || key;
  }

  function applyLanguage(nextLanguage) {
    language = nextLanguage === "de" ? "de" : "en";
    document.documentElement.lang = language;
    elements.profileSelect.title = text("profileHelp");
    elements.selectWorkspaceFile.title = text("workspaceFileTitle");
    elements.selectDatabase.title = text("openDatabase");
    elements.renameParticipant.title = text("renameParticipant");
    for (const node of document.querySelectorAll("[data-text]")) {
      node.textContent = text(node.dataset.text);
    }
    for (const node of document.querySelectorAll("[data-placeholder]")) {
      node.placeholder = text(node.dataset.placeholder);
      node.setAttribute("aria-label", text(node.dataset.placeholder));
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setStatus(message, kind) {
    elements.status.textContent = message || "";
    elements.status.dataset.kind = kind || "info";
  }

  function closeMenus() {
    for (const menu of document.querySelectorAll(".menu[open]")) menu.removeAttribute("open");
  }

  function configureWindowHelp(button, tooltip, helpKey) {
    const label = text("windowHelp");
    button.setAttribute("aria-label", label);
    button.title = label;
    tooltip.textContent = text(helpKey);
  }

  function showInfo(title, content, helpKey) {
    elements.infoTitle.textContent = title;
    elements.infoContent.textContent = content;
    configureWindowHelp(elements.infoHelp, elements.infoHelpTooltip, helpKey);
    elements.infoDialog.showModal();
  }

  // VS Code disallows native browser prompts. Keep one modal decision at a time
  // and never apply an answer to a snapshot that arrived while it was open.
  async function ask(title, message, accept, { alternate, danger = false, initialValue } = {}) {
    if (deciding) return null;
    const { actionDialog: dialog, actionInput: input } = elements;
    const original = snapshot;
    const deferred = deferredSnapshot;
    elements.actionTitle.textContent = title;
    elements.actionMessage.textContent = message;
    input.hidden = initialValue === undefined;
    input.value = initialValue ?? "";
    elements.actionAlternate.hidden = !alternate;
    elements.actionAlternate.textContent = alternate ? text(alternate) : "";
    elements.actionAccept.textContent = text(accept);
    elements.actionAccept.className = danger ? "button danger" : "button";
    dialog.returnValue = ""; // Escape must never reuse the previous response.
    deciding = true;
    try {
      dialog.showModal();
      if (!input.hidden) {
        input.focus();
        input.select();
      }
      await new Promise((resolve) => dialog.addEventListener("close", resolve, { once: true }));
      if (snapshot !== original || deferredSnapshot !== deferred) return null;
      if (dialog.returnValue === "accept") return accept;
      if (dialog.returnValue === "alternate") return alternate;
      return null;
    } finally {
      deciding = false;
    }
  }

  function toolButton(labelKey, onClick, secondary = true) {
    const button = el("button", `button${secondary ? " secondary" : ""}`, text(labelKey));
    button.type = "button";
    button.addEventListener("click", onClick);
    return button;
  }

  function toolField(labelKey, value = "", multiline = false) {
    const wrapper = el("label", "field");
    wrapper.append(el("span", "field-label", text(labelKey)));
    const control = el(multiline ? "textarea" : "input", "field-control");
    control.value = value ?? "";
    wrapper.append(control);
    return { wrapper, control };
  }

  function openTool(titleKey, helpKey) {
    elements.toolTitle.textContent = text(titleKey);
    configureWindowHelp(elements.toolHelp, elements.toolHelpTooltip, helpKey);
    if (!elements.toolDialog.open) elements.toolDialog.showModal();
  }

  function profileFormValue(id) {
    return document.getElementById(id)?.value ?? "";
  }

  function renderProfileEditor(selectedId) {
    if (!profileEditorState) return;
    const profiles = profileEditorState.profiles;
    const selected = profiles.find((profile) => profile.id === selectedId) || profiles[0];
    if (!selected) return;
    profileEditorState.originalId = selected.id;
    profileEditorState.editing = JSON.parse(JSON.stringify(selected));
    openTool("profileEditorTitle", "profileEditorHelp");
    elements.toolBody.replaceChildren();

    const top = el("div", "tool-row");
    const selectorField = toolField("profileFile", profileEditorState.profilesPath);
    selectorField.control.readOnly = true;
    const selector = el("select", "field-control");
    for (const profile of profiles) {
      const option = el("option", "", profile.name || profile.id);
      option.value = profile.id;
      option.selected = profile.id === selected.id;
      selector.append(option);
    }
    selector.addEventListener("change", () => renderProfileEditor(selector.value));
    top.append(selector, toolButton("duplicateProfile", () => {
      const duplicate = JSON.parse(JSON.stringify(profileEditorState.editing));
      duplicate.id = `${duplicate.id}-copy`;
      duplicate.name = `${duplicate.name} copy`;
      profileEditorState.profiles.push(duplicate);
      renderProfileEditor(duplicate.id);
      profileEditorState.originalId = null;
    }));
    elements.toolBody.append(top, selectorField.wrapper);

    const form = el("div", "profile-form");
    const fields = [
      ["profileId", "profile-id", selected.id, false], ["profileName", "profile-name", selected.name, false],
      ["description", "profile-description", selected.description, true], ["preamble", "profile-preamble", selected.preamble_hint, true],
      ["header", "profile-header", selected.header, true], ["footer", "profile-footer", selected.footer, true],
      ["separator", "profile-separator", selected.separator, true], ["sortBy", "profile-sort", selected.sort_by, false],
      ["usageTemplate", "profile-usage", selected.usage_template, true],
    ];
    for (const [label, id, value, multiline] of fields) {
      const item = toolField(label, value || "", multiline);
      item.control.id = id;
      if (multiline) item.wrapper.classList.add("wide");
      form.append(item.wrapper);
    }
    const escapeField = toolField("escapeMode");
    const escapeSelect = el("select", "field-control");
    escapeSelect.id = "profile-escape";
    for (const mode of ["none", "latex", "csv"]) {
      const option = el("option", "", mode);
      option.value = mode;
      option.selected = mode === selected.escape_mode;
      escapeSelect.append(option);
    }
    escapeField.control.replaceWith(escapeSelect);
    form.append(escapeField.wrapper);
    const commands = toolField("commandSchema", JSON.stringify(selected.commands || [], null, 2), true);
    commands.wrapper.classList.add("wide");
    commands.control.id = "profile-commands";
    commands.control.classList.add("commands-editor");
    form.append(commands.wrapper);
    elements.toolBody.append(form);

    const status = el("div", "tool-status");
    status.id = "profile-status";
    const actions = el("div", "tool-actions");
    actions.append(toolButton("saveProfile", () => {
      if (profileEditorState.stale || snapshot?.readOnly || deferredSnapshot) {
        status.textContent = text("conflict");
        status.dataset.kind = "error";
        return;
      }
      let commandSchema;
      try {
        commandSchema = JSON.parse(profileFormValue("profile-commands"));
      } catch (_error) {
        status.textContent = text("invalidJson");
        status.dataset.kind = "error";
        return;
      }
      const profile = {
        ...profileEditorState.editing,
        id: profileFormValue("profile-id").trim(),
        name: profileFormValue("profile-name").trim(),
        description: profileFormValue("profile-description"),
        preamble_hint: profileFormValue("profile-preamble"),
        header: profileFormValue("profile-header"),
        footer: profileFormValue("profile-footer"),
        separator: profileFormValue("profile-separator"),
        sort_by: profileFormValue("profile-sort").trim(),
        escape_mode: profileFormValue("profile-escape"),
        usage_template: profileFormValue("profile-usage"),
        commands: commandSchema,
      };
      host.postMessage({
        type: "saveProfile",
        originalId: profileEditorState.originalId,
        profile,
        revision: snapshot?.revision,
      });
      status.textContent = text("saving");
    }, false));
    elements.toolBody.append(actions, status);
  }

  function openCitationTool() {
    citationState = { oldBib: "", newBib: "", texFiles: [], matches: [], summary: null, result: "" };
    renderCitationTool();
  }

  function renderCitationTool() {
    if (!citationState) return;
    openTool("citationToolTitle", "citationToolHelp");
    elements.toolBody.replaceChildren();
    const grid = el("div", "tool-grid two-columns");
    const bibs = el("section", "tool-section");
    bibs.append(el("h3", "", text("citationToolTitle")));
    for (const [label, target, property] of [
      ["oldBibliography", "oldBib", "oldBib"], ["newBibliography", "newBib", "newBib"],
    ]) {
      const row = el("div", "tool-row");
      const field = toolField(label, citationState[property]);
      field.control.readOnly = true;
      row.append(field.wrapper, toolButton("choose", () => host.postMessage({ type: "chooseToolPath", target })));
      bibs.append(row);
    }
    bibs.append(toolButton("analyse", () => host.postMessage({
      type: "analyseCitations", oldBib: citationState.oldBib, newBib: citationState.newBib,
    }), false));

    const files = el("section", "tool-section");
    files.append(el("h3", "", text("texFiles")));
    const fileActions = el("div", "tool-actions");
    fileActions.append(
      toolButton("addFiles", () => host.postMessage({ type: "chooseToolPath", target: "texFiles" })),
      toolButton("addFolder", () => host.postMessage({ type: "chooseToolPath", target: "texFolder" })),
    );
    files.append(fileActions);
    const list = el("ul", "tool-list");
    citationState.texFiles.forEach((path, index) => {
      const item = el("li");
      item.append(el("span", "", path), toolButton("delete", () => {
        citationState.texFiles.splice(index, 1);
        renderCitationTool();
      }));
      list.append(item);
    });
    files.append(list);
    grid.append(bibs, files);
    elements.toolBody.append(grid);

    const mappingSection = el("section", "tool-section");
    mappingSection.append(el("h3", "", text("analyse")));
    const mappingActions = el("div", "tool-actions");
    mappingActions.append(toolButton("addMapping", () => {
      citationState.matches.push({ old_key: "", new_key: "", status: "manual", method: "manual", title: "", selected: true });
      renderCitationTool();
    }));
    mappingSection.append(mappingActions);
    const tableWrap = el("div", "tool-table-wrap");
    const table = el("table", "tool-table");
    const head = el("tr");
    for (const label of ["use", "oldKey", "newKey", "status", "method", "title", "delete"]) head.append(el("th", "", text(label)));
    const tableHead = el("thead");
    tableHead.append(head);
    table.append(tableHead);
    const body = el("tbody");
    citationState.matches.forEach((match, index) => {
      const row = el("tr");
      const selectedCell = el("td");
      const selected = el("input"); selected.type = "checkbox"; selected.checked = match.selected ?? (match.status === "matched" && match.old_key !== match.new_key);
      selected.addEventListener("change", () => { match.selected = selected.checked; });
      selectedCell.append(selected);
      const oldCell = el("td"); const oldInput = el("input"); oldInput.type = "text"; oldInput.value = match.old_key || "";
      oldInput.addEventListener("input", () => { match.old_key = oldInput.value; }); oldCell.append(oldInput);
      const newCell = el("td"); const newInput = el("input"); newInput.type = "text"; newInput.value = match.new_key || "";
      newInput.addEventListener("input", () => { match.new_key = newInput.value; }); newCell.append(newInput);
      const removeCell = el("td"); removeCell.append(toolButton("delete", () => { citationState.matches.splice(index, 1); renderCitationTool(); }));
      row.append(selectedCell, oldCell, newCell, el("td", "", match.status), el("td", "", match.method), el("td", "", match.title), removeCell);
      body.append(row);
    });
    table.append(body); tableWrap.append(table); mappingSection.append(tableWrap);
    if (citationState.summary) {
      mappingSection.append(el("div", "tool-status", JSON.stringify(citationState.summary)));
    }
    elements.toolBody.append(mappingSection);

    const backupLabel = el("label", "field-label");
    const backup = el("input"); backup.type = "checkbox"; backup.checked = citationState.backup !== false;
    backup.addEventListener("change", () => { citationState.backup = backup.checked; });
    backupLabel.append(backup, document.createTextNode(` ${text("createBackups")}`));
    const actions = el("div", "tool-actions");
    actions.append(backupLabel, toolButton("applyMigration", async () => {
      const mapping = {};
      for (const match of citationState.matches) {
        if (!match.selected) continue;
        const oldKey = (match.old_key || "").trim();
        const newKey = (match.new_key || "").trim();
        if (!oldKey || !newKey || oldKey === newKey) continue;
        if (mapping[oldKey] && mapping[oldKey] !== newKey) {
          showInfo(text("citationToolTitle"), `${text("mappingConflict")} ${oldKey}`, "citationToolHelp");
          return;
        }
        mapping[oldKey] = newKey;
      }
      const request = { type: "applyCitationMigration", mapping, paths: [...citationState.texFiles], backup: citationState.backup !== false };
      if (await ask(text("citationToolTitle"), `${text("applyMigration")}?`, "applyMigration")) host.postMessage(request);
    }, false));
    elements.toolBody.append(actions, el("div", "tool-status", citationState.result || ""));
  }

  function openAuditTool() {
    auditState = { project: snapshot?.outputPath ? snapshot.outputPath.replace(/[\\/][^\\/]+$/, "") : "", reference: "", referenceFiles: [], report: null, query: "" };
    renderAuditTool();
  }

  function auditTable(columns, rows) {
    const terms = (auditState?.query || "").toLocaleLowerCase().split(/\s+/).filter(Boolean);
    rows = rows.filter((item) => {
      const searchable = Object.values(item).join(" ").toLocaleLowerCase();
      return terms.every((term) => searchable.includes(term));
    });
    if (!rows.length) return el("div", "empty", text("noResults"));
    const wrap = el("div", "tool-table-wrap");
    const table = el("table", "tool-table");
    const head = el("tr");
    columns.forEach(([label]) => head.append(el("th", "", text(label))));
    const thead = el("thead"); thead.append(head); table.append(thead);
    const body = el("tbody");
    rows.forEach((item) => {
      const row = el("tr");
      columns.forEach(([, key, className]) => row.append(el("td", className || "", String(item[key] ?? ""))));
      body.append(row);
    });
    table.append(body); wrap.append(table); return wrap;
  }

  function renderAuditTool() {
    if (!auditState) return;
    openTool("auditToolTitle", "auditToolHelp");
    elements.toolBody.replaceChildren();
    const controls = el("section", "tool-section");
    for (const [label, target, property] of [
      ["projectFolder", "auditProject", "project"], ["referenceFile", "auditReference", "reference"],
    ]) {
      const row = el("div", "tool-row");
      const field = toolField(label, auditState[property]); field.control.readOnly = true;
      row.append(field.wrapper, toolButton("choose", () => host.postMessage({ type: "chooseToolPath", target })));
      controls.append(row);
    }
    if (auditState.referenceFiles.length) {
      const field = toolField("referenceFile");
      const select = el("select", "field-control");
      auditState.referenceFiles.forEach((path) => {
        const option = el("option", "", path); option.value = path; option.selected = path === auditState.reference; select.append(option);
      });
      select.addEventListener("change", () => { auditState.reference = select.value; });
      field.control.replaceWith(select); controls.append(field.wrapper);
    }
    controls.append(toolButton("audit", () => host.postMessage({
      type: "auditReferences", project: auditState.project, reference: auditState.reference,
    }), false));
    elements.toolBody.append(controls);
    if (!auditState.report) return;
    const report = auditState.report;
    const search = toolField("searchEntries", auditState.query);
    search.control.type = "search";
    search.control.addEventListener("change", () => {
      auditState.query = search.control.value;
      renderAuditTool();
    });
    elements.toolBody.append(search.wrapper);
    const summary = el("div", "audit-summary");
    for (const value of [
      `${report.bibliography.length} references`, `${report.usedKeys.length} used`,
      `${report.unused.length} unused`, `${report.unknownKeys.length} unknown`,
    ]) summary.append(el("span", "summary-chip", value));
    const results = el("div", "audit-results");
    results.append(
      el("h3", "", text("bibliography")),
      auditTable([["key", "key"], ["title", "title"], ["author", "author"]], report.bibliography),
      el("h3", "", text("unusedReferences")),
      auditTable([["key", "key"], ["title", "title"], ["author", "author"]], report.unused),
      el("h3", "", text("citationOccurrences")),
      auditTable([["file", "relativePath"], ["line", "line"], ["key", "key"], ["excerpt", "excerpt", "excerpt"]], report.occurrences),
      el("h3", "", text("unknownKeys")),
      auditTable([["key", "key"]], report.unknownKeys.map((key) => ({ key }))),
    );
    elements.toolBody.append(summary, results);
  }

  function commandForEntry(entry) {
    return snapshot.profile.commands.find((command) => command.id === entry.commandId);
  }

  function primaryValue(entry) {
    const command = commandForEntry(entry);
    const comparisonField = command?.fields.find((field) => field.comparisonGroup);
    const field = comparisonField || command?.fields[0];
    return field ? (entry.values[field.id] || "") : entry.commandId;
  }

  function secondaryValue(entry) {
    const primary = primaryValue(entry);
    return Object.values(entry.values).find((value) => value && value !== primary) || "";
  }

  function confirmDiscard() {
    return ask(text("unsaved"), text("discard"), "discardAction", { danger: true });
  }

  async function selectEntry(entry) {
    if (entry === selectedEntry || (dirty && !await confirmDiscard())) return;
    selectedEntry = entry;
    draftCommandId = entry.commandId;
    dirty = false;
    renderList();
    renderForm();
  }

  function renderList() {
    elements.entryList.replaceChildren();
    if (!snapshot) return;
    const query = elements.search.value.trim().toLocaleLowerCase();
    const entries = snapshot.entries
      .filter((entry) => !query || [entry.commandId, ...Object.values(entry.values)]
        .join(" ").toLocaleLowerCase().includes(query))
      .sort((left, right) => primaryValue(left).localeCompare(primaryValue(right), undefined, { sensitivity: "base" }));

    elements.count.textContent = `${entries.length} / ${snapshot.entries.length}`;
    if (!entries.length) {
      elements.entryList.append(el("div", "empty", query ? text("noMatches") : text("noEntries")));
      return;
    }
    for (const entry of entries) {
      const button = el("button", `entry-row${entry === selectedEntry ? " selected" : ""}`);
      button.type = "button";
      button.disabled = Boolean(deferredSnapshot);
      button.addEventListener("click", () => selectEntry(entry));
      const title = el("span", "entry-title", primaryValue(entry) || text("untitled"));
      const details = el("span", "entry-details", secondaryValue(entry));
      const command = commandForEntry(entry);
      const badge = el("span", "entry-command", command?.label || entry.commandId);
      const sourceLabels = (entry.sources || []).map((source) => `${source.owner} (${source.fragment})`);
      const owners = el("span", "entry-sources", sourceLabels.join(", "));
      owners.title = sourceLabels.join("\n");
      button.append(title, details, badge, owners);
      elements.entryList.append(button);
    }
  }

  function fieldControl(field, value) {
    const wrapper = el("label", "field");
    const caption = el("span", "field-label", field.label + (field.required ? " *" : ""));
    const control = field.multiline ? el("textarea", "field-control") : el("input", "field-control");
    control.name = field.id;
    control.value = value || "";
    control.required = field.required;
    control.autocomplete = "off";
    control.addEventListener("input", () => {
      dirty = true;
      setStatus(text("unsaved"), "warning");
    });
    wrapper.append(caption, control);
    return wrapper;
  }

  function renderForm() {
    elements.formFields.replaceChildren();
    if (!snapshot) return;
    const entry = selectedEntry;
    const selectedCommandId = entry?.commandId || draftCommandId || snapshot.profile.commands[0]?.id;
    elements.command.replaceChildren();
    for (const command of snapshot.profile.commands) {
      const option = el("option", "", command.label);
      option.value = command.id;
      option.selected = command.id === selectedCommandId;
      elements.command.append(option);
    }
    const command = snapshot.profile.commands.find((item) => item.id === selectedCommandId);
    if (entry && !command) {
      const unsupported = el("option", "", entry.commandId);
      unsupported.value = entry.commandId;
      unsupported.selected = true;
      unsupported.disabled = true;
      elements.command.prepend(unsupported);
    }
    elements.formTitle.textContent = entry ? text("editEntry") : text("newEntry");
    const editable = !snapshot.readOnly && entry?.editable !== false;
    elements.formDescription.textContent = snapshot.readOnly ? text("readOnly")
      : !editable ? text("readOnlyEntry")
      : command?.description || (entry ? text("unsupported") : "");
    elements.deleteButton.hidden = !entry || !editable;
    elements.saveButton.disabled = !command || !editable;
    elements.command.disabled = !editable;
    if (!command) return;
    for (const field of command.fields) {
      const wrapper = fieldControl(field, entry?.values[field.id] || "");
      wrapper.querySelector("input, textarea").disabled = !editable;
      elements.formFields.append(wrapper);
    }
  }

  async function editConflictVariant(variant, focusKey = false) {
    if (!variant?.editable || (dirty && !await confirmDiscard())) return;
    selectedEntry = { ...variant, localUid: variant.uid };
    draftCommandId = variant.commandId;
    dirty = false;
    elements.conflictDialog.close();
    renderList();
    renderForm();
    if (focusKey) {
      const command = snapshot.profile.commands.find((item) => item.id === variant.commandId);
      const keyField = command?.fields.find((field) => field.comparisonGroup);
      const control = [...elements.formFields.querySelectorAll("input, textarea")]
        .find((item) => item.name === keyField?.id);
      control?.focus();
      control?.select?.();
    }
  }

  async function alignConflict(conflict, target) {
    const local = conflict.variants.find((variant) => variant.editable);
    if (!local || !target || (dirty && !await confirmDiscard())) return;
    if (!await ask(text("alignVariant") + "?", `${conflict.label} · ${target.owner}`, "alignVariant")) return;
    host.postMessage({
      type: "saveEntry",
      revision: snapshot.revision,
      entry: { uid: local.uid, commandId: target.commandId, values: target.values },
    });
    elements.conflictDialog.close();
    setStatus(text("saving"), "info");
  }

  function renderConflictCenter() {
    elements.conflictBody.replaceChildren();
    for (const conflict of snapshot?.conflicts || []) {
      const section = el("section", "tool-section conflict-section");
      section.append(el("h3", "", conflict.label));
      const variants = el("div", "conflict-variants");
      const fieldNames = new Set(conflict.variants.flatMap((variant) => Object.keys(variant.values || {})));
      const differingFields = new Set([...fieldNames].filter((field) =>
        new Set(conflict.variants.map((variant) => variant.values?.[field] || "")).size > 1
      ));
      for (const variant of conflict.variants) {
        const editable = variant.editable && !snapshot.readOnly;
        const card = el("article", `conflict-variant${editable ? " own" : ""}`);
        card.append(el("h4", "", `${variant.owner} · ${variant.fragment} · ${text(editable ? "actionRequired" : "readOnly")}`));
        card.append(el("div", "entry-command", variant.commandId));
        const values = el("dl", "conflict-values");
        for (const key of fieldNames) {
          const className = differingFields.has(key) ? "conflict-different" : "";
          values.append(el("dt", className, key), el("dd", className, variant.values?.[key] || ""));
        }
        card.append(values);
        const actions = el("div", "tool-actions");
        if (editable) {
          const edit = el("button", "button secondary", text("editOwn"));
          edit.type = "button";
          edit.addEventListener("click", () => editConflictVariant(variant));
          const changeKey = el("button", "button secondary", text("changeKey"));
          changeKey.type = "button";
          changeKey.addEventListener("click", () => editConflictVariant(variant, true));
          const remove = el("button", "button danger", text("deleteOwn"));
          remove.type = "button";
          remove.addEventListener("click", () => deleteEntry(variant, true));
          actions.append(edit, changeKey, remove);
        } else if (conflict.localUids?.length && !snapshot.readOnly) {
          const align = el("button", "button secondary", text("alignVariant"));
          align.type = "button";
          align.addEventListener("click", () => alignConflict(conflict, variant));
          actions.append(align);
        }
        card.append(actions);
        variants.append(card);
      }
      section.append(variants);
      elements.conflictBody.append(section);
    }
    if (!snapshot?.conflicts?.length) elements.conflictBody.append(el("div", "empty", text("noResults")));
  }

  async function offerLegacyImport(next) {
    const message = text("legacySetup").replace("{path}", () => next.legacyDatabasePath);
    const answer = await ask(text("importDatabase"), message, "choose", { alternate: "skip" });
    if (answer === "choose") host.postMessage({ type: "importDatabase", revision: next.revision });
    if (answer === "skip") host.postMessage({ type: "dismissLegacySetup" });
  }

  function showParticipantPicker(message) {
    if (picker || deferredSnapshot || deciding) {
      host.postMessage({ type: "cancelParticipant", token: message.token });
      return;
    }
    picker = message;
    elements.participantWorkspace.textContent = message.workspacePath;
    elements.participantOptions.replaceChildren();
    elements.participantInput.value = "";
    for (const person of [...message.participants, { id: "new", name: text("newParticipant") }]) {
      const option = el("label", "participant-option");
      const radio = el("input");
      radio.type = "radio";
      radio.name = "participant";
      radio.value = person.id;
      radio.checked = person.id === message.suggestedId;
      const description = el("span");
      const current = person.id === message.currentId;
      description.append(el("strong", "", person.name + (current ? " · " + text("currentParticipant") : "")));
      if (person.id !== "new") {
        const count = person.count === 1 ? text("participantEntry")
          : text("participantEntries").replace("{count}", String(person.count));
        description.append(el("small", "", count + " · " + person.filename));
      }
      option.append(radio, description);
      elements.participantOptions.append(option);
    }
    updateParticipantChoice();
    elements.participantDialog.showModal();
  }

  function updateParticipantChoice() {
    const id = elements.participantForm.elements.participant.value;
    const selected = picker.participants.find((person) => person.id === id);
    const creating = id === "new";
    elements.handoffCheckbox.checked = false;
    elements.handoffConfirmation.hidden = !selected?.otherDevice;
    elements.participantNameField.hidden = !creating;
    elements.participantWarning.textContent = selected ? text(selected.otherDevice ? "otherDevice" : "oneDevice") : "";
    elements.participantAccept.textContent = text(creating ? "newParticipant" : selected?.otherDevice ? "takeOver" : "useParticipant");
    validateParticipantChoice();
  }

  function validateParticipantChoice() {
    const id = elements.participantForm.elements.participant.value;
    elements.participantAccept.disabled = !id || (id === "new" && !elements.participantInput.value.trim())
      || (!elements.handoffConfirmation.hidden && !elements.handoffCheckbox.checked);
  }

  function finishParticipantPicker(confirmed) {
    if (!picker) return;
    const { token } = picker;
    picker = null;
    elements.participantDialog.close();
    if (!confirmed) {
      host.postMessage({ type: "cancelParticipant", token });
      return;
    }
    const participantId = elements.participantForm.elements.participant.value;
    const choice = participantId === "new" ? { displayName: elements.participantInput.value.trim() } : { participantId };
    if (elements.handoffCheckbox.checked) choice.confirmHandoff = true;
    host.postMessage({ type: "selectParticipant", token, ...choice });
  }

  async function showImportPreview(message) {
    if (!snapshot || snapshot.readOnly || deferredSnapshot || message.revision !== snapshot.revision) return;
    const changed = message.changed || [];
    const added = message.added || [];
    const details = [
      message.path,
      text("newItems") + " (" + message.importedCount + ")",
      added.join(", "),
      text("identicalItems") + " (" + message.identicalDuplicates + ")",
      text("changedItems") + " (" + changed.length + ")",
      changed.join(", "),
      "",
      message.importedCount ? text("importTarget").replace("{name}", () => snapshot.owner.display_name)
        : text("nothingToImport"),
    ].join("\n");
    if (!message.importedCount) {
      showInfo(text("importPreview"), details, "nothingToImport");
      setStatus(text("nothingToImport"));
    } else if (await ask(text("importPreview"), details, "importNew")) {
      host.postMessage({ type: "commitDatabaseImport", token: message.token, revision: message.revision });
      setStatus(text("importing"), "info");
    }
  }

  function updateWriteAccess(locked) {
    elements.openConflicts.disabled = Boolean(deferredSnapshot);
    for (const control of [elements.profileSelect, elements.renameParticipant, elements.newButton, elements.compareLegacy,
      elements.menuImportDatabase, elements.menuImportTex, elements.menuEditProfile, elements.menuSelectProfiles]) {
      control.disabled = locked;
    }
    if (locked) {
      elements.saveButton.disabled = true;
      elements.deleteButton.hidden = true;
      elements.command.disabled = true;
      for (const input of elements.formFields.querySelectorAll("input, textarea")) input.readOnly = true;
    }
  }

  function renderWorkspaceState(next) {
    elements.participantNotice.hidden = !next.readOnly;
    const files = next.legacyFiles || [];
    elements.legacyFiles.hidden = files.length === 0;
    elements.legacySummary.textContent = text("legacyCount").replace("{count}", String(files.length));
    elements.legacyList.replaceChildren(...files.map((file) => el("li", "", file)));
    elements.outputPath.textContent = next.outputPath || text("noOutput");
    elements.workspaceConflicts.hidden = !next.conflicts?.length && !next.workspaceError;
    elements.workspaceConflictText.textContent = next.workspaceError
      ? `${text("workspaceError")}: ${next.workspaceError}`
      : (next.conflicts?.length ? `${next.conflicts.length} · ${text("conflictCount")}` : "");
    elements.openConflicts.hidden = !next.conflicts?.length;
  }

  function sameSelection(current, next) {
    return current && current.workspacePath === next.workspacePath && current.fragmentPath === next.fragmentPath
      && current.owner?.installation_id === next.owner?.installation_id;
  }

  function applySnapshot(next, reason) {
    const sameWorkspace = sameSelection(snapshot, next);
    // A watcher can repeat the last response. Don't reset drafts, dialogs or errors.
    const latest = deferredSnapshot || snapshot;
    if (reason === "external" && next !== deferredSnapshot && sameSelection(latest, next) && latest.revision === next.revision
        && latest.language === next.language && latest.readOnly === next.readOnly
        && latest.workspaceError === next.workspaceError && JSON.stringify(latest.profiles) === JSON.stringify(next.profiles)) {
      latest.outputPath = next.outputPath;
      latest.legacyFiles = next.legacyFiles;
      if (!deferredSnapshot) renderWorkspaceState(next);
      return;
    }
    if (reason === "external" && profileEditorState) profileEditorState.stale = true;
    if (elements.actionDialog.open) elements.actionDialog.close();
    if (picker) finishParticipantPicker(false);
    if (elements.conflictDialog.open) elements.conflictDialog.close();
    if (dirty && reason === "external") {
      deferredSnapshot = next;
      renderList();
      updateWriteAccess(true);
      elements.conflict.hidden = false;
      setStatus(text("conflict"), "warning");
      return;
    }
    const previous = selectedEntry;
    selectedEntry = previous && sameWorkspace ? next.entries.find((entry) => previous.localUid
      ? entry.localUid === previous.localUid : entry.uid === previous.uid) || null : null;
    snapshot = next;
    deferredSnapshot = null;
    applyLanguage(next.language || language);
    if (!next.readOnly && next.legacyDatabasePath && promptedLegacyPath !== next.legacyDatabasePath) {
      promptedLegacyPath = next.legacyDatabasePath;
      void offerLegacyImport(next);
    }
    elements.conflict.hidden = true;
    elements.databasePath.textContent = next.workspacePath;
    elements.databasePath.title = next.workspacePath;
    elements.participantName.textContent = next.owner?.display_name || "";
    elements.fragmentPath.textContent = next.fragmentPath?.split(/[\\/]/).pop() || "";
    elements.fragmentPath.title = next.fragmentPath || "";
    renderWorkspaceState(next);
    elements.profileSelect.replaceChildren();
    for (const profile of next.profiles || [{ id: next.profile.id, name: next.profile.name }]) {
      const option = el("option", "", profile.name);
      option.value = profile.id;
      option.selected = profile.id === next.profile.id;
      elements.profileSelect.append(option);
    }
    elements.openDesktop.hidden = next.hostKind === "desktop";
    elements.desktopMenubar.hidden = next.hostKind !== "desktop";
    renderConflictCenter();
    draftCommandId = selectedEntry?.commandId || null;
    dirty = false;
    renderList();
    renderForm();
    updateWriteAccess(Boolean(next.readOnly));
    if (!sameWorkspace) pendingDelete = null;
    if (reason === "mutation" && pendingDelete
        && !next.entries.some((entry) => entry.localUid === pendingDelete.uid)
        && !next.conflicts?.some((conflict) => conflict.localUids?.includes(pendingDelete.uid))) {
      setStatus(text(pendingDelete.shared ? "copyDeleted" : "deleted"), "success");
      pendingDelete = null;
    } else if (reason === "mutation") setStatus(text("saved"), "success");
    else if (reason === "external") setStatus(text("reloaded"), "info");
    else setStatus(text("ready"), "info");
  }

  function saveEntry(event) {
    event.preventDefault();
    if (!snapshot || snapshot.readOnly || deferredSnapshot || selectedEntry?.editable === false || pendingDelete) return;
    const values = {};
    for (const control of elements.formFields.querySelectorAll("input, textarea")) {
      values[control.name] = control.value;
    }
    host.postMessage({
      type: "saveEntry",
      revision: snapshot.revision,
      entry: {
        uid: selectedEntry?.localUid || selectedEntry?.uid || undefined,
        commandId: elements.command.value,
        values,
      },
    });
    setStatus(text("saving"), "info");
  }

  async function deleteEntry(entry, conflict = false) {
    if (!snapshot || snapshot.readOnly || deferredSnapshot || !entry || entry.editable === false || pendingDelete) return;
    const uid = entry.localUid || entry.uid;
    if (!uid) return;
    const revision = snapshot.revision;
    const shared = entry.sources?.length > 1;
    const label = [primaryValue(entry), secondaryValue(entry)].filter(Boolean).join(" — ");
    const details = [label || text("untitled"), shared && text("deleteCopy"), dirty && text("discard")];
    if (!await ask(text("deleteConfirm"), details.filter(Boolean).join("\n\n"),
      conflict ? "deleteOwn" : "delete", { danger: true })) return;
    pendingDelete = { shared, uid };
    if (conflict) elements.conflictDialog.close();
    setStatus(text("deleting"), "info");
    host.postMessage({ type: "deleteEntry", revision, uid });
  }

  function initialize() {
    for (const id of [
      "database-path", "fragment-path", "participant-name", "output-path", "profile-select", "search", "count", "entry-list", "editor-form",
      "form-title", "form-description", "command", "form-fields", "new-button", "delete-button",
      "save-button", "select-database", "rename-participant", "select-output", "open-desktop", "status", "conflict", "reload-conflict",
      "workspace-conflicts", "workspace-conflict-text", "open-conflicts", "conflict-dialog", "conflict-body", "conflict-close",
      "desktop-menubar", "menu-open-database", "menu-new-database", "menu-import-database", "menu-import-tex", "menu-write-output",
      "menu-exit", "menu-edit-profile", "menu-select-profiles", "menu-citation-migration", "menu-reference-audit",
      "menu-language-de", "menu-language-en", "menu-help", "menu-about", "info-dialog", "info-title", "info-content",
      "info-help", "info-help-tooltip", "tool-dialog", "tool-title", "tool-body", "tool-close", "tool-help", "tool-help-tooltip",
      "action-dialog", "action-title", "action-message", "action-input", "action-cancel", "action-alternate", "action-accept",
      "switch-participant", "select-workspace-file", "menu-open-workspace-file", "participant-notice", "participant-dialog",
      "participant-workspace", "participant-form", "participant-options", "participant-name-field", "participant-input",
      "participant-warning", "handoff-confirmation", "handoff-checkbox", "participant-cancel", "participant-accept",
      "legacy-files", "legacy-summary", "legacy-list", "compare-legacy",
    ]) elements[id.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = document.getElementById(id);

    elements.actionCancel.addEventListener("click", () => elements.actionDialog.close());
    elements.actionAlternate.addEventListener("click", () => elements.actionDialog.close("alternate"));
    elements.search.addEventListener("input", renderList);
    elements.editorForm.addEventListener("submit", saveEntry);
    elements.command.addEventListener("change", async () => {
      const nextCommandId = elements.command.value;
      if (dirty) {
        elements.command.value = selectedEntry?.commandId || draftCommandId || snapshot.profile.commands[0].id;
        if (!await confirmDiscard()) return;
      }
      selectedEntry = null;
      draftCommandId = nextCommandId;
      dirty = false;
      renderList();
      renderForm();
    });
    elements.newButton.addEventListener("click", async () => {
      if (dirty && !await confirmDiscard()) return;
      selectedEntry = null;
      draftCommandId = elements.command.value || snapshot?.profile.commands[0]?.id || null;
      dirty = false;
      renderList();
      renderForm();
      elements.formFields.querySelector("input, textarea")?.focus();
    });
    elements.deleteButton.addEventListener("click", () => deleteEntry(selectedEntry));
    function afterDiscard(action) {
      return async () => {
        if (!dirty || await confirmDiscard()) action();
      };
    }
    function bindSelection(button, type) {
      button.addEventListener("click", afterDiscard(() => host.postMessage({ type, revision: snapshot?.revision })));
    }
    bindSelection(elements.selectDatabase, "selectDatabase");
    bindSelection(elements.menuOpenDatabase, "selectDatabase");
    bindSelection(elements.selectWorkspaceFile, "selectWorkspaceFile");
    bindSelection(elements.menuOpenWorkspaceFile, "selectWorkspaceFile");
    bindSelection(elements.switchParticipant, "chooseParticipant");
    bindSelection(elements.compareLegacy, "importDatabase");
    bindSelection(elements.menuImportDatabase, "importDatabase");
    elements.participantOptions.addEventListener("change", updateParticipantChoice);
    elements.participantInput.addEventListener("input", validateParticipantChoice);
    elements.handoffCheckbox.addEventListener("change", validateParticipantChoice);
    elements.participantDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finishParticipantPicker(false);
    });
    elements.participantCancel.addEventListener("click", () => finishParticipantPicker(false));
    elements.participantForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!elements.participantAccept.disabled) finishParticipantPicker(true);
    });
    elements.renameParticipant.addEventListener("click", async () => {
      if (!snapshot || (dirty && !await confirmDiscard())) return;
      const initialValue = snapshot.owner?.display_name || "";
      if (!await ask(text("renameParticipant"), text("participantPrompt"), "save", { initialValue })) return;
      const displayName = elements.actionInput.value.trim();
      if (displayName) host.postMessage({ type: "renameParticipant", revision: snapshot.revision, displayName });
    });
    elements.selectOutput.addEventListener("click", afterDiscard(() => host.postMessage({ type: "selectOutput" })));
    elements.openDesktop.addEventListener("click", () => host.postMessage({ type: "openDesktop" }));
    elements.menuNewDatabase.addEventListener("click", afterDiscard(() => host.postMessage({ type: "newDatabase" })));
    elements.menuImportTex.addEventListener("click", async () => {
      if (!snapshot || (dirty && !await confirmDiscard())) return;
      const hasLocalEntries = snapshot.entries.some((entry) => entry.editable !== false)
        || snapshot.conflicts?.some((conflict) => conflict.localUids?.length);
      const answer = hasLocalEntries
        ? await ask(text("importTex"), text("importMode"), "replace", { alternate: "merge", danger: true })
        : await ask(text("importTex"), text("importConfirm"), "importAction");
      if (!answer) return;
      host.postMessage({ type: "importTex", mode: answer === "replace" ? "replace" : "merge", revision: snapshot.revision });
      setStatus(text("importing"), "info");
    });
    elements.menuWriteOutput.addEventListener("click", afterDiscard(() => host.postMessage({ type: "writeOutput" })));
    elements.menuExit.addEventListener("click", async () => {
      if (await ask(text("exitConfirm"), dirty ? text("discard") : "", "exit", { danger: dirty })) {
        host.postMessage({ type: "exitApp" });
      }
    });
    elements.menuEditProfile.addEventListener("click", afterDiscard(() => host.postMessage({ type: "openProfileEditor" })));
    elements.menuSelectProfiles.addEventListener("click", afterDiscard(() => host.postMessage({
      type: "selectProfiles",
      revision: snapshot?.revision,
    })));
    elements.menuCitationMigration.addEventListener("click", openCitationTool);
    elements.menuReferenceAudit.addEventListener("click", openAuditTool);
    elements.menuLanguageDe.addEventListener("click", afterDiscard(() => host.postMessage({ type: "setLanguage", language: "de" })));
    elements.menuLanguageEn.addEventListener("click", afterDiscard(() => host.postMessage({ type: "setLanguage", language: "en" })));
    elements.menuHelp.addEventListener("click", () => showInfo(text("helpTitle"), text("helpText"), "generalHelpTooltip"));
    elements.menuAbout.addEventListener("click", () => showInfo("TAcroMan", text("aboutText"), "aboutHelpTooltip"));
    elements.toolClose.addEventListener("click", () => elements.toolDialog.close());
    elements.openConflicts.addEventListener("click", () => {
      renderConflictCenter();
      elements.conflictDialog.showModal();
    });
    elements.conflictClose.addEventListener("click", () => elements.conflictDialog.close());
    elements.desktopMenubar.addEventListener("click", (event) => {
      if (event.target.closest("button")) closeMenus();
    });
    for (const menu of elements.desktopMenubar.querySelectorAll(".menu")) {
      menu.addEventListener("toggle", () => {
        if (!menu.open) return;
        for (const other of elements.desktopMenubar.querySelectorAll(".menu[open]")) {
          if (other !== menu) other.removeAttribute("open");
        }
      });
    }
    document.addEventListener("click", (event) => {
      if (!event.target.closest(".menu")) closeMenus();
    });
    elements.profileSelect.addEventListener("change", async () => {
      const profileId = elements.profileSelect.value;
      if (dirty) {
        elements.profileSelect.value = snapshot.profile.id;
        if (!await confirmDiscard()) return;
      }
      selectedEntry = null;
      draftCommandId = null;
      dirty = false;
      host.postMessage({
        type: "selectProfile",
        profileId,
        revision: snapshot?.revision,
      });
      setStatus(text("changingProfile"), "info");
    });
    elements.reloadConflict.addEventListener("click", async () => {
      if (!deferredSnapshot || (dirty && !await confirmDiscard())) return;
      selectedEntry = null;
      dirty = false;
      applySnapshot(deferredSnapshot, "external");
    });
    window.addEventListener("message", async (event) => {
      const message = event.data;
      if (message?.type === "snapshot") applySnapshot(message.snapshot, message.reason);
      if (message?.type === "participantPicker") showParticipantPicker(message);
      if (message?.type === "importPreview") await showImportPreview(message);
      if (message?.type === "error") {
        pendingDelete = null;
        setStatus(message.message, "error");
        if (elements.toolDialog.open) {
          const error = el("div", "tool-status", message.message);
          error.dataset.kind = "error";
          elements.toolBody.append(error);
        }
      }
      if (message?.type === "profileEditor") {
        profileEditorState = message;
        renderProfileEditor(message.selectedProfileId);
      }
      if (message?.type === "toolPaths") {
        if (citationState && ["oldBib", "newBib", "texFiles", "texFolder"].includes(message.target)) {
          if (message.target === "oldBib" || message.target === "newBib") citationState[message.target] = message.paths[0] || "";
          else citationState.texFiles = [...new Set([...citationState.texFiles, ...message.paths])].sort();
          renderCitationTool();
        }
        if (auditState && message.target === "auditProject") {
          auditState.project = message.paths[0] || "";
          auditState.reference = "";
          auditState.referenceFiles = [];
          auditState.report = null;
          renderAuditTool();
          if (auditState.project) host.postMessage({ type: "discoverReferences", project: auditState.project });
        }
        if (auditState && message.target === "auditReference") {
          auditState.reference = message.paths[0] || "";
          auditState.report = null;
          renderAuditTool();
        }
      }
      if (message?.type === "citationAnalysis" && citationState) {
        citationState.matches = message.matches.map((match) => ({
          ...match,
          selected: match.status === "matched" && match.old_key !== match.new_key,
        }));
        citationState.summary = message.summary;
        renderCitationTool();
      }
      if (message?.type === "citationMigrationResult" && citationState) {
        citationState.result = `${message.replacements} replacements in ${message.filesChanged} of ${message.filesConsidered} files.`;
        renderCitationTool();
      }
      if (message?.type === "referenceFiles" && auditState) {
        auditState.project = message.project;
        auditState.referenceFiles = message.paths;
        if (!auditState.reference || !message.paths.includes(auditState.reference)) auditState.reference = message.paths[0] || "";
        renderAuditTool();
      }
      if (message?.type === "referenceAudit" && auditState) {
        auditState.report = message;
        renderAuditTool();
      }
    });
    window.addEventListener("pywebviewready", () => {
      while (queuedDesktopMessages.length) bridge.postMessage(queuedDesktopMessages.shift());
    });
    host.postMessage({ type: "ready" });
  }

  document.addEventListener("DOMContentLoaded", initialize);
}());
