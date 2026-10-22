const SIZE = 192;
const DEFAULT_LOGO = "/hami-logo.svg";

function resolveUrl(url, baseOrigin) {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed, baseOrigin || window.location.origin).href;
  } catch {
    return null;
  }
}

function isHamiLogoUrl(url) {
  const resolved = resolveUrl(url);
  if (!resolved) return true;
  try {
    return new URL(resolved).pathname.endsWith("/hami-logo.svg");
  } catch {
    return false;
  }
}

function loadImage(src, crossOrigin) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

async function canvasToObjectUrl(canvas) {
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png");
  });
  return URL.createObjectURL(blob);
}

/**
 * Sender avatar with Hami logo badge overlay for browser notifications.
 * @param {string|null|undefined} avatarUrl
 * @param {{ logoUrl?: string }} [options]
 * @returns {Promise<string|null>}
 */
export async function composeNotificationIcon(avatarUrl, options = {}) {
  const logoUrl = resolveUrl(options.logoUrl || DEFAULT_LOGO);
  const avatarResolved = resolveUrl(avatarUrl);

  if (!avatarResolved || isHamiLogoUrl(avatarResolved)) {
    return logoUrl;
  }

  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return avatarResolved;

  let avatarImg = null;
  try {
    avatarImg = await loadImage(avatarResolved, true);
  } catch {
    try {
      avatarImg = await loadImage(avatarResolved, false);
    } catch {
      return avatarResolved;
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(avatarImg, 0, 0, SIZE, SIZE);
  ctx.restore();

  if (logoUrl) {
    try {
      const logoImg = await loadImage(logoUrl, false);
      const badgeSize = Math.round(SIZE * 0.38);
      const padding = Math.round(SIZE * 0.04);
      const x = SIZE - badgeSize - padding;
      const y = SIZE - badgeSize - padding;
      const cx = x + badgeSize / 2;
      const cy = y + badgeSize / 2;
      const ring = badgeSize / 2 + 3;

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx, cy, ring, 0, Math.PI * 2);
      ctx.fill();

      ctx.drawImage(logoImg, x, y, badgeSize, badgeSize);
    } catch {
      // avatar-only is fine
    }
  }

  try {
    return await canvasToObjectUrl(canvas);
  } catch {
    return avatarResolved;
  }
}
