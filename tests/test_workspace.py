import json
from pathlib import Path
import tempfile
import unittest
from uuid import uuid4

from tacroman.model import CommandEntry
from tacroman.profiles import load_profiles
from tacroman.rendering import render
from tacroman.storage import save_database
from tacroman.workspace import (
    FRAGMENT_FORMAT,
    MANIFEST_FILENAME,
    WorkspaceConflictError,
    WorkspaceError,
    DEVICE_PREFIX,
    WRITE_LOCK,
    claim_participant,
    create_workspace,
    differential_import,
    fragment_filename,
    import_legacy_database,
    inspect_workspace,
    join_workspace,
    load_workspace,
    rename_participant,
    save_local_entries,
    save_workspace_profile,
    write_output_if_changed,
)


class WorkspaceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.profile = load_profiles(Path("missing-profiles.json"))[0]
        self.first = str(uuid4())
        self.second = str(uuid4())

    def test_create_join_and_rename_keep_stable_owner_identity(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "shared"
            first = create_workspace(root, self.first, self.profile, display_name="Peter")
            self.assertRegex(first.local_fragment_path.name, r"^Peter_[A-Za-z0-9]{8}\.tacroman\.json$")
            suffix = first.local_owner.suffix

            joined = join_workspace(root, self.second, display_name="Alex")
            self.assertEqual(joined.fragment_count, 2)
            renamed = rename_participant(root, self.first, load_workspace(root, self.first).revision, "Peter Smith")
            self.assertEqual(renamed.local_owner.installation_id, self.first)
            self.assertEqual(renamed.local_owner.suffix, suffix)
            self.assertEqual(renamed.local_fragment_path.name, f"Peter Smith_{suffix}.tacroman.json")

    def test_discovery_validates_parent_and_never_joins_implicitly(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            first = create_workspace(root, self.first, self.profile, display_name="Sam")
            first = save_local_entries(root, self.first, first.revision, [
                CommandEntry("acronym", {"short": "AB", "long": "alpha beta"}),
            ])
            other = join_workspace(root, self.second, display_name="Sam", expected_revision=first.revision)
            info = inspect_workspace(first.local_fragment_path)
            self.assertEqual(info.workspace_path, root)
            self.assertEqual(info.workspace_id, other.workspace_id)
            self.assertEqual(info.revision, other.revision)
            self.assertEqual(info.suggested_id, self.first)
            self.assertEqual({p.id: p.count for p in info.participants}, {self.first: 1, self.second: 0})
            self.assertIsNone(inspect_workspace(root / MANIFEST_FILENAME).suggested_id)
            self.assertEqual(inspect_workspace(root).participants, other.participants)
            self.assertEqual(len(list(root.iterdir())), 3)
            with self.assertRaises(WorkspaceConflictError):
                join_workspace(root, str(uuid4()), expected_revision=first.revision)
            unrelated = root / "archive.vscode.json"
            unrelated.write_text("{}", encoding="utf-8")
            with self.assertRaises(WorkspaceError):
                inspect_workspace(unrelated)
            (root / MANIFEST_FILENAME).unlink()
            with self.assertRaises(WorkspaceError):
                inspect_workspace(first.local_fragment_path)

    def test_device_handoff_guards_all_writes_and_never_rewrites_the_fragment(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            laptop, desktop = str(uuid4()), str(uuid4())
            first = create_workspace(root, self.first, self.profile)
            item = CommandEntry("acronym", {"short": "A", "long": "alpha"})
            saved = save_local_entries(root, self.first, first.revision, [item], laptop)
            self.assertEqual(saved.participants[0].device_id, laptop)
            original = saved.local_fragment_path.read_bytes()
            taken = claim_participant(root, self.first, desktop, saved.revision)
            self.assertNotEqual(taken.revision, saved.revision)
            self.assertEqual(taken.participants[0].device_id, desktop)
            with self.assertRaises(WorkspaceConflictError):
                claim_participant(root, self.first, laptop, saved.revision)
            for write, value in (
                (save_local_entries, []), (save_workspace_profile, self.profile), (rename_participant, "Renamed"),
            ):
                with self.assertRaises(WorkspaceConflictError):
                    write(root, self.first, taken.revision, value, laptop)
            with self.assertRaises(WorkspaceConflictError):
                save_local_entries(root, self.first, taken.revision, [])
            self.assertEqual(saved.local_fragment_path.read_bytes(), original)
            lock = root / WRITE_LOCK
            lock.mkdir()
            with self.assertRaises(WorkspaceConflictError):
                save_local_entries(root, self.first, taken.revision, [], desktop)
            lock.rmdir()
            renamed = rename_participant(root, self.first, taken.revision, "Renamed", desktop)
            self.assertEqual(renamed.participants[0].device_id, desktop)
            marker = root / f"{DEVICE_PREFIX}{self.first}.json"
            conflict = marker.with_name(f"{marker.stem} (conflicted copy).json")
            conflict.write_bytes(marker.read_bytes())
            with self.assertRaises(WorkspaceError):
                inspect_workspace(root)
            conflict.unlink()
            content = json.loads(marker.read_text(encoding="utf-8"))
            content["workspace_id"] = str(uuid4())
            marker.write_text(json.dumps(content), encoding="utf-8")
            with self.assertRaises(WorkspaceError):
                inspect_workspace(root)

    def test_differential_import_skips_foreign_identical_and_divergent_rows(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            first = create_workspace(root, self.first, self.profile)
            original = CommandEntry("acronym", {"short": "A", "long": "alpha\r\nbeta"})
            saved = save_local_entries(root, self.first, first.revision, [original])
            local = join_workspace(root, self.second)
            new = CommandEntry("acronym", {"short": "B", "long": "new"})
            diff = differential_import(local, [
                CommandEntry("acronym", {"short": "A", "long": "alpha\nbeta"}),
                CommandEntry("acronym", {"short": "a", "long": "another"}),
                CommandEntry("acronym", {"short": "Z", "long": "changed"}, uid=original.uid),
                new,
                CommandEntry("acronym", {"short": "C", "long": "first"}),
                CommandEntry("acronym", {"short": "C", "long": "second"}),
            ])
            self.assertEqual(diff.entries, [new])
            self.assertEqual(diff.added, ["B"])
            self.assertEqual(diff.identical, 1)
            self.assertEqual(diff.changed, ["a", "Z", "C", "C"])
            self.assertEqual(inspect_workspace(root).revision, local.revision)
            after = save_local_entries(root, self.second, local.revision, diff.entries)
            self.assertEqual(len(after.entries), 2)
            self.assertFalse(after.conflicts)
            self.assertEqual(load_workspace(root, self.first).local_entries, saved.local_entries)

    def test_identical_duplicates_merge_and_divergent_duplicates_conflict(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "shared"
            create_workspace(root, self.first, self.profile, display_name="Peter")
            join_workspace(root, self.second, display_name="Alex")
            first_snapshot = load_workspace(root, self.first)
            first_entry = CommandEntry("acronym", {"short": "AUV", "long": "vehicle"})
            save_local_entries(root, self.first, first_snapshot.revision, [first_entry])

            second_snapshot = load_workspace(root, self.second)
            same = CommandEntry("acronym", {"short": "AUV", "long": "vehicle"})
            merged = save_local_entries(root, self.second, second_snapshot.revision, [same])
            self.assertEqual(len(merged.entries), 1)
            self.assertFalse(merged.conflicts)
            self.assertEqual(len(merged.merged_entries[0].sources), 2)
            self.assertEqual(render(merged.entries, merged.profile).count("\\acro{AUV}"), 1)

            second_snapshot = load_workspace(root, self.second)
            changed = CommandEntry("acronym", {"short": "AUV", "long": "different"}, uid=same.uid)
            conflicted = save_local_entries(root, self.second, second_snapshot.revision, [changed])
            self.assertFalse(conflicted.entries)
            self.assertEqual(len(conflicted.conflicts), 1)
            self.assertTrue(conflicted.export_blocked)

    def test_foreign_fragment_is_never_modified_by_local_save(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "shared"
            create_workspace(root, self.first, self.profile)
            second = join_workspace(root, self.second)
            foreign_before = second.local_fragment_path.read_bytes()
            first = load_workspace(root, self.first)
            save_local_entries(root, self.first, first.revision, [
                CommandEntry("acronym", {"short": "AUV", "long": "vehicle"})
            ])
            self.assertEqual(second.local_fragment_path.read_bytes(), foreign_before)

    def test_stale_revision_is_rejected(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "shared"
            original = create_workspace(root, self.first, self.profile)
            join_workspace(root, self.second)
            second = load_workspace(root, self.second)
            save_local_entries(root, self.second, second.revision, [
                CommandEntry("acronym", {"short": "DVL", "long": "log"})
            ])
            with self.assertRaises(WorkspaceConflictError):
                save_local_entries(root, self.first, original.revision, [])

    def test_invalid_or_wrong_workspace_fragment_blocks_loading(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "shared"
            snapshot = create_workspace(root, self.first, self.profile)
            invalid = root / "broken.tacroman.json"
            invalid.write_text(json.dumps({
                "format": FRAGMENT_FORMAT,
                "format_version": 1,
                "workspace_id": str(uuid4()),
            }), encoding="utf-8")
            with self.assertRaises(WorkspaceError):
                load_workspace(root, self.first)
            invalid.unlink()
            self.assertEqual(load_workspace(root, self.first).workspace_id, snapshot.workspace_id)

    def test_manifest_marker_and_duplicate_installation_identity_are_rejected(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "shared"
            snapshot = create_workspace(root, self.first, self.profile, display_name="Peter")
            manifest_path = root / MANIFEST_FILENAME
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            manifest["format"] = "not-tacroman"
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
            with self.assertRaises(WorkspaceError):
                load_workspace(root, self.first)

            manifest["format"] = "tacroman-workspace"
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
            duplicate = json.loads(snapshot.local_fragment_path.read_text(encoding="utf-8"))
            duplicate["owner"]["suffix"] = "Ab12Cd34"
            (root / "Peter_Ab12Cd34.tacroman.json").write_text(json.dumps(duplicate), encoding="utf-8")
            with self.assertRaises(WorkspaceError):
                load_workspace(root, self.first)

    def test_legacy_import_preserves_source_and_uids(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            root = base / "shared"
            snapshot = create_workspace(root, self.first, self.profile)
            legacy = base / "entries.json"
            entry = CommandEntry("acronym", {"short": "AUV", "long": "vehicle"})
            save_database(legacy, [entry])
            original = legacy.read_bytes()
            imported = import_legacy_database(root, self.first, snapshot.revision, legacy)
            self.assertEqual(imported.local_entries[0].uid, entry.uid)
            self.assertEqual(legacy.read_bytes(), original)

    def test_repeated_legacy_import_keeps_uid_and_rejects_collisions(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            root = base / "shared"
            original = create_workspace(root, self.first, self.profile)
            legacy = base / "entries.json"
            legacy.write_text('[{"short":"ABC","long":"first"}]', encoding="utf-8")
            first = import_legacy_database(root, self.first, original.revision, legacy)
            again = import_legacy_database(root, self.first, first.revision, legacy)
            self.assertEqual(again.local_entries, first.local_entries)
            entry = first.local_entries[0]
            changed = CommandEntry("acronym", {"short": "ABC", "long": "different"}, uid=entry.uid)
            for unsafe in ([entry, entry], [changed]):
                save_database(legacy, unsafe)
                with self.assertRaises(WorkspaceError):
                    import_legacy_database(root, self.first, again.revision, legacy)
                self.assertEqual(load_workspace(root, self.first).revision, again.revision)
            with self.assertRaises(WorkspaceError):
                save_local_entries(root, self.first, again.revision, [entry, entry])
            self.assertEqual(load_workspace(root, self.first).revision, again.revision)

    def test_conflict_id_survives_unrelated_deletion_and_rename(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            first = create_workspace(root, self.first, self.profile, display_name="Peter")
            keep = CommandEntry("acronym", {"short": "B", "long": "mine"})
            save_local_entries(root, self.first, first.revision, [
                CommandEntry("acronym", {"short": "A", "long": "unrelated"}), keep,
            ])
            second = join_workspace(root, self.second, display_name="Alex")
            conflict = save_local_entries(root, self.second, second.revision, [
                CommandEntry("acronym", {"short": "B", "long": "theirs"}),
            ])
            before = conflict.conflicts[0].conflict_id
            deleted = save_local_entries(root, self.first, conflict.revision, [keep])
            self.assertEqual(deleted.conflicts[0].conflict_id, before)
            renamed = rename_participant(root, self.first, deleted.revision, "Aaron")
            self.assertEqual(renamed.conflicts[0].conflict_id, before)

    def test_output_is_not_rewritten_when_content_is_identical(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "entries.tex"
            self.assertTrue(write_output_if_changed(path, "one"))
            first_stat = path.stat().st_mtime_ns
            self.assertFalse(write_output_if_changed(path, "one"))
            self.assertEqual(path.stat().st_mtime_ns, first_stat)

    def test_shared_contract_fixture_has_expected_merge_and_conflict(self) -> None:
        fixture = json.loads((Path(__file__).parent / "fixtures" / "workspace_contract.json").read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / ".tacroman-workspace.json").write_text(
                json.dumps(fixture["manifest"]), encoding="utf-8"
            )
            for name, payload in fixture["fragments"].items():
                (root / name).write_text(json.dumps(payload), encoding="utf-8")
            snapshot = load_workspace(root, "22222222-2222-4222-8222-222222222222")
            self.assertEqual([entry.value("short") for entry in snapshot.entries], fixture["expected"]["merged_keys"])
            self.assertEqual([item.label for item in snapshot.conflicts], fixture["expected"]["conflict_labels"])
            self.assertEqual([item.conflict_id for item in snapshot.conflicts], fixture["expected"]["conflict_ids"])


if __name__ == "__main__":
    unittest.main()
