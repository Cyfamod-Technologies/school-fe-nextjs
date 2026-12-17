import type { TeacherAssignmentSummary } from "./staff";

/** Result Entry lists teaching allocations, excluding class-teacher view access. */
export function teacherResultEntryAssignments(
  assignments: TeacherAssignmentSummary[],
  sessionId: string,
): TeacherAssignmentSummary[] {
  if (!sessionId) return [];
  return assignments.flatMap((assignment) => {
    if (String(assignment.session?.id ?? "") !== sessionId) return [];
    const subjects = assignment.subjects.filter(
      (subject) => subject.is_subject_teacher ?? !assignment.is_class_teacher,
    );
    return subjects.length ? [{ ...assignment, subjects }] : [];
  });
}

export function teacherResultEntryContext(
  assignments: TeacherAssignmentSummary[],
  classId: string,
  armId: string,
  sectionId = "",
): TeacherAssignmentSummary[] {
  return assignments.filter(
    (assignment) =>
      String(assignment.class?.id ?? "") === classId &&
      String(assignment.class_arm?.id ?? "") === armId &&
      (!assignment.class_section?.id ||
        String(assignment.class_section.id) === sectionId),
  );
}
