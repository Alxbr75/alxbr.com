const pt = document.documentElement.lang === "pt-BR";
const menu = document.querySelector("#menu");
const nav = document.querySelector("#nav");
function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  nav.classList.toggle("open", open);
}
menu.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
document.addEventListener("click", e => {
  if (!menu.contains(e.target)) setMenu(false);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && nav.classList.contains("open")) {
    setMenu(false);
    menu.focus();
  }
});

const services = [...document.querySelectorAll(".service")];
const languages = [...document.querySelectorAll(".language a")];
const controlled = button => document.getElementById(button.getAttribute("aria-controls"));
const current = () => document.querySelector('.panel:not([hidden]) .option:not([hidden])');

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
    service.scrollIntoView({block:"start", behavior:instant ? "instant" : "auto"});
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
const initial = choices.find(button => controlled(button).id === requested);
if (initial) {
  choose(initial);
  showService(services.find(button => controlled(button).contains(initial)), true);
  updateLinks();
}

const topic = document.querySelector("#topic");
const draft = document.querySelector("#draft");
const templates = pt ? {
  web:"Gostaria de um orçamento para um site. Meu negócio é...\nQuero que meus clientes possam...",
  support:"Gostaria de conversar sobre o plano mensal. As atualizações que preciso fazer são...",
  coaching:"Gostaria de marcar uma aula de IA. Quero aprender a...\nPrefiro atendimento...\nTenho disponibilidade...",
  agents:"Gostaria de aprender a configurar um agente de IA. A tarefa que quero automatizar é...\nAs ferramentas que uso são...",
  other:"Gostaria de conversar sobre..."
} : {
  web:"I’d like a website quote. My business is...\nI’d like customers to be able to...",
  support:"I’m interested in monthly website support. The updates I need are...",
  coaching:"I’d like to schedule an AI lesson. I want to learn how to...\nI prefer meeting...\nI’m available...",
  agents:"I’d like to learn how to set up an AI agent. The task I’d like to automate is...\nThe tools I use are...",
  other:"I’d like to talk about..."
};
function prepareEmail() {
  const subject = topic.selectedOptions[0].textContent;
  const body = (pt ? "Olá, Alexandre!" : "Hi Alexandre,") + "\n\n" + templates[topic.value];
  draft.href = "mailto:contato@alxbr.com?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body.replaceAll("\n","\r\n"));
}
topic.addEventListener("change", prepareEmail);
let origin;
document.querySelectorAll("[data-open]").forEach(button => {
  button.addEventListener("click", () => {
    const previous = button.closest("dialog");
    if (!previous) origin = nav.contains(button) && nav.classList.contains("open") ? menu : button;
    if (button.dataset.open === "contact") {
      topic.value = button.dataset.topic || current()?.querySelector("[data-topic]")?.dataset.topic || "other";
      prepareEmail();
    }
    previous?.close();
    const next = document.getElementById(button.dataset.open);
    next.showModal();
    next.scrollTop = 0;
  });
});
document.querySelectorAll("dialog").forEach(dialog => {
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", e => {if (e.target === dialog) dialog.close();});
  dialog.addEventListener("close", () => {
    if (!document.querySelector("dialog[open]")) origin?.focus({preventScroll:true});
  });
});
const copy=document.querySelector("#copy");
let timer;
copy.addEventListener("click",async()=>{
  const label=copy.querySelector("span");
  const address=copy.previousElementSibling;
  try {
    await navigator.clipboard.writeText(address.textContent);
    label.textContent=pt?"Copiado!":"Copied!";
  } catch {
    const range=document.createRange();
    range.selectNodeContents(address);
    const selection=window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    label.textContent=pt?"Selecione e copie":"Select and copy";
  }
  clearTimeout(timer);
  timer=setTimeout(()=>{label.textContent=pt?"Copiar":"Copy";},2600);
});
