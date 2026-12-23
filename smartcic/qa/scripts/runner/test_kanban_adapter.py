"""kanban_adapter.py 的測試：用暫存 HERMES_HOME，不碰真的看板。fork 同步上游後先跑這支。

  <Hermes 的 python> scripts/runner/test_kanban_adapter.py
"""
import os
import subprocess
import sys
import tempfile
import time
import unittest

HOME = tempfile.mkdtemp(prefix="qa-kanban-test-")
os.environ["HERMES_HOME"] = HOME
os.environ.pop("HERMES_KANBAN_DB", None)
os.environ.pop("HERMES_KANBAN_BOARD", None)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kanban_adapter as ka  # noqa: E402

JOB = "0123456789abcdef0123456789abcdef"
JOB2 = "fedcba9876543210fedcba9876543210"


class AdapterTest(unittest.TestCase):
    def setUp(self):
        self.c = ka.conn()
        for t in ka.kb.list_tasks(self.c):  # 每個測試從空看板開始
            self.c.execute("DELETE FROM tasks WHERE id = ?", (t.id,))
        self.c.commit()

    def test_uses_temp_home(self):
        self.assertTrue(str(ka.kb.kanban_db_path(board=ka.BOARD)).startswith(HOME))

    def test_required_functions_exist(self):
        self.assertEqual([n for n in ka.REQUIRED if not hasattr(ka.kb, n)], [])

    def test_enqueue_twice_gives_one_card(self):
        a = ka.enqueue(self.c, JOB, "重測")
        b = ka.enqueue(self.c, JOB, "重測")
        self.assertTrue(a["created"])
        self.assertFalse(b["created"])
        self.assertEqual(a["card"], b["card"])
        self.assertEqual(a["status"], "ready")
        self.assertEqual(a["job"], JOB)

    def test_card_goes_to_lane_and_hermes_never_spawns_ai(self):
        """工單卡指派 qa-runner；Hermes 真的派工器（dispatch_once）把它當 control-plane lane，不叫 AI——
        連 kanban.default_assignee 設成員工也一樣（沒指派的卡才會被它派走）。"""
        from hermes_cli import kanban_db_dispatch as kd
        card = ka.enqueue(self.c, JOB)["card"]
        self.assertEqual(ka.kb.get_task(self.c, card).assignee, ka.LANE)
        spawned = []
        r = kd.dispatch_once(self.c, spawn_fn=lambda *a, **k: spawned.append(a), board=ka.BOARD, default_assignee="qaflow")
        self.assertEqual(spawned, [])
        self.assertIn(card, r.skipped_nonspawnable)
        t = ka.kb.get_task(self.c, card)
        self.assertEqual((t.status, t.assignee), ("ready", ka.LANE))

    def test_check_passes(self):
        self.assertEqual(ka.check_problems(), [])

    def test_only_one_claim_wins(self):
        card = ka.enqueue(self.c, JOB)["card"]
        self.assertIsNotNone(ka.claim(self.c, card, 60))
        self.assertIsNone(ka.claim(self.c, card, 60))

    def test_heartbeat_needs_same_lock(self):
        card = ka.enqueue(self.c, JOB)["card"]
        lock = ka.claim(self.c, card, 60)["lock"]
        self.assertTrue(ka.heartbeat(self.c, card, lock, 60))
        self.assertFalse(ka.heartbeat(self.c, card, "別人:1", 60))

    def test_complete_by_owner(self):
        card = ka.enqueue(self.c, JOB)["card"]
        lock = ka.claim(self.c, card, 60)["lock"]
        self.assertFalse(ka.complete(self.c, card, "別人:1", "x"))
        self.assertTrue(ka.complete(self.c, card, lock, "完成：3 支全過"))
        t = ka.kb.get_task(self.c, card)
        self.assertEqual(t.status, "done")
        self.assertIn("3 支全過", t.result)

    def test_rerun_after_done_makes_new_card(self):
        first = ka.enqueue(self.c, JOB)["card"]
        lock = ka.claim(self.c, first, 60)["lock"]
        ka.complete(self.c, first, lock, "完成")
        second = ka.enqueue(self.c, JOB)
        self.assertTrue(second["created"])
        self.assertNotEqual(first, second["card"])

    def test_rerun_card_keeps_job_fields(self):
        """12-18 #30：做完的工單重新排隊開新卡，背景、模組要跟著過去（以前新卡只有「固定流程（qa_runner 認領）」，重跑配不到規則）。"""
        j = ka.job_open(self.c, {"title": "篩選：FW規則檢視（API 版）", "module": "FW規則檢視", "background": "測試：tests/specs/_data/篩選.api.spec.ts"})
        first = ka.job_cards(self.c, j["id"])[0].id
        lock = ka.claim(self.c, first, 60)["lock"]
        ka.complete(self.c, first, lock, "完成")
        second = ka.enqueue(self.c, j["id"], "篩選：FW規則檢視（API 版）")
        self.assertTrue(second["created"])
        again = ka.job_summary(self.c, ka.kb.get_task(self.c, second["card"]))
        self.assertEqual(again["背景"], "測試：tests/specs/_data/篩選.api.spec.ts")
        self.assertEqual(again["模組"], ["FW規則檢視"])

    def test_user_stop_reads_as_returned(self):
        """12-18 #32：使用者按「停掉」算退回，不算失敗；舊卡原因寫「人工停止」的也一樣。"""
        for reason in ("退回：你按了「停掉」", "人工停止"):
            j = ka.job_open(self.c, {"title": f"停掉測試 {reason}"})
            card = ka.job_cards(self.c, j["id"])[0].id
            ka.kb.block_task(self.c, card, reason=reason)
            self.assertEqual(ka.job_summary(self.c, ka.kb.get_task(self.c, card))["狀態"], "退回")

    def test_stop_blocks_and_heartbeat_fails(self):
        card = ka.enqueue(self.c, JOB)["card"]
        lock = ka.claim(self.c, card, 60)["lock"]
        self.assertEqual(ka.main(["stop", f"--job={JOB}", "--reason=人工停止"]), 0)
        self.assertEqual(ka.kb.get_task(self.c, card).status, "blocked")
        self.assertFalse(ka.heartbeat(self.c, card, lock, 60))

    def test_expired_claim_goes_back_to_ready(self):
        card = ka.enqueue(self.c, JOB)["card"]
        ka.claim(self.c, card, 1)
        time.sleep(2.1)
        self.assertGreaterEqual(ka.kb.release_stale_claims(self.c), 1)
        self.assertEqual(ka.kb.get_task(self.c, card).status, "ready")
        self.assertIsNotNone(ka.claim(self.c, card, 60))

    def test_ready_lists_only_qa_job_cards(self):
        ka.enqueue(self.c, JOB)
        ka.enqueue(self.c, JOB2)
        ka.kb.create_task(self.c, title="別人的卡", body="不是工單")
        jobs = sorted(t["job"] for t in [ka.card_json(x) for x in ka.qa_cards(self.c, status="ready")])
        self.assertEqual(jobs, sorted([JOB, JOB2]))

    def test_keepalive_kills_when_claim_lost(self):
        card = ka.enqueue(self.c, JOB)["card"]
        lock = ka.claim(self.c, card, 60)["lock"]
        p = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"])
        ka.kb.block_task(self.c, card, reason="人工停止")
        r = ka.keepalive(self.c, card, lock, p.pid, 60, 1)
        self.assertFalse(r["ok"])
        self.assertIsNotNone(p.wait(timeout=10))

    def test_keepalive_ends_with_process(self):
        card = ka.enqueue(self.c, JOB)["card"]
        lock = ka.claim(self.c, card, 60)["lock"]
        p = subprocess.Popen([sys.executable, "-c", "pass"])
        p.wait()
        self.assertTrue(ka.keepalive(self.c, card, lock, p.pid, 60, 1)["ok"])
        self.assertEqual(ka.kb.get_task(self.c, card).status, "running")  # 結案交給 run_job／runner


if __name__ == "__main__":
    unittest.main(verbosity=2)
