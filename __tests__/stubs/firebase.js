// Unit tests never call Firebase. Every SDK export is a no-op jest.fn().
const cache = {};
module.exports = new Proxy({}, {
  get(_target, key) {
    if (key === '__esModule') return true;
    if (!cache[key]) cache[key] = jest.fn();
    return cache[key];
  },
});
