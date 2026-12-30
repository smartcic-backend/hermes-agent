"""QA 工單的唯一啟動者（契約_統一用Hermes看板.md）：從 Hermes「qa」看板認領工單卡、開 run_job。

  <Hermes 的 python> scripts/runner/qa_runner.py            常駐（每 QA_RUNNER_INTERVAL 秒一輪，預設 5）
  <Hermes 的 python> scripts/runner/qa_runner.py --once     只跑一輪（測試用）
  <Hermes 的 python> scripts/runner/qa_runner.py --card=<卡號>   只認領這一張、開 run_job 就結束（12-08：不叫 AI 的工單開單就跑，
                                                          scripts/flow/start.mjs 叫；不拿 runner 的 lock、不算同時上限，認領本身是原子的不會重複）

每一輪：
  1. 收回 qa 看板上過期的認領（Hermes 的 release_stale_claims；gateway 沒開時也照樣收）。
     同一張被收回太多次 → Hermes 自己把卡 block（gave_up）→ 這裡開問題卡、工單改「等人決定」（一張只做一次）。
  2. 列 ready 的工單卡 → 一張一張認領 → 背景開 `node scripts/flow/run_job.mjs --job --card --lock`
     （輸出接到 state/flows/<工單>.log；run_job 開跑時自己寫 pid 檔（proc_id 格式）、拉 main——看板模式不經 startFlow）。
     同時最多 QA_RUNNER_MAX 張（預設 4；寫入衝突由環境鎖管）。寫測試、補重現測試另外一次只接一張（排著的不佔位子）。
同一台／同一份 state 只能有一支 runner：開跑時拿 state/flows/qa_runner.lock（裡面是 pid），另一支在跑就直接結束。
多台共用 Notion 時只在一台開（.env 的 QA_RUNNER=on 由啟動排程判斷，這支不管）。
.env 的 QA_ACCEPT_JOBS=0（搬伺服器轉換期，規則同 scripts/lib/host_role.mjs）：runner 照跑但每輪什麼都不做，拿掉就恢復。
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
try:
    import kanban_adapter as ka  # noqa: E402
except Exception as e:  # Hermes 更新後模組改名／搬家：講清楚，不要只丟 traceback
    print(f"[qa_runner] 載不到 Hermes 看板模組（{e!r}）：多半是 Hermes 更新改了內部程式。"
          f"跑 scripts/runner/test_kanban_adapter.py 看哪裡對不上、改 kanban_adapter.py；修好前工單不會被認領", flush=True)
    sys.exit(2)

STATE = Path(os.environ.get("FLOW_STATE_DIR") or ROOT / "state" / "flows")
LOCK = STATE / "qa_runner.lock"
NOTIFIED = STATE / "qa_runner_gaveup.json"
INTERVAL = int(os.environ.get("QA_RUNNER_INTERVAL", "5"))
MAX = int(os.environ.get("QA_RUNNER_MAX", "4"))
TTL = int(os.environ.get("QA_CLAIM_TTL", "900"))
MAX_RESTARTS = int(os.environ.get("QA_MAX_RESTARTS", "2"))  # 同一張被收回幾次就停住等人（跟舊 job_closer 一樣 2 次）
NODE = os.environ.get("QA_NODE", "node")
RUN_JOB = os.environ.get("FLOW_RUN_JOB") or str(ROOT / "scripts" / "flow" / "run_job.mjs")

children: dict[str, subprocess.Popen] = {}

# 寫測試類工單的標題開頭（規則見 scripts/flow/write_test.mjs 的 WRITE_RULES；看板卡標題由 kanban_adapter 加「【工單】」）
WRITE_RE = re.compile(r"^【工單】(?:寫測試|補重現測試)[：:]")


def is_write(t) -> bool:
    return bool(WRITE_RE.match(t.title or ""))


def log(msg: str) -> None:
    print(f"[qa_runner {time.strftime('%m-%d %H:%M:%S')}] {msg}", flush=True)


def take_lock() -> bool:
    LOCK.parent.mkdir(parents=True, exist_ok=True)
    if LOCK.exists():
        try:
            old = int(LOCK.read_text().strip())
            if old != os.getpid() and ka.pid_alive(old):
                return False
        except ValueError:
            pass
    LOCK.write_text(str(os.getpid()))
    return True


def spawn(job: str, card: str, lock: str) -> subprocess.Popen:
    STATE.mkdir(parents=True, exist_ok=True)
    out = open(STATE / f"{job}.log", "a", encoding="utf-8")
    out.write(f"\n[qa_runner] {time.strftime('%Y-%m-%d %H:%M:%S')} 認領看板卡 {card}，開始跑\n")
    out.flush()
    kw = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {"start_new_session": True}
    p = subprocess.Popen([NODE, RUN_JOB, f"--job={job}", f"--card={card}", f"--lock={lock}"],
                         cwd=str(ROOT), stdout=out, stderr=out, stdin=subprocess.DEVNULL, **kw)
    # pid 檔由 run_job 開跑時自己寫（scripts/lib/proc_id.mjs 的格式，含開機識別、程式名稱；Python 這邊不重寫一份）
    return p


def notify_gave_up(c) -> None:
    """Hermes 收回太多次自己放棄（gave_up）的卡 → 開問題卡、工單等人決定。每張卡只做一次。
    QA_RUNNER_NOTIFY_LOG（只給測試）：不叫 Notion，改把要做的事寫進這個檔。"""
    done = set(json.loads(NOTIFIED.read_text(encoding="utf-8"))) if NOTIFIED.exists() else set()
    fake = os.environ.get("QA_RUNNER_NOTIFY_LOG")
    for t in ka.qa_cards(c, status="blocked"):
        if t.id in done or not ka.gave_up(c, t.id):
            continue
        job = ka.job_of(t)
        n = t.consecutive_failures or MAX_RESTARTS

        def node(*a):
            if fake:
                with open(fake, "a", encoding="utf-8") as f:
                    f.write(" ".join(a) + "\n")
                return
            subprocess.run([NODE, *a], cwd=str(ROOT), capture_output=True, timeout=120)
        node("scripts/jobs/question_card.mjs", "open", "--type=判斷", "--who=使用者", f"--key=flow-stuck:{job}",
             f"--question=工單 {job} 的固定流程斷了 {n} 次（看板卡 {t.id}），重啟也沒跑完，要怎麼處理？",
             f"--why=看 state/flows/{job}.log、{job}.jsonl", f"--blocks=工單 {job}", "--fallback=先不處理", "--options=再跑一次|不做了")
        node("scripts/jobs/job.mjs", "update", f"--id={job}", "--status=等人決定", f"--progress=固定流程斷了 {n} 次，已開問題（看板卡 {t.id}）")
        log(f"工單 {job} 斷了 {n} 次，看板已停住 → 開問題、等人決定")
        done.add(t.id)
    NOTIFIED.parent.mkdir(parents=True, exist_ok=True)
    NOTIFIED.write_text(json.dumps(sorted(done)), encoding="utf-8")


def accepts_jobs() -> bool:
    """這台接不接單（D1，規則同 scripts/lib/host_role.mjs）：QA_ACCEPT_JOBS=0/false/no/off＝不接。環境變數優先，沒有就讀 .env。
    每輪重讀：改 .env 不用重開 runner。"""
    v = os.environ.get("QA_ACCEPT_JOBS")
    if v is None:
        try:
            m = re.search(r"^\s*QA_ACCEPT_JOBS\s*=\s*[\"']?([^\"'\r\n#]*)", (ROOT / ".env").read_text(encoding="utf-8"), re.M)
            v = m.group(1) if m else None
        except OSError:
            pass
    return not re.fullmatch(r"\s*(0|false|no|off)\s*", v or "", re.I)


_paused = False


def tick() -> None:
    global _paused
    # 不接單：整輪都不碰看板（不收回、不認領、不開問題卡）——卡留給接單的那台，兩台不會搶同一張
    if not accepts_jobs():
        if not _paused:
            log("這台設了 QA_ACCEPT_JOBS=0（不接單）：不認領工單卡；要接單把 .env 的 QA_ACCEPT_JOBS 拿掉或改 1")
        _paused = True
        return
    if _paused:
        log("QA_ACCEPT_JOBS 已拿掉，恢復接單")
        _paused = False
    c = ka.conn()
    n = ka.kb.release_stale_claims(c, failure_limit=MAX_RESTARTS)
    if n:
        log(f"收回 {n} 張過期的認領（流程斷了，等一下重新認領、從斷點接著跑）")
    for did in ka.adopt(c):  # 人直接在看板新增、指派留空的卡收進來（補指派 qa-runner）；指派員工的不碰
        log(did)
    notify_gave_up(c)
    for card, p in list(children.items()):
        if p.poll() is not None:
            log(f"看板卡 {card} 的流程結束（結束碼 {p.returncode}）")
            children.pop(card)
    # 同時幾張：看板上正在跑的卡（12-02：改由 Hermes cron 每分鐘 --once，這支程式記的 children 每次都是空的，不能只數它）
    running = ka.qa_cards(c, status="running")
    busy = max(len(children), len(running))
    # 寫測試、補重現測試一次一張（run_job 的 write-test 鎖）：已經有一張在跑就先不接同類的，
    # 留在看板排隊、不佔位子，別種工單照樣接（12-30：4 張補重現測試都在等鎖，佔滿位子，寫測試開了也不跑）
    writing = any(is_write(t) for t in running)
    for t in ka.qa_cards(c, status="ready"):
        if busy >= MAX:
            break
        if is_write(t):
            if writing:
                continue
            writing = True
        got = ka.claim(c, t.id, TTL)
        if not got:
            continue  # 被別人搶走
        busy += 1
        job = got["job"]
        children[t.id] = spawn(job, t.id, got["lock"])
        log(f"認領 {t.id}（工單 {job}）→ 開 run_job（pid {children[t.id].pid}）")


def run_card(card: str) -> int:
    if not accepts_jobs():
        log(f"這台設了 QA_ACCEPT_JOBS=0（不接單）：{card} 留給接單的那台")
        return 0
    got = ka.claim(ka.conn(), card, TTL)
    if not got:
        log(f"{card} 認領不到（已經有人接、或不是 ready），交給排程那輪")
        return 0
    p = spawn(got["job"], card, got["lock"])
    log(f"開單就跑：認領 {card}（工單 {got['job']}）→ 開 run_job（pid {p.pid}）")
    return 0


def main(argv) -> int:
    card = next((a.split("=", 1)[1] for a in argv if a.startswith("--card=")), "")
    if card:
        return run_card(card)
    if not take_lock():
        log(f"另一支 qa_runner 在跑（{LOCK}），這支結束")
        return 0
    problems = ka.check_problems()
    if problems:
        log(f"這版 Hermes 跟看板接口對不上，不開跑（工單不會被認領）：{'、'.join(problems)}。"
            "多半是 Hermes 自動更新改了內部函式：跑 scripts/runner/test_kanban_adapter.py、改 kanban_adapter.py")
        return 2
    log(f"開始：看板 {ka.BOARD}、工單卡指派 {ka.LANE}、每 {INTERVAL} 秒、最多同時 {MAX} 張、認領 {TTL} 秒")
    while True:
        try:
            tick()
        except Exception as e:  # 一輪出錯不讓整支掛掉
            log(f"這輪出錯：{e!r}")
        if "--once" in argv:
            return 0
        time.sleep(INTERVAL)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
