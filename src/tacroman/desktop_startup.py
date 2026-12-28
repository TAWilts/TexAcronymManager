"""Desktop startup diagnostics and a bounded test of the packaged UI."""

from __future__ import annotations

import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
from typing import Any, Callable


def windows_load_hint(error: Exception, language: str) -> str | None:
    """Only specialize known CLR loader failures. Keep the original error for diagnosis."""
    detail = str(error)
    if "Failed to resolve Python.Runtime.Loader.Initialize" in detail:
        component = "Python.Runtime.dll"
    elif "0x80131515" in detail and "WebView2" in detail:
        component = "Microsoft.Web.WebView2"
    else:
        return None

    # clr_loader can mask the underlying exception. A missing or damaged file
    # can also cause this error, so don't assume the download was blocked.
    if language == "de":
        return (
            f"TAcroMan konnte {component} nicht laden.\n\n"
            "Windows kann DLLs aus Internetdownloads blockieren (ZoneId=3). "
            "Prüfe die Quelle und die SHA-256-Prüfsumme des Downloads. "
            "Falls du eine vertrauenswürdige ZIP-Datei verwendest, wähle in deren "
            "Eigenschaften „Zulassen“ und entpacke sie erneut in einen neuen Ordner. "
            "Andernfalls lade das vollständige Windows-Paket erneut herunter."
        )
    return (
        f"TAcroMan could not load {component}.\n\n"
        "Windows may block DLLs downloaded from the Internet (ZoneId=3). "
        "Check the download source and SHA-256 checksum. If using a trusted ZIP file, "
        "select Unblock in its Properties and extract it again to a new folder. "
        "Otherwise download the full Windows package again."
    )


def show_load_error(error: Exception, language: str) -> bool:
    """Report a known loader problem even if the native GUI cannot start."""
    if sys.platform != "win32":
        return False
    hint = windows_load_hint(error, language)
    if not hint:
        return False
    import ctypes

    message = f"{hint}\n\n{type(error).__name__}: {error}"
    return bool(ctypes.windll.user32.MessageBoxW(None, message, "TAcroMan", 0x10))


def _verify_ui(webview: Any, window: Any, workspace: Path, profile_id: str) -> dict[str, object]:
    result: dict[str, object] = {}
    failures: list[Exception] = []

    def check() -> None:
        # pywebview runs the callback on another thread. Only the main thread
        # can set the process exit code after the native event loop unwinds.
        try:
            if sys.platform == "win32" and webview.renderer != "edgechromium":
                raise RuntimeError(f"Expected Edge WebView2, got {webview.renderer}")
            for _ in range(50):
                state = window.evaluate_js(
                    "({ready: document.readyState, "
                    "workspace: document.getElementById('database-path')?.textContent, "
                    "status: document.getElementById('status')?.textContent, "
                    "profile: document.getElementById('profile-select')?.value})"
                )
                if (
                    isinstance(state, dict)
                    and state.get("ready") == "complete"
                    and state.get("workspace") == str(workspace)
                    and state.get("profile") == profile_id
                    and state.get("status") in {"Ready", "Bereit"}
                ):
                    result.update(renderer=webview.renderer, profile=profile_id, status=state["status"])
                    return
                time.sleep(0.2)
            raise RuntimeError(f"Shared UI did not receive the workspace snapshot: {state!r}")
        except Exception as error:
            failures.append(error)
        finally:
            window.destroy()

    webview.start(check)
    if failures:
        raise failures[0]
    if not result:
        raise RuntimeError("The WebView closed before it reported readiness.")
    return result


def _report(**data: object) -> None:
    # PyInstaller --windowed has no standard output. CI supplies a fresh
    # report path so a silent early exit cannot be mistaken for success.
    payload = json.dumps(data, sort_keys=True)
    target = os.environ.get("TACROMAN_SMOKE_REPORT")
    if target:
        with Path(target).open("x", encoding="utf-8") as file:
            file.write(payload + "\n")
    if sys.stdout is not None:
        print(payload, flush=True)


def run_smoke_test(create_desktop: Callable[..., tuple[Any, Any, Any]]) -> None:
    def timeout() -> None:
        try:
            _report(ok=False, error="Desktop WebView timed out after 30 seconds.")
        finally:
            # The native GUI loop can hang before Python receives any events.
            os._exit(2)

    watchdog = threading.Timer(30, timeout)
    watchdog.daemon = True
    watchdog.start()
    try:
        with tempfile.TemporaryDirectory(prefix="tacroman-smoke-") as directory:
            root = Path(directory).resolve()
            workspace = root / "workspace"
            webview, window, api = create_desktop(
                # WebKitGTK needs a mapped window on Xvfb, which has no window manager.
                minimized=sys.platform == "win32",
                workspace_path=workspace,
                output_path=root / "entries.tex",
                state_path=root / "state.json",
            )
            result = _verify_ui(webview, window, workspace, api._controller.selected_profile_id)
    except Exception as error:
        _report(ok=False, error=f"{type(error).__name__}: {error}")
        raise SystemExit(1) from error
    finally:
        watchdog.cancel()
    _report(ok=True, **result)
