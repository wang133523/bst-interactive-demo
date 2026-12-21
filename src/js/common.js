// common.js —— 共用外壳：导航、工具函数
(function () {
  // 动态注入导航
  const pages = [
    { href: 'index.html', label: '首页', key: 'index' },
    { href: 'd1.html', label: '难点1·插入比较路径', key: 'd1' },
    { href: 'd2.html', label: '难点2·双孩子删除替换', key: 'd2' },
    { href: 'd3.html', label: '难点3·插入顺序对形态的影响', key: 'd3' },
  ];
  const path = location.pathname.split('/').pop() || 'index.html';
  const current = path === 'index.html' ? 'index' : path.replace('.html', '');

  const nav = document.createElement('nav');
  nav.innerHTML =
    '<span class="brand">🌳 二叉搜索树交互演示</span>' +
    pages.map(p =>
      `<a href="${p.href}" class="${p.key === current ? 'active' : ''}">${p.label}</a>`
    ).join('');
  document.body.prepend(nav);

  // 工具：从 JSON 加载数据；失败时返回 fallback（页面据此提示需用 HTTP 服务访问）
  window.loadData = async function (path, fallback) {
    try {
      const r = await fetch(path);
      if (!r.ok) throw new Error('fetch fail');
      return await r.json();
    } catch (e) {
      return fallback;
    }
  };

  // 持久化工具：localStorage 带版本号与容错。
  // 存储被清空、损坏或版本不符时一律回退默认值——按“它可能会丢”来设计（过期无害）。
  const STORE_PREFIX = 'bst1.';
  const STORE_VERSION = 1;
  window.store = {
    read(key, fallback) {
      try {
        const raw = localStorage.getItem(STORE_PREFIX + key);
        if (raw == null) return fallback;
        const obj = JSON.parse(raw);
        if (!obj || obj.v !== STORE_VERSION) return fallback;
        return obj.data === undefined ? fallback : obj.data;
      } catch (e) {
        return fallback;
      }
    },
    write(key, data) {
      try {
        localStorage.setItem(STORE_PREFIX + key, JSON.stringify({ v: STORE_VERSION, data }));
      } catch (e) { /* 存储不可用时静默忽略，页面仍可正常运行 */ }
    },
    clear(key) {
      try { localStorage.removeItem(STORE_PREFIX + key); } catch (e) { /* 同上 */ }
    }
  };

  // 高清适配：canvas 位图按设备像素比放大，绘制坐标仍用 800×360 的逻辑坐标
  function ensureHiDPI(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const wCss = canvasWidth(), hCss = canvasHeight();
    const needW = Math.round(wCss * dpr), needH = Math.round(hCss * dpr);
    if (canvas.width !== needW || canvas.height !== needH) {
      canvas.width = needW;
      canvas.height = needH;
      canvas.style.width = wCss + 'px';
      canvas.style.height = hCss + 'px';
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  // 工具：绘制 BST
  // nodes: 数组，每项 {value, x, y}；edges: 数组 [{from, to}]
  window.drawTree = function (canvas, nodes, edges, highlights) {
    const ctx = ensureHiDPI(canvas);
    const W = canvasWidth(), H = canvasHeight();
    ctx.clearRect(0, 0, W, H);
    // 连线
    ctx.lineWidth = 2;
    edges.forEach(e => {
      // 兼容两种写法：{from,to} 对象，或 [from,to] 下标数组
      const fi = e && e.from !== undefined ? e.from : e[0];
      const ti = e && e.to !== undefined ? e.to : e[1];
      const a = nodes[fi], b = nodes[ti];
      if (!a || !b) return;
      ctx.strokeStyle = '#95a5a6';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });
    // 节点
    nodes.forEach((n, i) => {
      const isH = highlights && highlights.includes(i);
      ctx.beginPath();
      ctx.arc(n.x, n.y, 22, 0, Math.PI * 2);
      ctx.fillStyle = isH ? '#e74c3c' : '#3498db';
      ctx.fill();
      ctx.strokeStyle = '#2c3e50';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.value, n.x, n.y);
    });
  };

  // 计算 BST 的布局坐标（按中序排列 x，按深度排 y）
  window.layoutBST = function (root) {
    const nodes = [];
    const edges = [];
    let idx = 0;
    // 先中序遍历确定 x 顺序
    const inorder = [];
    const walk = (n) => {
      if (!n) return;
      walk(n.left);
      inorder.push(n);
      walk(n.right);
    };
    walk(root);
    const xMap = new Map();
    inorder.forEach((n, i) => xMap.set(n, i));
    // 再 DFS 分配坐标
    const depth = {};
    const assign = (n, d) => {
      if (!n) return;
      depth[n.v] = d;
      assign(n.left, d + 1);
      assign(n.right, d + 1);
    };
    assign(root, 0);
    const maxD = Math.max(...Object.values(depth));
    const xs = inorder.length;
    inorder.forEach((n, i) => {
      nodes.push({
        value: n.v,
        x: 60 + (i + 0.5) * ((canvasWidth() - 120) / xs),
        y: 60 + (depth[n.v] / (maxD + 1)) * (canvasHeight() - 120),
        _n: n,
      });
    });
    // edges
    const nodeMap = new Map(nodes.map((nd, i) => [nd._n, i]));
    const walk2 = (n) => {
      if (!n) return;
      if (n.left) {
        edges.push({ from: nodeMap.get(n), to: nodeMap.get(n.left) });
        walk2(n.left);
      }
      if (n.right) {
        edges.push({ from: nodeMap.get(n), to: nodeMap.get(n.right) });
        walk2(n.right);
      }
    };
    walk2(root);
    return { nodes, edges };
  };

  // 读取 canvas 的实际显示尺寸（外部传入时可覆盖）
  function canvasWidth() { return 800; }
  function canvasHeight() { return 360; }
  window._canvasSize = function (w, h) {
    canvasWidth = () => w;
    canvasHeight = () => h;
  };

  // BST 操作
  window.BST = {
    insert(root, v) {
      if (!root) return { v, left: null, right: null };
      if (v < root.v) root.left = BST.insert(root.left, v);
      else if (v > root.v) root.right = BST.insert(root.right, v);
      return root;
    },
    searchPath(root, v) {
      const path = [];
      let cur = root;
      while (cur) {
        path.push(cur.v);
        if (v === cur.v) break;
        if (v < cur.v) cur = cur.left;
        else cur = cur.right;
      }
      return path;
    },
    height(root) {
      if (!root) return 0;
      return 1 + Math.max(BST.height(root.left), BST.height(root.right));
    },
    asl(root) {
      // 平均查找长度 = 所有节点层数之和 / 节点数
      let sum = 0, cnt = 0;
      const walk = (n, d) => {
        if (!n) return;
        sum += d; cnt++;
        walk(n.left, d + 1);
        walk(n.right, d + 1);
      };
      walk(root, 1);
      return cnt ? (sum / cnt).toFixed(2) : 0;
    },
    clone(root) {
      if (!root) return null;
      return { v: root.v, left: BST.clone(root.left), right: BST.clone(root.right) };
    },
  };
})();
