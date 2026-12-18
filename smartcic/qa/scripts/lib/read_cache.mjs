// 同一個程序裡，同一份資料（整個資料夾的 metadata、全部測試檔的檔頭）短時間內只讀一次。
// 12-18：以前 modules.mjs、flows.mjs 各自 5 秒快取，catalog 又直接叫 metaPages 不經快取；容器裡（資料夾掛自 Windows）
// 讀一次 1～2 秒，開一張單讀了十幾次＝30 秒（#4、#28 的根本原因）。讀檔的地方用 memo，寫檔的地方用 forget。
//   memo(name, key, fn)   name 一種資料一個名字；key 區分不同資料夾
//   forget(...names)      寫了檔就叫，下次重讀（catalog 是從 metadata、頁面物件組出來的，寫的人要連它一起 forget）
const TTL_MS = 60_000; // 頁面 metadata、測試檔頭都是人／流程偶爾改的，60 秒夠新；同程序裡改了會 forget
const store = new Map();

export function memo(name, key, fn) {
  const k = `${name}|${key}`;
  const hit = store.get(k);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = fn();
  store.set(k, { at: Date.now(), value }); // 讀完才記時間：讀得慢也不會一讀完就過期
  return value;
}

export function forget(...names) {
  for (const k of [...store.keys()]) if (names.some((n) => k.startsWith(`${n}|`))) store.delete(k);
}
