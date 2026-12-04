const fs = require('fs');
const path = require('path');

exports.default = async function afterPack(context) {
  const srcStandalone = path.resolve(__dirname, '..', 'bundle', 'standalone');
  const destStandalone = path.join(context.appOutDir, 'resources', 'standalone');

  if (!fs.existsSync(srcStandalone)) {
    throw new Error(`afterPack: standalone bundle not found at ${srcStandalone}`);
  }

  console.log(`  • afterPack       copying standalone + node_modules -> ${destStandalone}`);
  fs.rmSync(destStandalone, { recursive: true, force: true });
  fs.cpSync(srcStandalone, destStandalone, { recursive: true, dereference: true });
};
