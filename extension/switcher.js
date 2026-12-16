const params = new URLSearchParams(location.search);
const targetWindowId = Number(params.get("window"));
const grid = document.querySelector("#tabs");
const empty = document.querySelector("#empty");
const tabCount = document.querySelector("#tabCount");
let tabs = [];
let selectedIndex = 0;

const search = tabTabAppearance.addSwitcherControls(document.body, document.querySelector(".ts-header"), () => window.close());

async function loadTabs() {
  tabs = await chrome.runtime.sendMessage({ type: "get-tabs", windowId: targetWindowId });
  tabCount.textContent = tabs.length;
  empty.hidden = tabs.length > 0;
  const currentIndex = Math.max(0, tabs.findIndex((tab) => tab.active));
  selectedIndex = tabs.length > 1 ? (currentIndex + 1) % tabs.length : 0;
  render();
  if (selectedIndex > 1) grid.children[selectedIndex]?.scrollIntoView({ block: "nearest", behavior: "instant" });
}

function hostname(url) {
  try { return new URL(url).hostname.replace(/^www\./, "") || "Chrome page"; }
  catch { return "Chrome page"; }
}

function titleInitial(title) {
  return (title.trim()[0] || "?").toUpperCase();
}

function render() {
  grid.replaceChildren(...tabs.map((tab, index) => {
    const card = document.createElement("article");
    card.className = `ts-card${index === selectedIndex ? " ts-selected" : ""}`;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Switch to ${tab.title}`);
    card.addEventListener("mouseenter", () => { selectedIndex = index; updateSelected(); });
    card.addEventListener("click", () => activate(tab.id));
    card.addEventListener("keydown", (event) => {
      if (event.target === card && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        event.stopPropagation();
        activate(tab.id);
      }
    });

    const title = document.createElement("div");
    title.className = "ts-card-head";
    if (tab.favIconUrl) {
      const icon = document.createElement("img");
      icon.className = "ts-favicon";
      icon.src = tab.favIconUrl;
      icon.alt = "";
      icon.addEventListener("error", () => icon.replaceWith(makeFallback(tab.title)));
      title.append(icon);
    } else title.append(makeFallback(tab.title));
    const name = document.createElement("span");
    name.className = "ts-name";
    name.textContent = tab.title;
    title.append(name);
    if (tab.active) {
      const current = document.createElement("span");
      current.className = "ts-current";
      current.textContent = "Current";
      title.append(current);
    }

    const close = document.createElement("button");
    close.className = "ts-close";
    close.type = "button";
    close.textContent = "×";
    close.title = `Close ${tab.title}`;
    close.setAttribute("aria-label", `Close ${tab.title}`);
    close.addEventListener("click", (event) => { event.stopPropagation(); closeTab(tab.id); });

    const preview = document.createElement("div");
    preview.className = "ts-preview";
    if (tab.preview) {
      const image = document.createElement("img");
      image.src = tab.preview;
      image.alt = "";
      preview.append(image);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "ts-placeholder";
      const domain = document.createElement("span");
      domain.className = "ts-domain";
      domain.textContent = hostname(tab.url);
      const label = document.createElement("small");
      label.textContent = "Preview available after visiting";
      placeholder.append(domain, label);
      preview.append(placeholder);
    }
    card.append(title, close, preview);
    return card;
  }));
  search.update(tabs);
  updateSelected(false);
}

function makeFallback(title) {
  const fallback = document.createElement("span");
  fallback.className = "ts-icon";
  fallback.textContent = titleInitial(title);
  return fallback;
}

function updateSelected(scroll = true) {
  const cards = [...grid.children];
  cards.forEach((card, index) => card.classList.toggle("ts-selected", index === selectedIndex));
  if (scroll) cards[selectedIndex]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

async function activate(tabId) {
  const response = await chrome.runtime.sendMessage({ type: "activate-tab", tabId, windowId: targetWindowId });
  if (response?.ok) window.close();
}

async function closeTab(tabId) {
  const response = await chrome.runtime.sendMessage({ type: "close-tab", tabId });
  if (!response?.ok) return;
  tabs = tabs.filter((tab) => tab.id !== tabId);
  if (selectedIndex >= tabs.length) selectedIndex = Math.max(0, tabs.length - 1);
  tabCount.textContent = tabs.length;
  empty.hidden = tabs.length > 0;
  render();
}

document.addEventListener("keydown", (event) => {
  if (search.handleKeydown(event)) return;
  if (event.target.closest?.(".ts-quick")) return;
  if (event.target.closest?.(".ts-tools") && (event.key === "Enter" || event.key === " ")) return;
  if (event.key === "Escape") { window.close(); return; }
  if (search.active || !tabs.length) return;
  const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
  const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
  if (event.key in moves) {
    event.preventDefault();
    selectedIndex = (selectedIndex + moves[event.key] + tabs.length) % tabs.length;
    updateSelected();
  }
  if (event.key === "Enter") { event.preventDefault(); activate(tabs[selectedIndex].id); }
});

loadTabs().catch(() => { empty.hidden = false; empty.textContent = "Unable to load this window’s tabs."; });
