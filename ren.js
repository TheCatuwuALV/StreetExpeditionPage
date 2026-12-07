(() => {
  const canvas = document.getElementById("ren-canvas");
  const stage = document.getElementById("pista-ren");
  const button = document.getElementById("bailar");
  const buttonIcon = button.querySelector(".icon");
  const buttonText = button.querySelector("span:last-child");
  const caption = document.getElementById("movimiento-ren");
  const progress = stage.querySelector(".dance-progress span");
  const context = canvas.getContext("2d");
  if (!context) {
    caption.textContent = "Animación no disponible";
    return;
  }

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const sequence = [
    { start: 0, label: "T-pose", move: "pose" },
    { start: 1.95, label: "Pasos random", move: "freestyle" },
    { start: 5.15, label: "Griddy", move: "griddy" },
  ];
  const duration = 9.8;
  const tau = 2 * Math.PI;

  const colors = {
    hood: [245, 180, 30],
    coat: [242, 169, 25],
    sleeve: [224, 143, 20],
    sleevesLight: [255, 192, 42],
    black: [25, 35, 54],
    dark: [34, 49, 70],
    pants: [40, 52, 75],
    boot: [23, 32, 48],
    visor: [9, 158, 234],
    cyan: [54, 228, 249],
    ice: [163, 248, 255],
    tape: [255, 230, 135],
  };
  const outline = [
    [-1, -.65], [-.66, -1], [.66, -1], [1, -.65],
    [1, .65], [.66, 1], [-.66, 1], [-1, .65],
  ];
  const light = [-.48, .78, .40];
  const tilt = .19;
  const viewDistance = 7.1;

  let width = 1;
  let height = 1;
  let scale = 1;
  let inView = false;
  let previousFrame = null;
  let animationFrame = null;
  let elapsed = 0;
  let state = "idle";
  let hasStarted = false;

  const add = (a, b) => a.map((value, index) => value + b[index]);
  const sub = (a, b) => a.map((value, index) => value - b[index]);
  const mul = (v, number) => v.map((value) => value * number);
  const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => mul(v, 1 / (Math.hypot(...v) || 1));
  const mix = (a, b, portion) => a + (b - a) * portion;
  const smooth = (value) => {
    const limited = Math.max(0, Math.min(1, value));
    return limited * limited * (3 - 2 * limited);
  };

  function rotateX([x, y, z], angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return [x, y * cosine - z * sine, y * sine + z * cosine];
  }

  function rotateY([x, y, z], angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return [x * cosine + z * sine, y, -x * sine + z * cosine];
  }

  function rotateZ([x, y, z], angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return [x * cosine - y * sine, x * sine + y * cosine, z];
  }

  function project([x, y, z]) {
    const cameraScale = scale * viewDistance / (viewDistance - z);
    return [width * .5 + x * cameraScale, height * .86 - y * cameraScale];
  }

  function floorPoint(x, z) {
    return project(rotateX([x, 0, z], tilt));
  }

  function path(points) {
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
  }

  function ringOnFloor(radius, color, lineWidth) {
    const points = Array.from({ length: 49 }, (_, index) => {
      const angle = index / 48 * tau;
      return floorPoint(Math.cos(angle) * radius, Math.sin(angle) * radius);
    });
    path(points);
    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    context.stroke();
  }

  function drawFloor(playing, time) {
    context.lineWidth = 1;
    context.strokeStyle = "#85b3e01e";
    for (let index = -6; index <= 6; index++) {
      path([floorPoint(index * .64, -4.1), floorPoint(index * .64, 2)]);
      context.stroke();
    }
    for (let index = -7; index <= 3; index++) {
      path([floorPoint(-5.2, index * .56), floorPoint(5.2, index * .56)]);
      context.stroke();
    }

    const [x, y] = floorPoint(0, 0);
    context.save();
    context.translate(x, y);
    context.scale(1, .21);
    const glow = context.createRadialGradient(0, 0, 0, 0, 0, scale * 2.2);
    glow.addColorStop(0, "#2bd4ec40");
    glow.addColorStop(.65, "#6636b22c");
    glow.addColorStop(1, "#6636b200");
    context.fillStyle = glow;
    context.fillRect(-scale * 2.2, -scale * 2.2, scale * 4.4, scale * 4.4);
    context.restore();

    ringOnFloor(1.55, "#63d8f576", 1.1);
    ringOnFloor(1.9, "#a158a452", 1);
    if (playing) {
      const pulse = (time * .81) % 1;
      ringOnFloor(.8 + pulse * 1.15, `rgba(255, 103, 180, ${.5 * (1 - pulse)})`, 2);
    }
  }

  function createRenderer() {
    const surfaces = [];

    function face(vertices, color, emissive = false) {
      const view = vertices.map((point) => rotateX(point, tilt));
      const normal = unit(cross(sub(view[1], view[0]), sub(view[2], view[0])));
      if (dot(normal, sub([0, 0, viewDistance], view[0])) <= 0) return;
      const depth = view.reduce((sum, point) => sum + point[2], 0) / view.length;

      const brightness = .64 + .42 * Math.max(0, dot(normal, light)) + .08 * Math.max(0, normal[2]);
      const teal = Math.max(0, -normal[0]) * 12;
      const magenta = Math.max(0, normal[0]) * 14;
      const shaded = [color[0] * brightness + magenta, color[1] * brightness + teal, color[2] * brightness + teal + magenta];
      const rgb = (emissive ? color : shaded).map((value) => Math.min(255, Math.round(value)));
      surfaces.push({ depth, rgb, points: view.map(project) });
    }

    // Cada anillo indica altura, semiancho, semiprofundidad y desplazamiento frontal.
    function solid(transform, origin, profiles, color, emissive = false) {
      const rings = profiles.map(([y, xSize, zSize, zCenter = 0]) => outline.map(([x, z]) => {
        return transform(add(origin, [x * xSize, y, z * zSize + zCenter]));
      }));

      face(rings[0], color, emissive);
      face([...rings.at(-1)].reverse(), color, emissive);
      for (let row = 1; row < rings.length; row++) {
        const base = rings[row - 1];
        const top = rings[row];
        for (let side = 0; side < outline.length; side++) {
          const next = (side + 1) % outline.length;
          const shade = (side % 3 === 0 ? .92 : 1);
          face([base[side], top[side], top[next], base[next]], mul(color, shade), emissive);
        }
      }
    }

    function block(transform, origin, size, color, emissive = false) {
      const [x, y, z] = mul(size, .5);
      solid(transform, origin, [[-y, x, z], [y, x, z]], color, emissive);
    }

    function limb(start, end, width, depth, color) {
      const direction = unit(sub(end, start));
      const reference = Math.abs(direction[2]) > .94 ? [0, 1, 0] : [0, 0, 1];
      const across = unit(cross(direction, reference));
      const forward = cross(across, direction);
      const length = Math.hypot(...sub(end, start));
      const transform = ([x, y, z]) => add(start, add(mul(across, x), add(mul(direction, y), mul(forward, z))));
      solid(transform, [0, 0, 0], [
        [0, width * .36, depth * .4],
        [Math.min(.09, length * .25), width * .5, depth * .5],
        [length, width * .43, depth * .43],
      ], color);
    }

    function render() {
      surfaces.sort((a, b) => a.depth - b.depth);
      context.lineJoin = "round";
      for (const { points, rgb } of surfaces) {
        path(points);
        context.closePath();
        context.fillStyle = `rgb(${rgb.join(" ")})`;
        context.strokeStyle = context.fillStyle;
        context.lineWidth = .7;
        context.stroke();
        context.fill();
      }
    }

    return { block, solid, limb, face, render };
  }

  function getPose(move, time) {
    const arms = (getElbow, getHand) => [-1, 1].map((side) => ({
      elbow: getElbow(side),
      hand: getHand(side),
    }));
    const feet = (getFoot) => [-1, 1].map(getFoot);
    const beat = tau * time * 1.74;
    const swing = Math.sin(beat);
    const bounce = Math.abs(swing);

    if (move === "pose") {
      return { x: 0, height: 1.11, yaw: .08 + Math.sin(time * 1.7) * .12, sway: 0, dip: 0, nod: -.035,
        arms: arms((side) => [side * .65, .84, .01], (side) => [side * 1.02, .84, .015]),
        feet: feet((side) => [side * .25, .135, .03 * side]),
      };
    }
    if (move === "freestyle") {
      return { x: .22 * Math.sin(beat * .5), height: 1.04 + bounce * .11, yaw: .12 + .5 * Math.sin(beat * .45),
        sway: swing * .17, dip: .025, nod: -swing * .12,
        arms: arms(
          (side) => [side * (.59 + .10 * swing * side), .57 + .21 * swing * side, .16],
          (side) => [side * (.92 - .24 * swing * side), .79 + .39 * swing * side, .3],
        ),
        feet: feet((side) => [side * (.26 + .13 * bounce), .135 + .19 * Math.max(0, swing * side), .06 + .23 * swing * side]),
      };
    }
    if (move === "griddy") {
      return { x: .19 * Math.sin(beat * .55), height: 1.015 + bounce * .12, yaw: .19 + .3 * Math.sin(beat * .26),
        sway: swing * .13, dip: .16, nod: Math.sin(beat + .4) * .13,
        arms: arms(
          (side) => [side * .50, .53 + .17 * swing * side, .27],
          (side) => [side * (.26 + .08 * bounce), .92 + .28 * swing * side, .43 + .12 * swing * side],
        ),
        feet: feet((side) => [side * .24, .135 + .24 * Math.max(0, swing * side), .09 + .42 * swing * side]),
      };
    }
    return { x: .03, height: 1.08, yaw: .40, sway: -.05, dip: 0, nod: .02,
      arms: arms((side) => [side * .45, .51, .065], (side) => [side * .43, .20, .12]),
      feet: feet((side) => [side * .22, .135, .02 - .1 * side]),
    };
  }

  function blendPose(first, second, portion) {
    const blendVector = (a, b) => a.map((value, index) => mix(value, b[index], portion));
    return {
      x: mix(first.x, second.x, portion),
      height: mix(first.height, second.height, portion),
      yaw: mix(first.yaw, second.yaw, portion),
      sway: mix(first.sway, second.sway, portion),
      dip: mix(first.dip, second.dip, portion),
      nod: mix(first.nod, second.nod, portion),
      arms: first.arms.map((arm, index) => ({
        elbow: blendVector(arm.elbow, second.arms[index].elbow),
        hand: blendVector(arm.hand, second.arms[index].hand),
      })),
      feet: first.feet.map((foot, index) => blendVector(foot, second.feet[index])),
    };
  }

  function drawRen(pose) {
    const mesh = createRenderer();
    const base = (point) => add(rotateY(point, pose.yaw), [pose.x, 0, 0]);
    const torso = (point) => base(add(rotateZ(rotateX(point, pose.dip), pose.sway), [0, pose.height, 0]));
    const head = (point) => torso(add(rotateX(point, pose.nod), [0, 1.06, .025]));
    const [shadowX, shadowY] = floorPoint(pose.x, 0);

    context.save();
    context.translate(shadowX, shadowY);
    context.scale(1, .25);
    const shadow = context.createRadialGradient(0, 0, 0, 0, 0, scale * .83);
    shadow.addColorStop(0, "#000812f3");
    shadow.addColorStop(1, "#00081200");
    context.fillStyle = shadow;
    context.fillRect(-scale, -scale, scale * 2, scale * 2);
    context.restore();

    mesh.solid(torso, [0, 0, 0], [
      [-.10, .33, .251], [.10, .34, .244], [.56, .31, .25], [.79, .40, .25], [.89, .33, .20],
    ], colors.coat);
    mesh.block(torso, [0, .065, .001], [.64, .075, .506], colors.black);
    mesh.block(torso, [0, .475, .258], [.031, .66, .025], colors.black);

    // Mochila y tirantes del repartidor.
    mesh.solid(torso, [0, .47, -.32], [
      [-.42, .33, .20], [-.33, .39, .24], [.30, .38, .24], [.39, .31, .20],
    ], colors.dark);
    for (const side of [-1, 1]) {
      mesh.block(torso, [side * .376, .37, -.312], [.042, .47, .27], colors.cyan, true);
      mesh.block(torso, [side * .22, .58, .243], [.072, .45, .043], colors.black);
      mesh.block(torso, [side * .222, .55, .27], [.05, .11, .021], colors.dark);
    }
    mesh.block(torso, [0, .48, -.566], [.55, .065, .025], colors.cyan, true);
    mesh.block(torso, [0, .47, .272], [.41, .06, .04], colors.black);
    mesh.block(torso, [.045, .47, .298], [.09, .08, .017], colors.dark);

    // Capucha dorada, casco de caras planas y visor continuo.
    mesh.solid(head, [0, .19, 0], [
      [-.29, .23, .226], [-.16, .343, .282], [.165, .378, .30], [.31, .27, .232], [.37, .122, .13],
    ], colors.hood);
    mesh.solid(head, [0, .192, .139], [
      [-.245, .175, .147], [-.115, .272, .204], [.132, .28, .216], [.252, .207, .167],
    ], colors.black);
    mesh.solid(head, [0, .225, .156], [
      [-.089, .265, .231], [-.012, .285, .248], [.047, .285, .248], [.072, .256, .224],
    ], colors.visor, true);
    mesh.block(head, [-.09, .261, .402], [.19, .024, .015], colors.ice, true);
    mesh.block(head, [.143, .255, .402], [.13, .017, .014], colors.cyan, true);

    for (const [index, side] of [-1, 1].entries()) {
      const arm = pose.arms[index];
      const shoulder = torso([side * .31, .79, .011]);
      const elbow = torso(arm.elbow);
      const hand = torso(arm.hand);
      mesh.limb(shoulder, elbow, .278, .272, colors.sleeve);
      mesh.limb(elbow, hand, .235, .227, colors.sleevesLight);
      mesh.limb(add(elbow, mul(sub(hand, elbow), .72)), hand, .238, .225, colors.tape);
      mesh.block(torso, arm.hand, [.185, .18, .19], colors.black);

      const foot = pose.feet[index];
      const hip = [side * .178, -.02, 0];
      const knee = [
        mix(hip[0], foot[0], .46),
        mix(pose.height, foot[1], .54),
        .10 + foot[2] * .48,
      ];
      mesh.limb(torso(hip), base(knee), .295, .295, colors.pants);
      mesh.limb(base(knee), base(foot), .24, .24, colors.dark);
      const boot = add(foot, [0, -.02, .057]);
      mesh.block(base, boot, [.264, .23, .428], colors.boot);
      mesh.block(base, add(boot, [0, -.075, .002]), [.274, .047, .433], colors.dark);
      mesh.block(base, add(boot, [0, -.051, .217]), [.13, .02, .012], colors.cyan, true);
    }

    mesh.render();
  }

  function currentMoveIndex() {
    return sequence.findLastIndex((step) => step.start <= elapsed);
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    const dancing = state === "playing" || state === "paused";
    drawFloor(dancing, elapsed);
    if (!dancing) {
      drawRen(getPose("idle", 0));
      return;
    }

    const index = currentMoveIndex();
    const step = sequence[index];
    const fromMove = sequence[index - 1]?.move ?? "idle";
    const entered = smooth((elapsed - step.start) / .29);
    const ending = smooth((elapsed - (duration - .38)) / .38);
    const pose = blendPose(getPose(fromMove, elapsed), getPose(step.move, elapsed), entered);
    drawRen(blendPose(pose, getPose("idle", 0), ending));
  }

  function updateControls() {
    let title = "Haz bailar a Ren";
    let label = "Fuera de turno";
    const active = state === "playing";
    if (active || state === "paused") {
      title = active ? "Pausar baile" : "Continuar baile";
      const move = sequence[currentMoveIndex()].label;
      label = active ? move : `En pausa · ${move}`;
    } else if (state === "finished") {
      title = "Repetir baile";
      label = "Fin del baile";
    }

    if (buttonText.textContent !== title) buttonText.textContent = title;
    if (caption.textContent !== label) caption.textContent = label;
    buttonIcon.classList.toggle("icon-pause", active);
    buttonIcon.classList.toggle("icon-play", !active);
    progress.style.transform = `scaleX(${elapsed / duration})`;
  }

  function tick(timestamp) {
    animationFrame = null;
    if (previousFrame !== null) elapsed = Math.min(duration, elapsed + (timestamp - previousFrame) / 1000);
    previousFrame = timestamp;

    if (elapsed >= duration) state = "finished";
    draw();
    updateControls();
    syncAnimation();
  }

  function syncAnimation() {
    if (state === "playing" && inView && !document.hidden) {
      if (animationFrame === null) animationFrame = requestAnimationFrame(tick);
    } else {
      if (animationFrame !== null) cancelAnimationFrame(animationFrame);
      animationFrame = null;
      previousFrame = null;
    }
  }

  function startDance() {
    if (state !== "paused") elapsed = 0;
    hasStarted = true;
    state = "playing";
    updateControls();
    syncAnimation();
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width || 1;
    height = bounds.height || 1;
    scale = Math.min(height * .263, width * .23);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }

  button.addEventListener("click", () => {
    if (state === "playing") {
      state = "paused";
      updateControls();
      syncAnimation();
    } else {
      if (!inView) stage.scrollIntoView({ block: "nearest" });
      startDance();
    }
  });
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches && state === "playing") {
      state = "paused";
      updateControls();
      syncAnimation();
    }
  });

  new ResizeObserver(resize).observe(canvas);
  document.addEventListener("visibilitychange", syncAnimation);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting && entry.intersectionRatio >= .35;
    if (!hasStarted && inView && !reducedMotion.matches) startDance();
    else syncAnimation();
  }, { threshold: .35 }).observe(stage);

  button.hidden = false;
  resize();
  updateControls();
})();
