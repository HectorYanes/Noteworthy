(function (global) {
  "use strict";

  function formatStamp(createdAt) {
    return new Date(createdAt).toLocaleString();
  }

  function excerptOf(body) {
    const text = String(body ?? "").trim();
    return text || "(empty note)";
  }

  function mount(context) {
    const { elements, api, actions, reportError } = context;
    const { element } = global.noteworthyDom;

    const dialog = elements.revisionsDialog;
    const title = elements.revisionsTitle;
    const list = elements.revisionsList;
    const meta = elements.revisionsMeta;
    const preview = elements.revisionsPreview;
    const restoreButton = elements.revisionsRestore;

    let revisions = [];
    let selectedId;

    function markSelection() {
      for (const row of list.children) {
        if (row.dataset) {
          row.dataset.selected = String(row.dataset.revisionId === selectedId);
        }
      }
      restoreButton.disabled = !selectedId;
    }

    async function show(revisionId) {
      selectedId = revisionId;
      const revision = await api.getRevision(revisionId);
      meta.textContent = `${revision.title || "Untitled"} — ${formatStamp(revision.createdAt)}`;
      preview.textContent = revision.body || "(empty note)";
      markSelection();
      return revision;
    }

    function renderList() {
      list.replaceChildren(
        ...revisions.map((revision) => {
          const row = element("button", {
            className: "revision-row",
            type: "button",
            dataset: { revisionId: revision.id },
          });
          row.append(
            element("span", {
              className: "revision-stamp",
              text: formatStamp(revision.createdAt),
            }),
            element("span", {
              className: "revision-excerpt",
              text: excerptOf(revision.excerpt),
            }),
          );
          row.addEventListener("click", () => {
            show(revision.id).catch(reportError);
          });
          return row;
        }),
      );
      markSelection();
    }

    function close() {
      if (dialog.open) {
        dialog.close();
      }
    }

    async function open(note) {
      if (!note?._id) {
        return false;
      }
      const history = await api.listRevisions(note._id);
      if (!history || history.length === 0) {
        return false;
      }

      revisions = history;
      selectedId = history[0].id;
      title.textContent = `Revisions of ${note.title || "Untitled"}`;
      renderList();
      await show(selectedId);
      if (!dialog.open) {
        dialog.showModal();
      }
      return true;
    }

    async function restore() {
      if (!selectedId) {
        return undefined;
      }
      const restored = await actions.restoreRevision(selectedId);
      close();
      return restored;
    }

    restoreButton.addEventListener("click", () => restore().catch(reportError));
    elements.revisionsClose.addEventListener("click", () => close());

    return { close, open, show };
  }

  const api = { formatStamp, mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyRevisionsView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
