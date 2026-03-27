const low      = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');
const path     = require('path');

const DATA_DIR = process.env.DATA_DIR || __dirname;
const adapter = new FileSync(path.join(DATA_DIR, 'budget.json'));
const db = low(adapter);

const defaultCategories = [
  // ── 대분류 (parent: null) ──
  { id: 1,  name: '수입',       type: 'income',  color: '#10b981', parent: null },
  { id: 2,  name: '생활비',     type: 'expense', color: '#f59e0b', parent: null },
  { id: 3,  name: '교통',       type: 'expense', color: '#3b82f6', parent: null },
  { id: 4,  name: '의료/건강',  type: 'expense', color: '#ef4444', parent: null },
  { id: 5,  name: '쇼핑/여가',  type: 'expense', color: '#f97316', parent: null },
  { id: 6,  name: '교육',       type: 'expense', color: '#84cc16', parent: null },
  { id: 7,  name: '저축/투자',  type: 'expense', color: '#6366f1', parent: null },
  { id: 8,  name: '기타',       type: 'both',    color: '#94a3b8', parent: null },
  // ── 소분류 ──
  { id: 9,  name: '월급',       type: 'income',  color: '#10b981', parent: '수입' },
  { id: 10, name: '부수입',     type: 'income',  color: '#34d399', parent: '수입' },
  { id: 11, name: '식비',       type: 'expense', color: '#f59e0b', parent: '생활비' },
  { id: 12, name: '카페/간식',  type: 'expense', color: '#fbbf24', parent: '생활비' },
  { id: 13, name: '주거비',     type: 'expense', color: '#8b5cf6', parent: '생활비' },
  { id: 14, name: '통신비',     type: 'expense', color: '#ec4899', parent: '생활비' },
  { id: 15, name: '대중교통',   type: 'expense', color: '#3b82f6', parent: '교통' },
  { id: 16, name: '주유/자동차',type: 'expense', color: '#60a5fa', parent: '교통' },
  { id: 17, name: '병원/약국',  type: 'expense', color: '#ef4444', parent: '의료/건강' },
  { id: 18, name: '헬스/운동',  type: 'expense', color: '#f87171', parent: '의료/건강' },
  { id: 19, name: '쇼핑',       type: 'expense', color: '#f97316', parent: '쇼핑/여가' },
  { id: 20, name: '문화/여가',  type: 'expense', color: '#06b6d4', parent: '쇼핑/여가' },
  { id: 21, name: '여행',       type: 'expense', color: '#0ea5e9', parent: '쇼핑/여가' },
  { id: 22, name: '학원/교육',  type: 'expense', color: '#84cc16', parent: '교육' },
  { id: 23, name: '도서',       type: 'expense', color: '#a3e635', parent: '교육' },
  { id: 24, name: '적금',       type: 'expense', color: '#6366f1', parent: '저축/투자' },
  { id: 25, name: '투자/주식',  type: 'expense', color: '#818cf8', parent: '저축/투자' },
  { id: 26, name: '경조사',     type: 'both',    color: '#94a3b8', parent: '기타' },
  { id: 27, name: '기타지출',   type: 'both',    color: '#cbd5e1', parent: '기타' },
];

db.defaults({
  transactions: [],
  budgets:      [],
  assets:       [],
  categories:   defaultCategories,
  settings:     {},
  _nextId:      { transactions: 1, categories: 28, assets: 1 },
}).write();

// ── 마이그레이션 ──────────────────────────────────────────────
const cats = db.get('categories').value();

// 기존 카테고리에 parent 필드가 없으면 새 구조로 초기화
if (cats.length > 0 && cats[0].parent === undefined) {
  db.set('categories', defaultCategories).write();
  db.set('_nextId.categories', 28).write();
}

// assets 컬렉션이 없으면 추가
if (!db.has('assets').value()) {
  db.set('assets', []).write();
}
if (db.get('_nextId.assets').value() === undefined) {
  db.set('_nextId.assets', 1).write();
}

module.exports = db;
