import { raviApisClient } from '@/common/apis/client';
import { useMutation } from '@tanstack/react-query';

export interface Params {
  feedback_id: string;
  report_text: string;
}

export interface ReportResult {
  status: 'rejected' | 'ticketed';
  ticket_id: string | null;
  message: string;
  duplicate?: boolean;
}

// POST /ravi/v1/feedbacks/report — the server checks the claim against the review text,
// rejects an invalid report or opens a support ticket for a valid one.
export const reportFeedback = async ({ feedback_id, report_text }: Params): Promise<ReportResult> => {
  const { data } = await raviApisClient.post(
    `/ravi/v1/feedbacks/report`,
    { feedback_id, report_text },
    { withCredentials: true, timeout: 20000 },
  );
  return data?.data;
};

export const useReportFeedback = () => {
  return useMutation(reportFeedback);
};
