/* UI. El parseo está en link.js. */
// Si Ser despliega worker.js gratis en Cloudflare, poner acá su URL (ej. https://resenas.xxx.workers.dev). Va primero.
const WORKER = "";
const RESOLVERS = [
  (u, s) => fetch("https://unshorten.me/json/" + u, { signal: s }).then((r) => r.json()).then((j) => j.resolved_url || Promise.reject()),
  (u, s) => fetch("https://r.jina.ai/" + u, { signal: s }).then((r) => (r.ok ? r.text() : Promise.reject())),
];
if (WORKER) RESOLVERS.unshift((u, s) => fetch(WORKER + "?url=" + encodeURIComponent(u), { signal: s }).then((r) => (r.ok ? r.text() : Promise.reject())));

const $ = (id) => document.getElementById(id);
let current = null;
let toastTimer = 0;

function notify(msg) {
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 1600);
}
function nameFromText(text, url) {
  const line = String(text).replace(url, "").split("\n").map((s) => s.trim()).find((s) => s && !/^https?:/i.test(s));
  return line ? line.slice(0, 80) : "";
}

async function resolve(url) {
  const signal = AbortSignal.timeout(25000);
  let cid = "";
  try {
    return await Promise.any(
      RESOLVERS.map((f) =>
        f(url, signal).then((text) => {
          const p = parseGoogle(text);
          if (p.cid) cid = cid || p.cid;
          if (!p.pid) throw new Error("sin id");
          return p;
        })
      )
    );
  } catch {
    return { pid: "", cid, name: "" };
  }
}

async function convert() {
  const text = $("src").value;
  const url = firstUrl(text);
  $("err").hidden = true;
  $("out").hidden = true;
  if (!url) return fail("No encontré ningún link en lo que pegaste.");
  if (!isGoogle(url)) return fail("Ese link no es de Google. Usá «Compartir» desde Google Maps o desde el perfil del negocio en Google.");
  $("goBtn").disabled = true;
  $("status").textContent = "Buscando el negocio…";
  let p = parseGoogle(url);
  if (!p.pid) {
    const r = await resolve(url);
    p = { pid: r.pid, cid: r.cid || p.cid, name: p.name || r.name };
  }
  $("goBtn").disabled = false;
  $("status").textContent = "";
  if (!p.pid && !p.cid) return fail("No pude sacar el negocio de ese link. Si es una ubicación suelta (coordenadas) y no la ficha de un negocio, compartí desde la ficha del negocio. Si no, probá de nuevo en un rato.");
  show(p, nameFromText(text, url) || p.name);
}

function fail(msg) {
  $("goBtn").disabled = false;
  $("status").textContent = "";
  $("err").textContent = msg;
  $("err").hidden = false;
}

function show(p, name) {
  current = { url: p.pid ? RV + p.pid : "https://www.google.com/maps?cid=" + p.cid };
  $("name").textContent = name;
  $("name").hidden = !name;
  $("url").textContent = current.url;
  $("warn").textContent = "No pude sacar el link directo de reseña: este abre la ficha del negocio y ahí hay que tocar «Escribir reseña».";
  $("warn").hidden = !!p.pid;
  $("testBtn").href = current.url;
  $("out").hidden = false;
  $("out").scrollIntoView({ behavior: "smooth", block: "start" });
}

$("goBtn").addEventListener("click", convert);
$("src").addEventListener("paste", () => setTimeout(convert, 0));
$("pasteBtn").addEventListener("click", async () => {
  try {
    $("src").value = await navigator.clipboard.readText();
    convert();
  } catch {
    $("src").focus();
    notify("Mantené apretado y tocá Pegar");
  }
});
$("copyBtn").addEventListener("click", () => {
  if (!current) return;
  navigator.clipboard.writeText(current.url).then(() => notify("Copiado"), () => notify("No se pudo copiar"));
});
$("themeBtn").addEventListener("click", () => {
  const dark = document.documentElement.classList.toggle("dark");
  try { localStorage.setItem("resenas_theme", dark ? "dark" : "light"); } catch {}
});
if (localStorage.getItem("resenas_theme") === "dark") document.documentElement.classList.add("dark");

// Llega por «Compartir» → app instalada (share_target del manifest, Android).
const sp = new URLSearchParams(location.search);
const shared = [sp.get("title"), sp.get("text"), sp.get("url")].filter(Boolean).join("\n");
if (shared) {
  $("src").value = shared;
  history.replaceState(null, "", location.pathname);
  convert();
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
