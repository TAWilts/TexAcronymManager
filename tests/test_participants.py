"""Desktop participant selection, shared state and cross-device safety."""

import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from uuid import uuid4

from tacroman.model import CommandEntry
from tacroman.profiles import load_profiles
from tacroman.storage import save_database
from tacroman.web_app import WebAppController, build_parser
from tacroman.workspace import (
    MANIFEST_FILENAME, WorkspaceError, create_workspace, join_workspace, load_workspace,
    save_local_entries,
)


class ParticipantTests(unittest.TestCase):
    def setUp(self) -> None:
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        # Windows TEMP can use an 8.3 alias for the user directory. Match the
        # canonical paths exposed by the workspace and profile APIs.
        self.root = Path(temporary.name).resolve()
        self.path = self.root / "shared project"
        self.state_path = self.root / "local" / "state.json"
        self.alice, self.bob = str(uuid4()), str(uuid4())
        self.profile = load_profiles()[0]
        self.entry = CommandEntry("acronym", {"short": "A", "long": "Alpha"})
        first = create_workspace(self.path, self.alice, self.profile, display_name="Alice")
        self.alice_path = first.local_fragment_path
        save_local_entries(self.path, self.alice, first.revision, [self.entry])
        self.workspace = join_workspace(self.path, self.bob, display_name="Bob")
        self.messages = []

    def controller(self, path=None, **options):
        return WebAppController(
            path or self.path, state_path=self.state_path,
            emit=self.messages.append, **options,
        )

    def state(self):
        return json.loads(self.state_path.read_text(encoding="utf-8"))

    def choose(self, app, participant):
        app.handle_message({"type": "chooseParticipant", "revision": app.snapshot()["revision"]})
        picker = self.messages[-1]
        self.assertEqual(picker["type"], "participantPicker")
        app.handle_message({"type": "selectParticipant", "token": picker["token"], "participantId": participant,
                            "confirmHandoff": True})
        self.assertEqual(self.messages[-1]["type"], "snapshot", self.messages[-1])

    def test_first_visit_can_cancel_or_create_without_overwriting_other_fragments(self):
        original = {p.name: p.read_bytes() for p in self.path.iterdir()}
        app = self.controller(self.alice_path)
        app.handle_message({"type": "ready"})
        preview, picker = self.messages[-2:]
        self.assertTrue(preview["snapshot"]["readOnly"])
        self.assertFalse(preview["snapshot"]["entries"][0]["editable"])
        self.assertEqual(picker["suggestedId"], self.alice)
        self.assertEqual([p["count"] for p in picker["participants"]], [1, 0])
        app.handle_message({"type": "cancelParticipant", "token": picker["token"]})
        app.handle_message({"type": "selectParticipant", "token": picker["token"], "participantId": self.alice})
        self.assertEqual(self.messages[-1]["type"], "error")
        app.handle_message({"type": "deleteEntry", "revision": self.workspace.revision, "uid": self.entry.uid})
        self.assertEqual(self.messages[-1]["type"], "error")
        self.assertEqual(original, {p.name: p.read_bytes() for p in self.path.iterdir()})
        self.assertNotIn("participantId", self.state())
        app.handle_message({"type": "chooseParticipant"})
        token = self.messages[-1]["token"]
        app.handle_message({"type": "selectParticipant", "token": token, "displayName": "Chris"})
        self.assertEqual(app.snapshot()["owner"]["display_name"], "Chris")
        self.assertEqual(app.snapshot()["fragmentCount"], 3)
        self.assertFalse(app.snapshot()["entries"][0]["editable"])
        for name, content in original.items():
            self.assertEqual((self.path / name).read_bytes(), content)

    def test_upgrade_remembers_choice_by_workspace_and_keeps_device_id(self):
        self.state_path.parent.mkdir()
        self.state_path.write_text(json.dumps({"installationId": self.bob, "other": 7}), encoding="utf-8")
        other = create_workspace(self.root / "other", self.bob, self.profile)
        app = self.controller(choose_database=lambda _: other.workspace_path)
        self.assertEqual(app.participant_id, self.bob)
        self.assertFalse(app.read_only)
        device = app.device_id
        self.choose(app, self.alice)
        self.assertTrue(app.snapshot()["entries"][0]["editable"])
        app.handle_message({"type": "selectDatabase"})
        self.assertEqual(app.participant_id, self.bob)
        state = self.state()
        self.assertEqual(state["deviceId"], device)
        self.assertEqual(state["installationId"], self.bob)
        self.assertEqual(state["other"], 7)
        self.assertEqual(state["workspaceParticipants"], {
            self.workspace.workspace_id: self.alice, other.workspace_id: self.bob,
        })
        reopened = self.controller(self.path / MANIFEST_FILENAME)
        self.assertEqual(reopened.participant_id, self.alice)
        self.assertEqual(reopened.device_id, device)
        self.assertEqual(self.state()["fragmentPath"], str(self.alice_path))

    def test_first_run_discovers_manifest_in_working_directory_but_saved_choice_wins(self):
        with patch.object(Path, "cwd", return_value=self.path):
            app = WebAppController(state_path=self.state_path, emit=self.messages.append)
        self.assertEqual(app.workspace_path, self.path)
        self.assertTrue(app.read_only)
        self.assertFalse((self.path / "entries.tex").exists())
        self.choose(app, self.alice)
        other = create_workspace(self.root / "other", self.bob, self.profile)
        with patch.object(Path, "cwd", return_value=other.workspace_path):
            reopened = WebAppController(state_path=self.state_path)
        self.assertEqual(reopened.workspace_path, self.path)
        self.assertEqual(reopened.participant_id, self.alice)

    def test_explicit_fragment_never_replaces_saved_selection_before_confirmation(self):
        app = self.controller()
        self.choose(app, self.bob)
        before = self.state_path.read_bytes()
        output = self.root / "new.tex"
        app = self.controller(self.alice_path, output_path=output)
        app.handle_message({"type": "ready"})
        self.assertEqual(self.messages[-1]["suggestedId"], self.alice)
        self.assertTrue(app.read_only)
        self.assertFalse(output.exists())
        self.assertEqual(self.state_path.read_bytes(), before)

    def test_file_choosers_resolve_participant_instead_of_importing_as_profile(self):
        app = self.controller(
            self.root / "original", choose_profiles=lambda _: self.alice_path,
            choose_workspace_file=lambda _: self.path / MANIFEST_FILENAME,
            choose_import_database=lambda _: self.alice_path,
        )
        for action in ("selectProfiles", "selectWorkspaceFile", "importDatabase"):
            app.handle_message({"type": action, "revision": app.snapshot()["revision"]})
            picker = self.messages[-1]
            self.assertEqual(picker["type"], "participantPicker")
            self.assertEqual(picker["suggestedId"], None if action == "selectWorkspaceFile" else self.alice)
            self.assertEqual(app.workspace_path, self.root / "original")
        app.handle_message({"type": "selectParticipant", "token": picker["token"], "participantId": self.alice})
        self.assertEqual(app.workspace_path, self.path)
        self.assertEqual(app.output_path, self.path / "entries.tex")
        self.assertTrue(app.snapshot()["entries"][0]["editable"])
        self.assertEqual(build_parser().parse_args([str(self.alice_path)]).workspace_file, self.alice_path)

    def test_stale_picker_cannot_take_over_changed_workspace(self):
        app = self.controller()
        app.handle_message({"type": "ready"})
        picker = self.messages[-1]
        save_local_entries(self.path, self.bob, self.workspace.revision, [CommandEntry("acronym", {"short": "B"})])
        app.handle_message({"type": "selectParticipant", "token": picker["token"], "participantId": self.alice})
        self.assertEqual(self.messages[-1]["type"], "error")
        self.assertNotIn("participantId", self.state())
        self.assertFalse(list(self.path.glob(".tacroman-device-*")))

    def test_switch_in_other_host_cannot_redirect_an_old_request(self):
        app = self.controller()
        self.choose(app, self.alice)
        second = self.controller()
        self.choose(second, self.bob)
        # Both views have the same on-disk revision after the handoff.
        revision = second.snapshot()["revision"]
        app.handle_message({
            "type": "saveEntry", "actorId": self.alice, "revision": revision,
            "entry": {"commandId": "acronym", "values": {"short": "X", "long": "wrong owner"}},
        })
        self.assertEqual(self.messages[-1]["type"], "error")
        self.assertEqual(app.participant_id, self.bob)
        app.handle_message({"type": "deleteEntry", "actorId": self.alice, "revision": revision, "uid": self.entry.uid})
        self.assertEqual(self.messages[-1]["type"], "error")
        self.assertEqual(load_workspace(self.path, self.bob).local_entries, ())
        self.assertEqual(load_workspace(self.path, self.alice).local_entries, (self.entry,))

    def test_second_device_requires_confirmation_then_first_device_is_read_only(self):
        app = self.controller()
        self.choose(app, self.alice)
        before = self.alice_path.read_bytes()
        second = WebAppController(self.path, state_path=self.root / "second.json", emit=self.messages.append)
        second.handle_message({"type": "ready"})
        picker = self.messages[-1]
        self.assertTrue(next(p for p in picker["participants"] if p["id"] == self.alice)["otherDevice"])
        self.assertNotEqual(app.device_id, second.device_id)
        second.handle_message({"type": "selectParticipant", "token": picker["token"], "participantId": self.alice})
        self.assertEqual(self.messages[-1]["type"], "error")
        self.assertFalse(app.poll_once())
        self.assertFalse(app.read_only)
        self.choose(second, self.alice)
        self.assertTrue(app.poll_once())
        snap = app.snapshot()
        self.assertTrue(snap["readOnly"])
        self.assertFalse(snap["entries"][0]["editable"])
        app.handle_message({"type": "deleteEntry", "revision": snap["revision"], "uid": self.entry.uid})
        self.assertEqual(self.messages[-1]["type"], "error")
        self.assertEqual(self.alice_path.read_bytes(), before)
        self.assertTrue(self.controller().read_only)
        self.choose(app, self.alice)
        self.assertTrue(app.snapshot()["entries"][0]["editable"])

    def test_legacy_diff_respects_all_participants_and_never_rewrites_the_source(self):
        source = self.path / "Old.vscode.json"
        app = self.controller(choose_workspace_file=lambda _: source)
        self.choose(app, self.bob)
        added = CommandEntry("acronym", {"short": "C", "long": "Charlie"})
        save_database(source, [
            self.entry, CommandEntry("acronym", {"short": "A", "long": "Different"}), added,
        ])
        before = source.read_bytes()
        self.assertTrue(app.poll_once())
        self.assertEqual(app.snapshot()["legacyFiles"], [source.name])
        app.handle_message({"type": "selectWorkspaceFile", "revision": app.snapshot()["revision"]})
        preview = self.messages[-1]
        self.assertEqual(preview["type"], "importPreview")
        self.assertEqual(preview["added"], ["C"])
        self.assertEqual(preview["changed"], ["A"])
        self.assertEqual(preview["identicalDuplicates"], 1)
        self.assertEqual(load_workspace(self.path, self.bob).local_entries, ())
        app.handle_message({"type": "commitDatabaseImport", "token": preview["token"], "revision": preview["revision"]})
        self.assertEqual(load_workspace(self.path, self.bob).local_entries, (added,))
        self.assertEqual(load_workspace(self.path, self.alice).local_entries, (self.entry,))
        self.assertEqual(source.read_bytes(), before)

    def test_latex_profile_with_new_id_does_not_change_participant(self):
        library = self.root / "profiles.json"
        library.write_text(json.dumps([{**self.profile, "id": "custom", "name": "Custom"}]), encoding="utf-8")
        app = self.controller(choose_profiles=lambda _: library)
        self.choose(app, self.alice)
        app.handle_message({"type": "selectProfiles", "revision": app.snapshot()["revision"]})
        self.assertEqual(app.participant_id, self.alice)
        self.assertEqual(app.active_profile["id"], "custom")
        self.assertEqual(app.profiles_path, library)

    def test_malformed_optional_library_does_not_block_a_participant_switch(self):
        (self.path / "tacroman-render-profiles.json").write_text("{}", encoding="utf-8")
        app = self.controller()
        self.choose(app, self.alice)
        self.assertIn("tacroman-render-profiles.json", app.snapshot()["workspaceError"])
        self.assertTrue(app.snapshot()["entries"][0]["editable"])
        self.assertEqual(app.active_profile, self.profile)

    def test_import_rechecks_source_and_rejects_latex_profile_lists(self):
        source = self.root / "import.json"
        app = self.controller(choose_import_database=lambda _: source)
        self.choose(app, self.bob)
        app.handle_message({"type": "setLanguage", "language": "en"})
        save_database(source, [CommandEntry("acronym", {"short": "B", "long": "Beta"})])
        request = {"type": "importDatabase", "revision": app.snapshot()["revision"]}
        app.handle_message(request)
        preview = self.messages[-1]
        self.assertEqual(preview["added"], ["B"])
        source.write_text(json.dumps([self.profile]), encoding="utf-8")
        app.handle_message({
            "type": "commitDatabaseImport", "token": preview["token"], "revision": preview["revision"],
        })
        self.assertEqual(self.messages[-1]["type"], "error")
        self.assertIn("source file changed", self.messages[-1]["message"])
        app.handle_message(request)
        self.assertEqual(self.messages[-1]["type"], "error")
        self.assertIn("LaTeX", self.messages[-1]["message"])
        self.assertEqual(load_workspace(self.path, self.bob).local_entries, ())

    def test_missing_workspace_cannot_be_replaced_by_a_new_directory(self):
        missing = self.root / "offline" / "missing.tacroman.json"
        with self.assertRaises(WorkspaceError):
            self.controller(missing)
        self.assertFalse(missing.exists())


if __name__ == "__main__":
    unittest.main()
