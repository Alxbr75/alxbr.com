const pt = document.documentElement.lang === "pt-BR";
const menu = document.querySelector("#menu");
const nav = document.querySelector("#nav");
function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  nav.classList.toggle("open", open);
}
menu.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) setMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && nav.classList.contains("open")) {
    setMenu(false);
    menu.focus();
  }
});

const services = [...document.querySelectorAll(".service")];
const languages = [...document.querySelectorAll(".language a")];
const controlled = (button) => document.getElementById(button.getAttribute("aria-controls"));
const current = () => document.querySelector(".panel:not([hidden]) .option:not([hidden])");

function updateLinks() {
  const option = current();
  const query = option ? "?service=" + option.id : "";
  // Carry the open card across the language switch only; the address bar stays
  // clean, so a reload or a fresh visit always starts with the cards closed
  for (const link of languages) link.search = query;
}
const phone = matchMedia("(max-width: 700px)");
const header = document.querySelector("header");
// The bar turns to glass once content starts sliding under it
const markScrolled = () => header.classList.toggle("scrolled", scrollY > 4);
addEventListener("scroll", markScrolled, { passive: true });
markScrolled();
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
// Smooth wheel and trackpad scrolling (Lenis). Touch and reduced motion stay native.
const lenis =
  window.Lenis && !reduceMotion.matches && matchMedia("(pointer: fine)").matches
    ? new Lenis({ autoRaf: true, anchors: true, lerp: 0.09, prevent: (node) => !!node.closest?.("dialog") })
    : null;
const EASE_DRAWER = "cubic-bezier(.32,.72,0,1)";

// Animate a panel's whole box (height, inner padding and the space above it),
// so nothing around it ever snaps into place at the end
const CLOSED = { height: "0px", paddingTop: "0px", paddingBottom: "0px", marginTop: "0px" };
function openBox(el) {
  const cs = getComputedStyle(el);
  return {
    height: `${el.offsetHeight}px`,
    paddingTop: cs.paddingTop,
    paddingBottom: cs.paddingBottom,
    marginTop: cs.marginTop,
  };
}
function animateBox(el, keyframes, options, done) {
  el._anim?.cancel();
  if (reduceMotion.matches) {
    el.style.overflow = "";
    done?.();
    return;
  }
  el.style.overflow = "hidden";
  const anim = el.animate(keyframes, options);
  el._anim = anim;
  anim.onfinish = () => {
    if (el._anim !== anim) return;
    el._anim = null;
    el.style.overflow = "";
    done?.();
  };
}
function animateHeight(el, from, to, done) {
  if (Math.abs(from - to) < 1) {
    el._anim?.cancel();
    el.style.overflow = "";
    done?.();
    return;
  }
  animateBox(el, [{ height: `${from}px` }, { height: `${to}px` }], { duration: 460, easing: EASE_DRAWER }, done);
}
function openPanel(el) {
  animateBox(el, [CLOSED, openBox(el)], { duration: 520, easing: EASE_DRAWER });
}
// Closing works like docking: a decelerating approach, a short hold to line up,
// then a slow final contact that eases all the way in
function closePanel(el, done) {
  const full = openBox(el);
  const rest = { height: "28px", paddingTop: "14px", paddingBottom: "14px", marginTop: full.marginTop };
  animateBox(
    el,
    [
      { ...full, opacity: 1, offset: 0, easing: "cubic-bezier(.16,1,.3,1)" },
      { ...rest, opacity: 0.3, offset: 0.4, easing: "linear" },
      { ...rest, opacity: 0.3, offset: 0.5, easing: "cubic-bezier(.45,0,.15,1)" },
      { ...CLOSED, opacity: 0, offset: 1 },
    ],
    { duration: 1450 },
    done,
  );
}

// Text resolves from a field of tiny 0s and 1s, top to bottom. The digits are
// painted on a canvas in one fixed size and grid; the real glyphs stay in place
// (just transparent), so the layout never reflows during the effect.
const CELL_W = 6;
const CELL_H = 9;
let accentColor;
function decode(root, spread = 1150, jitter = 300) {
  if (reduceMotion.matches) return;
  root._decode?.();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      !node.nodeValue.trim() || node.parentElement.closest("[hidden], svg, .decoding")
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  const chars = [];
  const restore = [];
  for (const node of nodes) {
    const wrapper = document.createElement("span");
    wrapper.className = "decoding";
    for (const ch of node.nodeValue) {
      if (/\s/.test(ch)) {
        wrapper.append(ch);
        continue;
      }
      const span = document.createElement("span");
      span.className = "bit";
      span.textContent = ch;
      wrapper.append(span);
      chars.push(span);
    }
    node.replaceWith(wrapper);
    restore.push([wrapper, node]);
  }
  if (!chars.length) return;

  accentColor ??= getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  const darkColor = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  const box = root.getBoundingClientRect();
  const anchor = chars[0];
  const anchorTop = anchor.getBoundingClientRect().top - box.top;
  const width = root.clientWidth;
  const height = root.scrollHeight + 40;

  // Lay one shared grid over the text: a cell is drawn while the glyph under it is hidden
  const cx = [];
  const cy = [];
  const owner = [];
  const digit = [];
  const phase = [];
  const dark = [];
  chars.forEach((span, i) => {
    const r = span.getBoundingClientRect();
    const left = r.left - box.left;
    const right = r.right - box.left;
    const top = r.top - box.top + 2;
    const bottom = r.bottom - box.top - 2;
    const onButton = !!span.closest(".btn");
    for (let gx = Math.ceil(left / CELL_W - 0.5); (gx + 0.5) * CELL_W < right; gx++) {
      for (let gy = Math.ceil(top / CELL_H - 0.5); (gy + 0.5) * CELL_H < bottom; gy++) {
        cx.push((gx + 0.5) * CELL_W);
        cy.push((gy + 0.5) * CELL_H);
        owner.push(i);
        digit.push(Math.random() < 0.5 ? 0 : 1);
        phase.push(Math.random() * Math.PI * 2);
        dark.push(onButton);
      }
    }
  });

  const canvas = document.createElement("canvas");
  canvas.className = "bits";
  canvas.setAttribute("aria-hidden", "true");
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  root.append(canvas);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.font = '500 8px "JetBrains Mono", monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const times = chars.map((_, i) => (i / chars.length) * spread + Math.random() * jitter);
  const shown = new Uint8Array(chars.length);
  let remaining = chars.length;
  let raf;
  const start = performance.now();
  const finish = () => {
    cancelAnimationFrame(raf);
    canvas.remove();
    for (const [wrapper, node] of restore) if (wrapper.isConnected) wrapper.replaceWith(node);
    if (root._decode !== finish) return;
    root.removeAttribute("aria-busy");
    root._decode = null;
  };
  root._decode = finish;
  root.setAttribute("aria-busy", "true");

  const frame = (now) => {
    const t = now - start;
    // Follow the text if the panel's padding is still opening
    const shift = anchor.getBoundingClientRect().top - root.getBoundingClientRect().top - anchorTop;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.translate(0, shift);
    const fadeIn = Math.min(1, t / 220);
    let fill = "";
    for (let k = 0; k < owner.length; k++) {
      const left = times[owner[k]] - t;
      if (left <= -40) continue;
      if (Math.random() < 0.025) digit[k] ^= 1;
      const fadeOut = Math.max(0, Math.min(1, (left + 40) / 260));
      const alpha = fadeIn * fadeOut * (0.5 + 0.35 * Math.sin(t * 0.009 + phase[k]));
      if (alpha < 0.02) continue;
      const color = dark[k] ? darkColor : accentColor;
      if (color !== fill) {
        ctx.fillStyle = color;
        fill = color;
      }
      ctx.globalAlpha = alpha;
      ctx.fillText(digit[k] ? "1" : "0", cx[k], cy[k]);
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < chars.length; i++) {
      if (!shown[i] && t >= times[i] - 90) {
        chars[i].className = "bit done";
        shown[i] = 1;
        remaining--;
      }
    }
    if (remaining <= 0 && t > spread + jitter + 260) finish();
    else raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}

function showService(service, instant = false) {
  const previous = services.find((button) => button.getAttribute("aria-expanded") === "true");
  const prevPanel = previous && controlled(previous);
  const nextPanel = service && controlled(service);
  for (const button of services) button.setAttribute("aria-expanded", String(button === service));

  if (instant) {
    for (const button of services) controlled(button).hidden = button !== service;
    service?.scrollIntoView({ block: "start", behavior: "instant" });
    return;
  }

  // Closing the open card
  if (!nextPanel) {
    if (!prevPanel) return;
    prevPanel._decode?.();
    closePanel(prevPanel, () => {
      prevPanel.hidden = true;
    });
    return;
  }

  // Hold the page height while panels swap, so the browser never clamps the scroll
  const main = document.querySelector("main");
  main.style.minHeight = `${main.offsetHeight}px`;

  const before = service.getBoundingClientRect().top;
  let from = 0;
  if (prevPanel) {
    prevPanel._decode?.();
    if (phone.matches) {
      // Stacked: fold the other panel away instead of removing it in one frame
      animateBox(prevPanel, [openBox(prevPanel), CLOSED], { duration: 460, easing: EASE_DRAWER }, () => {
        prevPanel.hidden = true;
      });
    } else {
      // Side by side, both panels share one slot: morph from the old height
      prevPanel._anim?.cancel();
      from = prevPanel.offsetHeight;
      prevPanel.hidden = true;
      prevPanel.style.overflow = "";
    }
  }
  nextPanel.hidden = false;
  if (from) animateHeight(nextPanel, from, nextPanel.offsetHeight);
  else openPanel(nextPanel);
  decode(nextPanel);

  // Steer the tapped card frame by frame: it stays put, or glides to the top
  // when its panel would otherwise open out of sight. No jumps either way.
  const below = header.offsetHeight + 16;
  const target = before < below || before > innerHeight * 0.45 ? below : before;
  glide(service, before, target, () => {
    main.style.minHeight = "";
  });
}

let gliding = 0;
function glide(el, from, to, done) {
  const id = ++gliding;
  // Drop any wheel momentum still running so the glide is the only thing moving the page
  lenis?.scrollTo(scrollY, { immediate: true, force: true });
  const root = document.documentElement;
  root.style.overflowAnchor = "none";
  const duration = reduceMotion.matches ? 0 : 520;
  const start = performance.now();
  const step = (now) => {
    if (id !== gliding) return;
    const t = duration ? Math.min((now - start) / duration, 1) : 1;
    const top = el.getBoundingClientRect().top;
    let desired;
    if (t < 1) desired = from + (to - from) * (1 - Math.pow(1 - t, 4));
    // Past the planned glide (the scroll was capped while the panel grew):
    // close the remaining gap smoothly instead of snapping
    else desired = duration ? top + (to - top) * 0.2 : to;
    const delta = top - desired;
    if (Math.abs(delta) > 0.5) window.scrollTo({ top: scrollY + delta, behavior: "instant" });
    const pending = Math.abs(el.getBoundingClientRect().top - to) > 1;
    if (t < 1 || (pending && now - start < duration + 900)) requestAnimationFrame(step);
    else {
      root.style.overflowAnchor = "";
      done?.();
    }
  };
  step(start);
}
function choose(button, animate = false) {
  const panel = button.closest(".panel");
  const from = panel.offsetHeight;
  let shown;
  for (const choice of button.parentElement.querySelectorAll("[data-choose]")) {
    choice.setAttribute("aria-pressed", String(choice === button));
    const option = controlled(choice);
    if (choice === button && option.hidden) shown = option;
    if (choice !== button) option._decode?.();
    option.hidden = choice !== button;
  }
  if (animate && shown && !panel.hidden) {
    animateHeight(panel, from, panel.offsetHeight);
    decode(shown, 650, 220);
  }
}
for (const button of services) {
  button.addEventListener("click", () => {
    showService(button.getAttribute("aria-expanded") === "true" ? null : button);
    updateLinks();
  });
}
const choices = [...document.querySelectorAll("[data-choose]")];
for (const button of choices) {
  button.addEventListener("click", () => {
    choose(button, true);
    updateLinks();
  });
}
const requested = new URLSearchParams(location.search).get("service");
if (location.search) history.replaceState(null, "", location.pathname + location.hash);
const initial = choices.find((button) => controlled(button).id === requested);
if (initial) {
  choose(initial);
  showService(services.find((button) => controlled(button).contains(initial)), true);
  updateLinks();
}

// ═══════════════════════════════════════════
// Contact form (Worker + D1 + R2 + Turnstile)
// ═══════════════════════════════════════════
const MAX_FILES = 3;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT_RE = /\.(pdf|jpe?g|png)$/i;

const form = document.querySelector("#contact-form");
const topic = document.querySelector("#topic");
const quickWrap = document.querySelector("#quick-wrap");
const quickChips = document.querySelector("#quick-chips");
const nameInput = document.querySelector("#cf-name");
const emailInput = document.querySelector("#cf-email");
const msgInput = document.querySelector("#cf-message");
const fileInput = document.querySelector("#cf-files");
const fileList = document.querySelector("#cf-file-list");
const tsContainer = document.querySelector("#cf-turnstile");
const statusBox = document.querySelector("#cf-status");
const submitBtn = document.querySelector("#cf-submit");
const draft = document.querySelector("#draft");
const confirmBox = document.querySelector("#cf-confirm");
const confirmRef = document.querySelector("#cf-confirm-ref");
const confirmText = document.querySelector("#cf-confirm-text");
const newBtn = document.querySelector("#cf-new");

const I18N = pt
  ? {
      prompts: {
        web: "O que você gostaria que seus clientes conseguissem fazer pelo site?",
        support: "Que tipo de atualizações você precisa no site?",
        coaching: "Que tarefa você gostaria de aprender a fazer com IA?",
        agents: "Que tarefa você gostaria de automatizar com IA?",
        other: "Como posso ajudar?",
      },
      chips: {
        web: ["Site novo", "Reformulação", "Ainda não sei"],
        support: ["Atualizações mensais", "Pequenos ajustes", "Ainda não sei"],
        coaching: ["Zoom", "Presencial em Denver", "Ainda não sei"],
        agents: ["Zoom", "Presencial em Denver", "Ainda não sei"],
        other: [],
      },
      topicLabels: {
        web: "criação de site",
        support: "manutenção mensal do site",
        coaching: "aulas individuais de IA",
        agents: "agentes de IA e automação",
        other: "seu pedido",
      },
      send: "Enviar mensagem",
      sending: "Enviando…",
      remove: "Remover",
      errRequired: "Preencha nome, e-mail válido e mensagem antes de enviar.",
      errMaxFiles: "Você pode anexar no máximo 3 arquivos.",
      errType: "Aceitamos apenas arquivos PDF, JPG ou PNG.",
      errSize: "O tamanho total dos anexos não pode ultrapassar 10 MB.",
      errTurnstile: "Conclua a verificação de segurança antes de enviar.",
      errApi:
        "Não foi possível enviar pelo formulário agora. Sua mensagem foi preservada — você pode tentar novamente ou escrever para hello@alxbr.com.",
      confirmRef: (code) => `Referência: ${code}`,
      confirmBody: (label, code) =>
        `Recebi sua solicitação sobre ${label}. Sua referência é ${code}. Vou analisar os detalhes e responder em breve. Se precisar acrescentar algo, responda ao e-mail de confirmação.`,
    }
  : {
      prompts: {
        web: "What would you like your customers to be able to do on the website?",
        support: "What kind of website updates do you need?",
        coaching: "What task would you like to learn to do with AI?",
        agents: "What task would you like to automate with AI?",
        other: "How can I help?",
      },
      chips: {
        web: ["New website", "Redesign", "Not sure yet"],
        support: ["Monthly updates", "Occasional edits", "Not sure yet"],
        coaching: ["Zoom", "In-person in Denver", "Not sure yet"],
        agents: ["Zoom", "In-person in Denver", "Not sure yet"],
        other: [],
      },
      topicLabels: {
        web: "website design",
        support: "monthly website support",
        coaching: "1:1 AI coaching",
        agents: "AI agents & automation",
        other: "your request",
      },
      send: "Send message",
      sending: "Sending…",
      remove: "Remove",
      errRequired: "Please enter your name, a valid email, and a message.",
      errMaxFiles: "You can attach up to 3 files.",
      errType: "Only PDF, JPG, or PNG files are allowed.",
      errSize: "Total attachment size cannot exceed 10 MB.",
      errTurnstile: "Please complete the security check before sending.",
      errApi:
        "Could not submit right now. Your message is still here — please retry or email hello@alxbr.com directly.",
      confirmRef: (code) => `Reference: ${code}`,
      confirmBody: (label, code) =>
        `I received your request about ${label}. Your reference is ${code}. I’ll review the details and reply soon. If you want to add anything, just reply to the confirmation email.`,
    };

let selectedQuickOption = "";
let selectedFiles = [];
let turnstileToken = "";
let turnstileWidgetId = null;
let turnstileScriptLoaded = false;
let idempotencyKey = makeIdempotencyKey();
let submitting = false;

function makeIdempotencyKey() {
  if (crypto.randomUUID) return "web-" + crypto.randomUUID();
  return "web-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
}

function showError(message) {
  statusBox.textContent = message;
  statusBox.hidden = false;
}

function clearError() {
  statusBox.textContent = "";
  statusBox.hidden = true;
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function updateFallbackMailto() {
  const subject = topic.selectedOptions[0]?.textContent || "ALXBR";
  const body = msgInput.value.trim() || (pt ? "Olá, Alexandre!" : "Hi Alexandre,");
  draft.href =
    "mailto:hello@alxbr.com?subject=" +
    encodeURIComponent(subject) +
    "&body=" +
    encodeURIComponent(body.replaceAll("\n", "\r\n"));
}

function renderTopicUI() {
  const t = topic.value;
  msgInput.placeholder = I18N.prompts[t] || I18N.prompts.other;
  const options = I18N.chips[t] || [];
  quickChips.innerHTML = "";
  if (!options.includes(selectedQuickOption)) selectedQuickOption = "";
  if (options.length === 0) {
    quickWrap.hidden = true;
  } else {
    quickWrap.hidden = false;
    for (const opt of options) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quick-chip";
      btn.textContent = opt;
      btn.setAttribute("aria-pressed", String(selectedQuickOption === opt));
      btn.addEventListener("click", () => {
        selectedQuickOption = selectedQuickOption === opt ? "" : opt;
        for (const c of quickChips.querySelectorAll(".quick-chip")) {
          c.setAttribute("aria-pressed", String(c.textContent === selectedQuickOption));
        }
      });
      quickChips.appendChild(btn);
    }
  }
  updateFallbackMailto();
}

function renderFiles() {
  fileList.innerHTML = "";
  fileList.hidden = selectedFiles.length === 0;
  selectedFiles.forEach((file, idx) => {
    const li = document.createElement("li");
    li.className = "file-item";
    const meta = document.createElement("span");
    meta.className = "file-meta";
    meta.textContent = `${file.name} (${formatBytes(file.size)})`;
    const rm = document.createElement("button");
    rm.type = "button";
    rm.className = "file-remove";
    rm.textContent = I18N.remove;
    rm.addEventListener("click", () => {
      selectedFiles.splice(idx, 1);
      clearError();
      renderFiles();
    });
    li.append(meta, rm);
    fileList.appendChild(li);
  });
}

function ensureTurnstile() {
  const sitekey = form.dataset.turnstileSitekey;
  if (!sitekey) return;
  const renderWidget = () => {
    if (turnstileWidgetId !== null || !window.turnstile) return;
    turnstileWidgetId = window.turnstile.render(tsContainer, {
      sitekey,
      theme: "dark",
      size: "flexible",
      appearance: "interaction-only",
      callback: (token) => {
        turnstileToken = token;
        clearError();
      },
      "expired-callback": () => {
        turnstileToken = "";
      },
      "error-callback": () => {
        turnstileToken = "";
      },
    });
  };
  if (window.turnstile) {
    renderWidget();
    return;
  }
  if (!turnstileScriptLoaded) {
    turnstileScriptLoaded = true;
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.defer = true;
    s.onload = renderWidget;
    document.head.appendChild(s);
  }
}

topic.addEventListener("change", renderTopicUI);
msgInput.addEventListener("input", updateFallbackMailto);

fileInput.addEventListener("change", () => {
  clearError();
  const incoming = [...(fileInput.files || [])];
  fileInput.value = "";
  if (incoming.length === 0) return;

  const candidate = [...selectedFiles];
  for (const f of incoming) {
    if (!ALLOWED_EXT_RE.test(f.name)) {
      showError(I18N.errType);
      return;
    }
    candidate.push(f);
  }
  if (candidate.length > MAX_FILES) {
    showError(I18N.errMaxFiles);
    return;
  }
  const totalBytes = candidate.reduce((sum, f) => sum + f.size, 0);
  if (totalBytes > MAX_TOTAL_BYTES) {
    showError(I18N.errSize);
    return;
  }
  selectedFiles = candidate;
  renderFiles();
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (submitting) return;
  clearError();

  const name = nameInput.value.trim();
  const email = emailInput.value.trim();
  const message = msgInput.value.trim();
  if (!name || !email || !emailInput.checkValidity() || !message) {
    showError(I18N.errRequired);
    return;
  }
  if (!turnstileToken) {
    showError(I18N.errTurnstile);
    return;
  }

  submitting = true;
  submitBtn.disabled = true;
  submitBtn.textContent = I18N.sending;

  try {
    const fd = new FormData();
    fd.set("lang", pt ? "pt" : "en");
    fd.set("topic", topic.value);
    if (selectedQuickOption) fd.set("quick_option", selectedQuickOption);
    fd.set("name", name);
    fd.set("email", email);
    fd.set("message", message);
    fd.set("cf-turnstile-response", turnstileToken);
    for (const f of selectedFiles) fd.append("attachments", f, f.name);

    const resp = await fetch(form.dataset.endpoint, {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: fd,
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok || !data.reference_code) {
      if (data.error === "INVALID_ATTACHMENT_TYPE") showError(I18N.errType);
      else if (data.error === "ATTACHMENTS_TOO_LARGE") showError(I18N.errSize);
      else if (data.error === "TOO_MANY_ATTACHMENTS") showError(I18N.errMaxFiles);
      else if (data.error === "TURNSTILE_FAILED") {
        showError(I18N.errTurnstile);
        turnstileToken = "";
        if (window.turnstile && turnstileWidgetId !== null) window.turnstile.reset(turnstileWidgetId);
      } else {
        showError(I18N.errApi);
      }
      return;
    }

    // Confirmed persistence: show reference code and rotate idempotency key for any future submission
    const ref = data.reference_code;
    const label = I18N.topicLabels[topic.value] || I18N.topicLabels.other;
    confirmRef.textContent = I18N.confirmRef(ref);
    confirmText.textContent = I18N.confirmBody(label, ref);
    form.hidden = true;
    confirmBox.hidden = false;

    // Reset draft cleanly for next message
    msgInput.value = "";
    selectedFiles = [];
    selectedQuickOption = "";
    renderFiles();
    turnstileToken = "";
    idempotencyKey = makeIdempotencyKey();
    if (window.turnstile && turnstileWidgetId !== null) window.turnstile.reset(turnstileWidgetId);
  } catch {
    showError(I18N.errApi);
  } finally {
    submitting = false;
    submitBtn.disabled = false;
    submitBtn.textContent = I18N.send;
  }
});

newBtn.addEventListener("click", () => {
  confirmBox.hidden = true;
  form.hidden = false;
  clearError();
  renderTopicUI();
});

document.querySelector("[data-close-confirm]")?.addEventListener("click", () => {
  document.getElementById("contact").close();
});

let origin;
document.querySelectorAll("[data-open]").forEach((button) => {
  button.addEventListener("click", () => {
    const previous = button.closest("dialog");
    if (!previous) origin = nav.contains(button) && nav.classList.contains("open") ? menu : button;
    if (button.dataset.open === "contact") {
      topic.value =
        button.dataset.topic || current()?.querySelector("[data-topic]")?.dataset.topic || "web";
      confirmBox.hidden = true;
      form.hidden = false;
      clearError();
      renderTopicUI();
      ensureTurnstile();
    }
    previous?.close();
    const next = document.getElementById(button.dataset.open);
    next.showModal();
    lenis?.stop();
    next.scrollTop = 0;
  });
});

document.querySelectorAll("dialog").forEach((dialog) => {
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (!document.querySelector("dialog[open]")) {
      lenis?.start();
      origin?.focus({ preventScroll: true });
    }
  });
});

// FAQ answers unfold and fold with the same easing as the service panels,
// instead of the native <details> snapping open or shut
for (const details of document.querySelectorAll("dialog details")) {
  const summary = details.querySelector("summary");
  const answer = details.querySelector("p");
  summary.addEventListener("click", (e) => {
    if (reduceMotion.matches) return;
    e.preventDefault();
    const from = details.offsetHeight;
    const closed = summary.offsetHeight + parseFloat(getComputedStyle(details).borderBottomWidth);
    const opening = !details.open || details.classList.contains("closing");
    details._fade?.cancel();
    if (opening) {
      details.classList.remove("closing");
      details.open = true;
      details._anim?.cancel();
      const to = details.offsetHeight;
      animateBox(details, [{ height: `${from}px` }, { height: `${to}px` }], { duration: 460, easing: EASE_DRAWER });
      answer?.animate(
        [
          { opacity: 0, transform: "translateY(-6px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 420, delay: 60, easing: "cubic-bezier(.23,1,.32,1)", fill: "backwards" },
      );
    } else {
      details.classList.add("closing");
      details._fade = answer?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: "ease-out", fill: "forwards" });
      animateBox(details, [{ height: `${from}px` }, { height: `${closed}px` }], { duration: 380, easing: EASE_DRAWER }, () => {
        details.open = false;
        details.classList.remove("closing");
        details._fade?.cancel();
      });
    }
  });
}

const copy = document.querySelector("#copy");
let timer;
copy.addEventListener("click", async () => {
  const label = copy.querySelector("span");
  const address = copy.previousElementSibling;
  try {
    await navigator.clipboard.writeText(address.textContent);
    label.textContent = pt ? "Copiado" : "Copied";
    toast(pt ? "E-mail copiado" : "Email copied");
  } catch {
    const range = document.createRange();
    range.selectNodeContents(address);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    label.textContent = pt ? "Selecione e copie" : "Select and copy";
  }
  clearTimeout(timer);
  timer = setTimeout(() => {
    label.textContent = pt ? "Copiar" : "Copy";
  }, 2600);
});

renderTopicUI();

// ═══════════════════════════════════════════
// Polish: drag-to-close sheets (Vaul pattern) and toast (Sonner pattern)
// ═══════════════════════════════════════════
function closeSheet(dialog) {
  dialog.style.transition = "";
  dialog.style.transform = "translateY(100%)";
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    dialog.close();
    dialog.style.transform = "";
  };
  dialog.addEventListener("transitionend", finish, { once: true });
  setTimeout(finish, 400);
}

document.querySelectorAll("dialog").forEach((dialog) => {
  const grip = document.createElement("div");
  grip.className = "grip";
  grip.setAttribute("aria-hidden", "true");
  dialog.prepend(grip);

  let startY = 0;
  let startT = 0;
  let dy = 0;
  let dragging = false;
  grip.addEventListener("pointerdown", (e) => {
    if (!phone.matches) return;
    dragging = true;
    startY = e.clientY;
    startT = performance.now();
    dy = 0;
    grip.setPointerCapture(e.pointerId);
    dialog.style.transition = "none";
  });
  grip.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const raw = e.clientY - startY;
    // Free movement downwards, heavy resistance upwards
    dy = raw > 0 ? raw : -Math.sqrt(-raw) * 2;
    dialog.style.transform = `translateY(${dy}px)`;
  });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    const velocity = dy / Math.max(performance.now() - startT, 1);
    if (dy > dialog.offsetHeight * 0.25 || (dy > 24 && velocity > 0.5)) {
      closeSheet(dialog);
    } else {
      dialog.style.transition = "";
      dialog.style.transform = "";
    }
  };
  grip.addEventListener("pointerup", release);
  grip.addEventListener("pointercancel", release);
});

const toaster = document.createElement("section");
toaster.className = "toaster";
toaster.setAttribute("role", "status");
toaster.setAttribute("aria-live", "polite");
const usePopover = typeof toaster.showPopover === "function";
if (usePopover) toaster.popover = "manual";
document.body.append(toaster);
let toastTimer;

function toast(message) {
  clearTimeout(toastTimer);
  toaster.replaceChildren();
  const item = document.createElement("div");
  item.className = "toast";
  item.innerHTML =
    '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>';
  item.append(message);
  toaster.append(item);
  // Re-show so the toast sits above any open modal in the top layer
  if (usePopover) {
    if (toaster.matches(":popover-open")) toaster.hidePopover();
    toaster.showPopover();
  }
  toastTimer = setTimeout(() => {
    item.classList.add("leaving");
    setTimeout(() => {
      item.remove();
      if (usePopover && !toaster.children.length) toaster.hidePopover();
    }, 260);
  }, 2400);
}
