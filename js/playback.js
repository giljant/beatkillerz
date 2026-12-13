import { $, isTyping } from "./util.js";
import { Player } from "./player.js";
import { initSheet } from "./sheet.js";

/** Everything a page with beat rows needs around them: the player, the license sheet, shortcuts, lock-screen controls. */
export function initPlayback(site) {
  const player = new Player();
  const openSheet = initSheet(player, { deals: site.deals });

  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target) || $("#sheet").open || !player.current) return;
    const onControl = event.target.closest?.("button, a");
    const key = event.key.toLowerCase();
    if (key === " " && !onControl) {
      event.preventDefault();
      player.toggle();
    } else if (key === "arrowright") player.nudge(5);
    else if (key === "arrowleft") player.nudge(-5);
    else if (key === "n") player.step(1);
    else if (key === "p") player.step(-1);
    else if (key === "l") openSheet(player.current);
  });

  if ("mediaSession" in navigator) {
    player.addEventListener("track", () => {
      const beat = player.current;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: beat.name,
        artist: `${beat.producer} (BEATKILLERZ)`,
        artwork: beat.art ? [{ src: beat.art, sizes: "400x400", type: "image/webp" }] : [],
      });
    });
    navigator.mediaSession.setActionHandler("previoustrack", () => player.step(-1));
    navigator.mediaSession.setActionHandler("nexttrack", () => player.step(1));
  }

  return { player, openSheet };
}
