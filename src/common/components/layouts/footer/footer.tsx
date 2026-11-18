import { memo } from 'react';
/* eslint-disable @next/next/no-img-element */

import Accordion from '@/common/components/atom/accordion';
import { NATIVE_SUPPORT_PATH } from '@/modules/hami/supportLink';
import Logo from '@/components/atom/logo';
import Text from '@/components/atom/text';
import useTranslation from 'next-translate/useTranslation';
import config from 'next/config';
import { footerForUsers, footerPaziresh24 } from './data/link';
import { socials } from './data/social';
import aboutMe from './logo/about-me.svg';
import aboutUs from './logo/about-us.svg';
import about from './logo/about.svg';
const { publicRuntimeConfig } = config();

const Footer = () => {
  const { t } = useTranslation('common');

  return (
    <footer className="p-4 pwa:hidden print:hidden z-10 bg-white text-slate-700 mt-1">
      <Accordion title="درباره پذیرش۲۴">
        <div className="container p-4 px-0 mx-auto">
          <div className="grid grid-cols-12 grid-rows-1 gap-5">
            <div className="col-span-12 md:col-span-5">
              <div className="flex flex-col justify-center gap-2">
                <div className="flex flex-row items-center justify-center gap-3 md:justify-start">
                  <Logo fontSize="2xl" />
                </div>
                <div className="flex flex-col justify-center md:justify-start">
                  <Text as="p" className="mb-6 text-center md:text-start" fontWeight="medium" fontSize="sm">
                    {t('footer.description')}
                  </Text>
                </div>
                <ul className="flex flex-row justify-center gap-2 md:justify-start">
                  {socials.map(social => {
                    return (
                      <li key={social.id}>
                        <a href={social.url} rel={social.rel} target={social.target} title={social.title}>
                          <img src={social.image.src} alt={social.title} width={30} height={32} loading="lazy" />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
            <div className="col-span-12 md:col-span-7">
              <div className="flex flex-col flex-wrap justify-center gap-2 md:flex-row md:justify-start">
                <div className="md:basis-[49%]">
                  <Accordion title={t('footer.menu.forPatients')}>
                    {
                      <ul className="pr-1 mt-2 text-sm select-none">
                        {footerForUsers.links.map((link, index) => {
                          return (
                            <li key={index}>
                              <a href={link.link} className="block px-0 py-1 text-xs">
                                {link.title}
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    }
                  </Accordion>
                </div>
                <div className="md:basis-[49%]">
                  <a
                    href={`https://providers.paziresh24.com/?footer`}
                    className="block p-4 text-[0.9rem] font-bold	 rounded-lg bg-slate-100"
                  >
                    {t('footer.menu.forDoctors')}
                  </a>
                </div>
                <div className="md:basis-[49%]">
                  <Accordion title={t('footer.menu.forCompany')}>
                    {
                      <ul className="pr-1 mt-2 text-sm select-none">
                        {footerPaziresh24.links.map((link, index) => {
                          return (
                            <li key={index}>
                              <a href={link.link} className="block px-0 py-1 text-xs">
                                {link.title}
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    }
                  </Accordion>
                </div>
                <div className="md:basis-[49%]">
                  <a href={NATIVE_SUPPORT_PATH} className="block p-4 text-[0.9rem] font-bold	 rounded-lg bg-slate-100">
                    {t('footer.menu.support')}
                  </a>
                </div>
                <div className="flex flex-col items-center justify-center mt-2  md:basis-[50%]">
                  <div className="flex flex-row items-center justify-center gap-4 mb-3">
                    <span className="flex items-center justify-center">
                      <a href="/about-us/">
                        <img src={about.src} alt="نظام صنفی" loading="lazy" className='w-11 h-11' />
                      </a>
                    </span>
                    <span className="flex items-center justify-center">
                      <a href="/about-us/">
                        <img src={aboutUs.src} alt="نشان ملی ثبت" loading="lazy" className='w-11 h-11' />
                      </a>
                    </span>
                    {/* <span className="flex items-center justify-center w-20 h-20">
                      <a href="/about-us/">
                        <img src={aboutMe.src} alt="اینماد" loading="lazy" width={40} height={40} />
                      </a>
                    </span> */}
                    <a referrerPolicy='origin' target='_blank' href='https://trustseal.enamad.ir/?id=6915&Code=uwXhNitKjj0WnOAOR2I8W0Hi1jCsT1zN'>
                      <img className='w-12 h-12' referrerPolicy='origin' src='https://trustseal.enamad.ir/logo.aspx?id=6915&Code=uwXhNitKjj0WnOAOR2I8W0Hi1jCsT1zN' alt='' style={{ cursor: 'pointer' }} id='uwXhNitKjj0WnOAOR2I8W0Hi1jCsT1zN' />
                    </a>
                  </div>
                  <div className="max-w-lg text-sm">
                    <Text as="p" align="center">
                      {t('footer.copyRightText')}
                    </Text>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Accordion >
    </footer >
  );
};

// memo: the layout re-renders with every page render (KeepAlivePages builds the page element anew), and
// this component re-rendered with it each time although its props are plain flags and everything else
// comes from its own hooks — ~150 components per commit, in most of the ~15 commits right after the home
// page hydrates. Its own hooks (user, menu query, router, customize…) still re-render it as before.
// docs/performance.md §۳.۲۳
export default memo(Footer);
