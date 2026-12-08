(function () {
  "use strict";

  const root = document.querySelector("[data-travel-page]");
  const dataNode = document.getElementById("travel-data");
  const mapNode = document.getElementById("travel-map");
  const loadingNode = document.getElementById("travel-loading");
  const fallbackNode = document.getElementById("travel-fallback");
  if (!root || !dataNode || !mapNode) return;

  let travel = null;
  try {
    travel = JSON.parse(dataNode.textContent || "{}");
  } catch (error) {
    showFallback();
    return;
  }

  const regions = new Map((travel.regions || []).map(function (region) { return [region.id, region]; }));
  const countries = new Map((travel.countries || []).map(function (country) { return [country.map_name, country]; }));
  const cities = new Map((travel.cities || []).map(function (city) { return [city.id, city]; }));
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const levelLabel = document.getElementById("travel-level-label");
  const detail = document.getElementById("travel-detail");
  const detailKicker = detail ? detail.querySelector(".yc-kicker") : null;
  const detailTitle = detail ? detail.querySelector("h2") : null;
  const detailCopy = detail ? detail.querySelector("p:last-child") : null;
  const regionButtons = Array.from(root.querySelectorAll("[data-region]"));
  const countryButtons = Array.from(root.querySelectorAll("[data-country]"));
  const cityButtons = Array.from(root.querySelectorAll("[data-city]"));
  const cityList = document.getElementById("travel-city-list");
  const resetButton = document.getElementById("travel-reset");
  const tourButton = document.getElementById("travel-tour");
  const tourIcon = tourButton ? tourButton.querySelector(".yc-tour-button__icon") : null;
  const tourLabel = tourButton ? tourButton.querySelector(".yc-tour-button__label") : null;

  let map = null;
  let popup = null;
  let activeCountry = null;
  let activeCity = null;
  let activeRegion = "world";
  let tourTimer = null;
  let tourIndex = 0;
  let tourPlaying = false;
  let mapReady = false;

  function showFallback() {
    if (loadingNode) loadingNode.classList.add("is-ready");
    if (fallbackNode) fallbackNode.hidden = false;
  }

  function escapeHTML(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function setDetail(kicker, title, copy) {
    if (detailKicker) detailKicker.textContent = kicker;
    if (detailTitle) detailTitle.textContent = title;
    if (detailCopy) detailCopy.textContent = copy;
  }

  function setLevel(level, label) {
    root.querySelectorAll("[data-layer-step]").forEach(function (step) {
      step.classList.toggle("is-current", step.dataset.layerStep === level);
    });
    if (levelLabel) levelLabel.textContent = label;
  }

  function setRegionButtons(regionId) {
    regionButtons.forEach(function (button) {
      const selected = button.dataset.region === regionId;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    });
  }

  function setCountryButtons(countryName, regionId) {
    countryButtons.forEach(function (button) {
      const country = countries.get(button.dataset.country);
      const selected = button.dataset.country === countryName;
      const inRegion = !regionId || regionId === "world" || (country && country.region === regionId);
      button.classList.toggle("is-active", selected);
      button.hidden = !inRegion;
    });
  }

  function setCityButtons(countryName, cityId) {
    let visibleCount = 0;
    cityButtons.forEach(function (button) {
      const city = cities.get(button.dataset.city);
      const visible = !!city && city.country_map_name === countryName;
      button.hidden = !visible;
      button.classList.toggle("is-active", button.dataset.city === cityId);
      if (visible) visibleCount += 1;
    });
    if (cityList) cityList.classList.toggle("is-visible", visibleCount > 0);
  }

  function selectCountryOutline(countryName) {
    if (!mapReady || !map || !map.getLayer("country-selected")) return;
    map.setFilter("country-selected", ["==", ["get", "map_name"], countryName || ""]);
  }

  function flyTo(view) {
    if (!mapReady || !map || !view) return;
    const options = {
      center: view.center || view.coordinates,
      zoom: Number(view.zoom),
      bearing: 0,
      pitch: 0,
      duration: prefersReducedMotion ? 0 : 1750,
      essential: false
    };
    if (prefersReducedMotion) map.jumpTo(options);
    else map.flyTo(options);
  }

  function stopTour() {
    if (tourTimer) window.clearTimeout(tourTimer);
    tourTimer = null;
    tourPlaying = false;
    tourIndex = 0;
    if (tourButton) tourButton.classList.remove("is-playing");
    if (tourIcon) tourIcon.textContent = "▶";
    if (tourLabel) tourLabel.textContent = "Play journey";
  }

  function focusRegion(regionId, fromTour) {
    const region = regions.get(regionId);
    if (!region) return;
    if (!fromTour) stopTour();

    activeRegion = regionId;
    activeCountry = null;
    activeCity = null;
    selectCountryOutline("");
    setRegionButtons(regionId);
    setCountryButtons(null, regionId);
    setCityButtons(null, null);
    flyTo(region);

    if (regionId === "world") {
      setLevel("world", "World view");
      setDetail("World view", "Follow the light.", "Colored countries are places in the journey. Select one to fly closer; city lights appear at the next level.");
    } else {
      setLevel("country", region.label + " view");
      setDetail("Region view", region.label, "Choose a glowing country on the globe or from the list to move closer and reveal its cities.");
    }
  }

  function focusCountry(countryName, fromTour, skipFlight) {
    const country = countries.get(countryName);
    if (!country) return;
    if (!fromTour) stopTour();

    activeRegion = country.region;
    activeCountry = countryName;
    activeCity = null;
    setRegionButtons(country.region);
    setCountryButtons(countryName, country.region);
    setCityButtons(countryName, null);
    selectCountryOutline(countryName);
    if (!skipFlight) flyTo(country);
    setLevel("country", country.name + " · country view");
    setDetail(country.name, country.note, "The city layer is now active. Select a place below—or click its light on the globe—to move closer.");
  }

  function focusCity(cityId, fromTour) {
    const city = cities.get(cityId);
    if (!city) return;
    if (!fromTour) stopTour();

    focusCountry(city.country_map_name, true, true);
    activeCity = cityId;
    setCityButtons(city.country_map_name, cityId);
    flyTo(city);
    setLevel("city", city.name + " · city view");
    setDetail(city.country, city.name, city.detail + ". Zoom out or choose another place to continue the journey.");

    if (mapReady && map) {
      if (popup) popup.remove();
      popup = new maplibregl.Popup({ closeButton: true, closeOnClick: false, offset: 12 })
        .setLngLat(city.coordinates)
        .setHTML("<strong>" + escapeHTML(city.name) + "</strong><span>" + escapeHTML(city.detail) + "</span>")
        .addTo(map);
    }
  }

  function runTourStep() {
    const stops = travel.tour || [];
    if (!tourPlaying || !stops.length) return;
    if (tourIndex >= stops.length) {
      stopTour();
      return;
    }

    const stop = stops[tourIndex];
    if (stop.type === "region") focusRegion(stop.id, true);
    else if (stop.type === "country") focusCountry(stop.id, true);
    else if (stop.type === "city") focusCity(stop.id, true);

    tourIndex += 1;
    tourTimer = window.setTimeout(runTourStep, prefersReducedMotion ? 900 : 3300);
  }

  function startTour() {
    if (!mapReady) return;
    if (tourPlaying) {
      stopTour();
      return;
    }
    tourPlaying = true;
    tourIndex = 0;
    if (tourButton) tourButton.classList.add("is-playing");
    if (tourIcon) tourIcon.textContent = "Ⅱ";
    if (tourLabel) tourLabel.textContent = "Stop journey";
    runTourStep();
  }

  regionButtons.forEach(function (button) {
    button.addEventListener("click", function () { focusRegion(button.dataset.region, false); });
  });
  countryButtons.forEach(function (button) {
    button.addEventListener("click", function () { focusCountry(button.dataset.country, false); });
  });
  cityButtons.forEach(function (button) {
    button.addEventListener("click", function () { focusCity(button.dataset.city, false); });
  });
  if (resetButton) resetButton.addEventListener("click", function () { focusRegion("world", false); });
  if (tourButton) tourButton.addEventListener("click", startTour);

  if (!window.maplibregl || !window.topojson || !maplibregl.supported()) {
    showFallback();
    return;
  }

  const boundaryTimeout = window.setTimeout(function () {
    if (!mapReady) showFallback();
  }, 12000);

  fetch("/vendor/world-atlas/2/countries-50m.json")
    .then(function (response) {
      if (!response.ok) throw new Error("Country boundaries could not be loaded");
      return response.json();
    })
    .then(function (topology) {
      const world = topojson.feature(topology, topology.objects.countries);
      world.features.forEach(function (feature) {
        const country = countries.get(feature.properties.name);
        feature.properties = Object.assign({}, feature.properties, {
          map_name: feature.properties.name,
          visited: !!country,
          color: country ? country.color : "#0a1421"
        });
      });

      const cityGeoJSON = {
        type: "FeatureCollection",
        features: (travel.cities || []).map(function (city) {
          const country = countries.get(city.country_map_name);
          return {
            type: "Feature",
            geometry: { type: "Point", coordinates: city.coordinates },
            properties: {
              id: city.id,
              name: city.name,
              detail: city.detail,
              color: country ? country.color : "#176bdf"
            }
          };
        })
      };

      const worldRegion = regions.get("world") || { center: [-18, 28], zoom: 0.65 };
      map = new maplibregl.Map({
        container: mapNode,
        center: worldRegion.center,
        zoom: Number(worldRegion.zoom),
        minZoom: 0.35,
        maxZoom: 11,
        attributionControl: false,
        dragRotate: true,
        pitchWithRotate: false,
        style: {
          version: 8,
          projection: { type: "globe" },
          sources: {
            countries: { type: "geojson", data: world },
            cities: { type: "geojson", data: cityGeoJSON }
          },
          layers: [
            {
              id: "ocean",
              type: "background",
              paint: { "background-color": "#dff3ff" }
            },
            {
              id: "country-fill",
              type: "fill",
              source: "countries",
              paint: {
                "fill-color": ["case", ["==", ["get", "visited"], true], ["get", "color"], "#09131f"],
                "fill-opacity": ["case", ["==", ["get", "visited"], true], 0.96, 0.91],
                "fill-outline-color": ["case", ["==", ["get", "visited"], true], "rgba(255,255,255,0.78)", "rgba(172,218,244,0.22)"]
              }
            },
            {
              id: "country-borders",
              type: "line",
              source: "countries",
              paint: {
                "line-color": ["case", ["==", ["get", "visited"], true], "rgba(255,255,255,0.84)", "rgba(146,199,230,0.22)"],
                "line-width": ["case", ["==", ["get", "visited"], true], 0.9, 0.45],
                "line-opacity": 0.9
              }
            },
            {
              id: "country-selected",
              type: "line",
              source: "countries",
              filter: ["==", ["get", "map_name"], ""],
              paint: {
                "line-color": "#ffffff",
                "line-width": ["interpolate", ["linear"], ["zoom"], 1, 1.8, 8, 4],
                "line-blur": 0.35
              }
            },
            {
              id: "city-glow",
              type: "circle",
              source: "cities",
              minzoom: 3.25,
              paint: {
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 3.25, 10, 9, 22],
                "circle-color": ["get", "color"],
                "circle-opacity": 0.28,
                "circle-blur": 0.75
              }
            },
            {
              id: "city-core",
              type: "circle",
              source: "cities",
              minzoom: 3.25,
              paint: {
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 3.25, 4.5, 9, 7],
                "circle-color": "#ffffff",
                "circle-stroke-color": ["get", "color"],
                "circle-stroke-width": 2.5,
                "circle-opacity": 1
              }
            }
          ],
          sky: {
            "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.92, 5, 0.45, 8, 0]
          }
        }
      });

      map.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: false }), "top-right");
      map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: "Natural Earth" }), "bottom-right");

      map.on("load", function () {
        mapReady = true;
        window.clearTimeout(boundaryTimeout);
        if (loadingNode) loadingNode.classList.add("is-ready");
        setCountryButtons(null, "world");
        setCityButtons(null, null);
        map.resize();
      });

      map.on("mouseenter", "country-fill", function (event) {
        const feature = event.features && event.features[0];
        if (feature && countries.has(feature.properties.map_name)) map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "country-fill", function () { map.getCanvas().style.cursor = ""; });
      map.on("click", "country-fill", function (event) {
        const feature = event.features && event.features[0];
        const name = feature && feature.properties.map_name;
        if (name && countries.has(name)) focusCountry(name, false);
      });

      map.on("mouseenter", "city-core", function () { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "city-core", function () { map.getCanvas().style.cursor = ""; });
      map.on("click", "city-core", function (event) {
        const feature = event.features && event.features[0];
        if (feature && cities.has(feature.properties.id)) focusCity(feature.properties.id, false);
      });

      map.on("dragstart", stopTour);
      map.on("zoomstart", function (event) {
        if (event && event.originalEvent) stopTour();
      });
      map.on("error", function () {
        if (!mapReady) showFallback();
      });
    })
    .catch(function () {
      window.clearTimeout(boundaryTimeout);
      showFallback();
    });
})();
