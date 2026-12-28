from __future__ import annotations

import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch

from tacroman.desktop_startup import windows_load_hint
from tacroman.web_app import main


class StartupTests(unittest.TestCase):
    def test_windows_loader_diagnostics_are_specific_and_localized(self) -> None:
        clr = RuntimeError("Failed to resolve Python.Runtime.Loader.Initialize from Python.Runtime.dll")
        webview2 = RuntimeError("FileLoadException: Microsoft.Web.WebView2.Core.dll (0x80131515)")
        for error in (clr, webview2):
            self.assertIn("Zulassen", windows_load_hint(error, "de"))
            self.assertIn("Unblock", windows_load_hint(error, "en"))
        self.assertIsNone(windows_load_hint(RuntimeError("Unrelated failure"), "en"))
        self.assertIsNone(windows_load_hint(RuntimeError("WebView2 runtime is missing"), "de"))

    def test_smoke_test_reaches_the_ui_without_using_real_state(self) -> None:
        webview = MagicMock(renderer="edgechromium")
        window = webview.create_window.return_value
        webview.start.side_effect = lambda verify: verify()

        def evaluate(script: str) -> dict[str, str]:
            api = webview.create_window.call_args.kwargs["js_api"]
            api.post_message('{"type":"ready"}')
            payload = window.run_js.call_args.args[0]
            snapshot = json.loads(payload.removeprefix("window.postMessage(").removesuffix(", '*');"))["snapshot"]
            self.assertIn("database-path", script)
            self.assertIn("profile-select", script)
            self.assertIn("status", script)
            return {
                "ready": "complete",
                "status": "Bereit",
                "workspace": snapshot["workspacePath"],
                "profile": snapshot["profile"]["id"],
            }

        window.evaluate_js.side_effect = evaluate
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            report = root / "report.json"
            with (
                patch.dict(os.environ, TACROMAN_SMOKE_REPORT=str(report)),
                patch.dict(sys.modules, webview=webview),
                patch.object(Path, "home", return_value=root),
                patch.object(sys, "stdout", None),
            ):
                main(["--smoke-test", "--workspace", str(root / "ignored"), "--output", str(root / "ignored.tex")])
            self.assertEqual(list(root.iterdir()), [report])
            result = json.loads(report.read_text(encoding="utf-8"))
            self.assertTrue(result["ok"])
            self.assertEqual(result["renderer"], "edgechromium")
            self.assertTrue(result["profile"])
            self.assertEqual(webview.create_window.call_args.kwargs["minimized"], sys.platform == "win32")
            api = webview.create_window.call_args.kwargs["js_api"]
            self.assertFalse(api._controller.workspace_path.exists())
            self.assertFalse(api._controller.state_path.exists())
            self.assertFalse(api._controller.output_path.exists())
            window.destroy.assert_called_once()

    def test_only_a_matching_ui_snapshot_can_pass(self) -> None:
        for failure in ("closed", "wrong_workspace", "loader_error"):
            webview = MagicMock(renderer="edgechromium")
            window = webview.create_window.return_value
            if failure == "wrong_workspace":
                webview.start.side_effect = lambda verify: verify()
                window.evaluate_js.return_value = {
                    "ready": "complete", "profile": "acronym-package", "workspace": "unrelated", "status": "Ready",
                }
            elif failure == "loader_error":
                webview.start.side_effect = RuntimeError("Failed to resolve Python.Runtime.Loader.Initialize")
            with (
                self.subTest(failure=failure),
                patch.dict(sys.modules, webview=webview),
                patch("tacroman.desktop_startup.time.sleep"),
                patch("tacroman.desktop_startup._report") as report,
                patch("tacroman.web_app.show_load_error") as dialog,
            ):
                with self.assertRaises(SystemExit) as exit:
                    main(["--smoke-test"])
                self.assertEqual(exit.exception.code, 1)
                self.assertFalse(report.call_args.kwargs["ok"])
                self.assertTrue(report.call_args.kwargs["error"])
                dialog.assert_not_called()


if __name__ == "__main__":
    unittest.main()
