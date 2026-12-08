const { FILE_SCHEME, fileIdFromUrl } = require("./file-url");

// An image load needs the scheme to behave like a real origin with a fetchable response.
const FILE_SCHEME_PRIVILEGES = {
  standard: true,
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
