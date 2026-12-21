// d1.js —— 难点1：插入时比较路径的走向（步进推演型 · 第11周播放控制版）
// 所有知识内容/解说文字来自 data/d1.json，由本页 JS 读取渲染；改文字只改 JSON。
//
// 第11周改造要点：
// 1. buildSteps() 一次性生成全部帧，每帧是纯数据快照，生成过程不修改示例树（原始数据只读）。
// 2. render() 只负责画「传入的那一帧」，不读全局游标、不产生副作用。
// 3. 播放控制：播放 / 暂停 / 上一步 / 单步前进 / 重置 / 速度调节，五个必需动作齐全；
//    按钮状态统一由 syncButtons() 收口：首帧禁退、末帧禁进、播放中禁步进。
// 4. 边界自测三连已处理：
//    ① 播放到末帧 → 自动回到第一帧重播，不越界、不停在半路；
//    ② 播放中点重置 → 先停表再回首帧，timer 不会残留；
//    ③ 连续拖动速度 → 只重建一个定时器，速度不会叠加翻倍。
(function () {
  const cv = document.getElementById('cv');
  const info = document.getElementById('step-info');
  const progress = document.getElementById('progress');
  const valInput = document.getElementById('insert-val');
  const playBtn = document.getElementById('btn-play');
  const pauseBtn = document.getElementById('btn-pause');
  const prevBtn = document.getElementById('btn-prev');
  const stepBtn = document.getElementById('btn-step');
  const resetBtn = document.getElementById('btn-reset');
  const resetTreeBtn = document.getElementById('btn-reset-tree');
  const speedInput = document.getElementById('speed');
  const speedShow = document.getElementById('speed-show');
  _canvasSize(800, 360);

  let T = null;          // 来自 data/d1.json 的文案模板
  let tree = sampleTree();
  let steps = [];        // 帧序列（纯数据）
  let cur = 0;           // 当前帧下标
  let timer = null;      // 定时器句柄（全局唯一）
  let isPlaying = false; // 播放状态

  /**
   * 模板填空：把文案里的 {key} 换成实际值
   */
  function fmt(tpl, map) {
    if (!tpl) return '';
    return tpl.replace(/\{(\w+)\}/g, (m, k) => (map[k] != null ? map[k] : m));
  }

  /**
   * 示例树（第9-10周原样保留）
   * 40 根，左 20 右 60；20 左 10 右 30；60 左 50 右 70
   */
  function sampleTree() {
    const n = (v, l, r) => ({ v, left: l, right: r });
    return n(40,
      n(20, n(10, null, null), n(30, null, null)),
      n(60, n(50, null, null), n(70, null, null))
    );
  }

  /**
   * buildSteps：生成插入 v 的全过程帧序列
   * 只读遍历示例树，不修改 tree，保证每帧都是可重放的快照
   * @param {number} v 待插入关键字
   * @returns {Array} frames
   */
  function buildSteps(v) {
    const frames = [];
    let node = tree;
    let lastFrom = null;   // 最后一次比较的节点
    let lastDir = null;    // 最后一次走向

    while (node) {
      if (v === node.v) {
        frames.push({
          nodeValue: node.v,
          fromValue: node.v,
          direction: 'same',
          last: true,
          insertVal: v,
          text: fmt(T.exist, { val: v, node: node.v })
        });
        return frames;
      }
      lastDir = v < node.v ? 'left' : 'right';
      frames.push({
        nodeValue: node.v,
        fromValue: node.v,
        direction: lastDir,
        last: false,
        insertVal: v,
        text: lastDir === 'left'
          ? fmt(T.step_left, { val: v, node: node.v })
          : fmt(T.step_right, { val: v, node: node.v })
      });
      lastFrom = node.v;
      node = lastDir === 'left' ? node.left : node.right;
    }

    // 走到空位：追加一帧「插入」
    frames.push({
      nodeValue: null,
      fromValue: lastFrom,
      direction: lastDir,
      last: true,
      insertVal: v,
      text: fmt(T.step_insert, { val: v })
    });
    return frames;
  }

  /**
   * 把「要高亮的节点值」换算成 drawTree 需要的下标数组
   * 原写法用了 filter 后的下标，是错的，这里按原 nodes 下标映射
   */
  function highlightIndexes(nodes, vals) {
    const out = [];
    nodes.forEach((n, i) => {
      if (vals.includes(n.value)) out.push(i);
    });
    return out;
  }

  /**
   * 画走向箭头：从节点圆外起笔，避免压在节点数字上
   */
  function drawArrow(ctx, from, dir) {
    const s = dir === 'left' ? -1 : 1;
    const x0 = from.x + s * 24, y0 = from.y + 10;
    const x1 = x0 + s * 30, y1 = y0 + 30;
    const ux = s / Math.SQRT2, uy = 1 / Math.SQRT2;
    ctx.strokeStyle = '#e74c3c';
    ctx.fillStyle = '#e74c3c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    // 箭头三角：按走向方向摆正
    const bx = x1 - 12 * ux, by = y1 - 12 * uy;
    const px = -uy, py = ux;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(bx + 6 * px, by + 6 * py);
    ctx.lineTo(bx - 6 * px, by - 6 * py);
    ctx.fill();
  }

  /**
   * 画「即将插入的新节点」虚影，不修改示例树
   */
  function drawGhost(ctx, from, dir, val) {
    const dx = dir === 'left' ? -46 : 46;
    const gx = from.x + dx;
    const gy = from.y + 34;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(gx, gy, 22, 0, Math.PI * 2);
    ctx.strokeStyle = '#27ae60';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#27ae60';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(val, gx, gy);
  }

  /**
   * render：只渲染传入的这一帧，不读全局游标，不改任何数据
   * @param {Object} frame 单帧快照
   */
  function render(frame) {
    const { nodes, edges } = layoutBST(tree);
    const hl = highlightIndexes(nodes, frame.nodeValue != null ? [frame.nodeValue] : []);
    drawTree(cv, nodes, edges, hl);

    const ctx = cv.getContext('2d');
    if (frame.nodeValue != null && frame.direction && frame.direction !== 'same' && !frame.last) {
      const from = nodes.find(n => n.value === frame.nodeValue);
      if (from) drawArrow(ctx, from, frame.direction);
    }
    if (frame.last && frame.insertVal != null && frame.fromValue != null && frame.direction !== 'same') {
      const from = nodes.find(n => n.value === frame.fromValue);
      if (from) drawGhost(ctx, from, frame.direction, frame.insertVal);
    }
  }

  /**
   * 刷新进度文字
   */
  function updateProgress() {
    if (!steps.length) {
      progress.textContent = '';
      return;
    }
    progress.textContent = fmt(T.progress, {
      i: cur + 1,
      total: steps.length,
      state: isPlaying ? T.playing : T.paused
    });
  }

  /**
   * 按当前帧刷新画面 + 文字
   */
  function paint() {
    if (!steps.length) return;
    const f = steps[cur];
    render(f);
    info.textContent = f.last
      ? f.text
      : fmt(T.step_line, { i: cur + 1, total: steps.length, text: f.text });
    updateProgress();
    syncButtons();
    // 持久化：记录当前关键字与帧位置，刷新/重开后恢复
    store.write('d1.progress', { val: parseInt(valInput.value, 10) || 45, cur: cur });
  }

  /**
   * 按钮可用状态：跟着游标和播放状态走（首帧禁退、末帧禁进）
   */
  function syncButtons() {
    const last = steps.length - 1;
    playBtn.disabled = isPlaying;
    pauseBtn.disabled = !isPlaying;
    prevBtn.disabled = isPlaying || cur <= 0;
    stepBtn.disabled = isPlaying || cur >= last;
    resetBtn.disabled = false;
  }

  /**
   * 清掉唯一那个定时器
   */
  function clearTimer() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  /**
   * 读取当前速度（毫秒）：滑条值越大越快，这里做反转
   */
  function speedMs() {
    const raw = parseInt(speedInput.value, 10);
    const min = parseInt(speedInput.min, 10) || 300;
    const max = parseInt(speedInput.max, 10) || 2000;
    const v = isNaN(raw) ? max : raw;
    return Math.max(80, max + min - v);
  }

  /**
   * 上一步：首帧不再退（按钮此时是禁用的，这里再兜一层）
   */
  function prevOnce() {
    if (!steps.length || cur <= 0) return;
    cur -= 1;
    paint();
  }

  /**
   * 单帧步进：末帧禁进（按钮禁用，这里同样兜一层，不再回头绕圈）
   */
  function stepOnce() {
    if (!steps.length || cur >= steps.length - 1) return;
    cur += 1;
    paint();
  }

  /**
   * 定时器回调：末帧后自动回到第一帧继续播
   */
  function tick() {
    if (!steps.length) {
      pause();
      return;
    }
    if (cur >= steps.length - 1) {
      cur = 0;
      paint();
      return;
    }
    cur += 1;
    paint();
  }

  function play() {
    if (isPlaying || !steps.length) return;
    clearTimer();             // 边界③：先清干净，保证只有一个
    // 边界①：停在末帧时点播放，从头开始，不停在半路
    if (cur >= steps.length - 1) {
      cur = 0;
      paint();
    }
    isPlaying = true;
    syncButtons();
    timer = setInterval(tick, speedMs());
    updateProgress();
  }

  function pause() {
    isPlaying = false;
    clearTimer();
    syncButtons();
    updateProgress();
  }

  /**
   * 重置：边界②——播放中点重置先停表，再回第一帧；同时清空已持久化的进度
   */
  function reset() {
    pause();
    store.clear('d1.progress');
    cur = 0;
    const v = parseInt(valInput.value, 10) || 45;
    steps = buildSteps(v);
    paint();
  }

  function showSpeed() {
    if (!speedShow) return;
    speedShow.textContent = (1000 / speedMs()).toFixed(1) + 'x';
  }

  // 从 data/d1.json 读取全部知识内容，再初始化
  loadData('../data/d1.json', null).then((data) => {
    if (!data) {
      info.textContent = '无法加载 data/d1.json，请通过本地 HTTP 服务（如 python3 -m http.server）访问。';
      return;
    }
    T = data;

    // 注入页面文字（知识内容一律来自 JSON，HTML 与 JS 不写死文案）
    document.getElementById('page-title').textContent = data.title_h1 || data.title;
    document.getElementById('d1-desc').textContent = data.desc;
    document.getElementById('insert-label').textContent = data.controls.insert_label;
    resetTreeBtn.textContent = data.controls.reset_tree;
    playBtn.textContent = data.controls.play;
    pauseBtn.textContent = data.controls.pause;
    prevBtn.textContent = data.controls.prev;
    stepBtn.textContent = data.controls.step;
    resetBtn.textContent = data.controls.reset;
    document.getElementById('speed-label').textContent = data.controls.speed;

    speedInput.min = data.controls.speed_min;
    speedInput.max = data.controls.speed_max;
    speedInput.step = data.controls.speed_step;
    speedInput.value = data.controls.speed_default;

    // 读取上次保存的进度（关键字 + 帧位置）；无存档或数据失效时回退默认
    const saved = store.read('d1.progress', null);
    const savedVal = saved && Number.isFinite(saved.val) ? saved.val : 45;
    valInput.value = savedVal;

    info.textContent = data.initial;

    // 事件绑定
    playBtn.onclick = play;
    pauseBtn.onclick = pause;
    prevBtn.onclick = function () {
      pause();
      prevOnce();
    };
    stepBtn.onclick = function () {
      pause();
      stepOnce();
    };
    resetBtn.onclick = reset;
    resetTreeBtn.onclick = function () {
      pause();
      tree = sampleTree();
      reset();
    };
    valInput.onchange = function () {
      reset();
    };

    // 边界③：速度滑条连续拖动只重建一个定时器，不叠加
    speedInput.oninput = function () {
      showSpeed();
      if (isPlaying) {
        clearTimer();
        timer = setInterval(tick, speedMs());
      }
    };

    showSpeed();
    syncButtons();

    // 按存档恢复到上次的帧位置；无存档则回到第一帧
    steps = buildSteps(parseInt(valInput.value, 10) || 45);
    cur = saved && Number.isFinite(saved.cur)
      ? Math.max(0, Math.min(saved.cur, steps.length - 1))
      : 0;
    paint();
  });
})();
