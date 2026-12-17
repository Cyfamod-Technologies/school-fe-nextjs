"use client";

import { HomeLink } from "@/components/layout/HomeLink";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { listAllSubjects, type Subject } from "@/lib/subjects";
import { listClasses, type SchoolClass } from "@/lib/classes";
import { listClassArms, type ClassArm } from "@/lib/classArms";
import {
  listClassArmSections,
  type ClassArmSection,
} from "@/lib/classArmSections";
import {
  createSubjectAssignment,
  deleteSubjectAssignment,
  listSubjectAssignments,
  getSubjectAssignmentGroup,
  syncSubjectAssignmentGroup,
  type SubjectAssignment,
  type SubjectAssignmentListResponse,
} from "@/lib/subjectAssignments";

interface AssignmentForm {
  subjectIds: string[];
  school_class_id: string;
  class_arm_id: string;
  class_section_id: string;
}

const initialForm: AssignmentForm = {
  subjectIds: [],
  school_class_id: "",
  class_arm_id: "",
  class_section_id: "",
};

interface AssignmentFilters {
  session_id: string;
  search: string;
  school_class_id: string;
  class_arm_id: string;
  class_section_id: string;
}

const initialFilters: AssignmentFilters = {
  session_id: "",
  search: "",
  school_class_id: "",
  class_arm_id: "",
  class_section_id: "",
};

type ArmsCache = Record<string, ClassArm[]>;
type SectionsCache = Record<string, ClassArmSection[]>;
type FeedbackKind = "success" | "danger" | "warning";

interface FormFeedbackState {
  type: FeedbackKind;
  message: string;
}

export default function AssignSubjectsPage() {
  const { schoolContext } = useAuth();
  const currentSessionId = schoolContext.current_session_id
    ? String(schoolContext.current_session_id)
    : "";
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [armsCache, setArmsCache] = useState<ArmsCache>({});
  const [sectionsCache, setSectionsCache] = useState<SectionsCache>({});

  const [form, setForm] = useState<AssignmentForm>(initialForm);
  const [filters, setFilters] = useState<AssignmentFilters>(initialFilters);

  const [loadingEdit, setLoadingEdit] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const perPage = 10;

  const [listData, setListData] = useState<SubjectAssignmentListResponse | null>(null);
  const [assignments, setAssignments] = useState<SubjectAssignment[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [formFeedback, setFormFeedback] = useState<FormFeedbackState | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sharing, setSharing] = useState<"copy" | "csv" | null>(null);
  const [shareFeedback, setShareFeedback] = useState<FormFeedbackState | null>(null);
  const [copyText, setCopyText] = useState("");

  const subjectOptions = useMemo(
    () =>
      subjects.map((subject) => ({
        value: `${subject.id}`,
        label: subject.code
          ? `${subject.name} (${subject.code})`
          : subject.name,
      })),
    [subjects],
  );

  const subjectLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    subjectOptions.forEach((option) => {
      map.set(option.value, option.label);
    });
    return map;
  }, [subjectOptions]);

  const selectedSubjectSet = useMemo(
    () => new Set(form.subjectIds),
    [form.subjectIds],
  );

  const handleSubjectToggle = useCallback(
    (subjectId: string, checked: boolean) => {
      setForm((prev) => {
        const nextIds = new Set(prev.subjectIds);
        if (checked) {
          nextIds.add(subjectId);
        } else {
          nextIds.delete(subjectId);
        }

        return {
          ...prev,
          subjectIds: Array.from(nextIds),
        };
      });
    },
    [],
  );

  const classOptions = useMemo(
    () =>
      classes.map((schoolClass) => ({
        value: `${schoolClass.id}`,
        label: schoolClass.name,
      })),
    [classes],
  );

  const ensureArmsLoaded = useCallback(
    async (classId: string | number) => {
      const key = `${classId}`;
      if (!key || armsCache[key]) {
        return;
      }
      try {
        const data = await listClassArms(classId);
        setArmsCache((prev) => ({
          ...prev,
          [key]: data,
        }));
      } catch (error) {
        console.error("Unable to load class arms", error);
      }
    },
    [armsCache],
  );

  const ensureSectionsLoaded = useCallback(
    async (classId: string | number, armId: string | number) => {
      if (!classId || !armId) {
        return;
      }
      const key = `${classId}:${armId}`;
      if (sectionsCache[key]) {
        return;
      }
      try {
        const data = await listClassArmSections(classId, armId);
        setSectionsCache((prev) => ({
          ...prev,
          [key]: data,
        }));
      } catch (error) {
        console.error("Unable to load class sections", error);
      }
    },
    [sectionsCache],
  );

  const armsForClass = useMemo(() => {
    if (!form.school_class_id) {
      return [];
    }
    return armsCache[form.school_class_id] ?? [];
  }, [armsCache, form.school_class_id]);

  const sectionsForSelection = useMemo(() => {
    if (!form.school_class_id || !form.class_arm_id) {
      return [];
    }
    const key = `${form.school_class_id}:${form.class_arm_id}`;
    return sectionsCache[key] ?? [];
  }, [sectionsCache, form.school_class_id, form.class_arm_id]);

  const filterArms = useMemo(() => {
    if (!filters.school_class_id) {
      return [];
    }
    return armsCache[filters.school_class_id] ?? [];
  }, [armsCache, filters.school_class_id]);

  const filterSections = useMemo(() => {
    if (!filters.school_class_id || !filters.class_arm_id) {
      return [];
    }
    const key = `${filters.school_class_id}:${filters.class_arm_id}`;
    return sectionsCache[key] ?? [];
  }, [sectionsCache, filters.school_class_id, filters.class_arm_id]);

  useEffect(() => {
    listAllSubjects()
      .then(setSubjects)
      .catch((err) => console.error("Unable to load subjects", err));
    listClasses()
      .then(setClasses)
      .catch((err) => console.error("Unable to load classes", err));
  }, []);

  useEffect(() => {
    if (!currentSessionId) return;
    setFilters((previous) =>
      previous.session_id === currentSessionId
        ? previous
        : { ...previous, session_id: currentSessionId },
    );
  }, [currentSessionId]);

  useEffect(() => {
    if (form.school_class_id) {
      ensureArmsLoaded(form.school_class_id).catch((err) =>
        console.error(err),
      );
    }
  }, [form.school_class_id, ensureArmsLoaded]);

  useEffect(() => {
    if (form.school_class_id && form.class_arm_id) {
      ensureSectionsLoaded(form.school_class_id, form.class_arm_id).catch(
        (err) => console.error(err),
      );
    }
  }, [form.school_class_id, form.class_arm_id, ensureSectionsLoaded]);

  useEffect(() => {
    if (filters.school_class_id) {
      ensureArmsLoaded(filters.school_class_id).catch((err) =>
        console.error(err),
      );
    }
  }, [filters.school_class_id, ensureArmsLoaded]);

  useEffect(() => {
    if (filters.school_class_id && filters.class_arm_id) {
      ensureSectionsLoaded(filters.school_class_id, filters.class_arm_id).catch(
        (err) => console.error(err),
      );
    }
  }, [filters.school_class_id, filters.class_arm_id, ensureSectionsLoaded]);

  const fetchAssignments = useCallback(async () => {
    setLoadingList(true);
    try {
      const response = await listSubjectAssignments({
        session_id: currentSessionId || undefined,
        page,
        per_page: perPage,
        search: filters.search || undefined,
        school_class_id: filters.school_class_id || undefined,
        class_arm_id: filters.class_arm_id || undefined,
        class_section_id: filters.class_section_id || undefined,
      });
      setListData(response);
      setAssignments(response.data ?? []);
      setListError(null);
    } catch (err) {
      console.error("Unable to load subject assignments", err);
      setListError(
        err instanceof Error ? err.message : "Unable to load assignments.",
      );
      setListData(null);
      setAssignments([]);
    } finally {
      setLoadingList(false);
    }
  }, [currentSessionId, filters, page, perPage]);

  useEffect(() => {
    fetchAssignments().catch((err) => console.error(err));
  }, [fetchAssignments]);

  const handleFormSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormFeedback(null);
    if (loadingEdit || submitting) return;

    if (!form.school_class_id) {
      setFormFeedback({
        type: "danger",
        message: "Class is required.",
      });
      return;
    }

    if (!currentSessionId) {
      setFormFeedback({
        type: "danger",
        message: "Set the school's current session before assigning subjects.",
      });
      return;
    }

    if (!editingId && !form.subjectIds.length) {
      setFormFeedback({
        type: "warning",
        message: "Select at least one subject to assign.",
      });
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await syncSubjectAssignmentGroup(editingId, {
          session_id: currentSessionId,
          subject_ids: form.subjectIds,
        });
        setFormFeedback({
          type: "success",
          message: "Class subject assignments updated successfully.",
        });
        setEditingId(null);
        setForm({
          ...initialForm,
          subjectIds: [],
        });
        if (page === 1) await fetchAssignments();
        else setPage(1);
        return;
      }

      const response = await createSubjectAssignment({
        session_id: currentSessionId,
        subject_ids: form.subjectIds,
        school_class_id: form.school_class_id,
        class_arm_id: form.class_arm_id || null,
        class_section_id: form.class_section_id || null,
      });

      const createdCount =
        typeof response.created_count === "number"
          ? response.created_count
          : Array.isArray(response.data)
            ? response.data.length
            : response.data
              ? 1
              : 0;
      const skippedIds = response.skipped_subject_ids ?? [];
      const skippedCount =
        typeof response.skipped_count === "number"
          ? response.skipped_count
          : skippedIds.length;

      if (createdCount) {
        setEditingId(null);
        setForm({
          ...initialForm,
          subjectIds: [],
        });
        setPage(1);
        await fetchAssignments();
      }

      if (createdCount && skippedCount) {
        const skippedLabels = skippedIds
          .map((id) => subjectLabelMap.get(id) ?? "Selected subject")
          .join(", ");
        setFormFeedback({
          type: "warning",
          message: `Assigned ${createdCount} subject${
            createdCount === 1 ? "" : "s"
          }. Skipped ${skippedCount} already assigned subject${
            skippedCount === 1 ? "" : "s"
          }${skippedLabels ? `: ${skippedLabels}` : ""}.`,
        });
      } else if (createdCount) {
        setFormFeedback({
          type: "success",
          message:
            createdCount === 1
              ? "Subject assigned successfully."
              : `Assigned ${createdCount} subjects successfully.`,
        });
      }
    } catch (err) {
      console.error("Unable to save assignment", err);
      setFormFeedback({
        type: "danger",
        message: err instanceof Error ? err.message : "Unable to save assignment.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = async (assignment: SubjectAssignment) => {
    if (String(assignment.session_id) !== currentSessionId) {
      setFormFeedback({
        type: "warning",
        message: "Historical subject assignments are read-only.",
      });
      return;
    }
    if (loadingEdit || submitting) return;
    setLoadingEdit(true);
    setEditingId(String(assignment.id));
    setFormFeedback(null);
    const classId = String(assignment.school_class_id);
    const armId = assignment.class_arm_id ? String(assignment.class_arm_id) : "";
    setForm({...initialForm, school_class_id: classId, class_arm_id: armId});
    try {
      const group = await getSubjectAssignmentGroup(String(assignment.id));
      await ensureArmsLoaded(classId);
      if (armId) await ensureSectionsLoaded(classId, armId);
      setForm({
        subjectIds: Array.from(new Set(group.map((item) => String(item.subject_id)))),
        school_class_id: classId,
        class_arm_id: armId,
        class_section_id: assignment.class_section_id ? String(assignment.class_section_id) : "",
      });
    } catch (error) {
      setEditingId(null);
      setForm(initialForm);
      setFormFeedback({type: "danger", message: error instanceof Error ? error.message : "Unable to load assigned subjects."});
    } finally {
      setLoadingEdit(false);
    }
  };

  const handleDelete = async (assignment: SubjectAssignment) => {
    if (String(assignment.session_id) !== currentSessionId) {
      setFormFeedback({
        type: "warning",
        message: "Historical subject assignments are read-only.",
      });
      return;
    }
    if (
      !window.confirm(
        `Remove subject assignment for "${assignment.subject?.name ?? "Subject"}"?`,
      )
    ) {
      return;
    }
    try {
      await deleteSubjectAssignment(assignment.id);
      if (assignments.length === 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      }
      await fetchAssignments();
    } catch (err) {
      console.error("Unable to delete assignment", err);
      alert(
        err instanceof Error ? err.message : "Unable to delete assignment.",
      );
    }
  };

  const handleShareSubjects = async (format: "copy" | "csv") => {
    if (!filters.school_class_id || !currentSessionId || sharing) return;

    setSharing(format);
    setShareFeedback(null);
    setCopyText("");
    try {
      const allAssignments: SubjectAssignment[] = [];
      let nextPage = 1;
      let lastPage = 1;
      do {
        const response = await listSubjectAssignments({
          session_id: currentSessionId,
          school_class_id: filters.school_class_id,
          class_arm_id: filters.class_arm_id || undefined,
          page: nextPage,
          per_page: 200,
        });
        allAssignments.push(...response.data);
        lastPage = response.last_page || 1;
        nextPage += 1;
      } while (nextPage <= lastPage);

      if (!allAssignments.length) {
        setShareFeedback({ type: "warning", message: "No subjects are assigned to this class selection." });
        return;
      }

      const rows = [
        ["Subject", "Subject Code", "Session", "Class", "Arm"],
        ...allAssignments.map((assignment) => [
          assignment.subject?.name ?? "",
          assignment.subject?.code ?? "",
          assignment.session?.name ?? schoolContext.current_session?.name ?? "",
          assignment.school_class?.name ?? classOptions.find((option) => option.value === filters.school_class_id)?.label ?? "",
          assignment.class_arm?.name ?? "All arms",
        ]),
      ];

      if (format === "copy") {
        const text = rows.map((row) => row.map((cell) => cell.replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
        try {
          await navigator.clipboard.writeText(text);
          setShareFeedback({ type: "success", message: `Copied ${allAssignments.length} subject assignments.` });
        } catch {
          setCopyText(text);
          setShareFeedback({ type: "warning", message: "Automatic copying is unavailable. Select and copy the list below." });
        }
      } else {
        const csv = rows.map((row) => row.map((cell) => {
          // Keep spreadsheet applications from interpreting names or codes as formulas.
          const safeCell = /^[\s]*[=+@-]/.test(cell) ? `'${cell}` : cell;
          return `"${safeCell.replace(/"/g, '\"\"')}"`;
        }).join(",")).join("\r\n");
        const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }));
        const link = document.createElement("a");
        const className = classOptions.find((option) => option.value === filters.school_class_id)?.label ?? "class";
        link.href = url;
        link.download = `assigned-subjects-${className.replace(/[^a-z0-9_-]+/gi, "-")}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setShareFeedback({ type: "success", message: `Exported ${allAssignments.length} subject assignments.` });
      }
    } catch (error) {
      setShareFeedback({ type: "danger", message: error instanceof Error ? error.message : "Unable to load assigned subjects. Please try again." });
    } finally {
      setSharing(null);
    }
  };

  const totalPages = listData?.last_page ?? 1;

  return (
    <>
      <div className="breadcrumbs-area">
        <h3>Subject Assignments</h3>
        <ul>
          <li>
            <HomeLink />
          </li>
          <li>Assign Subjects to Classes</li>
        </ul>
      </div>

      <div className="row">
        <div className="col-lg-5">
          <div className="card height-auto">
            <div className="card-body">
              <div className="heading-layout1">
                <div className="item-title">
                  <h3>{editingId ? "Edit Class Subjects" : "Assign Subject"}</h3>
                </div>
              </div>

              {formFeedback ? (
                <div className={`alert alert-${formFeedback.type}`} role="alert">
                  {formFeedback.message}
                </div>
              ) : null}

              <form onSubmit={handleFormSubmit}>
                {loadingEdit && <p role="status">Loading all assigned subjects…</p>}
                <fieldset className="border-0 p-0 m-0 w-100" disabled={loadingEdit || submitting}>
                <div className="row">
                  <div className="col-12 form-group">
                    <label>Session *</label>
                    <input
                      className="form-control"
                      value={schoolContext.current_session?.name ?? "Not set"}
                      readOnly
                    />
                    <small className="form-text text-muted">
                      New assignments are locked to the school&apos;s current session.
                    </small>
                  </div>
                  <div className="col-12 form-group">
                    <label>Subjects *</label>
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <small className="text-muted">
                          {form.subjectIds.length} selected
                        </small>
                        <div className="d-flex align-items-center">
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 mr-3"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                subjectIds: subjectOptions.map((option) => option.value),
                              }))
                            }
                          >
                            Select all
                          </button>
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                subjectIds: [],
                              }))
                            }
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                    {subjectOptions.length ? (
                      <div className="border rounded p-2 subject-checkbox-list">
                        {subjectOptions.map((option) => (
                          <div className="form-check" key={option.value}>
                            <input
                              className="form-check-input"
                              type="checkbox"
                              id={`form-subject-${option.value}`}
                              checked={selectedSubjectSet.has(option.value)}
                              onChange={(event) =>
                                handleSubjectToggle(option.value, event.target.checked)
                              }
                            />
                            <label
                              className="form-check-label"
                              htmlFor={`form-subject-${option.value}`}
                            >
                              {option.label}
                            </label>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-muted mb-0">No subjects available.</p>
                    )}
                    <small className="form-text text-muted">
                      {editingId
                        ? "Assigned subjects are preselected. Tick to add, untick to remove, then save once. Clearing all subjects removes every assignment for this class/arm."
                        : "Tick one or more subjects to assign to the selected class or class arm."}
                    </small>
                  </div>
                  <div className="col-12 form-group">
                    <label htmlFor="form-class">Class *</label>
                    <select
                      id="form-class"
                      disabled={!!editingId}
                      className="form-control"
                      value={form.school_class_id}
                      onChange={(event) => {
                        const value = event.target.value;
                        setForm((prev) => ({
                          ...prev,
                          school_class_id: value,
                          class_arm_id: "",
                          class_section_id: "",
                        }));
                      }}
                      required
                    >
                      <option value="">Select class</option>
                      {classOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-12 form-group">
                    <label htmlFor="form-arm">Class Arm</label>
                    <select
                      id="form-arm"
                      className="form-control"
                      value={form.class_arm_id}
                      onChange={(event) => {
                        const value = event.target.value;
                        setForm((prev) => ({
                          ...prev,
                          class_arm_id: value,
                          class_section_id: "",
                        }));
                      }}
                      disabled={!!editingId || !form.school_class_id}
                    >
                      <option value="">Select class arm (optional)</option>
                      {armsForClass.map((arm) => (
                        <option key={arm.id} value={arm.id}>
                          {arm.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {/*
                    Class section selection hidden per request
                    <div className="col-12 form-group">
                      <label htmlFor="form-section">Class Section</label>
                      <select
                        id="form-section"
                        className="form-control"
                        value={form.class_section_id}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            class_section_id: event.target.value,
                          }))
                        }
                        disabled={!form.class_arm_id || sectionsForSelection.length === 0}
                      >
                        <option value="">All sections</option>
                        {sectionsForSelection.map((section) => (
                          <option key={section.id} value={section.id}>
                            {section.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  */}
                  <div className="col-12 form-group d-flex justify-content-between">
                    <button
                      type="submit"
                      className="btn-fill-lg btn-gradient-yellow btn-hover-bluedark"
                      disabled={submitting}
                    >
                      {submitting
                        ? "Saving…"
                        : editingId
                        ? "Save Subject Changes"
                        : "Assign Subject"}
                    </button>
                    <button
                      type="button"
                      className="btn-fill-lg bg-blue-dark btn-hover-yellow"
                      onClick={() => {
                        setEditingId(null);
                        setForm({
                          ...initialForm,
                          subjectIds: [],
                        });
                        setFormFeedback(null);
                      }}
                    >
                      Reset
                    </button>
                  </div>
                </div>
                </fieldset>
              </form>
            </div>
          </div>
        </div>

        <div className="col-lg-7">
          <div className="card height-auto">
            <div className="card-body">
              <div className="heading-layout1">
                <div className="item-title">
                  <h3>Assignments</h3>
                </div>
              </div>

              <div className="row gutters-8 align-items-end mb-3">
                <div className="col-md-3 col-12 form-group">
                  <label htmlFor="filter-session">Session</label>
                  <input
                    id="filter-session"
                    className="form-control"
                    value={schoolContext.current_session?.name ?? "Not set"}
                    readOnly
                  />
                  <small className="form-text text-muted">
                    The assignment list is locked to the current session.
                  </small>
                </div>
                <div className="col-md-4 col-12 form-group">
                  <label htmlFor="filter-search">Search</label>
                  <input
                    id="filter-search"
                    type="text"
                    className="form-control"
                    placeholder="Subject or class"
                    value={filters.search}
                    onChange={(event) =>
                      setFilters((prev) => ({
                        ...prev,
                        search: event.target.value,
                      }))
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        setPage(1);
                        fetchAssignments().catch(() => undefined);
                      }
                    }}
                  />
                </div>
                <div className="col-md-3 col-12 form-group">
                  <label htmlFor="filter-class">Class</label>
                  <select
                    id="filter-class"
                    className="form-control"
                    value={filters.school_class_id}
                    onChange={(event) => {
                      const value = event.target.value;
                      setFilters((prev) => ({
                        ...prev,
                        school_class_id: value,
                        class_arm_id: "",
                        class_section_id: "",
                      }));
                      setPage(1);
                    }}
                  >
                    <option value="">All classes</option>
                    {classOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-3 col-12 form-group">
                  <label htmlFor="filter-arm">Class Arm</label>
                  <select
                    id="filter-arm"
                    className="form-control"
                    value={filters.class_arm_id}
                    onChange={(event) => {
                      const value = event.target.value;
                      setFilters((prev) => ({
                        ...prev,
                        class_arm_id: value,
                        class_section_id: "",
                      }));
                      setPage(1);
                    }}
                    disabled={!filters.school_class_id || filterArms.length === 0}
                  >
                    <option value="">None</option>
                    {filterArms.map((arm) => (
                      <option key={arm.id} value={arm.id}>
                        {arm.name}
                      </option>
                    ))}
                  </select>
                </div>
                {/*
                  Class section filter hidden per request
                  <div className="col-md-2 col-12 form-group">
                    <label htmlFor="filter-section">Section</label>
                    <select
                      id="filter-section"
                      className="form-control"
                      value={filters.class_section_id}
                      onChange={(event) => {
                        setFilters((prev) => ({
                          ...prev,
                          class_section_id: event.target.value,
                        }));
                        setPage(1);
                      }}
                      disabled={!filters.class_arm_id || filterSections.length === 0}
                    >
                      <option value="">All</option>
                      {filterSections.map((section) => (
                        <option key={section.id} value={section.id}>
                          {section.name}
                        </option>
                      ))}
                    </select>
                  </div>
                */}
                <div className="col-12 d-flex justify-content-end mt-2">
                  <button
                    className="btn btn-outline-secondary mr-2"
                    type="button"
                    onClick={() => {
                      setFilters({ ...initialFilters, session_id: currentSessionId });
                      setPage(1);
                      fetchAssignments().catch(() => undefined);
                    }}
                  >
                    Reset Filters
                  </button>
                  <button
                    className="btn btn-gradient-yellow"
                    type="button"
                    onClick={() => {
                      setPage(1);
                      fetchAssignments().catch(() => undefined);
                    }}
                  >
                    Apply
                  </button>
                </div>
              </div>

              <div className="mb-3">
                <div className="d-flex flex-wrap mb-2">
                  <button
                    type="button"
                    className="btn btn-outline-primary mr-2 mb-2"
                    disabled={!filters.school_class_id || !currentSessionId || sharing !== null}
                    onClick={() => handleShareSubjects("copy")}
                  >
                    {sharing === "copy" ? "Copying…" : "Copy Subjects"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary mb-2"
                    disabled={!filters.school_class_id || !currentSessionId || sharing !== null}
                    onClick={() => handleShareSubjects("csv")}
                  >
                    {sharing === "csv" ? "Exporting…" : "Export CSV"}
                  </button>
                </div>
                <small className="text-muted">
                  Select a class above to copy or export all its subject assignments for the current session.
                  {" "}The class arm filter applies; text search and pagination do not limit the output.
                </small>
                {shareFeedback ? (
                  <div className={`alert alert-${shareFeedback.type} mt-2`} role="status">
                    {shareFeedback.message}
                  </div>
                ) : null}
                {copyText ? (
                  <div className="form-group mt-2">
                    <label htmlFor="assigned-subjects-copy">Assigned subjects — select and copy</label>
                    <textarea
                      id="assigned-subjects-copy"
                      className="form-control"
                      rows={8}
                      value={copyText}
                      readOnly
                      onFocus={(event) => event.target.select()}
                    />
                  </div>
                ) : null}
              </div>

              {listError ? (
                <div className="alert alert-danger" role="alert">
                  {listError}
                </div>
              ) : null}

              <div className="table-responsive">
                <table className="table display text-nowrap">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Session</th>
                      <th>Class</th>
                      <th>Arm</th>
                      {/* <th>Section</th> */}
                      <th>Updated</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {loadingList ? (
                      <tr>
                        <td colSpan={6} className="text-center">
                          Loading assignments…
                        </td>
                      </tr>
                    ) : assignments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center">
                          No assignments found.
                        </td>
                      </tr>
                    ) : (
                      assignments.map((assignment) => (
                        <tr key={assignment.id}>
                          <td>
                            {assignment.subject?.name ?? "N/A"}
                            {assignment.subject?.code
                              ? ` (${assignment.subject.code})`
                              : ""}
                          </td>
                          <td>{assignment.session?.name ?? "N/A"}</td>
                          <td>{assignment.school_class?.name ?? "N/A"}</td>
                          <td>{assignment.class_arm?.name ?? "N/A"}</td>
                          {/* <td>{assignment.class_section?.name ?? "All"}</td> */}
                          <td>
                            {assignment.updated_at
                              ? new Date(assignment.updated_at).toLocaleString()
                              : "—"}
                          </td>
                          <td>
                            <div className="d-flex gap-2">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary mr-2"
                                disabled={loadingEdit || submitting || String(assignment.session_id) !== currentSessionId}
                                onClick={() => handleEdit(assignment)}
                                title={String(assignment.session_id) !== currentSessionId ? "Historical assignments are read-only" : "Edit all subjects for this class/arm"}
                              >
                                Edit Subjects
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() => handleDelete(assignment)}
                                disabled={String(assignment.session_id) !== currentSessionId}
                                title={String(assignment.session_id) !== currentSessionId ? "Historical assignments are read-only" : "Delete assignment"}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="d-flex justify-content-between align-items-center mt-3 flex-wrap">
                <div className="text-muted mb-2">
                  {listData && listData.total
                    ? `Showing ${listData.from ?? 0}-${listData.to ?? 0} of ${listData.total} assignments`
                    : ""}
                </div>
                <nav className="mb-2">
                  <ul className="pagination pagination-sm mb-0">
                    <li className={`page-item ${page <= 1 ? "disabled" : ""}`}>
                      <button
                        type="button"
                        className="page-link"
                        onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                        disabled={page <= 1}
                      >
                        «
                      </button>
                    </li>
                    {Array.from({ length: totalPages }).map((_, index) => {
                      const pageNumber = index + 1;
                      return (
                        <li
                          key={pageNumber}
                          className={`page-item ${pageNumber === page ? "active" : ""}`}
                        >
                          <button
                            type="button"
                            className="page-link"
                            onClick={() => setPage(pageNumber)}
                          >
                            {pageNumber}
                          </button>
                        </li>
                      );
                    })}
                    <li
                      className={`page-item ${page >= totalPages ? "disabled" : ""}`}
                    >
                      <button
                        type="button"
                        className="page-link"
                        onClick={() =>
                          setPage((prev) => Math.min(totalPages, prev + 1))
                        }
                        disabled={page >= totalPages}
                      >
                        »
                      </button>
                    </li>
                  </ul>
                </nav>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
