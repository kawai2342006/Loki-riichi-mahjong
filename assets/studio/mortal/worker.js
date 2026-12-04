// The worker loads the original Mortal model from adjacent static assets.
importScripts("./ort.wasm.min.js");

let session, encoder;
let queue = Promise.resolve();
const modelParts = [["mortal-s42-v4.part1.bin", 22020096], ["mortal-s42-v4.part2.bin", 21653329]];

async function readAsset(path) {
  const response = await fetch(path);
  if (!response.ok) throw Error(`Failed to load ${path} (HTTP ${response.status})`);
  return response.arrayBuffer();
}

async function readModel() {
  const model = new Uint8Array(modelParts.reduce((size, [, bytes]) => size + bytes, 0));
  let offset = 0;
  for (const [path, size] of modelParts) {
    const part = await readAsset(path);
    if (part.byteLength !== size) throw Error(`Invalid model part: ${path}`);
    model.set(new Uint8Array(part), offset);
    offset += size;
  }
  return model;
}

async function loadModel() {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmPaths = {
    mjs: new URL("./ort-wasm-simd-threaded.mjs", self.location.href).href,
    wasm: new URL("./ort-wasm-simd-threaded.wasm", self.location.href).href
  };
  const [instance, model] = await Promise.all([
    readAsset("./encoder.wasm").then(bytes => WebAssembly.instantiate(bytes)),
    readModel().then(bytes => ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] }))
  ]);
  encoder = instance.instance.exports;
  session = model;
  self.postMessage({ ready: true });
}

async function evaluate(events, selectKan, seat) {
  const input = new TextEncoder().encode(JSON.stringify(events));
  const ptr = encoder.reserve_input(input.length);
  new Uint8Array(encoder.memory.buffer, ptr, input.length).set(input);
  const count = encoder.encode(Number(selectKan), seat);
  if (!count) {
    const error = new Uint8Array(encoder.memory.buffer, encoder.error_ptr(), encoder.error_length());
    throw Error(new TextDecoder().decode(error));
  }
  const observation = new Float32Array(encoder.memory.buffer, encoder.observation_ptr(), count).slice();
  const mask = new Uint8Array(encoder.memory.buffer, encoder.mask_ptr(), 46).slice();
  if (!mask.some(Boolean)) return Array(46).fill(null);
  const { q } = await session.run({
    obs: new ort.Tensor("float32", observation, [1, 1012, 34]),
    mask: new ort.Tensor("bool", mask, [1, 46])
  });
  return Array.from(q.data, (value, index) => mask[index] && Number.isFinite(value) ? value : null);
}

self.onmessage = ({ data }) => {
  if (data.init) {
    queue = loadModel().catch(error => {
      self.postMessage({ startupError: error?.message || String(error) });
    });
    return;
  }
  queue = queue.then(async () => {
    try {
      if (!session) throw Error("Mortal session is unavailable");
      const seat = data.seat ?? 0;
      const q = await evaluate(data.events, false, seat);
      const kanQ = data.kan && Number.isFinite(q[42]) ? await evaluate(data.events, true, seat) : null;
      self.postMessage({ id: data.id, q, kanQ });
    } catch (error) {
      self.postMessage({ id: data.id, error: error?.message || String(error) });
    }
  });
};
