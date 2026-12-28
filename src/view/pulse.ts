/**
 * Does the card still draw? Safari does not say when it has stopped the graphics: no event, no error, everything just
 * stays dark. So now and then one dot is drawn, another brightness each time, and looked at when it is there.
 * Nothing ever waits for it.
 */
export class Pulse {
  private eye: WebGLFramebuffer;
  private buf: WebGLBuffer;
  private px = new Uint8Array(4);
  private n = 0;
  private want = 0;
  private missed = 0;
  private next = 0;
  private sync: WebGLSync | null = null;

  private dot: WebGLRenderbuffer;

  constructor(private gl: WebGL2RenderingContext) {
    const dot = (this.dot = gl.createRenderbuffer()!);
    this.eye = gl.createFramebuffer()!;
    this.buf = gl.createBuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, dot);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.eye);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, dot);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buf);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  }

  /** Called after each picture. Says no after two dots in a row that never came. */
  beats(now: number): boolean {
    const { gl, px } = this;
    if (this.sync) {
      const s = gl.clientWaitSync(this.sync, 0, 0);
      if (s === gl.TIMEOUT_EXPIRED && now < this.next) return true;
      gl.deleteSync(this.sync);
      this.sync = null;
      px.fill(0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buf);
      if (s !== gl.TIMEOUT_EXPIRED) gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      this.missed = Math.abs(px[0] - this.want) < 2 ? 0 : this.missed + 1;
      if (this.missed) this.next = now + 400;
      return this.missed < 2;
    }
    if (now < this.next) return true;
    this.next = now + 2500;
    this.want = 40 + ((this.n++ * 37) % 200);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.eye);
    gl.clearColor(this.want / 255, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buf);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return true;
  }
  dispose() {
    const { gl } = this;
    if (this.sync) gl.deleteSync(this.sync);
    this.sync = null;
    gl.deleteFramebuffer(this.eye);
    gl.deleteRenderbuffer(this.dot);
    gl.deleteBuffer(this.buf);
  }
  /** Something is still to be looked at. */
  get waiting() {
    return !!this.sync || this.missed > 0;
  }
}
