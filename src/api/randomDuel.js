import { API_BASE } from "./client";

// Rastgele düello (sunucu: random-duels.js). Rakip, sohbet açılana kadar anonim: yanıtlarda karşı
// tarafın kimliği yok, engelle/şikâyet et eşleşme üzerinden çalışıyor.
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
  start: (token) => request("/api/random-duel/start", token, { method: "POST" }),
  submit: (token, matchId, answers) => request(`/api/random-duel/${id(matchId)}/submit`, token, { method: "POST", body: { answers } }),
  match: (token, matchId) => request(`/api/random-duel/matches/${id(matchId)}`, token),
  chat: (token, matchId, accept) => request(`/api/random-duel/matches/${id(matchId)}/chat`, token, { method: "POST", body: { accept } }),
  block: (token, matchId) => request(`/api/random-duel/matches/${id(matchId)}/block`, token, { method: "POST" }),
  report: (token, matchId, reason, details) => request(`/api/random-duel/matches/${id(matchId)}/report`, token, { method: "POST", body: { reason, details } }),
  invite: (token, matchId) => request(`/api/random-duel/matches/${id(matchId)}/invite`, token, { method: "POST" }),
  inviteInfo: (token, code) => request(`/api/random-duel/invite/${id(code)}`, token),
  inviteStart: (token, code) => request(`/api/random-duel/invite/${id(code)}/start`, token, { method: "POST" }),
  setVisible: (token, visible) => request("/api/me/random-duel-visibility", token, { method: "PATCH", body: { visible } }),
};
