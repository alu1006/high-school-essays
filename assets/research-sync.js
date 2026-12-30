// The parent never receives Firebase credentials. Research requests use negative
// IDs because older writing clients match chapter responses by numeric ID alone.
function researchSync({ el, restore, snapshot, wipe, membershipChanged }) {
  const key = 'essay-research-v1';
  const member = window.CodingLuMember;
  const retry = el('retry'), bring = el('import'), backup = el('backup');
  const sections = ['steps','form','finish','reset'].map(el);
  let session = '', revision = 0, counter = 0, generation = 0;
  let active = false, dirty = false, conflict = false, importing = false;
  let coaching, waiting, delay, timeout, guest, label, offline = false;
  try { guest = JSON.parse(sessionStorage.getItem(key)); } catch {}
  function filled(data) {
    return data?.fields && (Object.values(data.fields).some(Boolean) ||
      Object.keys(data.analyses || {}).length > 0 || data.stage > 0);
  }
  function status(message, warning = false) {
    el('save').textContent = message;
    el('save').classList.toggle('sync-warning',warning);
    backup.hidden = !dirty || !warning;
    bring.hidden = !session || !active || importing || dirty || !!waiting || !filled(guest);
  }
  function lock(value) {
    active = !value;
    for (const section of sections) section.inert = value;
  }
  function guestStatus() {
    status(offline ? '會員服務暫時無法連線。使用訪客草稿，請勿關閉分頁。' :
      '訪客草稿只存此分頁，登入可匯入。',offline);
  }
  function fail(code) {
    clearTimeout(timeout);
    waiting = null;
    conflict = code === 409;
    retry.hidden = false;
    retry.textContent = conflict ? '載入新版' : '重試同步';
    const reason = conflict ? '其他分頁或裝置已更新。請先下載草稿，再載入新版。' :
      code === 413 ? '筆記超過同步容量，請先下載備份。' :
      dirty ? '尚未存到帳號，請重試或下載備份。' : '未能讀取會員進度，請重試。';
    status(reason, true);
  }
  function request(type) {
    if (!session || waiting) return;
    const message = {channel:'writing-1',guide:'research',session,id:--counter,type,revision};
    if (type === 'save') message.data = snapshot();
    waiting = message;
    retry.hidden = true;
    status(label + (type === 'load' ? '正在讀取三關進度…' : '正在同步…'));
    timeout = setTimeout(() => fail(0), 19000);
    member.sendWriting(message);
  }
  function flush() {
    clearTimeout(delay);
    if (session && dirty && active && !conflict && !waiting) request('save');
  }
  function edit(immediate = false) {
    if (!active) return;
    if (!session) {
      guest = snapshot();
      try {
        sessionStorage.setItem(key,JSON.stringify(guest));
        guestStatus();
      } catch { status('瀏覽器無法暫存，離開前請備份。',true); }
      return;
    }
    dirty = true;
    if (conflict) return;
    status(label + '尚未同步');
    clearTimeout(delay);
    if (immediate === true) flush();
    else delay = setTimeout(flush,550);
  }
  async function display(data, useLink) {
    const token = ++generation;
    lock(true);
    wipe();
    const selected = await restore(data, useLink, () => token === generation);
    if (token !== generation) return;
    lock(false);
    if (importing || (selected && !session)) return edit(true);
    if (!session) return guestStatus();
    status(label + (filled(data) ? '已接續上次進度，修改後會自動同步。' : '三關進度會自動存到帳號。'));
  }
  function ask(stage, values, signal) {
    if (!active || !session || signal.aborted) return Promise.reject(new Error('Not ready'));
    return new Promise((resolve,reject) => {
      const id = --counter;
      const cancel = () => {
        if (coaching?.id === id) coaching = null;
        signal.removeEventListener('abort',cancel);
        reject(new Error('Cancelled'));
      };
      coaching?.cancel();
      coaching = {id,cancel,finish(message) {
        coaching = null;
        signal.removeEventListener('abort',cancel);
        resolve(message);
      }};
      signal.addEventListener('abort',cancel,{once:true});
      member.sendWriting({channel:'writing-1',guide:'research',session,id,type:'ask',data:{stage,values}});
    });
  }
  function result(message) {
    if (message.type === 'result' && message.guide === 'research' && message.session === session &&
        coaching && message.id === coaching.id) return coaching.finish(message);
    if (message.type !== 'result' || message.guide !== 'research' || !waiting ||
        waiting.id !== message.id || message.session !== session) return;
    clearTimeout(timeout);
    const sent = waiting;
    waiting = null;
    if (message.status !== 200 || !Number.isSafeInteger(message.revision)) return fail(message.status);
    revision = message.revision;
    if (sent.type === 'load') return display(message.data,true);
    if (importing) {
      importing = false;
      guest = null;
      try { sessionStorage.removeItem(key); } catch {}
    }
    dirty = JSON.stringify(snapshot()) !== JSON.stringify(sent.data);
    if (dirty) return flush();
    status(label + '已存到帳號，下次登入可繼續。');
  }
  function switchAccount(state) {
    if (state.session && session === state.session) return;
    generation++;
    coaching?.cancel();
    clearTimeout(delay);
    clearTimeout(timeout);
    waiting = null;
    session = state.session || '';
    membershipChanged?.(!!session);
    revision = 0;
    label = (state.name || 'CodingLu 會員') + ' · ';
    offline = state.status === 'error';
    conflict = importing = dirty = false;
    lock(true);
    wipe();
    retry.hidden = !offline;
    retry.textContent = '重新連線';
    el('login').hidden = !!session;
    if (state.status === 'connecting') return status('正在確認登入狀態…');
    if (session) request('load');
    else display(guest,true);
  }
  bring.onclick = () => {
    if (!session || !active || dirty || !filled(guest)) return;
    const prompt = filled(snapshot()) ?
      '這會以本分頁的訪客草稿取代帳號的三關進度。確認草稿屬於你且要取代嗎？' :
      '確認本分頁的訪客草稿屬於你，並要存進你的帳號嗎？';
    if (!confirm(prompt)) return;
    importing = true;
    bring.hidden = true;
    display(guest,false);
  };
  retry.onclick = () => {
    if (!session) return member?.retry ? member.retry() : location.reload();
    if (conflict && !confirm('載入雲端新版會放棄本頁未儲存的變更。確定繼續嗎？')) return;
    if (dirty && !conflict) return flush();
    dirty = conflict = importing = false;
    lock(true);
    request('load');
  };
  backup.onclick = () => {
    const data = snapshot();
    const lines = ['小論文練習草稿','第 ' + Math.min(data.stage+1,3) + ' 關',
      '觀察　' + data.fields.topic,'範圍　' + data.fields.scope,
      '證據　' + data.fields.evidence,'問句　' + data.fields.question];
    for (const [id,record] of Object.entries(data.analyses)) {
      lines.push('作品 ' + id, '問題　' + record.fields.aim, '方法　' + record.fields.method, '證據　' + record.fields.proof);
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF'+lines.join('\n')],{type:'text/plain;charset=utf-8'}));
    a.download = '小論文練習草稿.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),30000);
  };
  el('login').onclick = () => member?.open ? member.open() : window.open('https://codinglu.tw/account','_blank','noopener');
  el('form').addEventListener('focusout',flush);
  window.addEventListener('online',flush);
  document.addEventListener('visibilitychange',() => { if (document.hidden) flush(); });
  window.addEventListener('beforeunload',event => {
    if (!dirty) return;
    flush();
    event.preventDefault();
    event.returnValue = true;
  });
  window.addEventListener('codinglu:beforeopen',event => {
    if (!dirty) return;
    flush();
    event.preventDefault();
    el('save').scrollIntoView({block:'center'});
    if (!conflict && retry.hidden) status('正在同步，完成後請再開啟帳號。');
  });
  // A restored page may still contain the previous account's input.
  window.addEventListener('pagehide',event => {
    if (event.persisted && session && !dirty) { lock(true); wipe(); }
  });
  window.addEventListener('pageshow',event => {
    if (event.persisted && session && !dirty) location.reload();
  });
  if (member?.onWritingResult) {
    member.onWritingResult(result);
    member.subscribe(switchAccount);
  } else switchAccount({status:location.protocol === 'https:' ? 'error' : 'guest'});
  return {edit, ask, isMember:() => !!session};
}
