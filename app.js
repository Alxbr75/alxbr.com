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
  history.replaceState(null, "", location.pathname + query);
  for (const link of languages) link.search = query;
}
function showService(service, instant = false) {
  for (const button of services) {
    const open = button === service;
    button.setAttribute("aria-expanded", String(open));
    controlled(button).hidden = !open;
  }
  if (service) {
    service.scrollIntoView({ block: "start", behavior: instant ? "instant" : "auto" });
  }
}
function choose(button) {
  for (const choice of button.parentElement.querySelectorAll("[data-choose]")) {
    choice.setAttribute("aria-pressed", String(choice === button));
    controlled(choice).hidden = choice !== button;
  }
}
for (const button of services) {
  button.addEventListener("click", () => {
    showService(controlled(button).hidden ? button : null);
    updateLinks();
  });
}
const choices = [...document.querySelectorAll("[data-choose]")];
for (const button of choices) {
  button.addEventListener("click", () => {
    choose(button);
    updateLinks();
  });
}
const requested = new URLSearchParams(location.search).get("service");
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
    next.scrollTop = 0;
  });
});

document.querySelectorAll("dialog").forEach((dialog) => {
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (!document.querySelector("dialog[open]")) origin?.focus({ preventScroll: true });
  });
});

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
const phone = matchMedia("(max-width: 700px)");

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
