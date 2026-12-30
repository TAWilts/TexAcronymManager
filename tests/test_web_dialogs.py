"""Exercise the actual shared UI inside an iframe with VS Code's modal restrictions."""

from __future__ import annotations

from html import escape
import os
from pathlib import Path
import unittest

from tacroman.web_app import build_desktop_html


class WebDialogTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        required = os.environ.get("TACROMAN_REQUIRE_BROWSER") == "1"
        try:
            from playwright.sync_api import sync_playwright
        except ImportError:
            if required:
                raise
            raise unittest.SkipTest("Playwright is optional for local unit tests")
        playwright = sync_playwright().start()
        cls.addClassCleanup(playwright.stop)
        chrome = os.environ.get("TACROMAN_CHROMIUM_PATH")
        if not required and not chrome and not Path(playwright.chromium.executable_path).exists():
            raise unittest.SkipTest("No Playwright Chromium installed")
        cls.browser = playwright.chromium.launch(executable_path=chrome)
        cls.addClassCleanup(cls.browser.close)

    def setUp(self) -> None:
        page = self.browser.new_page()
        self.addCleanup(page.close)
        page.set_default_timeout(5000)
        self.errors = []
        page.on("pageerror", lambda error: self.errors.append(str(error)))
        page.on("console", lambda msg: self.errors.append(msg.text) if "Ignored call" in msg.text else None)
        host = """<script>
          window.sent = [];
          window.acquireVsCodeApi = () => ({postMessage: message => window.sent.push(message)});
        </script>"""
        document = build_desktop_html().replace("<head>", "<head>" + host)
        page.set_content(
            '<iframe width="1180" height="650" sandbox="allow-scripts allow-same-origin allow-forms '
            f'allow-pointer-lock allow-downloads" srcdoc="{escape(document)}"></iframe>'
        )
        self.ui = page.frames[1]
        self.assertEqual(self.ui.evaluate("sent.splice(0)"), [{"type": "ready"}])
        self.entry = {
            "uid": "other", "localUid": "mine", "editable": True,
            "commandId": "acronym", "values": {"short": "AUV", "long": "Vehicle"},
            "sources": [{"uid": "other", "owner": "Alex"}, {"uid": "mine", "owner": "Sam"}],
        }
        self.state = {
            "workspacePath": "demo", "fragmentPath": "mine.json", "owner": {"display_name": "Sam"},
            "revision": "r1", "hostKind": "vscode", "language": "de", "entries": [self.entry],
            "profile": {"id": "p", "name": "Profile", "commands": [
                {"id": "acronym", "label": "Acronym", "fields": [{"id": "short", "label": "Key"}]},
                {"id": "other", "label": "Other", "fields": []},
            ]},
        }
        self.snapshot("initial")

    def snapshot(self, reason: str) -> None:
        self.receive({"type": "snapshot", "reason": reason, "snapshot": self.state})

    def receive(self, message: dict) -> None:
        self.ui.evaluate("data => dispatchEvent(new MessageEvent('message', {data}))", message)

    def picker(self, **options) -> None:
        self.receive({
            "type": "participantPicker", "token": "pick-1", "workspacePath": "demo",
            "participants": [
                {"id": "p1", "name": "Sam", "count": 0, "filename": "Sam_one.tacroman.json"},
                {"id": "p2", "name": "Alex", "count": 12, "filename": "Alex_two.tacroman.json", "otherDevice": True},
            ], **options,
        })

    def sent(self) -> dict:
        self.ui.wait_for_function("sent.length === 1")
        return self.ui.evaluate("sent.shift()")

    def tearDown(self) -> None:
        self.assertEqual(self.errors, [])

    def test_workspace_buttons_and_device_handoff(self) -> None:
        ui = self.ui
        self.state["owner"]["installation_id"] = "p1"
        self.snapshot("selection")
        self.assertIn("LaTeX-Profil", ui.inner_text(".profile-label"))
        for button, action in (("select-database", "selectDatabase"), ("switch-participant", "chooseParticipant"),
                               ("select-workspace-file", "selectWorkspaceFile")):
            ui.click("#" + button)
            self.assertEqual(self.sent(), {"type": action, "revision": "r1", "actorId": "p1"})
        self.picker(suggestedId="p2", currentId="p1")
        self.assertIn("12 Einträge · Alex_two.tacroman.json", ui.inner_text("#participant-options"))
        self.assertTrue(ui.is_checked('input[value="p2"]'))
        self.assertIn("anderen Rechner", ui.inner_text("#participant-warning"))
        self.assertTrue(ui.is_disabled("#participant-accept"))
        ui.check("#handoff-checkbox")
        ui.click("#participant-accept")
        self.assertEqual(self.sent(), {"type": "selectParticipant", "participantId": "p2", "token": "pick-1",
                                      "actorId": "p1", "confirmHandoff": True})
        self.state["owner"] = {"installation_id": "p2", "display_name": "Alex"}
        self.snapshot("external")  # Same revision and path, different editing identity.
        self.assertEqual(ui.inner_text("#participant-name"), "Alex")
        ui.click(".entry-row")
        ui.click("#save-button")
        self.assertEqual(self.sent()["actorId"], "p2")

    def test_first_selection_read_only_cancel_then_create(self) -> None:
        ui = self.ui
        self.state.update(hostKind="desktop", language="en", readOnly=True, owner={"display_name": "—"}, fragmentPath="")
        self.snapshot("initial")
        self.picker(required=True)
        self.assertTrue(ui.is_disabled("#participant-accept"))
        ui.press("#participant-cancel", "Escape")
        self.assertEqual(self.sent(), {"type": "cancelParticipant", "token": "pick-1"})
        self.assertIn("Read-only", ui.inner_text("#participant-notice"))
        ui.click(".entry-row")
        for field in ("#save-button", "#new-button", "#rename-participant", "#profile-select", "input[name=short]"):
            self.assertTrue(ui.is_disabled(field))
        self.assertFalse(ui.is_visible("#delete-button"))
        ui.click("#switch-participant")
        self.assertEqual(self.sent()["type"], "chooseParticipant")
        self.picker(required=True)
        ui.check('input[value="new"]')
        ui.fill("#participant-input", "   ")
        self.assertTrue(ui.is_disabled("#participant-accept"))
        ui.fill("#participant-input", " Taylor  ")
        ui.press("#participant-input", "Enter")
        self.assertEqual(self.sent(), {"type": "selectParticipant", "token": "pick-1", "displayName": "Taylor"})

    def test_cancel_switch_retains_draft_and_external_change_invalidates_picker(self) -> None:
        ui = self.ui
        ui.click(".entry-row")
        ui.fill("input[name=short]", "Draft")
        for cancel in (True, False):
            ui.click("#switch-participant")
            ui.click("#action-accept")
            self.assertEqual(self.sent()["type"], "chooseParticipant")
            self.picker()
            ui.check('input[value="p1"]')
            if cancel:
                ui.click("#participant-cancel")
            else:
                self.state.update(readOnly=True, revision="r2")
                self.snapshot("external")
            self.assertFalse(ui.is_visible("#participant-dialog"))
            self.assertEqual(self.sent()["type"], "cancelParticipant")
            self.assertEqual(ui.input_value("input[name=short]"), "Draft")
        self.assertTrue(ui.is_disabled("#save-button"))
        ui.click("#reload-conflict")
        ui.click("#action-accept")
        ui.wait_for_selector("#participant-notice")
        self.assertTrue(ui.is_disabled("#save-button"))
        self.assertEqual(ui.evaluate("sent"), [])

    def test_legacy_detection_and_differential_import(self) -> None:
        ui = self.ui
        self.state.update(language="en", hostKind="desktop")
        self.snapshot("selection")
        self.state["legacyFiles"] = ["old.vscode.json"]
        self.snapshot("external")  # Adding a legacy file doesn't change the workspace revision.
        ui.click("#legacy-summary")
        self.assertIn("old.vscode.json", ui.inner_text("#legacy-list"))
        ui.click("#compare-legacy")
        self.assertEqual(self.sent(), {"type": "importDatabase", "revision": "r1"})
        preview = {"type": "importPreview", "revision": "r1", "path": "old.vscode.json",
                   "added": ["NEW"], "changed": ["OLD"], "importedCount": 1, "identicalDuplicates": 5, "token": "i1"}
        self.receive(preview)
        message = ui.inner_text("#action-message")
        for item in ("New entries (1)", "NEW", "Different versions skipped (1)", "OLD", "Sam"):
            self.assertIn(item, message)
        ui.click("#action-accept")
        self.assertEqual(self.sent(), {"type": "commitDatabaseImport", "revision": "r1", "token": "i1"})
        self.receive(dict(preview, added=[], importedCount=0))
        self.assertIn("No new entries", ui.inner_text("#info-content"))
        self.assertFalse(ui.is_visible("#action-dialog"))
        self.assertEqual(ui.evaluate("sent"), [])

    def test_confirm_only_once_and_delete_local_copy(self) -> None:
        ui = self.ui
        ui.click(".entry-row")
        ui.click("#delete-button")
        self.assertIn("AUV — Vehicle", ui.inner_text("#action-message"))
        self.assertIn("Nur deine Kopie", ui.inner_text("#action-message"))
        self.assertEqual(ui.evaluate("document.activeElement.id"), "action-cancel")
        self.assertEqual(ui.evaluate("sent"), [])
        ui.click("#action-accept")
        ui.wait_for_function("sent.length === 1")
        ui.click("#delete-button")
        self.assertFalse(ui.is_visible("#action-dialog"))
        self.assertEqual(ui.evaluate("sent"), [{"type": "deleteEntry", "uid": "mine", "revision": "r1"}])
        self.entry.update(editable=False, localUid=None)
        self.state["revision"] = "r2"
        self.snapshot("mutation")
        self.snapshot("external")
        self.assertIn("Kopie wurde gelöscht", ui.inner_text("#status"))
        ui.click(".entry-row")
        self.assertFalse(ui.is_visible("#delete-button"))
        self.assertIn("Schreibgeschützt", ui.inner_text("#form-description"))

    def test_cancel_escape_and_concurrent_change_preserve_draft(self) -> None:
        ui = self.ui
        ui.click(".entry-row")
        ui.fill("input[name=short]", "Draft")
        ui.select_option("#command", "other")
        ui.click("#action-cancel")
        ui.click("#delete-button")
        ui.press("#action-cancel", "Escape")
        self.snapshot("external")
        self.assertEqual(ui.input_value("#command"), "acronym")
        ui.click("#delete-button")
        self.assertTrue(ui.is_visible("#action-dialog"))
        self.state["revision"] = "r2"
        self.snapshot("external")
        self.assertFalse(ui.is_visible("#action-dialog"))
        self.assertTrue(ui.is_visible("#conflict"))
        self.assertEqual(ui.input_value("input[name=short]"), "Draft")
        self.assertEqual(ui.evaluate("sent"), [])

    def test_external_change_invalidates_confirmation_and_allows_retry(self) -> None:
        ui = self.ui
        ui.click(".entry-row")
        ui.dblclick("#delete-button")
        self.assertTrue(ui.is_visible("#action-dialog"))
        self.state["revision"] = "r2"
        self.snapshot("external")
        self.assertFalse(ui.is_visible("#action-dialog"))
        self.assertEqual(ui.evaluate("sent"), [])
        ui.click("#delete-button")
        ui.click("#action-accept")
        ui.wait_for_function("sent.length === 1")
        self.assertEqual(ui.evaluate("sent.shift()"), {"type": "deleteEntry", "uid": "mine", "revision": "r2"})
        self.state["revision"] = "r3"
        self.snapshot("external")
        ui.evaluate("dispatchEvent(new MessageEvent('message', {data: {type: 'error', message: 'stale'}}))")
        self.snapshot("external")
        self.assertEqual(ui.inner_text("#status"), "stale")
        ui.click("#delete-button")
        ui.click("#action-accept")
        ui.wait_for_function("sent.length === 1")
        self.assertEqual(ui.evaluate("sent.shift()"), {"type": "deleteEntry", "uid": "mine", "revision": "r3"})

    def test_conflict_confirmation_and_rename(self) -> None:
        ui = self.ui
        self.state.update(language="en", entries=[], conflicts=[{
            "label": "AUV", "localUids": ["variant"],
            "variants": [dict(self.entry, uid="variant", owner="Sam", fragment="mine.json", localUid=None)],
        }])
        self.snapshot("selection")
        ui.click("#rename-participant")
        ui.fill("#action-input", " Taylor ")
        ui.press("#action-input", "Enter")
        ui.wait_for_function("sent.length === 1")
        self.assertEqual(ui.evaluate("sent.shift()"), {"type": "renameParticipant", "displayName": "Taylor", "revision": "r1"})
        ui.click("#open-conflicts")
        ui.click("#conflict-body .danger")
        ui.press("#action-cancel", "Escape")
        self.assertTrue(ui.is_visible("#conflict-dialog"))
        self.assertEqual(ui.evaluate("sent"), [])
        ui.click("#conflict-body .danger")
        ui.click("#action-accept")
        ui.wait_for_function("sent.length === 1")
        self.assertEqual(ui.evaluate("sent"), [{"type": "deleteEntry", "uid": "variant", "revision": "r1"}])

    def test_tex_import_modes_and_cancel(self) -> None:
        self.state["hostKind"] = "desktop"
        self.snapshot("selection")
        for button, mode in (("cancel", None), ("alternate", "merge"), ("accept", "replace")):
            self.ui.click(".menu:first-child summary")
            self.ui.click("#menu-import-tex")
            self.ui.click("#action-" + button)
            if mode:
                self.ui.wait_for_function("sent.length === 1")
                self.assertEqual(self.ui.evaluate("sent.shift()"), {"type": "importTex", "mode": mode, "revision": "r1"})
            else:
                self.assertEqual(self.ui.evaluate("sent"), [])
