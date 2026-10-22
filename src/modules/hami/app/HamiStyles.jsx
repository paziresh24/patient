import { useInsertionEffect } from "react";
import { getHamiCss } from "./cssRegistry";

// Puts the messenger's CSS in <head> while it is on screen and takes it out again afterwards,
// so none of it can reach the rest of the site.
export default function HamiStyles() {
  useInsertionEffect(() => {
    const nodes = getHamiCss().map((css) => {
      const el = document.createElement("style");
      el.setAttribute("data-hami-css", "");
      el.textContent = css;
      document.head.appendChild(el);
      return el;
    });
    return () => nodes.forEach((el) => el.remove());
  }, []);
  return null;
}
