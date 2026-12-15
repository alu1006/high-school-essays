(function () {
  'use strict';
  const params = new URLSearchParams(window.location.search);
  const period = params.get('period');
  const id = params.get('id');
  const status = document.getElementById('detail-status');
  const article = document.getElementById('reading-article');

  function fail(message) {
    status.textContent = message;
    status.classList.add('error');
    status.hidden = false;
    article.hidden = true;
  }

  if (!/^\d+$/.test(period || '') || !/^\d+$/.test(id || '')) {
    fail('作品網址不完整，請返回閱讀心得列表重新選擇。');
    return;
  }

  fetch(`reading_content/${period}.json`).then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }).then(data => {
    const work = data.works?.[id];
    if (!work) throw new Error('找不到作品');
    document.title = `${work.title}｜閱讀心得全文`;
    document.getElementById('detail-title').textContent = work.title;
    document.getElementById('detail-period').textContent = `第 ${period} 梯次`;
    document.getElementById('detail-book').textContent = work.book_name || '未提供閱讀書名';
    const sections = [
      ['book-info', '圖書作者與內容簡介', work.book_info], ['abstract', '內容摘錄', work.abstract],
      ['content', '我的觀點', work.content], ['discussion', '討論議題', work.discussion],
    ];
    sections.forEach(([elementId, heading, html]) => {
      const section = document.getElementById(elementId);
      if (!html) { section.hidden = true; return; }
      section.querySelector('h2').textContent = heading;
      section.querySelector('.detail-body').innerHTML = html;
    });
    status.hidden = true;
    article.hidden = false;
    // Deep links from the guide arrive before the asynchronous text does.
    const part = location.hash.slice(1);
    if (sections.some(([id]) => id === part)) {
      document.getElementById(part).scrollIntoView({ block: 'start' });
    }
  }).catch(() => fail('目前無法載入這篇作品，請返回列表後再試一次。'));
})();
