import assert from "node:assert/strict";
import test from "node:test";
import {
  teacherResultEntryAssignments,
  teacherResultEntryContext,
} from "../lib/resultEntryAssignments.ts";

const assignment = (overrides = {}) => ({
  context_key: "context",
  class: { id: "class" },
  class_arm: { id: "arm-a" },
  session: { id: "current" },
  subjects: [{ id: "math", is_subject_teacher: true }],
  ...overrides,
});

test("entry hides class-teacher-only contexts and old teaching allocations", () => {
  const current = assignment();
  const entries = teacherResultEntryAssignments(
    [
      current,
      assignment({
        class_arm: { id: "arm-b" },
        is_class_teacher: true,
        subjects: [{ id: "english", is_subject_teacher: false }],
      }),
      assignment({ class: { id: "old-class" }, session: { id: "old" } }),
      assignment({ class: { id: "empty-class" }, subjects: [] }),
    ],
    "current",
  );
  assert.deepEqual(entries, [current]);
  assert.deepEqual(teacherResultEntryContext(entries, "class", "arm-b"), []);
});

test("each arm only exposes that arm's taught subjects", () => {
  const entries = teacherResultEntryAssignments(
    [
      assignment(),
      assignment({
        class_arm: { id: "arm-b" },
        subjects: [{ id: "english", is_subject_teacher: true }],
      }),
      assignment({
        class_arm: null,
        subjects: [{ id: "science", is_subject_teacher: true }],
      }),
    ],
    "current",
  );
  const ids = (arm) =>
    teacherResultEntryContext(entries, "class", arm).flatMap((entry) =>
      entry.subjects.map((subject) => subject.id),
    );
  assert.deepEqual(ids("arm-a"), ["math"]);
  assert.deepEqual(ids("arm-b"), ["english"]);
  assert.deepEqual(ids(""), ["science"]);
  assert.deepEqual(ids("unassigned-arm"), []);
});

test("a class teacher retains only their explicitly taught subjects for entry", () => {
  const entries = teacherResultEntryAssignments(
    [
      assignment({
        is_class_teacher: true,
        subjects: [
          { id: "math", is_subject_teacher: true },
          { id: "english", is_subject_teacher: false },
        ],
      }),
    ],
    "current",
  );
  assert.deepEqual(
    entries[0].subjects.map((subject) => subject.id),
    ["math"],
  );
  assert.deepEqual(teacherResultEntryAssignments([assignment()], ""), []);
});
