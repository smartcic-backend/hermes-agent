"""看板 db 每天備份（12-02，搬 fork：工單、問題、AI 判斷子卡全在 Hermes 看板，db 掉了＝工單全沒了）。

用 SQLite 線上備份（sqlite3.Connection.backup），不直接 cp：看板 db 是 WAL 模式，跑著的時候 cp 會拿到不完整的檔。
每次也順便備份頁面知識資料夾 系統知識/頁面/（qa 專案根目錄底下；伺服器上頁面知識只有這一份），
整個資料夾連同裡面的 .git（本機版本紀錄）一起打包成 knowledge-<日期時間>.zip，放同一個 QA_BACKUP_DIR。
資料夾不在就印一行、跳過（不算失敗）。兩樣各備各的：一樣失敗不會擋另一樣。

  python -I scripts/runner/kanban_backup.py                      備份一次就結束
  python -I scripts/runner/kanban_backup.py --every=86400        每天一次、一直跑（scripts/jobs/daemons.mjs 顧）

環境變數：
  QA_BOARD           看板名稱，預設 qa（db 位置問 Hermes，要用 HERMES_PYTHON 跑）
  QA_BACKUP_DIR      備份放哪（要在 HERMES_HOME 以外的磁碟；沒設就不備份、印一行說明後結束）
  QA_BACKUP_KEEP     留幾份，預設 14（看板 db 跟頁面知識 zip 各自留這麼多份）
結束碼：0 備份好（或沒設 QA_BACKUP_DIR 跳過、頁面知識資料夾不在跳過）；1 看板 db 或頁面知識有一樣失敗。
"""
import datetime
import os
import sqlite3
import sys
import time
import zipfile
from pathlib import Path

# qa 專案根目錄＝scripts/ 的上一層
QA_ROOT = Path(__file__).resolve().parents[2]


def db_path():
    """看板 db 在哪由 Hermes 決定（看板全 profile 共用，不在 HERMES_HOME 底下）：跟認領工單的 kanban_adapter 問同一支。
    以前自己拿 HERMES_HOME 拼，排程跑在 qa profile 時就找錯，12-18～12-24 每天都沒備到（12-24）。"""
    sys.path.insert(0, str(Path(__file__).resolve().parent))  # python -I 不會自己加這個資料夾
    from kanban_adapter import BOARD, kb
    return kb.kanban_db_path(board=BOARD)


def knowledge_dir(root=QA_ROOT):
    return Path(root) / "系統知識" / "頁面"


def backup_knowledge_once(src_dir, dest_dir, keep=14, now=None):
    """把頁面知識資料夾（含 .git）打包成 knowledge-<日期時間>.zip、只留最新 keep 份。
    資料夾不在回 None（跳過）；成功回 zip 路徑。"""
    src_dir, dest_dir = Path(src_dir), Path(dest_dir)
    if not src_dir.is_dir():
        return None
    dest_dir.mkdir(parents=True, exist_ok=True)
    stamp = (now or datetime.datetime.now()).strftime("%Y%m%d-%H%M%S")
    out = dest_dir / f"knowledge-{stamp}.zip"
    tmp = out.with_suffix(".zip.part")  # 先寫暫存檔，寫完才改名：中途失敗不會留下半個 zip 被當成備份
    try:
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
            # os.walk 會走進 .git 這種點開頭的資料夾；zip 裡的路徑從「頁面/」開始
            for d, _dirs, files in os.walk(src_dir):
                for name in files:
                    f = Path(d) / name
                    z.write(f, (Path(src_dir.name) / f.relative_to(src_dir)).as_posix())
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    tmp.replace(out)
    old = sorted(dest_dir.glob("knowledge-*.zip"))[:-keep] if keep > 0 else []
    for f in old:
        f.unlink(missing_ok=True)
    return out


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
        ok = run_once(dest, keep)
        if not every:
            return 0 if ok else 1
        time.sleep(every)


def run_once(dest, keep, db=None, kdir=None):
    """看板 db 跟頁面知識各備一次，各自印結果；有一樣失敗就回 False。"""
    ok = True
    try:
        out = backup_once(db or db_path(), dest, keep)
        print(f"[kanban_backup] {datetime.datetime.now():%Y-%m-%d %H:%M} 備份好：{out}", flush=True)
    except Exception as e:  # noqa: BLE001 — 印出原因，下一輪再試；不擋頁面知識備份
        print(f"[kanban_backup] 備份失敗：{e}", flush=True)
        ok = False
    src = kdir or knowledge_dir()
    try:
        out = backup_knowledge_once(src, dest, keep)
        if out is None:
            print(f"[kanban_backup] 沒有頁面知識資料夾 {src}，跳過", flush=True)
        else:
            print(f"[kanban_backup] {datetime.datetime.now():%Y-%m-%d %H:%M} 頁面知識備份好：{out}", flush=True)
    except Exception as e:  # noqa: BLE001 — 印出原因，下一輪再試
        print(f"[kanban_backup] 頁面知識備份失敗：{e}", flush=True)
        ok = False
    return ok


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
