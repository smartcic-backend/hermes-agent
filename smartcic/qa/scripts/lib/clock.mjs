// 給人看的時間一律用這支（12-18 單一入口）：照 TZ（沒設＝Asia/Taipei）排，不看程式自己在哪個時區跑。
// 以前各處用 toTimeString()／getHours()／toLocaleString()，容器裡沒設 TZ 的程式就寫成 UTC（畫面整排 02:34）。
//   stamp(d) → '2026-12-18 10:34:49'   hm(d) → '10:34'   hms(d) → '10:34:49'
// d 可以是 Date、毫秒數或日期字串；不給＝現在
const zone = () => process.env.TZ || 'Asia/Taipei';
const toDate = (d) => (d === undefined ? new Date() : d instanceof Date ? d : new Date(d));
export const stamp = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: zone(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(toDate(d));
export const hms = (d) => stamp(d).slice(11, 19);
export const hm = (d) => stamp(d).slice(11, 16);
// 今天（照 TZ）：'2026-12-18'；offsetDays 往後幾天（負的往前）。以前 4 支各自寫「+8 小時再 toISOString」，
// 探索填日期欄位直接用 UTC（台灣早上 8 點前會填成昨天）
export const today = (offsetDays = 0) => stamp(Date.now() + offsetDays * 86400000).slice(0, 10);
