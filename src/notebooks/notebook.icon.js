(function (global) {
  "use strict";

  const TEMPLATE =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" ' +
    'stroke="currentColor" stroke-width="1.4" stroke-linecap="round" ' +
    'stroke-linejoin="round">';

  function drawing(paths) {
    return `${TEMPLATE}${paths}</svg>`;
  }

  const NOTEBOOK_ICONS = {
    notebook: drawing(
      '<path d="M5 2.8h6.2c.4 0 .8.3.8.8v8.8c0 .5-.4.8-.8.8H5"/>' +
        '<path d="M5 2.8c-.9 0-1.6.7-1.6 1.6v7.2c0 .9.7 1.6 1.6 1.6"/>' +
        '<path d="M5 2.8v10.4"/>',
    ),
    book: drawing(
      '<path d="M3 3.2h3.2c1 0 1.8.8 1.8 1.8v7.8c0-1-.8-1.8-1.8-1.8H3z"/>' +
        '<path d="M13 3.2H9.8c-1 0-1.8.8-1.8 1.8v7.8c0-1 .8-1.8 1.8-1.8H13z"/>',
    ),
    star: drawing(
      '<path d="m8 2.6 1.7 3.4 3.8.6-2.7 2.7.6 3.8L8 11.3l-3.4 1.8.6-3.8L2.5 6.6l3.8-.6z"/>',
    ),
    flag: drawing('<path d="M4.2 14V2.6"/><path d="M4.2 3.4h7.4l-1.6 2.3 1.6 2.3H4.2"/>'),
    folder: drawing(
      '<path d="M2.4 5.2c0-.6.5-1.1 1.1-1.1h2.5l1.3 1.4h5.2c.6 0 1.1.5 1.1 1.1v5.1c0 .6-.5 1.1-1.1 1.1H3.5c-.6 0-1.1-.5-1.1-1.1z"/>',
    ),
    bulb: drawing(
      '<path d="M8 2.4a3.7 3.7 0 0 0-2.1 6.7c.4.3.6.8.6 1.3h3c0-.5.2-1 .6-1.3A3.7 3.7 0 0 0 8 2.4Z"/>' +
        '<path d="M6.4 12.4h3.2M7 14h2"/>',
    ),
    leaf: drawing(
      '<path d="M12.9 3.1C8 3 4.4 5.6 4.4 9.2c0 1.1.4 2 1 2.7 2.9.6 7.5-.6 7.5-8.8Z"/>' +
        '<path d="M3.2 13.4c1.6-2.8 4-5 7.1-6.4"/>',
    ),
  };

  const NOTEBOOK_ICON_NAMES = Object.keys(NOTEBOOK_ICONS);
  const KNOWN_ICONS = new Set(Object.values(NOTEBOOK_ICONS));

  function isNotebookIcon(icon) {
    return Boolean(
      icon &&
        icon.type === "inline" &&
        typeof icon.svg === "string" &&
        KNOWN_ICONS.has(icon.svg),
    );
  }

  function iconFor(icon) {
    return isNotebookIcon(icon) ? icon.svg : NOTEBOOK_ICONS.notebook;
  }

  function iconNameFor(icon) {
    if (!isNotebookIcon(icon)) {
      return "notebook";
    }
    return NOTEBOOK_ICON_NAMES.find((name) => NOTEBOOK_ICONS[name] === icon.svg);
  }

  function iconDocument(name) {
    return { type: "inline", svg: NOTEBOOK_ICONS[name] };
  }

  const api = {
    NOTEBOOK_ICONS,
    NOTEBOOK_ICON_NAMES,
    iconDocument,
    iconFor,
    iconNameFor,
    isNotebookIcon,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyNotebookIcon = api;
  }
})(typeof window !== "undefined" ? window : undefined);
