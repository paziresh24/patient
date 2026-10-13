import { readFileSync } from 'fs';
import { resolve } from 'path';
import postcss from 'postcss';

/**
 * قفل ریسپانسیو شیت گارد (گزارش مالک ۲۰۲۶-۱۰-۱۲): دسکتاپ ≥768px مودال وسط‌چین
 * (الگوی mp-settings-sheet)، موبایل باتم‌شیت. میراث تلهٔ ۲۰۲۶-۱۰-۰۸ نلسون‌فرانت:
 * قانون کلیدی CSS می‌تواند در مسیر بیلد گم شود و در dev سالم دیده شود — پس
 * وجود بلاک در سورس این‌جا قفل می‌شود (بقا در بیلد را بیلد پروداکشن CI اثبات می‌کند).
 * بلاک باید بایت‌به‌بایت عین OnlineVisitGuardChats.css نلسون‌فرانت بماند.
 */

const css = readFileSync(resolve(__dirname, 'onlineVisitGuardChats.css'), 'utf8');

const desktopRules = (cssText: string): Record<string, Record<string, string>> => {
  const ast = postcss.parse(cssText);
  const rules: Record<string, Record<string, string>> = {};
  ast.walkAtRules((atRule) => {
    if (atRule.name === 'media' && atRule.params.includes('768')) {
      atRule.walkRules((rule) => {
        const decls: Record<string, string> = {};
        rule.walkDecls((decl: postcss.Declaration) => {
          decls[decl.prop] = decl.value;
        });
        rules[rule.selector] = decls;
      });
    }
  });
  return rules;
};

describe('onlineVisitGuardChats.css — بلوک ریسپانسیو دسکتاپ/موبایل', () => {
  it('مدیاکوئری ≥768px: روت وسط‌چین، شیت ۳۸۰px با گردی ۱۶px و بدون safe-area', () => {
    const rules = desktopRules(css);
    expect(rules['.ov-guard-sheet-root']).toMatchObject({
      'justify-content': 'center',
      'align-items': 'center',
      padding: '20px',
    });
    expect(rules['.ov-guard-sheet']).toMatchObject({
      'max-width': '380px',
      'border-radius': '16px',
      'padding-bottom': '0',
    });
  });

  it('قانون پایهٔ باتم‌شیت موبایل دست‌نخورده مانده (flex-end + گردی فقط بالا)', () => {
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
