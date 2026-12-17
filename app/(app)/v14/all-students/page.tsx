"use client";

import { HomeLink } from "@/components/layout/HomeLink";
import Link from "next/link";
import Image, { type ImageLoader } from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { PermissionGate } from "@/components/PermissionGate";
import { PERMISSIONS } from "@/lib/permissionKeys";
import { listSessions, type Session } from "@/lib/sessions";
import { listTermsBySession, type Term } from "@/lib/terms";
import { listClasses, type SchoolClass } from "@/lib/classes";
import {
  listClassArms,
  type ClassArm,
} from "@/lib/classArms";
import {
  listClassArmSections,
  type ClassArmSection,
} from "@/lib/classArmSections";
import {
  listStudents,
  deleteStudent,
  deleteDependentRecords,
  regenerateAdmissionNumbers,
  type StudentListResponse,
  type StudentSummary,
} from "@/lib/students";
import { resolveBackendUrl } from "@/lib/config";
import { isAdminUser, isTeacherUser } from "@/lib/roleChecks";
import {
  fetchTeacherDashboard,
  type TeacherDashboardResponse,
} from "@/lib/staff";

const passthroughLoader: ImageLoader = ({ src }) => src;

interface FilterState {
  search: string;
  current_session_id: string;
  term_id: string;
  school_class_id: string;
  class_arm_id: string;
  class_section_id: string;
}

const initialFilters: FilterState = {
  search: "",
  current_session_id: "",
  term_id: "",
  school_class_id: "",
  class_arm_id: "",
  class_section_id: "",
};

export default function AllStudentsPage() {
  const { user, schoolContext } = useAuth();
  const searchParams = useSearchParams();

  const isTeacher = isTeacherUser(user);
  const isAdmin = isAdminUser(user);

  const perPageOptions = [10, 25, 50, 100];
  const initialPage = (() => {
    const parsed = Number(searchParams.get("page"));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  })();
  const initialPerPage = (() => {
    const parsed = Number(searchParams.get("per_page"));
    return perPageOptions.includes(parsed) ? parsed : 10;
  })();
  const initialSortBy = searchParams.get("sortBy") || "last_name";
  const initialSortDirection =
    searchParams.get("sortDirection") === "desc" ? "desc" : "asc";

  const [filters, setFilters] = useState<FilterState>(() => ({
    ...initialFilters,
    search: searchParams.get("search") ?? "",
    current_session_id: searchParams.get("current_session_id") ?? "",
    term_id: searchParams.get("term_id") ?? "",
    school_class_id: searchParams.get("school_class_id") ?? "",
    class_arm_id: searchParams.get("class_arm_id") ?? "",
    class_section_id: searchParams.get("class_section_id") ?? "",
  }));
  const [sortBy, setSortBy] = useState<string>(initialSortBy);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">(initialSortDirection);
  const [page, setPage] = useState(initialPage);
  const [perPage, setPerPage] = useState(initialPerPage);

  const [sessions, setSessions] = useState<Session[]>([]);
  const [termsCache, setTermsCache] = useState<Record<string, Term[]>>({});
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [classArms, setClassArms] = useState<ClassArm[]>([]);
  const [classSections, setClassSections] = useState<ClassArmSection[]>([]);
  void classSections;

  const [data, setData] = useState<StudentListResponse | null>(null);
  const [students, setStudents] = useState<StudentSummary[]>([]);
  const [teacherDashboard, setTeacherDashboard] =
    useState<TeacherDashboardResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bulkFeedback, setBulkFeedback] = useState<{
    type: "success" | "info" | "warning" | "danger";
    message: string;
  } | null>(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState<Record<string, boolean>>({});
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [regeneratingAdmissionNumbers, setRegeneratingAdmissionNumbers] = useState(false);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    try {
      const response = await listStudents({
        page,
        per_page: perPage,
        sortBy,
        sortDirection,
        search: filters.search || undefined,
        current_session_id: filters.current_session_id || undefined,
        current_term_id: filters.term_id || undefined,
        school_class_id: filters.school_class_id || undefined,
        class_arm_id: filters.class_arm_id || undefined,
      });
      setData(response);
      setStudents(Array.isArray(response.data) ? response.data : []);
      setError(null);
    } catch (err) {
      console.error("Unable to load students", err);
      setError(
        err instanceof Error ? err.message : "Unable to load students.",
      );
      setStudents([]);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [filters, page, perPage, sortBy, sortDirection]);

  const terms = useMemo(() => {
    if (!filters.current_session_id) return [];
    return termsCache[filters.current_session_id] ?? [];
  }, [filters.current_session_id, termsCache]);

  const assessmentSheetHref = useMemo(() => {
    const params = new URLSearchParams();
    if (filters.current_session_id) params.set("session_id", filters.current_session_id);
    if (filters.term_id) params.set("term_id", filters.term_id);
    if (filters.school_class_id) params.set("class_id", filters.school_class_id);
    if (filters.class_arm_id) params.set("arm_id", filters.class_arm_id);
    const query = params.toString();
    return query ? `/v14/assessment-sheet?${query}` : "/v14/assessment-sheet";
  }, [filters.current_session_id, filters.term_id, filters.school_class_id, filters.class_arm_id]);

  const broadsheetHref = useMemo(() => {
    const params = new URLSearchParams();
    if (filters.current_session_id) params.set("session_id", filters.current_session_id);
    if (filters.term_id) params.set("term_id", filters.term_id);
    if (filters.school_class_id) params.set("school_class_id", filters.school_class_id);
    if (filters.class_arm_id) params.set("class_arm_id", filters.class_arm_id);
    const query = params.toString();
    return query ? `/v14/broadsheet?${query}` : "/v14/broadsheet";
  }, [filters.current_session_id, filters.term_id, filters.school_class_id, filters.class_arm_id]);

  useEffect(() => {
    if (!filters.current_session_id || termsCache[filters.current_session_id]) return;
    listTermsBySession(filters.current_session_id)
      .then((loaded) =>
        setTermsCache((prev) => ({ ...prev, [filters.current_session_id]: loaded }))
      )
      .catch((err) => console.error("Unable to load terms", err));
  }, [filters.current_session_id, termsCache]);

  useEffect(() => {
    listSessions()
      .then(setSessions)
      .catch((err) => console.error("Unable to load sessions", err));
    listClasses()
      .then(setClasses)
      .catch((err) => console.error("Unable to load classes", err));
  }, []);

  useEffect(() => {
    if (!isTeacher) {
      setTeacherDashboard(null);
      return;
    }

    let active = true;

    fetchTeacherDashboard()
      .then((dashboard) => {
        if (active) {
          setTeacherDashboard(dashboard);
        }
      })
      .catch((err) => {
        console.error("Unable to load teacher assignments", err);
        if (active) {
          setTeacherDashboard(null);
        }
      });

    return () => {
      active = false;
    };
  }, [isTeacher]);

  useEffect(() => {
    const currentSessionId = schoolContext.current_session_id
      ? String(schoolContext.current_session_id)
      : "";
    const currentTermId = schoolContext.current_term_id
      ? String(schoolContext.current_term_id)
      : "";

    setFilters((prev) => {
      if (
        prev.current_session_id === currentSessionId &&
        prev.term_id === currentTermId
      ) {
        return prev;
      }

      return {
        ...prev,
        current_session_id: currentSessionId,
        term_id: currentTermId,
      };
    });
    setPage(1);
  }, [schoolContext.current_session_id, schoolContext.current_term_id]);

  useEffect(() => {
    if (!filters.school_class_id) {
      setClassArms([]);
      setClassSections([]);
      setFilters((prev) => ({
        ...prev,
        class_arm_id: "",
        class_section_id: "",
      }));
      return;
    }

    listClassArms(filters.school_class_id)
      .then((arms) => {
        setClassArms(arms);
        if (!arms.find((arm) => `${arm.id}` === filters.class_arm_id)) {
          setFilters((prev) => ({
            ...prev,
            class_arm_id: "",
            class_section_id: "",
          }));
          setClassSections([]);
        }
      })
      .catch((err) =>
        console.error("Unable to load class arms for filter", err),
      );
  }, [filters.school_class_id, filters.class_arm_id, filters.class_section_id]);

  useEffect(() => {
    if (!filters.school_class_id || !filters.class_arm_id) {
      setClassSections([]);
      setFilters((prev) => ({
        ...prev,
        class_section_id: "",
      }));
      return;
    }

    listClassArmSections(filters.school_class_id, filters.class_arm_id)
      .then((sections) => {
        setClassSections(sections);
        if (!sections.find((section) => `${section.id}` === filters.class_section_id)) {
          setFilters((prev) => ({
            ...prev,
            class_section_id: "",
          }));
        }
      })
      .catch((err) =>
        console.error("Unable to load class sections for filter", err),
      );
  }, [filters.school_class_id, filters.class_arm_id, filters.class_section_id]);

  useEffect(() => {
    fetchStudents().catch((err) =>
      console.error("Unable to fetch students", err),
    );
  }, [fetchStudents]);

  const toggleSort = (column: string) => {
    setPage(1);
    if (sortBy === column) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortDirection("asc");
    }
  };

  const summary = useMemo(() => {
    if (!data) {
      return "";
    }
    const from = data.from ?? 0;
    const to = data.to ?? 0;
    const total = data.total ?? 0;
    if (total === 0) {
      return "";
    }
    return `Showing ${from}-${to} of ${total} students`;
  }, [data]);

  const selectedStudentCount = useMemo(() => {
    return Object.values(selectedStudentIds).filter(Boolean).length;
  }, [selectedStudentIds]);

  const selectedStudentIdList = useMemo(() => {
    return Object.keys(selectedStudentIds).filter(
      (studentId) => selectedStudentIds[studentId],
    );
  }, [selectedStudentIds]);

  const selectedVisibleCount = useMemo(() => {
    if (!students.length) {
      return 0;
    }
    return students.reduce(
      (count, student) =>
        count + (selectedStudentIds[String(student.id)] ? 1 : 0),
      0,
    );
  }, [students, selectedStudentIds]);

  const allStudentsSelected = useMemo(() => {
    return students.length > 0 && selectedVisibleCount === students.length;
  }, [selectedVisibleCount, students.length]);

  const totalPages = data?.last_page ?? 1;

  const buildStudentLink = useCallback(
    (basePath: string, studentId: number | string) => {
      const params = new URLSearchParams();
      params.set("id", String(studentId));
      const trimmedSearch = filters.search.trim();
      if (trimmedSearch) {
        params.set("search", trimmedSearch);
      }
      if (filters.current_session_id) {
        params.set("current_session_id", filters.current_session_id);
      }
      if (filters.school_class_id) {
        params.set("school_class_id", filters.school_class_id);
      }
      if (filters.class_arm_id) {
        params.set("class_arm_id", filters.class_arm_id);
      }
      params.set("page", String(page));
      params.set("per_page", String(perPage));
      if (sortBy) {
        params.set("sortBy", sortBy);
      }
      params.set("sortDirection", sortDirection);
      return `${basePath}?${params.toString()}`;
    },
    [filters, page, perPage, sortBy, sortDirection],
  );

  const renderSortIndicator = (column: string) => {
    if (sortBy !== column) {
      return null;
    }
    return sortDirection === "asc" ? " ▲" : " ▼";
  };

  const canViewStudentRecord = useCallback(
    (student: StudentSummary) => {
      if (!isTeacher) {
        return true;
      }
      if (!teacherDashboard) {
        return false;
      }

      const classId = String(
        student.school_class_id ?? student.school_class?.id ?? "",
      );
      if (!classId) {
        return false;
      }

      const studentArmId = String(
        student.class_arm_id ?? student.class_arm?.id ?? "",
      );
      const studentSectionId = String(
        student.class_section_id ?? student.class_section?.id ?? "",
      );

      return teacherDashboard.assignments.some((assignment) => {
        if (!assignment.is_class_teacher) {
          return false;
        }
        if (String(assignment.class?.id ?? "") !== classId) {
          return false;
        }

        const assignmentArmId = assignment.class_arm?.id
          ? String(assignment.class_arm.id)
          : "";
        const assignmentSectionId = assignment.class_section?.id
          ? String(assignment.class_section.id)
          : "";

        if (assignmentArmId && assignmentArmId !== studentArmId) {
          return false;
        }
        if (assignmentSectionId && assignmentSectionId !== studentSectionId) {
          return false;
        }

        return true;
      });
    },
    [isTeacher, teacherDashboard],
  );

  const handleToggleStudent = useCallback(
    (studentId: string | number) => () => {
      const key = String(studentId);
      setSelectedStudentIds((prev) => {
        const next = { ...prev };
        if (next[key]) {
          delete next[key];
        } else {
          next[key] = true;
        }
        return next;
      });
    },
    [],
  );

  const handleToggleAllStudents = useCallback(() => {
    setSelectedStudentIds((prev) => {
      if (!students.length) {
        return {};
      }
      if (allStudentsSelected) {
        const next = { ...prev };
        students.forEach((student) => {
          delete next[String(student.id)];
        });
        return next;
      }
      const next: Record<string, boolean> = { ...prev };
      students.forEach((student) => {
        next[String(student.id)] = true;
      });
      return next;
    });
  }, [allStudentsSelected, students]);

  const handleDeleteSelected = useCallback(async () => {
    if (!selectedStudentIdList.length || deletingSelected) {
      return;
    }
    const count = selectedStudentIdList.length;
    const confirmMessage = `Delete ${count} student${count === 1 ? "" : "s"} and all related records? This action cannot be undone.`;
    if (!window.confirm(confirmMessage)) {
      return;
    }
    setBulkFeedback(null);
    setDeletingSelected(true);
    try {
      const results = await Promise.allSettled(
        selectedStudentIdList.map(async (studentId) => {
          await deleteDependentRecords(studentId);
          await deleteStudent(studentId);
        }),
      );
      const succeededIds = selectedStudentIdList.filter(
        (_studentId, index) => results[index]?.status === "fulfilled",
      );
      const failedIds = selectedStudentIdList.filter(
        (_studentId, index) => results[index]?.status === "rejected",
      );

      setSelectedStudentIds((prev) => {
        if (!failedIds.length) {
          return {};
        }
        const next = { ...prev };
        succeededIds.forEach((studentId) => {
          delete next[String(studentId)];
        });
        return next;
      });

      if (succeededIds.length && succeededIds.length === students.length && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      } else if (succeededIds.length) {
        await fetchStudents();
      }

      if (failedIds.length) {
        setBulkFeedback({
          type: "danger",
          message: `${failedIds.length} of ${results.length} deletions failed. ${succeededIds.length} student${succeededIds.length === 1 ? "" : "s"} removed.`,
        });
      } else {
        setBulkFeedback({
          type: "success",
          message: `Deleted ${succeededIds.length} student${succeededIds.length === 1 ? "" : "s"} successfully.`,
        });
      }
    } catch (err) {
      console.error("Unable to delete selected students", err);
      setBulkFeedback({
        type: "danger",
        message:
          err instanceof Error
            ? err.message
            : "Unable to delete selected students.",
      });
    } finally {
      setDeletingSelected(false);
    }
  }, [deletingSelected, fetchStudents, page, selectedStudentIdList, students.length]);

  const handleRegenerateAdmissionNumbers = useCallback(async () => {
    if (
      !selectedStudentIdList.length ||
      regeneratingAdmissionNumbers ||
      deletingSelected
    ) {
      return;
    }

    const count = selectedStudentIdList.length;
    const confirmed = window.confirm(
      `Regenerate the admission number for ${count} selected student${count === 1 ? "" : "s"}? Their previous admission number${count === 1 ? "" : "s"} will no longer work for student login.`,
    );
    if (!confirmed) return;

    setBulkFeedback(null);
    setRegeneratingAdmissionNumbers(true);
    try {
      const response = await regenerateAdmissionNumbers(selectedStudentIdList);
      setSelectedStudentIds({});
      await fetchStudents();
      setBulkFeedback({
        type: "success",
        message: response.message,
      });
    } catch (err) {
      console.error("Unable to regenerate admission numbers", err);
      setBulkFeedback({
        type: "danger",
        message:
          err instanceof Error
            ? err.message
            : "Unable to regenerate admission numbers.",
      });
    } finally {
      setRegeneratingAdmissionNumbers(false);
    }
  }, [
    deletingSelected,
    fetchStudents,
    regeneratingAdmissionNumbers,
    selectedStudentIdList,
  ]);

  return (
    <>
      <div className="breadcrumbs-area">
        <h3>Student Management</h3>
        <ul>
          <li>
            <HomeLink />
          </li>
          <li>All Students</li>
        </ul>
      </div>

      {error ? (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      ) : null}
      {bulkFeedback ? (
        <div className={`alert alert-${bulkFeedback.type}`} role="alert">
          {bulkFeedback.message}
        </div>
      ) : null}

      <div className="card height-auto">
        <div className="card-body">
          <div className="heading-layout1">
            <div className="item-title">
              <h3>All Students</h3>
            </div>
            <div className="dropdown">
              <a
                className="dropdown-toggle"
                href="#"
                role="button"
                data-toggle="dropdown"
                aria-expanded="false"
              >
                ...
              </a>
              <div className="dropdown-menu dropdown-menu-right">
                <button className="dropdown-item" type="button">
                  <i className="fas fa-times text-orange-red" />
                  Close
                </button>
                <button
                  className="dropdown-item"
                  type="button"
                  onClick={() => fetchStudents().catch(() => undefined)}
                >
                  <i className="fas fa-redo-alt text-orange-peel" />
                  Refresh
                </button>
              </div>
            </div>
          </div>

          <div className="row mb-3">
            <div className="col-lg-3 col-12 form-group">
              <label htmlFor="student-search">Search</label>
              <input
                id="student-search"
                type="text"
                className="form-control"
                placeholder="Search students..."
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
                    fetchStudents().catch(() => undefined);
                  }
                }}
              />
            </div>
            <div className="col-lg-2 col-12 form-group">
              <label htmlFor="filter-session">Session</label>
              <select
                id="filter-session"
                className="form-control"
                value={filters.current_session_id}
                onChange={(event) => {
                  setPage(1);
                  setFilters((prev) => ({
                    ...prev,
                    current_session_id: event.target.value,
                    term_id: "",
                  }));
                }}
                disabled
              >
                <option value="">Current session not configured</option>
                {sessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-lg-2 col-12 form-group">
              <label htmlFor="filter-term">Term</label>
              <select
                id="filter-term"
                className="form-control"
                value={filters.term_id}
                onChange={(event) => {
                  setPage(1);
                  setFilters((prev) => ({ ...prev, term_id: event.target.value }));
                }}
                disabled
              >
                <option value="">Current term not configured</option>
                {terms.map((term) => (
                  <option key={term.id} value={term.id}>
                    {term.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-lg-2 col-12 form-group">
              <label htmlFor="filter-class">Class</label>
              <select
                id="filter-class"
                className="form-control"
                value={filters.school_class_id}
                onChange={(event) => {
                  setPage(1);
                  setFilters((prev) => ({
                    ...prev,
                    school_class_id: event.target.value,
                    class_arm_id: "",
                    class_section_id: "",
                  }));
                }}
              >
                <option value="">All Classes</option>
                {classes.map((_class) => (
                  <option key={_class.id} value={_class.id}>
                    {_class.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-lg-2 col-12 form-group">
              <label htmlFor="filter-class-arm">Class Arm</label>
              <select
                id="filter-class-arm"
                className="form-control"
                value={filters.class_arm_id}
                onChange={(event) => {
                  setPage(1);
                  setFilters((prev) => ({
                    ...prev,
                    class_arm_id: event.target.value,
                    class_section_id: "",
                  }));
                }}
                disabled={!filters.school_class_id || classArms.length === 0}
              >
                <option value="">None</option>
                {classArms.map((arm) => (
                  <option key={arm.id} value={arm.id}>
                    {arm.name}
                  </option>
                ))}
              </select>
            </div>
            {/* Class section filter removed */}
            <div className="col-lg-1 col-12 d-flex align-items-end">
              <button
                type="button"
                className="btn btn-outline-secondary w-100"
                onClick={() => {
                  setPage(1);
                  setFilters({
                    ...initialFilters,
                    current_session_id: schoolContext.current_session_id
                      ? String(schoolContext.current_session_id)
                      : "",
                    term_id: schoolContext.current_term_id
                      ? String(schoolContext.current_term_id)
                      : "",
                  });
                  setClassArms([]);
                  setClassSections([]);
                }}
              >
                Reset
              </button>
            </div>
          </div>

          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <div className="d-flex flex-wrap align-items-center">
                {!isTeacher ? (
                  <PermissionGate permission={PERMISSIONS.STUDENTS_CREATE}>
                    <Link
                      href="/v14/add-student"
                      className="btn-fill-lg btn-gradient-yellow btn-hover-bluedark mr-2"
                    >
                      Add Student
                    </Link>
                  </PermissionGate>
                ) : null}
                {!isTeacher ? (
                  <Link
                    href={assessmentSheetHref}
                    className="btn-fill-lg btn-gradient-yellow btn-hover-bluedark mr-2"
                  >
                    Assessment Sheet
                  </Link>
                ) : null}
                {!isTeacher ? (
                  <Link
                    href={broadsheetHref}
                    className="btn-fill-lg btn-gradient-yellow btn-hover-bluedark mr-2"
                  >
                    {`Broadsheet${data?.total ? ` (${data.total})` : ""}`}
                  </Link>
                ) : null}
                {isAdmin ? (
                  <PermissionGate permission={PERMISSIONS.STUDENTS_UPDATE}>
                    <button
                      type="button"
                      className="btn btn-primary btn-lg mr-2"
                      onClick={handleRegenerateAdmissionNumbers}
                      disabled={
                        regeneratingAdmissionNumbers ||
                        deletingSelected ||
                        !selectedStudentCount
                      }
                    >
                      {regeneratingAdmissionNumbers
                        ? "Regenerating…"
                        : `Regenerate Adm No${selectedStudentCount ? ` (${selectedStudentCount})` : ""}`}
                    </button>
                  </PermissionGate>
                ) : null}
                {!isTeacher ? (
                  <PermissionGate permission={PERMISSIONS.STUDENTS_DELETE}>
                    <button
                      type="button"
                      className="btn btn-danger btn-lg"
                      onClick={handleDeleteSelected}
                      disabled={
                        deletingSelected ||
                        regeneratingAdmissionNumbers ||
                        !selectedStudentCount
                      }
                    >
                      {deletingSelected
                        ? "Deleting…"
                        : `Delete Selected${selectedStudentCount ? ` (${selectedStudentCount})` : ""}`}
                    </button>
                  </PermissionGate>
                ) : null}
              </div>
            </div>
            <div className="d-flex align-items-center">
              <span className="mr-2">Rows per page:</span>
              <select
                className="form-control"
                value={perPage}
                onChange={(event) => {
                  setPerPage(Number(event.target.value));
                  setPage(1);
                }}
              >
                {perPageOptions.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="table-responsive">
            <table className="table display text-nowrap">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      checked={allStudentsSelected}
                      onChange={handleToggleAllStudents}
                      disabled={!students.length}
                      aria-label="Select all students"
                    />
                  </th>
                  <th onClick={() => toggleSort("admission_no")} className="sortable">
                    Admission No{renderSortIndicator("admission_no")}
                  </th>
                  <th />
                  <th onClick={() => toggleSort("last_name")} className="sortable">
                    Name{renderSortIndicator("last_name")}
                  </th>
                  <th onClick={() => toggleSort("school_class_id")} className="sortable">
                    Class{renderSortIndicator("school_class_id")}
                  </th>
                  <th>Parent</th>
                  <th>Session</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} className="text-center">
                      Loading students…
                    </td>
                  </tr>
                ) : students.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center">
                      No students found.
                    </td>
                  </tr>
                ) : (
                  students.map((student) => {
                    const fullName = [student.first_name, student.middle_name, student.last_name]
                      .filter(Boolean)
                      .join(" ");
                    const className = student.school_class?.name ?? "N/A";
                    const armName =
                      student.class_arm?.name ??
                      student.school_class?.class_arm?.name ??
                      "";
                    const parentName = student.parent
                      ? `${student.parent.first_name ?? ""} ${student.parent.last_name ?? ""}`.trim() ||
                        student.parent.phone ||
                        "N/A"
                      : "N/A";
                    const sessionName = student.session?.name ?? "N/A";
                    const photoSrc = student.photo_url
                      ? resolveBackendUrl(student.photo_url)
                      : "/assets/img/figure/student.png";
                    const showViewAction = canViewStudentRecord(student);
                    return (
                      <tr key={student.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={Boolean(selectedStudentIds[String(student.id)])}
                            onChange={handleToggleStudent(student.id)}
                            aria-label={`Select ${fullName || "student"}`}
                          />
                        </td>
                        <td>{student.admission_no ?? "N/A"}</td>
                        <td>
                          <Image
                            src={photoSrc}
                            alt={fullName || "Student photo"}
                            width={40}
                            height={40}
                            loader={passthroughLoader}
                            unoptimized
                            style={{
                              borderRadius: "50%",
                              objectFit: "cover",
                            }}
                          />
                        </td>
                        <td>{fullName || "N/A"}</td>
                        <td>
                          {className}
                          {armName ? ` - ${armName}` : ""}
                        </td>
                        <td>{parentName}</td>
                        <td>{sessionName}</td>
                        <td className="text-capitalize">
                          {student.status ?? "Active"}
                        </td>
                        <td>
                          <div className="d-flex gap-2">
                            {showViewAction ? (
                              <Link
                                href={buildStudentLink(
                                  "/v14/student-details",
                                  student.id,
                                )}
                                className="btn btn-sm btn-outline-primary mr-1"
                              >
                                View
                              </Link>
                            ) : null}
                            {!isTeacher ? (
                              <PermissionGate permission={PERMISSIONS.STUDENTS_UPDATE}>
                                <Link
                                  href={buildStudentLink(
                                    "/v14/edit-student",
                                    student.id,
                                  )}
                                  className="btn btn-sm btn-outline-secondary"
                                >
                                  Edit
                                </Link>
                              </PermissionGate>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="students-pagination-row d-flex flex-column flex-md-row align-items-start align-items-md-center mt-3">
            <div>{summary}</div>
            <div className="students-pagination-nav">
              <nav aria-label="Students pagination">
                <ul className="pagination mb-0 students-pagination">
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
                    className={`page-item ${
                      page >= totalPages ? "disabled" : ""
                    }`}
                  >
                    <button
                      type="button"
                      className="page-link"
                      onClick={() =>
                        setPage((prev) =>
                          Math.min(totalPages, prev + 1),
                        )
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
      <style jsx>{`
        .students-pagination-row {
          gap: 0.75rem;
        }

        .students-pagination {
          flex-wrap: wrap;
        }

        .students-pagination-nav {
          width: 100%;
        }

        @media (min-width: 768px) {
          .students-pagination-row {
            justify-content: space-between;
          }

          .students-pagination-nav {
            width: auto;
          }
        }
      `}</style>
    </>
  );
}
