---
name: savne-saltcorn-agent-api
description: Operate Saltcorn applications through the Savne Saltcorn Agent API plugin. Use when Codex or another agent needs to inspect, create, or modify Saltcorn tables, fields, rows, relations, views, pages, menus, dashboards, Tabulator grids, Kanban boards, calendars, charts, attachment views, many-to-many relations, or advanced form layouts through authenticated HTTP endpoints instead of direct SQL.
---

# Savne Saltcorn Agent API

Use this skill to build or modify Saltcorn apps through the `savne-saltcorn-agent-api` plugin. Treat Saltcorn as the application runtime and this plugin as the stable automation driver.

## Core Rules

- Use HTTP endpoints under `/savne-saltcorn-agent-api/...`.
- Never guess, invent, or derive alternate API paths. Do not use `/api/...`,
  `/plugins/...`, `/extension-api/...`, or raw Saltcorn routes for this plugin.
- Build URLs as `<SALTCORN_BASE_URL>` plus the exact path from this skill or
  `/savne-saltcorn-agent-api/openapi.json`.
- Authenticate with a native Saltcorn user API token: `Authorization: Bearer <saltcorn-user-api-token>`. A non-admin user can only discover and query data authorized by Saltcorn.
- Do not use fixed shared tokens, cookies, or direct Saltcorn internal table writes.
- Prefer Saltcorn-native tables, fields, views, pages, menus, and layout components.
- Use small HTML snippets only for headings, helper text, or unavoidable layout polish.
- Treat every Saltcorn instance as a real business system. Read-only discovery is
  safe; modifying data or components is not.
- Do not create, update, delete, rename, move, or overwrite rows, tables, fields,
  views, pages, menus, files, roles, plugins, or configuration unless the user
  explicitly asks for that specific change.
- Run destructive operations only on explicit named objects requested by the user.
- Never call or recreate broad cleanup behavior. There is no safe "delete everything" workflow.
- Default to `dry_run: true` for write planning; execute with `dry_run: false` only after the plan is reasonable.
- After creating or updating views/pages/menus, call `/savne-saltcorn-agent-api/refresh`.

## Enterprise Safety

Assume Saltcorn is backing an operational company system. Be conservative:

- If the user asks to inspect, analyze, list, review, or understand something,
  use only read endpoints.
- If the user asks for a broad goal such as "fix this app", "make it better",
  "clean this up", or "prepare a demo", inspect first and propose a dry-run
  plan. Do not apply changes until the user agrees.
- If an operation may affect existing business data or navigation, name the
  exact objects to be changed before using `dry_run:false`.
- Never infer permission to delete or overwrite from context. Deletion,
  replacement, menu restructuring, and table/field changes require explicit
  user wording and explicit object names.
- Preserve existing Saltcorn admin/navigation items unless the user explicitly
  asks to change them.

## Credentials

Use values already provided by the user or visible in the current environment.
Do not assume they exist as shell environment variables.

If `<SALTCORN_BASE_URL>` or `<SALTCORN_USER_TOKEN>` is unknown, ask the user for
the missing value before calling the API. If the user does not know how to get
them, guide them:

- Base URL: open Saltcorn in the browser and copy the origin, including protocol
  and port, such as `https://saltcorn.example.com`.
- User token: log in as an admin Saltcorn user, open the user/profile or
  users/security area, and create or copy a user API token. The token must
  belong to an admin user for administrative operations.

## Request Pattern

`<SALTCORN_BASE_URL>` is the Saltcorn origin, for example
`http://localhost:3000` or `https://saltcorn.example.com`. Do not append plugin paths
to the base URL. `<SALTCORN_USER_TOKEN>` is a native Saltcorn user API token.
These are placeholders in examples, not required environment variable names.

For GET requests:

```bash
curl -sS \
  -H "Authorization: Bearer <SALTCORN_USER_TOKEN>" \
  "<SALTCORN_BASE_URL>/savne-saltcorn-agent-api/health"
```

For POST requests, use JSON with explicit content type:

```bash
curl -sS \
  -H "Authorization: Bearer <SALTCORN_USER_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"dry_run":true}' \
  "<SALTCORN_BASE_URL>/savne-saltcorn-agent-api/validate"
```

## Discovery First

Start with these calls, using the operations available to the authenticated user:

1. `GET /savne-saltcorn-agent-api/manifest` to discover the actual commands and authorization model.
2. `GET /savne-saltcorn-agent-api/health`
3. `GET /savne-saltcorn-agent-api/openapi.json`
For administrators creating or modifying resources, continue with:

4. `GET /savne-saltcorn-agent-api/state`
5. `GET /savne-saltcorn-agent-api/capabilities`
6. `GET /savne-saltcorn-agent-api/fields/capabilities`
7. `GET /savne-saltcorn-agent-api/viewtemplates`
8. `GET /savne-saltcorn-agent-api/actions` when creating triggers, actions, or webhooks
9. `GET /savne-saltcorn-agent-api/menus/inspect` when changing navigation

The manifest and OpenAPI may be used without this skill. Non-administrators
can use discovery and structured table reads under Saltcorn's own role and
ownership permissions; module changes remain administrator-only.
Do not interpret a listed command as a guarantee that every resource is accessible.

Use `/savne-saltcorn-agent-api/openapi.json` as the contract source for endpoint
names, security, request bodies, dry-run behavior, and response shapes. Do not
deduce endpoint URLs from memory or from Saltcorn conventions. If OpenAPI cannot
be read, stop and report that the plugin documentation endpoint is unavailable.
Use this skill as the operational playbook for sequencing and decision-making.
The OpenAPI JSON and `/savne-saltcorn-agent-api/docs` are not public. A valid
Saltcorn user token can access OpenAPI; the browser documentation requires
an admin token or admin session. Building modules still requires an admin token.
An agent using a non-admin token must restrict discovery to `health`,
`manifest`, and `openapi.json`; other inventory endpoints remain admin-only.

`GET /savne-saltcorn-agent-api/state` is the inventory endpoint. It returns the
current `tables`, `views`, `pages`, `roles`, and `plugins`. To answer "what
tables exist?", call `GET /savne-saltcorn-agent-api/state` and read
`response.tables`. There is no separate `GET /savne-saltcorn-agent-api/tables`
list endpoint in this version; `POST /savne-saltcorn-agent-api/tables` creates
tables.

Use `/savne-saltcorn-agent-api/capabilities/require` before optional plugin views:

```json
{
  "features": ["tabulator", "kanban", "calendar", "chart", "attachments", "many_to_many"]
}
```

If a required feature is missing, tell the user which Saltcorn plugin must be installed before continuing.

## Build Workflow

Use this order unless the user asks for a narrow edit:

1. Inspect current state and capabilities.
2. Create or update tables.
3. Add fields and relations.
4. Seed enough rows for visual validation.
5. Create basic `List`, `Show`, and `Edit` views for each table that needs CRUD.
6. Create specialized views: Tabulator, Kanban, Calendar, Chart, Attachments, many-to-many helper.
7. Create advanced form layouts when standard edit views become too long.
8. Compose pages from views.
9. Add pages to menus.
10. Refresh Saltcorn and inspect created objects.

For an explicit module specification, `POST /savne-saltcorn-agent-api/modules/plan`
previews table, field, view, and page steps and reports conflicts. This is a
draft only: it does not execute the steps or persist module membership.
`POST /savne-saltcorn-agent-api/modules/inspect` summarizes the specific resource
names supplied by the caller, not a stored module definition.
`POST /savne-saltcorn-agent-api/modules/apply` regenerates that plan and defaults
to preview. With `dry_run: false`, it applies a conflict-free plan sequentially;
pass the preview's `plan_hash` as `expected_plan_hash`. This hash checks the
generated plan, not concurrent changes to existing resource contents. There is
no automatic rollback. If a step fails, inspect `completed_steps` and
`failed_step` and the current instance before attempting any retry.

For existing views and pages, inspect them first and use
`/savne-saltcorn-agent-api/views/update` or
`/savne-saltcorn-agent-api/pages/update` with
`{ "name": "...", "changes": { ... }, "dry_run": true }`.
Set `dry_run` to false only for the explicitly requested change. Object values
such as `configuration` and `layout` replace the entire object; obtain the
current value and construct the complete desired replacement. A preview checks
the shape of the request, not whether a configuration or layout will render;
concurrent edits between inspection and execution could be overwritten.

For data discovery, `POST /savne-saltcorn-agent-api/rows/query` accepts a table,
optional fields, structured filters, order and bounded pagination. It never
accepts SQL. For example:

```json
{
  "table": "orders",
  "fields": ["id", "status"],
  "filters": [{ "field": "status", "op": "eq", "value": "open" }],
  "limit": 25
}
```

Supported filter operators are `eq`, `gt`, `gte`, `lt`, `lte`, `in`, and
`contains`. Some internal tables and commonly named credential fields are
excluded. Those name-based restrictions do not identify all sensitive data.
`contains` treats `%` and `_` as SQL pattern wildcards. For offset pagination,
use a unique sort field; concurrent changes can still affect subsequent pages.

## Naming And Language

- Keep internal table and field names stable, ASCII, lowercase, and snake_case.
- For new apps, default internal table names to English plural nouns:
  `products`, `employees`, `purchase_orders`, `survey_responses`.
- Use Saltcorn's normal serial `id` primary key. Do not add a second id field unless the user asks.
- For foreign keys, default to the referenced table singular plus `_id`:
  `product_id`, `employee_id`, `supplier_id`, `purchase_order_id`.
- Adapt all user-facing labels to the user's requested language, especially
  form field labels, button labels, page titles, view titles, and menu labels.
- Do not rename existing internal table or field names to match this convention unless the user explicitly asks.

## Tables

List existing tables with `GET /savne-saltcorn-agent-api/state` and read
`response.tables`. Do this before creating a table, before adding fields, and
whenever the user asks what tables exist.

Create tables with `POST /savne-saltcorn-agent-api/tables`.

Minimal pattern:

```json
{
  "name": "products",
  "label": "Productos",
  "fields": [
    { "name": "code", "label": "Codigo", "type": "String", "required": true, "unique": true },
    { "name": "name", "label": "Nombre", "type": "String", "required": true },
    { "name": "active", "label": "Activo", "type": "Bool" }
  ],
  "dry_run": true
}
```

Prefer one call per table. If the table exists, inspect before adding fields.

## Fields

Add fields with `POST /savne-saltcorn-agent-api/fields`.

Common field types:

- `String` for names, codes, statuses, categories.
- `Integer` for counts and positions.
- `Float` or `Decimal` for amounts.
- `Bool` for active flags.
- `Date` for dates and datetimes.
- `Key` for many-to-one relations.
- `File` or `File[]` for attachments when supported.
- `JSON`, `HTML`, `Markdown`, `Money`, `Time` only if the corresponding plugin/type is installed.

Key relation field:

```json
{
  "table": "products",
  "name": "supplier_id",
  "label": "Proveedor",
  "type": "Key",
  "reftable_name": "suppliers",
  "summary_field": "name",
  "dry_run": true
}
```

## Rows

Seed data with `POST /savne-saltcorn-agent-api/rows`.

```json
{
  "table": "productos",
  "rows": [
    { "codigo": "P-001", "nombre": "Sensor de temperatura", "activo": true }
  ],
  "dry_run": true
}
```

Only send keys that exist as Saltcorn fields. For Key fields, use valid referenced row IDs unless the endpoint supports name resolution for that specific case.

## Basic CRUD Views

Create native CRUD views with `POST /savne-saltcorn-agent-api/views/basic`.

```json
{
  "table": "productos",
  "viewtemplates": ["List", "Show", "Edit"],
  "names": {
    "List": "Lista de productos",
    "Show": "Ficha producto",
    "Edit": "Editar producto"
  },
  "labels": {
    "codigo": "Codigo",
    "nombre": "Producto",
    "activo": "Activo"
  },
  "actions": {
    "save_label": "Guardar",
    "delete_label": "Eliminar",
    "confirm_delete": true
  },
  "dry_run": true
}
```

Use `replace_existing: true` when intentionally updating a generated view.

## Advanced Form Layouts

Use `POST /savne-saltcorn-agent-api/views/form-layout` when an edit form needs tabs, sections, columns, or grouped fields.

```json
{
  "table": "productos",
  "name": "Editar producto avanzado",
  "popup_title": "Editar producto",
  "popup_width": 90,
  "popup_width_units": "%",
  "save_label": "Guardar",
  "style": "plain",
  "tabs": [
    {
      "label": "Datos",
      "sections": [
        {
          "column_count": 2,
          "fields": ["codigo", "nombre", "proveedor", "categoria", "estado", "activo"]
        }
      ]
    },
    {
      "label": "Inventario",
      "sections": [
        {
          "column_count": 3,
          "fields": ["stock", "stock_minimo", "costo_unitario", "ubicacion", "ultimo_conteo"]
        }
      ]
    },
    {
      "label": "Notas",
      "sections": [
        {
          "column_count": 1,
          "fields": ["notas"]
        }
      ]
    }
  ],
  "dry_run": true
}
```

Use `style: "plain"` when the user does not want cards inside tabs. Add section titles only when they help users scan complex forms.

## Tabulator Grids

Use `POST /savne-saltcorn-agent-api/views/tabulator` for operational tables with sorting, pagination, optional download, and compact actions.

```json
{
  "table": "productos",
  "name": "Grid operativo de productos",
  "show_view": "Ficha producto",
  "edit_view": "Editar producto avanzado",
  "columns": ["codigo", "nombre", "estado", "stock", "stock_minimo", "proveedor"],
  "labels": {
    "codigo": "Codigo",
    "nombre": "Producto",
    "stock_minimo": "Stock minimo"
  },
  "download": true,
  "filters": false,
  "page_size": 20,
  "dry_run": true
}
```

If Tabulator looks visually heavy, reduce visible columns and move detail into Show/Edit views. Do not force all fields into one grid.

## Kanban

Use `POST /savne-saltcorn-agent-api/views/kanban` for status boards. Ensure there is a status/select field and a compact Show/Card view first.

```json
{
  "table": "tareas",
  "name": "Tablero de tareas",
  "column_field": "estado",
  "show_view": "Tarjeta tarea",
  "edit_view": "Editar tarea",
  "position_field": "posicion",
  "create_enabled": true,
  "labels": {
    "estado": "Estado",
    "descripcion": "Descripcion",
    "vencimiento": "Vence"
  },
  "dry_run": true
}
```

For card views, include only the important fields. Avoid card layouts that show labels in narrow columns.

## Calendar

Use `POST /savne-saltcorn-agent-api/views/calendar` for event tables. Required fields: title `String`, start `Date`. Optional fields: end `Date`, all-day `Bool`, color `String`, edit view.

```json
{
  "table": "eventos",
  "name": "Calendario operativo",
  "title_field": "titulo",
  "start_field": "inicio",
  "end_field": "fin",
  "all_day_field": "todo_el_dia",
  "color_field": "color",
  "edit_view": "Editar evento",
  "create_label": "Crear evento",
  "dry_run": true
}
```

If a calendar works alone but not inside a tab/page, prefer rendering it on its own page or inspect the generated page layout. Calendar components often need width and height from their container.

## Charts

Use `POST /savne-saltcorn-agent-api/views/chart` for dashboards. Prefer one chart per panel or full-width section.

Donut/count by category:

```json
{
  "table": "productos",
  "name": "Productos por estado",
  "chart_type": "donut",
  "factor_field": "estado",
  "title": "Productos por estado",
  "show_legend": true,
  "dry_run": true
}
```

Bar with numeric outcome:

```json
{
  "table": "productos",
  "name": "Stock por categoria",
  "chart_type": "bar",
  "factor_field": "categoria",
  "outcomes": [{ "field": "stock", "stat": "sum", "label": "Stock" }],
  "title": "Stock total por categoria",
  "dry_run": true
}
```

If chart labels overflow, place the chart in a wider section or simplify labels. Do not cram multiple full-size charts into a narrow row.

## Relations

Use `POST /savne-saltcorn-agent-api/relations/key` for many-to-one:

```json
{
  "table": "productos",
  "field": "proveedor",
  "reftable": "proveedores",
  "summary_field": "nombre",
  "dry_run": true
}
```

Use `POST /savne-saltcorn-agent-api/relations/many-to-many` for many-to-many helpers:

```json
{
  "left_table": "productos",
  "right_table": "etiquetas",
  "join_table": "producto_etiquetas",
  "left_key": "producto_id",
  "right_key": "etiqueta_id",
  "right_label_field": "nombre",
  "dry_run": true
}
```

Many-to-many is useful when one record can have multiple tags, permissions, categories, users, or linked resources.

## Attachments

Use `POST /savne-saltcorn-agent-api/views/attachments` when a parent record needs related files. The child table must have a Key to the parent and a File/File[] field.

```json
{
  "table": "productos",
  "child_table": "producto_adjuntos",
  "relation_field": "producto_id",
  "file_field": "archivos",
  "name": "Adjuntos producto",
  "dry_run": true
}
```

## Pages

Use `POST /savne-saltcorn-agent-api/pages/crud` for a simple page around a list/grid and create/edit modal.

```json
{
  "name": "productos",
  "title": "Productos",
  "table": "productos",
  "list_view": "Grid operativo de productos",
  "edit_view": "Editar producto avanzado",
  "create_label": "Crear producto",
  "dry_run": true
}
```

Use `POST /savne-saltcorn-agent-api/pages/record-with-relations` for a master-detail page with tabs or sections:

```json
{
  "name": "producto_detalle",
  "title": "Producto con relaciones",
  "record_view": "Ficha producto",
  "record_state": "shared",
  "style": "plain",
  "sections": [
    { "label": "Etiquetas", "view": "Etiquetas producto" },
    { "label": "Adjuntos", "view": "Adjuntos producto" }
  ],
  "dry_run": true
}
```

Use `POST /savne-saltcorn-agent-api/pages/public` for public pages such as surveys, landing pages, or read-only public forms. Public pages still require an admin token to create; only the resulting Saltcorn page is public.

```json
{
  "name": "employee_survey",
  "title": "Encuesta",
  "layout": {
    "above": [
      { "type": "view", "view": "Formulario encuesta publica", "state": "shared", "configuration": {} }
    ]
  },
  "public": true,
  "dry_run": true
}
```

## Menus

Inspect before changing menus:

```http
GET /savne-saltcorn-agent-api/menus/inspect
```

Prefer adding pages with `POST /savne-saltcorn-agent-api/menus/add-page`:

```json
{
  "group": "Inventario",
  "label": "Productos",
  "page": "productos",
  "icon": "fas fa-box",
  "dry_run": true
}
```

Use `menus/upsert` only when intentionally replacing or restructuring a known menu group. Preserve native Saltcorn admin menu items unless the user explicitly asks to hide them.

## Advanced Automation

Use Saltcorn triggers/actions/hooks only for explicit advanced business logic.
Always inspect available actions first:

```http
GET /savne-saltcorn-agent-api/actions
```

Use `POST /savne-saltcorn-agent-api/triggers` to create a generic Saltcorn
trigger. The `event` and `action` values must come from the `actions` endpoint
unless the user explicitly accepts unknown names.

```json
{
  "name": "validate_employee_survey",
  "table": "survey_responses",
  "event": "Validate",
  "action": "Run JavaScript code",
  "configuration": {
    "code": "/* validate employee_id and duplicate response here */"
  },
  "dry_run": true
}
```

Use `POST /savne-saltcorn-agent-api/triggers/webhook` only when an installed
webhook action exists. Prefer `dry_run:true` first and show the plan to the
user before enabling `dry_run:false`.

```json
{
  "name": "notify_new_survey_response",
  "table": "survey_responses",
  "event": "Insert",
  "url": "https://example.com/webhook",
  "method": "POST",
  "dry_run": true
}
```

For public survey flows:

- Create the public page/form with `/savne-saltcorn-agent-api/pages/public`.
- Store responses in a normal table such as `survey_responses`.
- Validate employee existence, duplicate submissions, or external notifications
  with explicit Saltcorn triggers/actions after inspecting
  `/savne-saltcorn-agent-api/actions`.
- Do not add hidden validation or external webhooks unless the user asks for
  that logic specifically.

## Explicit Deletion Only

Use `POST /savne-saltcorn-agent-api/objects/delete` only with explicit names:

```json
{
  "pages": ["productos"],
  "views": ["Grid operativo de productos", "Editar producto avanzado"],
  "tables": ["productos"],
  "dry_run": true
}
```

Never infer a broad cleanup from vague phrases like "borra todo". Ask for explicit object lists or produce a dry-run plan first.

## Validation Checklist

Before reporting success:

- Confirm `/savne-saltcorn-agent-api/health` responds with the expected plugin.
- Confirm `/savne-saltcorn-agent-api/openapi.json` is available when generating API-aware payloads.
- Confirm optional plugin capabilities for specialized views.
- Inspect created views/pages if endpoint support exists.
- Refresh Saltcorn.
- Give the user exact page or view URLs to verify visually.
- Mention any skipped feature and the missing Saltcorn plugin or required field.

## Common Failures

- `401`: token missing, invalid, or not a Saltcorn user API token.
- `Cannot read property 'main'`: Saltcorn plugin loader cache or install race; restart Saltcorn and reinstall one package identity at a time.
- `Viewtemplate not found`: required Saltcorn plugin is not installed or not loaded.
- `No such view`: page or linked action references an old view name.
- Calendar blank inside page: container sizing issue; test the calendar view alone.
- Kanban card labels wrap badly: card Show view includes too many fields or uses a poor layout.
- Tabulator too wide: reduce columns and move details into Edit/Show.

## Package Identity

The current package/plugin name is `savne-saltcorn-agent-api`. Do not install it alongside the old development package identity. This package exposes routes only under `/savne-saltcorn-agent-api/...`.
