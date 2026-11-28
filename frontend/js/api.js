/* Appels au serveur PilotForm (session par cookie sécurisé, jamais de mot de passe stocké dans le navigateur) */
(function () {
  'use strict';
  const PF = (window.PF = window.PF || {});
  async function appel(method, url, body) {
    const opt = { method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    let r;
    try { r = await fetch(url, opt); } catch (e) { throw Object.assign(new Error('Serveur injoignable. Vérifiez votre connexion.'), { status: 0 }); }
    let data = null; try { data = await r.json(); } catch (e) { /* réponse sans JSON */ }
    if (!r.ok) throw Object.assign(new Error((data && data.error) || 'Erreur ' + r.status), { status: r.status, data });
    return data;
  }
  async function envoi(url, formData) {
    let r; try { r = await fetch(url, { method: 'POST', credentials: 'same-origin', body: formData }); } catch (e) { throw Object.assign(new Error('Serveur injoignable. Vérifiez votre connexion.'), { status: 0 }); }
    let data = null; try { data = await r.json(); } catch (e) { /* pas de JSON */ }
    if (!r.ok) throw Object.assign(new Error((data && data.error) || 'Erreur ' + r.status), { status: r.status, data });
    return data;
  }
  PF.api = { upload: envoi, get: (u) => appel('GET', u), post: (u, b) => appel('POST', u, b || {}), put: (u, b) => appel('PUT', u, b), del: (u) => appel('DELETE', u) };
})();