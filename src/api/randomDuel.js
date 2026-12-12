import { API_BASE } from "./client";

// Rastgele düello (sunucu: random-duels.js): yapım seçilir, o yapımda yarışmış gerçek bir oyuncunun
// kayıtlı yarışına karşı aynı 8 soru. Rakip, sohbet açılana kadar anonim: yanıtlarda karşı tarafın
// kimliği yok, engelle/şikâyet et eşleşme üzerinden çalışıyor.
async function request(path, token, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Rastgele düello işlemi tamamlanamadı.");
    err.status = res.status;
    err.code = data.code || null;
    err.unavailable = res.status === 404 && !data.error;
    throw err;
  }
  return data;
}

const id = (v) => encodeURIComponent(String(v));

export const randomDuelApi = {
  overview: (token) => request("/api/random-duel", token),
  start: (token, titleId) => request("/api/random-duel/start", token, { method: "POST", body: { titleId } }),
  // Sıradaki soru: ilk çağrıda sunucuda saat başlar; tekrar çağrılırsa aynı soru ve kalan süre döner.
  next: (token, matchId) => request(`/api/random-duel/${id(matchId)}/next`, token, { method: "POST" }),
  // Cevap (süre dolduysa choice null). Puan sunucuda; yanıtta rakibin o sorudaki sonucu da var.
  answer: (token, matchId, index, choice) => request(`/api/random-duel/${id(matchId)}/answer`, token, { method: "POST", body: { index, choice } }),
  match: (token, matchId) => request(`/api/random-duel/matches/${id(matchId)}`, token),
  chat: (token, matchId, accept) => request(`/api/random-duel/matches/${id(matchId)}/chat`, token, { method: "POST", body: { accept } }),
  block: (token, matchId) => request(`/api/random-duel/matches/${id(matchId)}/block`, token, { method: "POST" }),
  report: (token, matchId, reason, details) => request(`/api/random-duel/matches/${id(matchId)}/report`, token, { method: "POST", body: { reason, details } }),
  invite: (token, matchId) => request(`/api/random-duel/matches/${id(matchId)}/invite`, token, { method: "POST" }),
  inviteInfo: (token, code) => request(`/api/random-duel/invite/${id(code)}`, token),
  inviteStart: (token, code) => request(`/api/random-duel/invite/${id(code)}/start`, token, { method: "POST" }),
  setVisible: (token, visible) => request("/api/me/random-duel-visibility", token, { method: "PATCH", body: { visible } }),
};
