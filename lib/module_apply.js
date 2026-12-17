"use strict";

const { createHash } = require("node:crypto");

// These are the only operations the module planner can emit. The plan is
// generated server-side; callers cannot supply arbitrary commands or routes.
const ACTIONS = Object.freeze({
  create_table: "createTable",
  add_field: "addField",
  create_view: "createView",
  update_view: "updateView",
  create_page: "createPage",
  update_page: "updatePage",
});

const canonical = (value) => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(
    Object.keys(value).sort().map((key) => [key, canonical(value[key])])
  );
  return value;
};

const hashPlan = (plan) => createHash("sha256").update(JSON.stringify(canonical({
  module: plan.module,
  steps: plan.steps,
  conflicts: plan.conflicts,
}))).digest("hex");

const createModuleApplier = ({ planModule, operations }) => async (body = {}) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("A module specification object is required");
    error.status = 400;
    throw error;
  }
  const draft = await planModule(body);
  const plan = { ...draft, warnings: [...draft.warnings, "The plan hash checks generated steps and conflicts, not the previous content of resources; concurrent changes may still be overwritten."] };
  const planHash = hashPlan(plan);
  if (body.dry_run !== false) return { ...plan, plan_hash: planHash, execution_requested: false };
  if (plan.conflicts.length) return {
    ...plan,
    ok: false,
    plan_hash: planHash,
    execution_requested: true,
    completed_steps: [],
    error: "Resolve the plan conflicts before executing changes.",
  };
  if (typeof body.expected_plan_hash !== "string" || body.expected_plan_hash !== planHash) return {
    ...plan,
    ok: false,
    plan_hash: planHash,
    execution_requested: true,
    completed_steps: [],
    error: "The expected plan hash is missing or has changed; review a new preview before applying it.",
  };
  for (const step of plan.steps) {
    const functionName = Object.hasOwn(ACTIONS, step.action) ? ACTIONS[step.action] : null;
    if (!functionName || typeof operations[functionName] !== "function") {
      throw new Error(`Unsupported module step: ${step.action}`);
    }
  }
  const completed = [];
  for (const [index, step] of plan.steps.entries()) {
    const operation = operations[ACTIONS[step.action]];
    try {
      const result = await operation({ ...step.body, dry_run: false });
      if (!result || result.ok !== true || result.dry_run !== false) {
        throw new Error("The operation did not confirm that the change was applied");
      }
      completed.push({ index, action: step.action, result });
    } catch (error) {
      return {
        ok: false,
        execution_requested: true,
        dry_run: false,
        module: plan.module,
        plan_hash: planHash,
        completed_steps: completed,
        failed_step: { index, action: step.action, error: error.message || "Operation failed" },
        warnings: ["Some changes may already have been applied; this workflow does not roll them back. Inspect the instance before retrying."],
      };
    }
  }
  return {
    ok: true,
    execution_requested: true,
    dry_run: false,
    module: plan.module,
    plan_hash: planHash,
    completed_steps: completed,
    warnings: ["Module membership is not persisted; inspect the resources individually after execution.", "The plan hash does not protect the previous content of resources against concurrent changes."],
  };
};

module.exports = { createModuleApplier, hashPlan };
