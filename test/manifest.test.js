"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildManifest } = require("../lib/manifest");

test("manifest reports Saltcorn permissions and filters commands for non-admins", () => {
  const args = { pluginName: "example", version: "3.0.2", commands: [
    { name: "health", method: "GET", url: "/example/health", destructive: false },
    { name: "query_rows", method: "POST", url: "/example/rows/query", destructive: false },
    { name: "create_table", method: "POST", url: "/example/tables", destructive: true },
  ] };
  const admin = buildManifest(args);
  const user = buildManifest({ ...args, readOnlyUser: true });
  assert.equal(admin.authentication.granular_permissions, false);
  assert.equal(admin.authentication.access, "administrator_or_saltcorn_table_read");
  assert.equal(user.authentication.access, "saltcorn_table_read");
  assert.deepEqual(user.commands.map((item) => item.name), ["health", "query_rows"]);
});
