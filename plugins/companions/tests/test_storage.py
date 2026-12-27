import sqlite3
import tempfile
import unittest
from pathlib import Path
from typing import override

from companions_backend.storage import database, database_to_read
from hermes_modules import HermesHomes, hermes_homes


class StorageTest(unittest.TestCase):
    homes: HermesHomes = HermesHomes(Path())
    migrations: Path = Path()

    @override
    def setUp(self) -> None:
        self.homes = self.enterContext(hermes_homes())
        self.migrations = Path(self.enterContext(tempfile.TemporaryDirectory()))

    def add(self, name: str, sql: str) -> None:
        _ = (self.migrations / f"{name}.sql").write_text(sql)

    def notes(self) -> list[tuple[str]]:
        with database(self.migrations) as db:
            return db.execute("SELECT text FROM note ORDER BY rowid").fetchall()

    def test_applies_migrations_in_order_and_each_once(self) -> None:
        self.add("0002_add_note", "INSERT INTO note VALUES ('second');")
        self.add("0001_create_note", "CREATE TABLE note (text TEXT);")
        self.assertEqual(self.notes(), [("second",)])
        self.assertEqual(self.notes(), [("second",)])

    def test_applies_a_migration_that_lands_after_a_higher_numbered_one(self) -> None:
        self.add("0003_create_note", "CREATE TABLE note (text TEXT);")
        self.assertEqual(self.notes(), [])
        self.add("0002_late", "INSERT INTO note VALUES ('late');")
        self.assertEqual(self.notes(), [("late",)])

    def test_a_failed_migration_leaves_nothing_behind(self) -> None:
        self.add(
            "0001_broken", "CREATE TABLE note (text TEXT); INSERT INTO gone VALUES (1);"
        )
        with self.assertRaises(sqlite3.OperationalError):
            _ = self.notes()
        self.add("0001_broken", "CREATE TABLE note (text TEXT);")
        self.assertEqual(self.notes(), [])

    def test_a_block_that_raises_changes_nothing(self) -> None:
        self.add("0001_create_note", "CREATE TABLE note (text TEXT);")
        with self.assertRaises(ValueError), database(self.migrations) as db:
            _ = db.execute("INSERT INTO note VALUES ('half')")
            raise ValueError
        self.assertEqual(self.notes(), [])

    def test_a_read_applies_the_migrations_that_are_left(self) -> None:
        self.add("0001_create_note", "CREATE TABLE note (text TEXT);")
        self.assertEqual(self.notes(), [])
        self.add("0002_add_note", "INSERT INTO note VALUES ('new');")
        with database_to_read(self.migrations) as db:
            found = db.execute("SELECT text FROM note").fetchall()
        self.assertEqual(found, [("new",)])

    def test_a_read_cannot_write(self) -> None:
        self.add("0001_create_note", "CREATE TABLE note (text TEXT);")
        with (
            self.assertRaises(sqlite3.OperationalError),
            database_to_read(self.migrations) as db,
        ):
            _ = db.execute("INSERT INTO note VALUES ('unlocked')")

    def test_every_profile_shares_the_one_database(self) -> None:
        self.add("0001_create_note", "CREATE TABLE note (text TEXT);")
        with database(self.migrations) as db:
            _ = db.execute("INSERT INTO note VALUES ('shared')")
        coder, self.homes.home = self.homes.home, self.homes.root
        self.assertEqual(self.notes(), [("shared",)])
        self.assertNotEqual(coder, self.homes.root)

    def test_the_shipped_migrations_apply(self) -> None:
        with database() as db:
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchone(), ("ok",))
