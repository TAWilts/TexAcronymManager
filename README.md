<p align="center">
  <img src="https://raw.githubusercontent.com/TAWilts/TexAcronymManager/main/vscode-extension/assets/icon.png" width="128" alt="TAcroMan logo">
</p>

<h1 align="center">TAcroMan</h1>

<p align="center">
  <strong>One shared workspace. One interface. Safe collaboration from Desktop and Visual Studio Code.</strong>
</p>

<p align="center">
  <a href="https://github.com/TAWilts/TexAcronymManager/releases/latest">Download</a>
  ·
  <a href="https://github.com/TAWilts/TexAcronymManager/tree/main/vscode-extension">VS Code extension</a>
  ·
  <a href="https://github.com/TAWilts/TexAcronymManager/issues">Issues & feedback</a>
</p>

TAcroMan is a profile-driven acronym and glossary manager for LaTeX projects.
The desktop application and VS Code extension share one interface. Each
participant owns a file of entries in the workspace. Both apps show the merged
entries and let you keep your participant when you change computers.

LaTeX profiles define the fields, validation, completion behavior, and generated
output. This makes TAcroMan suitable for
`acronym`, `acro`, `glossaries-extra`, CSV, and custom text-based workflows.

<p align="center">
  <img src="https://raw.githubusercontent.com/TAWilts/TexAcronymManager/main/vscode-extension/assets/tacroman-demo.gif" alt="TAcroMan in Visual Studio Code">
</p>

## ✨ What TAcroMan does

### 1. Manage entries in one shared interface

Create, edit, duplicate, filter, and delete entries in the table. The editor form
stays visible while the table scrolls, so larger workspaces remain comfortable to
work with.

Validation is derived from the active profile. Required fields, duplicate keys,
and profile-specific rules are checked before data is saved.

### 2. Complete LaTeX acronym commands

Start typing an acronym in a TeX document and select a matching entry. TAcroMan
ranks exact acronym matches ahead of incidental matches in descriptions or other
metadata.

Press **Ctrl+Space** to open the suggestions. Depending on the configured
command, completion can insert:

```latex
\ac{auv}
\acp{auv}
\acl{auv}
```

### 3. Convert plain acronyms to LaTeX commands

If you write a known acronym directly in normal text:

```latex
The AUV performs the mission autonomously.
```

TAcroMan can offer a Quick Fix:

```latex
The \ac{AUV} performs the mission autonomously.
```

Plural forms are supported as well, for example `AUVs` → `\acp{AUV}`. The
singular and plural commands are configurable.

### 4. Search by long form and check existing files

Forgot the acronym key? Start typing a known long form such as
`autonomous underwater`. IntelliSense can still find `\ac{AUV}`.

The extension can scan the active TeX document for known entries. This makes it
easy to review older chapters and decide for each plain-text occurrence whether
it should be replaced. Existing commands, comments, citations, labels,
definitions, and verbatim content are ignored.

### 5. Generate profile-driven output

TAcroMan turns the merged workspace into the format described by its shared
profile. Included profiles cover:

| Profile | Typical output |
| --- | --- |
| `acronym-package` | `\acro{AUV}{autonomous underwater vehicle}` |
| `acronym-complete-snippet` | Complete `acronym` environment snippets |
| `acro-package` | Entries for the `acro` package |
| `glossaries-extra` | Glossary and acronym declarations |
| `csv` | Delimited exports |

Custom profiles can generate other line-oriented formats without changing the
application code.

### 6. Use the desktop specialist tools

The standalone application contains the shared manager plus tools for larger
maintenance jobs:

- **Profile editor:** edit command types, fields, templates, validation rules,
  and output behavior with immediate validation.
- **Citation migration:** compare an old and a new bibliography, review detected
  key mappings, update TeX files, and optionally create backups.
- **Reference audit:** compare bibliography keys with citations used in TeX
  files and inspect unused, unknown, and repeated references.
- **TeX import:** import compatible declarations from an existing TeX file into
  your participant fragment.
- **Output control:** choose the active workspace, profile, output location, and
  regenerate the TeX file on demand.
- **Contextual help:** every dialog includes a circled question mark explaining
  its purpose and the steps to complete the task.

### 7. Stay synchronized

The desktop app and extension watch the manifest and all participant fragments.
Identical duplicates are merged once. Divergent variants are shown in the conflict
center and block regeneration without replacing the last valid output.

## 🚀 Getting started

### Desktop application

Download the archive for your system from the
[latest GitHub release](https://github.com/TAWilts/TexAcronymManager/releases/latest):

- **Windows:** `TAcroMan-<version>-windows-x64.zip`
- **Linux:** `TAcroMan-<version>-linux-x64.tar.gz`

Extract the archive and start `TAcroMan/TAcroMan.exe` on Windows or
`TAcroMan/TAcroMan` on Linux. The packaged application does not require a
separate Python installation. Windows requires the Microsoft Edge WebView2
Runtime. Since 1.1.0, the Windows app ships as a single executable that extracts
its dependencies at launch. Start it once from its permanent location so the
VS Code extension can find it.

**Windows startup problems with older downloads**

Windows can mark DLLs extracted from a downloaded ZIP as coming from the
Internet. This can prevent .NET from loading `Python.Runtime.dll` or
`Microsoft.Web.WebView2.Core.dll` (error `0x80131515`). Check the source
and compare the ZIP's SHA-256 hash with the release's `SHA256SUMS.txt` first.
For a trusted archive, open the ZIP's **Properties**, select **Unblock**
(**Zulassen**) if offered, and extract it again to a fresh folder. Keep your
workspace and local state separate from the application files.

### VS Code extension

In VS Code, install TAcroMan from Extensions or choose **Extensions: Install
from VSIX...** and select `tacroman-vscode-<version>.vsix` from the same
GitHub release (starting with 1.1.0). Reload the VS Code window when prompted.

Click **Open TAcroMan** in the Secondary Side Bar or run
**TAcroMan: Open TAcroMan** from the Command Palette. The extension includes the full manager
and works independently of the desktop application.

### Open or create a workspace

A workspace is a folder. A **participant** determines whose entries you can
edit. The **LaTeX profile** sets the format for everyone in the workspace.

Both apps reopen the last workspace saved on this computer. With no saved
workspace, the desktop app looks for `.tacroman-workspace.json` in the current
working directory. VS Code checks the roots of local projects in the window.
If several roots contain a manifest, use **TAcroMan: Select Workspace** to
choose one. Neither app searches subfolders. With no match, TAcroMan opens or
creates the default folder `~/TAcroMan/workspace`.

| What you have | What to do in the manager |
| --- | --- |
| An existing workspace folder | Click **Open folder…** and select the folder containing the manifest. |
| A `.tacroman-workspace.json` manifest | Click **Open file…** and select the manifest. |
| A `<Name>_<suffix>.tacroman.json` participant file | Click **Open file…**. TAcroMan opens the containing workspace and suggests this participant for confirmation. Keep the manifest and all participant files together. |
| A new project | Use **File → New workspace…** on the desktop or **TAcroMan: Create Workspace** in VS Code. |
| An old `*.vscode.json` database | Open the target workspace first, then use **Compare file…** to review it. |

When prompted, check the participant's name, file and entry count. Select your
existing participant to continue editing those entries. For a separate, empty
file choose **Create a new participant** on the desktop or **Create new participant…**
in VS Code. To change the selection later, click
**Switch participant…**. See [moving between computers](#moving-between-computers)
before switching devices.

### Workspace and local files

| Location | Purpose |
| --- | --- |
| `~/TAcroMan/state.json` | Local device ID, last workspace, participant choice per workspace, output settings and launcher |
| `<workspace>/.tacroman-workspace.json` | Workspace ID and shared LaTeX profile |
| `<workspace>/<Name>_<suffix>.tacroman.json` | One participant's entries, also called a fragment |
| `<workspace>/.tacroman-device-<participant-id>.json` | Device currently used for editing that participant |
| `<workspace>/tacroman-render-profiles.json` | Optional list of additional LaTeX profiles |

### Add the generated file to LaTeX

For the default `acronym` workflow, include the generated file from your document:

```latex
\usepackage{acronym}

\begin{document}
\input{entries.tex}

The \ac{auv} begins its mission.
\end{document}
```

The exact output depends on the selected profile.

## 🔄 One UI, two frontends

The desktop app and VS Code extension share the same local `state.json` for
your user account. Switching workspace or participant in one app updates the
other on this computer. Both apps use the same HTML, CSS, and JavaScript for
the manager. The hosts provide native file dialogs and editor integration.

## 🧭 Desktop menus and tools

| Menu | Actions |
| --- | --- |
| **File** | Open/create workspace, import old database or TeX, write output, exit |
| **LaTeX profiles** | Edit the active LaTeX profile or choose a LaTeX profile file |
| **Tools** | Citation migration and reference audit |
| **Language** | Switch the application language |
| **Help** | Open information and guidance |

Opening one menu closes the previously selected menu. Tool dialogs provide their
own contextual help in the title area.

## 🧩 LaTeX profiles

Select **LaTeX profile** in either app to change input fields, validation and
output for the whole workspace. TAcroMan saves the active profile in the
manifest. To change who owns your edits, use **Switch participant…** instead.

In the desktop app, use **LaTeX profiles → Edit active LaTeX profile…** to
edit a profile or **LaTeX profiles → Choose LaTeX profile file…** to load a
library. The library must be a JSON array, even if it contains only one profile.
To offer the same choices in both apps, place the library in the workspace as
`tacroman-render-profiles.json`. Here is a shortened example.

```json
[
  {
    "schema_version": 2,
    "id": "example-acronym",
    "name": "Example acronym",
    "header": "\\begin{acronym}\n",
    "footer": "\n\\end{acronym}\n",
    "commands": [
      {
        "id": "acronym",
        "label": "Acronym",
        "template": "\\acro{[[short]]}{[[long]]}",
        "usage_template": "\\ac{[[short]]}",
        "fields": [
          {
            "id": "short",
            "label": "Short form",
            "required": true,
            "comparison_group": "acronym-key"
          },
          {
            "id": "long",
            "label": "Long form",
            "required": true,
            "similarity_group": "long-form"
          }
        ]
      }
    ]
  }
]
```

Profiles can define:

- command types with independent fields and templates;
- field IDs, labels, required values, and multiline inputs;
- exact duplicate checks through `comparison_group`;
- non-blocking similarity hints through `similarity_group`;
- optional case-sensitive comparisons and field output wrappers;
- output templates, headers, footers, separators, sorting, and escaping;
- usage templates copied from the manager.

### Field options

| Property | Meaning |
| --- | --- |
| `id` | Machine-readable field ID used in templates |
| `label` | Text shown beside the field |
| `required` | Blocks saving when the field is empty |
| `multiline` | Allows a multi-line value |
| `comparison_group` | Enables exact duplicate checks between matching groups |
| `similarity_group` | Enables non-blocking similarity hints |
| `case_sensitive` | Makes comparisons for the field case-sensitive |
| `output_template` | Wraps a non-empty value and must contain `[[value]]` |

Templates can use all field IDs declared by their command, plus `[[id]]` and
`[[command]]`.

### Compare an older database

A `*.vscode.json` file is a legacy database. TAcroMan lists these files in the
workspace without importing them. Open the target workspace and choose your
participant. Use **Compare file…** for a listed file. For any schema-v1 or
schema-v2 database such as `entries.json`, use **File → Import existing database…**
on the desktop or **TAcroMan: Import Existing Database** in VS Code.

Review the new, identical and differing entries. The comparison covers **all
participants**. It skips identical entries, changed versions of existing keys,
and conflicting IDs. Duplicate IDs within the source are rejected. To add the
new entries to your participant, confirm **Import new entries** on the desktop
or **Import new only** in VS Code. Existing entries and the source file stay
unchanged. If the source or workspace changes, compare again before importing.

The desktop TeX importer supports `\acro{SHORT}{long form}` definitions. Other
command formats can be created and edited normally but need their own importer.

## 🧰 VS Code features

### Sidebar

The TAcroMan Secondary Side Bar provides:

- the active workspace and its merged entries;
- search and filtering;
- actions to open a workspace folder or file and switch participants;
- singular and plural insertion actions;
- access to the integrated manager;
- the interactive current-file check.

Right-click an acronym to insert it directly into the active LaTeX document.

### Commands

Open the Command Palette with `Ctrl+Shift+P` and search for `TAcroMan`.

| Command | Purpose |
| --- | --- |
| `TAcroMan: Check Current File for Acronyms` | Scan the active TeX file and review replacements interactively |
| `TAcroMan: Open TAcroMan` | Open the integrated manager |
| `TAcroMan: Open Desktop Application` | Launch the separately installed desktop application |
| `TAcroMan: Select Workspace` | Open an existing workspace folder |
| `TAcroMan: Open Workspace from File` | Open a manifest or participant file, or compare an old VS Code database |
| `TAcroMan: Create Workspace` | Create a workspace in a selected folder |
| `TAcroMan: Switch Participant` | Choose an existing participant or create a new one |
| `TAcroMan: Rename Participant` | Change the display name and filename while keeping the participant ID |
| `TAcroMan: Import Existing Database` | Compare an older database and optionally add new entries |
| `TAcroMan: Select Workspace (Legacy Alias)` | Compatibility command for `tacroman.selectDatabase` |
| `TAcroMan: Filter Acronyms` | Search the sidebar list |
| `TAcroMan: Clear Acronym Filter` | Restore the full list |
| `TAcroMan: Reload Workspace` | Reload the workspace from disk |
| `TAcroMan: Select Generated TeX Output` | Select the generated output file |
| `TAcroMan: Insert \ac{...}` | Insert the selected acronym in singular form |
| `TAcroMan: Insert \acp{...}` | Insert the selected acronym in plural form |

### Settings

TAcroMan primarily uses the shared state file so that desktop and extension stay
in sync. Extension settings control editor-specific behavior. The most relevant
options are `tacroman.latexCommands`, `tacroman.maxCompletionItems`,
`tacroman.plainTextCompletion`, `tacroman.plainTextDiagnostics`,
`tacroman.quickFixSingularCommand`, `tacroman.quickFixPluralCommand`,
`tacroman.inferPlainTextPlurals`, `tacroman.ignoredArgumentCommands`, and
`tacroman.launchArguments`.

<details>
<summary>Output modes</summary>

TAcroMan preserves three output-location modes:

- `project` writes to the current VS Code project.
- `database` writes to `<Workspace>/entries.tex`.
- `custom` preserves an explicitly selected output path.

When acronym data changes in either frontend, output is regenerated according to
the shared mode and active profile.

</details>

<details>
<summary>Multiple workspaces and custom profiles</summary>

Use the manager or desktop **File** menu to select another workspace. Selecting
or editing a profile stores the full active profile in that workspace's manifest,
so every participant validates, merges and exports by the same rules.

</details>

## 👥 Working with multiple authors

Share the entire workspace, including hidden files, via a shared drive,
cloud-sync folder or Git. Each author selects their own participant. Everyone
sees the combined entries and can edit only their selected participant's copy.

**Upgrading from 1.1.0** works with existing workspaces. Back up the folder
and update both apps on every computer. Older clients ignore device markers.
The `owner.installation_id` in each participant file remains its stable ID.
TAcroMan can reuse a matching local installation ID when no choice is saved.
Each computer has a separate device ID. Keep `~/TAcroMan/state.json` local.
Never copy it to another computer or include it in synchronization.

### Moving between computers

1. Save your work and close TAcroMan and VS Code on the previous computer.
   Wait until the entire workspace has synchronized on both computers.
2. On the new computer, open the workspace. If needed, click
   **Switch participant…** or run **TAcroMan: Switch Participant**. Choose
   your own participant by filename and entry count. **Rename** only changes
   the display name and filename.
3. On the desktop, choose **Use participant** or, when another device holds
   editing access, confirm synchronization and click **Move editing here**. In VS Code, confirm **Edit on this device**.
4. Let the updated device marker synchronize. The previous computer will show
   the participant as read-only. Repeat these steps to move editing back.

Choosing an existing participant explicitly records the device without moving
or rewriting the entries. A new participant gets a marker on the first write.
Closing either app leaves the marker in place. Reopening a remembered workspace
never silently takes editing access back.

This protection depends on cooperation and timely synchronization. Anyone with
write access to the folder can select a participant. Disconnected copies cannot
see each other's changes, so avoid editing the same participant on two computers.
With Git, share marker changes along with the entries before resuming work.

Writes use a temporary `.tacroman-write.lock` directory on the same filesystem
and check for stale changes. If a crash leaves this directory behind, first
close both apps on all computers and wait for synchronization. Remove only
the empty lock directory once you know no write is in progress. Keep the
persistent `.tacroman-device-*.json` files.

### Conflicts and deletion

Identical entries appear and export once. If their fields differ,
**Resolve conflicts** shows the owners and variants. Conflicting entries are withheld
from completion and Quick Fixes. The last valid output stays in place until
the owners resolve the conflict. Invalid manifests, mismatched workspace IDs
and malformed or duplicate participant files also block regeneration.

Confirm deletion inside the manager or press **Escape** to cancel. Deletion
removes only the selected participant's copy. Another author's identical
copy remains visible and read-only. If the workspace changes during the
dialog, review the updated entry and confirm again.

## 🧪 Citation migration

The citation migration tool helps update TeX projects after bibliography keys
change:

1. Select the old and new bibliography files.
2. Let TAcroMan match entries using their bibliographic data.
3. Review and correct the proposed old-to-new key mappings.
4. Select TeX files or a complete project folder.
5. Enable backups when desired.
6. Apply the migration.

Mappings are shown for review before source files are changed.

## 🔎 Reference audit

The reference audit scans a bibliography and TeX sources to show:

- keys defined in the bibliography;
- citations used in the selected TeX files;
- unused bibliography entries;
- unknown citation keys;
- occurrence counts and source locations.

This is useful before submitting a paper or cleaning a long-running project.

## 🔧 LaTeX Workshop integration

TAcroMan generates ordinary TeX files, so it works naturally with
[LaTeX Workshop](https://marketplace.visualstudio.com/items?itemName=James-Yu.latex-workshop).
Use **Select output** to choose a file included by the document and let LaTeX
Workshop rebuild after changes.

If the generated file belongs in the current project, use the `project` output
mode. For a shared central workspace, `database` or `custom` may be more suitable.

## 🐧 Linux notes

The Linux archive contains the packaged x64 application. Depending on the
distribution, WebKitGTK and common GTK runtime libraries may need to be installed
through the system package manager. If the application does not start, launch it
from a terminal once to see which shared library is missing.

The development version requires Python 3.10 or newer.

## 📦 Releases and downloads

Publishing a GitHub release triggers the Windows, Linux and VS Code builds.
Artifacts are attached directly to that release:

- `TAcroMan-<version>-windows-x64.zip`
- `TAcroMan-<version>-linux-x64.tar.gz`
- `tacroman-vscode-<version>.vsix`
- `SHA256SUMS.txt`

Download the newest version from
[GitHub Releases](https://github.com/TAWilts/TexAcronymManager/releases/latest).

## 🛠️ Development

### Desktop application

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e .
.\.venv\Scripts\python.exe -m tacroman
```

On Linux:

```bash
sudo apt install python3-venv python3-gi python3-gi-cairo gir1.2-gtk-3.0 gir1.2-webkit2-4.1
bash install-linux.sh
bash run-tacroman.sh
```

Run the Python test suite:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

To reproduce the Windows build with Python 3.12 x64 on PATH and PowerShell
7.4 or newer, run `./scripts/build_windows.ps1 -Version 1.2.0` from the repo
root. It creates an isolated build environment, installs the hash-locked
packages from `requirements/windows-build.txt` and runs PyInstaller. The
script extracts the finished ZIP and starts the bundled app with
`--smoke-test`. The app uses temporary data and must load the expected workspace
and profile in WebView2. Find the verified ZIP in `package/`. To refresh the
dependency lock, use the uv command in its header and review the diff.

### VS Code extension

```powershell
cd vscode-extension
npm.cmd ci
npm.cmd test
npm.cmd run package
```

The version is maintained in `vscode-extension/VERSION`. Packaging synchronizes
the manifests. Rebuilding the same version replaces the local VSIX without
changing the version. Release checks compare the tag, both Python versions,
the extension manifests and `VERSION`.

### Project layout

```text
src/tacroman/          Python backend and desktop host
src/tacroman/web_ui/   Shared HTML, CSS, and JavaScript interface
src/tacroman/defaults/ Bundled profiles
vscode-extension/      Visual Studio Code integration
tests/                 Python and workflow tests
.github/workflows/     CI and release builds
```

## 🗺️ Roadmap

TAcroMan is evolving around a single shared UI and profile format. Planned work
and open design discussions are tracked in
[GitHub Issues](https://github.com/TAWilts/TexAcronymManager/issues).

Useful contributions include:

- profiles for additional LaTeX packages and document conventions;
- import/export adapters;
- completion and search improvements;
- platform packaging feedback;
- accessibility and localization improvements.

## 🔍 Development transparency

TAcroMan was developed in an iterative collaboration with **ChatGPT 5.6 Terra
Max** by OpenAI. ChatGPT substantially drafted the application code, tests, and
documentation. The repository owner directs the project and remains responsible
for reviewing, maintaining, and releasing the software.

## 💬 Feedback and contributions

Bug reports and feature requests are welcome. Please include the operating
system, application or extension version, active profile, and a minimal example
when possible.

For code changes, run the relevant Python and/or extension tests before opening a
pull request.

## 📄 License

See [LICENSE](LICENSE) for license information.
