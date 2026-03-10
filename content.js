/**
 * 虎扑过滤器 - 内容脚本
 *
 * DOM 结构（已通过抓取 bbs.hupu.com 真实 HTML 确认）：
 *
 * ── 列表页（/arsenal 等版块）──
 *   li.bbs-sl-web-post-body                      → 每条帖子容器
 *     div.post-auth > a                           → 发帖人用户名
 *     div.post-title                              → 帖子标题区域
 *       a.p-title                                 → 标题链接
 *
 * ── 详情页（/xxxxxxxx.html）──
 *   主帖（一楼）：
 *     [class*="post-wrapper"]                     → 主帖外层容器
 *       a[class*="post-user-comp-info-top-name"]  → 楼主用户名
 *       [class*="bbs-post-content"]               → 主帖正文
 *   回复楼层：
 *     div.post-reply-list-container               → 每条回复容器
 *       a.post-reply-list-user-info-top-name      → 回复者用户名
 *       div.post-reply-list-content               → 回复正文
 *
 * 优先级（高→低）：白名单 > 硬黑名单 > 硬关键词 > 灰名单 > 软关键词
 */

// ─── 数据 ─────────────────────────────────────────────────────────────────────

const lists = {
  whitelist:    new Set(),  // 高亮显示
  graylist:     new Set(),  // 软屏蔽（点击可展开）
  blacklist:    new Set(),  // 硬屏蔽（不可展开）
  grayKeywords: [],         // 软屏蔽关键词
  blackKeywords: [],        // 硬屏蔽关键词
};

function loadLists(callback) {
  chrome.storage.sync.get({
    whitelist: [], graylist: [], blacklist: [],
    grayKeywords: [], blackKeywords: [],
  }, (data) => {
    lists.whitelist    = new Set(data.whitelist.map(u => u.trim().toLowerCase()));
    lists.graylist     = new Set(data.graylist.map(u => u.trim().toLowerCase()));
    lists.blacklist    = new Set(data.blacklist.map(u => u.trim().toLowerCase()));
    lists.grayKeywords  = data.grayKeywords.map(k => k.trim().toLowerCase()).filter(Boolean);
    lists.blackKeywords = data.blackKeywords.map(k => k.trim().toLowerCase()).filter(Boolean);
    if (callback) callback();
  });
}

// ─── 规则判断 ─────────────────────────────────────────────────────────────────

/** 返回用户所在名单：'whitelist' | 'hard' | 'soft' | 'none' */
function getUserStatus(username) {
  if (!username) return 'none';
  const u = username.toLowerCase();
  if (lists.whitelist.has(u)) return 'whitelist';
  if (lists.blacklist.has(u)) return 'hard';
  if (lists.graylist.has(u))  return 'soft';
  return 'none';
}

/** 在文本中匹配关键词，返回 { keyword, type } 或 null */
function getKeywordMatch(text) {
  if (!text) return null;
  const t = text.toLowerCase();
  for (const kw of lists.blackKeywords) {
    if (t.includes(kw)) return { keyword: kw, type: 'hard' };
  }
  for (const kw of lists.grayKeywords) {
    if (t.includes(kw)) return { keyword: kw, type: 'soft' };
  }
  return null;
}

// ─── DOM 操作 ─────────────────────────────────────────────────────────────────

function extractUsername(el) {
  if (!el) return null;
  return el.textContent.trim().replace(/\s+/g, '');
}

/**
 * 将 contentEl 替换为占位符
 * @param {boolean} canReveal  true=点击可展开（软屏蔽），false=不可展开（硬屏蔽）
 */
function maskContent(contentEl, label, itemEl, canReveal) {
  const placeholder = document.createElement('div');
  placeholder.className = `hupu-placeholder ${canReveal ? 'soft' : 'hard'}`;

  const span = document.createElement('span');
  span.textContent = label;
  if (canReveal) span.title = '点击查看内容';
  placeholder.appendChild(span);

  const originalHTML = contentEl.innerHTML;
  contentEl.innerHTML = '';
  contentEl.appendChild(placeholder);

  if (canReveal) {
    placeholder.addEventListener('click', () => {
      contentEl.innerHTML = originalHTML;
      itemEl.dataset.hupuProcessed = 'revealed';
    }, { once: true });
  }
}

// ─── 列表页处理 ───────────────────────────────────────────────────────────────

function processListPage() {
  document.querySelectorAll('li.bbs-sl-web-post-body').forEach(item => {
    if (item.dataset.hupuProcessed) return;
    item.dataset.hupuProcessed = '1';

    const authorEl = item.querySelector('div.post-auth > a');
    const titleEl  = item.querySelector('div.post-title');
    if (!titleEl) return;

    const username  = extractUsername(authorEl);
    const status    = getUserStatus(username);

    // 白名单：高亮整条帖子
    if (status === 'whitelist') {
      item.classList.add('hupu-whitelist-item');
      const titleLink = item.querySelector('a.p-title');
      if (titleLink)  titleLink.classList.add('hupu-whitelist-title');
      if (authorEl)   authorEl.classList.add('hupu-whitelist-username');
      return;
    }

    // 硬黑名单
    if (status === 'hard') {
      item.style.display = 'none';
      return;
    }

    // 关键词检查（只对非白名单用户生效）
    const kw = getKeywordMatch(titleEl.textContent);

    if (kw?.type === 'hard') {
      item.style.display = 'none';
      return;
    }

    // 灰名单（软屏蔽）
    if (status === 'soft') {
      maskContent(titleEl, `由 ${username} 发帖`, item, true);
      return;
    }

    if (kw?.type === 'soft') {
      maskContent(titleEl, `含关键词：${kw.keyword}`, item, true);
    }
  });
}

// ─── 详情页 - 主帖（一楼） ───────────────────────────────────────────────────

function processMainPost() {
  const authorEl = document.querySelector('a[class*="post-user-comp-info-top-name"]');
  if (!authorEl) return;

  const wrapper = authorEl.closest('[class*="post-wrapper"]');
  if (!wrapper || wrapper.dataset.hupuProcessed) return;
  wrapper.dataset.hupuProcessed = '1';

  const contentEl = wrapper.querySelector('[class*="bbs-post-content"]');
  if (!contentEl) return;

  const username = extractUsername(authorEl);
  const status   = getUserStatus(username);

  if (status === 'whitelist') {
    authorEl.classList.add('hupu-whitelist-username');
    return;
  }

  if (status === 'hard') {
    wrapper.style.display = 'none';
    return;
  }

  // 关键词检查：标题 + 正文
  const titleText = (document.querySelector('h1') || document.querySelector('[class*="post-title"]') || { textContent: '' }).textContent;
  const kw = getKeywordMatch(titleText + ' ' + contentEl.textContent);

  if (kw?.type === 'hard') {
    wrapper.style.display = 'none';
    return;
  }

  if (status === 'soft') {
    maskContent(contentEl, `由 ${username} 发帖`, wrapper, true);
    return;
  }

  if (kw?.type === 'soft') {
    maskContent(contentEl, `含关键词：${kw.keyword}`, wrapper, true);
  }
}

// ─── 详情页 - 回复楼层 ───────────────────────────────────────────────────────

function processReplies() {
  document.querySelectorAll('div.post-reply-list-container').forEach(item => {
    if (item.dataset.hupuProcessed) return;
    item.dataset.hupuProcessed = '1';

    const authorEl  = item.querySelector('a.post-reply-list-user-info-top-name');
    const contentEl = item.querySelector('div.post-reply-list-content');
    if (!contentEl) return;

    const username = extractUsername(authorEl);
    const status   = getUserStatus(username);

    if (status === 'whitelist') {
      if (authorEl) authorEl.classList.add('hupu-whitelist-username');
      item.classList.add('hupu-whitelist-reply');
      return;
    }

    if (status === 'hard') {
      item.style.display = 'none';
      return;
    }

    const kw = getKeywordMatch(contentEl.textContent);

    if (kw?.type === 'hard') {
      item.style.display = 'none';
      return;
    }

    if (status === 'soft') {
      maskContent(contentEl, `由 ${username} 发帖`, item, true);
      return;
    }

    if (kw?.type === 'soft') {
      maskContent(contentEl, `含关键词：${kw.keyword}`, item, true);
    }
  });
}

// ─── 扫描 + MutationObserver ─────────────────────────────────────────────────

function scanPage() {
  processListPage();
  processMainPost();
  processReplies();
}

let scanTimer = null;
const observer = new MutationObserver(() => {
  clearTimeout(scanTimer);
  scanTimer = setTimeout(scanPage, 200);
});

function startObserver() {
  observer.observe(document.body, { childList: true, subtree: true });
}

// ─── 监听 storage 变化（popup 修改后实时生效）────────────────────────────────

chrome.storage.onChanged.addListener((changes) => {
  const keys = ['whitelist', 'graylist', 'blacklist', 'grayKeywords', 'blackKeywords'];
  if (keys.some(k => k in changes)) {
    loadLists(() => {
      document.querySelectorAll('[data-hupu-processed]').forEach(el => {
        delete el.dataset.hupuProcessed;
        el.style.display = '';
      });
      // 清除白名单高亮（以便重新判断）
      document.querySelectorAll('.hupu-whitelist-item, .hupu-whitelist-reply').forEach(el => {
        el.classList.remove('hupu-whitelist-item', 'hupu-whitelist-reply');
      });
      document.querySelectorAll('.hupu-whitelist-title, .hupu-whitelist-username').forEach(el => {
        el.classList.remove('hupu-whitelist-title', 'hupu-whitelist-username');
      });
      scanPage();
    });
  }
});

// ─── 初始化 ──────────────────────────────────────────────────────────────────

loadLists(() => {
  scanPage();
  startObserver();
});
