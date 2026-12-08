(() => {
  // Each polyline keeps the slide's original sampled vertices, including its
  // curved surface segments. SVGPointList also survives Hugo's SVG minifier.
  function readTrack(path, plot) {
    const {trajectory, k} = path.dataset;
    const marker = plot.querySelector('.toy-landing[data-trajectory="' + trajectory + '"][data-k="' + k + '"]');
    const full = path.getAttribute('points');
    let prefix = '';
    const points = Array.from(path.points, ({x, y}) => {
      prefix += x.toFixed(4) + ',' + y.toFixed(4) + ' ';
      return {x, y, prefix};
    });
    return {path, marker, full, points};
  }

  function trace(track, fraction) {
    if (fraction >= 1) {
      track.path.setAttribute('points', track.full);
      track.marker.removeAttribute('transform');
      return;
    }
    const {points, marker, path} = track;
    const t = fraction * (points.length - 1);
    const i = Math.floor(t);
    const a = points[i], b = points[i + 1];
    const x = a.x + (b.x - a.x) * (t - i);
    const y = a.y + (b.y - a.y) * (t - i);
    const end = points[points.length - 1];
    path.setAttribute('points', a.prefix + x.toFixed(2) + ',' + y.toFixed(2));
    marker.setAttribute('transform', 'translate(' + (x - end.x).toFixed(2) + ' ' + (y - end.y).toFixed(2) + ')');
  }

  for (const root of document.querySelectorAll('[data-frozen-forecast]')) {
    const steps = 10;
    const initialHold = 800;
    const stepTime = 1550;
    const duration = initialHold + stepTime * steps;
    const tracks = Array.from({length: steps + 1}, () => []);
    for (const plot of root.querySelectorAll('.ff-surface, .toy-series')) {
      for (const path of plot.querySelectorAll('.toy-segment')) {
        tracks[Number(path.dataset.k)].push(readTrack(path, plot));
      }
    }
    const frames = [...root.querySelectorAll('[data-trajectory][data-k]')];
    const crossings = [...root.querySelectorAll('[data-landed-step]')];
    const cursor = root.querySelector('[data-toy-cursor]');
    const readout = root.querySelector('[data-ff-step]');
    const live = root.querySelector('[data-ff-announcement]');
    const views = root.querySelector('.ff-views');
    const compactView = root.querySelector('.ff-compact-view');
    let activeStep = -1, landedStep = -1, lastPosition = -1;

    // Measure from the original projection. CSS applies the extra 15% after
    // this fit, so replay, notes and resize cannot compound the magnification.
    const card = root.closest('.rm-card');
    const description = card.querySelector('.rm-theme-intro');
    const actions = card.querySelector('.rm-card-actions');
    const charts = root.querySelectorAll('.ff-surface, .toy-curves');
    const columns = matchMedia('(min-width: 760px)');
    let fitFrame = 0;

    function fitPlots() {
      fitFrame = 0;
      if (!columns.matches || !card.contains(root)) return;
      root.setAttribute('data-ff-measuring', 'true');
      const spare = actions.getBoundingClientRect().top - description.getBoundingClientRect().bottom;
      const natural = Math.max(...Array.from(charts, chart => chart.getBoundingClientRect().height));
      const growth = spare > 1 && natural > 0 ? Math.min(.3, (spare - 1) / natural) : 0;
      root.style.setProperty('--ff-stretch', String(1 + growth));
      root.removeAttribute('data-ff-measuring');
    }
    function scheduleFit() {
      if (!fitFrame) fitFrame = requestAnimationFrame(fitPlots);
    }
    if ('ResizeObserver' in window) {
      const sizing = new ResizeObserver(scheduleFit);
      for (const element of [card, root, actions, description]) sizing.observe(element);
    } else {
      window.addEventListener('resize', scheduleFit);
    }
    document.fonts?.ready.then(scheduleFit);
    root.addEventListener('research:visibility', scheduleFit);
    columns.addEventListener('change', scheduleFit);

    function positionAt(time) {
      const raw = Math.max(0, (time - initialHold) / stepTime);
      const integer = Math.floor(raw);
      const t = raw - integer;
      return integer + t - 0.4 * Math.sin(2 * Math.PI * t) / (2 * Math.PI);
    }

    function paint(time, announce) {
      const position = positionAt(time);
      if (position === lastPosition && !announce) return;
      lastPosition = position;
      const target = Math.ceil(position);
      if (target !== activeStep) {
        if (activeStep > 0) for (const track of tracks[activeStep]) trace(track, 1);
        activeStep = target;
        for (const frame of frames) {
          const step = Number(frame.dataset.k);
          frame.classList.toggle('ff-future', step > target);
          frame.classList.toggle('ff-current', step === target);
        }
      }
      const completed = Math.floor(position);
      if (completed !== landedStep) {
        landedStep = completed;
        for (const mark of crossings) {
          mark.classList.toggle('ff-future', Number(mark.dataset.landedStep) > completed);
        }
        readout.textContent = 'Step ' + completed + ' of ' + steps;
      }
      if (target > 0) for (const track of tracks[target]) trace(track, position - target + 1);
      cursor.setAttribute('transform', 'translate(' + position * Number(cursor.dataset.stepWidth) + ' 0)');
      if (announce) {
        const event = completed === 3 ? ' The midpoint forecast first exceeds the tolerance.' :
          completed === 8 ? ' The alternating forecast first exceeds the tolerance.' : '';
        live.textContent = readout.textContent + '.' + event;
      }
    }

    function selectView(view) {
      root.dataset.ffView = view;
      compactView.value = view;
      for (const button of views.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset.ffSelect === view));
      }
      scheduleFit();
    }
    views.addEventListener('click', event => {
      const selected = event.target.closest('[data-ff-select]');
      if (selected) selectView(selected.dataset.ffSelect);
    });
    compactView.addEventListener('change', () => selectView(compactView.value));
    root.dataset.ffReady = 'true';
    views.hidden = false;
    root.querySelector('.ff-controls').hidden = false;
    scheduleFit();
    window.ResearchFigureLoop(root, {
      duration, hold: 3400, paint, name: 'the frozen forecasts',
      playButton: root.querySelector('[data-ff-play]'),
      stepButton: root.querySelector('[data-ff-next]'), stepLabel: 'Advance one gradient update',
      nextStep: time => initialHold + Math.min(steps, Math.floor(positionAt(time)) + 1) * stepTime
    });
  }
})();
