import { test } from "node:test";
import assert from "node:assert/strict";
import { Matrix4, Vector3 } from "three";
import { makeModel } from "../src/scene.js";

test("The book and flying crane stay inside the frame throughout the drag range", () => {
  const { scene, camera, pose } = makeModel(0);
  const p = new Vector3(),
    m = new Matrix4();
  camera.updateMatrixWorld();
  const view = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const bounds = [0, 0];
  for (const yaw of [-1.08, -0.85, -0.62, -0.4, -0.19, 0, 0.21, 0.4, 0.61, 0.85, 1.08]) {
    for (const pitch of [-0.16, 0.015, 0.17]) {
      for (let i = -1; i < 48; i++) {
        pose(yaw, pitch, Math.max(0, i) / 48, i < 0);
        scene.updateMatrixWorld();
        scene.traverse((node) => {
          if (!node.isMesh) return;
          const pos = node.geometry.attributes.position;
          // The atlas below the bird doesn't change during a flight.
          if (i >= 0 && pos.count > 1000) return;
          m.multiplyMatrices(view, node.matrixWorld);
          for (let j = 0; j < pos.count; j++) {
            p.fromBufferAttribute(pos, j).applyMatrix4(m);
            bounds[0] = Math.max(bounds[0], Math.abs(p.x));
            bounds[1] = Math.max(bounds[1], Math.abs(p.y));
          }
        });
      }
    }
  }
  assert.ok(
    bounds.every((x) => x < 0.99),
    JSON.stringify(bounds),
  );
});
test("The three lighting choices use the same geometry and distinct vertex colors", () => {
  const atlases = [0, 1, 2].map((mode) => {
    const { scene } = makeModel(mode);
    let atlas;
    scene.traverse((o) => {
      if (o.isMesh && o.geometry.attributes.position.count > 1000) atlas = o.geometry.attributes;
    });
    return atlas;
  });
  for (const a of atlases.slice(1)) {
    assert.deepEqual(atlases[0].position.array, a.position.array);
    assert.notDeepEqual(atlases[0].color.array, a.color.array);
  }
});
