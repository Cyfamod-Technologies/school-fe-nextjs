import { API_ROUTES } from "@/lib/config";
import { apiFetch } from "@/lib/apiClient";

export interface ResultPageSettings {
  print_text_percent: number;
  print_spacing_percent: number;
  show_grade: boolean;
  show_position: boolean;
  show_class_average: boolean;
  show_lowest: boolean;
  show_highest: boolean;
  show_remarks: boolean;
  hide_student_identity: boolean;
  allow_shared_pin_access: boolean;
  require_pin_for_pdf_download: boolean;
  enable_session_result_print: boolean;
  collapse_session_ca: boolean;
  comment_mode: "manual" | "range";
  signatory_title: "principal" | "director";
}

const defaultSettings: ResultPageSettings = {
  print_text_percent: 100,
  print_spacing_percent: 100,
  show_grade: true,
  show_position: true,
  show_class_average: true,
  show_lowest: true,
  show_highest: true,
  show_remarks: true,
  hide_student_identity: false,
  allow_shared_pin_access: false,
  require_pin_for_pdf_download: true,
  enable_session_result_print: false,
  collapse_session_ca: false,
  comment_mode: "manual",
  signatory_title: "principal",
};

type ResultPageSettingsResponse =
  | ResultPageSettings
  | {
      data?: ResultPageSettings;
      [key: string]: unknown;
    };

const parseBoolean = (value: unknown, fallback: boolean): boolean => {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    return value !== 0;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "yes", "on"].includes(normalized)) {
      return true;
    }
    if (["false", "0", "no", "off"].includes(normalized)) {
      return false;
    }
  }
  return fallback;
};

function normalizeSettings(payload: ResultPageSettingsResponse): ResultPageSettings {
  const raw =
    payload && typeof payload === "object" && "data" in payload
      ? (payload as { data?: ResultPageSettings }).data
      : (payload as ResultPageSettings);

  if (!raw || typeof raw !== "object") {
    return { ...defaultSettings };
  }

  const settings = raw as Partial<ResultPageSettings>;
  const commentMode =
    settings.comment_mode === "range" || settings.comment_mode === "manual"
      ? settings.comment_mode
      : defaultSettings.comment_mode;
  const signatoryTitle =
    settings.signatory_title === "director" ||
    settings.signatory_title === "principal"
      ? settings.signatory_title
      : defaultSettings.signatory_title;

  return {
    show_grade: parseBoolean(settings.show_grade, defaultSettings.show_grade),
    show_position: parseBoolean(
      settings.show_position,
      defaultSettings.show_position,
    ),
    show_class_average: parseBoolean(
      settings.show_class_average,
      defaultSettings.show_class_average,
    ),
    show_lowest: parseBoolean(
      settings.show_lowest,
      defaultSettings.show_lowest,
    ),
    show_highest: parseBoolean(
      settings.show_highest,
      defaultSettings.show_highest,
    ),
    show_remarks: parseBoolean(
      settings.show_remarks,
      defaultSettings.show_remarks,
    ),
    hide_student_identity: parseBoolean(
      settings.hide_student_identity,
      defaultSettings.hide_student_identity,
    ),
    allow_shared_pin_access: parseBoolean(
      settings.allow_shared_pin_access,
      defaultSettings.allow_shared_pin_access,
    ),
    require_pin_for_pdf_download: parseBoolean(
      settings.require_pin_for_pdf_download,
      defaultSettings.require_pin_for_pdf_download,
    ),
    enable_session_result_print: parseBoolean(
      settings.enable_session_result_print,
      defaultSettings.enable_session_result_print,
    ),
    collapse_session_ca: parseBoolean(
      settings.collapse_session_ca,
      defaultSettings.collapse_session_ca,
    ),
    print_text_percent: Number(settings.print_text_percent ?? 100),
    print_spacing_percent: Number(settings.print_spacing_percent ?? 100),
    comment_mode: commentMode,
    signatory_title: signatoryTitle,
  };
}

export async function fetchResultPageSettings(): Promise<ResultPageSettings> {
  const payload = await apiFetch<ResultPageSettingsResponse>(
    API_ROUTES.resultPageSettings,
  );
  return normalizeSettings(payload);
}

export async function updateResultPageSettings(
  payload: Partial<ResultPageSettings>,
): Promise<ResultPageSettings> {
  const response = await apiFetch<ResultPageSettingsResponse>(
    API_ROUTES.resultPageSettings,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
  return normalizeSettings(response);
}
