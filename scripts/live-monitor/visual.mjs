// Invoked inside Playwright's page context; keep this function self-contained.
export function readVisualScreen() {
  const text = (document.body?.innerText || "").trim();
  const overflow = document.documentElement.scrollWidth - window.innerWidth;
  const broken = [...document.images].filter((image) => {
    if (!image.complete || image.naturalWidth !== 0 || !image.getClientRects().length) return false;
    const box = image.getBoundingClientRect();
    return box.bottom > 0 && box.top < window.innerHeight && box.width > 8 && box.height > 8;
  }).map((image) => (image.currentSrc || image.src).split("?")[0].slice(0, 160));
  function visibleText(element) {
    if (!element?.innerText?.trim() || !element.getClientRects().length) return false;
    const style = getComputedStyle(element);
    if (style.visibility !== "visible" || Number(style.opacity) === 0) return false;
    if (typeof element.checkVisibility === "function" &&
        !element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  }
  const profileRendered = visibleText(document.querySelector("main.owner-profile h1#owner-profile-name")) &&
    visibleText(document.querySelector('main.owner-profile a.profile-edit-link[href="#/profile/edit"]'));
  return { len: text.length, text: text.replace(/\s+/g, " ").slice(0, 600), overflow, broken, hash: location.hash, profileRendered };
}

export function screenProblems(screen, view) {
  const problems = [];
  const profile = screen.id === "profile";
  if (!screen.expect.test(view.text)) problems.push(`expected content not found (${screen.expect})`);
  if (profile && view.profileRendered !== true) problems.push("profile name or Edit Profile action not visible");
  if (view.len < 30 && (!profile || view.profileRendered !== true)) problems.push(`screen nearly blank (${view.len} chars)`);
  if (view.overflow > 4) problems.push(`horizontal overflow ${view.overflow}px`);
  if (profile ? view.hash !== screen.hash : !view.hash.startsWith(screen.hash))
    problems.push(`route is ${view.hash || "(none)"}, expected ${screen.hash}`);
  if (view.broken.length) problems.push(`broken visible images: ${view.broken.slice(0, 3).join(", ")}`);
  return problems;
}
