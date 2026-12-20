// 学生証の文字認識の結果と、登録情報を照らし合わせる(Firebase・Geminiには触らない部分。試験しやすいように分けてある)
const norm = s => String(s == null ? '' : s).normalize('NFKC').replace(/[\s\u3000]/g, '');

// 編集距離(何文字ちがうか)
function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

// 日本の時間で「今年度(4月1日〜翌年3月31日)」の始まりの日
function yearStart(now) {
  const j = new Date(now.getTime() + 9 * 3600e3); // 日本時間
  const y = j.getUTCFullYear(), m = j.getUTCMonth() + 1;
  return Date.UTC(m >= 4 ? y : y - 1, 3, 1) - 9 * 3600e3;
}

// 発行日の文字(「2026-04-01」「2026年4月1日」など)を、日付にする
function parseDate(s) {
  const t = norm(s);
  const m = t.match(/(\d{4})[-\/年.](\d{1,2})[-\/月.](\d{1,2})/);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return Date.UTC(y, mo - 1, d) - 9 * 3600e3;
}

// ocr: {sid,name,issued} / user: users の書類 / 戻り値: {verified, problems[], ocr}
function judge(ocr, user, now) {
  now = now || new Date();
  const o = {
    sid: ocr && ocr.sid ? norm(ocr.sid) : '',
    name: ocr && ocr.name ? norm(ocr.name) : '',
    issued: ocr && ocr.issued ? String(ocr.issued).slice(0, 20) : ''
  };
  const problems = [];
  if (!o.sid && !o.name && !o.issued) return { verified: false, problems: ['read'], ocr: o };
  // 学籍番号: 7桁で、完全に一致
  if (!/^\d{7}$/.test(o.sid) || o.sid !== norm(user.sidKey || user.sid)) problems.push('sid');
  // 氏名: 1文字までのちがいはOK(旧字体と新字体など)。登録が2文字以下のときは、完全に一致
  const reg = norm((user.last || '') + (user.first || ''));
  const limit = reg.length <= 2 ? 0 : 1;
  if (!o.name || !reg || lev(o.name, reg) > limit) problems.push('name');
  // 発行日: 今年度のものだけ有効(未来の日付はだめ。1日の余裕あり)
  const dt = parseDate(o.issued);
  if (dt == null || dt < yearStart(now) || dt > now.getTime() + 864e5) problems.push('date');
  return { verified: problems.length === 0, problems, ocr: o };
}

module.exports = { judge, lev, norm, parseDate, yearStart };
