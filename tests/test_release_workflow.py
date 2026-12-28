from __future__ import annotations

import json
from pathlib import Path
import re
import unittest


class ReleaseWorkflowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.root = Path(__file__).resolve().parents[1]
        cls.workflow = (cls.root / ".github" / "workflows" / "release.yml").read_text(encoding="utf-8")

    def test_published_release_builds_windows_and_linux(self) -> None:
        self.assertIn("release:\n    types: [published]", self.workflow)
        self.assertIn("workflow_dispatch:", self.workflow)
        self.assertIn("github.event.release.tag_name || inputs.tag", self.workflow)
        self.assertIn("runs-on: windows-latest", self.workflow)
        self.assertIn("runs-on: ubuntu-22.04", self.workflow)
        self.assertIn("tacroman-vscode-${{ steps.version.outputs.version }}.vsix", self.workflow)
        self.assertIn(".venv-build/bin/python -m PyInstaller", self.workflow)
        self.assertIn("webview.platforms.gtk", self.workflow)

    def test_windows_jobs_launch_the_packaged_webview(self) -> None:
        ci = (self.root / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
        for workflow in (ci, self.workflow):
            self.assertIn("./scripts/build_windows.ps1 -Version", workflow)
        build = (self.root / "scripts" / "build_windows.ps1").read_text(encoding="utf-8")
        for option in ("--require-hashes", "--onefile", "--collect-data tacroman", "Expand-Archive",
                       "--smoke-test", "edgechromium", "TACROMAN_SMOKE_REPORT"):
            self.assertIn(option, build)

    def test_release_assets_wait_for_both_platform_builds(self) -> None:
        self.assertIn("needs: [validate, build-windows, build-linux]", self.workflow)
        self.assertIn("actions/download-artifact@v5", self.workflow)
        self.assertIn("sha256sum TAcroMan-* *.vsix > SHA256SUMS.txt", self.workflow)
        self.assertIn(
            'gh release upload "$RELEASE_TAG" package/* --clobber --repo "$GITHUB_REPOSITORY"',
            self.workflow,
        )
        self.assertIn("permissions:\n  contents: read", self.workflow)
        self.assertIn("permissions:\n      contents: write", self.workflow)
        self.assertNotIn("gh release create", self.workflow)

    def test_release_tag_must_match_desktop_and_extension_versions(self) -> None:
        project = (self.root / "pyproject.toml").read_text(encoding="utf-8")
        package = (self.root / "src" / "tacroman" / "__init__.py").read_text(encoding="utf-8")

        self.assertIn("project=tomllib.loads", self.workflow)
        self.assertIn("actual=tacroman.__version__", self.workflow)
        project_version = re.search(r'(?m)^version\s*=\s*"([^"]+)"$', project)
        package_version = re.search(r'(?m)^__version__\s*=\s*"([^"]+)"$', package)
        self.assertIsNotNone(project_version)
        self.assertIsNotNone(package_version)
        assert project_version is not None and package_version is not None
        version = project_version.group(1)
        self.assertEqual(version, package_version.group(1))
        extension = self.root / "vscode-extension"
        self.assertEqual((extension / "VERSION").read_text(encoding="utf-8").strip(), version)
        manifest = json.loads((extension / "package.json").read_text(encoding="utf-8"))
        lock = json.loads((extension / "package-lock.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["version"], version)
        self.assertEqual(lock["version"], version)
        self.assertEqual(lock["packages"][""]["version"], version)

    def test_readme_links_to_the_latest_release_assets(self) -> None:
        readme = (self.root / "README.md").read_text(encoding="utf-8")

        self.assertIn("https://github.com/TAWilts/TexAcronymManager/releases/latest", readme)
        self.assertIn("windows-x64.zip", readme)
        self.assertIn("linux-x64.tar.gz", readme)


if __name__ == "__main__":
    unittest.main()
