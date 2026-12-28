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
  // A criatura dos mods tem dois olhos.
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

const sala = $(".sala");
const visiveis = new Set();
const vigia = new IntersectionObserver((es) => {
  for (const e of es) visiveis[e.isIntersecting ? "add" : "delete"](e.target);
});
[frente, sala, $(".h-app")].forEach((c) => vigia.observe(c));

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
  if (visiveis.has(sala)) jogar(dt, t);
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
    if (!e.repeat)
      (visiveis.has(sala) && !visiveis.has(frente) ? trocarQuem : alternar)();
    return;
  }
  if (
    modo !== "manual" ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target.matches?.("input,textarea,select")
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

/* Open Session Panel: cargos e valores padrão do mod. 0 bloqueado, 1 apenas em si, 2 qualquer jogador. */
const permissoes = [
  ["heal", txt("Curar", "Heal"), 1],
  ["respawn", txt("Reaparecer", "Respawn"), 1],
  ["bring", txt("Trazer jogador", "Bring player"), 1],
  ["freeze", txt("Congelar", "Freeze"), 1],
  ["fly", txt("Voar", "Fly"), 1],
  ["speed", txt("Mudar a velocidade", "Change speed"), 1],
  ["tools", txt("Liberar ferramentas", "Allow tools"), 1],
  ["announce", txt("Enviar anúncios", "Send announcements"), 0],
  ["rain", txt("Mudar a chuva", "Change the rain"), 0],
];
const cargos = {
  guest: { nome: txt("Convidado", "Guest"), v: {} },
  self: {
    nome: txt("Apenas em si", "Self only"),
    v: { heal: 1, respawn: 1, fly: 1, speed: 1, tools: 1 },
  },
  helper: {
    nome: txt("Ajudante", "Helper"),
    v: { heal: 2, respawn: 2, bring: 2, announce: 2 },
  },
  moderator: {
    nome: txt("Moderador", "Moderator"),
    v: {
      heal: 2,
      respawn: 2,
      bring: 2,
      freeze: 2,
      speed: 2,
      tools: 2,
      announce: 2,
    },
  },
  admin: {
    nome: txt("Administrador", "Administrator"),
    v: Object.fromEntries(permissoes.map((p) => [p[0], 2])),
  },
};
const jogadores = [
  { nome: "Ana", cargo: "guest" },
  { nome: "Bruno", cargo: "guest" },
  { nome: "Caio", cargo: "guest" },
];
let jogador = jogadores[0];
const O = Object.fromEntries($$("[data-o]").map((e) => [e.dataset.o, e]));
const escolha = $("#cargo");
for (const [id, c] of Object.entries(cargos))
  escolha.add(new Option(c.nome, id));
for (const j of jogadores) {
  const l = document.createElement("label");
  l.innerHTML = `<input type="radio" name="jogador"><span>${j.nome}<small></small></span>`;
  l.firstChild.onchange = () => {
    jogador = j;
    mostrarOsp();
  };
  j.el = $("small", l);
  j.radio = l.firstChild;
  $(".o-jogadores").append(l);
}
escolha.onchange = () => {
  jogador.cargo = escolha.value;
  mostrarOsp();
};
const linhasOsp = permissoes.map(([id, nome, alvo]) => {
  const li = document.createElement("li");
  li.innerHTML = `<span>${nome}</span><button type="button"></button>`;
  li.lastChild.onclick = () => {
    const v = cargos[jogador.cargo].v;
    v[id] = ((v[id] ?? 0) + (alvo ? 1 : 2)) % (alvo ? 3 : 4);
    mostrarOsp();
  };
  $(".o-perms ul").append(li);
  return { id, nome, alvo, botao: li.lastChild };
});
function mostrarOsp() {
  const c = cargos[jogador.cargo];
  O.nome.textContent = jogador.nome;
  O.cargo.textContent = c.nome;
  escolha.value = jogador.cargo;
  for (const j of jogadores) {
    j.el.textContent = cargos[j.cargo].nome;
    j.radio.checked = j === jogador;
  }
  for (const { id, nome, alvo, botao } of linhasOsp) {
    const v = c.v[id] ?? 0;
    botao.dataset.v = v;
    botao.textContent = [
      txt("Bloqueado", "Blocked"),
      txt("Apenas em si", "Self only"),
      alvo
        ? txt("Qualquer jogador", "Any player")
        : txt("Permitido", "Allowed"),
    ][v];
    botao.ariaLabel = `${nome}: ${botao.textContent}. ${txt("Alterar", "Change")}`;
  }
}

/* Control R.E.P.O.: só a ideia do mod, numa sala de 120 x 62. Não reproduz o jogo. */
const rApp = $(".r-app");
const dica = $(".r-dica");
const monstro = { x: 60, y: 34, dir: 1 };
const amigos = [
  { nome: "Ana", cor: "#8fd0b4", x: 24, y: 20, ax: 24, ay: 20, pego: 0 },
  { nome: "Bruno", cor: "#9dbbe8", x: 98, y: 44, ax: 98, ay: 44, pego: 0 },
];
const destino = { x: 60, y: 34 };
const ir = new Set();
let quem = "ia";
let pegos = 0;
const toque = matchMedia("(pointer: coarse)");
const dist = (a, c) => Math.hypot(a.x - c.x, a.y - c.y);
const prender = (e) => {
  e.x = Math.max(8, Math.min(112, e.x));
  e.y = Math.max(12, Math.min(54, e.y));
};
function andar(e, x, y, passo) {
  const d = Math.hypot(x - e.x, y - e.y);
  if (d < 0.5) return;
  const p = Math.min(d, passo);
  e.x += ((x - e.x) / d) * p;
  e.y += ((y - e.y) / d) * p;
}
function contar() {
  if (quem === "ia")
    dica.textContent = txt(
      "O monstro age sozinho. Escolha “Você” para assumir.",
      "The monster acts on its own. Choose “You” to take over.",
    );
  else if (!pegos)
    dica.textContent = toque.matches
      ? txt(
          "Agora ele obedece a você. Toque na sala para levá-lo até os amigos.",
          "Now it obeys you. Tap the room to lead it to the friends.",
        )
      : txt(
          "Agora ele obedece a você. Mova o mouse pela sala e alcance os amigos.",
          "Now it obeys you. Move the mouse around the room and catch the friends.",
        );
  else
    dica.textContent = txt(
      `Você alcançou ${pegos} ${pegos === 1 ? "vez" : "vezes"}. Escolha “O computador” para devolver o monstro.`,
      `You caught them ${pegos} ${pegos === 1 ? "time" : "times"}. Choose “The computer” to hand the monster back.`,
    );
}
function mudarQuem(q) {
  quem = q;
  pegos = 0;
  ir.clear();
  Object.assign(destino, { x: monstro.x, y: monstro.y });
  rApp.classList.toggle("voce", q === "voce");
  $(`[name=quem][value=${q}]`).checked = true;
  contar();
}
const trocarQuem = () => mudarQuem(quem === "ia" ? "voce" : "ia");
for (const i of $$("[name=quem]")) i.onchange = () => mudarQuem(i.value);
function apontar(e) {
  const r = sala.getBoundingClientRect();
  destino.x = ((e.clientX - r.left) / r.width) * 120;
  destino.y = ((e.clientY - r.top) / r.height) * 62;
}
sala.onpointermove = (e) => quem === "voce" && apontar(e);
sala.onpointerdown = (e) => {
  if (quem === "ia") mudarQuem("voce");
  apontar(e);
};
const setas = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
sala.onkeydown = (e) => {
  if (!setas[e.key] || quem !== "voce") return;
  e.preventDefault();
  e.stopPropagation();
  ir.add(e.key);
};
addEventListener("keyup", (e) => ir.delete(e.key));
sala.onblur = () => ir.clear();
function jogar(dt, t) {
  const parado = calmo.matches && quem === "ia";
  const antes = monstro.x;
  if (quem === "voce") {
    if (ir.size) {
      destino.x = monstro.x;
      destino.y = monstro.y;
      for (const k of ir) {
        destino.x += setas[k][0] * 6;
        destino.y += setas[k][1] * 6;
      }
    }
    andar(monstro, destino.x, destino.y, 46 * dt);
  } else if (!parado) {
    const alvo = amigos
      .filter((a) => !a.pego)
      .sort((a, c) => dist(a, monstro) - dist(c, monstro))[0];
    if (alvo) andar(monstro, alvo.x, alvo.y, 13 * dt);
  }
  prender(monstro);
  if (Math.abs(monstro.x - antes) > 0.02)
    monstro.dir = Math.sign(monstro.x - antes);
  for (const a of amigos) {
    if (a.pego) {
      a.pego = Math.max(0, a.pego - dt);
      // Quem foi alcançado volta longe do monstro.
      if (!a.pego)
        Object.assign(
          a,
          { x: monstro.x > 60 ? 12 : 108, y: a === amigos[0] ? 20 : 46 },
          { ax: 60, ay: 34 },
        );
      continue;
    }
    if (parado) continue;
    const d = dist(a, monstro);
    if (d < 26) {
      let fx = (a.x - monstro.x) / d;
      let fy = (a.y - monstro.y) / d;
      // Perto da parede, escapa de lado em vez de ficar encurralado à toa.
      if (a.x < 14 || a.x > 106) fy = fy < 0 && a.y > 16 ? -1 : 1;
      if (a.y < 16 || a.y > 50) fx = fx < 0 && a.x > 14 ? -1 : 1;
      andar(a, a.x + fx * 10, a.y + fy * 10, 22 * dt);
      a.ax = a.x;
      a.ay = a.y;
    } else {
      if (Math.hypot(a.ax - a.x, a.ay - a.y) < 1)
        Object.assign(a, {
          ax: 12 + Math.random() * 96,
          ay: 16 + Math.random() * 34,
        });
      andar(a, a.ax, a.ay, 9 * dt);
    }
    prender(a);
    if (dist(a, monstro) < 9) {
      a.pego = 1.6;
      // Fica ao lado do monstro, do lado em que há espaço.
      a.x =
        monstro.x +
        (monstro.x > 90 || (monstro.x > 30 && a.x < monstro.x) ? -13 : 13);
      a.y = monstro.y + 1.5;
      if (quem === "voce") {
        pegos++;
        contar();
      }
    }
  }
  desenharSala(t);
}
function desenharSala(t) {
  const dpr = Math.min(devicePixelRatio, 2);
  const w = Math.round(sala.clientWidth * dpr);
  if (sala.width !== w) {
    sala.width = w;
    sala.height = Math.round((w * 62) / 120);
  }
  const g = sala.getContext("2d");
  const k = w / 120;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = "#56472c";
  g.fillRect(0, 0, 120, 62);
  g.fillStyle = "#4b3d25";
  for (let y = 10; y < 62; y += 10.4) g.fillRect(0, y, 120, 0.4);
  g.textAlign = "center";
  g.font = `700 ${(15 * dpr) / k}px Cantarell,"Open Sans",sans-serif`;
  const sombra = (e, r) => {
    g.fillStyle = "#2b241966";
    g.beginPath();
    g.ellipse(e.x, e.y + r * 1.15, r, r * 0.3, 0, 0, 7);
    g.fill();
  };
  const olho = (x, y, r, dx, dy) => {
    g.fillStyle = "#fff6e6";
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    g.fillStyle = "#23130e";
    g.beginPath();
    g.arc(x + dx * r * 0.4, y + dy * r * 0.4, r * 0.5, 0, 7);
    g.fill();
  };
  for (const a of [...amigos].sort((p, q) => p.y - q.y)) {
    const tremor = a.pego && !calmo.matches ? Math.sin(t / 25) * 0.5 : 0;
    const d = dist(a, monstro) || 1;
    const dx = (monstro.x - a.x) / d;
    const dy = (monstro.y - a.y) / d;
    sombra(a, 4);
    g.fillStyle = a.cor;
    g.beginPath();
    g.roundRect(a.x - 3.6 + tremor, a.y - 4.6, 7.2, 9.4, 2.2);
    g.fill();
    olho(a.x - 1.6 + tremor, a.y - 1.4, 1.35, dx, dy);
    olho(a.x + 1.6 + tremor, a.y - 1.4, 1.35, dx, dy);
    g.fillStyle = "#fff6e6";
    g.fillText(
      a.pego ? `${a.nome}: ${txt("“Ai!”", "“Ouch!”")}` : a.nome,
      a.x,
      a.y - 6.6,
    );
  }
  sombra(monstro, 6.4);
  g.strokeStyle = g.fillStyle = cor1;
  g.lineWidth = 0.7;
  g.lineCap = "round";
  g.beginPath();
  for (const { a, c } of pelos) {
    g.moveTo(monstro.x + Math.cos(a) * 6, monstro.y + Math.sin(a) * 6);
    g.lineTo(
      monstro.x + Math.cos(a) * 6 * (1.1 + c),
      monstro.y + Math.sin(a) * 6 * (1.1 + c),
    );
  }
  g.stroke();
  g.beginPath();
  g.arc(monstro.x, monstro.y, 6.2, 0, 7);
  g.fill();
  olho(monstro.x + monstro.dir * 1.8, monstro.y - 0.6, 3.3, monstro.dir, 0);
  g.fillStyle = "#fff6e6";
  g.fillText(
    quem === "voce" ? txt("Você", "You") : txt("Computador", "Computer"),
    monstro.x,
    monstro.y - 9.4,
  );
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

/* Exemplos guiados: o visitante usa o controle destacado ou deixa a página fazer. */
const guias = {};
function criarGuia(id, demo, zerar, passos) {
  const el = $(`[data-guia=${id}]`);
  const itens = $$("li", el);
  const botao = $("button", el);
  let n = 0;
  let mexeu = false;
  const conferir = () => {
    if (n < passos.length && passos[n].ok?.()) avancar();
  };
  function avancar() {
    n++;
    mexeu = true;
    mostrar();
    const alvo = passos[n - 1].ver?.() ?? passos[n]?.alvo();
    // Em telas estreitas o guia fica preso embaixo e não pode cobrir o resultado.
    if (alvo)
      alvo.style.scrollMarginBottom =
        getComputedStyle(el).position === "sticky"
          ? `${el.offsetHeight + 16}px`
          : "16px";
    alvo?.scrollIntoView({
      block: "nearest",
      behavior: calmo.matches ? "auto" : "smooth",
    });
  }
  function mostrar() {
    itens.forEach((li, i) => {
      li.className =
        i < n
          ? i === n - 1
            ? "feito ultimo"
            : "feito"
          : i === n
            ? "agora"
            : "";
      li.ariaCurrent = i === n ? "step" : null;
    });
    el.classList.toggle("andando", mexeu);
    for (const a of $$(".aqui", demo)) a.classList.remove("aqui");
    if (n < passos.length) passos[n].alvo()?.classList.add("aqui");
    botao.textContent =
      n === passos.length
        ? txt("Recomeçar", "Start over")
        : n
          ? txt("Próximo passo", "Next step")
          : txt("Ver exemplo", "See example");
  }
  botao.onclick = () => {
    if (n === passos.length) {
      zerar();
      n = 0;
      mexeu = false;
      return mostrar();
    }
    const antes = n;
    passos[n].fazer?.();
    if (n === antes && !passos[n].espera) avancar();
  };
  for (const ev of ["click", "change"])
    demo.addEventListener(ev, () => setTimeout(conferir));
  $("ol", el).ariaLive = "polite";
  mostrar();
  guias[id] = { conferir };
}
criarGuia(
  "osp",
  $(".o-app"),
  () => {
    for (const j of jogadores) j.cargo = "guest";
    cargos.guest.v = {};
    jogador = jogadores[0];
    mostrarOsp();
  },
  [
    {
      alvo: () => escolha,
      fazer: () => {
        jogador = jogadores[0];
        jogador.cargo = "helper";
        mostrarOsp();
      },
      ok: () => jogadores[0].cargo === "helper",
      ver: () => $(".o-perms"),
    },
    {
      alvo: () => jogadores[2].radio.nextElementSibling,
      fazer: () => jogadores[2].radio.click(),
      ok: () => jogador === jogadores[2],
      ver: () => $(".o-perms"),
    },
    {
      alvo: () => linhasOsp.at(-1).botao,
      fazer: () => {
        cargos.guest.v.rain = 2;
        jogador = jogadores[2];
        jogador.cargo = "guest";
        mostrarOsp();
      },
      ok: () => cargos.guest.v.rain === 2,
      ver: () => linhasOsp.at(-1).botao,
    },
  ],
);
/* Mods: dois painéis lado a lado e uma criatura que puxa o que está fora.
   Sem JavaScript, os projetos aparecem um abaixo do outro. */
const suave = (t) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t));
// Três trancos na corda, cada um mais longo que o anterior.
const trancos = [
  [0.16, 0.2],
  [0.34, 0.3],
  [0.52, 0.5],
];
const puxada = (t) =>
  trancos.reduce((s, [ini, peso]) => s + peso * suave((t - ini) / 0.2), 0);

/* Aplicativos: cada um abre com um gesto do próprio assunto.
   Horas: um ponteiro dá a volta. Finanças: a barra da fatura desce e se divide. */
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
    seguinte.textContent = aberta
      ? `← ${txt("Ver", "See")} ${nomes[0]}`
      : `${txt("Ver", "See")} ${nomes[1]} →`;
  }
  function comecar(entra) {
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
    cena = { entra, p: 0, rumo: 1, alturas, w: r.width, y0, y1, dpr };
    tela.hidden = false;
    tela.style.top = `${y0}px`;
    tela.style.height = `${y1 - y0}px`;
    tela.width = Math.round(r.width * dpr);
    tela.height = Math.round((y1 - y0) * dpr);
    palco.classList.add("mexendo");
    paineis[entra].classList.add("entrando");
    pintar();
  }
  function parar() {
    cena = null;
    tela.hidden = true;
    palco.classList.remove("mexendo");
    palco.style.height = "";
    for (const p of paineis) {
      p.classList.remove("entrando");
      p.style.clipPath = "";
    }
    marcar();
  }
  function pintar() {
    const { entra, p, alturas, w, y0, y1, dpr } = cena;
    const h = y1 - y0;
    const g = tela.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    palco.style.height = `${alturas[1 - entra] + (alturas[entra] - alturas[1 - entra]) * suave(p)}px`;
    paineis[entra].style.clipPath =
      `polygon(${(entra ? dividir : girar)(g, p, w, h).map(([x, y]) => `${x.toFixed(1)}px ${(y + y0).toFixed(1)}px`)})`;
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

  function trocar(n, como) {
    if (n === aberta) return;
    aberta = n;
    if (como === "direto" || calmo.matches) return parar();
    if (cena) cena.rumo = cena.entra === n ? 1 : -1;
    else comecar(n);
    marcar();
  }

  // No toque, deslizar o dedo conduz a mesma troca.
  palco.addEventListener("pointerdown", (e) => {
    if (
      e.pointerType === "mouse" ||
      !e.isPrimary ||
      cena ||
      calmo.matches ||
      e.target.closest("textarea")
    )
      return;
    mao = { id: e.pointerId, x: e.clientX, y: e.clientY, ativa: false };
  });
  addEventListener("pointermove", (e) => {
    if (!mao || e.pointerId !== mao.id) return;
    const avanco = (mao.x - e.clientX) * (aberta ? -1 : 1);
    if (!mao.ativa) {
      if (avanco < 10 || avanco < Math.abs(e.clientY - mao.y) || cena) return;
      mao.ativa = true;
      comecar(1 - aberta);
    }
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
      const n = { ArrowRight: 1 - i, ArrowLeft: 1 - i, Home: 0, End: 1 }[e.key];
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
    trocar(1 - qual());
    abas[qual()].focus({ preventScroll: true });
    el.scrollIntoView();
  };
}

function criarGrupo(el, aparencia) {
  const abas = $$("[role=tab]", el);
  const paineis = $$(".obra", el);
  const palco = $(".palco", el);
  const tela = document.createElement("canvas");
  tela.ariaHidden = "true";
  const seguinte = document.createElement("button");
  seguinte.type = "button";
  seguinte.className = "seguinte";
  const nomes = abas.map((a) => a.firstChild.textContent);
  const puxadores = nomes.map((nome, i) => {
    const p = document.createElement("button");
    p.type = "button";
    p.className = `puxador ${i ? "dir" : "esq"}`;
    p.textContent = nome;
    p.tabIndex = -1;
    p.ariaHidden = "true";
    p.onpointerenter = (e) => (espiando = e.pointerType === "mouse" ? i : -1);
    p.onpointerleave = () => (espiando = -1);
    p.onclick = () => trocar(i);
    return p;
  });
  palco.append(...puxadores);
  palco.after(seguinte);
  el.append(tela);
  $(".abas", el).hidden = false;

  let aberta = 0;
  let pos = 0; // 0 mostra o primeiro painel, 1 o segundo
  let vel = 0;
  let mexendo = false;
  let espiando = -1; // painel sob o mouse na margem
  let corda = null;
  let mao = null;
  let alturas = [0, 0];
  let passoW = 1;
  let m = null;
  let salto = null;
  const q = {
    x: 0,
    y: 0,
    vx: 0,
    dir: 1,
    pisca: 2,
    pes: [-1.15, -0.45, 0.45, 1.15].map((o) => ({ o, x: 0, y: 0 })),
    ...aparencia,
  };

  function medir() {
    const base = tela.getBoundingClientRect();
    const eu = el.getBoundingClientRect();
    const r = abas.map((a) => a.getBoundingClientRect());
    const p = palco.getBoundingClientRect();
    const topo = r[0].top - eu.top - 120;
    const dpr = Math.min(devicePixelRatio, 2);
    m = {
      f: innerWidth > 820 ? 200 : 150,
      dpr,
      w: base.width,
      h: 120 + r[0].height + 70,
      chao: 120,
      borda: 120 + r[0].height,
      x: r.map((a) => a.right - base.left - Math.min(52, a.width * 0.25)),
      esq: p.left - base.left,
      larg: p.width,
    };
    tela.style.top = `${topo}px`;
    tela.style.height = `${m.h}px`;
    tela.width = Math.round(m.w * dpr);
    tela.height = Math.round(m.h * dpr);
    passoW =
      p.width + parseFloat(getComputedStyle(palco).getPropertyValue("--vao"));
    if (!salto) pousar();
  }
  function pousar(x = m.x[aberta]) {
    q.x = x;
    q.y = m.chao - m.f * 0.215;
    for (const p of q.pes)
      Object.assign(p, { x: q.x + p.o * m.f * 0.13, y: m.chao });
  }
  function marcar() {
    abas.forEach((a, i) => {
      a.ariaSelected = i === aberta;
      a.tabIndex = i === aberta ? 0 : -1;
      paineis[i].inert = i !== aberta;
      paineis[i].classList.toggle("fora", i !== aberta);
      puxadores[i].hidden = i === aberta && !mexendo;
    });
    seguinte.textContent = aberta
      ? `← ${txt("Ver", "See")} ${nomes[0]}`
      : `${txt("Ver", "See")} ${nomes[1]} →`;
  }
  function posicionar() {
    const giro = Math.max(-1, Math.min(1, vel * 0.4));
    for (const i of [0, 1]) {
      const parado = !mexendo && i === aberta;
      const x = (i - pos) * passoW;
      paineis[i].style.transform = parado
        ? ""
        : `translateX(${x}px) rotate(${giro}deg)`;
      // Em telas largas, só 88px de cada lado mostram o painel que está fora.
      const fora = passoW - palco.clientWidth + 72;
      paineis[i].style.clipPath = parado
        ? ""
        : `inset(0 ${Math.max(0, x - fora)}px 0 ${Math.max(0, -x - fora)}px round 14px)`;
      // O nome na ponta acompanha o painel e some quando ele entra.
      const perto = Math.abs(i - pos);
      puxadores[i].style.transform =
        `translateX(${(perto - 1) * passoW * (i ? 1 : -1)}px)`;
      paineis[i].style.setProperty(
        "--ver",
        parado ? 1 : Math.max(0, Math.min(1, (1 - perto) * 5 - 0.15)),
      );
      puxadores[i].style.opacity = Math.max(0, 1 - (1 - perto) * 7);
    }
    if (mexendo)
      palco.style.height = `${alturas[0] + (alturas[1] - alturas[0]) * Math.max(0, Math.min(1, pos))}px`;
  }
  function comecar() {
    if (mexendo) return;
    alturas = paineis.map((p) => {
      p.style.height = "auto";
      const h = p.offsetHeight;
      p.style.height = "";
      return h;
    });
    mexendo = true;
    palco.classList.add("mexendo");
    marcar();
  }
  function parar() {
    mexendo = false;
    pos = aberta;
    vel = 0;
    palco.classList.remove("mexendo");
    palco.style.height = "";
    marcar();
    posicionar();
  }
  function pular() {
    if (Math.abs(q.x - m.x[aberta]) > 2) salto = { t: 0, de: q.x };
  }
  function trocar(n, como = "corda") {
    if (n === aberta) return;
    espiando = -1;
    if (como === "direto" || calmo.matches) {
      aberta = n;
      corda = salto = null;
      parar();
      if (m) pousar();
      return;
    }
    comecar();
    aberta = n;
    marcar();
    corda = null;
    if (como === "corda") {
      // Em cliques seguidos, ela puxa da aba em que já está.
      const x =
        Math.abs(q.x - m.x[0]) < Math.abs(q.x - m.x[1]) ? m.x[0] : m.x[1];
      salto = null;
      pousar(x);
      corda = { t: 0, de: pos, para: n, solta: 0, x };
    }
    if (!corda) pular();
  }

  function mover(dt) {
    if (mao?.ativa) return;
    let alvo = aberta;
    if (corda) {
      corda.t += dt * 1.25;
      alvo = corda.de + (corda.para - corda.de) * puxada(corda.t);
      const canto =
        m.esq + (corda.para - pos) * passoW + (corda.para ? 0 : m.larg);
      if (!corda.solta && (corda.para ? canto < q.x + 30 : canto > q.x - 30))
        corda.solta = corda.t;
      if (corda.t > 0.74) {
        corda = null;
        pular();
      }
    } else if (espiando === 1 - aberta && !calmo.matches)
      alvo = aberta + (aberta ? -1 : 1) * (18 / passoW);
    if (!mexendo && Math.abs(alvo - pos) < 1e-4) return;
    comecar();
    vel += ((alvo - pos) * 230 - vel * 25) * dt;
    pos += vel * dt;
    if (
      !corda &&
      alvo === aberta &&
      Math.abs(pos - alvo) < 0.0006 &&
      Math.abs(vel) < 0.01
    )
      parar();
    else posicionar();
  }

  function desenhar(dt, t) {
    const { f, chao } = m;
    const g = tela.getContext("2d");
    g.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
    g.clearRect(0, 0, m.w, m.h);
    let forca = 0;
    if (corda && !corda.solta) {
      const lado = corda.para ? 1 : -1;
      forca = Math.min(
        1,
        (puxada(corda.t + 0.05) - puxada(corda.t - 0.05)) * 4,
      );
      q.dir = lado;
      q.x = corda.x - lado * forca * f * 0.09;
    }
    if (salto) {
      salto.t = Math.min(1, salto.t + dt / 0.36);
      q.x = salto.de + (m.x[aberta] - salto.de) * suave(salto.t);
      q.dir = Math.sign(m.x[aberta] - salto.de);
      q.y = chao - f * 0.215 - Math.sin(Math.PI * salto.t) * f * 0.26;
      for (const p of q.pes)
        Object.assign(p, { x: q.x + p.o * f * 0.1, y: q.y + f * 0.205 });
      if (salto.t === 1) {
        salto = null;
        pousar();
      }
    } else q.y = chao - f * 0.215 + forca * f * 0.05;
    if ((q.pisca -= dt) < -0.12) q.pisca = 2 + Math.random() * 4;

    if (corda && (!corda.solta || corda.t - corda.solta < 0.12)) {
      const lado = corda.para ? 1 : -1;
      const canto =
        m.esq + (corda.para - pos) * passoW + (corda.para ? 22 : m.larg - 22);
      const cy = m.borda + 22;
      const voo = suave(corda.t / 0.16);
      const ax = q.x + lado * f * 0.1;
      const ay = q.y + f * 0.03;
      const fx = ax + (canto - ax) * voo;
      const fy = ay + (cy - ay) * voo - Math.sin(Math.PI * voo) * 46;
      g.globalAlpha = corda.solta ? 1 - (corda.t - corda.solta) / 0.12 : 1;
      g.strokeStyle = "#f2dfb8";
      g.lineWidth = 3;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(ax, ay);
      g.quadraticCurveTo(
        (ax + fx) / 2,
        (ay + fy) / 2 + (1 - forca) * 26,
        fx,
        fy,
      );
      g.stroke();
      g.beginPath();
      g.arc(fx, fy, 7, 0, 7);
      g.stroke();
      g.globalAlpha = 1;
    }
    const r = tela.getBoundingClientRect();
    const mira = {
      x: ponteiro.x - r.left,
      y: ponteiro.y - r.top,
      t: corda || salto ? -1e9 : ponteiro.t,
    };
    criatura(g, t, q, f, "ia", mira);
  }

  // Arrastar: pela ponta do outro painel ou pela área livre; no toque, pelo painel todo.
  palco.addEventListener("pointerdown", (e) => {
    if (e.button || !e.isPrimary) return;
    const ponta = e.target.closest(".puxador");
    if (
      e.pointerType === "mouse"
        ? !ponta && !paineis.includes(e.target)
        : e.target.closest(".sala,textarea,select")
    )
      return;
    mao = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      de: pos,
      ativa: false,
      ux: e.clientX,
      ut: e.timeStamp,
      v: 0,
    };
  });
  addEventListener("pointermove", (e) => {
    if (!mao || e.pointerId !== mao.id) return;
    const dx = e.clientX - mao.x;
    if (!mao.ativa) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - mao.y))
        return;
      mao.ativa = true;
      mao.de = pos;
      corda = null;
      comecar();
      document.body.classList.add("puxando");
    }
    let p = mao.de - dx / passoW;
    if (p < 0) p *= 0.25;
    if (p > 1) p = 1 + (p - 1) * 0.25;
    const tempo = Math.max(1, e.timeStamp - mao.ut);
    mao.v = mao.v * 0.6 + (-(e.clientX - mao.ux) / passoW / tempo) * 1000 * 0.4;
    mao.ux = e.clientX;
    mao.ut = e.timeStamp;
    pos = p;
    vel = mao.v;
    posicionar();
  });
  const soltar = (e) => {
    if (!mao || e.pointerId !== mao.id) return;
    const { ativa, v, ut } = mao;
    mao = null;
    if (!ativa) return;
    espiando = -1;
    document.body.classList.remove("puxando");
    // O clique que vem depois do arrasto não deve acionar nada.
    const engolir = (c) => (c.preventDefault(), c.stopPropagation());
    addEventListener("click", engolir, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", engolir, true), 60);
    const impulso = e.timeStamp - ut < 90 ? v : 0;
    const n = 1 - aberta;
    const andou = (pos - aberta) * (n - aberta);
    const foi =
      e.type !== "pointercancel" &&
      (andou > 0.2 || (andou > 0.03 && impulso * (n - aberta) > 0.5));
    if (foi) trocar(n, "mao");
    else if (calmo.matches) parar();
    else if (Math.abs(q.x - m.x[aberta]) > 2) pular();
  };
  addEventListener("pointerup", soltar);
  addEventListener("pointercancel", soltar);

  ligarAbas(el, abas, paineis, seguinte, trocar, () => aberta);
  vigia.observe(tela);
  marcar();
  return {
    el,
    paineis,
    trocar,
    medir() {
      medir();
      posicionar();
    },
    quadro(dt, t) {
      mover(dt);
      if (visiveis.has(tela)) desenhar(dt, t);
    },
  };
}
const ponteiro = { x: 0, y: 0, t: -1e9 };
addEventListener("pointermove", (e) =>
  Object.assign(ponteiro, { x: e.clientX, y: e.clientY, t: performance.now() }),
);
document.body.classList.add("com-abas");
const grupos = [
  criarTroca($("#aplicativos")),
  criarGrupo($("#mods"), { cor1: "#f0bf4c", cor2: "#b07f1d", olhos: 2 }),
];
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
  controle:
    '<path d="M28 18H72Q92 18 97 48Q102 76 88 78Q78 79 68 62H32Q22 79 12 78Q-2 76 3 48Q8 18 28 18Z"/><path class="r" d="M24 32h8v8h8v8h-8v8h-8v-8h-8v-8h8z"/><circle class="r" cx="70" cy="50" r="5.5"/><circle class="r" cx="81" cy="38" r="5.5"/>',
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
  const [apps, mods, sobre, contato, terra] = [
    "#aplicativos .palco",
    "#mods .palco",
    ".comodo",
    ".gruta",
    ".terra",
  ].map(cx);
  const l = celular ? 26 : Math.max(38, Math.min(66, W * 0.042));
  const beira = W - (celular ? 60 : apps.x + l * 1.4);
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
  const topoAbas = (s) => cx(`${s} .abas`).y;
  const chegaApps = estreita ? topoAbas("#aplicativos") + 20 : apps.y;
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
      estreita ? beira : W * 0.55,
      chegaApps,
      false,
      !estreita,
    );
  }
  tunel(
    celular ? beira : W * 0.74,
    apps.fim,
    estreita ? beira : W * 0.545,
    estreita ? topoAbas("#mods") + 20 : mods.y,
    true,
    !estreita,
  );
  tunel(
    celular ? beira : W * 0.36,
    mods.fim,
    celular ? beira : W * 0.62,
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
  const v1 = mods.y - apps.fim;
  por(
    celular ? 0.2 : 0.88,
    apps.fim + (celular ? 96 : v1 * 0.33),
    104,
    a("controle", 13),
  );
  por(celular ? 0.6 : 0.43, apps.fim + (celular ? 104 : 92), 21, toca);
  if (!celular) {
    por(0.3, apps.fim + 62, 108, p(1, -6));
    por(0.02, apps.fim + 118, 76, p(2, 14));
    por(0.645, apps.fim + v1 * 0.22, 50, p(2, 8));
  }
  por(
    celular ? 0.24 : 0.14,
    mods.fim + (celular ? 92 : 130),
    72,
    a("disquete", -11),
  );
  por(0.52, mods.fim + (celular ? 100 : 62), 74, p(0, 10));
  if (!celular) {
    por(0.79, mods.fim + 110, 24, toca);
    por(0.91, mods.fim + 66, 112, p(1, -9));
    por(0.985, mods.fim + 190, 70, p(2, 20));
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
mostrarOsp();
mudarQuem("ia");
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
