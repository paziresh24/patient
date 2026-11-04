# مرخصی: parity با nelson (VacationPage + Vacation*/BookConflict/Notify/DeleteConfirm/JalaliCalendar + i18n/vacation)

Audit مستقل؛ وضعیت: DONE / PARTIAL(قبل از اصلاح، الان DONE) / N/A

| آیتم nelson | وضعیت | فایل ما |
|---|---|---|
| لیست مراکز: فیلتر type_id=1 یا (3 و id=5532)، name/title | DONE | apis/vacation.ts getUserCenters |
| انتخاب مرکز (instruction + لیست) / سلکتور مرکز انتخاب‌شده | DONE | components/centerPicker.tsx, index.tsx |
| deep link center_id + حافظهٔ آخرین مرکز | DONE | utils.ts readCenterIdFromLocation, index.tsx |
| بدون مرکز: «هیچ مرکزی یافت نشد…» ؛ loading | DONE | index.tsx |
| مرکز بدون دسترسی (نه type 1/5532): لیست خالی، ثبت→Notify | DONE | index.tsx canManage |
| GET /doctor/vacation/{id}?from&to ماهانه، مرتب نزولی | DONE | apis/vacation.ts useVacations |
| GET holidays-next-year (همه فرمت‌های پاسخ) | DONE | apis getHolidays |
| فیلتر سال (1404-1406) و ماه + پیش‌فرض ماه جاری | DONE | PillPicker (bottom sheet) |
| دکمهٔ افزودن تعطیلی؛ عنوان لیست | DONE | index.tsx |
| کارت: تمام روز / ساعت تا ساعت / بازه با «تا»، مدت زمان (گرد نرم) | DONE | components/vacationList.tsx, utils.ts |
| دکمه ویرایش / حذف؛ حالت خالی | DONE | vacationList.tsx |
| فرم: تقویم شمسی، ناوبری ماه، جمعه/تعطیلی قرمز، امروز، minDate، هاور بازه | DONE | jalaliCalendar.tsx |
| دکمهٔ «امروز» زیر تقویم | PARTIAL -> DONE | jalaliCalendar.tsx showTodayButton |
| عنوان تعطیلی رسمی روز انتخاب‌شده | PARTIAL -> DONE | vacationModals.tsx holidayTitle |
| راهنمای انتخاب یک‌روز/چندروز، «تاریخ شروع…»، «تاریخ انتخاب شده» | DONE | vacationModals.tsx hint |
| چک‌باکس تمام روز → 00:00/23:59 ؛ از/تا ساعت (چرخ) ؛ اعتبارسنجی ساعت پایان | DONE | vacationModals.tsx |
| اسکرول خودکار به بخش زمان | DONE | timeSectionRef |
| ویرایش: POST/PUT {from,to,old_from,old_to} | DONE | index.tsx |
| BOOK_CONFLICT (پاسخ یا خطا): انتخاب جابجایی/حذف، تعداد، متن مفرد/جمع، پیامک | DONE | ConflictSheet |
| جابجایی: تقویم + ساعت، POST books/move {confirmed}، سپس ثبت تعطیلی | DONE | ConflictBody, handleMoveBooks |
| حذف نوبت‌ها: POST books/delete، سپس ثبت | DONE | handleDeleteBooks |
| تأیید حذف تعطیلی + DELETE + toast | DONE | DeleteConfirmDialog |
| NotifyModal: متن‌ها، موبایل ۰۹xxxxxxxxx، پیام‌های خطا، POST Notify (fromTime/toTime خالی در تمام‌روز) | DONE | NotifySheet, apis notifyVacation |
| toastهای موفقیت/خطا | DONE | index.tsx |
| splunk analytics، تم/زبان، SPA routing، locale | N/A | nelson-only |
