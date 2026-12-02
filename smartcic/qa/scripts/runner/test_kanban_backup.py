"""kanban_backup.py 的驗證：python -m unittest scripts/runner/test_kanban_backup.py"""
import datetime
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kanban_backup import backup_once, db_path  # noqa: E402


class T(unittest.TestCase):
    def test_backup_wal_db_and_keep(self):
        with tempfile.TemporaryDirectory() as d:
            src = Path(d) / "kanban.db"
            c = sqlite3.connect(src)
            c.execute("PRAGMA journal_mode=WAL")
            c.execute("create table cards(id text)")
            c.execute("insert into cards values ('t_1')")
            c.commit()  # 連線不關：模擬跑著的 db（資料還在 WAL）
            outs = [backup_once(src, Path(d) / "bk", keep=2, now=datetime.datetime(2026, 12, 2, 0, 0, i)) for i in range(3)]
            left = sorted(p.name for p in (Path(d) / "bk").glob("kanban-*.db"))
            self.assertEqual(left, [outs[1].name, outs[2].name])
            b = sqlite3.connect(outs[2])
            self.assertEqual(b.execute("select id from cards").fetchall(), [("t_1",)])
            b.close()
            c.close()

    def test_missing_db(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(FileNotFoundError):
                backup_once(Path(d) / "none.db", Path(d) / "bk")

    def test_db_path(self):
        self.assertEqual(db_path({"HERMES_HOME": "/opt/data"}).as_posix(), "/opt/data/kanban/boards/qa/kanban.db")


if __name__ == "__main__":
    unittest.main()
