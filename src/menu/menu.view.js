(function (global) {
  "use strict";

  function mount(context) {
    const { elements, store, api, actions, reportError, isMac } = context;
    const { element, svg } = global.noteworthyDom;
    const appMenu = global.noteworthyAppMenu;
    const menuState = { plugins: [] };

    function buildMenuModel() {
      const state = store.get();
      const layout = actions.layoutState();
      return appMenu.buildMenu({
        isMac,
        editorMode: state.editorMode,
        themeMode: actions.currentThemeMode(),
        sidebarVisible: layout.sidebarVisible,
        distractionFree: layout.distractionFree,
        hasNote: Boolean(state.selectedNote),
        filterKind: state.filter.kind,
        filterValue: state.filter.value,
        sort: state.sort,
        notebooks: state.notebooks,
        plugins: menuState.plugins,
      });
    }

    function menuCheck() {
      const icon = svg("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" });
      icon.classList.add("menu-check");
      icon.append(svg("path", { d: "M3.5 8.5l3 3 6-7" }));
      return icon;
    }

    function renderMenuEntry(entry) {
      if (entry.type === "separator") {
        return element("div", {
          className: "menu-separator",
          attrs: { role: "separator" },
        });
      }

      const wrapper = element("div", { className: "menu-entry" });
      const button = element("button", {
        className: "menu-item",
        type: "button",
        attrs: { role: "menuitem" },
      });

      if (entry.checked !== undefined) {
        const mark = element("span", { className: "menu-mark" });
        if (entry.checked) {
          mark.append(menuCheck());
        }
        button.append(mark);
      }

      button.append(element("span", { className: "menu-label", text: entry.label ?? "" }));

      if (entry.shortcut) {
        button.append(element("span", { className: "menu-shortcut", text: entry.shortcut }));
      }

      if (entry.disabled) {
        button.disabled = true;
      } else if (entry.id && !entry.submenu) {
        button.dataset.menuId = entry.id;
      }

      if (entry.submenu) {
        button.setAttribute("aria-haspopup", "true");

        const chevron = element("span", {
          className: "menu-chevron",
          attrs: { "aria-hidden": "true" },
          text: "›",
        });
        button.append(chevron);

        const submenu = element("div", {
          className: "menu-submenu",
          attrs: { role: "menu" },
        });
        submenu.append(...entry.submenu.map(renderMenuEntry));

        wrapper.append(button, submenu);
        return wrapper;
      }

      wrapper.append(button);
      return wrapper;
    }

    function renderMenu() {
      elements.appMenu.replaceChildren(
        ...buildMenuModel().map((group) =>
          renderMenuEntry({
            id: group.id,
            label: group.label,
            submenu: group.items,
          }),
        ),
      );
    }

    async function open() {
      try {
        menuState.plugins = await actions.listPlugins();
      } catch {
        menuState.plugins = [];
      }
      renderMenu();
      elements.appMenu.hidden = false;
      elements.menuButton.setAttribute("aria-expanded", "true");
    }

    function close() {
      elements.appMenu.hidden = true;
      elements.menuButton.setAttribute("aria-expanded", "false");
    }

    function toggle() {
      if (elements.appMenu.hidden) {
        open().catch(reportError);
      } else {
        close();
      }
    }

    function showInfoDialog(title, nodes) {
      elements.infoDialogTitle.textContent = title;
      elements.infoDialogBody.replaceChildren(...nodes);
      if (typeof elements.infoDialog.showModal === "function") {
        elements.infoDialog.showModal();
      }
    }

    function showShortcuts() {
      const list = element("dl", { className: "shortcut-list" });
      const rows = [
        ["Toggle editor/preview", isMac ? "⌘E" : "Ctrl+E"],
        ["Split view", isMac ? "⌘P" : "Ctrl+P"],
        ["Toggle sidebar", isMac ? "⌘/" : "Ctrl+/"],
        ["Distraction-free", isMac ? "⇧⌘D" : "Ctrl+Shift+D"],
      ];
      for (const [label, keys] of rows) {
        list.append(
          element("dt", { text: label }),
          element("dd", { text: keys }),
        );
      }
      showInfoDialog("Keyboard Shortcuts", [list]);
    }

    async function showAbout() {
      const info = await api.getAppInfo();
      const line = element("p", { text: `${info.name} ${info.version}` });
      const muted = element("p", {
        className: "dialog-muted",
        text: "A local-first Markdown notebook.",
      });
      showInfoDialog("About Noteworthy", [line, muted]);
    }

    elements.menuButton.addEventListener("click", toggle);
    elements.appMenu.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-menu-id]");
      if (!button || button.disabled) {
        return;
      }
      const id = button.dataset.menuId;
      close();
      actions.runMenuAction(id).catch(reportError);
    });
    document.addEventListener("pointerdown", (event) => {
      if (elements.appMenu.hidden) {
        return;
      }
      if (
        elements.appMenu.contains(event.target) ||
        elements.menuButton.contains(event.target)
      ) {
        return;
      }
      close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !elements.appMenu.hidden) {
        close();
        elements.menuButton.focus();
      }
    });

    return {
      close,
      model: buildMenuModel,
      open,
      render: renderMenu,
      showAbout,
      showShortcuts,
      toggle,
    };
  }

  const api = { mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyMenuView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
