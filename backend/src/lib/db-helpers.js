/**
 * Helper to build UPDATE SET clause from object
 * @param {object} obj - Key-value pairs to update
 * @param {number} startIdx - Starting parameter index (1-based)
 * @returns {{ setClause: string, values: any[] }}
 */
function buildUpdateSet(obj, startIdx = 1) {
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined);
  if (keys.length === 0) return { setClause: '', values: [] };
  const setClause = keys
    .map((k, i) => `${k} = $${startIdx + i}`)
    .join(', ');
  const values = keys.map((k) => obj[k]);
  return { setClause, values };
}

module.exports = { buildUpdateSet };
