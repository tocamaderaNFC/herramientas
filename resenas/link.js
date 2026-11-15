/* Convierte cualquier link de Google de un negocio en su link de reseña. Sin dependencias. */
const RV = "https://search.google.com/local/writereview?placeid=";
const GOOGLE_HOST = /(^|\.)(google\.[a-z.]+|goo\.gl|g\.co|g\.page|share\.google)$/i;

function firstUrl(text) {
  const m = String(text).match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[).,;]+$/, "") : "";
}
function isGoogle(url) {
  try { return GOOGLE_HOST.test(new URL(url).hostname); } catch { return false; }
}
function decodeAll(s) {
  for (let i = 0; i < 3; i++) {
    try { const d = decodeURIComponent(s); if (d === s) break; s = d; } catch { break; }
  }
  return s;
}
function le64(n) {
  const out = [];
  for (let i = 0; i < 8; i++) { out.push(Number(n & 255n)); n >>= 8n; }
  return out;
}
// Un place ID "ChIJ…" es base64url de un protobuf con los dos números del feature ID (0xAAA:0xCCC).
function fidToPid(fid) {
  const [a, c] = fid.split(":").map((h) => BigInt(h));
  const bytes = [10, 18, 9, ...le64(a), 17, ...le64(c)];
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function cleanName(s) {
  return decodeAll(s).replace(/\+/g, " ").split(",")[0].trim();
}

// text: un link o lo que devuelve un resolvedor. Devuelve {pid, cid, name}.
function parseGoogle(text) {
  const t = decodeAll(String(text));
  const out = { pid: "", cid: "", name: "" };
  const head = (t.match(/^Final URL: (\S+)/m) || [, t.split(/\s/)[0]])[1];
  const place = head.match(/\/maps\/place\/([^/@?\s]+)/);
  const q = head.match(/[?&]q=([^&\s]+)/);
  if (place) out.name = cleanName(place[1]);
  else if (q && !/^place_id:/.test(q[1])) out.name = cleanName(q[1]);
  const title = t.match(/^Title: (.+?)(?: - Google Search| - Buscar con Google)?$/m);
  if (!out.name && title && title[1] !== "Google Maps") out.name = title[1].trim();

  const cidM = t.match(/[?&](?:ludocid|cid)=(0x[0-9a-f]+|\d+)/i);
  if (cidM) out.cid = BigInt(cidM[1]).toString();

  const direct = t.match(/(?:placeid=|place_id[=:]|query_place_id=)(ChIJ[\w-]{20,})/);
  if (direct) { out.pid = direct[1]; return out; }

  const inHead = head.match(/0x[0-9a-f]{1,16}:0x[0-9a-f]{1,16}/gi);
  let fid = inHead ? inHead[inHead.length - 1] : "";
  if (!fid) {
    const all = t.match(/0x[0-9a-f]{1,16}:0x[0-9a-f]{1,16}/gi) || [];
    const real = all.filter((f) => !/:0x0$/i.test(f) && !/^0x0:/i.test(f));
    if (out.cid) fid = real.find((f) => BigInt(f.split(":")[1]).toString() === out.cid) || "";
    if (!fid && real.length) {
      const n = {};
      for (const f of real) n[f.toLowerCase()] = (n[f.toLowerCase()] || 0) + 1;
      fid = Object.keys(n).sort((x, y) => n[y] - n[x])[0]; // el más repetido = la ficha principal
    }
  }
  if (fid) {
    out.pid = fidToPid(fid);
    if (!out.cid) out.cid = BigInt(fid.split(":")[1]).toString();
  }
  return out;
}

if (typeof module !== "undefined") module.exports = { firstUrl, isGoogle, fidToPid, parseGoogle, RV };
