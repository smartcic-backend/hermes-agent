"""看板 db 每天備份（12-02，搬 fork：工單、問題、AI 判斷子卡全在 Hermes 看板，db 掉了＝工單全沒了）。

用 SQLite 線上備份（sqlite3.Connection.backup），不直接 cp：看板 db 是 WAL 模式，跑著的時候 cp 會拿到不完整的檔。
只用標準函式庫，誰的 Python 都能跑（容器裡用 HERMES_PYTHON）。

  python -I scripts/runner/kanban_backup.py                      備份一次就結束
  python -I scripts/runner/kanban_backup.py --every=86400        每天一次、一直跑（scripts/jobs/daemons.mjs 顧）

環境變數：
  HERMES_HOME        看板在 <HERMES_HOME>/kanban/boards/<QA_BOARD>/kanban.db（QA_BOARD 預設 qa）
  QA_BACKUP_DIR      備份放哪（要在 HERMES_HOME 以外的磁碟；沒設就不備份、印一行說明後結束）
  QA_BACKUP_KEEP     留幾份，預設 14
結束碼：0 備份好（或沒設 QA_BACKUP_DIR 跳過）；1 失敗。
"""
import datetime
import os
import sqlite3
import sys
import time
from pathlib import Path


def db_path(env=os.environ):
    home = Path(env.get("HERMES_HOME") or Path.home() / ".hermes")
    return home / "kanban" / "boards" / env.get("QA_BOARD", "qa") / "kanban.db"


def backup_once(src, dest_dir, keep=14, now=None):
    """備份一份 kanban-<日期時間>.db、檢查 integrity、只留最新 keep 份。回備份檔路徑。"""
    src, dest_dir = Path(src), Path(dest_dir)
    if not src.exists():
        raise FileNotFoundError(f"找不到看板 db：{src}")
    dest_dir.mkdir(parents=True, exist_ok=True)
    stamp = (now or datetime.datetime.now()).strftime("%Y%m%d-%H%M%S")
    out = dest_dir / f"kanban-{stamp}.db"
    tmp = out.with_suffix(".db.part")
    s = sqlite3.connect(f"file:{src}?mode=ro", uri=True)
    d = sqlite3.connect(tmp)
    try:
        s.backup(d)
        ok = d.execute("PRAGMA integrity_check").fetchone()[0]
    finally:
        d.close()
        s.close()
    if ok != "ok":
        tmp.unlink(missing_ok=True)
        raise RuntimeError(f"備份檔 integrity_check 沒過：{ok}")
    tmp.replace(out)
    old = sorted(dest_dir.glob("kanban-*.db"))[:-keep] if keep > 0 else []
    for f in old:
        f.unlink(missing_ok=True)
    return out


def main(argv):
    every = next((int(a.split("=", 1)[1]) for a in argv if a.startswith("--every=")), 0)
    dest = os.environ.get("QA_BACKUP_DIR")
    if not dest:
        print("[kanban_backup] 沒設 QA_BACKUP_DIR，不備份")
        # 被 daemons.mjs 顧著時不要馬上結束（會被當成掛掉一直重開）：沒設就睡著
        while every:
            time.sleep(every)
        return 0
    keep = int(os.environ.get("QA_BACKUP_KEEP", "14"))
    while True:
        try:
            out = backup_once(db_path(), dest, keep)
            print(f"[kanban_backup] {datetime.datetime.now():%Y-%m-%d %H:%M} 備份好：{out}", flush=True)
        except Exception as e:  # noqa: BLE001 — 印出原因，下一輪再試
            print(f"[kanban_backup] 備份失敗：{e}", flush=True)
            if not every:
                return 1
        if not every:
            return 0
        time.sleep(every)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
