const { FILE_SCHEME, fileIdFromUrl } = require("./file-url");

// An image load needs a fetchable response, but NOT the `standard` flag.
// Chromium parses a standard custom scheme as `scheme://host/path`, so
// `noteworthy-file:///file:<uuid>` arrives as host `file` and path `/`: the id
// is gone before the handler sees it. Non-standard keeps the path intact and
// `new URL` agrees between Node and the renderer.
const FILE_SCHEME_PRIVILEGES = {
  secure: true,
  supportFetchAPI: true,
  stream: true,
};

function notFound() {
  return new Response("not found", {
    status: 404,
    headers: {
      "content-type": "text/plain",
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
    },
  });
}

function createFileProtocolHandler({ files }) {
  return async function handleFileRequest(request) {
    const id = fileIdFromUrl(request.url);
    if (!id) {
      return notFound();
    }
    const image = files.readImage(id);
    if (!image) {
      return notFound();
    }
    return new Response(Buffer.from(image.data, "base64"), {
      status: 200,
      headers: {
        "content-type": image.contentType,
        "x-content-type-options": "nosniff",
        "cache-control": "no-store",
      },
    });
  };
}

function registerFileProtocol({ protocol, files }) {
  protocol.handle(FILE_SCHEME, createFileProtocolHandler({ files }));
}

module.exports = { FILE_SCHEME_PRIVILEGES, createFileProtocolHandler, registerFileProtocol };
