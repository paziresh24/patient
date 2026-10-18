# الگوهای واقعی پذیرش۲۴ برای طراحی جاباز

از پروفایل زنده (موبایل ۳۹۰px، ۲۰۲۶-۱۰-۱۷) و کد `src/` درآمده. طرح‌های جاباز باید فقط از این‌ها ساخته شوند.

## رنگ
| نقش | مقدار | منبع |
|---|---|---|
| پس‌زمینه‌ی صفحه | `#F2F3F5` | `body bg-[#f2f3f5]` |
| متن اصلی | `#2B2F33` | body color |
| تیتر بخش | `#000` bold 16 | `h2` آدرس و تلفن |
| متن کم‌رنگ | slate-500 `#64748B` | «زمان اعلام نوبت های جدید» |
| متن فهرست | slate-600 `#475569` | |
| خط/بوردر | slate-100 `#F1F5F9`، slate-200 `#E2E8F0` | |
| primary | `#3861FB` | tailwind `primary` |
| لینک آبی پررنگ | `#2A4FD9` | باکس پیشنهاد ویزیت آنلاین |
| باکس آبی | bg `#EFF3FF`، border `#DCE5FF`، `rounded-xl` | همان |
| خطا | red-50 `#FEF2F2` / red-300 `#FCA5A5` / red-500 `#EF4444` | Alert error |
| موفق | green-600 `#16A34A`؛ امتیاز پروفایل همین سبز است | |
| gray | `#F8FAFB` | باکس مشخصات نوبت، پس‌زمینه‌ی آواتار |
| باکس هد پروفایل | slate-50 `#F8FAFC`، `rounded-lg` | |

## اجزا
- **Card:** `bg-white p-4 shadow-card` (`0 7px 25px #98a1a925`)، در موبایل `rounded-none` و تمام‌عرض؛ فاصله‌ی کارت‌ها ۸px از پس‌زمینه.
- **Button:** `rounded-lg font-bold`؛ md: `h-12 text-sm`؛ sm: `h-10 text-xs`؛ secondary: `border-primary/40 text-primary`؛ error: قرمز.
- **Chips:** `rounded-full bg-[#c8d6e240] text-[#8394a3] px-3 py-1 text-xs font-semibold`.
- **چیپ تخصص پروفایل:** `border slate-200 rounded-[14px] px-3 py-1 text-xs font-semibold text-slate-600`.
- **Alert:** `rounded-lg border p-3`؛ متن `text-sm font-medium`.
- **باتم‌شیت (Modal موبایل → DsDrawer):** `rounded-t-[24px]`، هندل `h-1 w-10 bg-slate-200` با `pt-3.5 pb-2`، هدر `px-5 pb-3 border-b border-slate-100` با عنوان `font-bold leading-8` و دکمه‌ی بستن `h-8 w-8 rounded-full text-slate-600`، بدنه `p-5`، پوشش `bg-black/50`.
- **هدر سایت:** `h-14 bg-white border-b border-slate-100 shadow-sm px-3 text-slate-700`؛ لوگوی SVG ۳۲px + «پذیرش24».
- **نوار پایین:** `h-16 bg-[#F9F9F9] border-t`؛ فعال = primary.
- **DoctorInfo:** آواتار گرد + نام `text-sm font-bold` + تخصص `text-xs mt-2`؛ در رسید داخل `p-4 rounded-lg bg-slate-100`.
- **رسید:** بالای صفحه کارت DoctorInfo؛ بعد کارت سفید `px-5 pt-5 space-y-4` با آیکن و تیتر سبز وسط‌چین، باکس مشخصات `border border-slate-200 rounded-lg divide-y divide-dashed divide-slate-100` با ردیف‌های `px-5 py-3`؛ دکمه‌ها `p-5` و secondary.
- **کارت نوبت‌های من:** Card با `space-y-2`؛ چیپ وضعیت `absolute top-2`؛ منوی سه‌نقطه؛ TurnDetails = `bg-gray rounded-md p-3 px-4 space-y-4` با ردیف «برچسب:» `text-sm` و مقدار `text-sm font-bold`؛ دکمه‌ی primary تمام‌عرض.
- **فاکتور:** کارت‌های `px-5 py-5 space-y-3 bg-white shadow-card`؛ ردیف‌های فاکتور `text-xs text-slate-600` و جمع `text-sm font-semibold`.
- **فونت:** `IRANSansXV` با `ss02` (ارقام فارسی).
