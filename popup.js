// ─── 数据 ─────────────────────────────────────────────────────────────────────

let data = {
  whitelist:    [],
  graylist:     [],
  blacklist:    [],
  grayKeywords: [],
  blackKeywords: [],
};

// ─── 工具 ─────────────────────────────────────────────────────────────────────

function showError(id, msg) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.hidden = false;
  setTimeout(() => { el.hidden = true; }, 2000);
}

function save() {
  chrome.storage.sync.set(data);
  renderAll();
}

// ─── Tab 切换 ─────────────────────────────────────────────────────────────────

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    const input = document.querySelector(`#tab-${btn.dataset.tab} input[type="text"]`);
    if (input) setTimeout(() => input.focus(), 0);
  });
});

// ─── 渲染单个列表 ─────────────────────────────────────────────────────────────

function renderList(ulId, emptyId, items, onRemove) {
  const ul    = document.getElementById(ulId);
  const empty = document.getElementById(emptyId);

  ul.querySelectorAll('li').forEach(el => el.remove());
  empty.hidden = items.length > 0;

  items.forEach(value => {
    const li  = document.createElement('li');
    const txt = document.createElement('span');
    txt.className = 'item-text';
    txt.textContent = value;

    const btn = document.createElement('button');
    btn.className = 'remove-btn';
    btn.textContent = '×';
    btn.title = '移除';
    btn.addEventListener('click', () => onRemove(value));

    li.appendChild(txt);
    li.appendChild(btn);
    ul.appendChild(li);
  });
}

// ─── 全量渲染 + 徽章更新 ──────────────────────────────────────────────────────

function renderAll() {
  renderList('whitelist-ul',    'whitelist-empty',     data.whitelist,    v => removeItem('whitelist', v));
  renderList('graylist-ul',     'graylist-empty',      data.graylist,     v => removeItem('graylist', v));
  renderList('blacklist-ul',    'blacklist-empty',     data.blacklist,    v => removeItem('blacklist', v));
  renderList('gray-keywords-ul',  'gray-keywords-empty',  data.grayKeywords,  v => removeItem('grayKeywords', v));
  renderList('black-keywords-ul', 'black-keywords-empty', data.blackKeywords, v => removeItem('blackKeywords', v));

  document.getElementById('badge-whitelist').textContent = data.whitelist.length;
  document.getElementById('badge-graylist').textContent  = data.graylist.length;
  document.getElementById('badge-blacklist').textContent = data.blacklist.length;
  document.getElementById('badge-keywords').textContent  = data.grayKeywords.length + data.blackKeywords.length;
}

// ─── 增删操作 ─────────────────────────────────────────────────────────────────

function addItem(listKey, value, errorId) {
  const v = value.trim();
  if (!v) { showError(errorId, '请输入内容'); return false; }
  if (data[listKey].some(u => u.toLowerCase() === v.toLowerCase())) {
    showError(errorId, '已存在'); return false;
  }
  data[listKey].push(v);
  save();
  return true;
}

function removeItem(listKey, value) {
  data[listKey] = data[listKey].filter(u => u.toLowerCase() !== value.toLowerCase());
  save();
}

// ─── 用户名输入框绑定（白名单/灰名单/黑名单） ─────────────────────────────────

['whitelist', 'graylist', 'blacklist'].forEach(key => {
  const input = document.getElementById(`${key}-input`);
  const btn   = document.getElementById(`${key}-add-btn`);

  btn.addEventListener('click', () => {
    if (addItem(key, input.value, `${key}-error`)) {
      input.value = '';
      input.focus();
    }
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') btn.click(); });
});

// ─── 关键词输入框绑定 ────────────────────────────────────────────────────────

const kwInput = document.getElementById('keyword-input');
const kwType  = document.getElementById('keyword-type');
const kwBtn   = document.getElementById('keyword-add-btn');

kwBtn.addEventListener('click', () => {
  const listKey = kwType.value === 'hard' ? 'blackKeywords' : 'grayKeywords';
  if (addItem(listKey, kwInput.value, 'keyword-error')) {
    kwInput.value = '';
    kwInput.focus();
  }
});
kwInput.addEventListener('keydown', e => { if (e.key === 'Enter') kwBtn.click(); });

// ─── 初始化：从 storage 加载，兼容旧版数据 ───────────────────────────────────

chrome.storage.sync.get({
  whitelist: [], graylist: [], blacklist: [],
  grayKeywords: [], blackKeywords: [],
  _v2: false,
}, (stored) => {
  // 迁移：旧版 blacklist 是软屏蔽（点击可见），新版改为 graylist
  if (!stored._v2 && stored.blacklist.length > 0 && stored.graylist.length === 0) {
    data = {
      whitelist: [], graylist: stored.blacklist, blacklist: [],
      grayKeywords: [], blackKeywords: [],
    };
    chrome.storage.sync.set({ ...data, _v2: true });
  } else {
    data = {
      whitelist:    stored.whitelist,
      graylist:     stored.graylist,
      blacklist:    stored.blacklist,
      grayKeywords: stored.grayKeywords,
      blackKeywords: stored.blackKeywords,
    };
    if (!stored._v2) chrome.storage.sync.set({ _v2: true });
  }

  renderAll();
  document.getElementById('whitelist-input').focus();
});
