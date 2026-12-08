(() => {
  const horizon = 112;
  const learningRate = .16;
  const starts = [{z: -1.32, y: .83}, {z: -.65, y: -.92}];
  const critical = 2 / (3 * Math.sqrt(3));
  const spanZ = 1.55, spanY = 1.10, floor = -.98;
  const widthCells = 40, depthCells = 24;
  const levels = [-.64, -.40, -.20, -.05, .08, .25, .48, .76, 1.1, 1.5];

  const valley = z => .5 * Math.sin(2 * z);
  function energyAt(z, y, lambda) {
    return z ** 4 / 4 - z * z / 2 + .5 * (y - valley(z)) ** 2 - lambda * z;
  }
  function gradient(z, y, lambda) {
    const offset = y - valley(z);
    return {z: z ** 3 - z - lambda - offset * Math.cos(2 * z), y: offset};
  }
  function trajectory(start, lambda) {
    let {z, y} = start;
    const states = [{z, y, energy: energyAt(z, y, lambda)}];
    for (let i = 0; i < horizon; i++) {
      const g = gradient(z, y, lambda);
      z -= learningRate * g.z;
      y -= learningRate * g.y;
      states.push({z, y, energy: energyAt(z, y, lambda)});
    }
    return states;
  }

  // Fixed orthographic camera, 39° azimuth and 39° elevation. Both camera and
  // scale are shared by all strengths so apparent motion reflects the dynamics.
  const modelScale = {z: 1.78, y: 1.21, energy: .82};
  const tilt = 39 * Math.PI / 180;
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  function camera(z, y, h) {
    const along = modelScale.z * z, across = modelScale.y * y;
    const depth = sin * along - cos * across;
    return {x: cos * along + sin * across, y: sin * depth - cos * modelScale.energy * h, depth};
  }
  function projector() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i <= widthCells; i++) {
      for (let j = 0; j <= depthCells; j++) {
        const z = spanZ * (2 * i / widthCells - 1), y = spanY * (2 * j / depthCells - 1);
        for (const h of [floor, energyAt(z,y,0), energyAt(z,y,.52)]) {
          const point = camera(z,y,h);
          minX = Math.min(minX,point.x); maxX = Math.max(maxX,point.x);
          minY = Math.min(minY,point.y); maxY = Math.max(maxY,point.y);
        }
      }
    }
    const scale = Math.min(280 / (maxX - minX), 192 / (maxY - minY));
    return (z, y, h) => {
      const point = camera(z,y,h);
      return {x: 151 + scale * (point.x - (maxX + minX)/2),
        y: 101 + scale * (point.y - (maxY + minY)/2), depth: point.depth};
    };
  }
  const project = projector();

  // Every critical point lies on y = valley(z); the remaining equation is z³ − z = λ.
  function stationaryPoints(lambda) {
    if (lambda < critical) {
      const angle = Math.acos(lambda / critical);
      return [0,1,2].map(i => 2 / Math.sqrt(3) * Math.cos((angle + 2 * Math.PI * i) / 3));
    }
    const h = lambda / 2, d = Math.sqrt(Math.max(0,h * h - 1 / 27));
    return [Math.cbrt(h + d) + Math.cbrt(h - d)];
  }

  // Use the same energy-to-color scale for every tilt. The neutral transition
  // around zero separates the blue basin floors from the warmer ridges.
  const energyColors = [
    [-.85, [126, 183, 225]],
    [-.22, [158, 202, 234]],
    [-.06, [188, 218, 237]],
    [0,    [218, 231, 233]],
    [.12,  [246, 225, 196]],
    [.43,  [246, 184, 119]],
    [.85,  [238, 145,  72]],
    [1.65, [206,  96,  35]]
  ];
  function tint(z, y, lambda) {
    const energy = energyAt(z,y,lambda);
    let upper = 1;
    while (upper < energyColors.length - 1 && energy > energyColors[upper][0]) upper++;
    const [low, cold] = energyColors[upper - 1], [high, warm] = energyColors[upper];
    const mix = Math.max(0, Math.min(1, (energy - low) / (high - low)));
    const g = gradient(z,y,lambda);
    const dz = modelScale.energy * g.z / modelScale.z;
    const dy = modelScale.energy * g.y / modelScale.y;
    const diffuse = (.30 * dz + .47 * dy + .82) / Math.hypot(dz, dy, 1);
    const light = .88 + .14 * diffuse;
    return '#' + cold.map((c, i) =>
      Math.max(0, Math.min(255, Math.round(light * (c + mix * (warm[i] - c)))))
        .toString(16).padStart(2, '0')).join('');
  }
  const fmt = p => p.x.toFixed(2) + ' ' + p.y.toFixed(2);
  const line = points => 'M' + points.map(fmt).join('L');
  function pathMarkup(type, d) {
    return d ? '<path class="es-' + type + '" d="' + d + '"/>' : '';
  }

  function makeScene(lambda) {
    const vertices = [];
    for (let i = 0; i <= widthCells; i++) {
      vertices[i] = [];
      for (let j = 0; j <= depthCells; j++) {
        const z = spanZ * (2 * i / widthCells - 1), y = spanY * (2 * j / depthCells - 1);
        const h = energyAt(z, y, lambda);
        vertices[i][j] = {z, y, h, p: project(z, y, h), floor: project(z, y, floor)};
      }
    }
    const corners = [vertices[0][0], vertices[widthCells][0],
      vertices[widthCells][depthCells], vertices[0][depthCells]];
    const base = [pathMarkup('base', line(corners.map(v => v.floor)) + 'Z')];
    let grid = '', posts = '', floorContours = '';
    for (let i = 4; i < widthCells; i += 4) grid += line([vertices[i][0].floor, vertices[i][depthCells].floor]);
    for (let j = 4; j < depthCells; j += 4) grid += line([vertices[0][j].floor, vertices[widthCells][j].floor]);
    for (const v of corners) posts += line([v.floor, v.p]);
    base.push(pathMarkup('base-grid', grid), pathMarkup('posts', posts));

    const faces = [];
    const edges = [[0,1], [1,2], [2,3], [3,0]];
    for (let i = 0; i < widthCells; i++) {
      for (let j = 0; j < depthCells; j++) {
        const verts = [vertices[i][j], vertices[i+1][j], vertices[i+1][j+1], vertices[i][j+1]];
        const [a,b,c,d] = verts;
        const color = tint((a.z + c.z) / 2, (a.y + c.y) / 2, lambda);
        const quad = line(verts.map(v => v.p)) + 'Z';
        let wires = '', rim = '', contours = '';
        // Render lines with each face so a foreground ridge hides the back slope.
        if (i % 2 === 0) wires += line([a.p, d.p]);
        if (j % 3 === 0) wires += line([a.p, b.p]);
        if (i === 0) rim += line([a.p, d.p]);
        if (j === 0) rim += line([a.p, b.p]);
        if (i === widthCells - 1) rim += line([b.p, c.p]);
        if (j === depthCells - 1) rim += line([c.p, d.p]);
        const minH = Math.min(a.h,b.h,c.h,d.h), maxH = Math.max(a.h,b.h,c.h,d.h);
        for (const h of levels) {
          if (h <= minH || h > maxH) continue;
          const points = [], shadows = [];
          for (const [from,to] of edges) {
            const v = verts[from], w = verts[to];
            if ((v.h >= h) === (w.h >= h)) continue;
            const s = (h - v.h) / (w.h - v.h);
            const z = v.z + s * (w.z - v.z), y = v.y + s * (w.y - v.y);
            points.push(project(z,y,h));
            shadows.push(project(z,y,floor));
          }
          for (let n = 0; n + 1 < points.length; n += 2) {
            contours += line([points[n],points[n+1]]);
            floorContours += line([shadows[n],shadows[n+1]]);
          }
        }
        const content = '<path fill="' + color + '" stroke="' + color + '" d="' + quad + '"/>' +
          pathMarkup('wire', wires) + pathMarkup('iso', contours) + pathMarkup('rim', rim);
        faces.push({depth: (a.p.depth + c.p.depth) / 2, content});
      }
    }
    faces.sort((a,b) => a.depth - b.depth);
    base.push(pathMarkup('floor-iso', floorContours));
    const zLabel = project(.05, -spanY * 1.15, floor);
    const yLabel = project(spanZ * 1.08, .07, floor);
    const left = corners.reduce((a,b) => a.floor.x < b.floor.x ? a : b);
    const axisX = left.floor.x - 8, axisY = project(left.z,left.y,floor+.9).y;
    const energyAxis = pathMarkup('energy-axis', 'M' + axisX.toFixed(2) + ' ' + left.floor.y.toFixed(2) +
      'V' + axisY.toFixed(2) + 'm-2 4 2-4 2 4');
    const label = (x,y,value) => '<text x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '">' + value + '</text>';
    const axes = energyAxis + '<g class="es-axis-labels">' + label(axisX,axisY-5,'E') +
      label(zLabel.x,zLabel.y+8,'z') + label(yLabel.x+3,yLabel.y+5,'y') + '</g>';
    const criticalPoints = stationaryPoints(lambda).map(z => {
      const y = valley(z), p = project(z,y,energyAt(z,y,lambda));
      return 3*z*z > 1 ? circle(p,2.4,'es-minimum') :
        '<path class="es-saddle" d="' + diamond(p,2.5) + '"/>';
    }).join('');
    return base.join('') + '<g class="es-mesh">' + faces.map(f => f.content).join('') + '</g>' + axes + criticalPoints;
  }

  function circle(p, radius, className) {
    return '<circle class="' + className + '" cx="' + p.x.toFixed(2) + '" cy="' + p.y.toFixed(2) + '" r="' + radius + '"/>';
  }
  function diamond(p,r) {
    return line([{x:p.x, y:p.y-r}, {x:p.x+r, y:p.y}, {x:p.x, y:p.y+r}, {x:p.x-r, y:p.y}]) + 'Z';
  }
  function drawTracks(paths, step) {
    const traveled = paths.map(points => line(points.slice(0,step+1)));
    const tracks = paths.map((points,i) => '<g class="es-track-' + i + '">' +
      pathMarkup('guide',line(points)) + pathMarkup('underlay',traveled[i]) + pathMarkup('trail',traveled[i]) +
      circle(points[0],2.2,'es-origin') + '</g>');
    return tracks.join('') + circle(paths[0][step],3.9,'es-state-a') +
      '<path class="es-state-b" d="' + diamond(paths[1][step],2.9) + '"/>';
  }

  window.EnergySteeringPlot = function(root) {
    const svg = root.matches('.es-plate') ? root : root.querySelector('.es-plate');
    const scene = svg.querySelector('[data-es-scene]');
    const tracks = svg.querySelector('[data-es-tracks]');
    const description = svg.querySelector('[data-es-description]');
    const cached = new Map();
    let previousLambda, previousStep;
    function draw(lambda, progress) {
      if (!cached.has(lambda)) {
        const states = starts.map(start => trajectory(start,lambda));
        const paths = states.map(path => path.map(p => project(p.z,p.y,p.energy)));
        cached.set(lambda,{states,paths,scene:makeScene(lambda)});
      }
      const frame = cached.get(lambda);
      const step = Math.round(horizon * Math.max(0,Math.min(1,progress)));
      const states = frame.states.map(path => path[step]);
      if (lambda !== previousLambda) scene.innerHTML = frame.scene;
      if (lambda !== previousLambda || step !== previousStep) {
        tracks.innerHTML = drawTracks(frame.paths,step);
        description.textContent = 'Two off-axis starting states descend a coupled, curved double-well energy surface. ' +
          'At steering strength ' + lambda.toFixed(2) + ' and step ' + step + ', the states are ' +
          states.map(s => '(' + s.z.toFixed(2) + ', ' + s.y.toFixed(2) + ')').join(' and ') + '.';
        previousLambda = lambda;
        previousStep = step;
      }
      return {...states[0], states, wellExists:lambda < critical, step};
    }
    return {draw, steps:horizon};
  };
})();
