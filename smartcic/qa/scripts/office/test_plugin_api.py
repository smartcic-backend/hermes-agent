# plugin_api.py 改成白名單轉送（12-03）的回歸測試：同一組請求打舊版（git 上一版）和新版，
# 「送給 node 的指令」和「回給畫面的 JSON」要一樣。不跑真的 node（_node 換成假的，回顯參數）。
#   python -m unittest scripts/office/test_plugin_api.py      （要在 smartcic/qa 資料夾；要有 fastapi、httpx）
# 舊版預設取 git 的 2c1c2cf（改之前最後一版）；QA_OLD_PLUGIN_API 可指定別的檔。
import importlib.util
import json
import re
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

HERE = Path(__file__).resolve().parent
QA = HERE.parent.parent
NEW = QA / "hermes" / "plugins" / "qa-map" / "dashboard" / "plugin_api.py"
OLD_REV = os.environ.get("QA_OLD_REV", "2c1c2cf473")


def _load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _old_file():
    if os.environ.get("QA_OLD_PLUGIN_API"):
        return Path(os.environ["QA_OLD_PLUGIN_API"])
    src = subprocess.run(["git", "show", f"{OLD_REV}:smartcic/qa/hermes/plugins/qa-map/dashboard/plugin_api.py"],
                         cwd=QA, capture_output=True, check=True).stdout
    f = Path(tempfile.mkdtemp()) / "plugin_api_old.py"
    f.write_bytes(src)
    return f


def _client(mod, calls):
    def fake_node(args, timeout=60, stdin=None):
        calls.append(list(args))
        return 0, json.dumps({"ok": True, "echo": list(args)}, ensure_ascii=False), ""
    mod._node = fake_node
    mod._web_mode = lambda: False
    app = FastAPI()
    app.include_router(mod.router)
    return TestClient(app)


J = "0123456789abcdef0123456789abcdef"
SAME = [  # 只轉送的入口：舊新兩版送給 node 的指令、回應都要一樣
    "/hermes-update", "/flow-board", "/jobs-progress", "/dashboard", "/todo", "/round", "/round?id=r1",
    "/env-status", "/env-clear",
    f"/flow-rerun?id={J}", f"/flow-stop?id={J}", f"/flow-items?id={J}",
    "/todo-answer?id=QC-3&choice=確認是缺陷", "/todo-answer?id=QC-4&choice=測試寫錯&note=備註",
    f"/todo-bug?id={J}&to=已核對", f"/todo-job?id={J}&do=retry",
    "/job-open?type=test&modules=資產管理&pages=", "/job-open?type=write&module=IPAM&need=x",
    # 參數不對：錯誤訊息一樣、不跑 node
    "/flow-rerun?id=bad", "/flow-items", "/todo-answer?id=X&choice=a", f"/todo-job?id={J}&do=hack",
    "/todo-bug?id=bad&to=x", "/flow-log?id=bad", "/bg?key=hack", "/flow-analyze?id=bad&n=1", f"/flow-analyze?id={J}&n=x",
    "/write-chat?module=&h=x", f"/write-chat?module=資產管理&h=x&job=bad", "/job-open?BAD=1", "/issue-adopt?n=x",
]


# 12-04 scripts/ 根目錄的檔搬進子資料夾（scripts/todo_actions.mjs → scripts/jobs/todo_actions.mjs）：
# 舊版叫的是舊路徑，比較時兩邊都只看「scripts/ 底下的檔名」；scripts/flow/ 這種本來就在子資料夾的照常比
def _moved(x):
    if isinstance(x, str):
        return re.sub(r"^scripts/(?:lib|jobs|notion|github|explore|pom-gen|seed|round|doc|office|debug|legacy)/", "scripts/", x)
    if isinstance(x, list):
        return [_moved(v) for v in x]
    if isinstance(x, dict):
        return {k: _moved(v) for k, v in x.items()}
    return x


class SameAsOld(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.old_calls, cls.new_calls = [], []
        cls.old = _client(_load(_old_file(), "plugin_api_old"), cls.old_calls)
        cls.new = _client(_load(NEW, "plugin_api_new"), cls.new_calls)

    def test_same_response_and_node_args(self):
        for url in SAME:
            with self.subTest(url=url):
                o0, n0 = len(self.old_calls), len(self.new_calls)
                ro, rn = self.old.get(url).json(), self.new.get(url).json()
                self.assertEqual(_moved(rn), _moved(ro))
                self.assertEqual(_moved(self.new_calls[n0:]), _moved(self.old_calls[o0:]))


class Whitelist(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.c = _client(_load(NEW, "plugin_api_wl"), self.calls)

    def test_unknown_name_runs_nothing(self):
        self.assertIn("不認得的入口", self.c.get("/rm-rf?x=1").json()["error"])
        self.assertEqual(self.calls, [])

    def test_extra_params_dropped(self):
        self.c.get(f"/flow-items?id={J}&evil=--require=/tmp/x.js")
        self.assertEqual(self.calls, [["scripts/flow/fail_items.mjs", f"--job={J}"]])

    def test_control_chars_refused(self):
        self.assertIn("error", self.c.get("/round?id=a%0Ab").json())
        self.assertEqual(self.calls, [])

    def test_moved_routes_call_office_mjs(self):
        self.c.get(f"/flow-log?id={J}")
        self.c.get("/catalog")
        self.c.get("/env-cred")
        self.c.get("/env-target?url=10.11.233.90")
        self.c.get("/issue-adopt?n=12")
        self.assertEqual(self.calls, [
            ["scripts/office/office.mjs", "flow-log", f"--id={J}"],
            ["scripts/office/office.mjs", "catalog"],
            ["scripts/office/office.mjs", "env-cred"],
            ["scripts/office/office.mjs", "env-target", "--url=10.11.233.90"],
            ["scripts/office/office.mjs", "issue-adopt", "--n=12"],
        ])

    def test_write_image_post_goes_to_stdin(self):
        seen = {}
        mod = _load(NEW, "plugin_api_img")
        def fake(args, timeout=60, stdin=None):
            seen["args"], seen["stdin"] = args, stdin
            return 0, '{"id": "abc.png"}', ""
        mod._node = fake
        app = FastAPI(); app.include_router(mod.router)
        r = TestClient(app).post("/write-image", json={"name": "a.png", "b64": "xx"}).json()
        self.assertEqual(r, {"id": "abc.png"})
        self.assertEqual(seen["args"], ["scripts/office/office.mjs", "write-image"])
        self.assertEqual(json.loads(seen["stdin"]), {"name": "a.png", "b64": "xx"})


class EnvOrder(unittest.TestCase):
    """server.env → <qa>/.env → qa profile .env，後面蓋前面（網頁 Keys 頁設的要贏）。"""

    def test_profile_env_path_and_overlay(self):
        mod = _load(NEW, "plugin_api_env")
        d = Path(tempfile.mkdtemp())
        (d / "profiles" / "qa").mkdir(parents=True)
        (d / "profiles" / "qa" / ".env").write_text('TEST_USERNAME="from-profile"\nexport NOTION_TOKEN=n1\n', encoding="utf-8")
        (d / ".env").write_text("TEST_USERNAME=from-qa\nQA_PASSWORD=p\n", encoding="utf-8")
        env = {}
        mod._overlay_env_file(d / ".env", env)
        mod._overlay_env_file(d / "profiles" / "qa" / ".env", env)
        self.assertEqual(env, {"TEST_USERNAME": "from-profile", "QA_PASSWORD": "p", "NOTION_TOKEN": "n1"})
        mod._overlay_env_file(None, env)  # 沒有 profile（Windows）不出錯


if __name__ == "__main__":
    unittest.main()
