/**
 * DoctorProfileContext – برای کاربرانی که حداقل یک تیکت اساینشون شده:
 * - پرچم hasAssigneeTicket برای نمایش مودال/دکمه فراخوانی از پذیرش۲۴
 * - fetchDoctorProfile برای استفاده در صفحه پروفایل من
 */

import { createContext, useContext, useState, useCallback } from "react";
import { fetchDoctorProfile as fetchDoctorProfileApi } from "../api/doctorProfile";

const DoctorProfileContext = createContext(null);

export function useDoctorProfile() {
  return useContext(DoctorProfileContext);
}

export function DoctorProfileProvider({ children }) {
  const [hasAssigneeTicket, setHasAssigneeTicket] = useState(false);

  const fetchDoctorProfile = useCallback(async () => {
    return fetchDoctorProfileApi(null);
  }, []);

  const value = {
    hasAssigneeTicket,
    setHasAssigneeTicket,
    fetchDoctorProfile,
  };

  return (
    <DoctorProfileContext.Provider value={value}>
      {children}
    </DoctorProfileContext.Provider>
  );
}
