const express = require('express');
const cors    = require('cors');
const path    = require('path');
const db      = require('./database');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── 헬퍼 ──────────────────────────────────────────────────────
function ym(dateStr) { return dateStr ? dateStr.slice(0, 7) : ''; }
function nextId(table) {
  const id = db.get(`_nextId.${table}`).value();
  db.set(`_nextId.${table}`, id + 1).write();
  return id;
}

// ── 거래 내역 ──────────────────────────────────────────────────

app.get('/api/transactions', (req, res) => {
  const { year_month, type } = req.query;
  let rows = db.get('transactions').value();
  if (year_month) rows = rows.filter(t => ym(t.date) === year_month);
  if (type)       rows = rows.filter(t => t.type === type);
  res.json(rows.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id));
});

app.post('/api/transactions', (req, res) => {
  const { date, type, category, amount, memo } = req.body;
  if (!date || !type || !category || !amount)
    return res.status(400).json({ error: '필수 항목 누락' });
  const id = nextId('transactions');
  const record = { id, date, type, category, amount: Math.abs(parseInt(amount)), memo: memo || '' };
  db.get('transactions').push(record).write();
  res.json({ id });
});

app.put('/api/transactions/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const { date, type, category, amount, memo } = req.body;
  db.get('transactions').find({ id })
    .assign({ date, type, category, amount: Math.abs(parseInt(amount)), memo: memo || '' })
    .write();
  res.json({ ok: true });
});

app.delete('/api/transactions/:id', (req, res) => {
  db.get('transactions').remove({ id: parseInt(req.params.id) }).write();
  res.json({ ok: true });
});

// ── 예산 ──────────────────────────────────────────────────────

app.get('/api/budgets', (req, res) => {
  res.json(db.get('budgets').filter({ year_month: req.query.year_month }).value());
});

app.post('/api/budgets', (req, res) => {
  const { year_month, category, amount } = req.body;
  const existing = db.get('budgets').find({ year_month, category });
  if (existing.value()) {
    existing.assign({ amount: parseInt(amount) }).write();
  } else {
    db.get('budgets').push({ year_month, category, amount: parseInt(amount) }).write();
  }
  res.json({ ok: true });
});

// ── 카테고리 ──────────────────────────────────────────────────

app.get('/api/categories', (req, res) => {
  res.json(db.get('categories').value());
});

app.post('/api/categories', (req, res) => {
  const { name, type, color, parent } = req.body;
  if (db.get('categories').find({ name }).value())
    return res.status(400).json({ error: '이미 존재하는 카테고리' });
  const id = nextId('categories');
  db.get('categories').push({ id, name, type, color: color || '#94a3b8', parent: parent || null }).write();
  res.json({ id });
});

app.put('/api/categories/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const { name, type, color, parent } = req.body;
  // 이름 변경 시 하위 카테고리의 parent 참조도 업데이트
  const old = db.get('categories').find({ id }).value();
  if (old && old.name !== name) {
    db.get('categories').filter({ parent: old.name }).each(c => { c.parent = name; }).write();
    // 거래 내역의 카테고리명도 업데이트
    db.get('transactions').filter({ category: old.name }).each(t => { t.category = name; }).write();
    // 예산의 카테고리명도 업데이트
    db.get('budgets').filter({ category: old.name }).each(b => { b.category = name; }).write();
  }
  db.get('categories').find({ id }).assign({ name, type, color, parent: parent || null }).write();
  res.json({ ok: true });
});

app.delete('/api/categories/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const cat = db.get('categories').find({ id }).value();
  if (cat) {
    // 소분류도 함께 삭제
    db.get('categories').remove({ parent: cat.name }).write();
  }
  db.get('categories').remove({ id }).write();
  res.json({ ok: true });
});

// ── 자산 ──────────────────────────────────────────────────────

app.get('/api/assets', (req, res) => {
  const rows = db.get('assets').value()
    .slice().sort((a, b) => b.date.localeCompare(a.date));
  res.json(rows);
});

app.post('/api/assets', (req, res) => {
  const { date, name, asset_type, amount, memo } = req.body;
  if (!date || !name || !asset_type || amount === undefined)
    return res.status(400).json({ error: '필수 항목 누락' });
  const id = nextId('assets');
  const record = { id, date, name, asset_type, amount: parseInt(amount), memo: memo || '' };
  db.get('assets').push(record).write();
  res.json({ id });
});

app.put('/api/assets/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const { date, name, asset_type, amount, memo } = req.body;
  db.get('assets').find({ id })
    .assign({ date, name, asset_type, amount: parseInt(amount), memo: memo || '' })
    .write();
  res.json({ ok: true });
});

app.delete('/api/assets/:id', (req, res) => {
  db.get('assets').remove({ id: parseInt(req.params.id) }).write();
  res.json({ ok: true });
});

// ── 통계 ──────────────────────────────────────────────────────

app.get('/api/stats/monthly', (req, res) => {
  const rows = db.get('transactions').filter(t => ym(t.date) === req.query.year_month).value();
  const map = {};
  for (const t of rows) {
    const key = `${t.type}__${t.category}`;
    if (!map[key]) map[key] = { type: t.type, category: t.category, total: 0 };
    map[key].total += t.amount;
  }
  res.json(Object.values(map).sort((a, b) => b.total - a.total));
});

app.get('/api/stats/trend', (req, res) => {
  const map = {};
  for (const t of db.get('transactions').value()) {
    const m = ym(t.date);
    if (!map[m]) map[m] = { month: m, income: 0, expense: 0 };
    map[m][t.type] += t.amount;
  }
  res.json(Object.values(map).sort((a, b) => a.month.localeCompare(b.month)).slice(-12));
});

// ── Excel 내보내기 ─────────────────────────────────────────────

app.get('/api/export', async (req, res) => {
  const ExcelJS = require('exceljs');
  const { year_month } = req.query;
  const transactions = db.get('transactions')
    .filter(t => ym(t.date) === year_month).value()
    .sort((a, b) => a.date.localeCompare(b.date));

  const workbook = new ExcelJS.Workbook();
  const sheet    = workbook.addWorksheet(`${year_month} 가계부`);
  sheet.columns = [
    { header: '날짜',     key: 'date',     width: 14 },
    { header: '구분',     key: 'type',     width: 8 },
    { header: '카테고리', key: 'category', width: 18 },
    { header: '금액',     key: 'amount',   width: 16 },
    { header: '메모',     key: 'memo',     width: 30 },
  ];
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6366F1' } };

  for (const t of transactions) {
    sheet.addRow({ date: t.date, type: t.type === 'income' ? '수입' : '지출', category: t.category, amount: t.amount, memo: t.memo });
  }
  const inc = transactions.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const exp = transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  sheet.addRow({});
  sheet.addRow({ date: '합계', type: '수입', amount: inc });
  sheet.addRow({ date: '',     type: '지출', amount: exp });
  sheet.addRow({ date: '',     type: '잔액', amount: inc - exp });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="budget_${year_month}.xlsx"`);
  await workbook.xlsx.write(res);
  res.end();
});

// ── 설정 ──────────────────────────────────────────────────────

app.get('/api/settings', (req, res) => res.json(db.get('settings').value()));
app.post('/api/settings', (req, res) => {
  db.set('settings', { ...db.get('settings').value(), ...req.body }).write();
  res.json({ ok: true });
});

// ── 서버 시작 ─────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`\n✅ 가계부 서버 실행 중: http://localhost:${PORT}\n`));
