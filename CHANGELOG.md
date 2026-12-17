# Changelog

All notable changes to `savne-saltcorn-agent-api` are documented here.

## 3.0.2 - 2026-12-17

- Removed the separate profile settings and permission grants. Structured row
  queries use Saltcorn's own role and row-ownership permissions.
- Kept administrative and write operations restricted to administrators.

## 3.0.1 - 2026-12-17

- Added a CSRF-protected administrator page for table-read profiles by
  Saltcorn role, accessible from the plugin diagnostics link.
- Enforced role and table grants, as well as native Saltcorn table permissions,
  for non-admin discovery and structured row queries. All creation and update
  routes remain administrator-only.

## 3.0.0 - 2026-12-17

- Added authenticated manifest discovery, including the actual admin-only
  authorization model and available commands and capabilities.
- Added bounded structured queries for registered application table rows.
- Added module planning, inspection and sequential application for explicitly
  supplied resources; application defaults to preview, is not atomic, and module
  membership is not persisted.
- Added explicit, dry-run-first updates for selected view and page properties.
- Added unit tests for the new functions, authentication boundaries and OpenAPI
  route parity. Prepared a policy evaluator; granular permissions are not yet
  enforced by the API and non-admin access remains disabled.
- Corrected security documentation for authenticated discovery endpoints.

## 0.2.56 - 2026-07-17

- Allowed logged-in Saltcorn admin sessions to open Swagger UI and OpenAPI JSON in the browser.
- Kept Swagger UI and OpenAPI JSON closed to anonymous users and available to agents through Bearer tokens.

## 0.2.55 - 2026-07-17

- Protected Swagger UI and OpenAPI JSON behind Saltcorn user API token authentication.
- Updated documentation and tests so discovery endpoints are authenticated, not public.

## 0.2.54 - 2026-07-17

- Added public page creation support with explicit public role resolution.
- Added advanced Saltcorn action/trigger discovery and trigger creation endpoints.
- Added a webhook trigger shortcut for installations with a compatible webhook action.
- Expanded the agent skill with database naming conventions and advanced automation safety guidance.

## 0.2.53 - 2026-07-16

- Prepared the package for direct GitHub distribution.
- Added repository metadata and compatibility constraints.
- Added MIT license and security policy files.
- Replaced instance-specific OpenAPI servers and README examples with portable
  configuration.
- Added automatic smoke tests before packaging and publishing.

## 0.2.52 - 2026-07-16

- Made Swagger UI and OpenAPI JSON public discovery endpoints.
- Kept administrative operations protected by Saltcorn administrator tokens.
- Added documentation links to the module information page.
- Renamed the diagnostic function to `savne_agent_api_diagnostics`.

## Earlier development versions

Versions `0.1.0` through `0.2.51` established schema, data, view, page, menu,
locale, capability-discovery, authentication, advanced-form, Kanban, calendar,
chart, attachment, Tabulator, and many-to-many operations while the API was
validated against a live Saltcorn instance.
