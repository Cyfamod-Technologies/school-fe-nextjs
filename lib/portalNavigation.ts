export const portalHomePath = (isTeacher: boolean): string =>
  isTeacher ? "/v25/staff-dashboard" : "/v10/dashboard";

/** Known staff equivalents; configuration pages have no teacher counterpart. */
export function portalNavigationTarget(
  href: string,
  isTeacher: boolean,
): string | null {
  if (!isTeacher) return href;
  const [, rawPath = href, suffix = ""] = href.match(/^([^?#]*)(.*)$/) ?? [];
  const path = rawPath.replace(/\/$/, "");
  const equivalents: Record<string, string> = {
    "/v10/dashboard": "/v25/staff-dashboard",
    "/v10/profile": "/v25/profile",
    "/v10/edit-admin-profile": "/v25/profile",
    "/v21/student-attendance": "/v25/attendance",
  };
  if (equivalents[path]) return equivalents[path] + suffix;
  const configurationRoutes = [
    "/v10/edit-school-profile",
    "/v17/assign-teachers",
    "/v17/assign-subjects",
    "/v18/assign-class-teachers",
    "/v19/assessment-components",
    "/v19/assessment-structures",
    "/v19/grade-scales",
  ];
  if (
    configurationRoutes.some(
      (route) => path === route || path.startsWith(`${route}/`),
    )
  )
    return null;
  return href;
}
