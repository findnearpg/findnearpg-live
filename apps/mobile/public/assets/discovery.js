// Anonymous discovery only. Escalate to the existing account-aware app for
// anything requiring a session, a permission prompt or a write.
(() => {
  function link(href, text) {
    const element = document.createElement('a');
    element.href = href;
    element.textContent = text;
    return element;
  }

  const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
  const recent = document.getElementById('recent');
  const title = document.querySelector('.catalogue-detail h1');
  const key = 'fnpg.guest.viewed';
  function historyLinks() {
    try {
      const entries = JSON.parse(sessionStorage.getItem(key) || '[]');
      const valid = entries.filter(item => uuid.test(item.id) && typeof item.title === 'string').slice(0, 8);
      const id = location.pathname.split('/')[2];
      if (title && uuid.test(id)) {
        sessionStorage.setItem(key, JSON.stringify([{ id, title: title.textContent },
          ...valid.filter(item => item.id !== id)].slice(0, 8)));
      }
      if (recent && valid.length) {
        const heading = document.createElement('h2');
        heading.textContent = 'Recently viewed';
        const clear = document.createElement('button');
        clear.textContent = 'Clear history';
        clear.onclick = () => {
          sessionStorage.removeItem(key);
          recent.replaceChildren();
        };
        recent.replaceChildren(heading, ...valid.map(item => link('/listing/' + item.id, item.title)), clear);
      }
    } catch { /* Private browsing may disable storage. Search remains usable. */ }
  }
  if (recent || title) addEventListener('pageshow', event => {
    if (event.persisted && title) return;
    historyLinks();
  });

  const container = document.getElementById('featured');
  if (!container) return;
  function card(item) {
    if (item?.status !== 'approved' || !uuid.test(item.id) || typeof item.title !== 'string' ||
        typeof item.isDemo !== 'boolean' || typeof item.area !== 'string' || typeof item.city !== 'string' ||
        !Number.isSafeInteger(item.minRent) || item.minRent < 0 || !Array.isArray(item.photos)) {
      throw new Error('Invalid featured PG');
    }
    const article = document.createElement('article');
    const photo = item.photos[0];
    if (photo) {
      if (!photo.url?.startsWith('/files/' + item.id + '/') ||
          !/^\/files\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$/.test(photo.url)) throw new Error('Invalid photo');
      const image = new Image(640, 413);
      image.loading = 'lazy';
      image.alt = photo.alt || item.title;
      image.src = '/api' + photo.url + '?w=640&f=webp';
      article.append(image);
    }
    const heading = document.createElement('h3');
    heading.append(link('/listing/' + item.id, item.title));
    const price = document.createElement('p');
    price.textContent = (item.isDemo ? 'Demo listing · ' : '') + 'From ₹' + item.minRent.toLocaleString('en-IN') + ' per month';
    const place = document.createElement('p');
    place.append(link('/search?' + new URLSearchParams({ city: item.city, area: item.area }), item.area));
    article.append(heading, price, place);
    return article;
  }

  async function load() {
    const controller = new AbortController();
    const stop = () => controller.abort();
    const timer = setTimeout(stop, 12000);
    addEventListener('pagehide', stop, { once: true });
    container.setAttribute('aria-busy', 'true');
    container.textContent = 'Loading featured PGs…';
    try {
      const response = await fetch('/api/search?city=Bengaluru&page=1&pageSize=4', {
        credentials: 'omit', redirect: 'error', signal: controller.signal,
      });
      if (!response.ok) throw new Error('Search unavailable');
      const { items, total } = await response.json();
      if (!Array.isArray(items) || !Number.isSafeInteger(total) || items.length !== Math.min(total, 4)) {
        throw new Error('Invalid search');
      }
      if (total) {
        const grid = document.createElement('div');
        grid.className = 'catalogue-grid';
        grid.append(...items.map(card));
        container.replaceChildren(grid);
      } else {
        container.replaceChildren('No listings in Bengaluru yet. ', link('/search?city=', 'Browse all cities'));
      }
    } catch {
      const retry = document.createElement('button');
      retry.textContent = 'Retry';
      retry.onclick = load;
      container.replaceChildren('Featured PGs are temporarily unavailable. ', retry);
    } finally {
      clearTimeout(timer);
      removeEventListener('pagehide', stop);
      container.removeAttribute('aria-busy');
    }
  }
  load();
})();
