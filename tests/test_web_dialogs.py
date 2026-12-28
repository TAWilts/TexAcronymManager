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
        self.ui.evaluate("data => dispatchEvent(new MessageEvent('message', {data}))",
                         {"type": "snapshot", "reason": reason, "snapshot": self.state})

    def tearDown(self) -> None:
        self.assertEqual(self.errors, [])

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
