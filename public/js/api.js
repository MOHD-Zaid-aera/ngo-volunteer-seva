// api.js — gateway-aware fetch wrapper.
// If window.__GATEWAY_PORT__ is set (behind Caddy gateway), appends ?XTransformPort=<port>
// to every request so the gateway routes it to the Express server on port 3001.
window.App = window.App || {};

const GP = () => window.__GATEWAY_PORT__ || "";
function withGateway(path) {
  const port = GP();
  if (!port) return path;
  return path + (path.includes("?") ? "&" : "?") + "XTransformPort=" + port;
}

async function request(method, path, body) {
  const opts = { method, credentials: "same-origin", headers: { "Content-Type": "application/json" } };
  if (body !== undefined) opts.body = JSON.stringify(body);
  let res;
  try {
    res = await fetch(withGateway(path), opts);
  } catch (e) {
    App.toastError("Network error", e?.message);
    throw e;
  }
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const msg = json?.error || `Request failed (${res.status})`;
    if (res.status === 401 && !path.startsWith("/api/auth/") && !path.startsWith("/api/public/")) {
      App.requireLogin?.();
    }
    App.toastError(msg);
    throw new Error(msg);
  }
  return json;
}

App.api = {
  get: (p) => request("GET", p),
  post: (p, body) => request("POST", p, body),
  patch: (p, body) => request("PATCH", p, body),
  del: (p) => request("DELETE", p),
};
