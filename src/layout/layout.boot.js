(function (global) {
  "use strict";

  const model = global.noteworthyLayoutModel;
  if (!model) {
    return;
  }

  try {
    const state = model.readLayout(global.localStorage);
    model.applyLayout(global.document.documentElement, {
      layout: model.layoutName(state),
      widths: state.widths,
    });
  } catch {}
})(typeof window !== "undefined" ? window : undefined);
