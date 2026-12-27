// ============================================================================
// CLOUDFLARE WORKER - DIGITAL STOCK CARD
// Versi: Hardened Auth + L1 Isolate Cache + Selective Per-Site KV (Free Plan Safe)
// ============================================================================

const ALLOWED_ORIGIN = "https://adipranata-system.github.io";

// TTL KV 1 jam (3600 detik). Tetap real-time karena aksi tulis (POST) memperbarui CACHE_VERSION per site.
const CACHE_TTL_SECONDS = 3600;

// TTL L1 In-Memory Cache di dalam isolate Worker (0 KV Read / 0 KV Write)
const MEMORY_CACHE_TTL_MS = 60 * 1000;
const MAX_MEMORY_CACHE_ENTRIES = 25;
const memoryCache = new Map();

// Hanya rute data utama yang disimpan di KV agar kuota 1.000 Write/hari tidak habis oleh ribuan part/foto
const CACHEABLE_GET_ACTIONS = new Set([
  "GET_ALL_DATA",
  "GET_ALL_HISTORIES",
  "GET_PART_VALUATION_META",
  "GET_CRITICAL_PARTS",
  "GET_EQUIPMENT",
  "GET_CUTOFF_INFO"
]);

// Daftar aksi POST yang TIDAK mengubah data di Google Sheets (tidak perlu reset cache)
const POST_BYPASS_ACTIONS = new Set([
  "LOGIN",
  "GENERATE_EXECUTIVE_AI"
]);

export default {
  async fetch(request, env, ctx) {
    // 1. Tangani CORS Preflight (OPTIONS)
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: buildCorsHeaders()
      });
    }

    // 2. Pastikan Secrets dasar sudah terpasang
    if (!env.GAS_URL || !env.SECRET_KEY) {
      return jsonResponse(
        { status: "ERROR", message: "Konfigurasi Worker belum lengkap: GAS_URL atau SECRET_KEY missing." },
        500
      );
    }

    const incomingUrl = new URL(request.url);

    // 3. Siapkan URL tujuan GAS + sisipkan ?secret=...
    const targetUrl = new URL(env.GAS_URL);
    incomingUrl.searchParams.forEach((value, key) => {
      if (key.toLowerCase() !== "secret") {
        targetUrl.searchParams.append(key, value);
      }
    });
    targetUrl.searchParams.set("secret", env.SECRET_KEY);

    try {
      // ======================================================================
      // PENANGANAN GET (HMAC AUTH + L1 MEMORY + SELECTIVE PER-SITE KV CACHE)
      // ======================================================================
      if (request.method === "GET") {
        const action = String(incomingUrl.searchParams.get("action") || "GET_ALL_DATA").toUpperCase().trim();
        const site = String(incomingUrl.searchParams.get("site") || "TNPN").toUpperCase().trim();
        const token = String(incomingUrl.searchParams.get("token") || "").trim();

        // Verifikasi HMAC Session Token di Worker (0 KV read/write) jika SESSION_HMAC_SECRET terpasang
        if (env.SESSION_HMAC_SECRET) {
          const authCheck = await verifySessionTokenWorker(token, env.SESSION_HMAC_SECRET, action, site);
          if (!authCheck.valid) {
            return jsonResponse({ status: "ERROR", message: authCheck.message }, 401);
          }
        }

        const shouldCacheInKV = CACHEABLE_GET_ACTIONS.has(action);
        const hasKV = Boolean(env.CACHE_KV) && shouldCacheInKV;
        const versionKey = `CACHE_VERSION_${site}`;
        let version = "1";
        let cacheKey = "";
        let kvFailed = false;

        if (shouldCacheInKV) {
          // Susun parameter query secara konsisten TANPA secret & TANPA token
          // agar 1 cache KV bisa dipakai bersama oleh seluruh user yang terautentikasi!
          const sortedParams = new URLSearchParams(incomingUrl.searchParams);
          sortedParams.delete("secret");
          sortedParams.delete("token");
          sortedParams.sort();
          const querySig = sortedParams.toString();

          // A. Cek L1 In-Memory Cache dulu (0 KV Read)
          const memEntry = memoryCache.get(`${site}:${querySig}`);
          if (memEntry && Date.now() - memEntry.ts < MEMORY_CACHE_TTL_MS) {
            return new Response(memEntry.body, {
              status: 200,
              headers: buildCorsHeaders({
                "Content-Type": "application/json; charset=utf-8",
                "X-Cache": "HIT-MEM",
                "X-Cache-Version": memEntry.version
              })
            });
          }

          // B. Cek L2 Cloudflare KV (dibungkus try/catch agar tidak error 502 saat limit)
          if (hasKV) {
            try {
              version = (await env.CACHE_KV.get(versionKey)) || "1";
              const hash = await sha256Hex(`GET:${querySig}`);
              cacheKey = `dsc:${site}:v${version}:${hash}`;

              const cachedBody = await env.CACHE_KV.get(cacheKey);
              if (cachedBody !== null) {
                setMemoryCache(`${site}:${querySig}`, cachedBody, version);
                return new Response(cachedBody, {
                  status: 200,
                  headers: buildCorsHeaders({
                    "Content-Type": "application/json; charset=utf-8",
                    "X-Cache": "HIT-KV",
                    "X-Cache-Version": version
                  })
                });
              }
            } catch (kvReadErr) {
              kvFailed = true;
              console.warn("KV Read dilewati (limit/error):", kvReadErr.message);
            }
          }

          // C. Cache MISS -> Ambil dari GAS lalu simpan ke Memory & KV (background)
          const gasResponse = await fetch(targetUrl.toString(), {
            method: "GET",
            redirect: "follow"
          });
          const responseText = await gasResponse.text();

          if (gasResponse.ok && isCacheableSuccess(responseText)) {
            setMemoryCache(`${site}:${querySig}`, responseText, version);
            if (hasKV && !kvFailed && cacheKey) {
              ctx.waitUntil(
                env.CACHE_KV.put(cacheKey, responseText, {
                  expirationTtl: CACHE_TTL_SECONDS
                }).catch((kvWriteErr) => {
                  console.warn("KV Write dilewati (limit/error):", kvWriteErr.message);
                })
              );
            }
          }

          return new Response(responseText, {
            status: gasResponse.status,
            headers: buildCorsHeaders({
              "Content-Type": "application/json; charset=utf-8",
              "X-Cache": !shouldCacheInKV ? "BYPASS-ACTION" : (kvFailed ? "BYPASS-KV-LIMIT" : "MISS"),
              "X-Cache-Version": version
            })
          });
        }

        // Rute non-KV (GET_PART_HISTORY, GET_IMAGE_BASE64) -> langsung ke GAS tanpa membebani Write KV
        const gasResponse = await fetch(targetUrl.toString(), {
          method: "GET",
          redirect: "follow"
        });
        const responseText = await gasResponse.text();
        return new Response(responseText, {
          status: gasResponse.status,
          headers: buildCorsHeaders({
            "Content-Type": "application/json; charset=utf-8",
            "X-Cache": "BYPASS-ACTION"
          })
        });
      }

      // ======================================================================
      // PENANGANAN POST (BYPASS / WRITE + PER-SITE INVALIDATION ANTI-CRASH)
      // ======================================================================
      if (request.method === "POST") {
        const bodyText = await request.text();
        let action = "";
        let site = "TNPN";
        let sessionToken = "";
        try {
          const parsed = JSON.parse(bodyText);
          action = String(parsed.action || "").toUpperCase().trim();
          site = String(parsed.site || "TNPN").toUpperCase().trim();
          sessionToken = String(parsed.sessionToken || "").trim();
        } catch (_) {
          // Biarkan kosong jika body bukan JSON valid
        }

        // Tolak lebih awal di Worker jika bukan LOGIN dan token tidak valid
        if (action !== "LOGIN" && env.SESSION_HMAC_SECRET) {
          const authCheck = await verifySessionTokenWorker(sessionToken, env.SESSION_HMAC_SECRET, action, site);
          if (!authCheck.valid) {
            return jsonResponse({ status: "ERROR", message: authCheck.message }, 401);
          }
        }

        const gasResponse = await fetch(targetUrl.toString(), {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: bodyText,
          redirect: "follow"
        });
        const responseText = await gasResponse.text();

        const isBypass = POST_BYPASS_ACTIONS.has(action);
        let cacheStatus = "BYPASS";

        // Jika aksi tulis (bukan bypass) dan sukses -> bersihkan Memory & perbarui CACHE_VERSION khusus site tersebut
        if (!isBypass && gasResponse.ok && isCacheableSuccess(responseText)) {
          clearMemoryCacheForSite(site);
          if (env.CACHE_KV) {
            try {
              const newVersion = String(Date.now());
              await env.CACHE_KV.put(`CACHE_VERSION_${site}`, newVersion);
              cacheStatus = `INVALIDATED-${site}`;
            } catch (kvInvErr) {
              console.warn("KV Invalidation dilewati (limit/error):", kvInvErr.message);
              cacheStatus = "INVALIDATE-SKIPPED-KV-LIMIT";
            }
          }
        }

        return new Response(responseText, {
          status: gasResponse.status,
          headers: buildCorsHeaders({
            "Content-Type": "application/json; charset=utf-8",
            "X-Cache": cacheStatus
          })
        });
      }

      return jsonResponse({ status: "ERROR", message: "Method not allowed" }, 405);
    } catch (err) {
      return jsonResponse(
        { status: "ERROR", message: `Worker Proxy Error: ${err.message}` },
        502
      );
    }
  }
};

// --- L1 Memory Cache Helpers ---
function setMemoryCache(key, body, version) {
  if (memoryCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, { body, version, ts: Date.now() });
}

function clearMemoryCacheForSite(site) {
  const prefix = `${site}:`;
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
}

// --- HMAC-SHA256 Session Verifier (Kompatibel dengan ConfigAndSecurity.gs) ---
async function verifySessionTokenWorker(token, secret, action, requestedSite) {
  if (!token || !token.includes(".")) {
    return { valid: false, message: "Unauthorized: Sesi login tidak valid atau belum login." };
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, message: "Unauthorized: Format token sesi tidak valid." };
  }

  const [payloadB64, sigB64] = parts;
  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(payloadB64));
    const expectedSigB64 = toBase64Url(new Uint8Array(sigBuf));

    if (!constantTimeEquals(sigB64, expectedSigB64)) {
      return { valid: false, message: "Unauthorized: Tanda tangan sesi tidak valid." };
    }

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const session = JSON.parse(payloadJson);

    if (!session || !session.username || !session.exp || Date.now() > Number(session.exp)) {
      return { valid: false, message: "Unauthorized: Sesi login telah berakhir, silakan login ulang." };
    }

    const roleUp = String(session.role || "").toUpperCase().trim();
    const userSiteUp = String(session.site || "").toUpperCase().trim();

    if (action === "GET_PART_VALUATION_META" && !roleUp.includes("SUPERADMIN")) {
      return { valid: false, message: "AKSES DITOLAK: Khusus SUPERADMIN." };
    }

    if (requestedSite && action !== "GET_EQUIPMENT" && action !== "GET_IMAGE_BASE64") {
      const isMultiSite = roleUp.includes("SUPERADMIN") || userSiteUp === "ALL";
      if (!isMultiSite && userSiteUp !== requestedSite) {
        return { valid: false, message: `AKSES DITOLAK: Akun Site ${userSiteUp} tidak berhak mengakses Site ${requestedSite}.` };
      }
    }

    return { valid: true, session };
  } catch (e) {
    return { valid: false, message: "Unauthorized: Gagal memverifikasi token sesi." };
  }
}

function toBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64url) {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64url.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function constantTimeEquals(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// --- Helper Functions ---
function buildCorsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Expose-Headers": "X-Cache, X-Cache-Version",
    ...extra
  };
}

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: buildCorsHeaders({ "Content-Type": "application/json; charset=utf-8" })
  });
}

function isCacheableSuccess(text) {
  try {
    const json = JSON.parse(text);
    return json && json.status !== "ERROR";
  } catch (_) {
    return false;
  }
}

async function sha256Hex(message) {
  const data = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
