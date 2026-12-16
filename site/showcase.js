(() => {
  const gallery = document.querySelector('.showcase');
  const photos = [
    { title: 'Vestrahorn', host: 'visiticeland.com', image: 'vestrahorn.jpg' },
    { title: 'Monument Valley', host: 'navajonationparks.org', image: 'site-assets/monument-valley.jpg' },
    { title: 'Forest light', host: 'unsplash.com', image: 'site-assets/forest.jpg' }
  ];
  const native = gallery.querySelector('.native-story');
  const search = gallery.querySelector('.search-story');
  const order = gallery.querySelector('.order-story');
  const keys = gallery.querySelector('.keyboard-story');
  const query = search.querySelector('input');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const timers = new Map();
  const played = new Set();

  for (const sample of gallery.querySelectorAll('[data-pictures]')) {
    for (const photo of photos) {
      const card = document.createElement('div');
      card.className = 'photo-tab';
      const image = document.createElement('img');
      image.src = photo.image;
      image.alt = '';
      image.loading = 'lazy';
      card.append(image);

      if (sample.dataset.pictures !== 'keys') {
        const caption = document.createElement('span');
        caption.className = 'tab-caption';
        caption.textContent = photo.title;
        if (sample.dataset.pictures === 'search') {
          const domain = document.createElement('small');
          domain.textContent = photo.host;
          caption.append(domain);
        }
        card.append(caption);
      }
      sample.append(card);
    }
  }

  function cancel(scene) {
    for (const timer of timers.get(scene) || []) clearTimeout(timer);
    timers.delete(scene);
  }
  function after(scene, delay, update) {
    const scheduled = timers.get(scene) || new Set();
    timers.set(scene, scheduled);
    const timer = setTimeout(() => {
      scheduled.delete(timer);
      update();
    }, delay);
    scheduled.add(timer);
  }
  function choose(buttons, current) {
    for (const button of buttons) button.setAttribute('aria-pressed', String(button === current));
  }
  function controls(scene, selector, callback) {
    const buttons = scene.querySelectorAll(selector);
    for (const button of buttons) {
      button.addEventListener('click', () => {
        cancel(scene);
        played.add(scene);
        choose(buttons, button);
        callback(button);
      });
    }
  }

  const paletteButtons = native.querySelectorAll('[data-palette-choice]');
  function setPalette(button) {
    native.dataset.palette = button.dataset.paletteChoice;
    native.querySelector('.palette-name').textContent = button.getAttribute('aria-label');
  }
  controls(native, '[data-palette-choice]', setPalette);

  const results = [...search.querySelector('.sample-results').children];
  function filter(value) {
    const term = value.trim().toLowerCase();
    results.forEach((row, index) => {
      const photo = photos[index];
      row.hidden = !(photo.title + ' ' + photo.host).toLowerCase().includes(term);
    });
    search.querySelector('.sample-empty').hidden = results.some(row => !row.hidden);
  }
  function clearExample() {
    if (!query.dataset.example) return;
    delete query.dataset.example;
    query.value = '';
    filter('');
  }
  query.addEventListener('input', () => {
    cancel(search);
    played.add(search);
    filter(query.value);
  });
  query.addEventListener('focus', () => {
    cancel(search);
    played.add(search);
    clearExample();
  });

  const orderButtons = order.querySelectorAll('[data-order]');
  const prints = [...order.querySelector('.order-prints').children];
  function arrange(button) {
    const slots = button.dataset.order === 'browser' ? [0, 1, 2] : [2, 0, 1];
    prints.forEach((print, index) => {
      const slot = slots[index];
      print.style.setProperty('--slot', slot);
      print.style.setProperty('--tilt', [-7, 2, 7][slot] + 'deg');
      print.style.setProperty('--rise', [5, -4, 5][slot] + 'px');
      print.style.zIndex = 3 - slot;
    });
  }
  arrange(orderButtons[0]);
  controls(order, '[data-order]', arrange);

  function pressKeys() {
    if (reducedMotion.matches) return;
    keys.classList.add('holding');
    after(keys, 1050, () => keys.classList.remove('holding'));
  }
  controls(keys, '[data-release-choice]', button => {
    keys.dataset.release = button.dataset.releaseChoice;
    pressKeys();
  });

  function demonstrate(scene) {
    if (scene === native) {
      after(native, 1700, () => {
        choose(paletteButtons, paletteButtons[1]);
        setPalette(paletteButtons[1]);
      });
    } else if (scene === search) {
      const example = 'valley';
      for (let i = 1; i <= example.length; i++) {
        after(search, 750 + i * 155, () => {
          query.dataset.example = 'true';
          query.value = example.slice(0, i);
          filter(query.value);
        });
      }
      after(search, 3650, clearExample);
    } else if (scene === order) {
      after(order, 1150, () => {
        choose(orderButtons, orderButtons[1]);
        arrange(orderButtons[1]);
      });
    } else if (scene === keys) {
      pressKeys();
    }
  }
  const observer = new IntersectionObserver(entries => {
    for (const { target, intersectionRatio } of entries) {
      if (intersectionRatio < .4) {
        cancel(target);
        if (target === keys) keys.classList.remove('holding');
        if (target === search) clearExample();
      } else if (!played.has(target) && !reducedMotion.matches) {
        played.add(target);
        demonstrate(target);
      }
    }
  }, { threshold: .4 });
  for (const scene of gallery.querySelectorAll('[data-scene]')) observer.observe(scene);
  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) return;
    for (const scene of timers.keys()) cancel(scene);
    keys.classList.remove('holding');
    clearExample();
  });
})();
