(() => {
  const root = document.querySelector('#research');
  const el = key => root.querySelector('#lab-' + key);
  const all = selector => [...root.querySelectorAll(selector)];
  const stages = all('.lab-stage'), tabs = all('#lab-steps button');
  const checks = all('#lab-check input'), choices = all('#lab-quiz button');
  const groups = [['topic', 'scope'], ['aim', 'method', 'proof'], ['evidence', 'question']];
  const value = key => el(key).value.trim();
  const examples = {
    '129692': {
      anchor:'information',
      extract:'作者模擬 3,000 個位置，比較直線與道路距離。只選直線最近的一間，有 61% 選對。保留前十名，真正沿路走最近的一間每次都在名單裡。（正文第 6–7 頁）',
      prompt:'這裡的 100% 代表什麼？',
      answers:['直接選第一名一定正確。','這批測試中，前十名都包含正解。'], correct:1,
      hint:'再看看只選一間的命中率。', reason:'選對第一名和在十間裡找到答案，是兩種不同的判斷。'
    },
    '128857': {
      anchor:'survey',
      extract:'164 份有效問卷中，82.3% 勾選瓶裝麥茶，31.7% 勾選茶包。同一人可以選兩項。（正文第 6 頁表 5、第 8 頁圖 8）',
      prompt:'這些資料能支持哪個發現？',
      answers:['這批受訪者勾選瓶裝的比例較高。','瓶裝占全臺麥茶銷售量的 82.3%。'], correct:0,
      hint:'問卷問的是購買意向，找得到實際銷量嗎？', reason:'複選比例描述這批受訪者的意向，還要留意樣本範圍。'
    },
    '131031': {
      anchor:'literature',
      extract:'紅拂女夜奔，白素貞主動接近許宣。作者從前者讀出改變處境的考量，從後者讀出維護愛情與家庭的動機。（正文第 6–7 頁）',
      prompt:'哪個做法能比較兩人擇偶的動機？',
      answers:['各自列出兩人的名字與出場次數。','對照兩人的行動與當時處境，再解讀各自追求什麼。'], correct:1,
      hint:'出場次數能解釋她們為什麼這樣選嗎？', reason:'兩邊都要有文本證據，並且用同一個角度解讀。'
    }
  };
  const ideas = [
    '下課時你在哪裡等最久？想想一天中哪些時間可以比較。',
    '同樣是買飲料，你和同學會先看價格、容量，還是成分？',
    '想想最近讀的故事。兩個人遇到類似的困境，做了哪些不同的選擇？'
  ];
  const generic = [
    '如果只能觀察一週，你會選哪個地點、時段或文本？',
    '回到作品的圖表或段落，哪個細節最能支持你的解讀？',
    '如果同學只拿到你列的證據，他能回答整句問題嗎？'
  ];
  let signedIn = false;
  let stage = 0, paperId = '129692', quizDone = false, pending;
  const analyses = Object.create(null);
  function snapshot() {
    const fields = Object.fromEntries([...groups[0],...groups[2]].map(k => [k,el(k).value]));
    if (quizDone || groups[1].some(value)) {
      analyses[paperId] = {fields:Object.fromEntries(groups[1].map(k => [k,el(k).value])), quizDone};
    } else delete analyses[paperId];
    return {stage, paperId, fields, analyses:structuredClone(analyses), checks:checks.map(c => c.checked)};
  }
  function showWork() {
    const sample = examples[paperId];
    const source = sample ? document.querySelector('#' + sample.anchor + ' .paper-link') : null;
    const option = el('work').selectedOptions[0];
    const url = source ? source.href : option.dataset.pdf;
    if (url) el('paper').href = url;
    else el('paper').removeAttribute('href');
    el('paper').textContent = (source ? source.textContent : option.dataset.title) + (url ? '　讀原文 ↗' : '');
    el('source').hidden = !sample;
    if (sample) el('source').href = '#' + sample.anchor;
    el('extract').textContent = sample?.extract || '先讀原文的前言和研究方法，再找到一張圖表或一段文本。請用自己的話做筆記。';
    el('picked').textContent = '下一關將拆解「' + option.textContent + '」，也可以換一篇。';
    el('quiz').hidden = !sample;
    if (!sample) return;
    el('prompt').textContent = sample.prompt;
    choices.forEach((button,i) => {
      button.textContent = sample.answers[i];
      button.setAttribute('aria-pressed', String(quizDone && i === sample.correct));
    });
    el('feedback').textContent = quizDone ? '答對了！' + sample.reason : '';
  }
  function clearAnswer() {
    pending?.abort();
    pending = null;
    el('ask').disabled = false;
    el('answer').hidden = true;
    el('answer').textContent = '';
  }
  function ownNotes() {
    return ['觀察　' + value('topic'), '範圍　' + value('scope'), '證據　' + value('evidence'), '研究問題　' + value('question')].join('\n');
  }
  function valid(n) {
    if (!groups[n].every(k => value(k))) return false;
    if (n === 1 && examples[paperId] && !quizDone) return false;
    return n !== 2 || checks.every(c => c.checked);
  }
  function updateTabs() {
    tabs.forEach((tab,i) => {
      tab.disabled = i > 0 && (!valid(0) || (i === 2 && !valid(1)));
      tab.classList.toggle('passed',i < stage);
      if (i === stage) tab.setAttribute('aria-current','step');
      else tab.removeAttribute('aria-current');
    });
  }
  function render(n, scroll = true) {
    clearAnswer();
    stage = n;
    stages.forEach((panel,i) => {
      panel.hidden = i !== n;
      panel.querySelectorAll('input,textarea,select').forEach(field => field.disabled = panel.hidden);
    });
    el('count').textContent = n === 3 ? '已完成 3 / 3 關' : '第 ' + (n+1) + ' 關，共 3 關';
    el('form').hidden = n === 3;
    el('finish').hidden = n !== 3;
    el('check').hidden = n !== 2;
    checks.forEach(c => c.disabled = n !== 2);
    el('back').hidden = n === 0;
    el('notice').textContent = '';
    if (n < 3) {
      el('next').textContent = ['拆解特優作品 →','寫我的研究問題 →','完成自查 →'][n];
      el('ask').textContent = signedIn
        ? ['✦ 請 AI 幫我縮小範圍','✦ 請 AI 追問證據','✦ 請 AI 檢查問句'][n]
        : '登入後免費使用 AI 追問';
      el('disclosure').textContent = signedIn
        ? '會員免費，全站每天共用 240 次。點擊才會將' + ['觀察與範圍','作品標題與本關三項筆記','觀察、範圍、證據與問句'][n] +
          '送至 Cloudflare Workers AI。請勿填個資，回覆僅供思考。'
        : '不登入也能完成三關、下載學習單。會員每天共用全站 240 次 AI 追問額度。';
    }
    el('recap').textContent = '我的觀察　' + value('topic') + '\n研究範圍　' + value('scope') + '\n剛才學到的方法　' + value('method');
    el('summary').textContent = ownNotes();
    updateTabs();
    if (scroll) {
      sync.edit(true);
      document.querySelector('#research-title').focus({preventScroll:true});
      root.scrollIntoView({block:'start'});
    }
  }
  function changed() {
    clearAnswer();
    checks.forEach(c => c.checked = false);
    updateTabs();
    sync.edit();
  }
  all('#lab-ideas button').forEach((b,i) => b.onclick = () => {
    all('#lab-ideas button').forEach(other => other.setAttribute('aria-pressed',String(other === b)));
    el('hint').hidden = false;
    el('hint').textContent = ideas[i];
  });
  choices.forEach((b,i) => b.onclick = () => {
    const sample = examples[paperId];
    quizDone = sample.correct === i;
    choices.forEach(other => other.setAttribute('aria-pressed',String(other === b)));
    el('feedback').textContent = quizDone ? '答對了！' + sample.reason : sample.hint + ' 再試一次。';
    changed();
  });
  function restoreAnalysis() {
    const record = analyses[paperId];
    groups[1].forEach(k => {
      el(k).setCustomValidity('');
      const stored = record?.fields[k];
      el(k).value = typeof stored === 'string' ? stored.slice(0,el(k).maxLength) : '';
    });
    quizDone = record?.quizDone === true;
    showWork();
  }
  el('work').onchange = () => {
    paperId = value('work');
    restoreAnalysis();
    changed();
  };
  groups.flat().forEach(k => el(k).oninput = () => {
    el(k).setCustomValidity('');
    changed();
  });
  checks.forEach(c => c.onchange = () => sync.edit(true));
  tabs.forEach((tab,i) => tab.onclick = () => render(i));
  el('back').onclick = () => render(stage-1);
  el('form').onsubmit = event => {
    event.preventDefault();
    if (stage === 3 || el('next').disabled) return;
    if (stage === 1 && examples[paperId] && !quizDone) {
      el('feedback').textContent = '先選出上方判讀題的答案，再前往下一關。';
      choices[0].focus();
      return;
    }
    const missing = groups[stage].find(k => !value(k));
    if (missing) {
      el(missing).setCustomValidity('請先寫下你的想法。');
      el(missing).reportValidity();
      return;
    }
    if (valid(stage)) render(stage+1);
  };
  el('ask').onclick = async () => {
    if (!sync.isMember()) return el('login').click();
    const answer = el('answer');
    answer.hidden = false;
    const first = ['topic','aim','question'][stage];
    if (!value(first)) {
      answer.textContent = ['先寫一個讓你好奇的現象。','先寫下作者想研究的問題。','先試寫一句自己的研究問題。'][stage];
      el(first).focus();
      return;
    }
    const values = [
      groups[0].map(value),
      [el('paper').textContent.replace(/　讀原文 ↗$/,''), ...groups[1].map(value)],
      [...groups[0],...groups[2]].map(value)
    ][stage];
    if (values.some(v => /@|09[0-9]{2}[- ]?[0-9]{3}[- ]?[0-9]{3}|[a-z][12][0-9]{8}/i.test(v))) {
      answer.textContent = '可能含有聯絡方式或個資，尚未送出。請先移除。';
      return;
    }
    const controller = new AbortController();
    pending = controller;
    const timeout = setTimeout(() => controller.abort(), 18000);
    el('ask').disabled = true;
    answer.textContent = 'AI 正在讀你的線索…';
    let message = 'AI 暫時無法使用。';
    try {
      const result = await sync.ask(stage,values,controller.signal);
      if (result.status === 429) message = result.code === 'day'
        ? '全站今日 240 次已用完，台灣時間每天上午 8 點重設。' : '同時提問的人較多，請稍後再試。';
      if (result.status === 401) message = '無法確認會員身分，請重新登入。';
      if (result.status !== 200 || !result.question) throw Error();
      if (pending === controller) answer.textContent = 'AI 追問　' + result.question;
    } catch {
      if (pending === controller) answer.textContent = message + '先用這題想想看：' + generic[stage];
    } finally {
      clearTimeout(timeout);
      if (pending === controller) {
        el('ask').disabled = false;
        pending = null;
      }
    }
  };
  el('download').onclick = () => {
    const lines = ['我的小論文學習單',ownNotes(),'特優作品拆解',el('paper').textContent,el('paper').getAttribute('href') || '',
      '問題　' + value('aim'),'方法　' + value('method'),'證據　' + value('proof')];
    const file = document.createElement('a');
    file.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n\n')],{type:'text/plain;charset=utf-8'}));
    file.download = '小論文起步學習單.txt';
    file.click();
    setTimeout(() => URL.revokeObjectURL(file.href),30000);
  };
  el('transfer').onclick = () => {
    const note = document.querySelector('#note-0');
    const notice = el('notice');
    if (!note || note.disabled || !document.querySelector('#retry').hidden) {
      notice.textContent = '請先確認下方筆記連線狀態，或先下載學習單。';
      return;
    }
    const addition = '【起步練習】\n' + ownNotes();
    if (!note.value.includes(addition)) {
      const combined = [note.value,addition].filter(Boolean).join('\n\n');
      if (combined.length > note.maxLength) {
        notice.textContent = '前言筆記空間不足，已保留原文。請下載學習單。';
        return;
      }
      note.value = combined;
      const reviewed = document.querySelector('#chapter-1 input');
      reviewed.checked = false;
      note.dispatchEvent(new Event('input',{bubbles:true}));
    }
    location.hash = 'chapter-1';
    note.focus({preventScroll:true});
  };
  function wipe() {
    clearAnswer();
    el('form').reset();
    Object.keys(analyses).forEach(id => delete analyses[id]);
    groups.flat().forEach(k => {
      el(k).value = '';
      el(k).setCustomValidity('');
    });
    checks.forEach(c => c.checked = false);
    el('hint').hidden = true;
    all('#lab-ideas button').forEach(b => b.removeAttribute('aria-pressed'));
    all('#lab-work option[data-pdf]').forEach(o => o.remove());
    paperId = '129692';
    el('work').value = paperId;
    quizDone = false;
    showWork();
    render(0,false);
  }
  el('reset').onclick = () => {
    const target = sync.isMember() ? '帳號內所有作品的三關進度' : '此分頁的三關草稿';
    if (!confirm('確定清除' + target + '？已加入的前言筆記會保留。')) return;
    wipe();
    render(0);
  };
  let picked = location.hash.match(/^#research-([0-9]{1,15})$/)?.[1];
  if (picked) {
    history.replaceState(null,'','#research');
    root.scrollIntoView();
  }
  async function restore(saved, useLink, currentSession) {
    const requested = useLink && picked;
    const isId = id => typeof id === 'string' && /^[0-9]{1,15}$/.test(id);
    const wanted = requested || (isId(saved?.paperId) ? saved.paperId : '129692');
    const ids = new Set([wanted]);
    for (const [id, record] of Object.entries(saved?.analyses || {})) {
      if (isId(id) && record?.fields) ids.add(id);
    }
    let failed = false;
    if ([...ids].some(id => !examples[id])) {
      el('picked').textContent = '正在帶入選取的作品…';
      let works = [];
      try {
        const list = await fetch('essays_data.json',{signal:AbortSignal.timeout(12000)}).then(r => r.json());
        works = list.essays;
      } catch { /* Keep the saved notes usable even if the catalogue is offline. */ }
      if (!currentSession()) return false;
      const byId = new Map(works.map(w => [String(w.id),w]));
      for (const id of ids) {
        if (examples[id]) continue;
        const work = byId.get(id);
        const available = work?.pdf_link?.startsWith('https://www.shs.edu.tw/');
        if (!available && id === wanted) failed = true;
        if (!available && id !== saved?.paperId && !saved?.analyses?.[id]) continue;
        const title = available ? work.title : '作品 ' + id + '（原文暫時無法載入）';
        const option = new Option(available ? work.category + '　' + title : title, id);
        option.dataset.title = title;
        option.dataset.pdf = available ? work.pdf_link : '';
        el('work').add(option);
      }
    }
    if (!currentSession()) return false;
    picked = null;
    for (const id of ids) {
      const record = saved?.analyses?.[id];
      if (!record?.fields) continue;
      const fields = Object.fromEntries(groups[1].map(k => [k,
        typeof record.fields[k] === 'string' ? record.fields[k].slice(0,150) : '']));
      analyses[id] = {fields,quizDone:record.quizDone === true};
    }
    el('work').value = wanted;
    paperId = el('work').value || '129692';
    el('work').value = paperId;
    const same = saved?.paperId === paperId;
    if (saved?.fields) {
      for (const k of [...groups[0],...groups[2]]) {
        if (typeof saved.fields[k] === 'string') el(k).value = saved.fields[k].slice(0,el(k).maxLength);
      }
      checks.forEach((c,i) => c.checked = same && saved.checks?.[i] === true);
    }
    restoreAnalysis();
    if (failed) el('picked').textContent = '原文暫時無法載入，可重新整理再試或選用三篇導讀。';
    let current = same && Number.isInteger(saved?.stage) ? Math.min(3,Math.max(0,saved.stage)) : 0;
    for (let i=0;i<current;i++) if (!valid(i)) current=i;
    render(current, false);
    return !!requested && !same && !failed;
  }
  const sync = researchSync({el,restore,snapshot,wipe,membershipChanged:state => { signedIn = state; }});
})();
