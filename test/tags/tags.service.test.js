const assert = require("node:assert/strict");
const test = require("node:test");

const { createWiredService } = require("../support/service");

test("adds and removes tags, creating a tag document once", () => {
  const { service, tagsService } = createWiredService();
  const note = service.createNote({ bookId: "book:inbox", title: "Tagged" });

  const tagged = tagsService.addTag(note._id, "work");
  assert.equal(tagged.tags.length, 1);
  const tagId = tagged.tags[0];
  assert.match(tagId, /^tag:[0-9a-f-]{36}$/);
  assert.equal(tagsService.listTags()[0].name, "work");
  assert.equal(tagsService.listTags()[0].color, "default");

  const again = tagsService.addTag(note._id, "work");
  assert.deepEqual(again.tags, [tagId]);
  assert.equal(tagsService.listTags().length, 1);

  const untagged = tagsService.removeTag(note._id, tagId);
  assert.deepEqual(untagged.tags, []);
});

test("rejects a blank tag name and a missing note", () => {
  const { service, tagsService } = createWiredService();
  const note = service.createNote({ bookId: "book:inbox", title: "Task" });

  assert.throws(() => tagsService.addTag(note._id, "   "), /tag name is required/);
  assert.throws(() => tagsService.addTag("note:missing", "work"), /Note not found/);
});

test("changes a tag colour inside the palette and rejects anything else", () => {
  const { service, tagsService } = createWiredService();
  const note = service.createNote({ bookId: "book:inbox", title: "Ship it" });
  const tagId = tagsService.addTag(note._id, "work").tags[0];
  const before = tagsService.listTags()[0];

  const updated = tagsService.setColor(tagId, "teal");
  assert.equal(updated.color, "teal");
  assert.notEqual(updated._rev, before._rev);
  assert.equal(tagsService.listTags()[0].color, "teal");

  assert.throws(() => tagsService.setColor(tagId, "chartreuse"), /color must be one of/);
  assert.throws(() => tagsService.setColor("tag:missing", "red"), /Tag not found/);
  assert.equal(tagsService.listTags()[0].color, "teal");

  // "default" is the reset: the palette's absence value must be settable too.
  assert.equal(tagsService.setColor(tagId, "default").color, "default");
});
