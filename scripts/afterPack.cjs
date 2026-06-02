const fs = require("node:fs");
const path = require("node:path");

const keepLocales = new Set(["en-US.pak", "ko.pak"]);

exports.default = async function afterPack(context) {
  const localesDir = path.join(context.appOutDir, "locales");

  if (!fs.existsSync(localesDir)) {
    return;
  }

  for (const entry of fs.readdirSync(localesDir)) {
    if (!keepLocales.has(entry)) {
      fs.rmSync(path.join(localesDir, entry), { force: true });
    }
  }
};
