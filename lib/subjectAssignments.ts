import { API_ROUTES } from "@/lib/config";
import { apiFetch } from "@/lib/apiClient";
import type { Subject } from "@/lib/subjects";
import type { SchoolClass } from "@/lib/classes";
import type { ClassArm } from "@/lib/classArms";
import type { ClassArmSection } from "@/lib/classArmSections";
import type { Session } from "@/lib/sessions";

export interface SubjectAssignment {
  id: string;
  subject_id: string;
  session_id: string;
  school_class_id: string;
  class_arm_id?: string | null;
  class_section_id?: string | null;
  created_at?: string;
  updated_at?: string;
  subject?: Subject | null;
  session?: Session | null;
  school_class?: SchoolClass | null;
  class_arm?: ClassArm | null;
  class_section?: ClassArmSection | null;
  [key: string]: unknown;
}

export interface SubjectAssignmentListResponse {
  data: SubjectAssignment[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from?: number;
  to?: number;
  [key: string]: unknown;
}

export interface SubjectAssignmentCreateResponse {
  message: string;
  data: SubjectAssignment | SubjectAssignment[];
  created_count?: number;
  skipped_count?: number;
  skipped_subject_ids?: string[];
}

export interface SubjectAssignmentFilters {
  page?: number;
  per_page?: number;
  search?: string;
  school_class_id?: string;
  class_arm_id?: string;
  class_section_id?: string;
  session_id?: string;
}

function buildQuery(
  params: Record<string, string | number | undefined>,
): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.append(key, String(value));
    }
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

export async function listSubjectAssignments(
  filters: SubjectAssignmentFilters = {},
): Promise<SubjectAssignmentListResponse> {
  const query = buildQuery({
    page: filters.page,
    per_page: filters.per_page,
    search: filters.search,
    session_id: filters.session_id,
    school_class_id: filters.school_class_id,
    class_arm_id: filters.class_arm_id,
  });

  const payload = await apiFetch<SubjectAssignmentListResponse>(
    `${API_ROUTES.subjectAssignments}${query}`,
  );

  if (!Array.isArray(payload.data)) {
    return {
      ...payload,
      data: [],
    };
  }

  return payload;
}

export async function createSubjectAssignment(payload: {
  subject_id?: string | number;
  subject_ids?: Array<string | number>;
  school_class_id: string | number;
  session_id?: string | number;
  class_arm_id?: string | number | null;
  class_section_id?: string | number | null;
}): Promise<SubjectAssignmentCreateResponse> {
  const sanitizedPayload = { ...payload };
  delete sanitizedPayload.class_section_id;
  return apiFetch<SubjectAssignmentCreateResponse>(
    API_ROUTES.subjectAssignments,
    {
      method: "POST",
      body: JSON.stringify(sanitizedPayload),
    },
  );
}

export async function updateSubjectAssignment(
  assignmentId: number | string,
  payload: {
    subject_id: string | number;
    school_class_id: string | number;
    class_arm_id?: string | number | null;
    class_section_id?: string | number | null;
  },
): Promise<SubjectAssignment> {
  const sanitizedPayload = { ...payload };
  delete sanitizedPayload.class_section_id;
  return apiFetch<SubjectAssignment>(
    `${API_ROUTES.subjectAssignments}/${assignmentId}`,
    {
      method: "PUT",
      body: JSON.stringify(sanitizedPayload),
    },
  );
}

export async function deleteSubjectAssignment(
  assignmentId: number | string,
): Promise<void> {
  await apiFetch(`${API_ROUTES.subjectAssignments}/${assignmentId}`, {
    method: "DELETE",
  });
}

export async function getSubjectAssignmentGroup(
  assignmentId: string,
): Promise<SubjectAssignment[]> {
  const response = await apiFetch<{ data: SubjectAssignment[] }>(
    `${API_ROUTES.subjectAssignments}/${assignmentId}/group`,
  );
  return response.data;
}

export async function syncSubjectAssignmentGroup(
  assignmentId: string,
  payload: { session_id: string; subject_ids: string[] },
): Promise<void> {
  await apiFetch(`${API_ROUTES.subjectAssignments}/${assignmentId}/group`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
