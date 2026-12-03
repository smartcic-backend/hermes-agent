# 問題地圖／儀表板／辦公室（試作）的後端。
# 測試結果、Notion：scripts/dashboard_data.mjs（11-27 起；以前轉問 5180 平台服務，已拿掉）。
#   輪次讀 repo 的 results/rounds/*.json（scripts/round_summary.mjs 產、進 GitHub），不讀本機 reports/；trace／截圖本機有才開得到。
# 看板卡片讀 `hermes kanban list --json`。
import asyncio
import base64
import json
import os
import subprocess
import threading
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FuturesTimeout
from pathlib import Path

from fastapi import APIRouter, Request

router = APIRouter()

# 跟 scripts/hermes_paths.mjs 同一套（D8，12-01）：HERMES_HOME／HERMES_BIN → Windows 的 %LOCALAPPDATA%\hermes → Linux 的 ~/.hermes、PATH 上的 hermes
HERMES_ROOT = Path(os.environ.get("HERMES_HOME") or (Path(os.environ["LOCALAPPDATA"]) / "hermes" if os.name == "nt" and os.environ.get("LOCALAPPDATA") else Path.home() / ".hermes"))

_cache: dict = {}
_inflight: dict = {}
_lock = threading.Lock()
# 外層（辦公室、儀表板）會在池裡等內層（看板、平台），池要比同時會用到的 key 數量大，不然會互卡
_pool = ThreadPoolExecutor(max_workers=16, thread_name_prefix="qa-map")
# Hermes 等外掛最多 60 秒，超過整個回 504、畫面就停在舊的（11-11 機器記憶體剩 0.7 GB 時一直撞到）。
# 所以：有舊資料先回舊的、背景更新；沒舊資料最多等 DEADLINE 秒；同一份資料同時只讀一次（不重複開 hermes／node 子程序）。
DEADLINE = 3  # 11-12 傍晚：外掛主機一次只處理一個請求，每支等 20 秒、6 支輪詢一排隊就超過 60 秒 → 全部 504（連 /pets 也是）。改成最多等 3 秒，沒好就先回「還在讀」、背景繼續讀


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
            fut = _pool.submit(run)
            _inflight[key] = fut
    return fut


def _cached(key, ttl, fn):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < ttl:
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


def _data(cmd, *args, timeout=90):
    """儀表板資料（11-27 拿掉 5180 平台服務）：scripts/dashboard_data.mjs，輪次讀 repo 的 results/rounds/。"""
    r = _node_json(["scripts/dashboard_data.mjs", cmd, *args], timeout)
    return r if isinstance(r, dict) else {"error": "dashboard_data.mjs 沒回東西"}


import threading


def _read_json(f):
    try:
        return json.loads(f.read_text(encoding="utf-8"))
    except Exception:
        return {}


_ANSI = __import__("re").compile(r"\x1b\[[0-9;]*[A-Za-z]")


def _try(b, enc):
    try:
        return b.decode(enc)
    except UnicodeDecodeError:
        return None


def _tail(f, n=8192):
    with open(f, "rb") as fh:
        fh.seek(0, 2)
        size = fh.tell()
        fh.seek(max(0, size - n))
        b = fh.read()
    # PowerShell 子程序的輸出是 cp950（Big5）、node 是 UTF-8、有的是 UTF-16：先試嚴格 UTF-8（從中間切進來可能切到半個字，去頭 1～3 byte 再試），不行就 cp950
    if b[:2] == b"\xff\xfe" or (len(b) > 3 and b[1:2] == b"\x00"):
        t = b.decode("utf-16-le", "replace")
    else:
        t = next((x for x in (_try(b[k:], "utf-8") for k in range(0, 4)) if x is not None), None)
        if t is None:
            # 同一檔混兩種編碼（11-17：run_round 的 cp950 ＋ node 子程序的 UTF-8）：一行一行判斷
            t = "\n".join(_try(x, "utf-8") or _try(x, "cp950") or x.decode("cp950", "replace") for x in b.split(b"\n"))
    return [_ANSI.sub("", x).rstrip() for x in t.replace("\r", "\n").replace("﻿", "").splitlines() if x.strip()]


def _flow_logs(job_id):
    """這張工單的輸出檔，新的在前：工作資料夾（<id>_work/*.log，跑一輪、探索的真正輸出）＋流程摘要 <id>.log。"""
    base = PROJECT / "state" / "flows"
    work = base / f"{job_id}_work"
    files = sorted(work.rglob("*.log"), key=lambda f: f.stat().st_mtime, reverse=True) if work.is_dir() else []
    # <id>_run.log＝寫測試 check 步驟跑 Playwright 的輸出（11-26 使用者：跑測試時辦公室 log 空白，因為沒讀這支）；跟流程摘要比誰新
    extra = sorted([f for f in (base / f"{job_id}_run.log", base / f"{job_id}.log") if f.exists()], key=lambda f: f.stat().st_mtime, reverse=True)
    return files + extra


import re
# 從 log 找 run_round 報告資料夾的規則在 scripts/flow/report_target.mjs、office_view.mjs（12-01 搬過去）


# ---- 最近工單（儀表板）：Notion 工單最新幾張的結果，取代舊的「這一輪」----
def _recent_jobs():
    import re
    try:
        out = subprocess.run([_system_node(), "scripts/job.mjs", "list", "--status=all", "--json"], cwd=str(PROJECT),
                             capture_output=True, timeout=40, env=_clean_env(), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        jobs = json.loads(out.stdout.decode("utf-8") or "[]")
    except Exception as e:
        return {"error": f"讀不到工單：{e}"}
    rows = []
    for j in jobs:
        res = j.get("結果") or ""
        ok = sum(int(x) for x in re.findall(r"通過 (\d+)", res))
        bad = sum(int(x) for x in re.findall(r"失敗 (\d+)", res))
        mods = j.get("模組") or []
        rows.append({"id": j.get("id"), "flow": "固定流程" in (j.get("進度") or ""),
                     "title": j.get("工單"), "url": j.get("url"), "status": j.get("狀態"), "kind": j.get("要做什麼"),
                     "module": "、".join(mods) if isinstance(mods, list) else str(mods), "pass": ok, "fail": bad,
                     "result": res.splitlines()[0][:160] if res else "",
                     "created": j.get("建立") or "", "updated": j.get("更新") or "",
                     # 展開看完整結果（11-18：最近結果與輪次卡合併，跑一輪的失敗處理、報告路徑在後面幾行）
                     "detail": res if res and len(res.splitlines()) > 1 or len(res) > 160 else ""})
    return {"waiting": [r for r in rows if r["status"] == "等人決定"], "recent": rows[:40]}  # 40：工單區可再分模組／類型（11-18），10 張分下去太少


# ---- 固定流程的按鈕（D38，11-13 使用者：開重測工單／重跑／停掉／看報告）：全交給 scripts/flow/start.mjs、job.mjs ----
import re as _re
FLOW_MODULES = ["資產管理", "IPAM固網管理", "IPAM行動網路管理"]


def _is_hermes_tools(d):
    low = (d or "").lower()
    return "hermes" in low and "tools" in low


def _clean_env():
    """給專案腳本的環境：PATH 拿掉 Hermes 自帶的 tools（gh／git／npm／node…）。
    11-25：gateway 怎麼被帶起來，PATH 就不一樣——有時排在最前面的是桌面版套件 WindowsApps\\NousResearchInc.HermesAgent…\\tools，
    那裡的 exe 從套件外執行一律「存取被拒」（Trace 14:08 開得起來、16:25 gateway 重開後 npx／gh 全 EPERM）。
    從源頭拿掉，腳本再叫的 git／npx／gh 都用系統裝的，不再看 gateway 起法碰運氣。只給專案的 node 腳本用；hermes 自己的指令不動。"""
    env = dict(os.environ)
    env["PATH"] = os.pathsep.join(d for d in env.get("PATH", "").split(os.pathsep) if d and not _is_hermes_tools(d))
    # 12-02：容器預設 UTC，QA 的報告日期、「今天」都要台北時間；只設給 QA 的子程序，不動整個 Hermes 的時區。
    # Windows 不設：本機本來就是台北時間，而 Windows 的 Python 看不懂 Asia/Taipei 這種寫法
    if os.name != "nt":
        env.setdefault("TZ", "Asia/Taipei")
    # 12-02：伺服器上先讀 server.env（進 git 的設定），再讀 .env（機密，不進 git）；同名的後面蓋前面。
    # 也順便擋掉共用 Hermes 環境裡別人的同名值（例：日報用 hermes config set 寫的 NOTION_TOKEN 會傳到這裡開的 QA 腳本，
    # QA 腳本讀 .env 不覆蓋已有的值 → 會拿到別人的 token）。Windows 本機不讀 server.env。
    for name in ([] if os.name == "nt" else ["server.env"]) + [".env"]:
        _overlay_env_file(PROJECT / name, env)
    return env


def _overlay_env_file(path, env):
    """KEY=VALUE 一行一個（# 開頭是註解、值可加引號、空值略過），寫進 env 蓋掉同名的；沒有檔就不動。"""
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        return
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k, v = k.strip(), v.strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
            v = v[1:-1]
        if k and v:
            env[k] = v


def _system_node():
    """專案的 node：跳過 Hermes 自帶的 tools\node-26（外掛程式的 PATH 會先找到它；better-sqlite3 是用專案的 Node 24 編的，
    用 Node 26 啟動 run_job 會 ERR_DLOPEN_FAILED，11-13 按鈕開單實測）。QA_NODE 可直接指定。"""
    import shutil
    if os.environ.get("QA_NODE"):
        return os.environ["QA_NODE"]
    for d in os.environ.get("PATH", "").split(os.pathsep):
        if _is_hermes_tools(d):
            continue
        exe = shutil.which("node", path=d)
        if exe:
            return exe
    return "node"


def _node(args, timeout=60):
    out = subprocess.run([_system_node(), *args], cwd=str(PROJECT), capture_output=True, timeout=timeout, env=_clean_env(),
                         creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    return out.returncode, (out.stdout or b"").decode("utf-8", "replace").strip(), (out.stderr or b"").decode("utf-8", "replace").strip()


def _job_id(x):
    m = _re.search(r"[0-9a-f]{32}", (x or "").replace("-", ""))
    return m.group(0) if m else None


def _forget_jobs():
    for k in ("jobs-progress", "recent-jobs"):
        _cache.pop(k, None)


def _flow_open(module, feature):
    feature = (feature or "").strip()
    if module not in FLOW_MODULES or not feature or _re.search(r"[\"'`$\\]", feature) or len(feature) > 40:
        return {"error": "模組要從清單選、功能要填（例：網段），不能有引號"}
    title = f"重測{'IPAM' if module.startswith('IPAM') else module}的{feature}"
    code, out, err = _node(["scripts/job.mjs", "open", f"--title={title}", "--kind=其他", f"--module={module}", "--by=辦公室按鈕", "--source=人工點測試", "--json"])
    try:
        jid = json.loads(out).get("id") if not code else None  # 格式見 scripts/job_schema.mjs；不從文字抓 id
    except Exception:
        jid = None
    if code or not jid:
        return {"error": f"開工單失敗：{(err or out)[:200]}"}
    code, out, err = _node(["scripts/flow/start.mjs", f"--job={jid}"])
    _forget_jobs()
    return {"ok": code == 0, "id": jid, "title": title, "message": out or err}


@router.get("/flow-open")
async def flow_open(module: str = "", feature: str = ""):
    return await asyncio.to_thread(_flow_open, module, feature)


def _flow_do(jid, flag):
    jid = _job_id(jid)
    if not jid:
        return {"error": "工單 id 不對"}
    code, out, err = _node(["scripts/flow/start.mjs", f"--job={jid}", *([flag] if flag else [])])
    _forget_jobs()
    return {"ok": code == 0, "message": out or err}


@router.get("/flow-rerun")
async def flow_rerun(id: str = ""):
    return await asyncio.to_thread(_flow_do, id, "--fresh")


@router.get("/flow-stop")
async def flow_stop(id: str = ""):
    return await asyncio.to_thread(_flow_do, id, "--stop")


def _open_html(p):
    """桌面版 ctx.os.openExternal 碰到 file:// 會開資料夾選取檔案（11-18 使用者截圖），所以由這裡直接叫預設瀏覽器開。"""
    try:
        os.startfile(str(p.resolve()))
        return True
    except Exception:
        return False


def _open_at(html, anchor):
    """開報告並跳到那一條：os.startfile 帶不了 #錨點 → 旁邊寫一頁只做跳轉的小檔，開它"""
    if not anchor or not _re.fullmatch(r"t[a-z0-9]+", anchor):
        return _open_html(html)
    stub = html.parent / f"報告_{anchor}.html"
    stub.write_text(f'<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url={urllib.parse.quote(html.name)}#{anchor}">', encoding="utf-8")
    return _open_html(stub)


@router.get("/flow-report")
async def flow_report(id: str = "", n: str = ""):
    # 要開哪個檔在 scripts/flow/report_target.mjs（D7，12-01 從這裡搬過去）；這裡只交付：本機開／網頁版回整頁給瀏覽器
    jid = _job_id(id)
    if not jid:
        return {"error": "工單 id 不對"}
    web = _web_mode()
    r = await asyncio.to_thread(_node_json, ["scripts/flow/report_target.mjs", "report", f"--job={jid}", *([f"--n={n}"] if n.isdigit() else []), *(["--bundle"] if web else [])], 600)
    if r.get("error"):
        return r
    if web:
        return {"folder": True, "bundle": r.get("bundle", ""), "anchor": r.get("anchor") or "", "passed": r.get("passed"), "failed": r.get("failed")}
    return {**r, "folder": True, "opened": _open_at(Path(r["html"]), r.get("anchor") or "")}


# ---- 每條失敗（11-26 使用者：以那一項為單位——只開它的 trace、報告跳到它、AI 只分析它）：scripts/flow/fail_items.mjs、analyze_fail.mjs ----
def _items(jid):
    return _node_json(["scripts/flow/fail_items.mjs", f"--job={jid}"], 60)


@router.get("/flow-items")
async def flow_items(id: str = ""):
    jid = _job_id(id)
    if not jid:
        return {"error": "工單 id 不對"}
    return await asyncio.to_thread(lambda: _cached(f"items:{jid}", 15, lambda: _items(jid)))


def _item(jid, n):
    r = _items(jid)
    it = next((x for x in r.get("items") or [] if str(x.get("n")) == str(n)), None)
    return it, r.get("error")


@router.get("/flow-analyze")
async def flow_analyze(id: str = "", n: str = "", start: str = ""):
    """AI 分析一條（背景跑，約 1～5 分鐘：讀 trace 重點＋問一次 AI）。start=1 開始（同一條已在跑不重開）；回 { running, result }。"""
    jid = _job_id(id)
    if not jid or not n.isdigit():
        return {"error": "參數不對"}
    key = f"analyze:{jid}:{n}"
    if start == "1" and key not in _inflight:
        def go():
            r = _node_json(["scripts/flow/analyze_fail.mjs", f"--job={jid}", f"--n={n}"], 1200)
            for k in (f"items:{jid}", "recent-jobs", "jobs-progress"):
                _cache.pop(k, None)
            return r
        _cache.pop(key, None)
        _refresh(key, go)
    hit = _cache.get(key)
    return {"running": key in _inflight, "result": hit[1] if hit else None}


@router.get("/flow-trace")
async def flow_trace(id: str = "", n: str = ""):
    """失敗的測試開 Trace Viewer（11-18）。帶 n＝只開那一條（11-26）；不帶＝每支失敗一個，最多 5 個。找檔在 report_target.mjs（D7）"""
    jid = _job_id(id)
    if not jid:
        return {"error": "工單 id 不對"}
    r = await asyncio.to_thread(_node_json, ["scripts/flow/report_target.mjs", "traces", f"--job={jid}", *([f"--n={n}"] if n.isdigit() else [])], 120)
    if r.get("error"):
        return r
    return await _deliver_traces(r["traces"], f"{jid}_trace.log")


# 「這輪的問題」展開後的 trace／截圖（11-27）：results/rounds 只記相對 reports/ 的路徑，檔案在跑那輪的本機才有。
# 只開 reports/ 底下的檔（擋 ..），trace.zip 開 Trace Viewer、其他（截圖）交給系統預設程式
@router.get("/round-attach")
async def round_attach(p: str = ""):
    # 「這輪的問題」展開後的 trace／截圖（11-27）：只給 reports/ 底下的檔（檢查在 report_target.mjs attach，擋 ..）
    if not _arg_ok(p):
        return {"error": "路徑不對"}
    r = await asyncio.to_thread(_node_json, ["scripts/flow/report_target.mjs", "attach", f"--p={p}"], 30)
    if r.get("error"):
        return r
    if r.get("trace"):
        return await _deliver_traces([r["file"]], "round_attach_trace.log")
    if _web_mode():
        return _download([r["file"]], view=True)
    os.startfile(r["file"])
    return {"ok": True, "opened": 1}


async def _show_traces(traces, logname):
    """開 Trace Viewer（每個 trace.zip 一個視窗）；等幾秒確認還活著才算開了。"""
    import subprocess
    # 11-24：以前 Popen 完就回「已開」，視窗其實沒出來（程式秒結束）也不知道。
    # 輸出導到記錄檔（不要繼承 Hermes 的 stdout，背景程式沒有有效的主控台），等幾秒確認還活著才算開了。
    logf = PROJECT / "state" / "flows" / logname
    logf.parent.mkdir(parents=True, exist_ok=True)
    procs = []
    with open(logf, "w", encoding="utf-8") as lf:
        for t in traces:
            # 不用 npx.cmd：外掛的 PATH 先找到 Hermes 自帶的 WindowsApps\…\tools\npm，從套件外執行一律「存取被拒」（11-25 記錄 5 行存取被拒）
            procs.append(subprocess.Popen([_system_node(), str(PROJECT / "node_modules" / "playwright" / "cli.js"), "show-trace", t], cwd=str(PROJECT), env=_clean_env(),
                                          stdin=subprocess.DEVNULL, stdout=lf, stderr=lf,
                                          creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)))
    await asyncio.sleep(6)
    alive = sum(1 for p in procs if p.poll() is None)
    if not alive:
        tail = logf.read_text(encoding="utf-8", errors="replace").strip()[-300:]
        return {"error": f"Trace Viewer 沒開起來（程式結束碼 {procs[0].returncode}）：{tail or '沒有輸出'}；記錄 {logf}"}
    return {"ok": True, "opened": alive}


# ---- 交付（D7，12-01）：本機模式＝在這台開視窗（桌面版，人就坐在這台前面）；網頁版（QA_OPEN_MODE=web，Hermes 在伺服器上、沒有螢幕）
# ＝把內容傳回瀏覽器。外掛 API 要帶驗證標頭，瀏覽器不能直接開網址，所以檔案用 base64 回傳、畫面做成 blob 開或下載（ui.js deliver）。
# Trace Viewer 要 HTTPS 才能在瀏覽器裡直接開：在那之前網頁版是「下載 trace.zip＋開 trace.playwright.dev 拖進去」。
_MIME = {".zip": "application/zip", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webm": "video/webm", ".html": "text/html"}


def _web_mode():
    v = os.environ.get("QA_OPEN_MODE")
    if v is None:
        try:
            m = _re.search(r"^\s*QA_OPEN_MODE\s*=\s*([A-Za-z]+)", (PROJECT / ".env").read_text(encoding="utf-8"), _re.M)
            v = m.group(1) if m else ""
        except Exception:
            v = ""
    return v.strip().lower() == "web"


def _download(files, view=False, cap=60 * 1024 * 1024):
    out, total = [], 0
    for f in files:
        fp = Path(f)
        size = fp.stat().st_size
        if total + size > cap:
            break
        total += size
        out.append({"name": fp.name, "type": _MIME.get(fp.suffix.lower(), "application/octet-stream"), "view": view, "b64": base64.b64encode(fp.read_bytes()).decode("ascii")})
    if not out:
        return {"error": f"檔案太大（超過 {cap // 1024 // 1024}MB），網頁版傳不了"}
    return {"ok": True, "download": out}


async def _deliver_traces(traces, logname):
    if _web_mode():
        r = await asyncio.to_thread(_download, traces[:3])
        return {**r, "viewer": "https://trace.playwright.dev/"} if r.get("ok") else r
    return await _show_traces(traces, logname)


# ---- 辦公室按鈕（11-13 使用者：按鈕太少、要好操作）：交辦工作、要你處理、環境與系統 ----
# 全部只呼叫專案腳本（catalog／open_job／todo_actions／env_lock／hermes_health／check_seed_state），規則只在腳本一份。
# 外掛程式一次只處理一個請求：回應要小；跑超過幾秒的（健康檢查、種子核對）丟背景，畫面輪詢 /bg?key=。

def _node_json(args, timeout=60):
    code, out, err = _node(args, timeout)
    try:
        r = json.loads(out.splitlines()[-1]) if out else None
    except Exception:
        r = None
    if not isinstance(r, dict):
        return {"error": (err or out or f"結束碼 {code}")[-300:]}
    if r.get("ok") is False and not r.get("error"):
        r["error"] = "失敗"
    return r


def _arg_ok(*vals):
    """參數會原樣當命令列參數傳給 node（不經 shell），只擋太長與控制字元。"""
    return all(len(v or "") <= 200 and not _re.search(r"[\x00-\x1f]", v or "") for v in vals)


# Hermes 更新中／更新卡在一半（11-26）：辦公室整頁擋住，不讓人開工單、寫測試後才撞到「AI 沒回答」。判斷在 scripts/flow/hermes_update.mjs（跟 AI 判斷點共用）
@router.get("/hermes-update")
async def hermes_update():
    return await asyncio.to_thread(lambda: _cached("hermes-update", 8, lambda: _node_json(["scripts/flow/hermes_update.mjs"], 20)))


@router.get("/catalog")
async def catalog():
    # 模組、頁面、可重測功能：來自 pom/models 與測試檔名，很少變 → 快取 10 分鐘
    # headless（D5）：伺服器模式沒有螢幕，畫面藏起「看畫面（開瀏覽器）」
    return await asyncio.to_thread(lambda: _cached("catalog", 600, lambda: {"modules": json.loads(_node(["scripts/flow/catalog.mjs"])[1] or "[]"), "headless": _web_mode()}))


# 寫測試開單前的需求對話（11-25）：h＝對話 JSON；一輪叫一次 AI（scripts/flow/write_chat.mjs），約 40 秒
# 寫測試貼圖（11-25 使用者：改測試要能帶圖）：畫面 POST {name, b64} → 存 state/write_images/<id>.<ext>，回 id；開單時 open_job 再放進 Notion 工單
_IMG_OK = _re.compile(r"^[\w-]+\.(png|jpe?g)$")


@router.post("/write-image")
async def write_image(body: dict):
    name, b64 = str((body or {}).get("name") or ""), str((body or {}).get("b64") or "")
    ext = "jpg" if _re.search(r"\.jpe?g$", name, _re.I) else "png"
    try:
        data = base64.b64decode(b64.split(",")[-1], validate=True)
    except Exception:
        return {"error": "圖片內容不對"}
    if not data or len(data) > 5 * 1024 * 1024:
        return {"error": "圖片要小於 5MB"}
    if not (data[:8] == b"\x89PNG\r\n\x1a\n" or data[:3] == b"\xff\xd8\xff"):
        return {"error": "只收 PNG／JPG"}
    if data[:3] == b"\xff\xd8\xff":
        ext = "jpg"
    import uuid
    iid = f"{uuid.uuid4().hex[:16]}.{ext}"
    d = PROJECT / "state" / "write_images"
    d.mkdir(parents=True, exist_ok=True)
    (d / iid).write_bytes(data)
    return {"id": iid}


def _imgs_ok(imgs):
    return all(_IMG_OK.match(x) for x in imgs.split("|") if x) and len(imgs) <= 200


def _edit_ok(edit):
    return not edit or (len(edit) <= 300 and _re.fullmatch(r"tests/[^\x00-\x1f]+\.spec\.ts", edit) and ".." not in edit)


@router.get("/write-chat")
async def write_chat(module: str = "", pages: str = "", h: str = "", edit: str = "", imgs: str = "", job: str = ""):
    # job（11-27）：寫測試工單做到一半要問人 → 彈窗跟 AI 談這張單的問題（write_chat.mjs 讀流程紀錄裡的問題，模組也從那裡來）
    if job and not _re.fullmatch(r"[0-9a-f]{32}", job):
        return {"error": "工單 id 不對"}
    if (not module and not job) or not _arg_ok(module) or len(pages) > 600 or _re.search(r"[\x00-\x1f]", pages) or not h or len(h) > 12000 \
            or not _edit_ok(edit) or not _imgs_ok(imgs):
        return {"error": "模組或對話內容不對"}
    def go():
        import tempfile
        fd, p = tempfile.mkstemp(suffix=".json", prefix="write-chat-")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(h)
            return _node_json(["scripts/flow/write_chat.mjs", f"--module={module}", f"--pages={pages}", f"--file={p}"]
                              + ([f"--edit={edit}"] if edit else []) + ([f"--imgs={imgs}"] if imgs else []) + ([f"--job={job}"] if job else []), 300)
        finally:
            try: os.remove(p)
            except OSError: pass
    # 桌面版外掛 60 秒沒回就 504（11-25 log）：AI 一輪常 40～70 秒 → 背景跑、先回 id，畫面每 3 秒問 /write-chat-result
    import uuid
    cid = uuid.uuid4().hex
    _chat_jobs[cid] = {"t": time.time()}
    def bg():
        try: r = go()
        except Exception as e: r = {"error": str(e)[:300]}
        _chat_jobs[cid] = {"t": time.time(), "done": r}
    threading.Thread(target=bg, daemon=True).start()
    for k in [k for k, v in _chat_jobs.items() if time.time() - v["t"] > 1800]: _chat_jobs.pop(k, None)
    return {"id": cid}


_chat_jobs = {}


@router.get("/write-chat-result")
async def write_chat_result(id: str = ""):
    j = _chat_jobs.get(id)
    if not j: return {"error": "找不到這次對話（gateway 重啟過？請重送）"}
    if "done" not in j: return {"pending": True}
    return _chat_jobs.pop(id)["done"]


@router.get("/job-open")
async def job_open(request: Request):
    # 參數檢查在 scripts/flow/open_job.mjs 的 parseArgs（12-01 搬過去）：這裡原樣轉送，加新參數只改 open_job.mjs 和 ui.js，
    # 不用重開 gateway（搬到共用 Hermes 後重開 gateway＝其他團隊一起斷）。只擋明顯不是參數的東西。
    items = list(request.query_params.multi_items())
    if len(items) > 30 or any(not _re.fullmatch(r"[a-z]{1,20}", k) or len(v) > 2000 or "\x00" in v for k, v in items):
        return {"error": "參數不對"}
    r = await asyncio.to_thread(_node_json, ["scripts/flow/open_job.mjs", *(f"--{k}={v}" for k, v in items if v != "")], 150)
    if request.query_params.get("dry") != "1":
        _forget_jobs()
    return r


# 要你處理：問題卡（問使用者）、待核對缺陷、等人決定工單；動作後清快取讓畫面馬上更新
@router.get("/todo")
async def todo():
    return await asyncio.to_thread(lambda: _cached("todo", 30, lambda: _node_json(["scripts/todo_actions.mjs", "list"], 90)))


def _todo_do(args):
    r = _node_json(["scripts/todo_actions.mjs", *args], 150)
    for k in ("todo", "dashboard"):
        _cache.pop(k, None)
    _forget_jobs()
    return r


# 「補建 Notion 缺陷」（11-27）：自己直接在 GitHub 開、Notion 沒有缺陷連到的 issue → bug_tracker.mjs from-issue 建一筆（已發 issue＋連結），
# 再重讀一次看板（issue_watch）讓那列馬上變成一般列（可補重現測試、重測）
@router.get("/issue-adopt")
async def issue_adopt(n: str = ""):
    if not n.isdigit():
        return {"error": "issue 號碼不對"}
    def go():
        r = _node_json(["scripts/bug_tracker.mjs", "from-issue", f"--issue={n}", "--json"], 90)
        if r.get("ok") or r.get("exists"):
            _node(["scripts/issue_watch.mjs"], 120)
            _cache.pop("todo", None)
        if r.get("exists"):
            r["error"] = f"已經有缺陷連到 #{n}：{r.get('title')}"
        return r
    return await asyncio.to_thread(go)


def _bug_detail(jid):
    r = _node_json(["scripts/todo_actions.mjs", "bug", f"--id={jid}"], 60)
    t = (r.get("trace") or "").strip()
    if t and not r.get("error"):
        p = (PROJECT / t) if not Path(t).is_absolute() else Path(t)
        r["traceUri"] = p.as_uri() if p.exists() else ""
    return r


# 缺陷卡展開看全文（11-13 使用者：看詳細不要再開 Notion）；一筆快取 60 秒
@router.get("/todo-bug-detail")
async def todo_bug_detail(id: str = ""):
    jid = _job_id(id)
    if not jid:
        return {"error": "缺陷 id 不對"}
    return await asyncio.to_thread(lambda: _cached(f"bug:{jid}", 60, lambda: _bug_detail(jid)))


# 已知缺陷直接開 Trace Viewer（11-25 使用者：已知缺陷也要能看 trace，不是只給資料夾）
@router.get("/bug-trace")
async def bug_trace(id: str = ""):
    jid = _job_id(id)
    if not jid:
        return {"error": "缺陷 id 不對"}
    d = await asyncio.to_thread(lambda: _cached(f"bug:{jid}", 60, lambda: _bug_detail(jid)))
    t = (d.get("trace") or "").strip()
    if not t:
        return {"error": "這筆缺陷沒記 trace"}
    # 11-25 起 trace 存 GitHub Release：先用 gh 抓回 state/trace_cache/ 再開（私人 repo 瀏覽器只能下載）
    if t.startswith("http"):
        r = await asyncio.to_thread(_node_json, ["scripts/trace_store.mjs", "fetch", t], 300)
        if r.get("error") or not r.get("files"):
            return {"error": r.get("error") or "GitHub 上找不到這筆的 trace"}
        return await _deliver_traces(r["files"], f"bug_{jid}_trace.log")
    p =(PROJECT / t) if not Path(t).is_absolute() else Path(t)
    traces = [str(p)] if p.is_file() else [str(x) for x in sorted(p.rglob("trace.zip"))[:5]] if p.exists() else []
    if not traces:
        return {"error": f"trace 已經不在這台機器上（{t}）；按「再測一次」會產生新的"}
    return await _deliver_traces(traces, f"bug_{jid}_trace.log")


@router.get("/todo-answer")
async def todo_answer(id: str = "", choice: str = "", note: str = ""):
    # note 放寬到 1500 字（11-27）：彈窗跟 AI 談出來的結論放備註，200 字放不下
    if not _re.fullmatch(r"QC-\d+", id) or not choice or not _arg_ok(choice) \
            or len(note) > 1500 or _re.search(r"[\x00-\x1f]", note):
        return {"error": "問題卡編號或答案不對"}
    return await asyncio.to_thread(_todo_do, ["answer", f"--id={id}", f"--choice={choice}", *([f"--note={note}"] if note else [])])


@router.get("/todo-bug")
async def todo_bug(id: str = "", to: str = ""):
    jid = _job_id(id)
    if not jid or not _arg_ok(to):
        return {"error": "缺陷 id 不對"}
    return await asyncio.to_thread(_todo_do, ["check-bug", f"--id={jid}", f"--to={to}"])


@router.get("/todo-job")
async def todo_job(id: str = "", do: str = ""):
    jid = _job_id(id)
    if not jid or do not in ("retry", "chief", "drop"):
        return {"error": "工單 id 或動作不對"}
    return await asyncio.to_thread(_todo_do, ["job", f"--id={jid}", f"--do={do}"])


# 進行中工單的 log：固定流程 state/flows/<id>.log 最後 40 行（限 8 KB，回應要小）
@router.get("/flow-log")
async def flow_log(id: str = ""):
    jid = _job_id(id)
    if not jid:
        return {"error": "工單 id 不對"}
    fs = _flow_logs(jid)
    if not fs:
        return {"error": "這張工單沒有流程 log（不是固定流程，或還沒開始）"}
    # 最新的輸出（例 round.log）放下面、流程摘要放上面
    head = [f"── {fs[0].name}（{time.strftime('%H:%M:%S', time.localtime(fs[0].stat().st_mtime))} 更新）"]
    return {"lines": head + _tail(fs[0], 12000)[-60:], "file": fs[0].name}


@router.get("/flow-board")
async def flow_board():
    # 資料在 scripts/flow/office_view.mjs（12-01 搬過去）
    return await asyncio.to_thread(lambda: _cached("flow-board", 5, lambda: _node_json(["scripts/flow/office_view.mjs", "board"], 60)))


# ---- 環境與系統 ----
@router.get("/env-status")
async def env_status():
    return await asyncio.to_thread(lambda: _cached("env-status", 10, lambda: _node_json(["scripts/env_lock.mjs", "status", "--json"], 20)))


@router.get("/env-clear")
async def env_clear():
    r = await asyncio.to_thread(_node_json, ["scripts/env_lock.mjs", "clear-stale"], 30)
    _cache.pop("env-status", None)
    return r


# 受測系統網址（11-18 使用者：辦公室可以把 .89 改成 .90 這種）：只改 .env 的 TEST_BASE_URL；
# TEST_RECORDED_HOST 是舊錄製寫死的來源 IP，fixtures 會把它轉到 TEST_BASE_URL，不能跟著改。
_TARGET_RE = _re.compile(r"^https?://[A-Za-z0-9.\-]+(:\d{1,5})?/?$")


def _env_target():
    for line in (PROJECT / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith("TEST_BASE_URL="):
            return line.split("=", 1)[1].strip()
    return ""


@router.get("/env-target")
async def env_target(url: str = ""):
    if not url:
        return {"url": await asyncio.to_thread(_env_target)}
    url = url.strip()
    if not _re.match(r"^https?://", url):
        url = "http://" + url
    if not _TARGET_RE.match(url):
        return {"error": "網址格式不對，例：10.11.233.90 或 http://10.11.233.90/"}
    if not url.endswith("/"):
        url += "/"
    st = await asyncio.to_thread(_node_json, ["scripts/env_lock.mjs", "status", "--json"], 20)
    if (st.get("locks") or []):
        return {"error": "有測試拿著環境鎖在跑，跑完再改"}
    f = PROJECT / ".env"
    text = f.read_text(encoding="utf-8")
    new = _re.sub(r"(?m)^TEST_BASE_URL=.*$", lambda _: f"TEST_BASE_URL={url}", text) if _re.search(r"(?m)^TEST_BASE_URL=", text) else text.rstrip("\n") + f"\nTEST_BASE_URL={url}\n"
    f.write_text(new, encoding="utf-8")
    return {"url": url}


# 受測系統帳密（11-18 使用者：環境狀態也要能設）：只改 .env 的 TEST_USERNAME／TEST_PASSWORD；
# 密碼不回傳給畫面，只回「有沒有設」。fixtures 會在網路層把舊帳密改寫成這組。
def _env_get(key):
    for line in (PROJECT / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip()
    return ""


def _env_put(pairs):
    f = PROJECT / ".env"
    text = f.read_text(encoding="utf-8")
    for k, v in pairs.items():
        pat = _re.compile(rf"(?m)^{k}=.*$")
        text = pat.sub(lambda _: f"{k}={v}", text) if pat.search(text) else text.rstrip("\n") + f"\n{k}={v}\n"
    f.write_text(text, encoding="utf-8")


@router.get("/env-cred")
async def env_cred(user: str = "", password: str = ""):
    if not user and not password:
        u, p = await asyncio.to_thread(lambda: (_env_get("TEST_USERNAME"), _env_get("TEST_PASSWORD")))
        return {"user": u, "hasPassword": bool(p)}
    user, password = user.strip(), password.strip()
    if not user:
        return {"error": "帳號不能空白"}
    if any(c in (user + password) for c in "\r\n"):
        return {"error": "帳密不能有換行"}
    st = await asyncio.to_thread(_node_json, ["scripts/env_lock.mjs", "status", "--json"], 20)
    if (st.get("locks") or []):
        return {"error": "有測試拿著環境鎖在跑，跑完再改"}
    pairs = {"TEST_USERNAME": user}
    if password:  # 密碼留空＝不改
        pairs["TEST_PASSWORD"] = password
    await asyncio.to_thread(_env_put, pairs)
    return {"user": user, "hasPassword": True}


def _health():
    code, out, err = _node(["scripts/hermes_health.mjs", "--quick"], 120)
    items = []
    for line in out.splitlines():
        m = _re.match(r"^(✅|❌) (.+?)｜(.*?)（[\d.]+ 秒）$", line)
        if m:
            items.append({"ok": m.group(1) == "✅", "name": m.group(2), "note": m.group(3)[:160]})
        elif line.strip().startswith("→") and items:
            items[-1]["fix"] = line.strip()[1:].strip()[:160]
    return {"ok": code == 0, "items": items, "at": time.time()} if items else {"error": (err or out)[-300:], "at": time.time()}


def _preflight():
    # 開跑前檢查（設計 §5.3）：能登入＋資產管理種子還是種子腳本建的樣子（只讀）；結束碼 0 一致、1 被改過、2 查不了
    code, out, err = _node(["scripts/check_seed_state.mjs"], 90)
    lines = [l for l in (out + "\n" + err).splitlines() if l.strip()][-8:]
    verdict = {0: "種子一致，可以跑", 1: "種子被改過：業務流程會標環境不符，要先重置再跑一輪", 2: "查不了（登入失敗或沒有種子）"}.get(code, f"結束碼 {code}")
    return {"ok": code == 0, "verdict": verdict, "lines": lines, "at": time.time()}


BG = {"health": _health, "preflight": _preflight}


@router.get("/bg")
async def bg(key: str = "", start: str = ""):
    """背景檢查：start=1 開始（已在跑就不重開）；回 { running, result }，result 是上次跑完的結果。"""
    fn = BG.get(key)
    if not fn:
        return {"error": "不認得的檢查"}
    if start == "1":
        _refresh(f"bg:{key}", fn)
    hit = _cache.get(f"bg:{key}")
    return {"running": f"bg:{key}" in _inflight, "result": hit[1] if hit else None}


@router.get("/recent-jobs")
async def recent_jobs():
    data = await asyncio.to_thread(lambda: _cached("recent-jobs", 30, _recent_jobs))
    return _overlay_local(data)


def _overlay_local(data):
    """固定流程跑完的狀態先用本機 status.json 蓋上去（11-18 使用者：跑完從進行中消失後，「完成」過一下才出來——
    Notion 清單快取 30 秒）。每次請求都算，只讀幾個小檔。"""
    if not isinstance(data, dict) or not data.get("recent"):
        return data
    base = PROJECT / "state" / "flows"
    rows = []
    for r in data["recent"]:
        st = _read_json(base / f"{(r.get('id') or '').replace('-', '')}.status.json") if r.get("id") else {}
        if st.get("status") in ("完成", "失敗", "等人決定", "退回") and st.get("status") != r.get("status") and (st.get("at") or "") > (r.get("updated") or ""):
            res = st.get("result") or r.get("result") or ""
            r = {**r, "status": st["status"], "updated": st["at"], "result": res.splitlines()[0][:160] if res else "",
                 "detail": res if len(res.splitlines()) > 1 or len(res) > 160 else r.get("detail", "")}
        rows.append(r)
    return {**data, "recent": rows, "waiting": [r for r in rows if r["status"] == "等人決定"]}


@router.get("/jobs-progress")
async def jobs_progress():
    # 資料在 scripts/flow/office_view.mjs（12-01 從這裡搬過去：改了不用重開共用 gateway）。5 秒快取；步驟、log 都是讀本機檔，便宜
    return await asyncio.to_thread(lambda: _cached("jobs-progress", 4, lambda: _node_json(["scripts/flow/office_view.mjs", "jobs"], 60)))


# ---- 問題地圖 ----

def _map_round(round_id):
    return _data("round", f"--id={round_id}") if round_id and _arg_ok(round_id) else _data("round")


@router.get("/round")
async def round_(id: str = ""):
    return await asyncio.to_thread(lambda: _cached(f"round:{id}", 10, lambda: _map_round(id)))


# ---- 儀表板 ----


@router.get("/dashboard")
async def dashboard():
    # 資料在 scripts/flow/office_panels.mjs（D12，12-01 從這裡搬過去：改了不用重開共用 gateway）
    return await asyncio.to_thread(lambda: _cached("dashboard", 20, lambda: _node_json(["scripts/flow/office_panels.mjs", "dashboard"], 120)))


# 專案根目錄（setup.mjs 部署時寫進來；QA_PROJECT_ROOT 可蓋過）。一輪測試進度（/round-progress）12-01 搬到 scripts/flow/office_panels.mjs
PROJECT = Path(os.environ.get("QA_PROJECT_ROOT", r"C:\Users\2600066\Desktop\2600408\PlaywrightAgent"))


@router.get("/round-progress")
async def round_progress():
    # 讀 reports/<今天>/round* 推出跑到哪一步：scripts/flow/office_panels.mjs（D12）
    return await asyncio.to_thread(lambda: _cached("round-progress", 8, lambda: _node_json(["scripts/flow/office_panels.mjs", "round-progress"], 30)))
