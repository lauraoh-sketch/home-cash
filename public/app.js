'use strict';
const API = '';
let currentMonth = new Date().toISOString().slice(0, 7);
let categories   = [];
let currentType  = 'expense';
let assetFilter  = 'all';
let pieChart = null, barChart = null;

// ── 유틸 ──────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const fmt = n => '₩' + Number(n || 0).toLocaleString('ko-KR');

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2400);
}

async function api(path, options = {}) {
  const res = await fetch(API + path, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (!res.ok) { const t = await res.text(); throw new Error(t); }
  return res.json();
}

// ── 금액 콤마 포맷팅 ──────────────────────────────────────────
function attachAmtFormat(input) {
  input.addEventListener('input', function () {
    const raw = this.value.replace(/[^0-9]/g, '');
    this.value = raw ? parseInt(raw, 10).toLocaleString('ko-KR') : '';
  });
  input.addEventListener('blur', function () {
    const raw = this.value.replace(/[^0-9]/g, '');
    this.value = raw ? parseInt(raw, 10).toLocaleString('ko-KR') : '';
  });
}
function parseAmt(str) { return parseInt((str || '').replace(/[^0-9]/g, ''), 10) || 0; }

// 모든 .amt-input에 포맷팅 부착
document.querySelectorAll('.amt-input').forEach(attachAmtFormat);

// 설정 금액 필드도 동적으로 처리
function setAmtValue(id, val) {
  const el = $(id);
  if (!el) return;
  el.value = val ? parseInt(val).toLocaleString('ko-KR') : '';
}

// ── 월 네비게이션 ─────────────────────────────────────────────
function updateMonthLabel() {
  const [y, m] = currentMonth.split('-');
  $('currentMonthLabel').textContent = `${y}년 ${m}월`;
}
$('prevMonth').onclick = () => { shiftMonth(-1); };
$('nextMonth').onclick = () => { shiftMonth(+1); };
function shiftMonth(delta) {
  const d = new Date(currentMonth + '-01');
  d.setMonth(d.getMonth() + delta);
  currentMonth = d.toISOString().slice(0, 7);
  updateMonthLabel();
  loadCurrentPage();
}

// ── 페이지 전환 ───────────────────────────────────────────────
let activePage = 'dashboard';
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    activePage = btn.dataset.page;
    $('page-' + activePage).classList.add('active');
    loadCurrentPage();
  };
});
function loadCurrentPage() {
  if (activePage === 'dashboard')    loadDashboard();
  if (activePage === 'transactions') loadTransactions();
  if (activePage === 'budget')       loadBudgetPage();
  if (activePage === 'assets')       loadAssets();
  if (activePage === 'stats')        loadStats();
  if (activePage === 'settings')     loadSettings();
}

// ── 카테고리 헬퍼 ─────────────────────────────────────────────
function getCatObj(name) { return categories.find(c => c.name === name); }
function getCatDisplay(name) {
  const cat = getCatObj(name);
  if (!cat) return name;
  return cat.parent ? `${cat.parent} › ${cat.name}` : cat.name;
}
function parentCats(type) {
  return categories.filter(c => c.parent === null && (c.type === type || c.type === 'both'));
}
function childCats(parentName, type) {
  return categories.filter(c => c.parent === parentName && (c.type === type || c.type === 'both'));
}
function isSavingsCat(name) {
  const cat = getCatObj(name);
  return cat && (cat.parent === '저축/투자' || cat.name === '저축/투자');
}

// ── 대시보드 ──────────────────────────────────────────────────
async function loadDashboard() {
  const [stats, budgets, txns] = await Promise.all([
    api(`/api/stats/monthly?year_month=${currentMonth}`),
    api(`/api/budgets?year_month=${currentMonth}`),
    api(`/api/transactions?year_month=${currentMonth}`),
  ]);
  const income  = stats.filter(r => r.type === 'income').reduce((s, r) => s + r.total, 0);
  const expense = stats.filter(r => r.type === 'expense').reduce((s, r) => s + r.total, 0);
  const balance = income - expense;
  $('dash-income').textContent  = fmt(income);
  $('dash-expense').textContent = fmt(expense);
  $('dash-balance').textContent = fmt(balance);
  $('dash-balance').style.color = balance >= 0 ? 'var(--income)' : 'var(--expense)';
  const totalBudget = budgets.reduce((s, b) => s + b.amount, 0);
  $('dash-budget-rate').textContent = totalBudget > 0 ? Math.round(expense / totalBudget * 100) + '%' : '-';

  // 예산 진행바
  const list = $('budget-progress-list');
  if (!budgets.length) {
    list.innerHTML = '<p class="empty">예산을 설정해 주세요</p>';
  } else {
    list.innerHTML = budgets.map(b => {
      const spent = stats.find(r => r.type === 'expense' && r.category === b.category)?.total || 0;
      const pct   = Math.min(Math.round(spent / b.amount * 100), 100);
      const color = pct >= 90 ? '#ef4444' : pct >= 70 ? '#f59e0b' : '#10b981';
      return `<div class="budget-item">
        <div class="budget-item-header">
          <span>${getCatDisplay(b.category)}</span>
          <span>${fmt(spent)} / ${fmt(b.amount)} (${pct}%)</span>
        </div>
        <div class="progress-bar-bg"><div class="progress-bar-fill" style="width:${pct}%;background:${color}"></div></div>
      </div>`;
    }).join('');
  }

  // 최근 거래 5개
  const recent = $('recent-transactions');
  const top5 = txns.slice(0, 5);
  if (!top5.length) {
    recent.innerHTML = '<p class="empty">거래 내역이 없습니다</p>';
  } else {
    recent.innerHTML = top5.map(t => `
      <div class="recent-item">
        <div>
          <div class="recent-cat">${getCatDisplay(t.category)}</div>
          <div class="recent-meta">${t.date}${t.memo ? ' · ' + t.memo : ''}</div>
        </div>
        <div class="recent-amount ${t.type === 'income' ? 'amount-income' : 'amount-expense'}">
          ${t.type === 'income' ? '+' : '-'}${fmt(t.amount)}
        </div>
      </div>`).join('');
  }
}

// ── 거래 내역 ─────────────────────────────────────────────────
async function loadTransactions() {
  const type = $('filterType').value;
  let url = `/api/transactions?year_month=${currentMonth}`;
  if (type) url += `&type=${type}`;
  renderTransactions(await api(url));
}
$('filterType').onchange = loadTransactions;
$('filterSearch').oninput = function () {
  const q = this.value.toLowerCase();
  document.querySelectorAll('#transactions-tbody tr').forEach(tr => {
    tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
};

function renderTransactions(txns) {
  const tbody = $('transactions-tbody');
  if (!txns.length) { tbody.innerHTML = `<tr><td colspan="6" class="empty">거래 내역이 없습니다</td></tr>`; return; }
  tbody.innerHTML = txns.map(t => `
    <tr>
      <td>${t.date}</td>
      <td><span class="badge badge-${t.type}">${t.type === 'income' ? '수입' : '지출'}</span></td>
      <td>${getCatDisplay(t.category)}</td>
      <td class="${t.type === 'income' ? 'amount-income' : 'amount-expense'}" style="font-weight:600">
        ${t.type === 'income' ? '+' : '-'}${fmt(t.amount)}
      </td>
      <td style="color:var(--text-muted);font-size:.85rem">${t.memo || ''}</td>
      <td style="white-space:nowrap">
        <button class="btn-icon" title="수정" onclick="editTransaction(${t.id})">✏️</button>
        <button class="btn-icon del" title="삭제" onclick="deleteTransaction(${t.id})">🗑️</button>
      </td>
    </tr>`).join('');
}

$('exportExcel').onclick = () => { window.location.href = `/api/export?year_month=${currentMonth}`; };

// ── 거래 모달 ─────────────────────────────────────────────────
function openTxModal(type = 'expense') {
  $('modal-title').textContent = '거래 추가';
  $('edit-id').value = '';
  $('form-date').value = new Date().toISOString().slice(0, 10);
  $('form-amount').value = '';
  $('form-memo').value = '';
  $('link-asset-check').checked = false;
  $('savings-asset-fields').classList.add('hidden');
  setTxType(type);
  buildParentCatOptions(type);
  $('modal-overlay').classList.remove('hidden');
}
$('openAddModal').onclick = () => openTxModal();
$('closeModal').onclick   = () => $('modal-overlay').classList.add('hidden');
$('cancelModal').onclick  = () => $('modal-overlay').classList.add('hidden');

// 저축 체크박스
$('link-asset-check').onchange = function () {
  $('savings-asset-fields').classList.toggle('hidden', !this.checked);
};

document.querySelectorAll('.toggle-btn').forEach(btn => {
  btn.onclick = () => { setTxType(btn.dataset.type); buildParentCatOptions(btn.dataset.type); };
});

function setTxType(type) {
  currentType = type;
  document.querySelectorAll('.toggle-btn').forEach(b => b.classList.toggle('active', b.dataset.type === type));
}

function buildParentCatOptions(type) {
  const parents = parentCats(type);
  const pSel = $('form-parent-cat');
  pSel.innerHTML = parents.map(c => `<option value="${c.name}">${c.name}</option>`).join('');
  if (parents.length) buildSubCatOptions(parents[0].name, type);
  else $('form-sub-cat').innerHTML = '';

  pSel.onchange = () => {
    buildSubCatOptions(pSel.value, type);
    checkSavingsLink();
  };
  checkSavingsLink();
}

function buildSubCatOptions(parentName, type) {
  const children = childCats(parentName, type || currentType);
  const sSel = $('form-sub-cat');
  if (children.length) {
    sSel.style.display = '';
    sSel.innerHTML = children.map(c => `<option value="${c.name}">${c.name}</option>`).join('');
  } else {
    sSel.style.display = 'none';
    sSel.innerHTML = '';
  }
  sSel.onchange = checkSavingsLink;
  checkSavingsLink();
}

function getSelectedCat() {
  const sSel = $('form-sub-cat');
  if (sSel.style.display !== 'none' && sSel.value) return sSel.value;
  return $('form-parent-cat').value;
}

function checkSavingsLink() {
  const cat = getSelectedCat();
  $('savings-link-box').classList.toggle('hidden', !isSavingsCat(cat));
  if (!isSavingsCat(cat)) {
    $('link-asset-check').checked = false;
    $('savings-asset-fields').classList.add('hidden');
  }
}

$('transaction-form').onsubmit = async e => {
  e.preventDefault();
  const id       = $('edit-id').value;
  const category = getSelectedCat();
  const body = {
    date:     $('form-date').value,
    type:     currentType,
    category,
    amount:   parseAmt($('form-amount').value),
    memo:     $('form-memo').value,
  };
  if (!body.amount) { toast('금액을 입력해 주세요'); return; }

  if (id) {
    await api(`/api/transactions/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    toast('수정되었습니다');
  } else {
    const res = await api('/api/transactions', { method: 'POST', body: JSON.stringify(body) });
    toast('추가되었습니다');
    // 저축 → 자산 연동
    if ($('link-asset-check').checked) {
      const assetName = $('link-asset-name').value.trim() || category;
      const assetType = $('link-asset-type').value;
      await api('/api/assets', { method: 'POST', body: JSON.stringify({
        date: body.date, name: assetName, asset_type: assetType,
        amount: body.amount, memo: body.memo,
      })});
      toast('거래 + 자산 추가 완료!');
    }
  }
  $('modal-overlay').classList.add('hidden');
  loadCurrentPage();
};

async function editTransaction(id) {
  const txns = await api(`/api/transactions?year_month=${currentMonth}`);
  const t = txns.find(x => x.id === id);
  if (!t) return;
  $('modal-title').textContent = '거래 수정';
  $('edit-id').value = t.id;
  $('form-date').value = t.date;
  setTxType(t.type);
  buildParentCatOptions(t.type);
  // 카테고리 복원
  const cat = getCatObj(t.category);
  if (cat && cat.parent) {
    $('form-parent-cat').value = cat.parent;
    buildSubCatOptions(cat.parent, t.type);
    $('form-sub-cat').value = t.category;
  } else {
    $('form-parent-cat').value = t.category;
    buildSubCatOptions(t.category, t.type);
  }
  $('form-amount').value = t.amount.toLocaleString('ko-KR');
  $('form-memo').value   = t.memo || '';
  checkSavingsLink();
  $('modal-overlay').classList.remove('hidden');
}

async function deleteTransaction(id) {
  if (!confirm('삭제하시겠습니까?')) return;
  await api(`/api/transactions/${id}`, { method: 'DELETE' });
  toast('삭제되었습니다');
  loadCurrentPage();
}

// ── 예산 페이지 ───────────────────────────────────────────────
async function loadBudgetPage() {
  const [budgets, cats] = await Promise.all([
    api(`/api/budgets?year_month=${currentMonth}`),
    api('/api/categories'),
  ]);
  const budgetMap = {};
  budgets.forEach(b => budgetMap[b.category] = b.amount);
  const expCats = cats.filter(c => (c.type === 'expense' || c.type === 'both') && c.parent !== null);

  $('budget-form-list').innerHTML = expCats.map(c => {
    const dot = `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${c.color};margin-right:.4rem"></span>`;
    return `<div class="budget-row">
      <label>${dot}${c.parent ? c.parent + ' › ' : ''}${c.name}</label>
      <input type="text" class="amt-input" data-cat="${c.name}" placeholder="0" value="${budgetMap[c.name] ? budgetMap[c.name].toLocaleString('ko-KR') : ''}" />
    </div>`;
  }).join('');

  document.querySelectorAll('#budget-form-list .amt-input').forEach(attachAmtFormat);
}

$('saveBudgets').onclick = async () => {
  const inputs = document.querySelectorAll('#budget-form-list input');
  for (const inp of inputs) {
    const amt = parseAmt(inp.value);
    if (amt > 0) await api('/api/budgets', { method: 'POST', body: JSON.stringify({ year_month: currentMonth, category: inp.dataset.cat, amount: amt }) });
  }
  toast('예산이 저장되었습니다');
};

// ── 자산 현황 ─────────────────────────────────────────────────
const ASSET_TYPES = {
  cash:         '현금',
  deposit:      '예금/적금',
  stock:        '주식/펀드',
  real_estate:  '부동산',
  insurance:    '보험',
  other_asset:  '기타 자산',
  loan:         '대출',
  card_debt:    '카드 미결제',
  other_debt:   '기타 부채',
};
const DEBT_TYPES = new Set(['loan', 'card_debt', 'other_debt']);

async function loadAssets() {
  const assets = await api('/api/assets');
  const totalAsset = assets.filter(a => !DEBT_TYPES.has(a.asset_type)).reduce((s, a) => s + a.amount, 0);
  const totalDebt  = assets.filter(a =>  DEBT_TYPES.has(a.asset_type)).reduce((s, a) => s + a.amount, 0);
  $('asset-total').textContent = fmt(totalAsset);
  $('asset-debt').textContent  = fmt(totalDebt);
  const net = totalAsset - totalDebt;
  $('asset-net').textContent = fmt(net);
  $('asset-net').style.color = net >= 0 ? 'var(--income)' : 'var(--expense)';

  const filtered = assets.filter(a => {
    if (assetFilter === 'asset') return !DEBT_TYPES.has(a.asset_type);
    if (assetFilter === 'debt')  return  DEBT_TYPES.has(a.asset_type);
    return true;
  });

  const tbody = $('assets-tbody');
  if (!filtered.length) { tbody.innerHTML = `<tr><td colspan="6" class="empty">자산 내역이 없습니다</td></tr>`; return; }
  tbody.innerHTML = filtered.map(a => {
    const isDebt = DEBT_TYPES.has(a.asset_type);
    return `<tr>
      <td>${a.date}</td>
      <td style="font-weight:500">${a.name}</td>
      <td><span class="badge ${isDebt ? 'badge-debt' : 'badge-asset'}">${ASSET_TYPES[a.asset_type] || a.asset_type}</span></td>
      <td class="${isDebt ? 'amount-expense' : 'amount-income'}" style="font-weight:600">${fmt(a.amount)}</td>
      <td style="color:var(--text-muted);font-size:.85rem">${a.memo || ''}</td>
      <td style="white-space:nowrap">
        <button class="btn-icon" title="수정" onclick="editAsset(${a.id})">✏️</button>
        <button class="btn-icon del" title="삭제" onclick="deleteAsset(${a.id})">🗑️</button>
      </td>
    </tr>`;
  }).join('');
}

// 자산 탭 필터
document.querySelectorAll('.asset-tab').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.asset-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    assetFilter = btn.dataset.filter;
    loadAssets();
  };
});

// 자산 모달
$('openAssetModal').onclick = () => openAssetModal();
$('closeAssetModal').onclick  = () => $('asset-modal-overlay').classList.add('hidden');
$('cancelAssetModal').onclick = () => $('asset-modal-overlay').classList.add('hidden');

function openAssetModal(asset = null) {
  $('asset-modal-title').textContent = asset ? '자산 수정' : '자산 추가';
  $('asset-edit-id').value  = asset?.id || '';
  $('asset-date').value     = asset?.date || new Date().toISOString().slice(0, 10);
  $('asset-name').value     = asset?.name || '';
  $('asset-type').value     = asset?.asset_type || 'deposit';
  $('asset-amount').value   = asset ? asset.amount.toLocaleString('ko-KR') : '';
  $('asset-memo').value     = asset?.memo || '';
  $('asset-modal-overlay').classList.remove('hidden');
}

$('asset-form').onsubmit = async e => {
  e.preventDefault();
  const id  = $('asset-edit-id').value;
  const amt = parseAmt($('asset-amount').value);
  if (!amt) { toast('금액을 입력해 주세요'); return; }
  const body = {
    date:       $('asset-date').value,
    name:       $('asset-name').value,
    asset_type: $('asset-type').value,
    amount:     amt,
    memo:       $('asset-memo').value,
  };
  if (id) {
    await api(`/api/assets/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    toast('수정되었습니다');
  } else {
    await api('/api/assets', { method: 'POST', body: JSON.stringify(body) });
    toast('자산이 추가되었습니다');
  }
  $('asset-modal-overlay').classList.add('hidden');
  loadAssets();
};

async function editAsset(id) {
  const assets = await api('/api/assets');
  const a = assets.find(x => x.id === id);
  if (a) openAssetModal(a);
}

async function deleteAsset(id) {
  if (!confirm('삭제하시겠습니까?')) return;
  await api(`/api/assets/${id}`, { method: 'DELETE' });
  toast('삭제되었습니다');
  loadAssets();
}

// ── 통계 ─────────────────────────────────────────────────────
async function loadStats() {
  const [monthly, trend] = await Promise.all([
    api(`/api/stats/monthly?year_month=${currentMonth}`),
    api('/api/stats/trend'),
  ]);
  const expData = monthly.filter(r => r.type === 'expense');
  if (pieChart) pieChart.destroy();
  const palette = ['#6366f1','#10b981','#f59e0b','#ef4444','#3b82f6','#ec4899','#8b5cf6','#06b6d4','#84cc16','#f97316'];
  pieChart = new Chart($('pieChart'), {
    type: 'doughnut',
    data: { labels: expData.map(r => getCatDisplay(r.category)), datasets: [{ data: expData.map(r => r.total), backgroundColor: palette, borderWidth: 2 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } },
  });
  if (barChart) barChart.destroy();
  barChart = new Chart($('barChart'), {
    type: 'bar',
    data: {
      labels: trend.map(r => r.month),
      datasets: [
        { label: '수입', data: trend.map(r => r.income),  backgroundColor: '#d1fae5', borderColor: '#10b981', borderWidth: 2 },
        { label: '지출', data: trend.map(r => r.expense), backgroundColor: '#fee2e2', borderColor: '#ef4444', borderWidth: 2 },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top' } }, scales: { y: { beginAtZero: true } } },
  });
}

// ── 설정 ─────────────────────────────────────────────────────
async function loadSettings() {
  const [settings, cats] = await Promise.all([api('/api/settings'), api('/api/categories')]);
  categories = cats;
  $('setting-name').value = settings.name || '';
  setAmtValue('setting-income', settings.monthly_income);
  setAmtValue('setting-saving-goal', settings.saving_goal);
  renderCategoryTree(cats);
  buildNewCatParentSelect(cats);
}

function renderCategoryTree(cats) {
  const parents = cats.filter(c => c.parent === null);
  $('category-tree').innerHTML = parents.map(p => {
    const children = cats.filter(c => c.parent === p.name);
    const childHtml = children.length ? `
      <div class="cat-children">
        ${children.map(c => `
          <div class="cat-child-row">
            <span class="cat-dot" style="background:${c.color}"></span>
            <span class="cat-name">${c.name}</span>
            <span class="cat-type-badge">${c.type === 'income' ? '수입' : c.type === 'expense' ? '지출' : '공통'}</span>
            <button class="btn-icon" onclick="openCatEdit(${c.id})">✏️</button>
            <button class="btn-icon del" onclick="deleteCat(${c.id})">🗑️</button>
          </div>`).join('')}
      </div>` : '';
    return `<div class="cat-parent-group">
      <div class="cat-parent-row">
        <span class="cat-dot" style="background:${p.color}"></span>
        <span class="cat-name">${p.name}</span>
        <span class="cat-type-badge">${p.type === 'income' ? '수입' : p.type === 'expense' ? '지출' : '공통'}</span>
        <button class="btn-icon" onclick="openCatEdit(${p.id})">✏️</button>
        <button class="btn-icon del" onclick="deleteCat(${p.id})">🗑️</button>
      </div>
      ${childHtml}
    </div>`;
  }).join('');

  // 설정 페이지의 amt-input에 포맷팅
  document.querySelectorAll('#page-settings .amt-input').forEach(attachAmtFormat);
}

function buildNewCatParentSelect(cats) {
  const parents = cats.filter(c => c.parent === null);
  $('newCatParent').innerHTML = `<option value="">대분류로 추가</option>` +
    parents.map(p => `<option value="${p.name}">${p.name}</option>`).join('');
}

$('saveSettings').onclick = async () => {
  await api('/api/settings', { method: 'POST', body: JSON.stringify({
    name:           $('setting-name').value,
    monthly_income: parseAmt($('setting-income').value),
    saving_goal:    parseAmt($('setting-saving-goal').value),
  })});
  toast('저장되었습니다');
};

$('addCategory').onclick = async () => {
  const name   = $('newCatName').value.trim();
  const type   = $('newCatType').value;
  const parent = $('newCatParent').value || null;
  const color  = $('newCatColor').value;
  if (!name) { toast('카테고리 이름을 입력하세요'); return; }
  try {
    await api('/api/categories', { method: 'POST', body: JSON.stringify({ name, type, color, parent }) });
    $('newCatName').value = '';
    toast('카테고리가 추가되었습니다');
    await reloadCategories();
    loadSettings();
  } catch { toast('이미 존재하는 카테고리입니다'); }
};

// ── 카테고리 수정 모달 ────────────────────────────────────────
$('closeCatModal').onclick  = () => $('cat-modal-overlay').classList.add('hidden');
$('cancelCatModal').onclick = () => $('cat-modal-overlay').classList.add('hidden');

function openCatEdit(id) {
  const cat = categories.find(c => c.id === id);
  if (!cat) return;
  $('cat-edit-id').value     = cat.id;
  $('cat-edit-name').value   = cat.name;
  $('cat-edit-type').value   = cat.type;
  $('cat-edit-color').value  = cat.color || '#94a3b8';

  // 상위 카테고리 옵션 (자기 자신 제외, parent==null 인 것만)
  const parents = categories.filter(c => c.parent === null && c.id !== id);
  $('cat-edit-parent').innerHTML = `<option value="">없음 (대분류)</option>` +
    parents.map(p => `<option value="${p.name}" ${cat.parent === p.name ? 'selected' : ''}>${p.name}</option>`).join('');

  $('cat-modal-overlay').classList.remove('hidden');
}

$('cat-edit-form').onsubmit = async e => {
  e.preventDefault();
  const id = parseInt($('cat-edit-id').value);
  const body = {
    name:   $('cat-edit-name').value.trim(),
    type:   $('cat-edit-type').value,
    color:  $('cat-edit-color').value,
    parent: $('cat-edit-parent').value || null,
  };
  if (!body.name) return;
  await api(`/api/categories/${id}`, { method: 'PUT', body: JSON.stringify(body) });
  toast('카테고리가 수정되었습니다');
  $('cat-modal-overlay').classList.add('hidden');
  await reloadCategories();
  loadSettings();
};

async function deleteCat(id) {
  const cat = categories.find(c => c.id === id);
  const msg = cat?.parent === null
    ? `"${cat.name}" 대분류와 하위 카테고리를 모두 삭제합니까?`
    : `"${cat?.name}" 카테고리를 삭제합니까?`;
  if (!confirm(msg)) return;
  await api(`/api/categories/${id}`, { method: 'DELETE' });
  toast('삭제되었습니다');
  await reloadCategories();
  loadSettings();
}

async function reloadCategories() {
  categories = await api('/api/categories');
}

// ── 초기화 ────────────────────────────────────────────────────
async function init() {
  updateMonthLabel();
  categories = await api('/api/categories');
  // 설정 페이지 금액 입력에 포맷팅 부착
  attachAmtFormat($('setting-income'));
  attachAmtFormat($('setting-saving-goal'));
  // 거래 모달 금액에 포맷팅 부착
  attachAmtFormat($('form-amount'));
  attachAmtFormat($('asset-amount'));
  loadDashboard();
}
init();
