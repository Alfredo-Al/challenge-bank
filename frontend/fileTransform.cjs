// Jest stand-in for Vite's asset imports: each asset resolves to its own file name, as a URL would.
const path = require('node:path');

module.exports = {
  process(_source, filename) {
    return { code: `module.exports = ${JSON.stringify(path.basename(filename))};` };
  },
};
