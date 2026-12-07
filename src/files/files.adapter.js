const { FILE_SCHEME, fileIdFromUrl } = require("./file-url");

function notFound() {
  return new Response("not found", {
    status: 404,
    headers: { "content-type": "text/plain" },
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
      headers: { "content-type": image.contentType, "cache-control": "no-store" },
    });
  };
}

function registerFileProtocol({ protocol, files }) {
  protocol.handle(FILE_SCHEME, createFileProtocolHandler({ files }));
}

module.exports = { createFileProtocolHandler, registerFileProtocol };
