import { readFileSync } from 'fs';
import { resolve } from 'path';
import postcss from 'postcss';

/**
 * قفل ریسپانسیو شیت گارد (گزارش مالک ۲۰۲۶-۱۰-۱۲): دسکتاپ ≥768px مودال وسط‌چین
 * (الگوی mp-settings-sheet)، موبایل باتم‌شیت. میراث تلهٔ ۲۰۲۶-۱۰-۰۸ نلسون‌فرانت:
 * قانون کلیدی CSS می‌تواند در مسیر بیلد گم شود و در dev سالم دیده شود — پس
 * وجود بلاک در سورس این‌جا قفل می‌شود (بقا در بیلد را بیلد پروداکشن CI اثبات می‌کند).
 * بلاک بایت‌به‌بایت عین OnlineVisitGuardChats.css نلسون‌فرانت (main) است —
 * پورت مستقیم fix/ov-guard-responsive-modal آن ریپو؛ پاریتی دو شیت.
 */

const css = readFileSync(resolve(__dirname, 'onlineVisitGuardChats.css'), 'utf8');

const desktopRules = (cssText: string): Record<string, Record<string, string>> => {
  const ast = postcss.parse(cssText);
  const rules: Record<string, Record<string, string>> = {};
  ast.walkAtRules((atRule) => {
    if (atRule.name === 'media' && atRule.params.includes('768')) {
      atRule.walkRules((rule) => {
        for (const selector of rule.selector.split(',')) {
          const decls: Record<string, string> = rules[selector.trim()] ?? {};
          rule.walkDecls((decl: postcss.Declaration) => {
            decls[decl.prop] = decl.value;
          });
          rules[selector.trim()] = decls;
        }
      });
    }
  });
  return rules;
};

describe('onlineVisitGuardChats.css — بلوک ریسپانسیو دسکتاپ/موبایل', () => {
  it('مدیاکوئری ≥768px: روت وسط‌چین، شیت ۴۴۰px با گردی ۱۸px، سایهٔ رو به پایین', () => {
    const rules = desktopRules(css);
    expect(rules['.ov-guard-sheet-root']).toMatchObject({
      'justify-content': 'center',
      'align-items': 'center',
      padding: '20px',
    });
    expect(rules['.ov-guard-sheet']).toMatchObject({
      'max-width': '440px',
      'border-radius': '18px',
      'padding-bottom': '0',
      'box-shadow': '0 18px 44px rgba(15, 23, 42, 0.22)',
    });
  });

  it('هندل کشیدن در مودال دسکتاپ مخفی است (ایندیکیشن موبایل)', () => {
    expect(desktopRules(css)['.ov-guard-sheet-handle']).toMatchObject({ display: 'none' });
  });

  it('override سایهٔ دارک‌مود داخل خود مدیا هست — قانون html.dark بیرون از مدیا نمی‌بَرد', () => {
    const rules = desktopRules(css);
    expect(rules['html.dark .ov-guard-sheet']?.['box-shadow']).toBe('0 18px 44px rgba(0, 0, 0, 0.5)');
    expect(rules["html[data-theme='dark'] .ov-guard-sheet"]?.['box-shadow']).toBe(
      '0 18px 44px rgba(0, 0, 0, 0.5)',
    );
  });

  it('بلاک @media بعد از قوانین html.dark سطح ریشه می‌آید — ترتیب کسکید حیاتی است', () => {
    const lastDark = css.lastIndexOf("html[data-theme='dark'] .online-visit-guard-chat-chevron");
    const media = css.indexOf('@media (min-width: 768px)');
    expect(media).toBeGreaterThan(lastDark);
    expect(lastDark).toBeGreaterThan(0);
  });

  it('پایهٔ موبایل دست‌نخورده مانده (flex-end + گردی فقط بالا)', () => {
    const ast = postcss.parse(css);
    const rootDecl: Record<string, string> = {};
    const sheetDecl: Record<string, string> = {};
    ast.walkRules((rule) => {
      // فقط قوانین پایه — نه داخل مدیاکوئری (آنها دسکتاپ‌اند، اینجا موبایل را قفل می‌کنیم)
      if (rule.parent && rule.parent.type === 'atrule') return;
      if (rule.selector !== '.ov-guard-sheet-root' && rule.selector !== '.ov-guard-sheet') return;
      rule.walkDecls((decl: postcss.Declaration) => {
        (rule.selector === '.ov-guard-sheet-root' ? rootDecl : sheetDecl)[decl.prop] = decl.value;
      });
    });
    expect(rootDecl['justify-content']).toBe('flex-end');
    expect(sheetDecl['border-radius']).toBe('18px 18px 0 0');
  });
});
