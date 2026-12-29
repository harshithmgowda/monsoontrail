const fs = require("fs"),
  { execFileSync } = require("child_process");
const root = "assets/base/Universal Base Characters[Standard]/";
function pack(name, file) {
  let dir = root + file.slice(0, file.lastIndexOf("/") + 1),
    g = JSON.parse(fs.readFileSync(root + file + ".gltf"));
  let body = fs.readFileSync(dir + g.buffers[0].uri);
  g.buffers[0].uri =
    "data:application/octet-stream;base64," + body.toString("base64");
  g.images.forEach((im, i) => {
    if (i % 2 === 0) {
      delete im.uri;
      return;
    }
    let data = execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-i",
      dir + im.uri,
      "-vf",
      "scale=512:512",
      "-c:v",
      "libwebp",
      "-quality",
      "86",
      "-f",
      "image2pipe",
      "pipe:1",
    ]);
    im.uri = "data:image/webp;base64," + data.toString("base64");
    im.mimeType = "image/webp";
  });
  for (let mat of g.materials) {
    delete mat.normalTexture;
    delete mat.pbrMetallicRoughness.metallicRoughnessTexture;
    mat.pbrMetallicRoughness.metallicFactor = 0;
  }
  g.images = g.images.filter((x, i) => i % 2);
  g.textures = g.textures.filter((t) => t.source % 2);
  g.textures.forEach((t, i) => (t.source = i));
  g.materials.forEach(
    (m, i) => (m.pbrMetallicRoughness.baseColorTexture.index = i),
  );
  fs.writeFileSync("assets/" + name + ".json", JSON.stringify(g));
}
for (let n of ["Male", "Female"])
  pack(n, "Base Characters/Godot - UE/Superhero_" + n + "_FullBody");
for (let n of ["SimpleParted", "Long", "Beard"])
  pack(n, "Hairstyles/Origin at 0/glTF (Godot)/Hair_" + n);
let b = fs.readFileSync("assets/motion.glb"),
  end = 20 + b.readUInt32LE(12),
  g = JSON.parse(b.subarray(20, end)),
  clips = {};
function extract(index) {
  let a = g.accessors[index],
    bv = g.bufferViews[a.bufferView];
  return b
    .subarray(end + 8 + bv.byteOffset, end + 8 + bv.byteOffset + bv.byteLength)
    .toString("base64");
}
for (let a of g.animations.filter((a) =>
  /^(Walk_Loop|Idle_Loop|Idle_Talking|Crouch|Jog|Jump_Loop|Sprint|Swim|Sword_Attack|Interact|Sitting_Idle|Punch_Jab)/.test(
    a.name,
  ),
)) {
  clips[a.name] = a.channels.flatMap((c) => {
    let t = c.target,
      n = g.nodes[t.node].name,
      s = a.samplers[c.sampler];
    if (
      !n ||
      /index|ring|middle|thumb|pinky|leaf/.test(n) ||
      !(t.path === "rotation" || (t.path === "translation" && n === "pelvis"))
    )
      return [];
    return [[n, t.path === "rotation", extract(s.input), extract(s.output)]];
  });
}
fs.writeFileSync("assets/clips.json", JSON.stringify(clips));
