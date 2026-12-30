// These prompts ask for questions and checks only. Personal notes never enter a prompt.
const essayPractice = [
  {
    title: "前言",
    question: "你碰到哪個具體困難？怎麼知道它值得研究？",
    before: "先問我在哪個場合看到了什麼現象，誰受到影響。再追問研究對象、時間和可觀察的指標，請我自己把動機縮小成一個能用資料回答的問題。",
    after: "請逐項找出背景、動機、研究目的和問題之間跳過的推理。哪些詞的意義太廣，哪些問題沒有明確的研究對象或可判斷的結果？",
    check: "我能指出研究對象、範圍和能用資料回答的問題。"
  },
  {
    title: "文獻探討",
    question: "哪兩份資料說法不同？差異可能來自研究對象還是方法？",
    before: "請先問我各篇文獻的研究對象、方法及發現，再追問哪幾篇可以歸在同一主題、哪裡互相矛盾。最後請我解釋還有什麼沒被回答。",
    after: "請檢查我是否只依作者逐篇摘要、混用不同定義或把前人結論當作自己的發現。哪一段缺少資料之間的比較，哪一個研究問題接不到文獻？只依我提供的書目判讀。",
    check: "我已比較不同來源，說明文獻與問題的關聯。"
  },
  {
    title: "研究方法",
    question: "另一組同學照你的說明做，會卡在哪一步？",
    before: "請先問我是做實驗、調查還是文本分析。再針對我的方法，依序追問取樣或選材、比較標準、操作流程和資料如何分析。請我指出每個步驟回答哪一題。",
    after: "請以要重做這項研究的同學身分，檢查樣本或文本怎麼選、變項或分類怎麼定義、流程和分析標準是否完整。指出最可能造成偏差的步驟和缺少的說明。",
    check: "他人能依我的記錄理解選材、步驟和分析方法。"
  },
  {
    title: "研究分析與結果",
    question: "哪一筆數據或哪一段文本最能支持你的判斷？",
    before: "請先問我要回答的問題和手上實際有的證據。若是數據，追問單位、分母與比較基準。若是文本，追問段落位置與判讀標準。最後問我有沒有相反的例子。",
    after: "逐項核對我提供的主張和證據。留意圖表與正文不一致、分母不同、複選當單選、把相關寫成因果或只列有利的文本。沒有原始資料的地方請標記待查。",
    check: "每項判斷都有對應證據，已區分觀察、推論和例外。"
  },
  {
    title: "研究結論與建議",
    question: "回到前言，哪一題仍沒有足夠證據回答？",
    before: "請我依序說明每一項研究目的、對應發現和限制。再問哪項建議能從結果推出、誰有能力執行、可用什麼方式檢驗，以免把建議寫成口號。",
    after: "依我列出的研究問題逐題檢查有無回應。哪些結論引進前文沒有的證據、超出研究範圍，或忽略反例？哪些建議缺少執行對象、依據或可行性？",
    check: "我已回應各項目的，建議有根據，也交代了限制。"
  },
  {
    title: "參考文獻",
    question: "從正文的作者和年份，能找到文末哪一筆完整資料？",
    before: "依序問我有哪些已讀來源、資料類型、作者、年代、篇名、出版資料和正文引用位置。請我決定哪幾筆可列入有效文獻，是否有第（七）款網路相關資源以外的文獻。",
    after: "請比對我提供的內文引註清單與文末書目。找出有引未列、列而未引、作者或年份不一致、原文引號或圖表來源待核對之處。訪談可只列內文。不要推測或補造遺漏的書目，也不要聲稱已查證原文。",
    check: "我已雙向核對書目，有效來源至少三篇且種類合規。"
  }
];

const readingPractice = [
  { title: "作者與簡介", question: "哪個人物、概念或衝突是理解你觀點的關鍵？", check: "交代作者與關鍵背景，已核對簡介字數。" },
  { title: "內容摘錄", question: "在你讀的版本裡，哪幾頁值得回頭細看？為什麼？", check: "每處摘錄與原書相符，已註明頁碼並核對字數。" },
  { title: "我的觀點", question: "哪個細節讓你想起親身經歷，又讓你改變了什麼看法？", check: "能連結書中細節和自己的判斷，已核對引號與字數。" },
  { title: "討論議題", question: "兩個立場相反的同學，會各自拿哪段情節當理由？", check: "至少有一個與本書相關、容許不同答案的問題。" },
];

function promptText(chapter, mode) {
  const instructions = mode === "before"
    ? "請一次只問一個問題，等我回答後再繼續。最後請我自己整理還要查的資料。"
    : "只列出需要核對的位置、原因與我可以自問的問題，先列最重要的三點。資料不足時先追問。";
  return [
    "我正在練習小論文的「" + chapter.title + "」。請扮演提問老師，讓我自己完成研究與寫作。",
    chapter[mode], instructions,
    "不要代擬題目、代寫、改寫、翻譯或潤飾文章，也不要生成圖表、範文、數據或文獻。只根據我提供的資訊，無法查證時請明說。",
    mode === "before" ? "我的主題與已知線索是【自行填入】。" : "我的研究問題與自行整理的檢核資料是【自行填入，不含個資】。"
  ].join("\n");
}

function makePractice(guide) {
  const chapters = guide === "essay" ? essayPractice : readingPractice;
  const headings = Array.from(document.querySelectorAll("#structure > h3"));
  const jump = document.querySelector("#jump-chapters");
  const items = chapters.map((chapter, i) => {
    const id = "chapter-" + (i + 1);
    const link = document.createElement("a");
    link.href = "#" + id;
    link.textContent = (i + 1) + "　" + chapter.title;
    jump.append(link);
    const panel = document.createElement("div");
    panel.className = "chapter-notes";
    panel.id = id;
    panel.innerHTML = `
      <div class="chapter-label">${chapter.title} · ${guide === "essay" ? "練習與 Prompt" : "閱讀筆記"}
        <a href="#practice">換一章 ↑</a>
      </div>
      <label for="note-${i}">${chapter.question}</label>
      <textarea id="note-${i}" rows="3" maxlength="4000" placeholder="寫下自己的想法、證據或待查事項…"></textarea>
      <div class="note-toolbar"><label><input type="checkbox"> ${chapter.check}</label>
        <small class="note-size"></small>
      </div>
      <small class="note-status"></small>`;
    const note = panel.querySelector("textarea");
    const reviewed = panel.querySelector("input");
    if (guide === "essay") {
      const prompts = document.createElement("div");
      prompts.className = "prompt-tools";
      prompts.innerHTML = `
        <div class="prompt-actions">
          <button type="button" aria-pressed="true">寫前提問</button>
          <button type="button" aria-pressed="false">寫後檢查</button>
          <button type="button" class="copy-prompt">複製 Prompt</button>
        </div>
        <p class="prompt-text"></p>
        <small role="status">只複製提問，不包含筆記。請自行填入線索，避免提供個資。</small>`;
      const [before, after, copy] = prompts.querySelectorAll("button");
      const text = prompts.querySelector(".prompt-text");
      const feedback = prompts.querySelector("small");
      const hint = feedback.textContent;
      function mode(which) {
        text.textContent = promptText(chapter, which);
        before.setAttribute("aria-pressed", which === "before");
        after.setAttribute("aria-pressed", which === "after");
        feedback.textContent = hint;
      }
      before.onclick = () => mode("before");
      after.onclick = () => mode("after");
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(text.textContent);
          feedback.textContent = "已複製提示詞，筆記未複製。";
        } catch {
          const range = document.createRange();
          range.selectNodeContents(text);
          window.getSelection().removeAllRanges();
          window.getSelection().addRange(range);
          feedback.textContent = "已選取提示詞，請用裝置的複製功能。";
        }
      };
      mode("before");
      const fold = document.createElement("details");
      fold.innerHTML = "<summary>需要協助？展開寫前提問與寫後檢查 Prompt</summary>";
      fold.append(prompts);
      panel.append(fold);
    }
    const next = headings[i + 1];
    if (next) next.before(panel);
    else document.querySelector("#structure").append(panel);
    return { note, reviewed, link, size: panel.querySelector(".note-size") };
  });
  document.querySelector("#practice").hidden = false;
  return items;
}
