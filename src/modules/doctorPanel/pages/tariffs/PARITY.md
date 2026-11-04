# تعرفه/خدمات — audit against nelson (ServicesPage, ServiceList, ServiceEditCostModal, ServicePricePicker, i18n/services)

| nelson item | status | our file |
|---|---|---|
| Title، لودینگ، خطای بارگذاری + toast | DONE (retry button) | index.tsx |
| فیلتر مراکز (5532 type3 + type1) و normalize | DONE | utils.ts normalizeTariffCenters |
| پیام «هیچ مرکزی یافت نشد» | DONE | index.tsx |
| صفحه انتخاب مرکز + متن راهنما | DONE | components/centerPicker.tsx |
| سوییچر مرکز با برچسب «مرکز انتخاب شده» | DONE | PanelCenterSelect |
| deep link center_id / centerId | DONE | utils readCenterIdFromLocationSearch |
| انتخاب خودکار مرکز (خانه/آخرین/تک) | EXTRA (بهتر از nelson) | index.tsx |
| عنوان «تعرفه خدمات» | DONE | index.tsx |
| legacy online visit + دکمه پشتیبانی | DONE | index.tsx |
| get-dr-service / payments settings (فقط مطب) | DONE | apis/tariffs.ts, queries.ts |
| حالت خالی «هیچ خدمتی یافت نشد» | DONE | index.tsx |
| کارت خدمت: نام، تعرفه، وضعیت پرداخت آنلاین (فعال/غیرفعال/تعیین نشده)، ویرایش | DONE (برچسب «تعرفه» برای آنلاین اضافه شد) | index.tsx |
| مودال: نام خدمت (maxlength 120، sanitize) | DONE | editCostModal.tsx |
| پیام میانگین/لودینگ مبلغ پیشنهادی | DONE | editCostModal.tsx |
| انتخاب مبلغ (پریست‌ها، میانگین تخصص، دلخواه) | PARTIAL -> DONE: به bottom sheet (SheetSelect) تبدیل شد | editCostModal.tsx |
| فوکوس/اسکرول خودکار روی ورودی مبلغ دلخواه | MISSING -> DONE | editCostModal.tsx |
| ورودی دلخواه: راهنما، placeholder، نمایش زنده تومان، ارقام فارسی | DONE | editCostModal.tsx |
| سهم درمانگر ۷۰٪ (آنلاین) + توضیح (ⓘ nelson؛ اینجا متن ثابت) | DONE | editCostModal.tsx |
| سهم درمانگر مطب | DONE | editCostModal.tsx |
| چک‌باکس قوانین + لینک | PARTIAL -> DONE (لینک /rules نسبی بود، مطلق شد) | editCostModal.tsx |
| اعتبارسنجی‌ها و پیام‌ها | DONE | editCostModal.tsx |
| ذخیره: مسیر رایگان مطب، edit-cost (422)، patch settings، accept rules، Cleanup، toastها | DONE | editCostModal.tsx |
| انتخاب خودکار اولیه مبلغ | DONE | editCostModal.tsx |
| افزودن خدمت (AddServiceSheet) | N/A: در nelson کامنت/غیرفعال است | - |
| Splunk analytics | N/A | - |
