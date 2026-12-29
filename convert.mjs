import { NodeIO } from "@gltf-transform/core";
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
} from "@gltf-transform/extensions";
import {
  prune,
  textureCompress,
  simplify,
  weld,
} from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const faces = ["arjun_smart", "priya_casual", "daniel_formal", "aisha_formal"];
for (let id of process.argv.slice(2)) {
  let face = faces.includes(id);
  let doc = await io.read(
      face ? "field/" + id + ".glb" : "field/" + id + "/model.gltf",
    ),
    root = doc.getRoot();
  if (face) {
    let mesh = root
      .listMeshes()
      .find((m) =>
        m.listPrimitives()[0].getMaterial().getName().includes("head"),
      );
    let p = mesh.listPrimitives()[0],
      names = mesh.getExtras().targetNames;
    console.log(id, names?.length);
    let idx = names
      .map((n, i) =>
        /eyeBlink|jawOpen|mouthSmile|browInnerUp|mouthFunnel/.test(n) ? i : -1,
      )
      .filter((i) => i >= 0);
    p.listTargets().forEach((t, i) => {
      if (!idx.includes(i)) p.removeTarget(t);
    });
    p.setAttribute("WEIGHTS_0", null);
    p.setAttribute("JOINTS_0", null);
    mesh.setWeights(idx.map(() => 0));
    mesh.setExtras({ targetNames: idx.map((i) => names[i]) });
    root.listNodes().forEach((n) => n.dispose());
    root.listAnimations().forEach((a) => a.dispose());
    root.listSkins().forEach((a) => a.dispose());
    root.listScenes()[0].addChild(doc.createNode(id).setMesh(mesh));
    await doc.transform(prune());
  } else if (id === "island_tree_01")
    await doc.transform(
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio: 0.035, error: 0.014 }),
    );
  await doc.transform(
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      resize: [768, 768],
      quality: 83,
    }),
  );
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await (
    await import("node:fs/promises")
  ).writeFile("field/" + id + ".pack", await io.writeBinary(doc));
}
