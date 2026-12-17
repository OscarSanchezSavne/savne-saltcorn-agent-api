"use strict";

// A module is an explicit collection of Saltcorn objects, not a native
// Saltcorn entity. These helpers never persist the collection or execute plans.
const { getExtensionState } = require("./state");

const NAME = /^[A-Za-z][A-Za-z0-9_]*$/;
const MAX_OBJECTS = 100;
const MAX_FIELDS = 100;
const MAX_TOTAL_FIELDS = 500;

const invalid = (message) => {
  const error = new Error(message);
  error.status = 400;
  throw error;
};

const object = (value, label) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid(`${label} must be an object`);
  return value;
};

const name = (value, label, identifier = true) => {
  if (typeof value !== "string" || !value.trim() || value.length > 200) invalid(`${label} must be a non-empty string of at most 200 characters`);
  const result = value.trim();
  if (identifier && !NAME.test(result)) invalid(`${label} must start with a letter and contain only letters, numbers, and underscores`);
  return result;
};

const array = (value, label, max = MAX_OBJECTS) => {
  if (typeof value === "undefined") return [];
  if (!Array.isArray(value) || value.length > max) invalid(`${label} must be an array with at most ${max} items`);
  return value;
};

const unique = (items, label) => {
  const seen = new Set();
  for (const item of items) {
    const key = item.name.toLowerCase();
    if (seen.has(key)) invalid(`duplicate ${label}: ${item.name}`);
    seen.add(key);
  }
};

const normalizeSpec = (body) => {
  object(body, "body");
  const moduleName = name(body.name, "module name", false);
  const tables = array(body.tables, "tables").map((raw, i) => {
    object(raw, `tables[${i}]`);
    const tableName = name(raw.name, `tables[${i}].name`);
    if (tableName.toLowerCase() === "users") invalid("the users table cannot be changed through a module plan");
    const fields = array(raw.fields, `tables[${i}].fields`, MAX_FIELDS).map((field, j) => {
      object(field, `tables[${i}].fields[${j}]`);
      const fieldName = name(field.name, `tables[${i}].fields[${j}].name`);
      if (fieldName.toLowerCase() === "id") invalid("the primary key id is managed by Saltcorn");
      const type = name(field.type, `tables[${i}].fields[${j}].type`, false);
      return { ...field, name: fieldName, type };
    });
    unique(fields, `field in ${tableName}`);
    return { name: tableName, fields, description: raw.description };
  });
  unique(tables, "table");
  if (tables.reduce((count, table) => count + table.fields.length, 0) > MAX_TOTAL_FIELDS) {
    invalid(`tables may contain at most ${MAX_TOTAL_FIELDS} fields in total`);
  }
  const views = array(body.views, "views").map((raw, i) => {
    object(raw, `views[${i}]`);
    const action = raw.action || "create";
    if (!["create", "update"].includes(action)) invalid(`views[${i}].action must be create or update`);
    return {
      name: name(raw.name, `views[${i}].name`, false),
      ...(action === "create" ? {
        table: name(raw.table, `views[${i}].table`),
        viewtemplate: name(raw.viewtemplate, `views[${i}].viewtemplate`, false),
      } : {}),
      action,
      ...(raw.configuration === undefined ? {} : { configuration: object(raw.configuration, `views[${i}].configuration`) }),
    };
  });
  unique(views, "view");
  const pages = array(body.pages, "pages").map((raw, i) => {
    object(raw, `pages[${i}]`);
    const action = raw.action || "create";
    if (!["create", "update"].includes(action)) invalid(`pages[${i}].action must be create or update`);
    if (action === "update") {
      const changes = object(raw.changes, `pages[${i}].changes`);
      const allowed = { title: "string", description: "string", layout: "object", fixed_states: "object", attributes: "object", min_role: "role" };
      if (Object.keys(changes).length === 0) invalid(`pages[${i}].changes must be non-empty`);
      for (const [key, value] of Object.entries(changes)) {
        if (!Object.hasOwn(allowed, key)) invalid(`pages[${i}].changes has unsupported field: ${key}`);
        const type = allowed[key];
        if ((type === "string" && typeof value !== "string") ||
            (type === "object" && (!value || typeof value !== "object" || Array.isArray(value))) ||
            (type === "role" && (!Number.isSafeInteger(value) || value < 1))) {
          invalid(`pages[${i}].changes has invalid value for ${key}`);
        }
      }
      return { name: name(raw.name, `pages[${i}].name`), action, changes };
    }
    const names = array(raw.views, `pages[${i}].views`).map((value, j) => name(value, `pages[${i}].views[${j}]`, false));
    if (new Set(names).size !== names.length) invalid(`pages[${i}].views contains duplicate names`);
    return {
      name: name(raw.name, `pages[${i}].name`),
      action,
      ...(raw.title === undefined ? {} : { title: name(raw.title, `pages[${i}].title`, false) }),
      views: names,
    };
  });
  unique(pages, "page");
  return { name: moduleName, tables, views, pages };
};

const requireInventory = (state, sections) => {
  object(state, "Saltcorn inventory");
  for (const section of sections) {
    if (!state.capabilities?.[section] || !Array.isArray(state[section])) {
      const error = new Error(`Saltcorn inventory unavailable: ${section}`);
      error.status = 503;
      throw error;
    }
  }
};

const buildModulePlan = (body, state) => {
  const spec = normalizeSpec(body);
  requireInventory(state, ["tables", "views", "pages"]);
  const tableMap = new Map(state.tables.map((item) => [item.name, item]));
  const viewMap = new Map(state.views.map((item) => [item.name, item]));
  const pageMap = new Map(state.pages.map((item) => [item.name, item]));
  const requestedTables = new Set(spec.tables.map((item) => item.name));
  const steps = [];
  const conflicts = [];

  // Create empty tables first so Key fields can reference other new tables.
  for (const table of spec.tables) {
    if (!tableMap.has(table.name)) {
      steps.push({ action: "create_table", endpoint: "/savne-saltcorn-agent-api/tables", body: { name: table.name, ...(table.description === undefined ? {} : { description: table.description }), dry_run: true } });
    }
  }
  for (const table of spec.tables) {
    const existing = tableMap.get(table.name);
    if (existing && !Array.isArray(existing.fields)) {
      conflicts.push({ resource: `table:${table.name}`, reason: "Existing fields could not be inspected" });
      continue;
    }
    const existingFields = new Map((existing?.fields || []).map((field) => [field.name, field]));
    for (const field of table.fields) {
      const found = existingFields.get(field.name);
      if (found) {
        // Do not claim existing field definitions match: the inventory is partial.
        conflicts.push({ resource: `field:${table.name}.${field.name}`, reason: "Field already exists; inspect its complete definition before changing it" });
        continue;
      }
      const reference = field.references || field.reftable_name || field.reftable;
      if (String(field.type).toLowerCase() === "key" && (!reference || (!tableMap.has(reference) && !requestedTables.has(reference)))) {
        conflicts.push({ resource: `field:${table.name}.${field.name}`, reason: "Referenced table is missing from inventory and the requested module" });
        continue;
      }
      steps.push({ action: "add_field", endpoint: "/savne-saltcorn-agent-api/fields", body: { table: table.name, field, dry_run: true } });
    }
  }
  for (const view of spec.views) {
    const exists = viewMap.has(view.name);
    if ((view.action === "create" && exists) || (view.action === "update" && !exists)) {
      conflicts.push({ resource: `view:${view.name}`, reason: exists ? "View already exists; use an explicit update after inspection" : "Cannot update a missing view" });
      continue;
    }
    if (view.action === "create" && !tableMap.has(view.table) && !requestedTables.has(view.table)) {
      conflicts.push({ resource: `view:${view.name}`, reason: `Table ${view.table} is missing` });
      continue;
    }
    if (view.action === "update" && !view.configuration) {
      conflicts.push({ resource: `view:${view.name}`, reason: "Updating a view requires an explicit configuration" });
      continue;
    }
    if (view.action === "update") {
      steps.push({ action: "update_view", endpoint: "/savne-saltcorn-agent-api/views/update", body: { name: view.name, changes: { configuration: view.configuration }, dry_run: true } });
    } else {
      const { action, ...config } = view;
      steps.push({ action: "create_view", endpoint: "/savne-saltcorn-agent-api/views", body: { ...config, dry_run: true } });
    }
  }
  for (const page of spec.pages) {
    const exists = pageMap.has(page.name);
    if ((page.action === "create" && exists) || (page.action === "update" && !exists)) {
      conflicts.push({ resource: `page:${page.name}`, reason: exists ? "Page already exists; use an explicit update after inspection" : "Cannot update a missing page" });
      continue;
    }
    if (page.action === "update") {
      steps.push({ action: "update_page", endpoint: "/savne-saltcorn-agent-api/pages/update", body: { name: page.name, changes: page.changes, dry_run: true } });
      continue;
    }
    const plannedViews = new Set(steps.filter((step) => step.action === "create_view").map((step) => step.body.name));
    const missing = page.views.filter((viewName) => !viewMap.has(viewName) && !plannedViews.has(viewName));
    if (missing.length) {
      conflicts.push({ resource: `page:${page.name}`, reason: `Views are missing or have conflicts: ${missing.join(", ")}` });
      continue;
    }
    const { action, ...config } = page;
    steps.push({ action: "create_page", endpoint: "/savne-saltcorn-agent-api/pages", body: { ...config, dry_run: true } });
  }
  return {
    ok: true,
    module: spec.name,
    dry_run: true,
    executable: false,
    steps,
    conflicts,
    warnings: [
      "This is a preview only; it neither persists a module definition nor executes changes.",
      "Inventory fields may be incomplete. Verify existing objects and validate each step against the current instance before applying it.",
      "Menu, trigger, field modification and deletion are not generated by this planner.",
    ],
  };
};

const planModule = async (body, inventory) => buildModulePlan(body, inventory || await getExtensionState());

const inspectModule = async (body, inventory) => {
  object(body, "body");
  const moduleName = name(body.name, "module name", false);
  const selected = {};
  for (const section of ["tables", "views", "pages"]) {
    selected[section] = array(body[section], section).map((value, i) => ({ name: name(value, `${section}[${i}]`, section !== "views") }));
    unique(selected[section], section);
  }
  const state = inventory || await getExtensionState();
  requireInventory(state, ["tables", "views", "pages"]);
  const resources = {};
  for (const section of ["tables", "views", "pages"]) {
    const byName = new Map(state[section].map((item) => [item.name, item]));
    resources[section] = selected[section].map(({ name: itemName }) => byName.get(itemName) || { name: itemName, missing: true });
  }
  return {
    ok: true,
    module: moduleName,
    resources,
    warnings: [
      "Resources were explicitly selected by the caller; module membership is not stored or verified.",
      "The inventory is a summary; use the view and page inspection endpoints for detailed configurations.",
    ],
  };
};

module.exports = { buildModulePlan, inspectModule, planModule };
