"""QA 跟 Hermes 看板之間唯一的接口（契約_統一用Hermes看板.md）。

其他程式（qa_runner.py、node 的 scripts/runner/kanban.mjs）都只透過這支碰看板；
Hermes 的看板函式是內部 API，fork 同步上游後名稱可能變——改這一支、跑 test_kanban_adapter.py 就好。

工單卡：QA 專用看板（預設 board=qa，QA_BOARD 可改）上一張指派給 `qa-runner`（QA_LANE）的卡。
`qa-runner` 不是員工 profile：Hermes 派工遇到不是 profile 的指派對象一律不叫 AI（它叫 control-plane lane，
由外部程式自己 claim_task），所以工單卡只會被 qa_runner 認領；設了 kanban.default_assignee 也不會被派走。
人在看板新增、指派留空的卡由 adopt 補指派 qa-runner；指派給員工的卡＝人要 AI 做，不收。
內文第一行 `工單：<32 碼 Notion id>`；idempotency_key＝`qa-job:<id>:<第幾次>`，同一張工單同時排兩次只會有一張卡。

CLI（每個指令印一行 JSON；結束碼 0＝成功、1＝沒成功／沒卡、2＝參數或環境不對）：
  python kanban_adapter.py check
  python kanban_adapter.py enqueue   --job=<id> [--title=…]
  python kanban_adapter.py find      --job=<id>
  python kanban_adapter.py claim     --card=<id> [--ttl=秒]
  python kanban_adapter.py ready                                   列可以認領的工單卡
  python kanban_adapter.py heartbeat --card=<id> --lock=<lock> [--ttl=秒]
  python kanban_adapter.py keepalive --card=<id> --lock=<lock> --pid=<程序> [--ttl=秒] [--every=秒]
  python kanban_adapter.py complete  --card=<id> --lock=<lock> --summary=…
  python kanban_adapter.py block     --card=<id> [--lock=<lock>] --reason=…
  python kanban_adapter.py stop      --job=<id> --reason=…          人工停止：block 這張工單正在跑／排隊的卡
  python kanban_adapter.py release-stale                            收回 QA 看板上過期的認領
  python kanban_adapter.py show      --card=<id>
  python kanban_adapter.py ask       --profile=<p> --body-file=<檔> [--title=…] [--from-card=…] [--timeout=秒] [--workdir=…]
  python kanban_adapter.py cancel    --card=<id> [--reason=…]
工單本體（scripts/jobs/job.mjs 在 QA_QUEUE=kanban 時用）：
  python kanban_adapter.py job-open   --title=… [--kind=…] [--module=…] [--page=…] [--background=…] [--source=…] [--by=…] [--status=待接單|等人決定]
  python kanban_adapter.py job-show   --job=<id>
  python kanban_adapter.py job-update --job=<id> [--status=…] [--progress=…] [--result=…] [--owner=…]
  python kanban_adapter.py job-list   [--status=待接單|處理中|等人決定|完成|失敗|退回|all]
  python kanban_adapter.py adopt                                    人直接在看板新增、指派留空的卡收進來（補指派 qa-runner）
  python kanban_adapter.py list                                     全部卡（含子卡、問題卡；selftest 用）
"""
from __future__ import annotations

import datetime
import glob
import json
import os
import re
import socket
import subprocess
import sys
import time
from typing import Optional

BOARD = os.environ.get("QA_BOARD", "qa")
JOB_RE = re.compile(r"[0-9a-f]{32}")
TAG = "工單："
DEFAULT_TTL = 900
ACTIVE = ("ready", "running", "todo")
LANE = os.environ.get("QA_LANE", "qa-runner")  # 工單卡的指派對象；不能是員工 profile 的名字


# 時間一律帶時區（2026-12-18T10:34:49+08:00）：不帶時，誰寫就是誰的時區（容器裡沒設 TZ 的程式寫成 UTC，
# 畫面整排變 02:34，12-18）。用 Date 解析的地方都看得懂
def _iso(ts) -> str:
    return datetime.datetime.fromtimestamp(ts).astimezone().isoformat(timespec="seconds")


def _import_hermes():
    try:
        from hermes_cli import kanban_db  # noqa: F401
    except ImportError:
        root = os.environ.get("HERMES_AGENT_DIR") or os.path.join(os.environ.get("LOCALAPPDATA", ""), "hermes", "hermes-agent")
        sys.path.insert(0, root)
    from hermes_cli import kanban_db as kb
    from hermes_cli import kanban_db_boards as boards
    from hermes_cli import kanban_db_connect as kbc
    return kb, boards, kbc


kb, boards, kbc = _import_hermes()
REQUIRED = ["specify_triage_task", "recompute_ready", "list_comments", "edit_task", "assign_task", "archive_task", "create_task", "get_task", "list_tasks", "claim_task", "heartbeat_claim",
            "release_stale_claims", "reclaim_task", "complete_task", "block_task", "unblock_task", "add_comment"]


def check_problems() -> list:
    """這版 Hermes 跟我們對不對得上（Hermes 自動更新可能改掉內部函式）：回問題清單，空＝可以用。qa_runner 開跑前會先看。"""
    out = [n for n in REQUIRED if not hasattr(kb, n)] + ([] if hasattr(kbc, "connect") else ["kanban_db_connect.connect"])
    try:
        from hermes_cli.profiles import profile_exists
        if profile_exists(LANE):
            out.append(f"QA_LANE={LANE} 跟員工 profile 同名：工單卡會被 Hermes 派給 AI，要換一個名字")
    except ImportError:
        out.append("hermes_cli.profiles.profile_exists（確認 qa-runner 不是員工用）")
    return out


def conn():
    boards.create_board(BOARD, name="QA 工單", description="QA 固定流程的工單佇列（工單卡指派 qa-runner，由 qa_runner 認領）")
    return kbc.connect(board=BOARD)


def lock_for(card: str) -> str:
    return f"{socket.gethostname() or 'unknown'}:qa-runner:{card}"


def job_of(task) -> Optional[str]:
    first = (task.body or "").split("\n", 1)[0]
    m = JOB_RE.search(first) if first.startswith(TAG) else None
    return m.group(0) if m else None


def block_reason(c, task_id: str) -> Optional[str]:
    """最近一次 block 的原因（存在事件紀錄裡，不在卡片欄位上）。"""
    try:
        row = c.execute("SELECT payload FROM task_events WHERE task_id = ? AND kind IN ('blocked', 'block_loop_detected') ORDER BY id DESC LIMIT 1",
                        (task_id,)).fetchone()
        return (json.loads(row["payload"] or "{}").get("reason") if row else None)
    except Exception:  # 事件表格式變了：只是少一個欄位，不影響其他
        return None


def gave_up(c, task_id: str) -> bool:
    """這次停住是 Hermes 因為收回太多次自己放棄（gave_up），不是流程跑完 block（等人決定）或人工停止。"""
    try:
        row = c.execute("SELECT kind FROM task_events WHERE task_id = ? AND kind IN ('blocked', 'unblocked', 'gave_up') "
                        "ORDER BY id DESC LIMIT 1", (task_id,)).fetchone()
        return bool(row) and row["kind"] == "gave_up"
    except Exception:
        return False


def card_json(t, c=None) -> dict:
    return {"card": t.id, "job": job_of(t), "status": t.status, "title": t.title, "lock": t.claim_lock,
            "expires": t.claim_expires, "run": t.current_run_id, "failures": t.consecutive_failures,
            "error": t.last_failure_error, "result": t.result,
            "reason": block_reason(c, t.id) if c is not None and t.status in ("blocked", "triage") else None}


def is_lane(t) -> bool:
    """工單卡的指派：qa-runner；留空的是舊卡（看板化初期）或人剛開、還沒被 adopt 補上的。"""
    return (t.assignee or "") in (LANE, "")


def qa_cards(c, status: Optional[str] = None):
    return [t for t in kb.list_tasks(c, status=status) if is_lane(t) and job_of(t)]


def find(c, job: str):
    """這張工單正在排隊／跑的卡（沒有就 None）。"""
    for t in qa_cards(c):
        if job_of(t) == job and t.status in ACTIVE:
            return t
    return None


def enqueue(c, job: str, title: str = "") -> dict:
    cur = find(c, job)
    if cur:
        return {**card_json(cur), "created": False}
    # 停住（blocked／triage）的就讓同一張重新排隊，紀錄都留在同一張卡；做完（done）的才開新卡
    for t in sorted((t for t in kb.list_tasks(c) if job_of(t) == job and is_lane(t)), key=lambda t: t.created_at or 0, reverse=True)[:1]:
        if t.status in ("blocked", "triage") and resume(c, t.id):
            return {**card_json(kb.get_task(c, t.id)), "created": False}
    # 第幾次＝這張工單以前結束（done／blocked）的卡數；同時排兩次算出同一個 key → Hermes 回同一張卡
    n = sum(1 for t in qa_cards(c) if job_of(t) == job)
    key = f"qa-job:{job}:{n}"
    # 重跑開的新卡要帶上工單本身的欄位和背景（12-18 #30：以前只寫「固定流程（qa_runner 認領）」，
    # 重跑時背景不見、對照表配不到 → 「不收」；種類也認錯成業務流程）
    prev = job_fields(c, job)
    body = make_body(job, prev) if prev else f"{TAG}{job}\n固定流程（qa_runner 認領）"
    card = kb.create_task(c, title=f"【工單】{title or job}"[:120], body=body,
                          assignee=LANE, created_by="qa", idempotency_key=key)
    return {**card_json(kb.get_task(c, card)), "created": True}


# ---- 工單本體（契約_只用Hermes看板.md）：工單＝看板卡，scripts/jobs/job.mjs 在 QA_QUEUE=kanban 時改走這裡 ----
# 卡片內文開頭幾行是欄位（`工單：<32 碼 id>`、`要做什麼：…`、`模組：…`、`頁面：…`、`來源：…`），其餘是背景。
# 進度、中途的結果、狀態用留言記（作者 qa），卡片狀態由 run_job 收尾（complete／block）決定。
FIELDS = ("要做什麼", "模組", "頁面", "來源", "派工者")
AI_TITLE = "【AI 判斷】"
CARD_TO_JOB = {"ready": "待接單", "todo": "待接單", "triage": "等人決定", "running": "處理中", "review": "等人決定",
               "changes_requested": "等人決定", "done": "完成", "archived": "退回", "scheduled": "待接單"}
JOB_STATUSES = ("待接單", "處理中", "等人決定", "完成", "失敗", "退回")


def new_job_id() -> str:
    import uuid
    return uuid.uuid4().hex


def parse_body(body: str) -> dict:
    out, rest = {}, []
    for i, line in enumerate((body or "").split("\n")):
        k, sep, v = line.partition("：")
        if sep and (k == "工單" or k in FIELDS) and not rest:
            out[k] = v.strip()
        else:
            rest.append(line)
    out["背景"] = "\n".join(rest).strip()
    return out


def make_body(job: str, f: dict) -> str:
    head = [f"{TAG}{job}"] + [f"{k}：{f[k]}" for k in FIELDS if f.get(k)]
    return "\n".join(head + ([f.get("背景", "")] if f.get("背景") else []))


def job_cards(c, job: str):
    """這張工單的所有卡（新的在前）；重跑會有好幾張，最新那張代表工單現在的樣子。"""
    cards = [t for t in kb.list_tasks(c, include_archived=True) if job_of(t) == job and not (t.title or "").startswith(AI_TITLE)]
    return sorted(cards, key=lambda t: (t.created_at or 0, t.id), reverse=True)


def last_note(c, task_id: str, prefix: str) -> str:
    for cm in reversed(kb.list_comments(c, task_id)):
        if cm.author == "qa" and cm.body.startswith(prefix):
            return cm.body[len(prefix):]
    return ""


def job_status(c, t) -> str:
    if t.status in ("blocked", "triage"):
        reason = block_reason(c, t.id) or ""
        head = reason.split("：", 1)[0]
        # 停住的原因開頭寫狀態（「等人決定：…」「失敗：…」「退回：你按了「停掉」」）；舊卡寫「人工停止」的也算退回（12-18 #32）
        return head if head in ("等人決定", "失敗", "退回") else ("退回" if "人工停止" in reason else "等人決定")
    if t.status == "running":  # 流程寫了最終狀態、還沒收尾的那幾秒
        noted = last_note(c, t.id, "狀態：")
        return noted if noted in ("完成", "等人決定", "失敗") else "處理中"
    return CARD_TO_JOB.get(t.status, t.status)


PLACEHOLDER = "固定流程（qa_runner 認領）"


def has_fields(f: dict) -> bool:
    return any(f.get(k) for k in FIELDS) or (f.get("背景") or "") not in ("", PLACEHOLDER)


def job_fields(c, job: str) -> Optional[dict]:
    """這張工單的欄位和背景：最新一張還有內容的卡（12-18 以前重跑開的卡是空的，往前找）。"""
    for t in job_cards(c, job):
        f = parse_body(t.body)
        if has_fields(f):
            return f
    return None


def job_summary(c, t) -> dict:
    f = parse_body(t.body)
    if not has_fields(f):  # 舊的空卡：用前面那張的內容（只有壞掉的工單多查一次）
        f = job_fields(c, job_of(t)) or f
    result = t.result if t.status == "done" else (block_reason(c, t.id) if t.status in ("blocked", "triage") else "") or last_note(c, t.id, "結果：")
    return {
        "id": job_of(t), "url": f"hermes://kanban/{BOARD}/{t.id}#{job_of(t)}", "card": t.id,
        "工單": (t.title or "").removeprefix("【工單】"), "狀態": job_status(c, t),
        "要做什麼": f.get("要做什麼", ""), "模組": [m for m in f.get("模組", "").split(",") if m],
        "頁面": f.get("頁面", ""), "負責員工": last_note(c, t.id, "負責：") or ("固定流程" if t.status == "running" else ""),
        "進度": last_note(c, t.id, "進度："), "還要幾分鐘": None, "背景": f.get("背景", ""), "結果": result or "",
        "派工來源": f.get("來源", ""), "派工者": f.get("派工者", ""),
        "建立": _iso(t.created_at or 0),
        # 這一次開始跑的時間（重跑時會更新；建立是第一次開單，12-18：重跑的卡寫「12/16 14:17 → 10:31」）
        "開始": _iso(t.started_at) if t.started_at else "",
        "更新": _iso(t.completed_at or t.started_at or t.created_at or 0),
    }


def job_open(c, a: dict) -> dict:
    job = new_job_id()
    f = {"要做什麼": a.get("kind") or "其他", "模組": a.get("module", ""), "頁面": a.get("page", ""),
         "來源": a.get("source", ""), "派工者": a.get("by", ""), "背景": a.get("background", "")}
    status = a.get("status") or "待接單"
    card = kb.create_task(c, title=f"【工單】{a['title']}"[:200], body=make_body(job, f), assignee=LANE, created_by="qa",
                          idempotency_key=f"qa-job:{job}:0", initial_status="blocked" if status == "等人決定" else "running")
    if status == "等人決定":
        kb.add_comment(c, card, "qa", "狀態：等人決定")
    return job_summary(c, kb.get_task(c, card))


def job_update(c, job: str, a: dict) -> bool:
    cards = job_cards(c, job)
    if not cards:
        return False
    t = cards[0]
    for key, prefix in (("progress", "進度："), ("result", "結果："), ("owner", "負責：")):
        if a.get(key):
            kb.add_comment(c, t.id, "qa", prefix + a[key][:4000])
    st = a.get("status")
    if st:
        kb.add_comment(c, t.id, "qa", "狀態：" + st)
        # 卡在跑：最終狀態由 run_job 收尾決定（它握著認領）；卡沒在跑（排隊中、停住）才在這裡直接改
        if t.status != "running":
            if st == "完成" and t.status != "done":
                kb.complete_task(c, t.id, result=a.get("result") or "完成", summary=a.get("result") or "完成")
            elif st in ("等人決定", "失敗") and t.status not in ("blocked", "triage", "done"):
                kb.block_task(c, t.id, reason=f"{st}：{a.get('result') or a.get('progress') or ''}"[:900])
            elif st == "退回":
                kb.archive_task(c, t.id)
            elif st == "待接單":
                resume(c, t.id)
    return True


def job_list(c, status: str) -> list:
    out = []
    for t in kb.list_tasks(c, include_archived=status in ("退回", "all")):
        if not is_lane(t) or (t.title or "").startswith(AI_TITLE) or not job_of(t):
            continue
        s = job_summary(c, t)
        if status == "all" or s["狀態"] == status:
            out.append(s)
    # 同一張工單重跑會有好幾張卡：只留最新的
    seen, uniq = set(), []
    for s in sorted(out, key=lambda x: x["建立"], reverse=True):
        if s["id"] not in seen:
            seen.add(s["id"])
            uniq.append(s)
    return uniq


def adopt(c) -> list:
    """指派留空的 ready 卡（人在看板新增的、看板化初期的舊卡）→ 補指派 qa-runner；沒有 `工單：` 那行的補上工單 id。
    指派給員工的不碰：那是人要 AI 做的（Hermes 照常派）。回做了什麼。"""
    did = []
    for t in kb.list_tasks(c, status="ready"):
        title = t.title or ""
        if t.assignee or title.startswith(AI_TITLE) or title.startswith(Q_TITLE):
            continue
        try:
            kb.assign_task(c, t.id, LANE)
        except RuntimeError:  # 剛好被認領走
            continue
        if job_of(t):
            did.append(f"{t.id} 補指派 {LANE}")
        else:
            job = new_job_id()
            f = parse_body(t.body)
            f.setdefault("來源", "Hermes 看板")
            kb.edit_task(c, t.id, body=make_body(job, f))
            if not title.startswith("【工單】"):
                kb.edit_task(c, t.id, title=f"【工單】{title}"[:200])
            did.append(f"{t.id} 收進來當工單 {job}（指派 {LANE}）")
    return did


# ---- 問題（取代 Notion 問題卡；scripts/jobs/question_card.mjs 在 QA_QUEUE=kanban 時改走這裡）----
# 問題＝工單卡上一則作者 qa-question 的留言（第一行「問題：…」，後面幾行是欄位）；卡號 QC-<留言 id>。
# 回答＝這則問題之後第一則「人」的留言（作者不是 qa 開頭、不是員工 profile）；人在看板留言＋unblock 就是回答。
# 找不到工單的問題（舊的探索、發 issue…）開一張 blocked 的【問題】卡掛著。
Q_AUTHOR = "qa-question"
Q_TITLE = "【問題】"
PROFILES = ("qa", "qaflow", "qadefect", "qadocs", "qachief", "qaexplorer")  # qa＝12-02 起唯一的 QA profile；其他是舊的


def _is_human(author: str) -> bool:
    return bool(author) and not author.startswith("qa") and author not in PROFILES


def _job_in(*texts) -> Optional[str]:
    for s in texts:
        m = JOB_RE.search((s or "").replace("-", ""))
        if m:
            return m.group(0)
    return None


def resume(c, card: str) -> bool:
    """讓停住的卡重新排隊（runner 會再認領）。blocked → unblock；triage（Hermes：同一個原因 unblock 後又停住 2 次，
    BLOCK_RECURRENCE_LIMIT）→ specify_triage_task 移到 todo → recompute_ready 升回 ready。"""
    t = kb.get_task(c, card)
    if not t:
        return False
    if t.status == "blocked":
        return bool(kb.unblock_task(c, card))
    if t.status == "triage":
        ok = bool(kb.specify_triage_task(c, card, author="qa"))
        kb.recompute_ready(c)
        return ok
    return False


def q_open(c, a: dict) -> dict:
    fields = {k: a.get(k, "") for k in ("type", "why", "blocks", "options", "fallback", "who", "module", "page", "key", "role")}
    # 同一件事還在等回覆不重開（跟 Notion 版一樣看 key）
    if fields["key"]:
        for q in q_list(c, "等回覆"):
            if q["key"] == fields["key"]:
                return {"created": False, "card": q}
    job = _job_in(fields["key"], fields["blocks"])
    cards = job_cards(c, job) if job else []
    if cards:
        card = cards[0].id
    else:
        card = kb.create_task(c, title=f"{Q_TITLE}{a['question']}"[:200], body=f"要人回答：{a['question']}", created_by="qa",
                              initial_status="blocked")
    body = "\n".join([f"問題：{a['question']}"] + [f"{k}：{v}" for k, v in fields.items() if v])
    cid = kb.add_comment(c, card, Q_AUTHOR, body)
    return {"created": True, "card": next(q for q in q_list(c, "all") if q["id"] == f"QC-{cid}")}


def q_list(c, status: str = "等回覆") -> list:
    out = []
    for t in kb.list_tasks(c, include_archived=True):
        comments = kb.list_comments(c, t.id)
        for i, cm in enumerate(comments):
            if cm.author != Q_AUTHOR:
                continue
            lines = cm.body.split("\n")
            f = dict(line.partition("：")[::2] for line in lines[1:] if "：" in line)
            later = comments[i + 1:]
            ans = next((x for x in later if _is_human(x.author) or (x.author == "qa-answer" and x.body.startswith(f"QC-{cm.id}："))), None)
            closed = any(x.author == "qa-answer" and x.body == f"QC-{cm.id} 不用了" for x in later)
            st = "不用了" if closed else ("已回答" if ans else "等回覆")
            if status not in ("all", st):
                continue
            answer = (ans.body.split("：", 1)[1] if ans and ans.author == "qa-answer" else ans.body if ans else "")
            out.append({"id": f"QC-{cm.id}", "pageId": t.id, "card": t.id, "job": job_of(t), "url": f"hermes://kanban/{BOARD}/{t.id}",
                        "type": f.get("type", ""), "status": st, "who": f.get("who", "使用者"), "module": f.get("module", ""),
                        "page": f.get("page", ""), "question": lines[0].removeprefix("問題："), "why": f.get("why", ""),
                        "blocks": f.get("blocks", ""), "options": [o for o in f.get("options", "").split("|") if o],
                        "fallback": f.get("fallback", ""), "answer": answer, "key": f.get("key", ""), "role": f.get("role", ""),
                        "created": _iso(cm.created_at or 0)})
    return out


def q_answer(c, qid: str, choice: str, note: str = "", close: bool = False) -> Optional[dict]:
    q = next((x for x in q_list(c, "all") if x["id"] == qid), None)
    if not q:
        return None
    kb.add_comment(c, q["card"], "qa-answer", f"{qid} 不用了" if close else f"{qid}：{choice}{('｜' + note) if note else ''}")
    t = kb.get_task(c, q["card"])
    if t and (t.title or "").startswith(Q_TITLE):
        # 獨立的【問題】卡（沒掛工單）：沒有流程要接著跑，送回 ready 只會一直掛著沒人接 → 答完（或不用了）就收掉
        if t.status in ("blocked", "triage", "ready"):
            kb.complete_task(c, t.id, result=f"{qid}：{'不用了' if close else choice}", summary="問題已回答" if not close else "不用了")
    elif not close and t:
        resume(c, t.id)  # 答了就讓流程接著跑（runner 會再認領）
    return next(x for x in q_list(c, "all") if x["id"] == qid)


def pending_answer(c, card: str, key_prefix: str) -> Optional[dict]:
    """這張卡上 key 開頭是 key_prefix、已回答、還沒被流程用掉的問題（用掉＝之後有 qa-used 留言）。"""
    comments = kb.list_comments(c, card)
    used = {x.body for x in comments if x.author == "qa-used"}
    for q in reversed(q_list(c, "已回答")):
        if q["card"] == card and q["key"].startswith(key_prefix) and q["id"] not in used:
            return q
    return None


def claim(c, card: str, ttl: int) -> Optional[dict]:
    lock = lock_for(card)
    t = kb.claim_task(c, card, ttl_seconds=ttl, claimer=lock)
    return card_json(t) if t else None


def heartbeat(c, card: str, lock: str, ttl: int) -> bool:
    return bool(kb.heartbeat_claim(c, card, ttl_seconds=ttl, claimer=lock))


def _owned_run(c, card: str, lock: str) -> Optional[int]:
    t = kb.get_task(c, card)
    if not t or t.status != "running" or t.claim_lock != lock:
        return None
    return t.current_run_id


def complete(c, card: str, lock: str, summary: str) -> bool:
    run = _owned_run(c, card, lock)
    if run is None:
        return False
    return bool(kb.complete_task(c, card, result=summary or "完成", summary=summary or "完成", expected_run_id=run))


def block(c, card: str, reason: str, lock: Optional[str] = None) -> bool:
    run = _owned_run(c, card, lock) if lock else None
    if lock and run is None:
        return False
    return bool(kb.block_task(c, card, reason=reason, expected_run_id=run))


ASK_RULES = """

=== 交回方式（一定要照做）===
做完用 kanban_complete 交回：summary 和 result 都只放上面要求的那一行答案（不要加說明、不要 markdown）。
拿不定、需要人決定時用 kanban_block，reason 寫清楚要人選什麼。不要開新卡（不要用 kanban_create）。"""


def ask_create(c, profile: str, title: str, body: str, from_card: Optional[str], timeout: int, workdir: Optional[str]):
    card = kb.create_task(c, title=f"【AI 判斷】{title}"[:120], body=body + ASK_RULES, assignee=profile, created_by="qa",
                          creator_task_id=from_card, max_runtime_seconds=timeout,
                          workspace_kind="dir" if workdir else None, workspace_path=workdir)
    return kb.get_task(c, card)


def pid_alive(pid: int) -> bool:
    f = getattr(kb, "_pid_alive", None)
    if f:
        return bool(f(pid))
    if os.name == "nt":  # Windows 不能用 os.kill(pid, 0)：sig 0 是 CTRL_C，會誤殺
        r = subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH"], capture_output=True, text=True)
        return str(pid) in r.stdout
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def kill_tree(pid: int) -> None:
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True)
        return
    try:
        os.killpg(os.getpgid(pid), 9)
    except OSError:
        try:
            os.kill(pid, 9)
        except OSError:
            pass


def keepalive(c, card: str, lock: str, pid: int, ttl: int, every: int) -> dict:
    """陪著 run_job 跑：每 every 秒心跳；run_job 結束就走；認領沒了（人工停止、被收回）就砍 run_job 整棵程序樹。
    另開一支程序做，因為流程裡很多步驟用 spawnSync，node 自己的計時器會被卡住。"""
    while True:
        if not pid_alive(pid):
            return {"ok": True, "why": "流程結束"}
        if not heartbeat(c, card, lock, ttl):
            kill_tree(pid)
            return {"ok": False, "why": "認領沒了（人工停止或被收回），已停掉流程"}
        time.sleep(every)


def _args(argv):
    out = {}
    for a in argv:
        if a.startswith("--"):
            k, _, v = a[2:].partition("=")
            out[k] = v
    return out


def main(argv) -> int:
    if not argv:
        print(__doc__)
        return 2
    cmd, a = argv[0], _args(argv[1:])
    ttl = int(a.get("ttl") or DEFAULT_TTL)
    say = lambda o: print(json.dumps(o, ensure_ascii=False))  # noqa: E731
    if cmd == "check":
        problems = check_problems()
        say({"ok": not problems, "missing": problems, "board": BOARD, "lane": LANE, "db": str(kb.kanban_db_path(board=BOARD))})
        return 0 if not problems else 2
    c = conn()
    job = (JOB_RE.search((a.get("job") or "").replace("-", "")) or [None])[0] if "job" in a else None
    if "job" in a and not job:
        say({"ok": False, "why": "--job 要 32 碼工單 id"})
        return 2
    if cmd == "enqueue":
        say(enqueue(c, job, a.get("title", "")))
        return 0
    if cmd == "find":
        t = find(c, job)
        say(card_json(t, c) if t else {"card": None})
        return 0 if t else 1
    if cmd == "ready":
        say([card_json(t) for t in qa_cards(c, status="ready")])
        return 0
    if cmd == "job-open":
        if not a.get("title"):
            say({"ok": False, "why": "job-open 要 --title"})
            return 2
        say(job_open(c, a))
        return 0
    if cmd == "job-show":
        cards = job_cards(c, job) if job else []
        say(job_summary(c, cards[0]) if cards else {"ok": False, "why": f"看板上找不到工單 {job}"})
        return 0 if cards else 1
    if cmd == "job-update":
        ok = job_update(c, job, a)
        say({"ok": ok} if ok else {"ok": False, "why": f"看板上找不到工單 {job}"})
        return 0 if ok else 1
    if cmd == "job-list":
        st = a.get("status") or "待接單"
        if st not in JOB_STATUSES + ("all",):
            say({"ok": False, "why": f"--status 只能是：{'、'.join(JOB_STATUSES + ('all',))}"})
            return 2
        say(job_list(c, st))
        return 0
    if cmd == "adopt":
        say({"did": adopt(c)})
        return 0
    if cmd == "q-open":
        if not a.get("question"):
            say({"ok": False, "why": "q-open 要 --question"})
            return 2
        say(q_open(c, a))
        return 0
    if cmd == "q-list":
        say(q_list(c, a.get("status") or "等回覆"))
        return 0
    if cmd in ("q-answer", "q-close"):
        q = q_answer(c, a.get("id", ""), a.get("choice", ""), a.get("note", ""), close=cmd == "q-close")
        say(q or {"ok": False, "why": f"找不到問題 {a.get('id')}"})
        return 0 if q else 3
    if cmd == "resume":
        ok = resume(c, a["card"])
        say({"ok": ok})
        return 0 if ok else 1
    if cmd == "q-pending":
        q = pending_answer(c, a["card"], a.get("key", ""))
        say(q or {"id": None})
        return 0 if q else 1
    if cmd == "q-used":
        kb.add_comment(c, a["card"], "qa-used", a["id"])
        say({"ok": True})
        return 0
    if cmd == "ask":
        # AI 判斷點的子卡：指派給員工 profile，Hermes 叫醒它；不設 parents（parent 沒 done 子卡不能被認領）
        with open(a["body-file"], encoding="utf-8") as f:
            body = f.read()
        t = ask_create(c, a["profile"], a.get("title") or "AI 判斷", body, a.get("from-card") or None,
                       int(a.get("timeout") or 300), a.get("workdir") or None)
        say(card_json(t))
        return 0
    if cmd == "cancel":
        t = kb.get_task(c, a["card"])
        # --if=ready：只在還沒被員工接走時才停（沒人認領 → 退回 oneshot 用；已經在做就讓它做完）
        want = a.get("if")
        ok = bool(t) and t.status not in ("done", "blocked") and (not want or t.status == want) and bool(kb.block_task(c, t.id, reason=a.get("reason") or "呼叫端不等了"))
        say({"ok": ok})
        return 0 if ok else 1
    if cmd == "claim":
        r = claim(c, a["card"], ttl)
        say(r or {"ok": False, "why": "沒搶到（已被認領或不是 ready）"})
        return 0 if r else 1
    if cmd == "heartbeat":
        ok = heartbeat(c, a["card"], a["lock"], ttl)
        say({"ok": ok})
        return 0 if ok else 1
    if cmd == "keepalive":
        r = keepalive(c, a["card"], a["lock"], int(a["pid"]), ttl, int(a.get("every") or 60))
        say(r)
        return 0 if r["ok"] else 1
    if cmd == "complete":
        ok = complete(c, a["card"], a["lock"], a.get("summary", ""))
        say({"ok": ok})
        return 0 if ok else 1
    if cmd == "block":
        ok = block(c, a["card"], a.get("reason") or "等人決定", a.get("lock"))
        say({"ok": ok})
        return 0 if ok else 1
    if cmd == "stop":
        t = find(c, job)
        ok = bool(t) and bool(kb.block_task(c, t.id, reason=a.get("reason") or "退回：你按了「停掉」"))
        say({"ok": ok, "card": t.id if t else None})
        return 0 if ok else 1
    if cmd == "release-stale":
        say({"released": kb.release_stale_claims(c)})
        return 0
    if cmd == "list":
        say([{**card_json(t), "assignee": t.assignee, "body": t.body, "created_at": t.created_at, "started_at": t.started_at}
             for t in kb.list_tasks(c)])
        return 0
    if cmd == "show":
        t = kb.get_task(c, a["card"])
        say(card_json(t, c) if t else {"card": None})
        return 0 if t else 1
    say({"ok": False, "why": f"不認得的指令 {cmd}"})
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
