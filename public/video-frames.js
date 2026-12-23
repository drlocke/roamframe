/** Canvas pictures as the video frames an encoder gets.
 *
 * A canvas is RGB. Left to themselves, browsers turn it into video in different
 * ways: some in full range, some in limited range, with different colour tags.
 * Players and Instagram's own processing do not all honour these, and the film
 * comes out paler or darker than its preview. So the conversion happens here,
 * the same everywhere: limited-range BT.709 with 4:2:0 chroma, as every phone
 * camera records it. */
const COLOR_SPACE = Object.freeze({
  primaries: "bt709",
  transfer: "bt709",
  matrix: "bt709",
  fullRange: false,
});
const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
// The target holds the planes one after the other, four bytes to a pixel: all
// rows of Y, then of U, then of V. Two rows of a chroma plane share one row.
const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D picture;
uniform ivec2 size;
out vec4 bytes;
vec3 rgb(int x, int y) {
  return texelFetch(picture, clamp(ivec2(x, y), ivec2(0), size - 1), 0).rgb;
}
float luma(int x, int y) {
  return (16.0 + 219.0 * dot(rgb(x, y), vec3(0.2126, 0.7152, 0.0722))) / 255.0;
}
// H.264 places a chroma sample at the left pixel of its pair, between two rows.
float chroma(int x, int y, vec3 weights) {
  vec3 sum = vec3(0.0);
  for (int row = 0; row < 2; row++)
    sum += rgb(x - 1, y + row) + 2.0 * rgb(x, y + row) + rgb(x + 1, y + row);
  return (128.0 + 224.0 * dot(sum / 8.0, weights)) / 255.0;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  int first = at.x * 4;
  if (at.y < size.y) {
    bytes = vec4(luma(first, at.y), luma(first + 1, at.y),
                 luma(first + 2, at.y), luma(first + 3, at.y));
    return;
  }
  int half_ = size.x / 2, row = at.y - size.y, planeRows = size.y / 4;
  bool v = row >= planeRows;
  if (v) row -= planeRows;
  int y = (row * 2 + first / half_) * 2, x = (first % half_) * 2;
  vec3 weights = v ? vec3(0.5, -0.454153, -0.045847)
                   : vec3(-0.114572, -0.385428, 0.5);
  bytes = vec4(chroma(x, y, weights), chroma(x + 2, y, weights),
               chroma(x + 4, y, weights), chroma(x + 6, y, weights));
}`;

/** RGBA pixels as the planes Y, U, V: the same result as the shader's. */
export function planesFromPixels(rgba, width, height, out) {
  const luma = width * height,
    half = width / 2,
    quarter = (half * height) / 2;
  for (let i = 0, p = 0; i < luma; i++, p += 4)
    out[i] =
      16.5 +
      (219 / 255) *
        (0.2126 * rgba[p] + 0.7152 * rgba[p + 1] + 0.0722 * rgba[p + 2]);
  for (let row = 0; row < height / 2; row++)
    for (let column = 0; column < half; column++) {
      const x = column * 2;
      let r = 0,
        g = 0,
        b = 0;
      for (let line = 0; line < 2; line++) {
        const start = (row * 2 + line) * width;
        for (const [at, weight] of [
          [Math.max(0, x - 1), 1],
          [x, 2],
          [x + 1, 1],
        ]) {
          const p = (start + at) * 4;
          r += rgba[p] * weight;
          g += rgba[p + 1] * weight;
          b += rgba[p + 2] * weight;
        }
      }
      const at = luma + row * half + column,
        scale = 224 / 255 / 8;
      out[at] = 128.5 + scale * (-0.114572 * r - 0.385428 * g + 0.5 * b);
      out[at + quarter] =
        128.5 + scale * (0.5 * r - 0.454153 * g - 0.045847 * b);
    }
  return out;
}

class ShaderConverter {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.free = [];
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.canvas.height = 1;
    const gl = (this.gl = this.canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
    }));
    if (!gl) throw new Error("WebGL 2 is unavailable.");
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error("The colour conversion could not be prepared.");
    gl.useProgram(program);
    gl.uniform2i(gl.getUniformLocation(program, "size"), width, height);
    this.picture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.picture);
    this.nearest();
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    const planes = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, planes);
    this.nearest();
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width / 4, height * 1.5);
    gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      planes,
      0,
    );
    gl.activeTexture(gl.TEXTURE0);
    gl.viewport(0, 0, width / 4, height * 1.5);
  }
  nearest() {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }
  /** Starts converting the canvas's picture. The result is ready a little
   * later, so the next picture can be drawn while the graphics card works. */
  start(canvas) {
    const { gl, width, height } = this,
      buffer = this.free.pop() ?? gl.createBuffer();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(
      gl.PIXEL_PACK_BUFFER,
      (width * height * 3) / 2,
      gl.STREAM_READ,
    );
    gl.readPixels(0, 0, width / 4, height * 1.5, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return { buffer, fence };
  }
  async finish({ buffer, fence }, out, pause) {
    const { gl } = this;
    while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) await pause();
    gl.deleteSync(fence);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.free.push(buffer);
    if (gl.isContextLost() || gl.getError())
      throw new Error("The browser lost its graphics context.");
  }
  close() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

const soon = () =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });

/** Turns the pictures of `canvas` into video frames. */
export function frameConverter(canvas) {
  const { width, height } = canvas,
    bytes = (width * height * 3) / 2,
    planes = new Uint8Array(bytes);
  let shader = null;
  try {
    if (width % 8 === 0 && height % 4 === 0)
      shader = new ShaderConverter(width, height);
  } catch {
    // Without WebGL the same conversion runs on the processor, more slowly.
  }
  return {
    /** Takes the picture that is on the canvas now. Drawing can go on at once;
     * `frame` delivers the result. */
    capture() {
      if (shader) return { ...shader.start(canvas), shader };
      return {
        planes: planesFromPixels(
          canvas.getContext("2d").getImageData(0, 0, width, height).data,
          width,
          height,
          new Uint8Array(bytes),
        ),
      };
    },
    /** The captured picture as a VideoFrame with times in seconds, or null when
     * the graphics card lost it: then it has to be drawn and captured again,
     * and from there on the processor converts. */
    async frame(picture, timestamp, duration) {
      if (picture.shader)
        try {
          await picture.shader.finish(picture, planes, soon);
        } catch {
          this.close();
          return null;
        }
      return new VideoFrame(picture.planes ?? planes, {
        format: "I420",
        codedWidth: width,
        codedHeight: height,
        timestamp: Math.round(timestamp * 1e6),
        duration: Math.round(duration * 1e6),
        colorSpace: COLOR_SPACE,
      });
    },
    close() {
      shader?.close();
      shader = null;
    },
  };
}
