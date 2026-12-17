import { paint } from "./contours.js";
import { check, decode, encode, fromGitHub, USER } from "./data.js";
import { EXAMPLE } from "./example.js";
import { isOn, warmUp } from "./sound.js";
import { cardImage, play } from "./story.js";

const $ = (id) => document.getElementById(id);
const home = $("home"), player = $("player"), note = $("note"), form = $("find"), user = $("user");
let current = null, back = null;

const hero = $("hero"), peek = $("peek"), calm = matchMedia("(prefers-reduced-motion: reduce)");
let seen = 0;
const sky = (now) => { requestAnimationFrame(sky); if (!player.hidden || now - seen < 40 || (calm.matches && seen)) return; seen = now; paint(hero, { ramp: "coral", mode: "flow", seed: 2.2, amount: 1.1 }, calm.matches ? 2 : now / 1000); if (peek.offsetWidth) paint(peek.firstChild, { ramp: "green", mode: "flow", seed: 0.4 }, calm.matches ? 2 : now / 1000 + 4); };
requestAnimationFrame(sky);

const copy = async (btn, text) => {
  const was = btn.dataset.label ||= btn.textContent;
  try { await navigator.clipboard.writeText(text); btn.textContent = "Copied"; } catch { btn.textContent = "Select and copy"; }
  setTimeout(() => { btn.textContent = was; }, 1800);
};
for (const b of document.querySelectorAll("[data-copy]")) b.onclick = () => copy(b, $(b.dataset.copy).textContent);

const linkFor = (s) => `${location.origin}${location.pathname}#s=${encode(s)}`;
function actions(s, replay) {
  const box = document.createElement("div"); box.className = "acts in";
  const add = (label, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = label; b.onclick = (e) => { e.stopPropagation(); fn(b); }; box.append(b); };
  if (!window.PREVIEW) {
    add("Save the card", "pill", async (b) => {
      const blob = await cardImage(s), file = new File([blob], `year-${s.y}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) { try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === "AbortError") return; } }
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); b.textContent = "Saved";
    });
    add("Copy link", "ghost", (b) => copy(b, linkFor(s)));
  }
  add("Replay", "ghost", replay);
  add("Make yours", "ghost", () => close("find"));
  return box;
}
function close(to) {
  current?.stop(); current = null; player.hidden = true; home.inert = false; document.body.classList.remove("playing");
  if (location.hash.startsWith("#s=")) history.replaceState(null, "", location.pathname);
  const el = typeof to === "string" ? $(to) : null;
  if (el) { el.scrollIntoView(); (el === form ? user : el.querySelector("button"))?.focus({ preventScroll: true }); } else back?.focus?.();
}
function start(s) {
  current?.stop(); back = document.activeElement; player.hidden = false; home.inert = true; document.body.classList.add("playing");
  current = play(player, s, { onClose: close, actions });
  player.querySelector(".x").focus({ preventScroll: true });
}

// Farouq's year is a video. A copy of this site without the file plays the sample story instead.
function watch() {
  current?.stop(); const opener = back = document.activeElement; player.hidden = false; home.inert = true; document.body.classList.add("playing"); player.classList.add("film");
  const snd = player.querySelector(".snd"), x = player.querySelector(".x"), v = document.createElement("video"), end = document.createElement("div");
  const label = () => { snd.textContent = v.muted ? "Sound off" : "Sound on"; snd.setAttribute("aria-pressed", String(!v.muted)); };
  const go = () => { v.play().catch(() => { /* blocked until a tap, or the file is missing and onerror takes over */ }); }, flip = () => { if (v.paused) go(); else v.pause(); };
  const mute = () => { v.muted = !v.muted; label(); }, shut = () => close();
  const key = (e) => { if (e.key === "Escape") close(); else if (e.key === " " && !e.target.closest?.("button")) { e.preventDefault(); flip(); } };
  const add = (text, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = text; b.onclick = fn; end.append(b); };
  add("Make yours", "pill", () => close("find")); add("Replay", "ghost", go);
  end.className = "film-end"; end.hidden = true;
  v.playsInline = true; v.muted = !isOn(); v.setAttribute("aria-label", "Farouq’s 2026 in commits, a one-minute video"); v.src = "farouq-2026.mp4";
  v.onclick = flip; v.onplay = () => { end.hidden = true; }; v.onended = () => { end.hidden = false; };
  function stop() { v.onerror = null; v.pause(); v.removeAttribute("src"); v.load(); v.remove(); end.remove(); player.classList.remove("film"); snd.removeEventListener("click", mute); x.removeEventListener("click", shut); removeEventListener("keydown", key); }
  v.onerror = () => { start(check(EXAMPLE)); back = opener; };
  snd.addEventListener("click", mute); x.addEventListener("click", shut); addEventListener("keydown", key);
  player.querySelector(".stage").prepend(v, end); current = { stop }; label(); go(); x.focus({ preventScroll: true });
}

const say = (t, bad) => { note.textContent = t; note.classList.toggle("bad", !!bad); };
form.onsubmit = async (e) => {
  e.preventDefault();
  const name = user.value.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").replace(/^@/, "").split("/")[0];
  if (!USER.test(name)) return say("That doesn’t look like a GitHub username.", true);
  if (window.PREVIEW) return say("Lookups are switched off in this preview. They work once the site is live.", true);
  const btn = form.querySelector("button"); btn.disabled = true; say(`Counting ${name}’s year…`);
  try {
    // In January people still want last year's story.
    const now = new Date(), s = await fromGitHub(name, now.getFullYear() - (now.getMonth() === 0 ? 1 : 0));
    say("No sign-in. It uses your public profile."); start(s);
  } catch (err) { say(err.message, true); } finally { btn.disabled = false; }
};
$("demo").onclick = peek.onclick = watch;

const fromHash = () => {
  if (!location.hash.startsWith("#s=")) return;
  const s = decode(location.hash.slice(3));
  if (s) start(s); else say("That story link is broken or cut short. Ask for it again, or make your own.", true);
};
warmUp();
addEventListener("hashchange", fromHash);
fromHash();
