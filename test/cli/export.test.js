const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { createFixture, exportTo, NOTE_IMAGE } = require("../support/cli");

const IMAGE_ID = "7c1e2f30-6a0e-4d3e-9a2b-0d5c1f8e7a11";

test("export writes the markdown and decodes the images beside it", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-"));
  try {
    const result = exportTo(fixture, ["export", "noteworthy://note/note:a", "--out", target]);
    assert.equal(result.code, 0, result.stderr);

    const markdown = path.join(target, "Alpha note.md");
    assert.equal(result.stdout, `${markdown}\n`, "a complete export prints the markdown path");
    assert.equal(fs.existsSync(markdown), true, "the note is written");
    const body = fs.readFileSync(markdown, "utf8");
    assert.match(body, /hello world/);
    assert.doesNotMatch(body, /noteworthy-file:/, "image references are rewritten");
    assert.match(body, /!\[tiny\]\(res\/7c1e2f30-6a0e-4d3e-9a2b-0d5c1f8e7a11\.png\)/);

    const image = path.join(target, "res", "7c1e2f30-6a0e-4d3e-9a2b-0d5c1f8e7a11.png");
    assert.equal(fs.existsSync(image), true, "the image is written");
    assert.equal(fs.readFileSync(image).toString("base64"), NOTE_IMAGE);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("a note without images produces no res directory", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-"));
  try {
    const result = exportTo(fixture, ["export", "note:b", "--out", target]);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(fs.existsSync(path.join(target, "res")), false);
    assert.match(fs.readFileSync(path.join(target, "Beta note.md"), "utf8"), /second body/);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("export refuses to run without --out and creates nothing", () => {
  const fixture = createFixture();
  try {
    const result = exportTo(fixture, ["export", "note:a"]);
    assert.equal(result.code, 2);
    assert.match(result.stderr, /--out/);
  } finally {
    fixture.cleanup();
  }
});

test("export never writes into the database", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-"));
  try {
    const before = fs.readFileSync(fixture.file);
    exportTo(fixture, ["export", "note:a", "--out", target]);
    assert.deepEqual(fs.readFileSync(fixture.file), before);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("a title with path separators stays inside --out", () => {
  const fixture = createFixture();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-escape-"));
  const target = path.join(root, "out");
  try {
    fixture.store.put({
      _id: "note:escape",
      title: "../../evil",
      body: "escaping",
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });
    const result = exportTo(fixture, ["export", "note:escape", "--out", target]);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(fs.existsSync(path.join(target, "..-..-evil.md")), true, "the markdown lands inside --out");
    assert.deepEqual(fs.readdirSync(root), ["out"], "nothing is written outside --out");
  } finally {
    fixture.cleanup();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("an empty title becomes untitled.md", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-untitled-"));
  try {
    fixture.store.put({
      _id: "note:untitled",
      title: "",
      body: "no title",
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });
    const result = exportTo(fixture, ["export", "note:untitled", "--out", target]);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(fs.readFileSync(path.join(target, "untitled.md"), "utf8"), "no title");
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("an image referenced twice is written once", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-twice-"));
  const url = "noteworthy-file:///file:7c1e2f30-6a0e-4d3e-9a2b-0d5c1f8e7a11";
  try {
    fixture.store.put({
      _id: "note:twice",
      title: "Twice",
      body: `![first](${url})\n\n![second](${url})`,
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });
    const result = exportTo(fixture, ["export", "note:twice", "--out", target]);
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(fs.readdirSync(path.join(target, "res")), [
      "7c1e2f30-6a0e-4d3e-9a2b-0d5c1f8e7a11.png",
    ]);
    assert.doesNotMatch(fs.readFileSync(path.join(target, "Twice.md"), "utf8"), /noteworthy-file:/);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("--force belongs to export only", () => {
  const fixture = createFixture();
  try {
    const result = exportTo(fixture, ["list", "--force"]);
    assert.equal(result.code, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /--force is not an option for list/);
  } finally {
    fixture.cleanup();
  }
});

test("exporting the same title twice refuses to overwrite the first export", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-refuse-"));
  try {
    const first = exportTo(fixture, ["export", "note:a", "--out", target]);
    assert.equal(first.code, 0, first.stderr);

    const markdown = path.join(target, "Alpha note.md");
    const image = path.join(target, "res", `${IMAGE_ID}.png`);
    const imageBytes = fs.readFileSync(image);
    fs.writeFileSync(markdown, "edited after the first export");

    const second = exportTo(fixture, ["export", "note:a", "--out", target]);
    assert.equal(second.code, 1);
    assert.equal(second.stdout, "", "a refused export prints no path");
    assert.equal(second.stderr.includes(markdown), true, `stderr names ${markdown}: ${second.stderr}`);
    assert.equal(second.stderr.includes(image), true, `stderr names ${image}: ${second.stderr}`);
    assert.equal(fs.readFileSync(markdown, "utf8"), "edited after the first export", "the first markdown is untouched");
    assert.deepEqual(fs.readFileSync(image), imageBytes, "the first image is untouched");
    assert.deepEqual(fs.readdirSync(target).sort(), ["Alpha note.md", "res"]);
    assert.deepEqual(fs.readdirSync(path.join(target, "res")), [`${IMAGE_ID}.png`]);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("--force replaces an existing export", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-force-"));
  try {
    const first = exportTo(fixture, ["export", "note:a", "--out", target]);
    assert.equal(first.code, 0, first.stderr);

    const markdown = path.join(target, "Alpha note.md");
    const image = path.join(target, "res", `${IMAGE_ID}.png`);
    fs.writeFileSync(markdown, "stale");

    const second = exportTo(fixture, ["export", "note:a", "--out", target, "--force"]);
    assert.equal(second.code, 0, second.stderr);
    assert.equal(second.stdout, `${markdown}\n`);
    const body = fs.readFileSync(markdown, "utf8");
    assert.match(body, /hello world/);
    assert.doesNotMatch(body, /stale/);
    assert.equal(fs.readFileSync(image).toString("base64"), NOTE_IMAGE);
    assert.deepEqual(fs.readdirSync(target).sort(), ["Alpha note.md", "res"]);
    assert.deepEqual(fs.readdirSync(path.join(target, "res")), [`${IMAGE_ID}.png`]);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("an image reference with no stored file is reported and the export exits 1", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-missing-"));
  const reference = "noteworthy-file:///file:00000000-0000-4000-8000-000000000000";
  try {
    fixture.store.put({
      _id: "note:missing-file",
      title: "Missing file",
      body: `before\n\n![gone](${reference})\n\n[site](https://example.com/keep)`,
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });
    const result = exportTo(fixture, ["export", "note:missing-file", "--out", target]);

    assert.equal(result.code, 1);
    const markdown = path.join(target, "Missing file.md");
    assert.equal(result.stdout, `${markdown}\n`);
    assert.equal(fs.existsSync(markdown), true, "the markdown is written even when an image is missing");
    const body = fs.readFileSync(markdown, "utf8");
    assert.equal(body.includes(reference), true, "the unresolved reference is left as it was");
    assert.match(body, /\[site\]\(https:\/\/example\.com\/keep\)/, "unrelated references are untouched");
    assert.equal(result.stderr.trim().split("\n").length, 1, "one stderr line per unresolved reference");
    assert.match(result.stderr, /noteworthy-file:\/\/\/file:00000000-0000-4000-8000-000000000000/);
    assert.match(result.stderr, /no file record/);
    assert.deepEqual(fs.readdirSync(target), ["Missing file.md"]);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("an image whose payload is not valid base64 is reported and the export exits 1", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-base64-"));
  const id = "11111111-2222-4333-8444-555555555555";
  const reference = `noteworthy-file:///file:${id}`;
  try {
    fixture.store.put({
      _id: `file:${id}`,
      name: "broken.png",
      contentType: "image/png",
      createdAt: 1,
      _attachments: { index: { content_type: "image/png", data: "not-base64!!" } },
    });
    fixture.store.put({
      _id: "note:broken-image",
      title: "Broken image",
      body: `![broken](${reference})`,
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });
    const result = exportTo(fixture, ["export", "note:broken-image", "--out", target]);

    assert.equal(result.code, 1);
    const markdown = path.join(target, "Broken image.md");
    assert.equal(fs.existsSync(markdown), true, "the markdown is written even when an image is broken");
    assert.equal(fs.readFileSync(markdown, "utf8").includes(reference), true);
    assert.equal(result.stderr.trim().split("\n").length, 1);
    assert.match(result.stderr, /noteworthy-file:\/\/\/file:11111111-2222-4333-8444-555555555555/);
    assert.match(result.stderr, /not valid base64/);
    assert.equal(fs.existsSync(path.join(target, "res")), false, "no partial res directory is created");
    assert.deepEqual(fs.readdirSync(target), ["Broken image.md"]);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("an image record without a string payload is reported and the export exits 1", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-nodata-"));
  const id = "22222222-3333-4444-8555-666666666666";
  const reference = `noteworthy-file:///file:${id}`;
  try {
    fixture.store.put({
      _id: `file:${id}`,
      name: "empty.png",
      contentType: "image/png",
      createdAt: 1,
      _attachments: { index: { content_type: "image/png" } },
    });
    fixture.store.put({
      _id: "note:no-data",
      title: "No data",
      body: `![empty](${reference})`,
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });
    const result = exportTo(fixture, ["export", "note:no-data", "--out", target]);

    assert.equal(result.code, 1);
    const markdown = path.join(target, "No data.md");
    assert.equal(fs.existsSync(markdown), true);
    assert.equal(fs.readFileSync(markdown, "utf8").includes(reference), true);
    assert.equal(result.stderr.trim().split("\n").length, 1);
    assert.match(result.stderr, /noteworthy-file:\/\/\/file:22222222-3333-4444-8555-666666666666/);
    assert.match(result.stderr, /no image data/);
    assert.equal(fs.existsSync(path.join(target, "res")), false);
    assert.deepEqual(fs.readdirSync(target), ["No data.md"]);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("--out pointing at a regular file fails without touching it", () => {
  const fixture = createFixture();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-file-"));
  const target = path.join(root, "out");
  try {
    fs.writeFileSync(target, "not a directory");
    const result = exportTo(fixture, ["export", "note:a", "--out", target]);
    assert.equal(result.code, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /not a directory/);
    assert.equal(fs.readFileSync(target, "utf8"), "not a directory");
    assert.deepEqual(fs.readdirSync(root), ["out"], "nothing is created beside the file");
  } finally {
    fixture.cleanup();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a failure while moving files leaves no partial export behind", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-cleanup-"));
  try {
    const markdown = path.join(target, "Alpha note.md");
    fs.mkdirSync(markdown); // a directory occupies the markdown target; --force skips the pre-check
    const result = exportTo(fixture, ["export", "note:a", "--out", target, "--force"]);

    assert.equal(result.code, 1);
    assert.equal(result.stdout, "");
    assert.deepEqual(
      fs.readdirSync(target),
      ["Alpha note.md"],
      "the staged images, res/ and the staging directory are gone",
    );
    assert.equal(fs.existsSync(path.join(target, "res")), false);
    assert.equal(fs.statSync(markdown).isDirectory(), true, "pre-existing content is left in place");
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("a failed --force export leaves the previous export intact", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-restore-"));
  const replacement = Buffer.from("replacement image").toString("base64");
  try {
    const first = exportTo(fixture, ["export", "note:a", "--out", target]);
    assert.equal(first.code, 0, first.stderr);
    const markdown = path.join(target, "Alpha note.md");
    const image = path.join(target, "res", `${IMAGE_ID}.png`);
    const previous = fs.readFileSync(image);
    assert.notEqual(previous.toString("base64"), replacement, "the seed and the replacement differ");

    // The next run would overwrite the image with different bytes, then fail:
    // a directory occupies the markdown target, so the final rename cannot land.
    const record = fixture.store.get(`file:${IMAGE_ID}`);
    fixture.store.put({
      ...record,
      _attachments: { index: { content_type: "image/png", data: replacement } },
    });
    fs.rmSync(markdown);
    fs.mkdirSync(markdown);

    const second = exportTo(fixture, ["export", "note:a", "--out", target, "--force"]);

    assert.equal(second.code, 1, "the export fails");
    assert.equal(second.stdout, "");
    assert.deepEqual(fs.readFileSync(image), previous, "the replaced image is restored byte for byte");
    assert.equal(fs.statSync(markdown).isDirectory(), true, "the directory that blocked the run is untouched");
    assert.deepEqual(fs.readdirSync(target).sort(), ["Alpha note.md", "res"], "no staging directory survives");
    assert.deepEqual(fs.readdirSync(path.join(target, "res")), [`${IMAGE_ID}.png`], "no image is left behind");
    assert.equal(second.stderr.trim().split("\n").length, 1, "the rename error is one line");
    assert.doesNotMatch(second.stderr, /\n\s+at /, "the rename error is not a stack trace");
    assert.match(second.stderr, /Alpha note\.md/, "the rename error names the failed target");
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("a successful --force replaces both targets and leaves no staging directory", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-force-new-"));
  const replacement = Buffer.from("replacement image").toString("base64");
  try {
    const first = exportTo(fixture, ["export", "note:a", "--out", target]);
    assert.equal(first.code, 0, first.stderr);
    const markdown = path.join(target, "Alpha note.md");
    const image = path.join(target, "res", `${IMAGE_ID}.png`);

    const record = fixture.store.get(`file:${IMAGE_ID}`);
    fixture.store.put({
      ...record,
      _attachments: { index: { content_type: "image/png", data: replacement } },
    });
    fs.writeFileSync(markdown, "stale markdown");

    const second = exportTo(fixture, ["export", "note:a", "--out", target, "--force"]);

    assert.equal(second.code, 0, second.stderr);
    assert.match(fs.readFileSync(markdown, "utf8"), /hello world/, "the markdown is replaced");
    assert.equal(fs.readFileSync(image).toString("base64"), replacement, "the image is replaced");
    assert.deepEqual(fs.readdirSync(target).sort(), ["Alpha note.md", "res"], "no staging directory survives");
    assert.deepEqual(fs.readdirSync(path.join(target, "res")), [`${IMAGE_ID}.png`]);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("a refusal names exactly the existing targets and leaves every byte alone", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-refusal-"));
  try {
    const first = exportTo(fixture, ["export", "note:a", "--out", target]);
    assert.equal(first.code, 0, first.stderr);
    const markdown = path.join(target, "Alpha note.md");
    const image = path.join(target, "res", `${IMAGE_ID}.png`);
    const before = {
      markdown: fs.readFileSync(markdown),
      image: fs.readFileSync(image),
      listing: fs.readdirSync(target).sort(),
    };

    const second = exportTo(fixture, ["export", "note:a", "--out", target]);

    assert.equal(second.code, 1, "a refusal is a runtime failure, never a usage error");
    assert.equal(second.stdout, "");
    assert.equal(
      second.stderr,
      `refusing to overwrite existing paths (use --force):\n  ${markdown}\n  ${image}\n`,
      "the refusal names every existing target, in order, and nothing else",
    );
    assert.doesNotMatch(second.stderr, /\n\s+at /, "a refusal is not a stack trace");
    assert.deepEqual(fs.readFileSync(markdown), before.markdown);
    assert.deepEqual(fs.readFileSync(image), before.image);
    assert.deepEqual(fs.readdirSync(target).sort(), before.listing, "no staging directory survives");
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("a refusal names only the image targets that exist", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-partial-refusal-"));
  const second = "99999999-8888-4777-8666-555555555555";
  try {
    fixture.store.put({
      _id: `file:${second}`,
      name: "second.png",
      contentType: "image/png",
      createdAt: 1,
      _attachments: { index: { content_type: "image/png", data: NOTE_IMAGE } },
    });
    fixture.store.put({
      _id: "note:two-images",
      title: "Two images",
      body: `![one](noteworthy-file:///file:${IMAGE_ID})\n\n![two](noteworthy-file:///file:${second})`,
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });
    fs.mkdirSync(path.join(target, "res"));
    const existing = path.join(target, "res", `${IMAGE_ID}.png`);
    fs.writeFileSync(existing, "keep me");

    const result = exportTo(fixture, ["export", "note:two-images", "--out", target]);

    assert.equal(result.code, 1);
    assert.equal(
      result.stderr,
      `refusing to overwrite existing paths (use --force):\n  ${existing}\n`,
      "only the target that exists is named",
    );
    assert.equal(fs.readFileSync(existing, "utf8"), "keep me");
    assert.deepEqual(fs.readdirSync(target), ["res"], "nothing is created beside the refusal");
    assert.deepEqual(fs.readdirSync(path.join(target, "res")), [`${IMAGE_ID}.png`]);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("a failure after the moves removes a --out directory this run created", () => {
  const fixture = createFixture();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-created-out-"));
  const target = path.join(root, "out");
  try {
    // A title longer than any file system accepts makes the final rename fail,
    // after the images have already been moved into place.
    fixture.store.put({
      _id: "note:long-title",
      title: "x".repeat(300),
      body: "long",
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });

    const result = exportTo(fixture, ["export", "note:long-title", "--out", target]);

    assert.equal(result.code, 1);
    assert.doesNotMatch(result.stderr, /\n\s+at /, "a failure is a message, not a stack trace");
    assert.equal(fs.existsSync(target), false, "a directory this run created is removed again");
  } finally {
    fixture.cleanup();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a failed --force export keeps the unrelated files a pre-existing res/ holds", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-keep-res-"));
  try {
    fs.mkdirSync(path.join(target, "res"));
    fs.writeFileSync(path.join(target, "res", "other.png"), "other");
    fs.mkdirSync(path.join(target, "Alpha note.md")); // the last rename fails

    const result = exportTo(fixture, ["export", "note:a", "--out", target, "--force"]);

    assert.equal(result.code, 1);
    assert.doesNotMatch(result.stderr, /\n\s+at /, "a failure is a message, not a stack trace");
    assert.equal(fs.readFileSync(path.join(target, "res", "other.png"), "utf8"), "other");
    assert.deepEqual(fs.readdirSync(path.join(target, "res")), ["other.png"], "no moved image survives");
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("wrapped base64 is accepted and every malformed payload is reported", () => {
  const cases = [
    ["wrapped-crlf", NOTE_IMAGE.match(/.{1,60}/g).join("\r\n"), true],
    ["wrapped-space", NOTE_IMAGE.match(/.{1,20}/g).join(" "), true],
    ["trailing-newline", `${NOTE_IMAGE}\n`, true],
    ["illegal-character", "ab!d", false],
    ["length-not-multiple-of-four", "abcde", false],
    ["equals-in-the-middle", "ab=cd", false],
    ["more-than-two-equals", "abcd===", false],
  ];
  for (const [label, payload, accepted] of cases) {
    const fixture = createFixture();
    const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-payload-"));
    const id = "44444444-5555-4666-8777-888888888888";
    const reference = `noteworthy-file:///file:${id}`;
    try {
      fixture.store.put({
        _id: `file:${id}`,
        name: `${label}.png`,
        contentType: "image/png",
        createdAt: 1,
        _attachments: { index: { content_type: "image/png", data: payload } },
      });
      fixture.store.put({
        _id: "note:payload",
        title: "Payload",
        body: `![x](${reference})`,
        bookId: "book:inbox",
        status: "none",
        tags: [],
        createdAt: 1,
        updatedAt: 4_000,
      });

      const result = exportTo(fixture, ["export", "note:payload", "--out", target]);

      if (accepted) {
        assert.equal(result.code, 0, `${label}: ${result.stderr}`);
        assert.equal(result.stderr, "");
        assert.equal(
          fs.readFileSync(path.join(target, "res", `${id}.png`)).toString("base64"),
          NOTE_IMAGE,
          `${label}: the decoded bytes are the stored image`,
        );
      } else {
        assert.equal(result.code, 1, `${label} must be reported`);
        assert.equal(
          result.stderr,
          `unresolved image reference ${reference}: not valid base64\n`,
          `${label}: the report names the reference and the reason`,
        );
        assert.equal(fs.existsSync(path.join(target, "res")), false);
        assert.equal(fs.existsSync(path.join(target, "Payload.md")), true, `${label}: the markdown is still written`);
      }
    } finally {
      fixture.cleanup();
      fs.rmSync(target, { recursive: true, force: true });
    }
  }
});

test("the body is authoritative: a note resolves a file it does not own", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-borrowed-"));
  const id = "33333333-4444-4555-8666-777777777777";
  const reference = `noteworthy-file:///file:${id}`;
  try {
    fixture.store.put({
      _id: `file:${id}`,
      name: "borrowed.png",
      contentType: "image/png",
      contentLength: 68,
      publicIn: ["note:someone-else"],
      createdAt: 1,
      _attachments: { index: { content_type: "image/png", data: NOTE_IMAGE } },
    });
    fixture.store.put({
      _id: "note:borrowed",
      title: "Borrowed image",
      body: `![borrowed](${reference})`,
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });

    const result = exportTo(fixture, ["export", "note:borrowed", "--out", target]);

    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stderr, "");
    const markdown = path.join(target, "Borrowed image.md");
    assert.equal(result.stdout, `${markdown}\n`);
    assert.match(
      fs.readFileSync(markdown, "utf8"),
      new RegExp(`!\\[borrowed\\]\\(res/${id}\\.png\\)`),
      "the reference is rewritten to the exported image",
    );
    const image = path.join(target, "res", `${id}.png`);
    assert.equal(fs.existsSync(image), true, "the unowned image is written");
    assert.equal(fs.readFileSync(image).toString("base64"), NOTE_IMAGE);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});
