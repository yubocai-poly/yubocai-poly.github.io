(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function installLoop(root, {duration, hold, interval, paint, nextStep, name, playButton, stepButton, stepLabel}) {
    const period = duration + hold;
    let elapsed = 0;
    let startedAt = null;
    let frame;
    let timer;
    let inView = false;
    let pausedByReader = false;
    let lastAction;
    let lastAtEnd;

    function currentTime() {
      return startedAt === null ? elapsed : (performance.now() - startedAt) % period;
    }

    function display(time, announce = false) {
      paint(Math.min(time, duration), announce);
      const atEnd = time >= duration;
      const playing = startedAt !== null;
      const action = playing ? 'Pause' : atEnd ? 'Replay' : reduce.matches ? 'Finish' : 'Play';
      // Leave the focused controls in place at the end of a pass.
      if (action !== lastAction) {
        playButton.textContent = action;
        playButton.setAttribute('aria-label', action + ' ' + name);
        lastAction = action;
      }
      if (atEnd !== lastAtEnd) {
        stepButton.textContent = atEnd ? 'Reset' : 'Step';
        stepButton.setAttribute('aria-label', atEnd ? 'Return ' + name + ' to the start' : stepLabel);
        lastAtEnd = atEnd;
      }
    }

    function tick() {
      const time = currentTime();
      display(time);
      if (time >= duration) {
        timer = setTimeout(tick, Math.max(1, period - time));
      } else if (interval) {
        timer = setTimeout(tick, Math.max(1, interval - time % interval));
      } else {
        frame = requestAnimationFrame(tick);
      }
    }

    function suspend() {
      if (startedAt === null) return;
      elapsed = currentTime();
      startedAt = null;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      display(elapsed);
    }

    function refresh() {
      const eligible = inView && !reduce.matches && !pausedByReader;
      if (!eligible) {
        if (startedAt === null) display(elapsed);
        else suspend();
      } else if (startedAt === null) {
        startedAt = performance.now() - elapsed;
        tick();
      }
    }

    function setTime(time, announce = false) {
      suspend();
      elapsed = time;
      display(time, announce);
    }

    function pause() {
      pausedByReader = true;
      suspend();
    }

    playButton.addEventListener('click', () => {
      if (startedAt !== null) {
        pause();
      } else if (reduce.matches) {
        pausedByReader = true;
        setTime(elapsed >= duration ? 0 : duration, true);
      } else {
        pausedByReader = false;
        if (elapsed >= duration) setTime(0);
        refresh();
      }
    });
    stepButton.addEventListener('click', () => {
      pausedByReader = true;
      const time = currentTime();
      setTime(time >= duration ? 0 : nextStep(time), true);
    });
    root.addEventListener('research:replay', () => {
      if (!pausedByReader && !reduce.matches) setTime(0);
      refresh();
    });
    root.addEventListener('research:visibility', event => {
      inView = event.detail.visible;
      refresh();
    });
    reduce.addEventListener('change', refresh);
    display(elapsed);
    return {pause};
  }

  window.ResearchFigureLoop = installLoop;
})();
