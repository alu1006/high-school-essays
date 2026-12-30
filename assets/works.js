(function (global) {
  'use strict';

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"]/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
    })[character]);
  }

  function filterWorks(works, query, period, category, searchFields) {
    const needle = String(query ?? '').trim().toLocaleLowerCase('zh-TW');
    return works.filter(work => {
      const matchesQuery = !needle || searchFields.some(field =>
        String(work[field] ?? '').toLocaleLowerCase('zh-TW').includes(needle)
      );
      const matchesPeriod = !period || String(work.competition_period) === String(period);
      const matchesCategory = !category || work.category === category;
      return matchesQuery && matchesPeriod && matchesCategory;
    });
  }

  function paginate(items, requestedPage, pageSize) {
    const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
    const page = Math.min(Math.max(Number(requestedPage) || 1, 1), pageCount);
    const start = (page - 1) * pageSize;
    return { items: items.slice(start, start + pageSize), page, pageCount };
  }

  function meta(icon, value, className = '') {
    if (!value) return '';
    return `<div class="meta-item ${className}"><i class="fas ${icon}" aria-hidden="true"></i><span>${escapeHtml(value)}</span></div>`;
  }

  function renderCard(work, type) {
    const isEssay = type === 'essay';
    const tag = isEssay && work.category
      ? `<span class="category-tag">${escapeHtml(work.category)}</span>`
      : `<span class="award-tag">${escapeHtml(work.ranking || '特優')}</span>`;
    const book = !isEssay ? meta('fa-book-open', work.book_name, 'book-meta') : '';
    const supervisor = meta('fa-chalkboard-teacher', work.supervisor);
    const action = isEssay && work.pdf_link
      ? `<a href="${escapeHtml(work.pdf_link)}" target="_blank" rel="noopener noreferrer" class="work-btn"><i class="fas fa-file-pdf" aria-hidden="true"></i>查看 PDF</a>`
      : !isEssay && work.content_available
        ? `<a href="reading-detail.html?period=${encodeURIComponent(work.competition_period)}&amp;id=${encodeURIComponent(work.id)}" class="work-btn"><i class="fas fa-book-reader" aria-hidden="true"></i>本站閱讀全文</a>`
      : !isEssay
        ? `<a href="https://www.shs.edu.tw/Customer/Winning/OverIndex" target="_blank" rel="noopener noreferrer" class="work-btn" data-copy-title="${escapeHtml(work.title)}"><i class="fas fa-copy" aria-hidden="true"></i>複製標題並前往官方查詢</a>`
        : '';
    const practice = isEssay && /^\d+$/.test(work.id) && work.pdf_link
      ? `<a class="lab-link" href="writing.html#research-${work.id}">用這篇練習</a>` : '';
    return `<article class="work-card">
      <div class="work-header"><h2 class="work-title">${escapeHtml(work.title)}</h2>${tag}</div>
      ${book}
      <div class="work-meta" data-nosnippet>
        ${meta('fa-user', work.author)}${supervisor}${meta('fa-school', work.school)}
      </div>
      <div class="work-footer"><span class="period-badge">第 ${escapeHtml(work.competition_period)} 梯次</span>${practice}${action}</div>
    </article>`;
  }

  function init() {
    const body = document.body;
    const config = {
      source: body.dataset.source,
      type: body.dataset.workType,
      itemsKey: body.dataset.itemsKey,
      fields: (body.dataset.searchFields || '').split(',').filter(Boolean),
    };
    const elements = {
      search: document.getElementById('searchInput'), period: document.getElementById('periodFilter'),
      categories: document.getElementById('category-filters'), list: document.getElementById('works-list'),
      status: document.getElementById('status-panel'), count: document.getElementById('results-count'),
      total: document.getElementById('total-works'), periods: document.getElementById('total-periods'),
      categoryTotal: document.getElementById('total-categories'),
      pagination: document.getElementById('pagination'), prev: document.getElementById('prevPage'),
      next: document.getElementById('nextPage'), pageInfo: document.getElementById('pageInfo'),
      copyStatus: document.getElementById('copy-status'),
    };
    let works = [];
    let selectedCategory = '';
    let currentPage = 1;
    const pageSize = 20;

    function showStatus(message, kind = '') {
      elements.status.className = `status-panel ${kind}`;
      elements.status.textContent = message;
      elements.status.hidden = false;
      elements.list.hidden = true;
    }

    function apply() {
      const filtered = filterWorks(works, elements.search.value, elements.period.value, selectedCategory, config.fields);
      elements.count.textContent = `顯示 ${filtered.length.toLocaleString()} 篇作品`;
      if (!filtered.length) { elements.pagination.hidden = true; return showStatus('沒有找到符合條件的作品', 'empty'); }
      const paged = paginate(filtered, currentPage, pageSize);
      currentPage = paged.page;
      elements.status.hidden = true;
      elements.list.innerHTML = paged.items.map(work => renderCard(work, config.type)).join('');
      elements.list.hidden = false;
      elements.pageInfo.textContent = `第 ${paged.page} / ${paged.pageCount} 頁`;
      elements.prev.disabled = paged.page <= 1; elements.next.disabled = paged.page >= paged.pageCount;
      elements.pagination.hidden = paged.pageCount <= 1;
    }

    function setupPeriods() {
      [...new Set(works.map(work => String(work.competition_period)))].sort((a, b) => b.localeCompare(a, 'zh-TW', { numeric: true })).forEach(period => {
        elements.period.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(period)}">第 ${escapeHtml(period)} 梯次</option>`);
      });
    }

    function setupCategories(categories) {
      if (!elements.categories) return;
      Object.entries(categories || {}).forEach(([category, count]) => {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'category-pill'; button.dataset.category = category;
        button.textContent = `${category} (${count})`;
        button.addEventListener('click', () => {
          elements.categories.querySelectorAll('.category-pill').forEach(item => item.classList.remove('active'));
          button.classList.add('active'); selectedCategory = category; currentPage = 1; apply();
        });
        elements.categories.appendChild(button);
      });
    }

    fetch(config.source).then(response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    }).then(data => {
      if (!Array.isArray(data[config.itemsKey])) throw new Error('資料格式不正確');
      works = data[config.itemsKey];
      elements.total.textContent = works.length.toLocaleString();
      elements.periods.textContent = data.metadata?.periods_covered ?? new Set(works.map(item => item.competition_period)).size;
      if (elements.categoryTotal) elements.categoryTotal.textContent = Object.keys(data.metadata?.categories || {}).length;
      setupPeriods(); setupCategories(data.metadata?.categories); apply();
      const checked = document.getElementById('checked-on');
      fetch('sync-status.json').then(response => response.ok ? response.json() : null).then(status => {
        const total = config.type === 'essay' ? status?.essays : status?.reading;
        const date = status?.[`${config.type}_checked_on`] || status?.checked_on;
        if (!checked || total !== works.length || !date) return;
        const dates = config.type === 'essay' ? '4/30、11/25' : '4/25、11/15';
        checked.textContent = `最近核對 ${date} · 每年 ${dates} 更新`;
        checked.hidden = false;
      }).catch(() => { /* The works remain usable without a check date. */ });
    }).catch(error => {
      console.error('作品資料載入失敗', error);
      showStatus('作品資料載入失敗，請稍後重新整理頁面。', 'error');
    });

    elements.search.addEventListener('input', () => { currentPage = 1; apply(); });
    elements.period.addEventListener('change', () => { currentPage = 1; apply(); });
    elements.prev.addEventListener('click', () => { currentPage -= 1; apply(); });
    elements.next.addEventListener('click', () => { currentPage += 1; apply(); });
    elements.list.addEventListener('click', event => {
      const link = event.target.closest('[data-copy-title]');
      if (!link) return;
      const title = link.dataset.copyTitle;
      navigator.clipboard?.writeText(title).then(() => {
        if (!elements.copyStatus) return;
        elements.copyStatus.textContent = `已複製作品標題：${title}`;
        elements.copyStatus.hidden = false;
        window.setTimeout(() => { elements.copyStatus.hidden = true; }, 4000);
      }).catch(() => {
        if (elements.copyStatus) {
          elements.copyStatus.textContent = '無法自動複製，請手動複製作品標題。';
          elements.copyStatus.hidden = false;
        }
      });
    });
    elements.categories?.querySelector('[data-category=""]')?.addEventListener('click', event => {
      elements.categories.querySelectorAll('.category-pill').forEach(item => item.classList.remove('active'));
      event.currentTarget.classList.add('active'); selectedCategory = ''; currentPage = 1; apply();
    });
  }

  const api = { escapeHtml, filterWorks, paginate, renderCard, init };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.WorksApp = api;
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);
