(function () {
  "use strict";

  const root = document.querySelector("[data-photo-page]");
  const dataNode = document.getElementById("photography-data");
  const dialog = document.getElementById("photo-lightbox");
  if (!root || !dataNode || !dialog) return;

  let photos = [];
  try {
    photos = JSON.parse(dataNode.textContent || "[]");
  } catch (error) {
    return;
  }
  if (!photos.length) return;

  const image = document.getElementById("photo-lightbox-image");
  const title = document.getElementById("photo-lightbox-title");
  const description = document.getElementById("photo-lightbox-description");
  const collection = document.getElementById("photo-lightbox-collection");
  const counter = document.getElementById("photo-lightbox-count");
  const original = document.getElementById("photo-lightbox-original");
  const closeButton = document.getElementById("photo-lightbox-close");
  const prevButton = document.getElementById("photo-lightbox-prev");
  const nextButton = document.getElementById("photo-lightbox-next");

  let current = 0;
  let returnFocus = null;
  let touchStartX = null;
  let previousOverflow = "";

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function render() {
    const photo = photos[current];
    image.src = photo.src;
    image.alt = photo.alt || photo.title || "Photograph";
    title.textContent = photo.title || "Untitled";
    description.textContent = [photo.location, photo.year, photo.caption]
      .filter(Boolean)
      .join(" · ");
    collection.textContent = photo.collection || "Selected frame";
    counter.textContent = pad(current + 1) + " / " + pad(photos.length);
    original.href = photo.src;
  }

  function openAt(index, trigger) {
    current = Number(index) || 0;
    returnFocus = trigger || document.activeElement;
    render();
    previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";

    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    closeButton.focus({ preventScroll: true });
  }

  function close() {
    if (typeof dialog.close === "function" && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
      restorePage();
    }
  }

  function restorePage() {
    document.documentElement.style.overflow = previousOverflow;
    if (returnFocus && typeof returnFocus.focus === "function") {
      returnFocus.focus({ preventScroll: true });
    }
  }

  function move(direction) {
    current = (current + direction + photos.length) % photos.length;
    render();
  }

  root.querySelectorAll("[data-photo-index]").forEach(function (button) {
    button.addEventListener("click", function () {
      openAt(button.dataset.photoIndex, button);
    });
  });

  closeButton.addEventListener("click", close);
  prevButton.addEventListener("click", function () { move(-1); });
  nextButton.addEventListener("click", function () { move(1); });

  dialog.addEventListener("close", restorePage);
  dialog.addEventListener("cancel", function (event) {
    event.preventDefault();
    close();
  });

  dialog.addEventListener("click", function (event) {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    const outside = event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom;
    if (outside || event.target === dialog) close();
  });

  dialog.addEventListener("keydown", function (event) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      move(1);
    }
  });

  dialog.addEventListener("touchstart", function (event) {
    touchStartX = event.changedTouches[0].clientX;
  }, { passive: true });

  dialog.addEventListener("touchend", function (event) {
    if (touchStartX === null) return;
    const distance = event.changedTouches[0].clientX - touchStartX;
    touchStartX = null;
    if (Math.abs(distance) < 45) return;
    move(distance > 0 ? -1 : 1);
  }, { passive: true });
})();
