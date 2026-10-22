/**
 * Loader for the Hami messenger's stylesheets (src/modules/hami/app/**.css).
 *
 * Next only allows global CSS from _app. Hami's CSS is global by nature and must NOT ship with every
 * page, so each file becomes a JS module that registers its text with the Hami style registry; the
 * Hami root mounts those as <style> tags and removes them again when the user leaves the messenger.
 */
const postcss = require('postcss');
const postcssImport = require('postcss-import');
const simpleVars = require('postcss-simple-vars');
const presetMantine = require('postcss-preset-mantine');

const CleanCSS = require('clean-css');

module.exports = function hamiCssLoader(source) {
  const callback = this.async();
  postcss([
    postcssImport(),
    presetMantine(),
    simpleVars({
      variables: {
        'mantine-breakpoint-xs': '36em',
        'mantine-breakpoint-sm': '48em',
        'mantine-breakpoint-md': '62em',
        'mantine-breakpoint-lg': '75em',
        'mantine-breakpoint-xl': '88em',
      },
    }),
  ])
    .process(source, { from: this.resourcePath, map: false })
    .then(result => {
      result.messages.filter(m => m.type === 'dependency').forEach(m => this.addDependency(m.file));
      // Our CSS never goes through Next's own minifier (it ends up in a JS string), so do it here.
      const css = process.env.NODE_ENV === 'production' ? new CleanCSS({ level: 1 }).minify(result.css).styles : result.css;
      const registry = JSON.stringify(require('path').join(this.rootContext, 'src/modules/hami/app/cssRegistry'));
      callback(null, `import { registerHamiCss } from ${registry};\nregisterHamiCss(${JSON.stringify(css)});\n`);
    })
    .catch(callback);
};
