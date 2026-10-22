import { useInsertionEffect } from "react";
import { getHamiCss, subscribeHamiCss } from "./cssRegistry";

function addStyle(css) {
  const el = document.createElement("style");
  el.setAttribute("data-hami-css", "");
  el.textContent = css;
  document.head.appendChild(el);
  return el;
}

// Puts the messenger's CSS in <head> while it is on screen (also what its lazy pages bring later)
// and takes it out again afterwards, so none of it can reach the rest of the site.
export default function HamiStyles() {
  useInsertionEffect(() => {
    const nodes = getHamiCss().map(addStyle);
    const unsubscribe = subscribeHamiCss((css) => nodes.push(addStyle(css)));
    return () => {
      unsubscribe();
      nodes.forEach((el) => el.remove());
    };
  }, []);
  return null;
}
