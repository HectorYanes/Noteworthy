"use strict";

const ROLES = new Set([
  "undo",
  "redo",
  "cut",
  "copy",
  "paste",
  "pasteAndMatchStyle",
  "delete",
  "selectAll",
]);

const MAX_ITEMS = 40;
const MAX_DEPTH = 2;
const MAX_LABEL = 80;
const MAX_ID = 120;

function cleanText(value, limit) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

// The renderer is trusted, but the main process still refuses anything the menu
// builder cannot represent: unknown roles, empty labels, deep nesting, and
// oversized lists.
function sanitizeItems(items, depth = 0) {
  if (!Array.isArray(items) || depth > MAX_DEPTH) {
    return [];
  }

  const clean = [];
  for (const item of items.slice(0, MAX_ITEMS)) {
    if (!item || typeof item !== "object") {
      continue;
    }
    if (item.type === "separator") {
      clean.push({ type: "separator" });
      continue;
    }
    if (typeof item.role === "string" && ROLES.has(item.role)) {
      clean.push({ role: item.role });
      continue;
    }

    const id = cleanText(item.id, MAX_ID);
    const label = cleanText(item.label, MAX_LABEL);
    if (!id || !label) {
      continue;
    }

    const entry = { id, label };
    if (item.enabled === false) {
      entry.enabled = false;
    }
    if (Array.isArray(item.submenu)) {
      const submenu = sanitizeItems(item.submenu, depth + 1);
      if (submenu.length > 0) {
        entry.submenu = submenu;
      } else {
        entry.enabled = false;
      }
    }
    clean.push(entry);
  }
  return clean;
}

function buildTemplate(items, onChoose) {
  return items.map((item) => {
    if (item.type === "separator") {
      return { type: "separator" };
    }
    if (item.role) {
      return { role: item.role };
    }

    const template = {
      label: item.label,
      enabled: item.enabled !== false,
      click: () => onChoose(item.id),
    };
    if (item.submenu) {
      template.submenu = buildTemplate(item.submenu, onChoose);
    }
    return template;
  });
}

function createContextMenuAdapter({ Menu } = {}) {
  function show({ window, items } = {}) {
    const sanitized = sanitizeItems(items);
    if (!window || sanitized.length === 0 || typeof Menu?.buildFromTemplate !== "function") {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      let chosen = null;
      const menu = Menu.buildFromTemplate(buildTemplate(sanitized, (id) => {
        chosen = id;
      }));
      menu.popup({ window, callback: () => resolve(chosen) });
    });
  }

  return { show };
}

module.exports = {
  MAX_DEPTH,
  MAX_ITEMS,
  ROLES,
  buildTemplate,
  createContextMenuAdapter,
  sanitizeItems,
};
