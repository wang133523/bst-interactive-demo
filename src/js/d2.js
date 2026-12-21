// d2.js —— 难点2：删除双孩子节点为何用后继替换（操作判定型）
// 所有知识内容/解说文字来自 data/d2.json，由本页 JS 读取渲染；改文字只改 JSON。
(function () {
  const cv = document.getElementById('cv');
  const feedback = document.getElementById('feedback');
  const info = document.getElementById('step-info');
  const targetSelect = document.getElementById('target-select');
  const candidatesBox = document.getElementById('candidates');
  _canvasSize(800, 360);

  let T = null; // 来自 data/d2.json 的文案与配置

  // 答题记录（持久化）：每条 { key: 候选键, correct: 是否正确 }，另存答对个数
  let records = [];
  let correctCount = 0;
  const scoreEl = document.getElementById('score');

  function fmt(tpl, map) {
    return tpl.replace(/\{(\w+)\}/g, (m, k) => (map[k] != null ? map[k] : m));
  }

  function sampleTree() {
    const n = (v, l, r) => ({ v, left: l, right: r });
    return n(40,
      n(20, n(10, null, null), n(30, null, null)),
      n(60, n(50, null, null), n(70, null, null))
    );
  }

  let tree = sampleTree();
  let target = 40;

  function findNode(root, v) {
    if (!root) return null;
    if (root.v === v) return root;
    return findNode(root.v < v ? root.right : root.left, v);
  }
  function minNode(n) { while (n.left) n = n.left; return n; }
  function maxNode(n) { while (n.right) n = n.right; return n; }

  function getCandidates() {
    // 正确：后继（右子树最小）；错误：右子树最大、左子树最小
    const t = findNode(tree, target);
    const succ = minNode(t.right);
    const err1 = maxNode(t.right);
    const err2 = minNode(t.left);
    const byKey = { successor: succ.v, right_max: err1.v, left_min: err2.v };
    return T.candidate_templates.map((c, i) => ({
      key: c.key,
      value: byKey[c.key],
      correct: i === 0,
      label: fmt(c.label, { v: byKey[c.key] })
    }));
  }

  function render(highlight, badHighlight) {
    const { nodes, edges } = layoutBST(tree);
    let hl = highlight ? [highlight] : [];
    if (badHighlight) hl = hl.concat(badHighlight);
    drawTree(cv, nodes, edges, hl);
    // 用红色描一圈错误节点
    if (badHighlight && badHighlight.length) {
      const ctx = cv.getContext('2d');
      const badNodes = nodes.filter(n => badHighlight.includes(n.value));
      badNodes.forEach(n => {
        ctx.beginPath();
        ctx.arc(n.x, n.y, 26, 0, Math.PI * 2);
        ctx.strokeStyle = '#e74c3c';
        ctx.lineWidth = 4;
        ctx.stroke();
      });
    }
  }

  function renderCandidates() {
    candidatesBox.innerHTML = '';
    getCandidates().forEach(c => {
      const btn = document.createElement('button');
      btn.className = 'candidate-btn';
      btn.textContent = c.label;
      btn.onclick = () => judge(c, btn);
      candidatesBox.appendChild(btn);
    });
  }

  /** 渲染答对计数：优先保存“答对几个”，而不是“第几题” */
  function renderScore() {
    if (!scoreEl) return;
    if (!records.length) { scoreEl.textContent = ''; return; }
    scoreEl.textContent = fmt(T.score_label, { correct: correctCount, total: records.length });
  }

  /** 按最近一条判定记录恢复按钮标红/标绿与反馈文案（树回到初始样例，不重放红圈） */
  function restoreLast() {
    if (!records.length) return;
    const last = records[records.length - 1];
    const cands = getCandidates();
    const idx = cands.findIndex(c => c.key === last.key);
    if (idx < 0) return;
    const btn = candidatesBox.children[idx];
    if (!btn) return;
    if (last.correct) {
      btn.classList.add('picked-right');
      feedback.classList.add('good');
      feedback.innerHTML = fmt(T.correct_feedback, { v: cands[idx].value });
      info.textContent = T.correct_info;
    } else {
      btn.classList.add('picked-wrong');
      feedback.classList.add('bad');
      feedback.innerHTML = fmt(T.wrong_feedback_no_bad, { v: cands[idx].value });
      info.textContent = T.wrong_info;
    }
  }

  // 真正的后继删除
  function properDelete(root, v) {
    if (!root) return null;
    if (v < root.v) { root.left = properDelete(root.left, v); return root; }
    if (v > root.v) { root.right = properDelete(root.right, v); return root; }
    // 找到
    if (!root.left) return root.right;
    if (!root.right) return root.left;
    // 双孩子：用后继
    const succ = minNode(root.right);
    root.v = succ.v;
    root.right = properDelete(root.right, succ.v);
    return root;
  }

  function judge(candidate, btn) {
    // 禁用所有按钮
    [...candidatesBox.children].forEach(b => b.disabled = true);
    feedback.className = 'feedback';

    if (candidate.correct) {
      // 正确：真正执行后继删除
      tree = BST.clone(tree);
      tree = properDelete(tree, target);
      render([], []);
      feedback.classList.add('good');
      feedback.innerHTML = fmt(T.correct_feedback, { v: candidate.value });
      info.textContent = T.correct_info;
      btn.classList.add('picked-right');
    } else {
      // 错误：模拟替换，找出违反BST的位置
      const t = findNode(tree, target);
      t.v = candidate.value;
      // 找出违反 BST 性质的节点（左右孩子关系）
      const bad = [];
      const check = (n) => {
        if (!n) return;
        if (n.left && n.left.v > n.v) bad.push(n.left.v);
        if (n.right && n.right.v < n.v) bad.push(n.right.v);
        check(n.left); check(n.right);
      };
      check(tree);
      render([], bad.length ? bad : [candidate.value]);
      feedback.classList.add('bad');
      feedback.innerHTML = bad.length
        ? fmt(T.wrong_feedback, { v: candidate.value, bad: bad.join(T.list_sep || '、') })
        : fmt(T.wrong_feedback_no_bad, { v: candidate.value });
      info.textContent = T.wrong_info;
      btn.classList.add('picked-wrong');
    }

    // 记录本次判定并持久化（保存答对个数与错题，刷新后可恢复标红）
    records.push({ key: candidate.key, correct: candidate.correct });
    correctCount = records.filter(r => r.correct).length;
    store.write('d2.quiz', { target: target, records: records, correctCount: correctCount });
    renderScore();
  }

  function reset() {
    store.clear('d2.quiz');
    records = [];
    correctCount = 0;
    tree = sampleTree();
    target = parseInt(targetSelect.value);
    document.getElementById('d2-desc').textContent = fmt(T.desc, { target: target });
    feedback.className = 'feedback';
    feedback.innerHTML = '';
    info.textContent = fmt(T.prompt, { target: target });
    render(target, []);
    renderCandidates();
    renderScore();
  }

  // 从 data/d2.json 读取全部知识内容，再初始化
  loadData('../data/d2.json', null).then((data) => {
    if (!data) {
      info.textContent = '无法加载 data/d2.json，请通过本地 HTTP 服务（如 python3 -m http.server）访问。';
      return;
    }
    T = data;

    // 注入页面文字
    document.querySelector('h1').textContent = data.title_h1 || data.title;
    document.getElementById('d2-desc').textContent = fmt(data.desc, { target: target });
    document.getElementById('choose-heading').textContent = data.choose_heading;
    document.getElementById('target-label').textContent = data.target_label;
    document.getElementById('btn-restart').textContent = data.restart;
    // 待删节点下拉选项
    targetSelect.innerHTML = '';
    data.target_options.forEach(o => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      targetSelect.appendChild(opt);
    });
    info.textContent = data.initial;

    // 恢复上次选择的待删节点（仅当它仍在选项里，否则回退默认）
    const saved = store.read('d2.quiz', null);
    const savedTarget = saved && data.target_options.some(o => o.value === saved.target)
      ? saved.target : null;
    if (savedTarget != null) targetSelect.value = String(savedTarget);

    targetSelect.onchange = reset;
    document.getElementById('btn-restart').onclick = reset;
    reset();

    // 按存档恢复答题记录、答对个数与错题标红
    if (saved && Array.isArray(saved.records) && saved.records.length) {
      records = saved.records;
      correctCount = Number.isFinite(saved.correctCount)
        ? saved.correctCount
        : records.filter(r => r.correct).length;
      restoreLast();
      renderScore();
    }
  });
})();
