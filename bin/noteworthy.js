#!/usr/bin/env node
"use strict";

const { run } = require("../src/cli/main");

process.exitCode = run(process.argv.slice(2));
