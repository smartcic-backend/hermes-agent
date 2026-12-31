// GitHub token（.env 的 GH_TOKEN）能不能改看板：健康檢查用（12-31 使用者：寫在 Hermes 裡，不要自己打指令查）。
// Issue 重測驗完要把看板改成「問題修正／QC完成」，classic token 要有 project（只有 read:project 只能讀）。
// gh 在容器裡沒登入（gh auth status 會說沒登入），程式是拿 GH_TOKEN 去叫 GitHub，所以直接問 GitHub 這把 token 有哪些權限。
// fine-grained token 沒有權限清單可看（不回 x-oauth-scopes），只能說看不出來。

import { spawnSync } from 'node:child_process';

// 沒設 GH_TOKEN 時 gh 用自己登入的那把（本機 gh auth login 過的）：拿來問權限，不印出來
const ghLogin = () => { const r = spawnSync(process.env.GH_BIN || 'gh', ['auth', 'token'], { encoding: 'utf8', windowsHide: true, timeout: 15000 }); return r.status === 0 ? r.stdout.trim() : ''; };

const FIX = '到 GitHub 右上頭像 → Settings → Developer settings → Personal access tokens → Tokens (classic)，點進這台用的 token，勾「project」（上層那格），按 Update token；token 字串不變，.env 不用改';

/** 回健康檢查一項：{ ok, unknown?, note, fix? } */
export async function boardWriteCheck({ token = process.env.GH_TOKEN || ghLogin(), fetchFn = fetch } = {}) {
  if (!token) return { ok: false, note: '.env 沒有 GH_TOKEN，gh 也沒登入：讀不到看板、也改不了', fix: '在 smartcic/qa/.env 加 GH_TOKEN=<GitHub classic token，要勾 repo、project>' };
  const r = await fetchFn('https://api.github.com/user', { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
  if (r.status === 401) return { ok: false, note: 'GH_TOKEN 失效（GitHub 回 401：過期或被撤銷）', fix: '到 GitHub 重新產生 classic token（勾 repo、project），換掉 .env 的 GH_TOKEN' };
  if (!r.ok) return { ok: false, unknown: true, note: `GitHub 回 ${r.status}，這次看不出來` };
  const raw = r.headers.get('x-oauth-scopes');
  if (raw == null) return { ok: true, unknown: true, note: 'fine-grained token：看不出能不能改看板；要改的話，到 GitHub 把這把 token 的 Projects 設成 Read and write' };
  const scopes = raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (scopes.includes('project')) return { ok: true, note: '有 project 權限，Issue 重測驗完能改看板' };
  return { ok: false, note: `token 只有${scopes.includes('read:project') ? ' read:project（看板只能讀）' : '讀不到看板的權限'}：Issue 重測驗完改不了看板（問題修正／QC完成）`, fix: FIX };
}
