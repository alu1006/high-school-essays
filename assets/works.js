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
      : '';
    return `<article class="work-card">
      <div class="work-header"><h2 class="work-title">${escapeHtml(work.title)}</h2>${tag}</div>
      ${book}
      <div class="work-meta">
        ${meta('fa-user', work.author)}${supervisor}${meta('fa-school', work.school)}
      </div>
      <div class="work-footer"><span class="period-badge">第 ${escapeHtml(work.competition_period)} 梯次</span>${action}</div>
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
    };
    let works = [];
    let selectedCategory = '';

    function showStatus(message, kind = '') {
      elements.status.className = `status-panel ${kind}`;
      elements.status.textContent = message;
      elements.status.hidden = false;
      elements.list.hidden = true;
    }

    function apply() {
      const filtered = filterWorks(works, elements.search.value, elements.period.value, selectedCategory, config.fields);
      elements.count.textContent = `顯示 ${filtered.length.toLocaleString()} 篇作品`;
      if (!filtered.length) return showStatus('沒有找到符合條件的作品', 'empty');
      elements.status.hidden = true;
      elements.list.innerHTML = filtered.map(work => renderCard(work, config.type)).join('');
      elements.list.hidden = false;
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
          button.classList.add('active'); selectedCategory = category; apply();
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
    }).catch(error => {
      console.error('作品資料載入失敗', error);
      showStatus('作品資料載入失敗，請稍後重新整理頁面。', 'error');
    });

    elements.search.addEventListener('input', apply);
    elements.period.addEventListener('change', apply);
    elements.categories?.querySelector('[data-category=""]')?.addEventListener('click', event => {
      elements.categories.querySelectorAll('.category-pill').forEach(item => item.classList.remove('active'));
      event.currentTarget.classList.add('active'); selectedCategory = ''; apply();
    });
  }

  const api = { escapeHtml, filterWorks, renderCard, init };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.WorksApp = api;
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);
