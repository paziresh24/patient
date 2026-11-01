# «مراجعین من» — independent parity audit vs nelson-front (book-list)

Audit method: nelson read from code (`pages/MyPatientsPage*.tsx`, `features/book-list/**`, `components/book-list/**`, `services/bookListApi.ts`, `utils/bookList*`, `calendarHelpers`, `locales/fa/patients.json`, `doctorCentersBookingStatus`), every item then looked up in our code (not in the old PARITY.md).
Layout rule: nelson's structure/order/wording, our unified native look. Result of this audit pass: 22 gaps found (11 MISSING, 11 PARTIAL, marked **FIXED** below), everything else was verified DONE. All `patients.json` keys exist in `messages.fa.json` with identical text; all API URLs/methods match `bookListApi.ts`.
Status: DONE = verified in code · FIXED = was MISSING/PARTIAL, implemented in this pass · N/A = deliberately not ported (reason).

## A. Bootstrap / data / APIs
| nelson item | status | ours |
| --- | --- | --- |
| hamdast widgets (multi_platform, prescriptions, external prescription links) | DONE | myPatientsContext.tsx, apis/myPatients.ts |
| centers `v1/centers` / godarz, `show_other_platform`, boot cache | DONE | myPatientsContext.tsx, bootCache.ts |
| saved center per user, `center_id` deep link, `book_id`/`ref_id`/`date` deep link | DONE | utils/deepLink.ts |
| doctor profile (medical_code → prescription eligibility; psychologists skip insurances), `v1/insurances` | DONE | myPatientsContext.tsx |
| other accounts `get-other-accounts`, visit channels, holidays-next-year, user-center-services (+retry) | DONE | myPatientsContext.tsx |
| allbooks v6 per day + incremental calendar window | DONE | apis/myPatients.ts |
| payment-rules first-visit notice (`notice-modal` localStorage key, online centre with bookable services) | DONE | myPatientsContext.tsx:365 |
| booking-status check (luthuli n8n) | DONE | apis/myPatients.ts `fetchDoctorCentersBookingStatus` |
| GrowthBook `my-patients-prescription-v2` (default off → legacy path) | DONE | utils/growthbookFlags.ts |
| online-visit enable = single-source luthuli guard `online-visit-booking/.../enable`, fallback to legacy switch on 403/404/503 (no GrowthBook `dr_ov_booking_guard`, no `/guard` status call) | FIXED (was PARTIAL: flag/status based) | utils/enableOnlineVisit.ts (new), components/onlineVisitToggle.tsx, components/centersScreen.tsx; utils/ovGuard.ts removed |
| disable = future-bookings count + legacy `canbookingon&off`; cancel future books = legacy `delete-book-after-deactive-online-visit` | FIXED (was PARTIAL: guarded variants) | components/onlineVisitToggle.tsx |
| Splunk / GTM / Yandex / first-action latency / long-scroll / diagnostics | N/A (telemetry of the SPA, nothing user-visible) |
| day-pulse bar (DEV-only in nelson: off in production unless `?dayPulse=1`) and the «الان» badge tied to it | N/A (gated off in nelson production; our gate in utils/dayPulse.ts matches) |

## B. Page chrome
| nelson item | status | ours |
| --- | --- | --- |
| multi-account banner (accordion: intro, action, balance, support link) | DONE | multiAccountBanner.tsx |
| list / calendar toggle, stats button (count badge), settings gear | DONE | pageHeader.tsx `ToolbarRow` |
| centre select (all + each, search when > 5, «no results»), centre label, loading skeleton, disabled when no centres, load-error retry | DONE | pageHeader.tsx `CenterSelect`, centersScreen.tsx |
| centre rows: booking-status hint + action (define services / workhour / support / quick activation / combo), virtual «ویزیت آنلاین» / «ثبت مطب» rows | DONE | utils/centerStatus.ts, centersScreen.tsx |
| quick activation row: guard sheet with unanswered chats (overdue hours/days, chat link), read-back success/error toast, 409 reason toast, combo awaits result and stays when blocked | FIXED (was PARTIAL) | centersScreen.tsx, ovGuardDialog.tsx |
| no-centres empty state + «فعالسازی نوبت دهی مطب» (opens register URL) | DONE | appointmentList.tsx |
| online-visit strip: hint when inactive, status loading/enabling/disabling, switch, deactivate dialog (one/many, cancel all / keep, SMS hint) | DONE | onlineVisitToggle.tsx, pageHeader.tsx `OnlineToggleBlock` |
| day nav: prev/next, tap date → month picker (today button), holiday title in red, compact «امروز، ۳ آبان» | DONE | dayControls.tsx, screens.tsx `DateScreen`, jalaliPicker.tsx |
| patient search: name / national code / cell / ref id / tracking code, 180 ms debounce, 80 chars, clear, Enter / Shift+Enter, highlight | DONE | searchField.tsx, utils/search.ts |
| calendar search: match counter, prev/next, chronological order, first match = nearest upcoming booking, scroll + ring on the match | FIXED (was PARTIAL: no sort / primary match) | myPatientsContent.tsx, utils/search.ts |
| status filter (4 statuses with counts, multi-select, badge, hint) | DONE | filterSheet.tsx, pageHeader.tsx `FilterButton` |
| status colours (per status colour picker, reset, localStorage `patients-calendar-status-colors`) | DONE (default hues follow the unified app palette, not nelson's Apple colours) | screens.tsx `ColorsScreen`, utils/statusColors.ts |
| today stats sheet «آمار …»: date + total, in-person / online / unpaid / paid, loading + empty text | DONE | screens.tsx `StatsScreen` |
| +New chooser (patient / event «به زودی» toast), FAB only while one active office is selected | FIXED (FAB was also shown in calendar mode with «all») | screens.tsx `AddChooserScreen`, myPatientsContent.tsx |
| tapping an empty calendar slot opens the +New chooser first, patient option continues with the slot preset | FIXED (was MISSING: went straight to the form) | myPatientsContext.tsx `pickCalendarSlot`, screens.tsx |
| settings sheet: support link | DONE | screens.tsx `SettingsScreen` |
| settings sheet: language switcher, dark theme | N/A (SPA-only i18n/theme; the doctor app is fa-only) |
| empty / error / loading states (list, search, filter, calendar, centres, books load error + retry, `userIdMissing`) | DONE | appointmentList.tsx, myPatientsContent.tsx |
| section error boundary for the calendar | DONE | myPatientsContent.tsx `SectionBoundary` |
| error boundaries for the patient sheet and the add flow (title/message, retry, close) | FIXED (was MISSING) | myPatientsContent.tsx `ScreenBoundary` |
| `?rxBook=` return from prescription: scroll + highlight 4 s, strip param | DONE | myPatientsContent.tsx |
| payment rules dialog (body, accept checkbox + rules link, confirm → accept API, «بعداً») | DONE | screens.tsx `RulesScreen` |

## C. Appointment card
| nelson item | status | ours |
| --- | --- | --- |
| time column, online tag, payment status text beside the name, platform label (multi-platform) | DONE | appointmentRow.tsx |
| cell / national code / tracking code lines with copy + toast, search highlight, cost in toman | DONE | appointmentRow.tsx |
| tracking line icon = insurer mark (تأمین / سلامت / generic Rx) and insurer tooltip | FIXED (was MISSING: single generic icon) | components/insurerMarks.tsx (new), appointmentRow.tsx |
| online: visit-status chip (loading / waiting / needs you / done / tooltip), tap opens chat | DONE | appointmentRow.tsx |
| in-person: start / end / visited, payment warning icon + title, pending state | DONE | appointmentRow.tsx |
| secure-call button (visit-channel gate, pending spinner, dial / success / failure / unavailable toasts) | DONE | appointmentRow.tsx, myPatientsContext.tsx |
| chat button (online-centre gate), details button, name opens details | DONE | appointmentRow.tsx |
| desktop table (columns) | N/A (native phone UI is cards only) |

## D. Calendar
| nelson item | status | ours |
| --- | --- | --- |
| header: today, prev/next, period label (+holiday), period picker, day / week / month | DONE | calendarSection.tsx |
| day view: 24 h grid, overlap layout, status colours, now line, empty-slot add, loading skeleton, failed retry, jump chip | DONE | calendarSection.tsx `DayTimeline` |
| day view: service label on the block, now line carries the current time | FIXED (was MISSING) | calendarSection.tsx |
| week view: day columns, header, holiday/today/selected, hour axis, horizontal scroll, empty-slot add, retry | DONE | calendarSection.tsx `WeekGrid` |
| week view: max 2 chips per hour + «+N» overflow button (opens that day), chip = time + name + type icon, range tooltip | FIXED (was MISSING/PARTIAL: overlaps were split sideways) | utils/calendar.ts `buildWeekHourPackedRenderItems`, calendarSection.tsx |
| month: day number, holiday, today, loading shimmer, failed retry | DONE | calendarSection.tsx `MonthGrid` |
| month cell previews (2 booking chips in status colours, «+N», count foot), «خالی» for empty days, search-focus ring | FIXED (was MISSING: only a count badge) | calendarSection.tsx |
| month status legend + «N نوبت در این ماه» | FIXED (was MISSING) | calendarSection.tsx |
| month day drawer: time, type, status, name, national code, cell, open details | FIXED (was PARTIAL: no national code / cell) | calendarSection.tsx `CompactBookRow detailed`, myPatientsContent.tsx |
| month hover tooltip | N/A (mouse-only popover; the cell chips + day sheet cover it on touch) |
| desktop sidebar (summary + filter) | N/A (filter + stats are on the page at every width) |

## E. Patient details sheet
| nelson item | status | ours |
| --- | --- | --- |
| header initials + name + centre; groups identity / appointment / financial with copy buttons | DONE | patientInfo/index.tsx |
| insurance + supplementary rows (skeleton while loading) with official insurer marks | FIXED (was PARTIAL: letter badge) | patientInfo/parts.tsx, components/insurerMarks.tsx |
| payment status badge + service info dialog (bank id 36 / 8, finance link) | DONE | patientInfo/index.tsx |
| visit history: collapsible, last visit summary, table with date / type / ref columns, comments, empty state | FIXED (was PARTIAL: no column headers) | patientInfo/index.tsx |
| therapeutic description: load, edit, length limit + error, hint, save toast | DONE | patientInfo/usePatientInfoSheet.ts |
| footer: visit status chip (online) / start-end (in person), prescription v2 button (all actions), legacy create / view, external links, chat, cancel, block | DONE | patientInfo/*.tsx |
| insurance picker (radio list; options with official marks, «به زودی» badge, confirm) | FIXED (was PARTIAL: generic icon) | patientInfo/prescriptionSection.tsx |
| national-code entry (10 digits validation + message), salamat OTP, tamin challenge | DONE | patientInfo/prescriptionSection.tsx, useLegacyPrescription.ts |
| cancel confirm (+ SMS note), block flow (confirm → mandatory reason → blacklist cell then national code, 1 year, partial-success toast) | DONE | patientInfo/index.tsx, blockDialog.tsx |
| chat drawer (eitaa gate, loading overlay 12 s, open in tab) | DONE | screens.tsx `ChatScreen` |

## F. Add appointment
| nelson item | status | ours |
| --- | --- | --- |
| office choice (several offices), national-code validation + lookup (found / not found toasts, manual name + cell, change national code) | DONE | addFlow.tsx |
| first free turn (label «اولین نوبت: …» / «در ۱۰ روز آینده نوبت خالی وجود ندارد»), prefer day + slots, custom date + wheel times, end-before-start validation | FIXED (wording of the no-turn state was wrong) | addFlow.tsx |
| calendar slot preset: after the lookup shows selected day + time range (edit) and a submit button instead of the three options | FIXED (was PARTIAL) | addFlow.tsx |
| book via suspend → book, success / error mapping, select the centre, refresh | DONE | apis/myPatients.ts `doctorBookTurn` |
| event booking | N/A (disabled in nelson: returns early, «به زودی») |
