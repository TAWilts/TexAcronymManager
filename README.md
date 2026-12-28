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
The desktop application and the VS Code extension use the same Webview interface
and workspace. Every installation owns one small fragment, while TAcroMan merges
all participants' entries into one shared view automatically.

The data model is not limited to acronyms: profiles define the fields, validation,
completion behavior, and generated output. This makes TAcroMan suitable for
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

After installation:

1. Open **TAcroMan** in the Secondary Side Bar or run
   **TAcroMan: Open TAcroMan**.
2. Select **Open TAcroMan**.
3. Choose or create a workspace folder.
4. Use the shared profile stored in its manifest.
5. Add your first entry.

The extension embeds the full manager UI. The desktop application does not need
to be running for normal extension use.

### First-run files

TAcroMan creates and shares these files:

| File | Purpose |
| --- | --- |
| `~/TAcroMan/state.json` | Local installation ID, active workspace and output mode |
| `~/TAcroMan/workspace/.tacroman-workspace.json` | Workspace identity and authoritative render profile |
| `~/TAcroMan/workspace/<Name>_<suffix>.tacroman.json` | Entries owned by this installation |

`state.json` is the only authoritative local registration source. An old
`entries.json` or acronym database is never reused implicitly. Import it explicitly
with **Import Existing Database**. Review the preview before importing.
The original file remains unchanged. Re-importing identical entries preserves
their local IDs. Duplicate IDs in the source or an ID that would overwrite a
different local entry stop the import.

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

```text
                       ~/TAcroMan/state.json
                                │
          ┌─────────────────────┴─────────────────────┐
          │                                           │
  Desktop application                         VS Code extension
          │                                           │
          └────────────── shared Web UI ──────────────┘
                                │
                 shared workspace with fragments
                                │
                      generated TeX or text file
```

Both frontends host the same HTML, CSS, and JavaScript application. Platform
adapters only provide filesystem dialogs, lifecycle integration, and editor
features. This keeps behavior and styling aligned without maintaining a second
Tkinter interface.

## 🧭 Desktop menus and tools

| Menu | Actions |
| --- | --- |
| **File** | Open/create workspace, import old database or TeX, write output, exit |
| **Profiles** | Edit the workspace profile or copy another profile into the manifest |
| **Tools** | Citation migration and reference audit |
| **Language** | Switch the application language |
| **Help** | Open information and guidance |

Opening one menu closes the previously selected menu. Tool dialogs provide their
own contextual help in the title area.

## 🧩 Profiles

A profile describes the input fields and how an entry is rendered. A shortened
profile looks like this:

```json
{
  "schema_version": 2,
  "id": "acronym-package",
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
```

Profiles can define:

- command types with independent fields and templates;
- field IDs, labels, required values, and multiline inputs;
- exact duplicate checks through `comparison_group`;
- non-blocking similarity hints through `similarity_group`;
- optional case-sensitive comparisons and field output wrappers;
- output templates, headers, footers, separators, sorting, and escaping;
- usage templates copied from the manager.

Use **Profiles → Edit profile** in the desktop application for guided editing and
validation. Existing profile JSON files remain portable; the desktop application
can load one and copy the selected profile into the workspace manifest.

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

### Backward compatibility

Legacy schema-v1 and schema-v2 databases can be imported explicitly into the
current participant fragment. UIDs are preserved and the source file is never
modified. Older single-template render profiles remain available for importing
into a workspace manifest.

Exporting is fully profile-driven. TeX importing is intentionally narrower: the
built-in importer currently understands `\acro{SHORT}{long form}` definitions.
Other command formats can be created and edited normally, but need a dedicated
import adapter.

## 🧰 VS Code features

### Sidebar

The TAcroMan Secondary Side Bar provides:

- the active workspace and its merged entries;
- search and filtering;
- commands to select or reload the workspace;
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
| `TAcroMan: Workspace auswählen` / `Select Workspace` | Open or create a workspace folder |
| `TAcroMan: Workspace erstellen` / `Create Workspace` | Create a workspace in a selected folder |
| `TAcroMan: Teilnehmernamen ändern` / `Rename Participant` | Rename the local fragment without changing its identity |
| `TAcroMan: Import Existing Database` | Copy a legacy database into the local fragment |
| `TAcroMan: Select Database` | Temporary compatibility alias for workspace selection |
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

Put one TAcroMan workspace folder in a shared drive, cloud-sync folder, or Git
repository and let every author open that folder. Each installation writes only
its own `<Name>_<suffix>.tacroman.json`; foreign fragments are read-only.

Entries with the same logical key and identical content appear and export once.
If their fields differ, the conflict center shows the owners and field changes.
Conflicting entries are withheld from completion and Quick Fixes, and output
regeneration pauses until an owner aligns, changes, or deletes a local variant.
The last conflict-free `entries.tex` remains untouched throughout.

The watcher retries partially synchronized files, rescans every five seconds and
rejects stale writes. Invalid manifests, wrong workspace IDs, duplicate
installation IDs and malformed fragments remain visible workspace errors rather
than being silently ignored.

### Deleting entries and moving to another computer

The manager asks for confirmation inside the window. **Escape** cancels.
Deleting a merged entry removes only the local copy. An identical copy from
another participant remains visible and read-only. If the workspace changes
while the dialog is open, review the updated entry and confirm again.

A new computer normally gets its own participant ID. Changing your display
name does not transfer ownership. When retiring a computer, back up the
workspace and its local `~/TAcroMan/state.json`. Close both frontends on the
old computer and stop using that installation before transferring its identity.

On a fresh installation, before opening either frontend, create
`~/TAcroMan/state.json` with just `{"version": 2, "installationId": "..."}`.
Use the UUID from **your own** backup in place of `...`. Start the new desktop
app and select the existing workspace. This avoids copying old launcher and
output paths. Never replace an existing state file or synchronize it across
active machines. If the backup has no installation ID and you have a legacy
`entries.json`, use the explicit import instead.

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
Point the active profile at a file included by the document and let LaTeX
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
7.4 or newer, run `./scripts/build_windows.ps1 -Version 1.1.0` from the repo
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
