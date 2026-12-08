(() => {
  for (const lab of document.querySelectorAll('[data-energy-lab]')) {
    const strengthButtons = lab.querySelectorAll('[data-tilt]');
    const readout = lab.querySelector('[data-et-readout]');
    const status = lab.querySelector('[data-et-status]');
    const paneButtons = lab.querySelectorAll('[data-et-pane]');
    const stages = lab.querySelectorAll('[data-arch-step]');
    const sequence = ['tokens', 'normalize', 'terms', 'sum', 'update'];
    const plot = window.EnergySteeringPlot(lab);
    const steps = plot.steps;
    const interval = 150;
    let strength = 0.52;
    let elapsed = 0;

    function paint(time, announce) {
      elapsed = time;
      const k = Math.min(steps, Math.floor(time / interval));
      plot.draw(strength, k / steps);
      readout.textContent = 'Step ' + k + ' of ' + steps;
      // Highlight one stage of the recurrent block at a time.
      const active = sequence[Math.floor(k / 6) % sequence.length];
      for (const stage of stages) stage.dataset.active = String(stage.dataset.archStep === active);
      if (announce) {
        status.textContent = 'Steering strength ' + strength.toFixed(2) +
          '. Descent step ' + k + ' of ' + steps + '.';
      }
    }

    window.ResearchFigureLoop(lab, {
      duration: steps * interval, hold: 3000, interval, paint, name: 'the energy steering example',
      playButton: lab.querySelector('[data-et-play]'), stepButton: lab.querySelector('[data-et-step]'),
      stepLabel: 'Advance both descent trajectories by one update',
      nextStep: time => Math.min(steps, Math.floor(time / interval) + 1) * interval
    });

    for (const button of paneButtons) button.addEventListener('click', () => {
      lab.dataset.pane = button.dataset.etPane;
      for (const choice of paneButtons) choice.setAttribute('aria-pressed', String(choice === button));
    });
    for (const button of strengthButtons) button.addEventListener('click', () => {
      // Comparing at the same update count also works when the reader has paused.
      strength = Number(button.dataset.tilt);
      for (const choice of strengthButtons) choice.setAttribute('aria-pressed', String(choice === button));
      paint(elapsed, true);
    });
    lab.dataset.pane = 'block';
    for (const el of lab.querySelectorAll('.et-settings, .et-transport, .et-pane-switch')) el.hidden = false;
  }
})();
