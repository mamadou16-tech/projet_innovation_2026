// Identifiants lisibles côté site : préfixe + numéro de la base (S12, D3, P7, U5...)
const num = (s) => parseInt(String(s).replace(/^[A-Z]+-?/, ''), 10);
module.exports = { sid: (n) => 'S' + n, did: (n) => 'D' + n, pid: (n) => 'P' + n, fid: (n) => 'FM' + n, uid: (n) => 'U' + n, iid: (n) => 'IN' + n, nid: (n) => 'N' + n, num };
