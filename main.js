const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calmo = matchMedia("(prefers-reduced-motion: reduce)");
const raiz = document.documentElement;
const ingles = raiz.lang === "en";
const txt = (pt, en) => (ingles ? en : pt);

/* Nome: cada letra guarda o contorno de cima, por onde a criatura anda. */
const h1 = $("h1");
const letras = [];
h1.ariaLabel = h1.textContent;
h1.textContent = "";
[..."Luiz Augusto"].forEach((c) => {
  const s = document.createElement("span");
  s.ariaHidden = "true";
  if (c === " ") s.className = "esp";
  else {
    s.className = "l";
    s.textContent = c;
    letras.push({ el: s, c, dx: 0, dy: 0 });
  }
  h1.append(s);
});

const inicio = $("#inicio");
const fundo = $(".fundo");
const frente = $(".frente");
let larg, alt, fs, chao, fonte, cor;

function medir() {
  const base = inicio.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio, 2);
  larg = base.width;
  alt = base.height;
  for (const c of [fundo, frente]) {
    c.width = c.clientWidth * dpr;
    c.height = c.clientHeight * dpr;
    c.dpr = dpr;
  }
  const estilo = getComputedStyle(h1);
  fs = parseFloat(estilo.fontSize);
  fonte = `${estilo.fontWeight} ${fs}px ${estilo.fontFamily}`;
  const lab = document.createElement("canvas");
  const k = lab.getContext("2d", { willReadFrequently: true });
  for (const l of letras) {
    const r = l.el.getBoundingClientRect();
    l.x = r.left - base.left - l.dx;
    l.w = Math.ceil(r.width);
    lab.width = l.w;
    lab.height = Math.ceil(fs * 1.4);
    k.font = fonte;
    const m = k.measureText(l.c);
    k.fillText(l.c, 0, fs);
    const px = k.getImageData(0, 0, lab.width, lab.height).data;
    l.topo = Array.from({ length: l.w }, (_, x) => {
      for (let y = 0; y < lab.height; y++)
        if (px[(y * lab.width + x) * 4 + 3] > 120) return y - fs;
      return null;
    });
    l.y =
      r.top -
      base.top -
      l.dy +
      (r.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 +
      m.fontBoundingBoxAscent;
  }
  chao = $(".terra").getBoundingClientRect().top - base.top;
}

function solo(x) {
  let y = chao;
  for (const l of letras) {
    const t = l.topo[Math.round(x - l.x - l.dx)];
    if (t != null) y = Math.min(y, l.y + l.dy + t);
  }
  return y;
}

// Procura o ponto firme mais perto que a perna alcança. No vão entre letras, o pé fica solto.
function apoio(x, b, { solo, fs }) {
  for (let d = 0; d < fs * 0.16; d += 4)
    for (const px of [x + d, x - d]) {
      const y = solo(px);
      if (y - b.y < fs * 0.34 && Math.hypot(px - b.x, y - b.y) < fs * 0.38)
        return { x: px, y };
    }
  return { x: b.x + (x - b.x) * 0.7, y: b.y + fs * 0.247 };
}

/* Criatura */
const b = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  ar: false,
  dir: 1,
  alvo: 0,
  espera: 0,
  pisca: 3,
  pes: [],
};
const teclas = new Set();
const mouse = { x: 0, y: 0, t: -1e9 };
let modo = calmo.matches ? "parada" : "ia";

// Onde a criatura anda: a função do chão, o tamanho dela e os limites do passeio.
const abertura = () => ({ solo, fs, de: fs * 0.2, ate: larg - fs * 0.2 });
function nascer(b, mundo, x) {
  const { solo, fs } = mundo;
  b.x = x;
  b.y = solo(b.x) - fs * 0.215;
  b.alvo = b.x;
  b.pes = [-1.15, -0.45, 0.45, 1.15].map((o) => {
    const x = b.x + o * fs * 0.13;
    return { o, x, y: solo(x), t: 1 };
  });
}

function passo(dt, b, mundo, modo) {
  const { solo, fs, de, ate } = mundo;
  const altura = () => fs * 0.215;
  const v = fs * (modo === "manual" ? 1.9 : 0.62);
  let q = 0;
  if (modo === "manual") {
    q = (teclas.has("ArrowRight") ? 1 : 0) - (teclas.has("ArrowLeft") ? 1 : 0);
    if (teclas.has("ArrowUp") && !b.ar) {
      b.vy = -fs * 4.1;
      b.ar = true;
    }
  } else if (modo === "ia") {
    if ((b.espera -= dt) < 0) {
      q = Math.sign(b.alvo - b.x);
      if (Math.abs(b.alvo - b.x) < 6) {
        q = 0;
        b.espera = 1 + Math.random() * 3.5;
        b.alvo = de + Math.random() * (ate - de);
      }
    }
  }
  b.vx += (q * v - b.vx) * Math.min(1, dt * 9);
  b.x += b.vx * dt;
  b.x = Math.max(de, Math.min(ate, b.x));
  if (Math.abs(b.vx) > 4) b.dir = Math.sign(b.vx);

  const e = fs * 0.1;
  const s = Math.min(solo(b.x - e), solo(b.x), solo(b.x + e));
  const pouso = s - altura();
  if (!b.ar && pouso - b.y > fs * 0.5) b.ar = true;
  if (b.ar) {
    b.vy += fs * 13 * dt;
    b.y += b.vy * dt;
    if (b.y >= pouso && b.vy > 0) {
      b.y = pouso;
      b.vy = 0;
      b.ar = false;
      for (const p of b.pes) p.t = 1;
    }
  } else b.y += (pouso - b.y) * Math.min(1, dt * 8);

  for (const [i, p] of b.pes.entries()) {
    const ideal = b.x + p.o * fs * 0.13 + b.vx * 0.12;
    if (b.ar) {
      p.x += (b.x + p.o * fs * 0.1 - p.x) * Math.min(1, dt * 18);
      p.y += (b.y + altura() * 0.95 - p.y) * Math.min(1, dt * 18);
      continue;
    }
    if (p.t >= 1) {
      const vizinha = b.pes[i ^ 1];
      if (Math.abs(p.x - ideal) > fs * 0.1 && vizinha.t >= 0.6)
        Object.assign(p, { t: 0, ax: p.x, ay: p.y });
      else if (Math.hypot(p.x - b.x, p.y - b.y) > fs * 0.38)
        Object.assign(p, { t: 0.4, ax: p.x, ay: p.y });
      else if (Math.abs(solo(p.x) - p.y) > 1)
        Object.assign(p, apoio(p.x, b, mundo));
    }
    if (p.t < 1) {
      p.t = Math.min(1, p.t + dt / (modo === "manual" ? 0.1 : 0.2));
      const f = apoio(ideal, b, mundo);
      p.x = p.ax + (f.x - p.ax) * p.t;
      p.y = p.ay + (f.y - p.ay) * p.t - Math.sin(Math.PI * p.t) * fs * 0.09;
    }
  }
  if ((b.pisca -= dt) < -0.12) b.pisca = 2 + Math.random() * 4;
}

/* Desenho */
const cor1 = "#f4683f";
const cor2 = "#b93d1f";
const pelos = Array.from({ length: 34 }, (_, i) => ({
  a: (i / 34) * Math.PI * 2,
  c: 0.16 + ((i * 7) % 5) * 0.035,
}));

function perna(g, x, y, p, f) {
  const l = f * 0.2;
  const dx = p.x - x;
  const dy = p.y - y;
  const d = Math.max(1, Math.hypot(dx, dy));
  const dobra = Math.sqrt(Math.max(0, l * l - (d * d) / 4));
  const lado = Math.sign(p.o);
  const jx = x + dx / 2 + (lado * dobra * Math.abs(dy)) / d;
  const jy = y + dy / 2 - (dobra * Math.abs(dx)) / d - dobra * 0.35;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(jx, jy);
  g.lineTo(p.x, p.y);
  g.stroke();
  g.beginPath();
  g.ellipse(p.x, p.y, f * 0.021, f * 0.014, 0, 0, 7);
  g.fill();
}

// q é a criatura e f o tamanho dela. As dos projetos usam o mesmo corpo da abertura.
function criatura(g, agora, q = b, f = fs, jeito = modo, mira = mouse) {
  const r = f * 0.108;
  const vivo = jeito !== "parada" && !calmo.matches;
  const y = q.y + (vivo ? Math.sin(agora / 420) * f * 0.006 : 0);
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = g.fillStyle = q.cor2 ?? cor2;
  g.lineWidth = f * 0.027;
  for (const p of q.pes) perna(g, q.x + p.o * r * 0.5, y + r * 0.3, p, f);
  g.strokeStyle = g.fillStyle = q.cor1 ?? cor1;
  g.lineWidth = f * 0.013;
  g.beginPath();
  const vento = Math.max(-0.3, Math.min(0.3, -q.vx / f / 5));
  for (const { a, c } of pelos) {
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    g.moveTo(q.x + cx * r * 1.05, y + cy * r * 0.9);
    g.lineTo(
      q.x + cx * r * (1.12 + c) + vento * r,
      y + cy * r * (1 + c) + c * r * 0.3,
    );
  }
  g.stroke();
  g.beginPath();
  g.ellipse(q.x, y, r * 1.14, r, 0, 0, 7);
  g.fill();

  let ox = q.dir * 0.36;
  let oy = 0;
  if (jeito === "ia" && agora - mira.t < 2500) {
    const a = Math.atan2(mira.y - y, mira.x - q.x);
    ox = Math.cos(a) * 0.36;
    oy = Math.sin(a) * 0.24;
  }
  const ex = q.x + ox * r;
  const ey = y + oy * r;
  for (const lado of q.olhos === 2 ? [-1, 1] : [0]) {
    const ro = r * (lado ? 0.4 : 0.55);
    const cx = ex + lado * r * 0.46 - (lado ? ox * r * 0.4 : 0);
    g.fillStyle = "#fff6e6";
    g.beginPath();
    g.ellipse(cx, ey, ro, q.pisca < 0 ? r * 0.06 : ro, 0, 0, 7);
    g.fill();
    if (q.pisca >= 0) {
      g.fillStyle = "#23130e";
      g.beginPath();
      g.arc(
        cx + ox * ro * 0.9,
        ey + oy * ro * 0.9,
        ro * (jeito === "manual" ? 0.6 : 0.44),
        0,
        7,
      );
      g.fill();
    }
  }
}

const estrelas = Array.from({ length: 46 }, (_, i) => [
  (i * 0.6180339) % 1,
  ((i * 0.7548776) % 1) * 0.86,
  0.7 + (i % 3) * 0.5,
]);
const astros = {
  manha: [0.2, 0.62, 0.62],
  tarde: [0.74, 0.44, 0.48],
  anoitecer: [0.52, 0.86, 0.95],
  noite: [0.82, 0.4, 0.36],
};
function ceu(g) {
  const hora = raiz.dataset.hora;
  if (hora === "noite") {
    g.fillStyle = cor.astro;
    for (const [x, y, r] of estrelas) {
      g.beginPath();
      g.arc(x * larg, y * chao, r, 0, 7);
      g.fill();
    }
  }
  const [x, y, r] = astros[hora];
  g.fillStyle = cor.astro;
  g.beginPath();
  g.arc(x * larg, y * chao, r * Math.min(fs, chao * 0.6), 0, 7);
  g.fill();
}

const visiveis = new Set();
const vigia = new IntersectionObserver((es) => {
  for (const e of es) visiveis[e.isIntersecting ? "add" : "delete"](e.target);
});
[frente, $(".h-app")].forEach((c) => vigia.observe(c));

function lerCores() {
  const cs = getComputedStyle(raiz);
  cor = Object.fromEntries(
    ["ceu", "astro", "letra", "chao", "claro"].map((n) => [
      n,
      cs.getPropertyValue("--" + n).trim(),
    ]),
  );
}
function pintarFundo() {
  lerCores();
  const g = fundo.getContext("2d");
  g.setTransform(fundo.dpr, 0, 0, fundo.dpr, 0, 0);
  g.clearRect(0, 0, larg, alt);
  ceu(g);
}

let antes = 0;
function quadro(t) {
  const dt = Math.max(0, Math.min(0.033, (t - antes) / 1000));
  antes = t;
  if (visiveis.has(frente)) {
    passo(dt, b, abertura(), modo);
    const g = frente.getContext("2d");
    g.setTransform(frente.dpr, 0, 0, frente.dpr, 0, 0);
    g.clearRect(0, 0, larg, alt);
    criatura(g, t);
  }
  for (const g of grupos) g.quadro(dt, t);
  fim.quadro(dt, t);
  requestAnimationFrame(quadro);
}
addEventListener("pointermove", (e) => {
  const r = inicio.getBoundingClientRect();
  Object.assign(mouse, {
    x: e.clientX - r.left,
    y: e.clientY - r.top,
    t: performance.now(),
  });
});

/* Posse */
const botaoPosse = $("[data-posse]");
function mudarModo(novo) {
  modo = novo;
  teclas.clear();
  const manual = modo === "manual";
  botaoPosse.firstElementChild.textContent = manual
    ? txt("Devolver à IA", "Give it back to the AI")
    : txt("Brincar com a criatura", "Play as the creature");
  $(".posse .direcao").hidden = $(".dica").hidden = !manual;
  if (manual && h1.getBoundingClientRect().bottom < fs * 0.6)
    inicio.scrollIntoView();
}
const alternar = () => mudarModo(modo === "manual" ? "ia" : "manual");
botaoPosse.onclick = alternar;

const mapa = { a: "ArrowLeft", d: "ArrowRight", w: "ArrowUp" };
addEventListener("keydown", (e) => {
  if (e.key === "F9") {
    e.preventDefault();
    if (!e.repeat) alternar();
    return;
  }
  if (
    modo !== "manual" ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target.closest?.("input,textarea,select,[contenteditable]")
  )
    return;
  if (e.key === "Escape") return mudarModo("ia");
  const k = mapa[e.key.toLowerCase()] ?? e.key;
  if (["ArrowLeft", "ArrowRight", "ArrowUp"].includes(k)) {
    e.preventDefault();
    teclas.add(k);
  }
});
addEventListener("keyup", (e) =>
  teclas.delete(mapa[e.key.toLowerCase()] ?? e.key),
);
addEventListener("blur", () => teclas.clear());
for (const d of $$("[data-tecla]")) {
  d.onpointerdown = (e) => {
    d.setPointerCapture(e.pointerId);
    teclas.add(d.dataset.tecla);
  };
  d.onpointerup =
    d.onpointercancel =
    d.onlostpointercapture =
      () => teclas.delete(d.dataset.tecla);
  // Enter e leitores de tela disparam clique sem ponteiro.
  d.onclick = (e) => {
    if (e.detail) return;
    teclas.add(d.dataset.tecla);
    setTimeout(() => teclas.delete(d.dataset.tecla), 250);
  };
}

/* Letras */
function mover(l, dx, dy) {
  const min = 4 - l.x;
  const max = larg - l.w - 4 - l.x;
  l.dx = Math.max(min, Math.min(max, dx));
  l.dy = Math.max(fs * 0.55 - l.y + 60, Math.min(Math.max(0, chao - l.y), dy));
  l.el.style.transform = l.dx || l.dy ? `translate(${l.dx}px,${l.dy}px)` : "";
}
for (const l of letras) {
  let ini;
  l.el.onpointerdown = (e) => {
    e.preventDefault();
    l.el.setPointerCapture(e.pointerId);
    ini = { x: e.clientX - l.dx, y: e.clientY - l.dy };
  };
  l.el.onpointermove = (e) =>
    ini && mover(l, e.clientX - ini.x, e.clientY - ini.y);
  l.el.onpointerup = l.el.onpointercancel = () => (ini = null);
}
const arrumar = () => letras.forEach((l) => mover(l, 0, 0));

function mudarHora(h) {
  raiz.dataset.hora = h;
  if (larg) pintarFundo();
}

/* Horas */
const materias = [
  {
    nome: txt("Programação", "Programming"),
    ex: txt(
      "Escrever testes para o leitor de arquivos",
      "Write tests for the file reader",
    ),
    min: 34,
    meta: 60,
  },
  {
    nome: txt("Banco de dados", "Databases"),
    ex: txt("Normalizar a tabela de pedidos", "Normalize the orders table"),
    min: 18,
    meta: 45,
  },
  {
    nome: txt("Inglês", "English"),
    ex: txt("Resumir o capítulo 4", "Summarize chapter 4"),
    min: 25,
    meta: 30,
  },
];
const semana = [
  [txt("seg", "Mon"), 95],
  [txt("ter", "Tue"), 60],
  [txt("qua", "Wed"), 125],
  [txt("qui", "Thu"), 45],
  [txt("sex", "Fri"), 0],
  [txt("sáb", "Sat"), 0],
  [txt("dom", "Sun"), 0],
];
const semanaPassada = 370;
const H = Object.fromEntries($$("[data-h]").map((e) => [e.dataset.h, e]));
let atual = materias[0];
let correndo = !calmo.matches;
const duracao = (m) =>
  m < 60
    ? `${Math.floor(m)} min`
    : `${Math.floor(m / 60)}h ${String(Math.floor(m % 60)).padStart(2, "0")}${txt("", "m")}`;
for (const m of materias) {
  m.li = document.createElement("li");
  m.li.innerHTML = `<div>${m.nome}<small>${txt("Meta de", "Goal:")} ${m.meta} min</small></div><div class="trilho"><i></i></div><span class="n"></span><button type="button" aria-label="${txt("Trocar para", "Switch to")} ${m.nome}">${txt("Trocar", "Switch")}</button>`;
  m.li.lastChild.onclick = () => {
    atual = m;
    correndo = true;
    mostrarHoras();
    H.pausa.focus({ preventScroll: true });
  };
  $(".h-materias ul").append(m.li);
}
for (const [n, [d]] of semana.entries())
  $(".barras").insertAdjacentHTML(
    "beforeend",
    `<div class="${n === 4 ? "hoje" : ""}"><i></i>${d}</div>`,
  );
function mostrarHoras() {
  const s = Math.floor(atual.min * 60);
  H.tempo.textContent = [s / 3600, (s / 60) % 60, s % 60]
    .map((n) => String(Math.floor(n)).padStart(2, "0"))
    .join(":");
  H.estado.textContent = correndo
    ? txt("Em andamento", "Running")
    : txt("Pausado", "Paused");
  H.materia.textContent = atual.nome;
  H.exercicio.textContent = atual.ex;
  H.pausa.textContent = correndo
    ? txt("Pausar", "Pause")
    : txt("Continuar", "Resume");
  semana[4][1] = materias.reduce((a, m) => a + m.min, 0);
  const total = semana.reduce((a, d) => a + d[1], 0);
  const maior = Math.max(130, ...semana.map((d) => d[1]));
  $$(".barras i").forEach(
    (i, n) => (i.style.height = `${(semana[n][1] / maior) * 100}px`),
  );
  H.total.textContent = duracao(total);
  const dif = total - semanaPassada;
  H.compara.textContent =
    Math.abs(dif) < 1
      ? txt(
          "Igual à semana passada até sexta",
          "Same as last week through Friday",
        )
      : txt(
          `${duracao(Math.abs(dif))} a ${dif > 0 ? "mais" : "menos"} que na semana passada até sexta`,
          `${duracao(Math.abs(dif))} ${dif > 0 ? "more" : "less"} than last week through Friday`,
        );
  for (const m of materias) {
    const [, trilho, n, botao] = m.li.children;
    trilho.firstChild.style.transform = `scaleX(${Math.min(1, m.min / m.meta)})`;
    n.textContent = m.min >= m.meta ? `${duracao(m.min)} ✓` : duracao(m.min);
    botao.disabled = m === atual;
    botao.textContent =
      m === atual ? txt("Atual", "Current") : txt("Trocar", "Switch");
  }
}
let ultimo = performance.now();
setInterval(() => {
  const t = performance.now();
  const dt = Math.min(1, (t - ultimo) / 1000);
  ultimo = t;
  if (!correndo || document.hidden || !visiveis.has($(".h-app"))) return;
  atual.min += dt;
  // Recomeça o exemplo antes que os números percam o sentido.
  if (atual.min > 150) atual.min = 20;
  mostrarHoras();
}, 100);
H.pausa.onclick = () => {
  correndo = !correndo;
  mostrarHoras();
};

/* Finanças: valores em centavos. A sobra da divisão fica com o dono da fatura. */
const pessoas = { ana: "Ana", bruno: "Bruno" };
const compras = [
  {
    nome: txt("Mercado", "Groceries"),
    dia: txt("05/01", "Jan 5"),
    v: 38640,
    com: [],
  },
  { nome: "Internet", dia: txt("08/01", "Jan 8"), v: 11990, com: ["ana"] },
  {
    nome: txt("Pizza de sábado", "Saturday pizza"),
    dia: txt("10/01", "Jan 10"),
    v: 14850,
    com: ["ana", "bruno"],
  },
  {
    nome: txt("SSD, parcela 3 de 10", "SSD, installment 3 of 10"),
    dia: txt("12/01", "Jan 12"),
    v: 5490,
    com: [],
  },
  {
    nome: txt("Ingressos do cinema", "Movie tickets"),
    dia: txt("17/01", "Jan 17"),
    v: 9600,
    com: ["bruno"],
  },
];
const recebidos = new Set();
let mensagemDe = null;
const reais = (c) =>
  (c / 100).toLocaleString(txt("pt-BR", "en-US"), {
    style: "currency",
    currency: "BRL",
  });
const cota = (c) => Math.floor(c.v / (c.com.length + 1));
const itensDe = (p) => compras.filter((c) => c.com.includes(p));
const deve = (p) => itensDe(p).reduce((a, c) => a + cota(c), 0);
for (const c of compras) {
  c.tr = document.createElement("tr");
  c.tr.innerHTML = `<td>${c.nome}<small>${c.dia}, ${reais(c.v)}</small></td><td>${Object.entries(
    pessoas,
  )
    .map(
      ([id, n]) =>
        `<button type="button" class="${id}" data-p="${id}" aria-label="${txt(`Dividir ${c.nome} com ${n}`, `Split ${c.nome} with ${n}`)}">${n}</button>`,
    )
    .join("")}</td><td class="n"><b></b></td>`;
  for (const btn of $$("button", c.tr))
    btn.onclick = () => {
      const p = btn.dataset.p;
      c.com = c.com.includes(p) ? c.com.filter((x) => x !== p) : [...c.com, p];
      recebidos.clear();
      mostrarFinancas();
    };
  $(".f-app tbody").append(c.tr);
}
for (const [id, n] of Object.entries(pessoas)) {
  const li = document.createElement("li");
  li.className = id;
  li.innerHTML = `<span>${n}</span><b></b><button type="button" aria-label="${txt("Mensagem para", "Message for")} ${n}">${txt("Mensagem", "Message")}</button><button type="button" aria-label="${txt("Receber de", "Received from")} ${n}">${txt("Receber", "Received")}</button>`;
  const [, , msg, rec] = li.children;
  msg.onclick = () => {
    mensagemDe = mensagemDe === id ? null : id;
    mostrarFinancas();
  };
  rec.onclick = () => {
    recebidos.has(id) ? recebidos.delete(id) : recebidos.add(id);
    if (mensagemDe === id) mensagemDe = null;
    mostrarFinancas();
  };
  $(".acertos").append(li);
}
function mostrarFinancas() {
  const total = compras.reduce((a, c) => a + c.v, 0);
  const partes = Object.keys(pessoas).map(deve);
  const sua = total - partes[0] - partes[1];
  $("[data-f=total]").textContent = reais(total);
  $("[data-f=sua]").textContent = reais(sua);
  $$(".f-barra i").forEach((i, n) => {
    i.className = ["", "ana", "bruno"][n];
    i.style.flexGrow = [sua, ...partes][n];
  });
  for (const c of compras) {
    for (const btn of $$("button", c.tr))
      btn.ariaPressed = c.com.includes(btn.dataset.p);
    $("b", c.tr).textContent = reais(c.v - cota(c) * c.com.length);
  }
  for (const li of $$(".acertos li")) {
    const id = li.className.split(" ")[0];
    const [, valor, msg, rec] = li.children;
    const pago = recebidos.has(id);
    li.classList.toggle("pago", pago);
    valor.textContent = reais(deve(id));
    msg.disabled = pago || !deve(id);
    rec.disabled = !deve(id);
    msg.ariaExpanded = mensagemDe === id;
    rec.textContent = pago
      ? txt("Recebido, desfazer", "Received, undo")
      : txt("Receber", "Received");
  }
  if (mensagemDe && !deve(mensagemDe)) mensagemDe = null;
  const caixa = $(".mensagem");
  caixa.hidden = !mensagemDe;
  $("[role=status]", caixa).textContent = "";
  if (mensagemDe) {
    $("label", caixa).textContent =
      `${txt("Mensagem para", "Message for")} ${pessoas[mensagemDe]}`;
    const linhas = itensDe(mensagemDe).map(
      (c) => `• ${c.nome} (${c.dia}) — ${reais(cota(c))}`,
    );
    $("#msg").value =
      `${linhas.join("\n")}\n\n${txt("Sua parte ficou em", "Your share is")} ${reais(deve(mensagemDe))}.`;
    $("#msg").rows = linhas.length + 2;
  }
}
$("[data-f=copiar]").onclick = async () => {
  const s = $(".mensagem [role=status]");
  try {
    await navigator.clipboard.writeText($("#msg").value);
    s.textContent = txt("Texto copiado", "Text copied");
  } catch {
    $("#msg").select();
    s.textContent = txt(
      "Texto selecionado. Use Ctrl+C para copiar.",
      "Text selected. Press Ctrl+C to copy.",
    );
  }
};

const suave = (t) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t));

/* Notas: a página de exemplo do protótipo, com os dois sons feitos aqui e traços que seguem o parágrafo. */
const notas = (() => {
  const app = $(".n-app");
  const folha = $(".n-folha");
  const tela = $("canvas", folha);
  const [btTexto, btCaneta, btDesfazer] = $$(".n-barra button");
  const blocos = $$("h4, [data-texto], .n-grafico, .n-audio", folha);
  const DURA = 2.2;
  const TAXA = 22050;

  // Um acorde com sete harmônicos por nota. Só o ataque muda de um som para o outro.
  const total = Math.floor(TAXA * DURA);
  let acorde = null;
  function sintetizar(ataque) {
    acorde ??= Float32Array.from({ length: total }, (_, i) => {
      let x = 0;
      for (const f of [110, 164.81, 220, 277.18])
        for (let k = 1; k <= 7; k++)
          x += Math.sin((2 * Math.PI * f * k * i) / TAXA + k) / k ** 1.4;
      return x / 9;
    });
    return acorde.map((x, i) => {
      const s = i / TAXA;
      const volume =
        s < ataque
          ? s / ataque
          : s < ataque + 0.12
            ? 1 - (0.4 * (s - ataque)) / 0.12
            : s < 1.6
              ? 0.6
              : 0.6 * Math.max(0, 1 - (s - 1.6) / 0.5) ** 2;
      return Math.max(-1, Math.min(1, x * volume));
    });
  }

  let audio = null;
  let tocando = null;
  function parar() {
    if (!tocando) return;
    const { som, fonte } = tocando;
    tocando = null;
    fonte.onended = null;
    fonte.stop();
    som.el.classList.remove("tocando");
    som.botao.ariaLabel = som.rotulo;
    som.onda.style.setProperty("--p", 0);
  }
  async function tocar(som, de = 0) {
    parar();
    audio ??= new AudioContext();
    if (!som.buffer) {
      som.buffer = audio.createBuffer(1, total, TAXA);
      som.buffer.copyToChannel(som.amostras, 0);
    }
    const fonte = audio.createBufferSource();
    const volume = audio.createGain();
    volume.gain.value = 0.4;
    fonte.buffer = som.buffer;
    fonte.connect(volume).connect(audio.destination);
    fonte.onended = parar;
    const este = (tocando = { som, fonte, inicio: 0 });
    som.el.classList.add("tocando");
    som.botao.ariaLabel = txt("Parar o som", "Stop the sound");
    await audio.resume();
    if (tocando !== este) return;
    fonte.start(0, de);
    este.inicio = audio.currentTime - de;
    requestAnimationFrame(acompanhar);
  }
  function acompanhar() {
    if (!tocando) return;
    const p = (audio.currentTime - tocando.inicio) / DURA;
    tocando.som.onda.style.setProperty("--p", Math.max(0, Math.min(1, p)));
    requestAnimationFrame(acompanhar);
  }
  for (const el of $$(".n-som", folha)) {
    const botao = $(".n-tocar", el);
    const som = {
      el,
      botao,
      rotulo: botao.ariaLabel,
      onda: $(".n-onda", el),
      amostras: sintetizar(+el.dataset.ataque),
    };
    const n = 90;
    const passoN = Math.floor(total / n);
    let d = "";
    for (let i = 0; i < n; i++) {
      let pico = 0.02;
      for (let j = i * passoN; j < (i + 1) * passoN; j++)
        pico = Math.max(pico, Math.abs(som.amostras[j]));
      d += `M${i + 0.5} ${(50 - pico * 80).toFixed(1)}V${(50 + pico * 80).toFixed(1)}`;
    }
    const desenho = `<svg viewBox="0 0 ${n} 100" preserveAspectRatio="none"><path d="${d}"/></svg>`;
    som.onda.innerHTML = desenho + desenho;
    botao.onclick = () => (tocando?.som === som ? parar() : tocar(som));
    $(".n-momento", el).onclick = () => tocar(som);
    som.onda.onclick = (e) => {
      const r = som.onda.getBoundingClientRect();
      tocar(som, Math.max(0, ((e.clientX - r.left) / r.width) * DURA));
    };
  }

  for (const p of $$("[data-texto]", folha)) {
    // Texto editável mostra as quebras de linha do HTML; aqui elas viram espaços.
    p.innerHTML = p.innerHTML.trim().replace(/\s+/g, " ");
    try {
      p.contentEditable = "plaintext-only";
    } catch {
      p.contentEditable = "true";
    }
    p.role = "textbox";
    p.ariaMultiLine = "true";
    p.ariaLabel = txt("Parágrafo editável", "Editable paragraph");
    p.spellcheck = false;
    p.onkeydown = (e) => e.key === "Enter" && e.preventDefault();
    p.oninput = desenhar;
  }

  // Cada traço guarda o bloco em que começou: x em fração da largura, y em pixels a partir do topo.
  const tracos = [
    {
      bloco: $("strong", folha),
      pontos: Array.from({ length: 34 }, (_, i) => {
        const a = -2.2 + (i / 33) * 6.9;
        return [
          0.5 + Math.cos(a) * (0.57 + i * 0.0015),
          13 + Math.sin(a) * (15 + i * 0.09),
        ];
      }),
    },
  ];
  let traco = null;
  function desenhar() {
    const base = folha.getBoundingClientRect();
    if (!base.width) return;
    const dpr = Math.min(devicePixelRatio, 2);
    const w = Math.round(base.width * dpr);
    const h = Math.round(base.height * dpr);
    if (tela.width !== w || tela.height !== h) {
      tela.width = w;
      tela.height = h;
    }
    const g = tela.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, base.width, base.height);
    g.strokeStyle = "#b3261e";
    g.lineWidth = 2.5;
    g.lineCap = g.lineJoin = "round";
    for (const { bloco, pontos } of tracos) {
      if (!bloco.isConnected) continue;
      const r = bloco.getBoundingClientRect();
      const em = ([x, y]) => [
        r.left - base.left + x * r.width,
        r.top - base.top + y,
      ];
      g.beginPath();
      g.moveTo(...em(pontos[0]));
      for (let i = 1; i < pontos.length; i++) {
        const [x, y] = em(pontos[i - 1]);
        const [x2, y2] = em(pontos[i]);
        g.quadraticCurveTo(x, y, (x + x2) / 2, (y + y2) / 2);
      }
      g.lineTo(...em(pontos.at(-1)));
      g.stroke();
    }
    btDesfazer.disabled = !tracos.length;
  }
  function usar(caneta) {
    app.classList.toggle("riscando", caneta);
    btTexto.ariaPressed = !caneta;
    btCaneta.ariaPressed = caneta;
  }
  btTexto.onclick = () => usar(false);
  btCaneta.onclick = () => usar(true);
  btDesfazer.onclick = () => {
    tracos.pop();
    desenhar();
    if (btDesfazer.disabled) btCaneta.focus({ preventScroll: true });
  };
  const anotar = (e) => {
    const r = traco.bloco.getBoundingClientRect();
    traco.pontos.push([(e.clientX - r.left) / r.width, e.clientY - r.top]);
  };
  tela.onpointerdown = (e) => {
    if (e.button || !e.isPrimary) return;
    tela.setPointerCapture(e.pointerId);
    const longe = (el) => {
      const r = el.getBoundingClientRect();
      return Math.hypot(
        Math.max(r.left - e.clientX, 0, e.clientX - r.right),
        Math.max(r.top - e.clientY, 0, e.clientY - r.bottom),
      );
    };
    const bloco = blocos.reduce((a, c) => (longe(c) < longe(a) ? c : a));
    traco = { bloco, pontos: [] };
    tracos.push(traco);
    anotar(e);
    desenhar();
  };
  tela.onpointermove = (e) => {
    if (!traco) return;
    anotar(e);
    desenhar();
  };
  tela.onpointerup = tela.onpointercancel = () => (traco = null);
  app.addEventListener("keydown", (e) => {
    if (e.key === "Escape") usar(false);
  });

  new ResizeObserver(desenhar).observe(folha);
  document.fonts.addEventListener("loadingdone", desenhar);
  return { parar };
})();

/* Aplicativos: cada um abre com um gesto do próprio assunto.
   Horas: um ponteiro dá a volta. Finanças: a barra da fatura desce e se divide.
   Notas: uma caneta risca a página de cima a baixo. */
const partesFatura = [
  [0, 0.56, "#8aa67e"],
  [0.56, 0.8, "#c9826b"],
  [0.8, 1, "#7f9db5"],
];

function criarTroca(el) {
  const abas = $$("[role=tab]", el);
  const paineis = $$(".obra", el);
  const palco = $(".palco", el);
  const tela = document.createElement("canvas");
  tela.ariaHidden = "true";
  tela.hidden = true;
  const seguinte = document.createElement("button");
  seguinte.type = "button";
  seguinte.className = "seguinte";
  const nomes = abas.map((a) => a.firstChild.textContent);
  palco.append(tela);
  palco.after(seguinte);
  $(".abas", el).hidden = false;

  let aberta = 0;
  let mao = null;
  let relogio = 0;
  // Troca em curso: entra é o painel que aparece, p vai de 0 a 1 e rumo diz se ela avança ou volta.
  let cena = null;

  function marcar() {
    abas.forEach((a, i) => {
      a.ariaSelected = i === aberta;
      a.tabIndex = i === aberta ? 0 : -1;
      paineis[i].inert = i !== aberta;
      paineis[i].classList.toggle("fora", i !== aberta);
    });
    seguinte.textContent =
      aberta < abas.length - 1
        ? `${txt("Ver", "See")} ${nomes[aberta + 1]} →`
        : `← ${txt("Ver", "See")} ${nomes[0]}`;
  }
  function comecar(entra, sai) {
    const alturas = paineis.map((p) => {
      p.style.height = "auto";
      const h = p.offsetHeight;
      p.style.height = "";
      return h;
    });
    // O movimento usa só a parte do painel que está na tela.
    const r = palco.getBoundingClientRect();
    const h = Math.max(...alturas);
    const y0 = Math.min(Math.max(0, -r.top), h - 80);
    const y1 = Math.max(y0 + 80, Math.min(h, innerHeight - r.top));
    const dpr = Math.min(devicePixelRatio, 2);
    cena = { entra, sai, p: 0, rumo: 1, alturas, w: r.width, y0, y1, dpr };
    tela.hidden = false;
    tela.style.top = `${y0}px`;
    tela.style.height = `${y1 - y0}px`;
    tela.width = Math.round(r.width * dpr);
    tela.height = Math.round((y1 - y0) * dpr);
    palco.classList.add("mexendo");
    paineis[entra].classList.add("entrando");
    paineis[sai].classList.add("saindo");
    pintar();
  }
  function parar() {
    cena = null;
    tela.hidden = true;
    palco.classList.remove("mexendo");
    palco.style.height = "";
    for (const p of paineis) {
      p.classList.remove("entrando", "saindo");
      p.style.clipPath = "";
    }
    marcar();
  }
  function pintar() {
    const { entra, sai, p, alturas, w, y0, y1, dpr } = cena;
    const h = y1 - y0;
    const g = tela.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    palco.style.height = `${alturas[sai] + (alturas[entra] - alturas[sai]) * suave(p)}px`;
    paineis[entra].style.clipPath =
      `polygon(${[girar, dividir, escrever][entra](g, p, w, h).map(([x, y]) => `${x.toFixed(1)}px ${(y + y0).toFixed(1)}px`)})`;
  }
  function girar(g, p, w, h) {
    const volta = suave(p) * Math.PI * 2;
    const cx = w / 2;
    const cy = h / 2;
    const longe = w + h;
    const ponto = (a, r) => [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
    const forma = [[cx, cy]];
    for (let a = 0; a < volta; a += Math.PI / 6) forma.push(ponto(a, longe));
    forma.push(ponto(volta, longe));

    g.globalAlpha = Math.min(1, p * 12, (1 - p) * 8);
    g.lineCap = "round";
    const r = Math.min(w, h) * 0.43;
    const traco = (de, ate, l) => {
      for (const [cor, a] of [
        ["#234434", 5],
        ["#fffcf5", 0],
      ]) {
        g.strokeStyle = cor;
        g.lineWidth = l + a;
        g.beginPath();
        g.moveTo(...de);
        g.lineTo(...ate);
        g.stroke();
      }
    };
    for (let i = 0; i < 12; i++)
      traco(
        ponto((i * Math.PI) / 6, r * (i % 3 ? 0.95 : 0.9)),
        ponto((i * Math.PI) / 6, r),
        i % 3 ? 3 : 6,
      );
    traco([cx, cy], ponto(volta / 12 - Math.PI / 3, r * 0.5), 9);
    traco([cx, cy], ponto(volta, longe), 5);
    g.fillStyle = "#234434";
    g.beginPath();
    g.arc(cx, cy, 13, 0, 7);
    g.fill();
    g.fillStyle = "#fffcf5";
    g.beginPath();
    g.arc(cx, cy, 6, 0, 7);
    g.fill();
    g.globalAlpha = 1;
    return forma;
  }
  function dividir(g, p, w, h) {
    const alt = 22;
    // Topo e, da direita para a esquerda, os três degraus.
    const forma = [
      [0, -1e4],
      [w, -1e4],
    ];
    partesFatura.forEach(([de, ate, cor], i) => {
      const y = -alt + (h + alt * 2) * suave((p - i * 0.13) / 0.74);
      forma.splice(2, 0, [ate * w, y], [de * w, y]);
      const vao = Math.min(3, p * 40);
      g.fillStyle = cor;
      g.beginPath();
      g.roundRect(
        de * w + (i ? vao : 0),
        y - alt / 2,
        (ate - de) * w - (i ? vao : 0),
        alt,
        4,
      );
      g.fill();
    });
    return forma;
  }

  function escrever(g, p, w, h) {
    // A caneta vai e volta; o que ela já cobriu mostra a página nova.
    const linhas = Math.max(3, Math.round(h / 130));
    const alt = h / linhas;
    const anda = Math.min(linhas - 0.001, p * linhas);
    const i = Math.floor(anda);
    const volta = i % 2;
    const avanco = suave(anda - i);
    const x = (volta ? 1 - avanco : avanco) * w;
    const y = i ? i * alt : -1e4;
    const y2 = i === linhas - 1 ? 1e4 : (i + 1) * alt;
    const [a, c] = volta ? [y, y2] : [y2, y];
    const forma = [
      [0, -1e4],
      [w, -1e4],
      [w, c],
      [x, c],
      [x, a],
      [0, a],
    ];
    const meio = (i + 0.5) * alt;
    const onda = (px) => meio + Math.sin(px / 17) * alt * 0.2;
    g.globalAlpha = Math.min(1, p * 12, (1 - p) * 8);
    g.lineCap = g.lineJoin = "round";
    g.strokeStyle = "#1b53a1";
    g.lineWidth = 5;
    g.beginPath();
    for (let px = volta ? w : 0; volta ? px > x : px < x; px += volta ? -4 : 4)
      g.lineTo(px, onda(px));
    g.lineTo(x, onda(x));
    g.stroke();
    g.save();
    g.translate(x, onda(x));
    g.rotate(-0.85);
    for (const [cor, de, ate, l] of [
      ["#23211f", 20, 150, 22],
      ["#f2f1ef", 24, 146, 15],
      ["#1b53a1", 112, 146, 15],
    ]) {
      g.fillStyle = cor;
      g.beginPath();
      g.roundRect(de, -l / 2, ate - de, l, 4);
      g.fill();
    }
    g.fillStyle = "#23211f";
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(24, -9);
    g.lineTo(24, 9);
    g.fill();
    g.restore();
    g.globalAlpha = 1;
    return forma;
  }

  function trocar(n, como) {
    if (n === aberta) return;
    notas.parar();
    const sai = aberta;
    aberta = n;
    if (como === "direto" || calmo.matches) return parar();
    // Um terceiro painel no meio da troca: a atual termina e a nova começa.
    if (cena && n !== cena.entra && n !== cena.sai) parar();
    if (cena) cena.rumo = cena.entra === n ? 1 : -1;
    else comecar(n, sai);
    marcar();
  }

  // No toque, deslizar o dedo conduz a mesma troca.
  palco.addEventListener("pointerdown", (e) => {
    if (
      e.pointerType === "mouse" ||
      !e.isPrimary ||
      cena ||
      calmo.matches ||
      e.target.closest("textarea, .riscando canvas")
    )
      return;
    mao = { id: e.pointerId, x: e.clientX, y: e.clientY, ativa: false };
  });
  addEventListener("pointermove", (e) => {
    if (!mao || e.pointerId !== mao.id) return;
    const andou = mao.x - e.clientX;
    if (!mao.ativa) {
      const alvo = aberta + Math.sign(andou);
      if (Math.abs(andou) < 10 || Math.abs(andou) < Math.abs(e.clientY - mao.y))
        return;
      if (cena || !paineis[alvo]) return;
      mao.ativa = true;
      mao.lado = Math.sign(andou);
      comecar(alvo, aberta);
    }
    const avanco = andou * mao.lado;
    cena.p = Math.max(0, Math.min(0.95, avanco / cena.w));
    pintar();
  });
  const soltar = (e) => {
    if (!mao || e.pointerId !== mao.id) return;
    const { ativa } = mao;
    mao = null;
    if (!ativa || !cena) return;
    const engolir = (c) => (c.preventDefault(), c.stopPropagation());
    addEventListener("click", engolir, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", engolir, true), 60);
    if (e.type !== "pointercancel" && cena.p > 0.16) trocar(cena.entra);
    else cena.rumo = -1;
  };
  addEventListener("pointerup", soltar);
  addEventListener("pointercancel", soltar);

  ligarAbas(el, abas, paineis, seguinte, trocar, () => aberta);
  marcar();
  return {
    el,
    paineis,
    trocar,
    medir() {
      // Mudou a largura no meio da troca: vai direto ao fim.
      if (cena && Math.abs(palco.clientWidth - cena.w) > 1) {
        mao = null;
        parar();
      }
    },
    quadro(_, t) {
      // Tempo real: em aparelho lento a troca perde quadros, mas não demora mais.
      const dt = Math.min(0.12, Math.max(0, t - relogio) / 1000);
      relogio = t;
      if (!cena || mao?.ativa) return;
      cena.p += (dt / 0.85) * cena.rumo;
      if (cena.p >= 1 || cena.p <= 0) parar();
      else pintar();
    },
  };
}

function ligarAbas(el, abas, paineis, seguinte, trocar, qual) {
  abas.forEach((a, i) => {
    a.onclick = () => trocar(i);
    a.onkeydown = (e) => {
      const fim = abas.length - 1;
      const n = {
        ArrowRight: i === fim ? 0 : i + 1,
        ArrowLeft: i ? i - 1 : fim,
        Home: 0,
        End: fim,
      }[e.key];
      if (n === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      trocar(n);
      abas[n].focus();
    };
    paineis[i].setAttribute("role", "tabpanel");
    paineis[i].setAttribute("aria-labelledby", a.id);
  });
  seguinte.onclick = () => {
    trocar((qual() + 1) % abas.length);
    abas[qual()].focus({ preventScroll: true });
    el.scrollIntoView();
  };
}

const ponteiro = { x: 0, y: 0, t: -1e9 };
addEventListener("pointermove", (e) =>
  Object.assign(ponteiro, { x: e.clientX, y: e.clientY, t: performance.now() }),
);
document.body.classList.add("com-abas");
const grupos = [criarTroca($("#aplicativos"))];
/* Subsolo: um túnel sai do nome e liga os cômodos. É refeito quando a página muda de tamanho. */
const subsolo = document.createElementNS("http://www.w3.org/2000/svg", "svg");
subsolo.setAttribute("class", "subsolo");
subsolo.setAttribute("aria-hidden", "true");
document.body.prepend(subsolo);
let olhos = [];

const pedras = [
  "M4 40Q0 18 22 8Q48-6 72 8Q98 20 94 44Q88 66 56 66Q12 68 4 40Z",
  "M8 34Q8 10 36 6Q66 0 82 18Q100 40 74 52Q48 62 24 56Q8 50 8 34Z",
  "M2 24Q14 4 44 8Q80 8 96 26Q92 44 58 44Q16 48 2 24Z",
];
// Objetos enterrados, em dois tons do próprio chão.
const achados = {
  lapis:
    '<path d="M2 46L26 30H90Q98 30 98 38V54Q98 62 90 62H26Z"/><path class="r" d="M14 38L26 30L31 46L26 62L14 54ZM80 30H87V62H80Z"/>',
  disquete:
    '<path d="M10 6H78L94 22V88Q94 94 88 94H12Q6 94 6 88V12Q6 6 10 6Z"/><path class="r" d="M26 6H68V32H26ZM20 52H80V94H20Z"/><path d="M54 11h8v16h-8zM28 62H72V67H28ZM28 75H60V80H28Z"/>',
  moedas:
    '<circle cx="36" cy="58" r="33"/><circle class="r" cx="36" cy="58" r="23"/><path d="M33 44h7v28h-7z"/><circle cx="82" cy="34" r="22"/><circle class="r" cx="82" cy="34" r="14"/>',
  tecla:
    '<path d="M16 10H84Q92 10 94 20L99 80Q99 92 88 92H12Q1 92 1 80L6 20Q8 10 16 10Z"/><path class="r" d="M22 14H78Q84 14 85 21L88 62Q88 70 80 70H20Q12 70 12 62L15 21Q16 14 22 14Z"/><path d="M50 26L66 44H56V58H44V44H34Z"/>',
};

function cavar() {
  if (!larg) return;
  const y0 = scrollY;
  const W = document.body.clientWidth;
  const alto = document.body.offsetHeight;
  const estreita = innerWidth <= 1080;
  const celular = innerWidth <= 820;
  const cx = (s) => {
    const r = $(s).getBoundingClientRect();
    return { x: r.left, y: r.top + y0, w: r.width, fim: r.bottom + y0 };
  };
  const [apps, sobre, contato, terra] = [
    "#aplicativos .palco",
    ".comodo",
    ".gruta",
    ".terra",
  ].map(cx);
  const l = celular ? 26 : Math.max(38, Math.min(66, W * 0.042));
  const beira = W - (celular ? Math.max(60, apps.x + 42) : apps.x + l * 1.4);
  const rama = [];
  const boca = (x, y, s) => {
    const r = l * 0.55;
    const m = l / 2;
    return `<path d="M${x - m - r} ${y}Q${x - m} ${y} ${x - m} ${y - s * r}H${x + m}Q${x + m} ${y} ${x + m + r} ${y}V${y + s * 2}H${x - m - r}Z"/>`;
  };
  const toca = (x, y, r) => {
    const e = r * 0.36;
    return `<g class="toca"><ellipse cx="${x}" cy="${y}" rx="${r * 1.25}" ry="${r}"/>${[-1, 1].map((s) => `<g class="olho"><circle class="branco" cx="${x + s * r * 0.42}" cy="${y}" r="${e}"/><circle class="pupila" cx="${x + s * r * 0.42}" cy="${y}" r="${e * 0.52}"/></g>`).join("")}</g>`;
  };
  // Trecho de túnel entre dois cômodos. As pontas se abrem onde encostam neles.
  const tunel = (x1, y1, x2, y2, saida = true, chegada = true) => {
    // As pontas seguem retas até passar da abertura, para a emenda não fazer quina.
    const a = y1 + (saida ? l * 0.6 : 0);
    const b = y2 - (chegada ? l * 0.6 : 0);
    const c = (b - a) * 0.62;
    rama.push(
      `<path class="tunel" style="stroke-width:${l}px" d="M${x1} ${y1}V${a}C${x1} ${a + c} ${x2} ${b - c} ${x2} ${b}V${y2}"/>`,
    );
    if (saida) rama.push(boca(x1, y1, -1));
    if (chegada) rama.push(boca(x2, y2, 1));
  };

  // Ponto de partida: a cauda do g, ou uma toca quando o texto ocupa a largura toda.
  const g = letras[6];
  const xg = g.x + g.w / 2;
  // O túnel desce entre o título e as abas. Sem espaço ali, some atrás delas.
  const abas = cx("#aplicativos .abas");
  const titulo = cx("#aplicativos h2");
  const xApps = abas.x - l * 1.3;
  const cabe = !estreita && xApps - l > titulo.x + titulo.w;
  const chegaApps = cabe ? apps.y : abas.y + 20;
  let guarita = "";
  if (celular) {
    tunel(beira, terra.fim - 14, beira, chegaApps, false, false);
    rama.push(`<circle cx="${beira}" cy="${terra.fim - 14}" r="27"/>`);
    guarita = toca(beira, terra.fim - 14, 17);
  } else {
    const rx = fs * 0.37;
    rama.push(
      `<path d="M${xg - rx} ${chao}Q${xg - rx * 0.9} ${chao + fs * 0.42} ${xg} ${chao + fs * 0.42}T${xg + rx} ${chao}Z"/>`,
    );
    tunel(
      xg,
      chao + fs * 0.3,
      estreita ? beira : cabe ? xApps : W * 0.55,
      chegaApps,
      false,
      cabe,
    );
  }
  tunel(
    celular ? beira : W * 0.74,
    apps.fim,
    celular ? beira : W * 0.36,
    sobre.y,
  );
  tunel(celular ? W * 0.72 : W * 0.7, sobre.fim, W * 0.5, contato.y);

  const enterrar = (forma, x, y, t, giro) =>
    `<g transform="translate(${x} ${y}) rotate(${giro}) scale(${t / 100}) translate(-50 -40)">${forma}</g>`;
  const pedra = (n, x, y, t, giro = 0) =>
    enterrar(`<path d="${pedras[n]}"/>`, x, y, t, giro);
  const k = celular ? 0.6 : Math.max(0.8, Math.min(1.25, W / 1366));
  const coisas = [];
  const por = (x, y, t, fn) => coisas.push(fn(W * x, y, t * k));
  const p = (n, giro) => (x, y, t) => pedra(n, x, y, t, giro);
  const a = (nome, giro) => (x, y, t) => enterrar(achados[nome], x, y, t, giro);
  if (!celular) {
    if (!estreita) por(0.775, terra.fim + 34, 62, a("tecla", -14));
    por(0.9, terra.fim - 2, 96, p(1, 8));
    por(0.955, terra.fim + 58, 46, p(2, -10));
    por(0.4, terra.fim + 40, 84, p(0, 4));
    por(0.012, apps.y + 250, 92, p(0, 80));
    por(0.99, apps.y + 420, 84, p(1, 95));
  }
  const v1 = sobre.y - apps.fim;
  por(
    celular ? 0.24 : 0.14,
    apps.fim + (celular ? 92 : 130),
    72,
    a("disquete", -11),
  );
  por(celular ? 0.6 : 0.62, apps.fim + (celular ? 104 : v1 * 0.8), 21, toca);
  if (!celular) {
    por(0.88, apps.fim + v1 * 0.45, 100, a("lapis", 24));
    por(0.3, apps.fim + 62, 108, p(1, -6));
    por(0.02, apps.fim + 190, 76, p(2, 14));
    por(0.47, apps.fim + 48, 50, p(2, 8));
    por(0.985, apps.fim + v1 * 0.85, 84, p(0, 20));
  }
  por(
    celular ? 0.2 : 0.19,
    sobre.fim + (contato.y - sobre.fim) * 0.42,
    78,
    a("moedas", -6),
  );
  por(
    celular ? 0.42 : 0.37,
    sobre.fim + (contato.y - sobre.fim) * 0.62,
    62,
    p(2, 7),
  );
  if (!celular) {
    por(0.9, sobre.fim + (contato.y - sobre.fim) * 0.36, 90, p(0, -8));
    por(0.56, sobre.fim + (contato.y - sobre.fim) * 0.3, 40, p(1, 12));
  }

  por(
    celular ? 0.8 : 0.5,
    contato.fim + (alto - contato.fim) * (celular ? 0.68 : 0.45),
    20,
    toca,
  );
  por(
    celular ? 0.12 : 0.33,
    contato.fim + (alto - contato.fim) * 0.72,
    90,
    p(1, -5),
  );
  if (!celular) {
    por(0.69, contato.fim + (alto - contato.fim) * 0.66, 70, p(0, 12));
    por(0.985, contato.fim + (alto - contato.fim) * 0.85, 96, p(2, -12));
  }

  subsolo.style.height = `${alto}px`;
  subsolo.setAttribute("viewBox", `0 0 ${W} ${alto}`);
  subsolo.innerHTML = `<g class="coisas">${coisas.join("")}</g><g class="vao">${rama.join("")}</g>${guarita}`;
  olhos = $$(".pupila", subsolo).map((el) => ({
    el,
    x: +el.getAttribute("cx"),
    y: +el.getAttribute("cy"),
    r: +el.getAttribute("r"),
  }));
}
addEventListener("pointermove", (e) => {
  if (calmo.matches) return;
  for (const o of olhos) {
    const a = Math.atan2(e.clientY + scrollY - o.y, e.clientX - o.x);
    o.el.setAttribute(
      "transform",
      `translate(${Math.cos(a) * o.r * 0.75} ${Math.sin(a) * o.r * 0.75})`,
    );
  }
});

/* Contato: as duas criaturas passeiam sobre o e-mail, como a da abertura sobre o nome. */
const fim = (() => {
  const link = $(".email");
  const tela = $(".palanque canvas");
  const nova = (extra) => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    ar: false,
    dir: 1,
    alvo: 0,
    espera: 1,
    pisca: 2,
    pes: [],
    ...extra,
  });
  const dupla = [
    nova({ espera: 2 }),
    nova({ cor1: "#f0bf4c", cor2: "#b07f1d", olhos: 2, dir: -1, espera: 4 }),
  ];
  let m = null;
  vigia.observe(tela);
  return {
    medir() {
      const base = tela.getBoundingClientRect();
      const r = link.getBoundingClientRect();
      if (m && m.larg === base.width && m.esq === r.left - base.left) return;
      const est = getComputedStyle(link);
      const tam = parseFloat(est.fontSize);
      const lab = document.createElement("canvas");
      lab.width = Math.ceil(r.width);
      lab.height = Math.ceil(tam * 1.4);
      const k = lab.getContext("2d", { willReadFrequently: true });
      k.font = `${est.fontWeight} ${tam}px ${est.fontFamily}`;
      k.letterSpacing = est.letterSpacing;
      k.fillText(link.textContent, 0, tam);
      const px = k.getImageData(0, 0, lab.width, lab.height).data;
      const topo = Array.from({ length: lab.width }, (_, x) => {
        for (let y = 0; y < lab.height; y++)
          if (px[(y * lab.width + x) * 4 + 3] > 120) return y - tam;
        return null;
      });
      const piso = base.height;
      const esq = r.left - base.left;
      const f = Math.max(92, Math.min(190, tam * 1.75));
      const dpr = Math.min(devicePixelRatio, 2);
      tela.width = Math.round(base.width * dpr);
      tela.height = Math.round(base.height * dpr);
      const solo = (x) => piso + (topo[Math.round(x - esq)] ?? 0);
      const meio = esq + r.width / 2;
      m = {
        larg: base.width,
        esq,
        dpr,
        alt: base.height,
        f,
        mundos: [
          { solo, fs: f, de: esq + f * 0.1, ate: meio - f * 0.4 },
          { solo, fs: f, de: meio + f * 0.4, ate: esq + r.width - f * 0.1 },
        ],
      };
      dupla.forEach((q, i) =>
        nascer(q, m.mundos[i], esq + r.width * [0.3, 0.66][i]),
      );
    },
    quadro(dt, t) {
      if (!m || !visiveis.has(tela)) return;
      const g = tela.getContext("2d");
      g.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
      g.clearRect(0, 0, m.larg, m.alt);
      const r = tela.getBoundingClientRect();
      const mira = {
        x: ponteiro.x - r.left,
        y: ponteiro.y - r.top,
        t: ponteiro.t,
      };
      dupla.forEach((q, i) => {
        passo(dt, q, m.mundos[i], calmo.matches ? "parada" : "ia");
        criatura(g, t, q, m.f, "ia", mira);
      });
    },
  };
})();

const copiar = $(".copiar");
copiar.onclick = async () => {
  const aviso = copiar.lastChild;
  try {
    await navigator.clipboard.writeText($(".email").textContent);
    aviso.textContent = txt("E-mail copiado", "Email copied");
  } catch {
    getSelection().selectAllChildren($(".email"));
    aviso.textContent = txt(
      "Selecionado, use Ctrl+C",
      "Selected, press Ctrl+C",
    );
  }
  setTimeout(
    () => (aviso.textContent = txt("Copiar e-mail", "Copy email")),
    3000,
  );
};

function abrirEndereco() {
  for (const g of grupos) {
    const n = g.paineis.findIndex((p) => `#${p.id}` === location.hash);
    if (n < 0) continue;
    g.trocar(n, "direto");
    g.el.scrollIntoView();
  }
}
addEventListener("hashchange", abrirEndereco);

const agoraH = new Date().getHours();
mudarHora(
  agoraH < 5 || agoraH > 18
    ? "noite"
    : agoraH < 10
      ? "manha"
      : agoraH < 17
        ? "tarde"
        : "anoitecer",
);
mudarModo(modo);
mostrarHoras();
mostrarFinancas();
document.fonts.ready.then(() => {
  medir();
  pintarFundo();
  nascer(b, abertura(), Math.min(larg * 0.62, larg - 60));
  fim.medir();
  cavar();
  new ResizeObserver(cavar).observe(document.body);
  new ResizeObserver(fim.medir).observe($("footer"));
  for (const g of grupos) {
    g.medir();
    new ResizeObserver(g.medir).observe($(".cabeca", g.el));
  }
  abrirEndereco();
  requestAnimationFrame(quadro);
  let w = innerWidth;
  new ResizeObserver(() => {
    const mudou = innerWidth !== w;
    w = innerWidth;
    if (mudou) arrumar();
    medir();
    pintarFundo();
    if (mudou) nascer(b, abertura(), Math.min(larg * 0.62, larg - 60));
  }).observe(inicio);
});
