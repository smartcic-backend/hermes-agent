# AI 產生測試的規則（Playwright Test Agents 專用）

> 給 `.claude/agents/playwright-test-planner.md`、`playwright-test-generator.md` 讀的專案規則。
> **為什麼放在這裡而不是直接寫在 agent 檔裡**：agent 檔是 `npx playwright init-agents` 產生的，
> 升級 Playwright 重新執行那個指令會整個覆蓋，寫在裡面的規則會無聲無息消失。放在這裡不會被覆蓋，
> agent 檔只留一行「先讀這份」；被覆蓋時只要把那一行補回去（`CLAUDE.md` 也有記這件事）。
> 這些規則都是 2026-10-02 比較試驗實際踩到的問題：AI 產出的測試在本專案正式環境跑不過。

## Rules for both planner and generator

- **Read the page's context first**: open the page's metadata `系統知識/頁面/<模組>/<頁名>.json` (網址、畫面、API、連結) and read its 操作說明 (the 文件中心 doc with the same page name)
  (manual) and the answered questions (`node scripts/jobs/question_card.mjs list --status=已回答`). Business rules found in
  neither must NOT be guessed — open a question (`scripts/jobs/question_card.mjs`) instead.
- **Seed**: `seedFile: tests/specs/auth.setup.ts` with `project: agents-setup` (logs in once from `.env`
  and saves the login state).
- **URLs: relative paths only**, e.g. `/assetsmanager/#/assetsManager/userIpAllotment/apply`. Never write `http://...`
  or an IP address — `baseURL` comes from `.env` (`TEST_BASE_URL`).
- **No login steps** in plans or tests (tests reuse the saved login).
- **No positional locators**: no `.nth(n)`, no `.first()`/`.last()` used to pick among identical elements, no CSS
  `:nth-child`. Prefer `getByRole(role, { name })`, `getByPlaceholder`, `getByLabel`. For icon-only buttons with no
  accessible name, use a structural CSS selector scoped to a named container (e.g. `.AdvanceFilter button.el-button.is-text`).
- **Data-independent expectations**: no hard-coded row counts, IDs or names. Read sample values at runtime and
  assert rules (every row contains the filter value, filtered total <= unfiltered total, etc.).
- **Read-only** unless the task explicitly says otherwise: do not click 送出/核可/儲存/刪除/退回/確認配發/新增/匯出/上傳.
- **Writes must be verified by reading back the business result**, not by the HTTP status alone: after create / update /
  enable / pause / delete, GET the record (or list) again and assert the field actually changed (status is `active`,
  description is the new value, deleted record no longer appears). "Selected parameter X" means the saved record
  references X, not that it happens to use the same arguments. (11-12 自測S23)
- **When extending an existing test, keep every existing step and assertion** (e.g. F31's 改 → 讀回, 刪除後查不到); add new
  steps around them. Cleanup in `finally` still asserts its status. Removing a check needs the user's OK. (11-12 自測S23)

## Planner only

- Plans go to `系統知識/測試計畫/` (old plans archived in `封存/specs/`); planned test files under `tests/specs/<page>/`.
- For every step that reloads data (確認 / 搜尋 / 清除 / tab switch / 關閉此標籤), note which network request it fires
  (use `browser_network_requests`) so the generator can wait for that response.

## Generator only

- **If a Page Object exists for the page (`pom/pages/<頁名>頁.ts`, listed in the page metadata's `連結.頁面物件`), the test MUST use it
  and contain no locators at all** (no `page.locator` / `getBy*` / `page.goto` / `waitForResponse` in the test file).
  Waiting and locators are already handled inside the Page Object (`pom/lib/ListPage.ts`). This is what made generated
  tests pass reliably in the 2026-10-02 trial; tests with self-invented locators failed.
- Only when no Page Object exists, write locators yourself following the rules above, and **wait before reading**:
  after any action that reloads data, wait for the query response (`page.waitForResponse(...)` started *before* the
  click) or use a web-first assertion (`toHaveText`, `expect.poll`) before reading text/counts. Never call
  `innerText()` / `textContent()` right after such a click. No `waitForTimeout`.
- Write generated tests under `tests/specs/<page>/`.
- "Verified in the browser" is not done: your MCP browser can still differ from the real runner. The caller will run
  `node scripts/pom-gen/check_generated_tests.mjs --run`; only a passing result counts.
