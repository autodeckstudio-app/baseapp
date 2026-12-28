// The few lines every drawn surface on the website shares. Each one is a single triangle over the whole canvas.
const EVERYWHERE = "attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}";

/** Compiles the picture-maker and makes it the current one. Throws when the phone cannot run it. */
export function program(gl: WebGLRenderingContext, fragment: string): WebGLProgram {
  const p = gl.createProgram()!;
  for (const [kind, text] of [[gl.VERTEX_SHADER, EVERYWHERE], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const s = gl.createShader(kind)!;
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, "a");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("cannot draw here");
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return p;
}
export const uniforms = (gl: WebGLRenderingContext, p: WebGLProgram, names: string[]): Record<string, WebGLUniformLocation | null> => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
export const triangle = (gl: WebGLRenderingContext): void => gl.drawArrays(gl.TRIANGLES, 0, 3);

/** Puts a picture into one of the shader's slots. */
export function texture(gl: WebGLRenderingContext, slot: number, source: TexImageSource, how: { repeat?: boolean; flip?: boolean; small?: boolean } = {}): WebGLTexture {
  const t = gl.createTexture()!, wrap = how.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.activeTexture(gl.TEXTURE0 + slot);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, how.small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!how.flip);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
  if (how.small) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}
/** A picture that is ready to draw the moment it is used. */
export async function picture(src: string): Promise<HTMLImageElement> {
  const i = new Image();
  i.src = src;
  await i.decode();
  return i;
}
