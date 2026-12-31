import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import esbuild from "esbuild";

const OUT_DIR = "preview";
const PACK_DIR = path.join(OUT_DIR, "packs");

// Group assets into balanced, individually cacheable chunks (works on both file:// and https://).
const PACKS = {
  "tex-core": [
    "earth.webp",
    "plants.webp",
    "hills.webp",
    "atlas.webp",
  ],
  "tex-ground": [
    "field/opt/forest_ground_04-Diffuse.webp",
    "field/opt/forest_ground_04-nor_gl.webp",
    "field/opt/forest_ground_04-arm.webp",
    "field/opt/brown_mud_leaves_01-Diffuse.webp",
    "field/opt/brown_mud_leaves_01-nor_gl.webp",
    "field/opt/brown_mud_leaves_01-arm.webp",
    "field/opt/cliff-Diffuse.webp",
    "field/opt/cliff-nor_gl.webp",
    "field/opt/cliff-arm.webp",
    "field/opt/leaf_atlas.webp",
  ],
  "tex-arch": [
    "field/opt/roof_diff.webp",
    "field/opt/roof_nor.webp",
    "field/opt/roof_rough.webp",
    "field/opt/plaster_diff.webp",
    "field/opt/plaster_nor.webp",
    "field/opt/plaster_rough.webp",
    "field/opt/stone_diff.webp",
    "field/opt/stone_nor.webp",
    "field/opt/stone_rough.webp",
    "field/opt/wood_diff.webp",
    "field/opt/wood_nor.webp",
    "field/opt/wood_rough.webp",
  ],
  "sky": ["field/sky.hdr"],
  "chars-base": [
    "assets/Male.json",
    "assets/Female.json",
    "assets/Long.json",
    "assets/SimpleParted.json",
    "assets/Beard.json",
    "assets/clips.json",
  ],
  "head-arjun": ["field/arjun_smart.pack"],
  "head-priya": ["field/priya_casual.pack"],
  "head-daniel": ["field/daniel_formal.pack"],
  "head-aisha": ["field/aisha_formal.pack"],
  "fauna-horse": ["field/horse.pack"],
  "fauna-cats": ["field/tiger.pack", "field/lion.pack"],
  "flora-tree1": ["field/island_tree_01.pack"],
  "flora-tree2": ["field/island_tree_02.pack"],
  "flora-rocks": ["field/rock_moss_set_01.pack", "field/fern_02.pack"],
  "scenery-props": [
    "field/periwinkle_plant.pack",
    "field/grass_medium_01.pack",
    "field/rock_moss_set_02.pack",
    "field/tree_stump_01.pack",
    "field/wicker_basket_01.pack",
    "field/bananas.pack",
    "field/brass_pot_01.pack",
  ],
};

const MIME = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".png": "image/png",
};

function hashOf(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex").slice(0, 10);
}

fs.mkdirSync(PACK_DIR, { recursive: true });
const packHashes = {};
let totalPackBytes = 0;

for (const [name, files] of Object.entries(PACKS)) {
  const lines = ["(self.__ASSETS=self.__ASSETS||{});"];
  for (const rel of files) {
    const abs = path.resolve(rel);
    const ext = path.extname(rel).toLowerCase();
    const buf = fs.readFileSync(abs);
    if (ext === ".json") {
      // Store compact JSON text string (skips JS object literal parse + JSON.stringify round-trip).
      const minified = JSON.stringify(JSON.parse(buf.toString("utf8")));
      lines.push(`__ASSETS[${JSON.stringify(rel)}]=${JSON.stringify(minified)};`);
    } else if (MIME[ext]) {
      const dataUrl = `data:${MIME[ext]};base64,${buf.toString("base64")}`;
      lines.push(`__ASSETS[${JSON.stringify(rel)}]=${JSON.stringify(dataUrl)};`);
    } else {
      lines.push(`__ASSETS[${JSON.stringify(rel)}]=${JSON.stringify(buf.toString("base64"))};`);
    }
  }
  const content = Buffer.from(lines.join("\n"), "utf8");
  const outPath = path.join(PACK_DIR, `${name}.js`);
  fs.writeFileSync(outPath, content);
  packHashes[name] = hashOf(content);
  totalPackBytes += content.length;
}

const outFile = path.join(OUT_DIR, "game.js");
await esbuild.build({
  entryPoints: ["adventure.js"],
  bundle: true,
  minify: true,
  outfile: outFile,
  define: {
    __PACK_HASHES__: JSON.stringify(packHashes),
  },
  loader: {
    ".webp": "dataurl",
    ".pack": "binary",
    ".hdr": "binary",
    ".jpg": "dataurl",
  },
});

const gameBuf = fs.readFileSync(outFile);
const gameHash = hashOf(gameBuf);
const idxPath = path.join(OUT_DIR, "index.html");
const idx = fs.readFileSync(idxPath, "utf8");
const nextIdx = idx.replace(/game\.js(?:\?v=[a-f0-9]+)?/, `game.js?v=${gameHash}`);
if (nextIdx !== idx) fs.writeFileSync(idxPath, nextIdx);

console.log(
  `Built ${outFile} (${(gameBuf.length / 1048576).toFixed(2)} MB, v=${gameHash}) + ${Object.keys(PACKS).length} packs (${(totalPackBytes / 1048576).toFixed(2)} MB total)`
);
