import assert from "node:assert/strict";
import test from "node:test";
import {
  portalHomePath,
  portalNavigationTarget,
} from "../lib/portalNavigation.ts";

test("Home and old admin dashboard/profile URLs resolve to staff equivalents", () => {
  assert.equal(portalHomePath(true), "/v25/staff-dashboard");
  assert.equal(
    portalNavigationTarget("/v10/dashboard", true),
    "/v25/staff-dashboard",
  );
  assert.equal(
    portalNavigationTarget("/v10/dashboard/?term=current#summary", true),
    "/v25/staff-dashboard?term=current#summary",
  );
  assert.equal(portalNavigationTarget("/v10/profile", true), "/v25/profile");
  assert.equal(
    portalNavigationTarget("/v21/student-attendance", true),
    "/v25/attendance",
  );
});
test("teacher navigation excludes admin settings while preserving shared staff pages", () => {
  assert.equal(portalNavigationTarget("/v17/assign-teachers", true), null);
  assert.equal(
    portalNavigationTarget("/v19/assessment-components/id/structures", true),
    null,
  );
  assert.equal(
    portalNavigationTarget("/v19/results-entry", true),
    "/v19/results-entry",
  );
  assert.equal(
    portalNavigationTarget("/v14/student-details?id=student", true),
    "/v14/student-details?id=student",
  );
});
test("admin destinations remain available", () => {
  assert.equal(portalHomePath(false), "/v10/dashboard");
  assert.equal(portalNavigationTarget("/v10/profile", false), "/v10/profile");
  assert.equal(
    portalNavigationTarget("/v19/assessment-components", false),
    "/v19/assessment-components",
  );
});
