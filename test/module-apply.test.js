"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createModuleApplier, hashPlan } = require("../lib/module_apply");

const plan = {
  ok: true, module: "Sales", dry_run: true, executable: false, conflicts: [], warnings: [],
  steps: [
    { action: "create_table", body: { name: "orders", dry_run: true } },
    { action: "add_field", body: { table: "orders", field: { name: "total", type: "Integer" }, dry_run: true } },
  ],
};

test("previews by default and refuses plans with conflicts", async () => {
  let calls = 0;
  const operations = { createTable: async () => { calls++; } };
  const preview = createModuleApplier({ planModule: async () => plan, operations });
  assert.equal((await preview({ name: "Sales" })).execution_requested, false);
  const conflicted = createModuleApplier({ planModule: async () => ({ ...plan, conflicts: [{ reason: "exists" }] }), operations });
  const result = await conflicted({ name: "Sales", dry_run: false });
  assert.equal(result.ok, false);
  assert.equal(calls, 0);
});

test("refuses missing or changed plan hashes before any write", async () => {
  let calls = 0;
  const apply = createModuleApplier({ planModule: async () => plan, operations: { createTable: async () => calls++ } });
  assert.equal((await apply({ name: "Sales", dry_run: false })).ok, false);
  assert.equal((await apply({ name: "Sales", dry_run: false, expected_plan_hash: "old" })).ok, false);
  assert.equal(calls, 0);
  assert.equal(hashPlan(plan), hashPlan({ ...plan, steps: plan.steps.map((step) => ({ body: step.body, action: step.action })) }));
});

test("executes server-generated steps in order and reports partial failure", async () => {
  const calls = [];
  const apply = createModuleApplier({ planModule: async () => plan, operations: {
    createTable: async (body) => { calls.push(body); return { ok: true, dry_run: false }; },
    addField: async (body) => { calls.push(body); throw new Error("Field failed"); },
  } });
  const result = await apply({ name: "Sales", dry_run: false, expected_plan_hash: hashPlan(plan), steps: [{ action: "untrusted" }] });
  assert.equal(result.ok, false);
  assert.equal(result.completed_steps.length, 1);
  assert.equal(result.failed_step.index, 1);
  assert.equal(result.failed_step.error, "Field failed");
  assert.equal(calls.length, 2);
  assert.ok(calls.every((body) => body.dry_run === false));
  assert.match(result.warnings[0], /not roll them back/);
});

test("reports a successful execution when every operation confirms completion", async () => {
  const applied = async () => ({ ok: true, dry_run: false });
  const apply = createModuleApplier({ planModule: async () => plan, operations: { createTable: applied, addField: applied } });
  const result = await apply({ name: "Sales", dry_run: false, expected_plan_hash: hashPlan(plan) });
  assert.equal(result.ok, true);
  assert.equal(result.completed_steps.length, 2);
});
