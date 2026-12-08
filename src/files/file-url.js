(function (global) {
  "use strict";

  const FILE_SCHEME = "noteworthy-file";
  const FILE_ID_PATTERN = /^file:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

  function fileUrl(id) {
    return `${FILE_SCHEME}:///${id}`;
  }

  function fileIdFromUrl(rawUrl) {
    if (typeof rawUrl !== "string" || rawUrl === "") {
      return null;
    }
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return null;
    }
    if (parsed.protocol !== `${FILE_SCHEME}:` || parsed.host !== "") {
      return null;
    }
    let id;
    try {
      id = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
    } catch {
      return null;
    }
    return FILE_ID_PATTERN.test(id) ? id : null;
  }

  const api = { FILE_ID_PATTERN, FILE_SCHEME, fileIdFromUrl, fileUrl };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyFileUrl = api;
  }
})(typeof window !== "undefined" ? window : undefined);
