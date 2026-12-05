// the length of `copied-note` in player.css
export const COPIED_NOTE = 1800;

// only phones get the share sheet, the desktop ones are clunkier than a copied link. resolves true once copied
export async function shareLink(url: string) {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    await navigator.share({ title: document.title, url }).catch(() => undefined); // the sheet was closed
    return false;
  }
  await navigator.clipboard.writeText(url);
  return true;
}
