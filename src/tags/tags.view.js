(function (global) {
  "use strict";

  function mount(context) {
    const { elements, store, actions, reportError } = context;
    const { element } = global.noteworthyDom;
    const colors = global.noteworthyTagColors;

    function render() {
      const state = store.get();
      const note = state.selectedNote;
      elements.noteTags.replaceChildren(
        ...(note?.tags ?? []).map((tagId) => {
          const tag = state.tags.find((candidate) => candidate._id === tagId);
          const chip = element("button", {
            className: "tag",
            type: "button",
            text: tag ? tag.name : tagId,
            title: "Remove tag",
            dataset: colors.tagColorDataset(tag?.color),
          });
          chip.addEventListener("click", () => {
            actions.removeTag(tagId).catch(reportError);
          });
          return chip;
        }),
      );
    }

    // The palette comes from the same list the main process validates, so the
    // dialog can never offer a colour the service would reject.
    function openSettings(tagId) {
      const tag = store.get().tags.find((candidate) => candidate._id === tagId);
      if (!tag) {
        return;
      }

      elements.tagDialogTitle.textContent = `#${tag.name}`;
      elements.tagColorGrid.replaceChildren(
        ...colors.TAG_COLORS.map((color) => {
          const swatch = element("button", {
            className: color === "default" ? "tag-swatch default" : "tag-swatch",
            type: "button",
            text: color === "default" ? "\u2014" : "",
            title: colors.capitalise(color),
            dataset: colors.tagColorDataset(color),
            attrs: {
              "aria-label": colors.capitalise(color),
              "aria-pressed": String(color === tag.color),
            },
          });
          swatch.addEventListener("click", () => {
            actions
              .setTagColor(tag._id, color)
              .catch(reportError)
              .finally(() => elements.tagDialog.close());
          });
          return swatch;
        }),
      );

      if (typeof elements.tagDialog.showModal === "function") {
        elements.tagDialog.showModal();
      }
    }

    elements.tagInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        actions.addTagFromInput().catch(reportError);
      }
    });
    elements.tagDialogClose.addEventListener("click", () => elements.tagDialog.close());

    return { openSettings, render };
  }

  const api = { mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyTagsView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
