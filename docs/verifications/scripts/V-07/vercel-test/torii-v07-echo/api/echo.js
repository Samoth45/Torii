// V-07 : renvoie les en-têtes reçus (projet temporaire, supprimé après le test).
module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ method: req.method, url: req.url, headers: req.headers }, null, 1));
};
