import { raviApisClient } from '@/common/apis/client';

export type AttachmentKind = 'image' | 'pdf' | 'audio' | 'file';

export interface AnswerQualityMonth {
  month: string;
  n_books: number;
  n_books_with_unanswered: number;
  n_unanswered: number;
  total_queries: number;
  answered_queries: number;
  answered_rate: number | null;
  queries_answered_rate: number | null;
}

export interface ExcerptItem {
  role: 'patient' | 'doctor';
  text: string;
  at: string | null;
  highlight?: boolean;
  attachment?: AttachmentKind;
}

export interface AnswerQualityInsight {
  id: number;
  patient_message: string;
  doctor_response: string | null;
  category: string | null;
  missed_topic: string | null;
  at: string | null;
  excerpt?: ExcerptItem[] | null;
  last_message_at?: string | null;
  visit?: { visit_at: string | null; patient: string | null } | null;
}

export interface AnswerQualityData {
  doctor_slug: string;
  current_month: AnswerQualityMonth | null;
  history: AnswerQualityMonth[];
  insight: AnswerQualityInsight | null;
}

export class AnswerQualityError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

const toError = (error: any) => {
  const status = error?.response?.status ?? 0;
  const payload = error?.response?.data ?? {};
  const code =
    (typeof payload?.error === 'object' && payload.error?.code) || (typeof payload?.code === 'string' && payload.code) || `HTTP_${status}`;
  return new AnswerQualityError(status, code);
};

/** The backend checks the ravi-docside-pasokhgoei flag for this doctor; anything but `true` hides the box. */
export const fetchAnswerQualityAvailable = async (): Promise<boolean> => {
  try {
    const { data } = await raviApisClient.get('/ravi/v1/doctors/me/answer-quality/available', {
      headers: { 'Cache-Control': 'no-store' },
    });
    return data === true;
  } catch {
    return false;
  }
};

export const fetchAnswerQuality = async (): Promise<AnswerQualityData> => {
  try {
    const { data } = await raviApisClient.get('/ravi/v1/doctors/me/answer-quality');
    return data?.data;
  } catch (error) {
    throw toError(error);
  }
};

/** insightId null = the doctor's overall feedback on this month's report. */
export const sendAnswerQualityFeedback = async (insightId: number | null, isAgreed: boolean) => {
  try {
    await raviApisClient.post(
      '/ravi/v1/doctors/me/answer-quality/feedback',
      insightId == null ? { is_agreed: isAgreed } : { insight_id: insightId, is_agreed: isAgreed },
    );
  } catch (error) {
    throw toError(error);
  }
};
