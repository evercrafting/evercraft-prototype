(() => {
  "use strict";

  const seconds = 7;
  const vertexSource = `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = vec2(position.x + 1.0, 1.0 - position.y) * 0.5;
      gl_Position = vec4(position, 0.0, 1.0);
    }
  `;
  const fragmentSource = `
    precision mediump float;
    uniform sampler2D artwork;
    uniform float beat;
    varying vec2 uv;

    float patch(vec2 p, vec2 center, vec2 radius) {
      return 1.0 - smoothstep(0.30, 1.0, length((p - center) / radius));
    }

    vec2 bird(vec2 p, vec2 center, vec2 radius, float phase, float settle) {
      float flight = 1.0 - smoothstep(0.0, 0.92, beat);
      vec2 travel = vec2(-0.026, 0.018) * flight;
      float weight = patch(p, center + travel, radius);
      float flap = sin(beat * 49.0 + phase);
      vec2 wing = vec2(0.0, abs(p.x - center.x - travel.x) * flap * 0.84 * settle);
      return weight * (travel + wing);
    }

    void main() {
      vec2 p = uv;
      float falloff = 1.0 - smoothstep(0.68, 0.98, beat);
      float arrive = 1.0 - smoothstep(0.0, 0.9, beat);

      // Two sky regions drift by different amounts. The fortress stays still.
      if (p.x < 0.43 && p.y < 0.65) {
        float upper = patch(p, vec2(0.13, 0.17), vec2(0.32, 0.41));
        float wisp = patch(p, vec2(0.105, 0.54), vec2(0.23, 0.17));
        p += (upper * vec2(0.061, -0.026) + wisp * vec2(-0.026, 0.015)) * arrive;
      }

      // The actual birds in the picture move in clusters and fold their wings.
      if (uv.x > 0.20 && uv.y > 0.44 && uv.y < 0.80) {
        vec2 flock = vec2(0.0);
        flock += bird(uv, vec2(0.282, 0.532), vec2(0.064, 0.052), 0.0, falloff);
        flock += bird(uv, vec2(0.352, 0.518), vec2(0.059, 0.062), 1.7, falloff);
        flock += bird(uv, vec2(0.455, 0.575), vec2(0.036, 0.059), 2.4, falloff);
        flock += bird(uv, vec2(0.822, 0.548), vec2(0.033, 0.038), 1.2, falloff);
        flock += bird(uv, vec2(0.757, 0.596), vec2(0.034, 0.033), 2.9, falloff);
        flock += bird(uv, vec2(0.877, 0.639), vec2(0.037, 0.052), 4.2, falloff);
        flock += bird(uv, vec2(0.921, 0.585), vec2(0.034, 0.036), 0.8, falloff);
        flock += bird(uv, vec2(0.796, 0.651), vec2(0.059, 0.043), 3.5, falloff);
        p -= flock;
      }

      // Ease the horse left into its painted position, with alternating steps.
      if (uv.x > 0.65 && uv.x < 0.85 && uv.y > 0.64 && uv.y < 0.86) {
        vec2 travel = vec2(0.022, 0.006) * arrive;
        vec2 local = uv - travel;
        float rider = patch(local, vec2(0.721, 0.766), vec2(0.071, 0.117));
        float stride = sin(beat * 34.0) * falloff;
        float legFlex = smoothstep(0.782, 0.832, local.y);
        float foreleg = patch(local, vec2(0.703, 0.817), vec2(0.030, 0.048));
        float hindleg = patch(local, vec2(0.743, 0.815), vec2(0.032, 0.049));
        vec2 gait = vec2(stride * 0.004 * (foreleg - hindleg) * legFlex,
                        -abs(stride) * 0.0022 * rider * (1.0 - legFlex));
        float silk = patch(local, vec2(0.748, 0.748), vec2(0.035, 0.043))
          * smoothstep(0.720, 0.770, local.x);
        vec2 cape = vec2(sin(beat * 31.0 - local.x * 40.0) * 0.002,
                        sin(beat * 29.0 - local.x * 80.0) * 0.007) * silk * falloff;
        p -= rider * travel + gait + cape;
      }

      gl_FragColor = texture2D(artwork, clamp(p, vec2(0.0), vec2(1.0)));
    }
  `;

  function prepare(canvas, photo) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
    if (!gl) return null;
    const shaders = [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]].map(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    });
    const program = gl.createProgram();
    shaders.forEach(shader => gl.attachShader(program, shader));
    gl.linkProgram(program);
    shaders.forEach(shader => gl.deleteShader(shader));
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }

    gl.useProgram(program);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
    const beat = gl.getUniformLocation(program, "beat");

    return {
      paint(progress) {
        const photoWidth = photo.clientWidth;
        const photoHeight = photo.clientHeight;
        if (!photoWidth || !photoHeight) return false;
        const ratio = Math.min(devicePixelRatio || 1, 1.75, 1100 / photoWidth);
        const width = Math.max(1, Math.round(photoWidth * ratio));
        const height = Math.max(1, Math.round(photoHeight * ratio));
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        gl.viewport(0, 0, width, height);
        gl.uniform1f(beat, progress);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        return !gl.isContextLost();
      },
      close() {
        gl.deleteBuffer(quad);
        gl.deleteTexture(texture);
        gl.deleteProgram(program);
      },
    };
  }

  window.playHomeArtworkLanding = function (photo) {
    const canvas = document.createElement("canvas");
    canvas.className = "home-artwork-landing";
    canvas.setAttribute("aria-hidden", "true");
    let renderer;
    try {
      renderer = prepare(canvas, photo);
      if (!renderer) return false;
      if (!renderer.paint(0)) {
        renderer.close();
        return false;
      }
    } catch {
      renderer?.close();
      return false;
    }

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const started = performance.now();
    let frame;
    let lastPaint = -Infinity;
    function stop() {
      cancelAnimationFrame(frame);
      canvas.remove();
      renderer.close();
    }
    function present(now) {
      const progress = (now - started) / (seconds * 1000);
      if (!photo.isConnected || document.hidden || reduced.matches || progress >= 1) return stop();
      if (now - lastPaint >= 31) {
        lastPaint = now;
        if (!renderer.paint(progress)) return stop();
      }
      frame = requestAnimationFrame(present);
    }
    photo.after(canvas);
    frame = requestAnimationFrame(present);
    return true;
  };
})();
