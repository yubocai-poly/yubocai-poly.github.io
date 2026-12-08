(() => {
  const svg = 'http://www.w3.org/2000/svg';
  // Screen coordinates for a right-hand traffic lane. Directions denote travel.
  const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const phases = ['East–west', 'North–south'];

  function lane(junction, direction, distance) {
    const [dx, dy] = directions[direction];
    return [junction.x + dx * distance - dy * 5, junction.y + dy * distance + dx * 5];
  }

  function vehiclePositions(frame, junctions) {
    const cars = new Map();
    frame.queues.forEach((approaches, j) => {
      approaches.forEach((queue, d) => {
        queue.forEach((id, slot) => {
          cars.set(id, {j, d, xy: lane(junctions[j], d, -24 - 7 * slot)});
        });
      });
    });
    return cars;
  }

  function boundary(junction, direction, entering, bounds) {
    const [dx, dy] = directions[direction];
    const [x, y] = lane(junction, direction, 0);
    if (dx) return [(dx > 0) === entering ? -5 : bounds.width + 5, y];
    return [x, (dy > 0) === entering ? -5 : bounds.height + 5];
  }

  function waypoints(from, to, exitDirection, junctions, bounds) {
    if (!from) return [boundary(junctions[to.j], to.d, true, bounds), to.xy];
    if (to && from.j === to.j) return [from.xy, to.xy];
    const junction = junctions[from.j];
    const direction = to ? to.d : exitDirection;
    const end = to ? to.xy : boundary(junction, direction, false, bounds);
    if (direction === from.d) return [from.xy, end];

    const entry = lane(junction, from.d, -12);
    const leave = lane(junction, direction, 12);
    const corner = from.d % 2 === 0 ? [leave[0], entry[1]] : [entry[0], leave[1]];
    const points = [from.xy, entry];
    for (let i = 1; i <= 8; i++) {
      const t = i / 8, u = 1 - t;
      points.push(entry.map((p, axis) => u*u*p + 2*u*t*corner[axis] + t*t*leave[axis]));
    }
    return [...points, end];
  }

  function transition(frame, before, after, junctions, bounds) {
    const exits = new Map(frame.exits);
    return Array.from(new Set([...before.keys(), ...after.keys()]), id => {
      const from = before.get(id), to = after.get(id);
      const points = waypoints(from, to, exits.get(id), junctions, bounds);
      const lengths = [0];
      for (let i = 1; i < points.length; i++) {
        lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i-1][0], points[i][1] - points[i-1][1]));
      }
      return {id, points, lengths, direction: (from || to).d, origin: from && from.j !== to?.j ? from.j : -1};
    });
  }

  function drawCar(sprite, track, progress) {
    const {points, lengths} = track;
    const distance = progress * lengths[lengths.length - 1];
    let i = 1;
    while (i < lengths.length - 1 && distance > lengths[i]) i++;
    const a = points[i - 1], b = points[i];
    const length = lengths[i] - lengths[i - 1];
    const t = length ? (distance - lengths[i - 1]) / length : 0;
    const x = a[0] + t * (b[0] - a[0]), y = a[1] + t * (b[1] - a[1]);
    const angle = length ? Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI : track.direction * 90;
    sprite.setAttribute('transform', 'translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ') rotate(' + angle.toFixed(1) + ')');
  }

  for (const root of document.querySelectorAll('[data-traffic-lab]')) {
    const frames = JSON.parse(root.querySelector('[data-ma-replay]').textContent);
    const learning = JSON.parse(root.querySelector('[data-ma-learning]').textContent);
    const signals = Array.from(root.querySelectorAll('[data-ma-junction]'));
    const junctions = signals.map(el => ({x: Number(el.dataset.x), y: Number(el.dataset.y)}));
    const bounds = root.querySelector('.ma-map').viewBox.baseVal;
    const positions = frames.map(frame => vehiclePositions(frame, junctions));
    const rounds = frames.length - 1;
    const timeline = frames.slice(0, rounds).map((frame, i) => transition(frame, positions[i], positions[i + 1], junctions, bounds));
    const cars = root.querySelector('[data-ma-cars]');
    const sprites = new Map(Array.from(cars.children, el => [Number(el.dataset.vehicle), el]));
    const routes = root.querySelector('[data-ma-routes]');
    const select = root.querySelector('[data-ma-select]');
    const rows = root.querySelectorAll('[data-ma-axis]');
    const inspector = root.querySelector('.ma-inspector');
    const series = inspector.querySelectorAll('[data-ma-history-axis]');
    const samples = inspector.querySelectorAll('[data-ma-sample]');
    const cursor = inspector.querySelector('[data-ma-cursor]');
    const episode = inspector.querySelector('[data-ma-episode]');
    const episodeLabel = inspector.querySelector('[data-ma-episode-label]');
    const served = inspector.querySelector('[data-ma-served]');
    const waiting = inspector.querySelector('[data-ma-waiting]');
    const actionValue = root.querySelector('[data-ma-action]');
    const rewardValue = root.querySelector('[data-ma-reward]');
    const decision = root.querySelector('[data-ma-decision]');
    const status = root.querySelector('[data-ma-status]');
    const interval = 1750;
    let focus = Number(select.value), current = -1, lastProgress = -1;

    function showCheckpoint() {
      const checkpoint = Number(episode.value);
      const trainingEpisode = learning.episodes[checkpoint];
      const curve = learning.curves[frames[current].curveIds[focus]];
      cursor.setAttribute('x1', trainingEpisode);
      cursor.setAttribute('x2', trainingEpisode);
      rows.forEach((row, a) => {
        const score = curve[checkpoint][a];
        row.querySelector('[data-q]').textContent = score.toFixed(2);
        samples[a].setAttribute('x1', trainingEpisode);
        samples[a].setAttribute('x2', trainingEpisode);
        samples[a].setAttribute('y1', score);
        samples[a].setAttribute('y2', score);
      });
      inspector.dataset.atPolicy = String(checkpoint === learning.episodes.length - 1);
      episodeLabel.textContent = trainingEpisode.toLocaleString('en-US');
      episode.setAttribute('aria-valuetext', trainingEpisode + ' training episodes, east–west Q ' +
        curve[checkpoint][0].toFixed(2) + ', north–south Q ' + curve[checkpoint][1].toFixed(2));
    }

    function inspect() {
      const frame = frames[current];
      const observation = frame.observations[focus];
      const curve = learning.curves[frame.curveIds[focus]];
      series.forEach((line, a) => {
        line.setAttribute('points', curve.map((sample, i) => learning.episodes[i] + ',' + sample[a]).join(' '));
      });
      rows.forEach((row, a) => {
        row.dataset.green = String(a === frame.actions[focus]);
        row.querySelector('[data-queued]').textContent = observation[a];
        row.querySelector('[data-ready]').textContent = observation[a + 2];
      });
      showCheckpoint();
      actionValue.textContent = phases[frame.actions[focus]];
      rewardValue.textContent = frame.rewards[focus].toFixed(2);
      served.textContent = observation[2 + frame.actions[focus]];
      const next = frames[current + 1].observations[focus];
      waiting.textContent = next[0] + next[1];
      signals.forEach((el, j) => { el.dataset.selected = String(j === focus); });

      routes.replaceChildren();
      for (const track of timeline[current]) {
        if (track.origin !== focus) continue;
        const trace = document.createElementNS(svg, 'polyline');
        trace.setAttribute('points', track.points.map(p => p.join(',')).join(' '));
        routes.append(trace);
      }
    }

    function pick(junction) {
      focus = junction;
      select.value = String(junction);
      inspect();
      status.textContent = 'J' + (focus + 1) + ', decision ' + (current + 1) + '. Green phase ' + actionValue.textContent + '. Reward ' + rewardValue.textContent + '.';
    }

    function paint(time, announce) {
      const position = time / interval;
      const k = Math.min(rounds - 1, Math.floor(position));
      const t = Math.min(1, Math.max(0, (position - k - .10) / .74));
      const progress = t * t * (3 - 2 * t);
      if (current !== k) {
        current = k;
        lastProgress = -1;
        const tracks = timeline[k];
        const active = new Set(tracks.map(track => track.id));
        for (const [id, sprite] of sprites) {
          if (!active.has(id)) { sprite.remove(); sprites.delete(id); }
        }
        for (const {id} of tracks) {
          if (sprites.has(id)) continue;
          const sprite = document.createElementNS(svg, 'use');
          sprite.setAttribute('href', '#ma-car');
          sprite.setAttribute('class', 'ma-car-' + id % 4);
          sprite.dataset.vehicle = id;
          sprites.set(id, sprite);
          cars.append(sprite);
        }
        signals.forEach((el, j) => { el.dataset.phase = String(frames[k].actions[j]); });
        decision.textContent = 'Decision ' + (k + 1) + ' of ' + rounds;
        inspect();
      }
      if (progress !== lastProgress) {
        for (const track of timeline[k]) drawCar(sprites.get(track.id), track, progress);
        lastProgress = progress;
      }
      if (announce) status.textContent = decision.textContent + '. J' + (focus + 1) + ' selects ' + actionValue.textContent + '. Reward ' + rewardValue.textContent + '.';
    }

    root.querySelector('[data-ma-static-name]').hidden = true;
    select.hidden = false;
    episode.hidden = false;
    select.addEventListener('change', () => pick(Number(select.value)));
    signals.forEach((el, j) => el.addEventListener('click', () => pick(j)));
    root.querySelector('.ma-controls').hidden = false;
    const playback = window.ResearchFigureLoop(root, {
      duration: rounds * interval, hold: 2500, paint, name: 'the traffic episode',
      playButton: root.querySelector('[data-ma-play]'), stepButton: root.querySelector('[data-ma-next]'),
      stepLabel: 'Advance one signal decision',
      nextStep: time => Math.min(rounds, Math.floor(time / interval) + 1) * interval
    });
    episode.addEventListener('pointerdown', playback.pause);
    episode.addEventListener('input', () => {
      playback.pause();
      showCheckpoint();
    });
  }
})();
