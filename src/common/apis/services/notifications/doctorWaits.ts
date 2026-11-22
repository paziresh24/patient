import axios from 'axios';
import { notificationsApiBase, sessionRequest } from './inbox';

/** A patient waiting for a doctor with no online booking; the notifications service tells them once it opens. */
export type DoctorWait = { slug: string; doctor_name: string; created_at: string; expires_at: string };

export const doctorWaitsQueryKey = ['doctor-waits'] as const;

export async function listDoctorWaits(): Promise<DoctorWait[]> {
  const { data } = await axios.get<{ waits: DoctorWait[] }>(`${notificationsApiBase()}/me/doctor-waits`, sessionRequest());
  return data.waits ?? [];
}

export async function addDoctorWait(slug: string, doctorName: string): Promise<DoctorWait> {
  const { data } = await axios.post<DoctorWait>(
    `${notificationsApiBase()}/me/doctor-waits`,
    { slug, doctor_name: doctorName },
    sessionRequest(),
  );
  return data;
}

export async function cancelDoctorWait(slug: string): Promise<void> {
  await axios.delete(`${notificationsApiBase()}/me/doctor-waits/${encodeURIComponent(slug)}`, sessionRequest());
}
