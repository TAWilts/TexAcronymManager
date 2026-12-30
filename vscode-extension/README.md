<p align="center">
  <img src="https://raw.githubusercontent.com/TAWilts/TexAcronymManager/main/vscode-extension/assets/icon.png"
       width="128"
       alt="TAcroMan logo">
</p>

<h1 align="center">TAcroMan</h1>

<p align="center">
  <strong>Smart acronym support for LaTeX in Visual Studio Code.</strong><br>
  Write first — let TAcroMan take care of the acronym commands.
</p>

<p align="center">
  <a href="https://github.com/TAWilts/TexAcronymManager">GitHub</a>
  ·
  <a href="https://github.com/TAWilts/TexAcronymManager/issues">Report an issue</a>
</p>

---

The Tex Acronym Manager (TAcroMan) helps you use acronyms consistently while writing LaTeX documents.

Instead of repeatedly looking up acronym keys or manually replacing plain text,
TAcroMan connects a shared acronym workspace directly to Visual Studio Code and provides:

- acronym-aware completion for commands such as `\ac{...}`;
- suggestions for acronyms written as plain text;
- lookup by both **short form** and **long form**;
- an integrated acronym browser in the VS Code sidebar;
- interactive scanning and replacement of acronyms in existing text;
- live synchronization of all participant fragments.

Use **Ctrl+Space** (`Ctrl+Whitespace`) to see the suggested acronyms.

It is especially useful for theses, dissertations, papers, reports, and other
large LaTeX projects with many acronyms.

<p align="center">
  <img src="https://raw.githubusercontent.com/TAWilts/TexAcronymManager/main/vscode-extension/assets/tacroman-demo.gif"
       alt="TAcroMan feature demonstration">
</p>

## ✨ Features

### 1. Complete `\ac{...}` commands

Start typing an acronym command:

```tex
\ac{AU
```
Then press **Ctrl+Space** (`Ctrl+Whitespace`)(as it always will be...).
TAcroMan searches the merged workspace and suggests matching acronyms:

```tex
\ac{AUV}
```

The suggestion shows the acronym together with its long form, so you can choose
the right entry without leaving the editor.

---

### 2. Convert plain acronyms to LaTeX commands

If you type an acronym directly in your text:

```tex
The AUV performs the mission autonomously.
```

TAcroMan can suggest:

```tex
The \ac{AUV} performs the mission autonomously.
```

Plural forms are supported as well:

```tex
Several AUVs were deployed.
```

can become:

```tex
Several \acp{AUV} were deployed.
```

The singular and plural commands are configurable.

---

### 3. Search by long form

Forgot the acronym itself?

Just start typing the long form:

```text
autonomous underwater...
```

TAcroMan can still find:

```tex
\ac{AUV}
```

This works through normal VS Code IntelliSense and lets you search the merged
workspace by both abbreviation and meaning.

---

### 4. Manage acronyms directly from VS Code

TAcroMan adds its own view to the **Secondary Side Bar**.

There you can:

- browse all acronyms in the active workspace;
- search and filter the acronym list;
- see short and long forms at a glance;
- insert `\ac{...}` or `\acp{...}`;
- select or reload the active workspace;
- open the integrated editor to add, edit, or delete entries.

The optional desktop application can still be launched through
**TAcroMan: Open Desktop Application**.

Workspace changes are detected automatically — there is normally no need
to reload the extension manually.

---

### 5. Check an existing file for acronyms

Already have a chapter, paper, or older LaTeX file containing plain acronyms?

Use:

**TAcroMan: Check Current File for Acronyms**

TAcroMan scans the active `.tex` file for known short and long forms.

For every occurrence, you decide individually whether it should be replaced.

Example:

```tex
The autonomous underwater vehicle uses a DVL.
```

TAcroMan may suggest:

```tex
The \ac{AUV} uses a \ac{DVL}.
```

For each match you can:

- **Replace**
- **Skip**
- **Stop checking**

The scanner avoids common non-text contexts such as existing acronym commands,
comments, citations, references, labels, acronym definitions, and verbatim
content.

---

## 🚀 Getting started

### 1. Install the extension

Install **TAcroMan** from the Visual Studio Code Extensions view.

---

### 2. Create or select a TAcroMan workspace

Click **Open TAcroMan** in the Secondary Side Bar or press `Ctrl+Shift+P` and
run **TAcroMan: Open TAcroMan**.

TAcroMan reopens the last workspace saved on this computer. With no saved
workspace, it checks each local VS Code project root for a
`.tacroman-workspace.json` manifest. It opens the workspace if exactly one
root contains a manifest. If several match, use **TAcroMan: Select Workspace**
to choose one. With no match, it opens or creates `~/TAcroMan/workspace`.
Without a saved workspace, the desktop app checks its current working directory.
Neither app searches subfolders.

| Starting point | Action |
| --- | --- |
| An existing folder | Click **Open folder…** in the manager or run **TAcroMan: Select Workspace**. |
| A manifest or participant file | Click **Open file…** or right-click `.tacroman-workspace.json` or `*.tacroman.json` in Explorer and choose **TAcroMan: Open Workspace from File**. |
| A new project | Run **TAcroMan: Create Workspace** and choose a folder. |

The manager opens the whole workspace. A participant file suggests its owner
in the picker. Keep that file with its manifest and the other participants'
files. Select your existing participant by name, filename and entry count, or
choose **Create new participant…** if you need a separate, empty file.

Save your first entry. On a fresh setup with a project open, the extension
defaults to `entries.tex` in the project folder. Use
**TAcroMan: Select Generated TeX Output** to pick a different file.

### Participants and LaTeX profiles

A **participant** owns a file of entries. Use **Switch participant…** in the
manager, **Switch participant** in the sidebar or **TAcroMan: Switch Participant**
in the Command Palette to change whose entries you edit.
**Rename** changes the display name and filename while keeping the same ID.

The **LaTeX profile** controls the fields, validation and output for everyone.
Choosing one in the manager saves it in the workspace manifest. To add formats,
put a JSON array of LaTeX profiles in `tacroman-render-profiles.json` in the
workspace folder. The desktop app also includes a profile editor.

### Compare an older database

The manager lists older `*.vscode.json` files in the workspace. They are never
imported automatically. Select the destination workspace and participant,
then use **Compare file…** or right-click the file in Explorer and choose
**TAcroMan: Open Workspace from File**. For other schema-v1 or schema-v2
databases such as `entries.json`, run **TAcroMan: Import Existing Database**.

Check the preview against all participants. **Import new only** adds new
entries to your participant. Identical entries and different versions of
existing entries are skipped. Duplicate IDs in the source are rejected.
Existing entries and the source file stay unchanged. Compare again if either
the workspace or source changes before confirmation.

---

### 3. Start writing

Try any of the following:

```tex
\ac{
```

```text
AUV
```

```text
autonomous underwater
```

or open the TAcroMan sidebar and browse the merged workspace directly.

---

## 🔄 Live workspace synchronization

The extension and desktop app share `~/TAcroMan/state.json` on this computer.
The file records the device ID, active workspace and participant choice for
each workspace. Never synchronize this file or copy it to a new computer.
Share the entire workspace folder instead, including its hidden files.

### Move editing to another computer

Version 1.2.0 opens existing 1.1.0 workspaces and recognizes a participant
matching the previous installation ID. Back up the folder and upgrade both
apps on all devices first. Older versions ignore the new device markers.

1. Save your changes, close VS Code and TAcroMan on the previous computer and
   wait for the full workspace to synchronize on both devices.
2. Open the workspace on the new computer. If the picker does not appear,
   run **TAcroMan: Switch Participant**. Select your own participant and
   confirm **Edit on this device**.
3. Wait for the `.tacroman-device-<participant-id>.json` marker to synchronize.
   Your participant becomes read-only on the previous device. Repeat these
   steps to move editing back.

Choosing an existing participant explicitly updates its marker without
rewriting entries. A new participant gets a marker on the first write.
Closing the app leaves the marker in place. Reopening a saved workspace
does not reclaim editing access.

The marker helps prevent accidental edits. Anyone with write access to the
folder can choose a participant. Offline copies cannot detect each other.
Edit each participant on one computer at a time. If using Git, share marker
changes along with the entries.

A temporary `.tacroman-write.lock` directory coordinates writes on the same
filesystem. After a crash, remove an empty, stale lock directory only when
both apps are closed on all devices and synchronization has finished. Keep
the device markers.

### Working with multiple authors

Each author chooses their own participant. The extension watches the manifest,
participant files, device markers and local state, and periodically checks
for missed events. Invalid files or conflicts stop output generation while
preserving the last valid output.

Identical entries appear and export once. Deletion removes only your copy.
Another participant's identical copy remains visible and read-only. For
different versions of the same key, use **Resolve conflicts** in the manager.
Conflicted entries are withheld from completion and Quick Fixes until their
owners resolve the differences.

---

## 🧭 TAcroMan sidebar

The sidebar provides quick access to the most common actions:

- **Check current file for acronyms**
- **Open TAcroMan**
- view the active workspace
- search/filter acronyms
- reload the workspace
- **Open workspace from file**
- **Switch participant**
- select another workspace
- insert singular or plural acronym commands

Right-click an acronym to insert it directly into the active LaTeX document.

---

## ⌨️ Commands

Open the Command Palette with `Ctrl+Shift+P` and search for **TAcroMan**.

| Command | Description |
| --- | --- |
| **TAcroMan: Check Current File for Acronyms** | Scan the active `.tex` file and review replacements interactively |
| **TAcroMan: Open TAcroMan** | Open the integrated acronym manager |
| **TAcroMan: Open Desktop Application** | Open the optional desktop application |
| **TAcroMan: Select Workspace** | Open an existing workspace folder |
| **TAcroMan: Open Workspace from File** | Open a manifest or participant file, or compare an older VS Code database |
| **TAcroMan: Create Workspace** | Create a workspace in a selected folder |
| **TAcroMan: Switch Participant** | Choose an existing participant or create a new one |
| **TAcroMan: Rename Participant** | Rename the selected participant while keeping its ID |
| **TAcroMan: Import Existing Database** | Compare an older database and optionally add new entries |
| **TAcroMan: Select Workspace (Legacy Alias)** | Compatibility command for `tacroman.selectDatabase` |
| **TAcroMan: Select Generated TeX Output** | Choose an output file |
| **TAcroMan: Filter Acronyms** | Search the sidebar list |
| **TAcroMan: Clear Acronym Filter** | Restore the full list |
| **TAcroMan: Reload Workspace** | Force the current workspace to reload |
| **TAcroMan: Insert `\ac{...}`** | Insert the selected acronym in singular form |
| **TAcroMan: Insert `\acp{...}`** | Insert the selected acronym in plural form |

---

## ⚙️ Configuration

For most users, the default settings should work without modification.

<details>
<summary><strong>Show advanced settings</strong></summary>

### `tacroman.latexCommands`

Defines the LaTeX commands for which acronym completion is enabled.

For example:

```json
[
  "ac",
  "acp"
]
```

---

### `tacroman.plainTextCompletion`

Enable suggestions while typing acronym short forms or long forms directly in
normal LaTeX text.

---

### `tacroman.plainTextDiagnostics`

Detect known acronyms written as plain text and offer Quick Fixes.

---

### `tacroman.quickFixSingularCommand`

LaTeX command used for singular replacements.

Default:

```text
ac
```

---

### `tacroman.quickFixPluralCommand`

LaTeX command used for plural replacements.

Default:

```text
acp
```

---

### `tacroman.inferPlainTextPlurals`

Allows TAcroMan to recognize simple plural forms even when no explicit plural is
stored in the workspace.

---

### `tacroman.ignoredArgumentCommands`

Defines LaTeX commands whose braced arguments should not be interpreted as
normal prose during acronym detection.

---

### `tacroman.launchArguments`

Additional arguments passed when launching the desktop application.

</details>

---

## 🖥️ TAcroMan desktop application

The VS Code extension is part of the larger
[TAcroMan project](https://github.com/TAWilts/TexAcronymManager).

The integrated editor and desktop application share the same interface,
workspace, participant selection, LaTeX profile and output settings. Install
the optional desktop app from the
[latest release](https://github.com/TAWilts/TexAcronymManager/releases/latest)
or the Python `tacroman` package. Start it once from its permanent location
before using **TAcroMan: Open Desktop Application**.

The desktop menu includes **LaTeX profiles → Edit active LaTeX profile…**,
citation migration and reference auditing.

## 🧭 Roadmap

- Suggest converting a word or phrase to an acronym command when it occurs a
  configurable number of times in the document.
- Add an online acronym check to determine whether the spelling is correct,
  whether an acronym is commonly used, and whether alternative acronyms exist.

---

## 🤝 Works alongside LaTeX Workshop

TAcroMan is designed to complement
[LaTeX Workshop](https://marketplace.visualstudio.com/items?itemName=James-Yu.latex-workshop).

It does not modify LaTeX Workshop and does not replace its LaTeX editing,
building, citation, or navigation features.

TAcroMan simply adds acronym-specific tooling on top of your normal VS Code
LaTeX workflow.

---

## 🐛 Feedback and feature requests

Found a bug or have an idea for another acronym workflow?

Please open an issue:

**https://github.com/TAWilts/TexAcronymManager/issues**

If possible, include:

- your VS Code version;
- your TAcroMan extension version;
- your operating system;
- a small LaTeX example that reproduces the issue.

---

## 👨‍💻 Development

The VS Code extension lives in the same repository as the desktop application.

To build it locally on Windows:

```powershell
.\build-vscode-extension.cmd
```

The script installs dependencies from the lock file, runs the extension tests
and builds the VSIX.

### Package version

Set `vscode-extension/VERSION` to the same release version as the desktop app,
for example `1.2.0`. Run `npm run package` from `vscode-extension/` to update
the manifests and build `tacroman-vscode-1.2.0.vsix`. Rebuilding replaces the
previous local package without changing the version.

Alternatively, from `vscode-extension/`:

```bash
npm ci
npm test
npm run package
```

---

## 📄 License

TAcroMan is released under the **MIT License**.

## Linux development

The VS Code extension itself is platform-independent. Build it on Linux with:

```bash
bash build-vscode-extension.sh
```

For desktop integration, install and start TAcroMan with `bash install-linux.sh`
and `bash run-tacroman.sh`. Both frontends use `~/TAcroMan/state.json`.
