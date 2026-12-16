(() => {
  // This script is also injected on demand into already-open tabs.
  if (globalThis.tabTabAppearance) return;

  // Dark Customize Chrome swatches in reading order. Each has a top half,
  // bottom-left accent and bottom-right neutral, sampled in sRGB.
  const palettes = [
    ["Default",   "#0842a0", "#a8c7fa", "#757575"],
    ["Charcoal",  "#474747", "#a8c7fa", "#757575"],
    ["Blue",      "#1f467e", "#abc7ff", "#6e778a"],
    ["Slate",     "#3a475e", "#b9c7e2", "#75777f"],
    ["Cool gray", "#394a4d", "#b8cacd", "#6f797a"],
    ["Teal",      "#005049", "#75d7cb", "#627c78"],
    ["Green",     "#23501b", "#a0d490", "#6c7b65"],
    ["Sage",      "#3f4a3c", "#becab7", "#72796f"],
    ["Yellow",    "#544600", "#dec663", "#807757"],
    ["Orange",    "#703704", "#ffb787", "#90715d"],
    ["Sand",      "#574236", "#dec1b1", "#85746b"],
    ["Rose",      "#753041", "#ffb1c0", "#906e74"],
    ["Blush",     "#574145", "#ddbfc3", "#847375"],
    ["Magenta",   "#693363", "#f7b0ea", "#877082"],
    ["Violet",    "#523a7a", "#d4bbff", "#7b7389"]
  ];
  const defaultColor = "Blue";
  let mountedRoot;
  let storedColor = defaultColor;

  function paint() {
    const surface = mountedRoot?.deref();
    if (!surface?.isConnected) return;
    const [name, container, accent, neutral] = palettes.find(([label]) => label === storedColor)
      || palettes.find(([label]) => label === defaultColor);
    surface.style.setProperty("--ts-container", container);
    surface.style.setProperty("--ts-accent", accent);
    surface.style.setProperty("--ts-neutral", neutral);
    surface.querySelectorAll(".ts-swatch input").forEach(input => { input.checked = input.value === name; });
    surface.querySelectorAll(".ts-color-name").forEach(label => { label.textContent = name; });
  }

  function mount(root, picker) {
    mountedRoot = new WeakRef(root);
    const grid = document.createElement("div");
    grid.className = "ts-swatches";
    grid.setAttribute("role", "radiogroup");
    grid.setAttribute("aria-label", "Theme color");
    for (const [name, top, accent, neutral] of palettes) {
      const label = document.createElement("label");
      label.className = "ts-swatch";
      label.title = name;
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "tabtab-theme-color";
      input.value = name;
      input.setAttribute("aria-label", name);
      const disk = document.createElement("span");
      disk.className = "ts-disk";
      disk.style.setProperty("--top", top);
      disk.style.setProperty("--accent", accent);
      disk.style.setProperty("--neutral", neutral);
      label.append(input, disk);
      grid.append(label);
    }
    picker.append(grid);
    grid.addEventListener("change", event => {
      storedColor = event.target.value;
      paint();
      globalThis.chrome?.storage?.sync?.set({ themeColor: storedColor });
    });
    paint();
    globalThis.chrome?.storage?.sync?.get({ themeColor: defaultColor }).then(({ themeColor }) => {
      storedColor = themeColor;
      paint();
    });
  }

  globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => {
    if (area === "sync" && changes.themeColor) {
      storedColor = changes.themeColor.newValue || defaultColor;
      paint();
    }
  });

  function addTabSearch(root, header, footer) {
    const grid = root.querySelector(".ts-grid");
    const field = document.createElement("input");
    field.type = "search";
    field.className = "ts-search";
    field.placeholder = "Press / to search";
    field.setAttribute("aria-label", "Search tabs by title or URL");
    field.setAttribute("aria-keyshortcuts", "/");
    field.autocomplete = "off";
    field.spellcheck = false;
    const box = document.createElement("label");
    box.className = "ts-search-box";
    box.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>';
    box.append(field);
    header.querySelector(".ts-tools").before(box);

    const empty = document.createElement("div");
    empty.className = "ts-search-empty";
    empty.setAttribute("role", "status");
    empty.textContent = "No matching tabs";
    empty.hidden = true;
    grid.after(empty);

    let active = false;
    let openedWithSlash = false;
    let tabs = [];
    function filter() {
      const query = field.value.trim().toLowerCase();
      let matches = 0;
      for (const [index, card] of Array.from(grid.children).entries()) {
        const tab = tabs[index];
        card.hidden = !!query && !tab.title.toLowerCase().includes(query) && !(tab.url || "").toLowerCase().includes(query);
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        if (!card.hidden) matches++;
      }
      empty.hidden = !query || matches > 0;
    }
    field.addEventListener("focus", () => {
      if (active) return;
      active = true;
      footer.innerHTML = '<span>Click a tab to switch</span><span><kbd>esc</kbd> Dismiss</span>';
      filter();
    });
    field.addEventListener("input", filter);

    return {
      get active() { return active; },
      get openedWithSlash() { return openedWithSlash; },
      update(nextTabs) {
        tabs = nextTabs;
        if (active) filter();
      },
      handleKeydown(event) {
        if (event.isComposing) return event.target === field;
        const slash = event.key === "/" || event.code === "Slash";
        if (slash && (event.target !== field || event.ctrlKey || event.altKey || event.metaKey)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          openedWithSlash = true;
          field.focus({ preventScroll: true });
          return true;
        }
        if (event.target === field && event.key !== "Escape") {
          event.stopPropagation();
          return true;
        }
        return false;
      }
    };
  }

  function addSwitcherControls(root, header, dismiss) {
    const tools = document.createElement("div");
    tools.className = "ts-tools";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "ts-tool";
    close.title = "Close tab switcher";
    close.setAttribute("aria-label", close.title);
    close.textContent = "×";
    close.addEventListener("click", dismiss);
    tools.append(close);
    header.append(tools);
    const footer = document.createElement("footer");
    footer.className = "ts-hints";
    footer.innerHTML = '<span><kbd>← ↑ ↓ →</kbd> Navigate</span><span><kbd>↵</kbd> Switch tab</span><span><kbd>esc</kbd> Dismiss</span>';
    header.parentElement.append(footer);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "ts-tool ts-customize";
    toggle.title = "Quick settings";
    toggle.setAttribute("aria-label", "Quick settings");
    toggle.setAttribute("aria-controls", "tabtab-quick-settings");
    toggle.setAttribute("aria-expanded", "false");
    toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h9m4 0h5M3 17h3m4 0h11"/><circle cx="14" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/></svg>';
    tools.prepend(toggle);
    const drawer = document.createElement("div");
    drawer.className = "ts-quick";
    drawer.id = "tabtab-quick-settings";
    drawer.hidden = true;
    drawer.innerHTML = '<div class="ts-quick-label">Theme color <span class="ts-color-name"></span></div>';
    header.after(drawer);
    mount(root, drawer);
    function setOpen(open) {
      drawer.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      if (open) drawer.querySelector("input:checked")?.focus();
      else toggle.focus();
    }
    toggle.addEventListener("click", () => setOpen(drawer.hidden));
    drawer.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    });
    return addTabSearch(root, header, footer);
  }

  globalThis.tabTabAppearance = { mount, addSwitcherControls };
})();
