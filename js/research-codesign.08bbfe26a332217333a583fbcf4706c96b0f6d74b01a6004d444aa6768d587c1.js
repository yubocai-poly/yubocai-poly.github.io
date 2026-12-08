(() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const phases = [
    { scene: 'network', duration: 9500 },
    { scene: 'frontier', cuts: 4, duration: 4250 },
    { scene: 'frontier', cuts: 8, duration: 4250 },
    { scene: 'frontier', cuts: 15, duration: 9000 }
  ];

  for (const visual of document.querySelectorAll('[data-codesign]')) {
    const panels = [...visual.querySelectorAll('[data-cd-scene]')];
    const sceneButtons = [...visual.querySelectorAll('[data-cd-view]')];
    const boundaries = [...visual.querySelectorAll('[data-cut]')];
    const cuts = visual.querySelector('[data-cd-cuts]');
    const playback = visual.querySelector('[data-cd-playback]');
    let index = 0;
    let remaining = phases[0].duration;
    let timeout;
    let deadline;
    let userPaused = false;
    let visible = false;

    function suspendClock() {
      if (timeout === undefined) return;
      window.clearTimeout(timeout);
      timeout = undefined;
      remaining = Math.max(0, deadline - performance.now());
    }

    function refreshPlayback() {
      const inDialog = Boolean(visual.closest('dialog[open]'));
      const paused = userPaused || reducedMotion.matches;
      const running = !paused && visible;
      visual.dataset.playback = paused ? 'paused' : visible ? 'running' : 'suspended';
      playback.textContent = userPaused ? 'Resume' : 'Pause';
      playback.setAttribute('aria-label', userPaused ? 'Resume the co-design animation' : 'Pause the co-design animation');
      playback.hidden = reducedMotion.matches;
      for (const panel of panels) {
        panel.firstElementChild.tabIndex = inDialog && panel.dataset.cdScene === phases[index].scene ? 0 : -1;
      }
      if (!running) {
        suspendClock();
      } else if (timeout === undefined) {
        deadline = performance.now() + remaining;
        timeout = window.setTimeout(() => {
          timeout = undefined;
          showPhase((index + 1) % phases.length, true);
        }, remaining);
      }
    }

    function showPhase(next, animate) {
      suspendClock();
      index = next;
      const phase = phases[index];
      remaining = phase.duration;
      visual.dataset.scene = phase.scene;
      for (const panel of panels) {
        panel.setAttribute('aria-hidden', String(panel.dataset.cdScene !== phase.scene));
      }
      for (const button of sceneButtons) {
        button.setAttribute('aria-pressed', String(button.dataset.cdView === phase.scene));
      }
      if (phase.cuts) {
        cuts.value = String(phase.cuts);
        for (const curve of boundaries) {
          const level = Number(curve.dataset.cut);
          curve.dataset.visible = String(level <= phase.cuts);
          curve.dataset.current = String(level === phase.cuts);
        }
      }
      const buildNetwork = phase.scene === 'network' && animate && !reducedMotion.matches;
      if (buildNetwork && visual.hasAttribute('data-building')) {
        visual.removeAttribute('data-building');
        // Restart the CSS sequence when replay is requested during the same network phase.
        void visual.offsetWidth;
      }
      visual.toggleAttribute('data-building', buildNetwork);
      visual.toggleAttribute('data-refining', phase.scene === 'frontier' && animate && !reducedMotion.matches);
      refreshPlayback();
    }

    function manualPhase(next) {
      userPaused = true;
      showPhase(next, false);
    }

    function replay() {
      userPaused = false;
      showPhase(0, true);
    }

    visual.dataset.enhanced = '';
    visual.querySelector('.cd-actions').hidden = false;
    cuts.closest('label').hidden = false;
    for (const button of sceneButtons) {
      button.addEventListener('click', () => manualPhase(button.dataset.cdView === 'network' ? 0 : phases.length - 1));
    }
    cuts.addEventListener('focus', () => {
      userPaused = true;
      refreshPlayback();
    });
    cuts.addEventListener('change', () => {
      manualPhase(phases.findIndex(phase => phase.cuts === Number(cuts.value)));
    });
    playback.addEventListener('click', () => {
      userPaused = !userPaused;
      refreshPlayback();
    });
    visual.querySelector('[data-cd-replay]').addEventListener('click', replay);
    visual.addEventListener('research:replay', () => {
      // Filtering or zooming should preserve a visitor's chosen phase or pause.
      if (!userPaused && !reducedMotion.matches) showPhase(0, true);
      else refreshPlayback();
    });
    reducedMotion.addEventListener('change', () => showPhase(index, !userPaused));
    visual.addEventListener('research:visibility', event => {
      visible = event.detail.visible;
      refreshPlayback();
    });
    showPhase(0, true);
  }
})();
