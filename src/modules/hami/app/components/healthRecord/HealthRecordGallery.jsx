/** باز کردن موردهای پرونده در همان گالری عکس همیشگی حامی. */

import { useState } from "react";
import ImageGallery from "../ImageGallery";
import { useBrowserBackToClose } from "../../hooks/useBrowserBackToClose";

export function toGalleryImages(items) {
  return items
    .filter((i) => i.url)
    .map((i) => ({ id: `hr-${i.id}`, url: i.url, sourceUrl: i.url, name: i.url }));
}

export function useHealthRecordGallery() {
  const [state, setState] = useState(null); // { images, index }
  useBrowserBackToClose(!!state, () => setState(null), "hr-gallery");
  const open = (items, index = 0) => {
    const images = toGalleryImages(items);
    if (images.length) setState({ images, index: Math.max(0, Math.min(index, images.length - 1)) });
  };
  const node = state ? (
    <ImageGallery
      images={state.images}
      currentIndex={state.index}
      onClose={() => setState(null)}
      onNext={() => setState((s) => ({ ...s, index: Math.min(s.index + 1, s.images.length - 1) }))}
      onPrev={() => setState((s) => ({ ...s, index: Math.max(s.index - 1, 0) }))}
    />
  ) : null;
  return { open, node };
}
