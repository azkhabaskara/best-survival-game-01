// Lanternfall — keyboard + mouse input. Real input from the browser, plus a
// script override that shots.js / the autopilot can drive instead.
export function createInput(canvas) {
  const keys = new Set();
  // Edge set: keys pressed since the last endFrame (ignores key auto-repeat).
  const edges = new Set();
  const mouse = { x: 640, y: 360, down: false, clicked: false, clickX: 0, clickY: 0 };
  // Scripted input replaces real input while set:
  // { moveX, moveY, attack, gather, use, craft, pause, confirm, select }
  let script = null;

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat && !keys.has(e.code)) edges.add(e.code);
    keys.add(e.code);
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.down = true;
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }
  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  function axis() {
    if (script && (script.moveX !== undefined || script.moveY !== undefined)) {
      return { x: script.moveX || 0, y: script.moveY || 0 };
    }
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 0) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  function pressed(code) {
    if (script && script[code] !== undefined) return !!script[code];
    return keys.has(code);
  }

  return {
    keys,
    mouse,
    get script() {
      return script;
    },
    setScript(next) {
      script = next;
    },
    clearScript() {
      script = null;
    },
    axis,
    // Edge-triggered actions: true only on the frame the key/click happened.
    edgePressed(code) {
      if (script && script[code] !== undefined) return !!script[code];
      return edges.has(code);
    },
    attackPressed() {
      if (script && script.attack) return true;
      return mouse.clicked;
    },
    gatherPressed() {
      if (script && script.gather) return true;
      return keys.has('KeyE');
    },
    usePressed() {
      if (script && script.use) return true;
      return keys.has('KeyF');
    },
    craftPressed() {
      if (script && script.craft) return true;
      return keys.has('KeyC');
    },
    pausePressed() {
      if (script && script.pause) return true;
      return keys.has('KeyP') || keys.has('Escape');
    },
    confirmPressed() {
      if (script && script.confirm) return true;
      return keys.has('Space') || keys.has('Enter');
    },
    numberPressed() {
      if (script && script.select !== undefined) return script.select;
      for (let n = 1; n <= 8; n++) {
        if (keys.has(`Digit${n}`)) return n - 1;
      }
      return -1;
    },
    recipePressed() {
      if (script && script.recipe !== undefined) return script.recipe;
      for (let n = 1; n <= 5; n++) {
        if (keys.has(`Digit${n}`)) return n - 1;
      }
      return -1;
    },
    // Call once per frame after the world consumed the inputs.
    endFrame() {
      mouse.clicked = false;
      edges.clear();
      if (script) {
        script.attack = false;
        script.gather = false;
        script.use = false;
        script.craft = false;
        script.pause = false;
        script.confirm = false;
        script.recipe = undefined;
        script.select = undefined;
      }
    },
  };
}
