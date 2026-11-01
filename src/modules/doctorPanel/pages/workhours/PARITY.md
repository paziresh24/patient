# ساعت کاری: parity with nelson WorkhourPage (independent audit)

Source: nelson-front `pages/WorkhourPage.tsx`, `utils/workhourHelpers.ts`, `utils/workhourDateExceptions.ts`, `services/workhourExceptionApi.ts`, `components/workhour/*`, `locales/fa/workhour.json`, `features/workhour`, office-holidays section.
Status after this audit (A = fixed in this pass).

| nelson item | status | our file |
|---|---|---|
| Centers list: drprofile `/api/users/{id}/centers`, filter (5532 && type 3) or type 1 | DONE | apis/vacation.ts `getUserCenters` |
| No centers alert «هیچ مرکزی یافت نشد...» | DONE (A wording) | index.tsx |
| Center chooser first (instruction text + card per center) unless deep link | DONE (A, was auto-picking) | index.tsx, components/centerSelect `PanelCenterChooser` |
| Deep link `?center_id=` / `?centerId=` | DONE | jalali.ts `readCenterIdFromLocation`, index.tsx |
| «مرکز انتخاب شده» row + switch center | DONE | components/centerSelect |
| Visit duration title + ⓘ info dialog (title, body, «متوجه شدم») | DONE | index.tsx |
| Sample duration chips (GET `/v1/luthuli/sample-duration`, rounding to 5, fallback 10-30) | DONE | apis/workhours.ts, index.tsx |
| Custom duration (5..120 step 5) as wheel sheet with title «مدت ویزیت دلخواه», ✕/✓, shows «N دقیقه ▾», active styling | DONE (A, was a list select) | components/workhourDurationWheel.tsx |
| Duration source tracking sample vs custom | DONE | index.tsx |
| GET workhours `/doctor/center/workhours?center_id` (+ response shapes), duration rounding | DONE | apis/workhours.ts, useWorkhoursEditor.ts |
| Split weekly vs date-exception rows (`from_date`) | DONE | dateExceptions.ts |
| Load error toast «بارگذاری ساعت کاری با خطا مواجه شد.» | DONE (A, was inline text only) | index.tsx |
| Loading state (spinner / «در حال بارگذاری ساعت کاری...») | DONE (skeleton) | index.tsx |
| 7 day rows in order شنبه..جمعه, switch + name | DONE | components/daySection.tsx |
| Day starts off when no weekly slot and no exception | DONE | index.tsx |
| Switch on adds default slot (not for exception-only day); switch off removes slots | DONE | index.tsx, useWorkhoursEditor.ts |
| Switch off collapses a day that has date exceptions | DONE (A, was stuck open) | index.tsx `forcedOff` |
| Day state reset after successful save (reload) | DONE (A) | index.tsx |
| Day total badge «مجموع : N نوبت» (hidden when 0) | DONE | daySection.tsx |
| Date-exception calendar button per day (office only, flag ON), disabled/toast when no office service | DONE | daySection.tsx, index.tsx |
| Slot row: «از» wheel, «تا» wheel, remove | DONE | daySection.tsx, components/controls TimePill |
| Start options every `duration` min from 00:00, end options multiples after start up to 23:59 | DONE | helpers.ts |
| Value outside options snapped to nearest option and reported (nelson wheel effect) | DONE (A) | components/controls.tsx |
| Overlap highlight + «همپوشانی با بازهٔ دیگر...» | DONE | daySection.tsx, helpers.ts |
| «+ افزودن بازه» with default slot continuing after last end | DONE | helpers.ts `buildDefaultSlot` |
| «تکرار برای دیگر روزها» button (only with slots) | DONE | daySection.tsx |
| Copy sheet: title «کپی ساعت کاری X», description, select-all, per-day checkboxes, «اعمال» disabled until pick, replaces target days, success toast | DONE | components/copySheet.tsx, useWorkhoursEditor.ts |
| Date-exception list under slots (office): title «فقط استثنا ...», «ساعت کاری: a تا b», delete with spinner | DONE | daySection.tsx, dateExceptions.ts |
| Delete exception: webhook `/v1/n8n-nelson/webhook/workhour` {action:delete,center_id,workhour_id}; missing id toast; success/error dated toasts | DONE | apis/workhours.ts, index.tsx |
| Save: validation (missing times, invalid range) toast first error | DONE | useWorkhoursEditor.ts, helpers.ts |
| Duration-mismatch dialog (intro, day, current/suggested range, «ناسازگار», outcome «N نوبت ویزیت دیگر اضافه می‌شود», «ویرایش مدت زمان (N دقیقه)», «اعمال پیشنهاد», durationSet toast) | DONE | index.tsx, useWorkhoursEditor.ts |
| Long-hours (>=10h/day) dialog with online / office / generic message split at «؟», «ویرایش ساعت کاری», «ساعت کاری صحیح است، ذخیره شود» | DONE | index.tsx, helpers.ts |
| Compare webhook `CompareWorkhoure` then conflict dialog | DONE | apis/workhours.ts, useWorkhoursEditor.ts |
| Conflict dialog: message, date/count table with column headers, «نوبت‌ها حذف شود» (`DeleteBookOutOfWorkHoure`, then save), «بررسی می‌کنم» (save) | DONE (A table headers) | index.tsx |
| POST save `/doctor/center/workhours` {center_id,cost:0,duration,workHours}; server message toast; error toast; reload | DONE | apis/workhours.ts, useWorkhoursEditor.ts |
| Save button «ذخیره تغییرات» / «در حال ذخیره...» | DONE | index.tsx |
| Save button pulse/highlight when dirty | N/A: decorative animation of the bootstrap page | |
| Holidays section (office only): title, description, «مدیریت تعطیلی‌های مطب» | DONE (opens providers holidays page with center_id; no native holidays page exists in this panel) | index.tsx |
| Date-exception modal title «ساعت کاری برای تاریخ مشخص» + subtitle «روز X ...» | DONE | exceptionSheet.tsx |
| Calendar: month nav, range select (same day twice = one day), min today, marked days dots, weekday column focus/dim | DONE (A dimming) | components/calendar.tsx |
| Calendar: national holidays red (+ Fridays) from `/v1/luthuli/holidays-next-year` | DONE (A, was missing) | components/calendar.tsx, apis/vacation `useHolidays` |
| Calendar: holiday name shown for the selected day | DONE (A, was missing) | exceptionSheet.tsx |
| Calendar intro hint / active range hint / «تاریخ انتخاب‌شده» summary line as separate elements | DONE (A, was one merged line) | exceptionSheet.tsx |
| Calendar hover range preview | N/A: mouse-only, phone UI | |
| Time section after date pick: «بازه زمانی», from/to wheels, to reset to first valid end, auto scroll into view | DONE (A: always reset to first end option on a new date; auto scroll) | exceptionSheet.tsx, useExceptionFlow.ts |
| Service picker when >1 services («همهٔ خدمات» + per service); single service auto-selected; «ادامه» disabled until a service | DONE | exceptionSheet.tsx, useExceptionFlow.ts |
| «ادامه»: identical range -> info toast «نیازی به ثبت مجدد نیست»; no leftover -> execute; else questions | DONE | useExceptionFlow.ts |
| Questions: progress bar «سؤال i از n», question text with date and range, hero range, «در مطب هستم» / «در مطب نیستم (مرخصی)», date shown as YYYY/MM/DD | DONE (A date format) | exceptionSheet.tsx |
| Anti ghost-click answer lock (400 ms) | DONE (A) | useExceptionFlow.ts |
| Confirm step: «تأیید نهایی», intro, adds section (title single/range), vacations section, empty message, «بازگشت», «ثبت نهایی» | DONE | exceptionSheet.tsx |
| Execute: vacation per matching weekday date (POST vacation), BOOK_CONFLICT / 409 pause, then add webhook per service (`action:add`, desk label) | DONE | useExceptionFlow.ts, dateExceptions.ts |
| Vacation conflict dialog: manage/move/delete, move date calendar + time, move books then create vacation, delete books then create vacation, resume | DONE | exceptionSheet.tsx, useExceptionFlow.ts |
| «در حال ذخیره‌سازی» / «... لطفاً صبوری کنید» after 30 s | DONE (A) | exceptionSheet.tsx, useExceptionFlow.ts |
| Failure toast with dated message / vacation create error toast | DONE | useExceptionFlow.ts |
| Success summary «ساعات کاری ثبت شده» with registered text (day+date or range) + ranges, «متوجه شدم» | DONE (A wording) | exceptionSheet.tsx |
| After closing the summary: toast «ساعت کاری تاریخ X ثبت شد.» (range variant) and list reload | DONE (A, was generic toast at finish) | index.tsx, exceptionSheet.tsx |
| Close blocked while pending | DONE | exceptionSheet.tsx |
| GrowthBook `workhour-office-date-exception` flag | DONE: treated ON (office centers) | index.tsx |
| Splunk analytics, language switch, dark theme, workhour debug logging | N/A: nelson-only | |

Known deviations kept on purpose: time pickers are the app's two-wheel hour/minute sheet (not nelson's single list wheel); dialogs use the app's ConfirmDialog/Modal look; move-conflict time defaults to 09:00 (nelson starts empty and forces a pick).
