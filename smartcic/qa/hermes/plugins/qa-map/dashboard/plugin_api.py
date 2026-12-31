# 辦公室外掛的後端：只剩「白名單轉送」（12-03）。畫面打 /api/plugins/qa-map/<名稱>，這裡查 ROUTES、驗參數、跑 node 腳本、回 JSON。
# 規則：邏輯一律寫在 node 腳本（scripts/office/office.mjs、scripts/flow/*.mjs…）——改了馬上生效，不用重開 gateway。
#       只有「新增一個入口」或改交付方式（開視窗／下載）才改這支。這支跑在網頁後台（dashboard，8119）的外掛主程序裡：
#       改了要重開網頁後台（容器版＝docker exec hermes /command/s6-svc -r /run/service/dashboard）；重啟 gateway 不會重載它（12-18 實測）。
# 白名單放這裡（不放 node）：網頁打得到的入口，要跑什麼、收哪些參數不能被畫面改掉。參數不經 shell，只擋格式。
import asyncio
import base64
import json
import os
import re
import subprocess
import tempfile
import threading
import time
import urllib.parse
import uuid
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FuturesTimeout
from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import Response

router = APIRouter()
# 專案根目錄：環境變數 QA_PROJECT_ROOT → setup.mjs 部署時把下面的佔位字串換成這台的專案路徑 →
# 沒經過部署（直接從 repo 載入，例：單元測試）就用這支檔案的位置推（hermes/plugins/qa-map/dashboard/ 往上 4 層）
_DEPLOYED_ROOT = r"__QA_PROJECT_ROOT__"
PROJECT = Path(os.environ.get("QA_PROJECT_ROOT") or (Path(__file__).resolve().parents[4] if _DEPLOYED_ROOT.startswith("__") else _DEPLOYED_ROOT))

# ---- 快取：外掛主機一次只處理一個請求、Hermes 等 60 秒就 504 → 有舊的先回舊的、背景更新；沒舊的最多等 3 秒（11-12）----
_cache, _inflight, _jobs = {}, {}, {}
_lock = threading.Lock()
_pool = ThreadPoolExecutor(max_workers=16, thread_name_prefix="qa-map")
DEADLINE = 3


def _refresh(key, fn):
    with _lock:
        fut = _inflight.get(key)
        if fut is None:
            def run():
                try:
                    val = fn()
                    _cache[key] = (time.time(), val)
                    return val
                finally:
                    with _lock:
                        _inflight.pop(key, None)
            fut = _inflight[key] = _pool.submit(run)
    return fut


def _changed_since(files, t):
    """畫面資料是從這些 state 檔算的，檔比快取新＝快取舊了（12-31：Issue 重測關了 issue，待處理頁還要等 30 秒 TTL）"""
    d = Path(os.environ.get("QA_STATE_DIR") or PROJECT / "state")
    for name in files:
        try:
            if (d / name).stat().st_mtime > t:
                return True
        except OSError:
            pass
    return False


def _cached(key, ttl, fn, since=()):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < ttl and not _changed_since(since, hit[0]):
        return hit[1]
    fut = _refresh(key, fn)
    if hit:
        return hit[1]
    try:
        return fut.result(timeout=DEADLINE)
    except FuturesTimeout:
        return {"error": "資料還在讀（機器忙），稍後自動更新", "pending": True}
    except Exception as e:
        return {"error": str(e)}


# ---- 久的請求轉背景（12-18 #26）：外掛主機一個請求 60 秒沒回就被 Hermes 切掉（畫面看到英文「did not answer within 60s」），
# 但報告、改帳密、領 issue、開單…本來就可能超過一分鐘。所有不走快取的入口都一樣：45 秒內做完照常回；
# 沒做完回 {"later": 號碼}，背景繼續做，畫面（ui.js 的 laterCtx，只有那一處）每 3 秒拿號碼來 /later 問，做完拿到原本的結果。
LATER_AFTER = 45
_later = {}


async def _soon(fn, finish=None):
    """跑 fn（在執行緒）；LATER_AFTER 秒內做完回結果（有 finish 就交給它），沒做完回號碼牌。"""
    fut = _pool.submit(fn)
    try:
        r = await asyncio.wait_for(asyncio.shield(asyncio.wrap_future(fut)), LATER_AFTER)
    except asyncio.TimeoutError:
        tid = uuid.uuid4().hex
        for k in [k for k, v in list(_later.items()) if time.time() - v["t"] > 3600]:
            _later.pop(k, None)
        _later[tid] = {"t": time.time(), "fut": fut, "finish": finish}
        return {"later": tid}
    return await finish(r) if finish else r


async def _later_result(tid):
    j = _later.get(tid or "")
    if not j:
        return {"error": "找不到這次的處理（伺服器重開過？），請再按一次"}
    if not j["fut"].done():
        return {"later": tid}
    _later.pop(tid, None)
    try:
        r = j["fut"].result()
    except Exception as e:
        return {"error": f"處理失敗：{str(e)[:300]}"}
    return await j["finish"](r) if j["finish"] else r


def _forget(prefixes):
    for k in [k for k in _cache if any(k == p or k.startswith(p + ":") for p in prefixes)]:
        _cache.pop(k, None)


# ---- 給 node 的環境 ----
def _is_hermes_tools(d):
    low = (d or "").lower()
    return "hermes" in low and "tools" in low


def _qa_profile_env():
    """qa profile 自己的 .env（12-03：機密在 Hermes 網頁 Keys 頁選 qa 設）；Windows 不用（回 None）。跟 scripts/lib/hermes_paths.mjs 同一套。"""
    if os.name == "nt":
        return None
    home = Path(os.environ.get("HERMES_HOME") or Path.home() / ".hermes")
    prof = os.environ.get("QA_PROFILE") or "qa"
    return (home if home.parent.name == "profiles" and home.name == prof else home / "profiles" / prof) / ".env"


def _overlay_env_file(path, env):
    """KEY=VALUE 一行一個（# 註解、值可加引號、可有 export、空值略過），蓋掉 env 同名的；沒有檔不動。"""
    if path is None:
        return
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        return
    for line in text.splitlines():
        line = re.sub(r"^\s*export\s+", "", line.strip())
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = (x.strip() for x in line.split("=", 1))
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
            v = v[1:-1]
        if k and v:
            env[k] = v


def _clean_env():
    """PATH 拿掉 Hermes 自帶的 tools（從套件外執行一律存取被拒，11-25）；Linux 設台北時間。
    設定檔順序（後面蓋前面）：server.env（進 git）→ <qa>/.env（舊做法，相容）→ qa profile 的 .env（12-03 起機密放這，網頁上改的要贏）。
    也擋掉共用 Hermes 環境裡別人的同名值（例：日報的 NOTION_TOKEN）。Windows 只讀 <qa>/.env。"""
    env = dict(os.environ)
    env["PATH"] = os.pathsep.join(d for d in env.get("PATH", "").split(os.pathsep) if d and not _is_hermes_tools(d))
    if os.name != "nt":
        env.setdefault("TZ", "Asia/Taipei")
    for f in ([] if os.name == "nt" else [PROJECT / "server.env"]) + [PROJECT / ".env", _qa_profile_env()]:
        _overlay_env_file(f, env)
    return env


def _system_node():
    """專案的 node：跳過 Hermes 自帶的 tools\\node-26（better-sqlite3 是用專案的 Node 24 編的，11-13）。QA_NODE 可直接指定。"""
    import shutil
    if os.environ.get("QA_NODE"):
        return os.environ["QA_NODE"]
    for d in os.environ.get("PATH", "").split(os.pathsep):
        exe = None if _is_hermes_tools(d) else shutil.which("node", path=d)
        if exe:
            return exe
    return "node"


def _node(args, timeout=60, stdin=None):
    out = subprocess.run([_system_node(), *args], cwd=str(PROJECT), capture_output=True, timeout=timeout, env=_clean_env(), input=stdin,
                         creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    return out.returncode, (out.stdout or b"").decode("utf-8", "replace").strip(), (out.stderr or b"").decode("utf-8", "replace").strip()


def _node_json(args, timeout=60, stdin=None):
    code, out, err = _node(args, timeout, stdin)
    try:
        r = json.loads(out.splitlines()[-1]) if out else None
    except Exception:
        r = None
    if not isinstance(r, dict):
        return {"error": (err or out or f"結束碼 {code}")[-300:]}
    if r.get("ok") is False and not r.get("error"):
        r["error"] = "失敗"
    return r


# ---- 交付（D7）：本機＝在這台開視窗；網頁版（QA_OPEN_MODE=web，伺服器沒有螢幕）＝檔案 base64 傳回瀏覽器 ----
_MIME = {".zip": "application/zip", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webm": "video/webm", ".html": "text/html"}


def _web_mode():
    return (os.environ.get("QA_OPEN_MODE") or _clean_env().get("QA_OPEN_MODE") or "").strip().lower() == "web"


def _open_at(html, anchor):
    """開報告並跳到那一條：os.startfile 帶不了 #錨點 → 旁邊寫一頁只做跳轉的小檔，開它"""
    if anchor and re.fullmatch(r"t[a-z0-9]+", anchor):
        stub = html.parent / f"報告_{anchor}.html"
        stub.write_text(f'<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url={urllib.parse.quote(html.name)}#{anchor}">', encoding="utf-8")
        html = stub
    try:
        os.startfile(str(html.resolve()))
        return True
    except Exception:
        return False


def _file_name(f):
    """下載的檔名。Playwright 的 trace 每支都叫 trace.zip，下載幾個就分不出是哪一條 → 用它資料夾的名字（裡面有測試名）"""
    if f.name != "trace.zip":
        return f.name
    return re.sub(r"^specs-|-agents-trial$", "", f.parent.name) + ".zip"


def _download(files, view=False, cap=60 * 1024 * 1024):
    out, total = [], 0
    for f in map(Path, files):
        total += f.stat().st_size
        if total > cap:
            break
        out.append({"name": _file_name(f), "type": _MIME.get(f.suffix.lower(), "application/octet-stream"), "view": view, "b64": base64.b64encode(f.read_bytes()).decode("ascii")})
    return {"ok": True, "download": out} if out else {"error": f"檔案太大（超過 {cap // 1024 // 1024}MB），網頁版傳不了"}


async def _traces(traces, logname):
    if _web_mode():
        # 網頁版：trace 檔跟報告一樣經外掛 API 傳回瀏覽器下載，用 Trace 檢視器網頁開（檔案在瀏覽器裡讀、不上傳）。
        # 12-18 #22：以前在容器開 show-trace 佔 9323，再叫使用者 ssh 通道接過去——本機容器沒開 9323、提示又寫死 .112，打不開。
        # 不在 8119 底下架檢視器：它的檔案請求不帶 ?profile=qa（qa-map 只在 qa profile）、http 的 .112 也開不了（要 HTTPS 或 localhost）
        r = _download(traces)
        return {**r, "viewer": "https://trace.playwright.dev/"} if r.get("ok") else r
    # 本機版（桌面）：直接開視窗
    logf = PROJECT / "state" / "flows" / logname
    logf.parent.mkdir(parents=True, exist_ok=True)
    with open(logf, "w", encoding="utf-8") as lf:
        procs = [subprocess.Popen([_system_node(), str(PROJECT / "node_modules" / "playwright" / "cli.js"), "show-trace", t], cwd=str(PROJECT), env=_clean_env(),
                                  stdin=subprocess.DEVNULL, stdout=lf, stderr=lf, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)) for t in traces]
    await asyncio.sleep(6)
    alive = sum(1 for p in procs if p.poll() is None)
    if not alive:
        tail = logf.read_text(encoding="utf-8", errors="replace").strip()[-300:]
        return {"error": f"Trace Viewer 沒開起來（程式結束碼 {procs[0].returncode}）：{tail or '沒有輸出'}；記錄 {logf}"}
    return {"ok": True, "opened": alive}


async def _deliver(kind, r, p):
    if r.get("error"):
        return r
    if kind == "traces":
        return await _traces(r["traces"], f"{p.get('id') or 'x'}_trace.log")
    if kind == "report":
        if _web_mode():
            return {"folder": True, "bundle": r.get("bundle", ""), "anchor": r.get("anchor") or "", "passed": r.get("passed"), "failed": r.get("failed")}
        return {**r, "folder": True, "opened": _open_at(Path(r["html"]), r.get("anchor") or "")}
    if kind == "attach":
        if r.get("trace"):
            return await _traces([r["file"]], "round_attach_trace.log")
        if _web_mode():
            return _download([r["file"]], view=True)
        os.startfile(r["file"])
        return {"ok": True, "opened": 1}
    return r


# ---- 參數格式 ----
def _job_id(x):
    m = re.search(r"[0-9a-f]{32}", (x or "").replace("-", ""))
    return m.group(0) if m else None


def _txt(n):
    return lambda v: v if len(v) <= n and not re.search(r"[\x00-\x1f]", v) else None


JOB = _job_id
NUM = lambda v: v if v.isdigit() else None
NUMS = lambda v: v if re.fullmatch(r"\d+(,\d+){0,19}", v) else None
LOOK = r"(\d+|/\w+/#/[\w/-]+)"  # 更版頁的一張卡：issue 號碼或頁面網址
LOOK1 = lambda v: v if len(v) <= 200 and re.fullmatch(LOOK, v) else None
LOOKS = lambda v: v if len(v) <= 4000 and re.fullmatch(LOOK + "(," + LOOK + "){0,59}", v) else None
TXT = _txt(200)
_IMG = re.compile(r"^[\w-]+\.(png|jpe?g)$")
IMGS = lambda v: v if len(v) <= 200 and all(_IMG.match(x) for x in v.split("|") if x) else None
EDIT = lambda v: v if len(v) <= 300 and re.fullmatch(r"tests/[^\x00-\x1f]+\.spec\.ts", v) and ".." not in v else None
ONE = lambda *ok: (lambda v: v if v in ok else None)

JOBS_VIEWS = ("jobs-progress", "recent-jobs")
TODO_DONE = ("todo", "dashboard", *JOBS_VIEWS)
O = "scripts/office/office.mjs"
F = "scripts/flow/"
L = "scripts/release/looks.mjs"
MODEL = lambda v: v if re.fullmatch(r"(claude|hermes):\w[\w.:@/+\[\]-]{0,150}", v) else None  # ai_models.mjs 的代號

# 名稱 → 設定。args 裡 "{x}" 換成參數 x；(樣板, x)＝有給 x 才加。params：名稱 → (檢查, 必填[, 這個參數錯時的訊息])。
# mode：json（預設）｜text（印文字的腳本，回 ok／message）｜poll（start=1 背景跑，回 running／result）｜job（背景跑，回 id）
ROUTES = {
    "hermes-update": dict(args=[F + "hermes_update.mjs"], ttl=8, timeout=20),
    "catalog": dict(args=[O, "catalog"], ttl=3),  # 3 秒：選單在背景更新，讀完畫面馬上重抓；留太久會拿到換環境前的清單（12-24）
    "nav-status": dict(args=[O, "nav-status"], ttl=2),
    "nav-refresh": dict(args=[O, "nav-refresh"], forget=("nav-status",), timeout=20),
    "flow-board": dict(args=[F + "office_view.mjs", "board"], ttl=5),
    "jobs-progress": dict(args=[F + "office_view.mjs", "jobs"], ttl=4),
    "dashboard": dict(args=[F + "office_panels.mjs", "dashboard"], ttl=20, timeout=120),
    "recent-jobs": dict(args=[O, "recent-jobs"], ttl=3),
    # since：從這些 state 檔算出來的，檔一改就重抓、不等 TTL（看板快照、Issue 重測結果，12-31）
    "todo": dict(args=["scripts/jobs/todo_actions.mjs", "list"], ttl=30, timeout=90, since=("issue_watch.json", "issue_retest.json")),
    "round": dict(args=["scripts/office/dashboard_data.mjs", "round", ("--id={id}", "id")], params={"id": (TXT, False)}, ttl=10, timeout=90),
    "env-status": dict(args=["scripts/jobs/env_lock.mjs", "status", "--json"], ttl=10, timeout=20),
    "env-clear": dict(args=["scripts/jobs/env_lock.mjs", "clear-stale"], forget=("env-status",), timeout=30),
    "ready": dict(args=[O, "ready", ("--modules={modules}", "modules")], params={"modules": (_txt(400), False)}, timeout=120),
    "env-target": dict(args=[O, "env-target", ("--url={url}", "url")], params={"url": (_txt(300), False)}, forget=("catalog", "nav-status"), timeout=120),
    "env-cred": dict(args=[O, "env-cred", ("--user={user}", "user"), ("--password={password}", "password")],
                     params={"user": (TXT, False), "password": (TXT, False)}, err="帳密不能有換行", forget=("catalog", "nav-status"), timeout=150),
    "ai-models": dict(args=[F + "ai_models.mjs"], ttl=600, timeout=100),
    "ai-uses": dict(args=[F + "ai_models.mjs", "--uses", ("--use={use}", "use"), ("--model={model}", "model")], params={"use": (ONE("look", "fix", "watch", "write", "chat", "doc", "retest"), False), "model": (MODEL, False)}, err="AI 工作或模型不對", timeout=30),
    "flow-again": dict(args=[F + "start.mjs", "--job={id}", "--show-again"], params={"id": (JOB, True)}, err="工單 id 不對", timeout=20),
    "flow-rerun": dict(args=[F + "start.mjs", "--job={id}", "--fresh"], params={"id": (JOB, True)}, err="工單 id 不對", mode="text", forget=JOBS_VIEWS),
    # 重跑帶一段話給 AI：探索（12-29，可選模型）、寫測試／補重現測試（12-31，模型照設定頁）；hint 空的＝拿掉上次的
    "flow-rerun-again": dict(args=[F + "start.mjs", "--job={id}", "--fresh", "--hint={hint}", ("--model={model}", "model")],
                             params={"id": (JOB, True), "hint": (_txt(1000), False), "model": (MODEL, False)}, err="補充的話最多 1000 字", mode="text", forget=JOBS_VIEWS),
    "flow-stop": dict(args=[F + "start.mjs", "--job={id}", "--stop"], params={"id": (JOB, True)}, err="工單 id 不對", mode="text", forget=JOBS_VIEWS),
    "flow-items": dict(args=[F + "fail_items.mjs", "--job={id}"], params={"id": (JOB, True)}, err="工單 id 不對", ttl=15),
    "flow-analyze": dict(args=[F + "analyze_fail.mjs", "--job={id}", "--n={n}"], params={"id": (JOB, True), "n": (NUM, True)}, err="參數不對",
                         mode="poll", timeout=1200, forget=("flow-items", *JOBS_VIEWS)),
    "flow-decide-options": dict(args=[F + "decide_fail.mjs", "--job={id}", "--n={n}", "--options"], params={"id": (JOB, True), "n": (NUM, True)}, err="參數不對", timeout=90),
    "flow-decide": dict(args=[F + "decide_fail.mjs", "--job={id}", "--n={n}", "--do={do}", ("--also={also}", "also"), ("--title={title}", "title"), ("--type={type}", "type"), ("--bug={bug}", "bug"), ("--note={note}", "note"), ("--side={side}", "side")],
                        params={"id": (JOB, True), "n": (NUM, True), "do": (ONE("bug", "same", "no", "later", "ai"), True), "also": (NUMS, False), "title": (TXT, False), "type": (TXT, False), "bug": (JOB, False), "note": (TXT, False), "side": (ONE("前端", "後端"), False)},
                        err="內容不對（標題、原因最多 200 字，不能換行）", forget=("flow-items", *TODO_DONE), timeout=300),
    "flow-shot": dict(args=[F + "fail_shot.mjs", "--job={id}", "--n={n}"], params={"id": (JOB, True), "n": (NUM, True)}, err="參數不對", ttl=300, timeout=30),
    "flow-report": dict(args=[F + "report_target.mjs", "report", "--job={id}", ("--n={n}", "n")], params={"id": (JOB, True), "n": (NUM, False)},
                        err="工單 id 不對", web_args=["--bundle"], deliver="report", timeout=600),
    "flow-trace": dict(args=[F + "report_target.mjs", "traces", "--job={id}", ("--n={n}", "n")], params={"id": (JOB, True), "n": (NUM, False)},
                       err="工單 id 不對", deliver="traces", timeout=120),
    "flow-log": dict(args=[O, "flow-log", "--id={id}"], params={"id": (JOB, True)}, err="工單 id 不對", timeout=30),
    "round-attach": dict(args=[F + "report_target.mjs", "attach", "--p={p}"], params={"p": (TXT, True)}, err="路徑不對", deliver="attach", timeout=30),
    "todo-bug-detail": dict(args=[O, "bug-detail", "--id={id}"], params={"id": (JOB, True)}, err="缺陷 id 不對", ttl=60),
    "bug-trace": dict(args=[O, "bug-traces", "--id={id}"], params={"id": (JOB, True)}, err="缺陷 id 不對", deliver="traces", timeout=320),
    # 更版頁（12-29）：版本表、issue 的 AI 結果
    "release-scope": dict(args=["scripts/release/scope.mjs", "--json"], ttl=60, timeout=60, since=("issue_watch.json",)),
    "release-tested": dict(args=["scripts/release/scope.mjs", "--tested"], forget=("release-scope",), timeout=60),
    "issue-looks": dict(args=[L, "list"], ttl=3, timeout=20),
    "issue-look-shots": dict(args=[L, "shots", "--t={t}"], params={"t": (LOOK1, True)}, err="issue 或頁面不對", timeout=20),
    "issue-look": dict(args=[L, "start", "--t={t}"], params={"t": (LOOKS, True)}, err="issue 或頁面不對", forget=("issue-looks",), timeout=20),
    "issue-look-confirm": dict(args=[L, "confirm", "--t={t}", "--ok={ok}"], params={"t": (LOOK1, True), "ok": (ONE("yes", "no"), True)}, err="參數不對", forget=("issue-looks",), timeout=20),
    "issue-link": dict(args=[O, "issue-link", "--n={n}", "--bug={bug}"], params={"n": (NUM, True), "bug": (JOB, True)}, err="issue 或缺陷不對", forget=("todo",), timeout=240),
    "issue-adopt": dict(args=[O, "issue-adopt", "--n={n}"], params={"n": (NUM, True)}, err="issue 號碼不對", forget=("todo",), timeout=240),
    "todo-answer": dict(args=["scripts/jobs/todo_actions.mjs", "answer", "--id={id}", "--choice={choice}", ("--note={note}", "note")],
                        params={"id": (lambda v: v if re.fullmatch(r"QC-\d+", v) else None, True), "choice": (TXT, True), "note": (_txt(1500), False)},
                        err="問題編號或答案不對", forget=TODO_DONE, timeout=150),
    "todo-close": dict(args=["scripts/jobs/question_card.mjs", "close", "--id={id}"], params={"id": (lambda v: v if re.fullmatch(r"QC-\d+(,QC-\d+){0,99}", v) else None, True)},
                       err="問題編號不對", mode="text", forget=TODO_DONE, timeout=150),
    "todo-bug": dict(args=["scripts/jobs/todo_actions.mjs", "check-bug", "--id={id}", "--to={to}", ("--side={side}", "side")], params={"id": (JOB, True), "to": (TXT, True), "side": (ONE("前端", "後端"), False)},
                     err="缺陷 id 不對", forget=TODO_DONE, timeout=150),
    # 後端缺陷送共用表（12-30 使用者：跟發 issue 一樣人確定才送）：draft 看草稿、send 才真的送
    "backend-draft": dict(args=["scripts/notion/backend_send.mjs", "draft", "--id={id}"], params={"id": (JOB, True)}, err="缺陷 id 不對", ttl=60, timeout=120),
    "backend-send": dict(args=["scripts/notion/backend_send.mjs", "send", "--id={id}"], params={"id": (JOB, True)}, err="缺陷 id 不對", forget=TODO_DONE, timeout=240),
    "todo-job": dict(args=["scripts/jobs/todo_actions.mjs", "job", "--id={id}", "--do={do}"], params={"id": (JOB, True), "do": (ONE("retry", "chief", "drop"), True)},
                     err="工單 id 或動作不對", forget=TODO_DONE, timeout=150),
    "bg": dict(args=[O, "{key}"], params={"key": (ONE("health"), True)}, err="不認得的檢查", mode="poll", timeout=150),
    "write-image": dict(args=[O, "write-image"], stdin=True, timeout=30),
    "write-chat": dict(args=[F + "write_chat.mjs", "--module={module}", "--pages={pages}", "--file={h}", ("--edit={edit}", "edit"), ("--imgs={imgs}", "imgs"), ("--job={job}", "job")],
                       params={"module": (TXT, False), "pages": (_txt(600), False), "h": (_txt(12000), True), "edit": (EDIT, False), "imgs": (IMGS, False),
                               "job": (lambda v: v if re.fullmatch(r"[0-9a-f]{32}", v) else None, False, "工單 id 不對")},
                       check=lambda p: p.get("module") or p.get("job"), err="模組或對話內容不對", file="h", mode="job", timeout=300),
}


def _parse(spec, q):
    """回 (參數 dict, 錯誤)。只收 params 列的名字，其他丟掉。"""
    p = {}
    for k, (chk, need, *own) in (spec.get("params") or {}).items():
        v = (q.get(k) or "").strip() if k != "h" else q.get(k) or ""
        if not v:
            if need:
                return None, spec.get("err", "參數不對")
            continue
        ok = chk(v)
        if ok is None:
            return None, own[0] if own else spec.get("err", "參數不對")
        p[k] = ok
    if spec.get("check") and not spec["check"](p):
        return None, spec.get("err", "參數不對")
    return p, None


def _argv(spec, p):
    out = []
    for a in spec["args"] + (spec.get("web_args", []) if _web_mode() else []):
        tpl, need = (a if isinstance(a, tuple) else (a, None))
        if need and need not in p:
            continue
        out.append(re.sub(r"\{(\w+)\}", lambda m: p.get(m.group(1), ""), tpl))
    return out


def _call(spec, p, body=None):
    """跑一次 node：file 參數先寫暫存檔、stdin 帶 POST 內容；text 模式回 ok／message。"""
    tmp = None
    try:
        if spec.get("file"):
            fd, tmp = tempfile.mkstemp(suffix=".json", prefix="qa-map-")
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(p[spec["file"]])
            p = {**p, spec["file"]: tmp}
        stdin = json.dumps(body or {}).encode("utf-8") if spec.get("stdin") else None
        if spec.get("mode") == "text":
            code, out, err = _node(_argv(spec, p), spec.get("timeout", 60), stdin)
            return {"ok": code == 0, "message": out or err}
        return _node_json(_argv(spec, p), spec.get("timeout", 60), stdin)
    finally:
        if tmp:
            try: os.remove(tmp)
            except OSError: pass
        _forget(spec.get("forget", ()))


def _job_open(q):
    # 參數檢查在 scripts/flow/open_job.mjs 的 parseArgs（12-01）：這裡原樣轉送，只擋明顯不是參數的東西
    items = list(q.multi_items())
    if len(items) > 30 or any(not re.fullmatch(r"[a-z]{1,20}", k) or len(v) > 2000 or "\x00" in v for k, v in items):
        return {"error": "參數不對"}
    try:
        return _node_json([F + "open_job.mjs", *(f"--{k}={v}" for k, v in items if v != "")], 150)
    finally:
        _forget(JOBS_VIEWS)


def _flows_dir(env):
    """固定流程的資料夾，跟 scripts/lib/paths（flowDir）同一套規則：FLOW_STATE_DIR → QA_STATE_DIR/flows → <QA>/state/flows"""
    if env.get("FLOW_STATE_DIR"):
        return Path(env["FLOW_STATE_DIR"])
    return Path(env.get("QA_STATE_DIR") or PROJECT / "state") / "flows"


@router.get("/live-frame")
async def live_frame(request: Request):
    """即時畫面（12-08 使用者：伺服器沒有螢幕也要看測試在點什麼）：回這張工單最新一幀 jpg，畫面每 0.25 秒來拿一次。
    測試端（scripts/lib/live_view.cjs）把畫面寫成 state/flows/<工單>_live.jpg；這裡順便摸 <檔>.watch 告訴它有人在看（5 秒沒摸就停錄）。
    since＝上次拿到的那張（X-Frame-At）：沒換就回 204，不重送。
    不用串流（MJPEG）：qa 不是 gateway 的主 profile，外掛跑在獨立的外掛主程序，一問一答、整包回傳，串流送不出去（Hermes PLG-3）。
    要放在 /{name} 前面，不然被它接走"""
    q = request.query_params
    job = _job_id(q.get("job"))
    if not job:
        return {"error": "工單 id 不對"}
    frame = _flows_dir(_clean_env()) / f"{job}_live.jpg"
    try:
        frame.with_name(frame.name + ".watch").touch()
    except OSError:
        pass  # 流程資料夾還沒建：測試還沒開始
    try:
        at = str(frame.stat().st_mtime_ns)
        if at == q.get("since"):
            return Response(status_code=204)
        data = frame.read_bytes()
    except OSError:
        return Response(status_code=204)  # 還沒有畫面
    return Response(content=data, media_type="image/jpeg", headers={"X-Frame-At": at, "Cache-Control": "no-store"})


_pulse_last = {"v": None}


def _kanban_db():
    """qa 看板的 sqlite（kanban 在 Hermes 根目錄底下，不在 profile 裡）。"""
    home = Path(os.environ.get("HERMES_HOME") or Path.home() / ".hermes")
    root = home.parent.parent if home.parent.name == "profiles" else home
    return root / "kanban" / "boards" / (os.environ.get("QA_KANBAN_BOARD") or "qa") / "kanban.db"


def _drop_office_file_cache():
    """辦公室腳本自己還有一層檔案快取（office_view.mjs 的 cached()：Notion 處理中 30 秒、看板卡片 20 秒、最近工單 30 秒）。
    只清上面的 TTL 快取沒用：畫面重抓時腳本照樣回 20～30 秒內的舊檔。看板一動就連這三份一起刪，下一次問才會真的重算。
    位置跟 scripts/lib/paths 的 cache() 同一套規則：QA_CACHE_DIR → QA_STATE_DIR/cache → <QA>/state/cache"""
    d = Path(os.environ.get("QA_CACHE_DIR") or Path(os.environ.get("QA_STATE_DIR") or PROJECT / "state") / "cache")
    for name in ("notion_running", "kanban", "recent_jobs"):
        (d / f"office_view_{name}.json").unlink(missing_ok=True)


@router.get("/pulse")
async def pulse():
    """看板脈搏（12-09）：回 kanban 事件表最大 id，畫面每 1.5 秒問一次，數字變了＝有工單狀態動了 → 畫面立刻重抓。
    不開子程序、唯讀、約 3ms；數字一變就清掉伺服器端 TTL 快取，不然畫面重抓還是拿到舊的。
    同樣不能串流（見 /live-frame），所以用輕量輪詢；原本的輪詢照舊當保底。要放在 /{name} 前面"""
    import sqlite3
    try:
        con = sqlite3.connect(f"file:{_kanban_db()}?mode=ro", uri=True, timeout=0.3)
        try:
            v = con.execute("SELECT COALESCE(MAX(id), 0) FROM task_events").fetchone()[0]
        finally:
            con.close()
    except Exception:
        return {"v": None}  # 讀不到就當沒脈搏，畫面照原本的輪詢走
    if v != _pulse_last["v"]:
        first = _pulse_last["v"] is None
        _pulse_last["v"] = v
        _forget(("flow-board", "jobs-progress", "recent-jobs"))
        if not first:  # 剛啟動第一次問只是記下數字，不是有東西變了
            _drop_office_file_cache()
    return {"v": v}


@router.api_route("/{name}", methods=["GET", "POST"])
async def run(name: str, request: Request):
    q = request.query_params
    if name == "job-open":
        return await _soon(lambda: _job_open(q))
    if name == "later":
        return await _later_result(q.get("id"))
    if name == "write-chat-result":  # 寫測試對話（AI 一輪 40～70 秒，桌面版 60 秒就 504）背景跑，畫面每 3 秒來拿
        j = _jobs.get(q.get("id") or "")
        if not j: return {"error": "找不到這次對話（gateway 重啟過？請重送）"}
        return _jobs.pop(q.get("id"))["done"] if "done" in j else {"pending": True}
    spec = ROUTES.get(name)
    if not spec:
        return {"error": f"不認得的入口：{name}"}
    p, err = _parse(spec, q)
    if err:
        return {"error": err}
    body = (await request.json()) if spec.get("stdin") and request.method == "POST" else None
    key = name + ":" + json.dumps(p, sort_keys=True, ensure_ascii=False)
    mode = spec.get("mode", "json")
    if mode == "poll":  # start=1 開始（同一個已在跑不重開）；回上次跑完的結果
        if q.get("start") == "1" and key not in _inflight:
            _cache.pop(key, None)
            _refresh(key, lambda: _call(spec, p))
        hit = _cache.get(key)
        return {"running": key in _inflight, "result": hit[1] if hit else None}
    if mode == "job":
        cid = uuid.uuid4().hex
        _jobs[cid] = {"t": time.time()}
        def bg():
            try: r = _call(spec, p)
            except Exception as e: r = {"error": str(e)[:300]}
            _jobs[cid] = {"t": time.time(), "done": r}
        threading.Thread(target=bg, daemon=True).start()
        for k in [k for k, v in list(_jobs.items()) if time.time() - v["t"] > 1800]: _jobs.pop(k, None)
        return {"id": cid}
    if spec.get("ttl"):
        r = await asyncio.to_thread(lambda: _cached(key, spec["ttl"], lambda: _call(spec, p), spec.get("since", ())))
        return await _deliver(spec["deliver"], r, p) if spec.get("deliver") else r
    return await _soon(lambda: _call(spec, p, body), (lambda r: _deliver(spec["deliver"], r, p)) if spec.get("deliver") else None)
