const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");

function removeProjectPath(relativePath) {
  const target = path.resolve(projectRoot, relativePath);
  const insideProject = target === projectRoot || target.startsWith(`${projectRoot}${path.sep}`);

  if (!insideProject) {
    throw new Error(`Refusing to remove path outside project: ${target}`);
  }

  fs.rmSync(target, { recursive: true, force: true });
}

removeProjectPath(path.join("release", "win-unpacked"));
removeProjectPath(path.join("release", "builder-debug.yml"));
removeProjectPath("dist");
removeProjectPath("dist-electron");
