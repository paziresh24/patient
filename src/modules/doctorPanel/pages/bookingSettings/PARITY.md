# تنظیمات نوبت‌دهی: پاریتی با nelson (ممیزی مستقل، کد به کد)

منبع: SettingPageRoute.tsx و features/booking-settings/** و locales/fa/bookingSettings.json. نتیجه: nelson برای این صفحه فقط ۴ آکاردئون دارد (بازه رزرو، لغو/استرداد، بستن خودکار گفتگو، بعد از بستن گفتگو). بخش‌های امکانات مطب/بیمه/پیام بعد از بستن جدا در این صفحه nelson وجود ندارند.

| آیتم nelson | وضعیت | فایل ما |
|---|---|---|
| لیست مراکز (drprofile centers)، فقط نوع ۱ و مرکز ۵۵۳۲ نوع ۳ (فلگ online-visit-picker روشن) | DONE | useBookingSettings.ts, utils.ts |
| دیپ‌لینک center_id / centerId | DONE | useBookingSettings.ts |
| انتخاب مرکز: صفحه انتخاب با متن راهنما و بار «مرکز انتخاب شده» با لیست تغییر | DONE | centerSelect.tsx |
| حالت‌ها: لودینگ، بدون مرکز، خطای مراکز + تلاش مجدد | DONE | index.tsx |
| مرکز آنلاین: فقط دو آکاردئون گفتگو | DONE | chatSections.tsx |
| مرکز مطب بدون نوبت‌دهی فعال: کارت خالی + راهنما | DONE | index.tsx |
| GET nelson/v1/setting x3 (date range, refund delay, online payment) | DONE | apis/bookingSettings.ts |
| آکاردئون محدودیت رزرو: توضیح پویا (امروز/فردا)، دو فیلد، راهنمای فیلد | DONE | officeSections.tsx |
| اعتبارسنجی فقط هنگام ذخیره، پاک شدن خطا با ویرایش، پیام‌های fromRequired/toRequired/toLessThanFrom | DONE (اصلاح شد: قبلاً زنده و با toast بود) | officeSections.tsx |
| ورودی عددی: فارسی/عربی→لاتین، حذف غیررقم، منفی→۰، نمایش ارقام فارسی | DONE (نمایش فارسی اضافه شد) | officeSections.tsx, utils.ts |
| PATCH v1/nelson/setting/update با pattern_base=1 و user_center_id | DONE | apis/bookingSettings.ts |
| toast موفق/ناموفق بازه | DONE | officeSections.tsx |
| آکاردئون لغو نوبت فقط وقتی پرداخت آنلاین فعال | DONE | officeSections.tsx |
| عنوان زیربخش «محدودیت لغو نوبت» داخل آکاردئون | DONE (اضافه شد) | officeSections.tsx |
| توضیح ساعت، فیلد ساعت، راهنما، ذخیره + toast | DONE | officeSections.tsx |
| اسکلت لودینگ + متن «چند لحظه صبر کنید» | DONE (متن اضافه شد) | ui.tsx |
| خطای بارگذاری تنظیمات + تلاش مجدد | DONE | officeSections.tsx |
| GET/PUT hami chat-lifecycle-settings | DONE | doctorHome/apis/chatSettings.ts |
| بستن خودکار: چرخ روز (۱..۱۰)، چرخ ساعت آخرین پیام (۰..۲۴۰)، راهنماها، هشدار تعارض، دکمه برگرد به پیش‌فرض | DONE | chatSections.tsx, numberWheelSheet.tsx |
| بعد از بستن: ۳ حالت رادیویی، روزهای پاسخ (۱..۲۴۰)، تنظیمات درخواست (دلیل/تلاش مجدد) با سوییچ و ریست | DONE | chatSections.tsx |
| ذخیره هر بخش فقط با تغییر (dirty)، payload همه فیلدها، به‌روزرسانی از پاسخ، toast | DONE | chatSections.tsx |
| ثبت slug پزشک در webhook n8n بعد از ذخیره موفق (بی‌صدا) | DONE | chatSections.tsx, chatSettings.ts |
| شیت چرخ: ✕/✓، عنوان، قفل اسکرول صفحه | DONE (قفل اسکرول اضافه شد) | numberWheelSheet.tsx |
| خطای بارگذاری گفتگو + تلاش مجدد | DONE | chatSections.tsx |
| جمع‌شدن آکاردئون‌ها با تغییر مرکز | DONE | index.tsx (key) |
| تحلیل (GTM/Splunk/Yandex)، GrowthBook، i18n زبان، ErrorBoundary ماژول، userLoadError، long-scroll | N/A: مخصوص nelson یا بی‌اثر در پنل بومی |

تفاوت‌های آگاهانه: با یک مرکز، خودکار انتخاب می‌شود و آخرین مرکز در localStorage ماند؛ هنگام خطای بارگذاری تنظیمات به‌جای نمایش فیلدهای پیش‌فرض، کارت خطا نشان داده می‌شود (امن‌تر).
