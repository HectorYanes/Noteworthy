#!/usr/bin/env node
"use strict";

const { run } = require("../src/cli/main");

/**
 * A consumer that closes the pipe early (`noteworthy list | head -1`) makes the
 * next write fail with EPIPE. That truncation is the consumer's decision, not a
 * failure: the dead stream stops writing and nothing is added to stderr. Every
 * other stream error is thrown, so it stays a loud crash with a non-zero exit.
 *
 * On EPIPE the dead stream's `write` becomes a no-op, so a later write cannot
 * become a second unhandled error (`ERR_STREAM_DESTROYED`, which is not EPIPE).
 * The exit code is left alone: it stays whatever the command decided, so a
 * usage error keeps 2 and a runtime failure keeps 1 even when the pipe carrying
 * the message was already closed.
 */
function failQuietlyOnBrokenPipe(stream) {
  stream.on("error", (error) => {
    if (error && error.code === "EPIPE") {
      stream.write = () => true;
      return;
    }
    throw error;
  });
}

failQuietlyOnBrokenPipe(process.stdout);
failQuietlyOnBrokenPipe(process.stderr);

process.exitCode = run(process.argv.slice(2));
