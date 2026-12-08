(() => {
  const map = document.querySelector('[data-research-map]');
  if (!map) return;

  const dialog = map.querySelector('.rm-dialog');
  const figures = Array.from(map.querySelectorAll('[data-method]'), card => ({
    card,
    visual: card.querySelector('.rm-visual')
  }));
  const canObserve = 'IntersectionObserver' in window;

  function updateFigureVisibility() {
    for (const figure of figures) {
      if (!canObserve) {
        const rect = figure.visual.getBoundingClientRect();
        figure.intersects = rect.bottom > 0 && rect.top < window.innerHeight;
      }
      const visible = Boolean(figure.intersects && !document.hidden &&
        (!dialog.open || dialog.contains(figure.visual)));
      if (visible === figure.visible) continue;
      figure.visible = visible;
      figure.visual.dispatchEvent(new CustomEvent('research:visibility', {detail: {visible}}));
    }
  }

  if (canObserve) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const figure = figures.find(item => item.visual === entry.target);
        figure.intersects = entry.isIntersecting && entry.intersectionRect.height > 0;
      }
      updateFigureVisibility();
    }, {threshold: [0, 0.01]});
    for (const {visual} of figures) observer.observe(visual);
  } else {
    window.addEventListener('scroll', updateFigureVisibility, {capture: true, passive: true});
    window.addEventListener('resize', updateFigureVisibility);
  }
  document.addEventListener('visibilitychange', updateFigureVisibility);

  if (typeof dialog.showModal === 'function') {
    const holder = dialog.querySelector('.rm-dialog-plot');
    let placeholder;
    let opener;
    for (const {card, visual} of figures) {
      const button = card.querySelector('[data-enlarge]');
      button.hidden = false;
      button.addEventListener('click', () => {
        const stage = card.querySelector('.rm-stage');
        const {width, height} = stage.getBoundingClientRect();
        // Move the live figure so its controls and SVG references keep working.
        placeholder = document.createElement('div');
        placeholder.className = 'rm-stage';
        placeholder.setAttribute('aria-hidden', 'true');
        placeholder.style.aspectRatio = width + ' / ' + height;
        stage.replaceWith(placeholder);
        holder.append(stage);
        dialog.dataset.zoom = card.dataset.method;
        dialog.querySelector('#rm-dialog-heading').textContent = card.querySelector('.rm-card-title').textContent;
        opener = button;
        dialog.showModal();
        dialog.scrollTop = 0;
        visual.dispatchEvent(new CustomEvent('research:replay', {bubbles: true}));
        updateFigureVisibility();
      });
    }
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      placeholder.replaceWith(holder.firstElementChild);
      opener.focus({preventScroll: true});
      updateFigureVisibility();
    });
  }

  updateFigureVisibility();
})();
