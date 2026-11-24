/**
 * The home page's <head> (title, description, JSON-LD) — one copy for the full and the lean home, so both send
 * exactly the same tags. docs/performance.md §۳.۳۰
 */
import Seo from '@/common/components/layouts/seo';

export const HomeSeo = (props: { query?: Record<string, any>; host?: string }) => (
  <Seo
    title={props.query?.['partner:title'] ?? 'نوبت دهی پزشکی، سامانه نوبت دهی اینترنتی بیمارستان و پزشکان'}
    titleWithBrandName={!props.query?.['partner:title']}
    description="پذیرش24، دکتر آنلاین و نوبت دهی سریع از بهترین پزشکان ، درمانگاه ها ، کلینیک ها و بیمارستان های کشور.از طریق این سایت و یا اپلیکیشن پذیرش24 اینترنتی با جستجوی دکتر مورد نظر ، مشاوره تلفنی و یا نوبت بگیرید."
    jsonlds={[
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        'url': 'https://www.paziresh24.com/',
        'potentialAction': {
          '@type': 'SearchAction',
          'target': 'https://www.paziresh24.com/s/?text={search_term_string}',
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'Corporation',
        'name': 'paziresh24',
        'alternateName': 'پذیرش24',
        'url': 'https://www.paziresh24.com/',
        'logo': 'https://www.paziresh24.com/img/logo.png',
        'description':
          'پذیرش24 پلتفرم سلامت الکترونیک با هدف بهبود ارتباط بین پزشک و بیمار در سال 94 توسط ابوالفضل ساجدی ، ابراهیم قانع ، محمد رضا طباطبایی ، حامد صادقی نژاد و یک تیم یزدی طراحی شد . امکان ثبت نوبت بدون محدودیت و با هر روشی که شما راحت ترید ( وبسایت ، اپلیکیشن ، تلفن ، تلگرام و… ) از وجه تمایزهای پذیرش24 با سایر سامانه‌های نوبت دهی می باشد . از طرف دیگر پذیرش24 با امکان مدیریت یکپارچه نوبت ها ، تحلیل داده ها و امکانات بسیار دیگر ، به راهکاری برای افزایش بهره وری و کاهش هزینه های پزشکان ، بیمارستان ها و کلینیک ها تبدیل شد که این دو بعدی بودن کاربری برای پزشکان و بیماران را تایید می کند .',
        'foundingDate': '2016',
        'founders': [
          { '@type': 'Person', 'name': 'ابوالفضل ساجدی' },
          { '@type': 'Person', 'name': 'محمد ابراهیم قانع' },
          { '@type': 'Person', 'name': 'محمد رضا طباطبایی' },
          { '@type': 'Person', 'name': 'حامد صادقی نژاد' },
        ],
        'sameAs': [
          'https://www.facebook.com/paziresh24com/',
          'https://twitter.com/paziresh24/',
          'https://www.instagram.com/paziresh24/',
          'https://www.linkedin.com/company/paziresh24/',
          'https://www.paziresh24.com/home/about/',
        ],
        'contactPoint': [{ '@type': 'ContactPoint', 'telephone': '+98-21-25015015', 'contactType': 'customer service' }],
      },
    ]}
    host={props.host}
  />
);
