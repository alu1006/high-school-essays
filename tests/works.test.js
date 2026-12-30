const test = require('node:test');
const assert = require('node:assert/strict');
const { filterWorks, escapeHtml, renderCard, paginate } = require('../assets/works.js');

const works = [
  { title: '作品 A', author: '王小明', school: '板橋高中', book_name: '書甲', competition_period: '1150310' },
  { title: '作品 B', author: '李小華', school: '嘉義高工', book_name: '書乙', competition_period: '1141009' },
];

test('reading search includes the book name', () => {
  assert.deepEqual(filterWorks(works, '書甲', '', '', ['title', 'author', 'school', 'book_name']), [works[0]]);
});

test('period filter compares normalized strings', () => {
  assert.deepEqual(filterWorks(works, '', 1141009, '', ['title']), [works[1]]);
});

test('HTML values are escaped before card rendering', () => {
  assert.equal(escapeHtml('<script>'), '&lt;script&gt;');
});

test('reading cards link to the official award search page', () => {
  const html = renderCard({ ...works[0], supervisor: '', ranking: '特優' }, 'reading');
  assert.match(html, /書甲/);
  assert.match(html, /https:\/\/www\.shs\.edu\.tw\/Customer\/Winning\/OverIndex/);
  assert.match(html, /複製標題並前往官方查詢/);
  assert.match(html, /data-copy-title="作品 A"/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test('reading cards with saved content link to the local detail page', () => {
  const html = renderCard({ ...works[0], id: '123', content_available: true }, 'reading');
  assert.match(html, /reading-detail\.html\?period=1150310&amp;id=123/);
  assert.match(html, /本站閱讀全文/);
  assert.doesNotMatch(html, /data-copy-title/);
});

test('copy-title attributes escape unsafe title text', () => {
  const html = renderCard({ ...works[0], title: '「書」&<心得>' }, 'reading');
  assert.match(html, /data-copy-title="「書」&amp;&lt;心得&gt;"/);
});

test('essay cards use safe external links', () => {
  const html = renderCard({ ...works[0], category: '文學類', pdf_link: 'https://example.com/a.pdf' }, 'essay');
  assert.match(html, /文學類/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test('rendering escapes source values', () => {
  const html = renderCard({ ...works[0], title: '<img src=x>', book_name: '' }, 'reading');
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x&gt;/);
});

test('pagination returns one slice and bounded page metadata', () => {
  const result = paginate(Array.from({ length: 45 }, (_, index) => index), 3, 20);
  assert.deepEqual(result.items, [40, 41, 42, 43, 44]);
  assert.equal(result.page, 3);
  assert.equal(result.pageCount, 3);
});

test('essay practice links use only the published numeric ID, with no author or title in the URL', () => {
  const entry = { ...works[0], id:'129692', pdf_link:'https://example.org/paper' };
  assert.match(renderCard(entry,'essay'), /href="writing.html#research-129692"/);
  assert.doesNotMatch(renderCard(entry,'reading'), /#research-/);
  assert.doesNotMatch(renderCard({...entry, id:'1" onclick="x'},'essay'), /#research-/);
});
