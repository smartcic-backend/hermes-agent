"""kanban_backup.py 的驗證：python -m unittest scripts/runner/test_kanban_backup.py"""
import contextlib
import datetime
import io
import os
import sqlite3
import sys
import tempfile
import unittest
import unittest.mock
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kanban_backup import backup_knowledge_once, backup_once, db_path, knowledge_dir, run_once  # noqa: E402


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

    def test_db_path_跟看板程式同一個(self):
        from kanban_adapter import BOARD, kb
        self.assertEqual(db_path(), kb.kanban_db_path(board=BOARD))
        # 排程跑在 qa profile（HERMES_HOME＝<根>/profiles/qa）也要指到共用的看板，不是 profile 底下
        with unittest.mock.patch.dict(os.environ, {"HERMES_HOME": "/opt/data/profiles/qa"}):
            self.assertNotIn("profiles", db_path().as_posix())

    def _knowledge(self, d):
        # 假的頁面知識資料夾：一個 json、一個 .git 裡的檔
        k = Path(d) / "系統知識" / "頁面"
        (k / ".git").mkdir(parents=True)
        (k / "登入.json").write_text('{"a": 1}', encoding="utf-8")
        (k / ".git" / "HEAD").write_text("ref: refs/heads/main\n", encoding="utf-8")
        return k

    def test_knowledge_zip_has_json_and_git(self):
        with tempfile.TemporaryDirectory() as d:
            k = self._knowledge(d)
            out = backup_knowledge_once(k, Path(d) / "bk", now=datetime.datetime(2026, 12, 2, 1, 2, 3))
            self.assertEqual(out.name, "knowledge-20261202-010203.zip")
            with zipfile.ZipFile(out) as z:
                names = z.namelist()
                self.assertIn("頁面/登入.json", names)
                self.assertIn("頁面/.git/HEAD", names)
                self.assertEqual(z.read("頁面/登入.json").decode("utf-8"), '{"a": 1}')
            self.assertEqual(list((Path(d) / "bk").glob("*.part")), [])

    def test_knowledge_keep(self):
        with tempfile.TemporaryDirectory() as d:
            k = self._knowledge(d)
            bk = Path(d) / "bk"
            bk.mkdir()
            (bk / "kanban-20200101-000000.db").write_bytes(b"x")  # 看板 db 的備份不受頁面知識輪替影響
            outs = [backup_knowledge_once(k, bk, keep=2, now=datetime.datetime(2026, 12, 2, 0, 0, i)) for i in range(3)]
            left = sorted(p.name for p in bk.glob("knowledge-*.zip"))
            self.assertEqual(left, [outs[1].name, outs[2].name])
            self.assertTrue((bk / "kanban-20200101-000000.db").exists())

    def test_knowledge_missing_skipped(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertIsNone(backup_knowledge_once(Path(d) / "none", Path(d) / "bk"))
            self.assertFalse((Path(d) / "bk").exists())

    def test_knowledge_dir(self):
        self.assertEqual(knowledge_dir("/opt/data/qa").as_posix(), "/opt/data/qa/系統知識/頁面")

    def test_run_once_parts_independent(self):
        with tempfile.TemporaryDirectory() as d:
            k = self._knowledge(d)
            bk = Path(d) / "bk"
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                # 看板 db 不在（失敗）→ 頁面知識照樣備份，整體回 False
                ok = run_once(bk, 14, db=Path(d) / "none.db", kdir=k)
            self.assertFalse(ok)
            self.assertEqual(len(list(bk.glob("knowledge-*.zip"))), 1)
            # 頁面知識資料夾不在只是跳過：看板 db 好就回 True
            src = Path(d) / "kanban.db"
            sqlite3.connect(src).close()
            with contextlib.redirect_stdout(buf):
                ok = run_once(bk, 14, db=src, kdir=Path(d) / "none")
            self.assertTrue(ok)
            self.assertIn("跳過", buf.getvalue())


if __name__ == "__main__":
    unittest.main()
