// d3.js —— 难点3：插入顺序对树形态的影响（参数探索型）
// 所有知识内容/解说文字来自 data/d3.json，由本页 JS 读取渲染；改文字只改 JSON。
(function () {
  const cv = document.getElementById('cv');
  _canvasSize(800, 360);
  const nSlider = document.getElementById('n');
  const nLabel = document.getElementById('n-label');
  const modeSel = document.getElementById('mode');
  const info = document.getElementById('step-info');
  const statH = document.getElementById('stat-height');
  const statAsl = document.getElementById('stat-asl');
  const statSeq = document.getElementById('stat-seq');

  let T = null; // 来自 data/d3.json 的文案与配置
  let randomSeq = [];

  function fmt(tpl, map) {
    return tpl.replace(/\{(\w+)\}/g, (m, k) => (map[k] != null ? map[k] : m));
  }

  function buildSeq() {
    const n = parseInt(nSlider.value);
    const mode = modeSel.value;
    let seq = [];
    if (mode === 'sorted') {
      for (let i = 1; i <= n; i++) seq.push(i);
    } else if (mode === 'reverse') {
      for (let i = n; i >= 1; i--) seq.push(i);
    } else {
      if (randomSeq.length !== n) {
        randomSeq = [];
        const arr = [];
        for (let i = 1; i <= n; i++) arr.push(i);
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        randomSeq = arr;
      }
      seq = randomSeq;
    }
    return seq;
  }

  function saveParams() {
    store.write('d3.params', { n: parseInt(nSlider.value, 10), mode: modeSel.value });
  }

  function render() {
    const seq = buildSeq();
    let root = null;
    seq.forEach(v => { root = BST.insert(root, v); });
    const { nodes, edges } = layoutBST(root);
    drawTree(cv, nodes, edges, []);

    const h = BST.height(root);
    const asl = BST.asl(root);
    statH.textContent = h;
    statAsl.textContent = asl;
    statSeq.textContent = seq.join(' → ');

    const ideal = Math.ceil(Math.log2(seq.length + 1));
    if (h === seq.length) {
      info.textContent = fmt(T.msg_degenerate, { h: h });
    } else if (h <= ideal + 1) {
      info.textContent = fmt(T.msg_balanced, { h: h, ideal: ideal });
    } else {
      info.textContent = fmt(T.msg_mid, { h: h });
    }
  }

  // 从 data/d3.json 读取全部知识内容，再初始化
  loadData('../data/d3.json', null).then((data) => {
    if (!data) {
      info.textContent = '无法加载 data/d3.json，请通过本地 HTTP 服务（如 python3 -m http.server）访问。';
      return;
    }
    T = data;

    // 注入页面文字
    document.querySelector('h1').textContent = data.title_h1 || data.title;
    document.getElementById('d3-desc').textContent = data.desc;
    document.getElementById('n-label-text').textContent = data.n_label;
    document.getElementById('mode-label').textContent = data.mode_label;
    document.getElementById('btn-rerandom').textContent = data.rerandom;
    // 节点数滑块范围
    nSlider.min = data.n_min;
    nSlider.max = data.n_max;
    nSlider.value = data.n_default;
    // 指标标题
    document.getElementById('metric-height').textContent = data.metrics[0].label;
    document.getElementById('metric-asl').textContent = data.metrics[1].label;
    document.getElementById('metric-seq').textContent = data.metrics[2].label;
    // 模式下拉选项
    modeSel.innerHTML = '';
    data.modes.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.value;
      opt.textContent = m.label;
      modeSel.appendChild(opt);
    });

    // 恢复上次保存的参数（节点数夹在滑块范围内，模式仍在选项内才恢复）
    const saved = store.read('d3.params', null);
    const savedN = saved && Number.isFinite(saved.n) ? saved.n : data.n_default;
    nSlider.value = Math.min(data.n_max, Math.max(data.n_min, savedN));
    if (saved && data.modes.some(m => m.value === saved.mode)) modeSel.value = saved.mode;

    info.textContent = data.initial;
    nLabel.textContent = fmt(data.n_unit, { n: nSlider.value });

    nSlider.oninput = () => {
      nLabel.textContent = fmt(data.n_unit, { n: nSlider.value });
      randomSeq = [];
      saveParams();
      render();
    };
    modeSel.onchange = () => { randomSeq = []; saveParams(); render(); };
    document.getElementById('btn-rerandom').onclick = () => { randomSeq = []; render(); };

    render();
  });
})();
