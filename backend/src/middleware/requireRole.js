module.exports = (...allowed) => (req, res, next) => {
  const role = req.auth?.profile?.role;
  if (!role || !allowed.includes(role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
};
