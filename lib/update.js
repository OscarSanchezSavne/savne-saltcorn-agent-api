"use strict";

const { optionalRequire } = require("./state");

const badRequest = (message, status = 400) => Object.assign(new Error(message), { status });
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const specs = {
  page: {
    model: "@saltcorn/data/models/page",
    fields: { title: "string", description: "string", layout: "object", fixed_states: "object", attributes: "object", min_role: "role" },
    refresh: "refresh_pages",
  },
  view: {
    model: "@saltcorn/data/models/view",
    fields: { configuration: "object", attributes: "object", min_role: "role" },
    refresh: "refresh_views",
  },
};

const createUpdater = (load = optionalRequire) => async (kind, body = {}) => {
  const spec = specs[kind];
  if (!spec) throw badRequest("Unsupported resource type");
  if (!isObject(body) || typeof body.name !== "string" || !body.name.trim())
    throw badRequest("name is required");
  if (!isObject(body.changes) || !Object.keys(body.changes).length)
    throw badRequest("changes must be a non-empty object");
  const changes = {};
  for (const [key, value] of Object.entries(body.changes)) {
    if (!Object.hasOwn(spec.fields, key)) throw badRequest(`Unsupported ${kind} field: ${key}`);
    const type = spec.fields[key];
    if ((type === "string" && typeof value !== "string") ||
        (type === "object" && !isObject(value)) ||
        (type === "role" && (!Number.isSafeInteger(value) || value < 1)))
      throw badRequest(`Invalid value for ${key}`);
    changes[key] = value;
  }
  const Model = load(spec.model);
  const state = load("@saltcorn/data/db/state")?.getState?.();
  if (!Model || !state || typeof Model.findOne !== "function")
    throw new Error(`Saltcorn ${kind} model is not available`);
  if (typeof state[spec.refresh] === "function") await state[spec.refresh](true);
  const resource = await Model.findOne({ name: body.name.trim() });
  if (!resource) throw badRequest(`${kind} not found: ${body.name.trim()}`, 404);
  const before = Object.fromEntries(Object.keys(changes).map((key) => [key, resource[key]]));
  const dryRun = body.dry_run !== false;
  const warnings = ["Preview validates the request shape, not the semantic validity of the configuration or layout."];
  if (Object.hasOwn(changes, "configuration") || Object.hasOwn(changes, "layout") || Object.hasOwn(changes, "attributes") || Object.hasOwn(changes, "fixed_states")) {
    warnings.push("Object properties are replaced completely; concurrent changes after inspection may be overwritten.");
  }
  if (Object.hasOwn(changes, "min_role")) {
    warnings.push("Verify that the role exists and that its access level is appropriate; higher role IDs can broaden access.");
  }
  if (!dryRun) {
    if (typeof Model.update !== "function") throw new Error(`Saltcorn ${kind} update is not available`);
    if (kind === "page") await Model.update(resource.id, changes);
    else await Model.update(changes, resource.id);
    if (typeof state[spec.refresh] === "function") await state[spec.refresh](true);
  }
  return { ok: true, dry_run: dryRun, resource: kind, name: resource.name, before, changes, warnings };
};

const update = createUpdater();
module.exports = {
  createUpdater,
  updatePage: (body) => update("page", body),
  updateView: (body) => update("view", body),
};
