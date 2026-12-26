(function (global) {
  "use strict";

  const ICONS = {
    stack: {
      paths: ["M8 2.6 13.4 5.3 8 8 2.6 5.3Z", "M2.6 8.6 8 11.3 13.4 8.6"],
    },
    notebook: {
      paths: [
        "M4.5 2.6h6.9c.4 0 .7.3.7.7v9.4c0 .4-.3.7-.7.7H4.5",
        "M4.5 2.6c-.8 0-1.4.6-1.4 1.4v8c0 .8.6 1.4 1.4 1.4",
        "M4.5 2.6v10.8",
      ],
    },
    template: {
      paths: [
        "M9.4 2.4H4.7c-.5 0-.9.4-.9.9v9.4c0 .5.4.9.9.9h6.6c.5 0 .9-.4.9-.9V5.1z",
        "M9.4 2.4v2.7h2.8",
        "M6 8.3h4M6 10.9h2.6",
      ],
    },
    trash: {
      paths: [
        "M2.9 5.1h10.2",
        "M6.3 5.1V3.8c0-.5.4-.9.9-.9h1.6c.5 0 .9.4.9.9v1.3",
        "M4.4 5.1l.6 7.9c0 .5.4.8.9.8h4.2c.5 0 .9-.3.9-.8l.6-7.9",
        "M6.8 7.6v4.2M9.2 7.6v4.2",
      ],
    },
    hash: {
      paths: ["M6.4 3.2 5.2 12.8M10.8 3.2 9.6 12.8M3.5 6.3h9.2M3.1 9.7h9.2"],
    },
    pin: {
      paths: ["M8 7.1v5.2"],
      circles: [{ cx: 8, cy: 4.8, r: 2.2, solid: true }],
    },
    plus: {
      paths: ["M8 3.6v8.8M3.6 8h8.8"],
    },
    gear: {
      paths: [
        "M9.4 2.5H6.6l-.3 1.2c-.4.1-.8.3-1.1.6l-1.2-.4-1.4 2.4 1 .8a3.8 3.8 0 0 0 0 1.2l-1 .8 1.4 2.4 1.2-.4c.3.3.7.5 1.1.6l.3 1.2h2.8l.3-1.2c.4-.1.8-.3 1.1-.6l1.2.4 1.4-2.4-1-.8a3.8 3.8 0 0 0 0-1.2l1-.8-1.4-2.4-1.2.4c-.3-.3-.7-.5-1.1-.6z",
      ],
      circles: [{ cx: 8, cy: 8, r: 1.6 }],
    },
    panelLeft: {
      paths: [
        "M3.5 3.5h9a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1z",
        "M6 3.5v9",
      ],
    },
  };

  function icon(name, { className } = {}) {
    const spec = ICONS[name];
    if (!spec) {
      throw new Error(`unknown icon: ${name}`);
    }
    const node = global.noteworthyDom.svg("svg", {
      viewBox: "0 0 16 16",
      class: className ? `icon ${className}` : "icon",
      "aria-hidden": "true",
      focusable: "false",
    });
    for (const d of spec.paths ?? []) {
      node.append(global.noteworthyDom.svg("path", { d }));
    }
    for (const circle of spec.circles ?? []) {
      const { solid, ...attributes } = circle;
      node.append(
        global.noteworthyDom.svg("circle", solid ? { ...attributes, class: "solid" } : attributes),
      );
    }
    return node;
  }

  const api = { ICONS, icon, names: Object.keys(ICONS) };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyIcons = api;
  }
})(typeof window !== "undefined" ? window : undefined);
