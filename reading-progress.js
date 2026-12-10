(() => {
  if (window.MochiReadingProgress) return;
  const prefix = 'mystudy:reading:v1:';
  const script = document.currentScript;
  const privateArticle = document.getElementById('course-article');
  const privateRoutes = (script?.dataset.privateRoutes || '').split(',').filter(Boolean);
  let privateRoute = privateRoutes.includes(location.hash.slice(1)) ? location.hash : '';
  const root = privateArticle || document.querySelector('.article');
  const isNote = !!privateArticle || !!document.querySelector('.toc');
  const memory = new Map();
  const cleanPath = value => decodeURI(value).replace(/index\.html$/, '').replace(/\/$/, '');
  const course = cleanPath(new URL(script?.dataset.course || './', location.href).pathname);
  let active = null, pending = null, timer = null, restoreTimer = null;
  let observer = null, restoring = false, restoreRecord = null;

  function read(key) {
    try {
      const text = localStorage.getItem(prefix + key);
      if (text && text.length < 4096) return JSON.parse(text);
    } catch (_) {}
    return memory.get(key) || null;
  }
  function write(key, value) {
    memory.set(key, value);
    try { localStorage.setItem(prefix + key, JSON.stringify(value)); } catch (_) {}
  }
  function safeURL(value) {
    try {
      const url = new URL(value, location.href);
      if (url.origin !== location.origin) return null;
      url.search = '';
      if (!/^#[a-z0-9-]{1,40}$/i.test(url.hash)) url.hash = '';
      return url;
    } catch (_) { return null; }
  }
  function valid(record) {
    return record?.version === 1 && safeURL(record.href) &&
      Number.isFinite(record.scroll) && record.scroll >= 0 && record.scroll <= 10000000 &&
      Number.isFinite(record.updated) && typeof record.course === 'string';
  }
  function lastCourse(value) {
    const url = safeURL(value);
    if (!url) return null;
    const name = cleanPath(url.pathname);
    const href = read('last:' + name);
    const target = safeURL(href);
    if (!target) return null;
    const record = read('note:' + target.pathname + target.hash);
    if (!valid(record) || record.course !== name) return null;
    return {href: target.pathname + target.hash, scroll: record.scroll};
  }
  const android = /MyStudyMochiAndroid\//.test(navigator.userAgent);
  function setActiveCourse(value) {
    if (!android) return;
    const url = value && safeURL(value);
    write('active-course', url ? {course: cleanPath(url.pathname)} : null);
  }
  function activeCourse() {
    if (!android) return null;
    const entry = read('active-course');
    return typeof entry?.course === 'string' ? entry.course : null;
  }
  function current() {
    if (!isNote) return null;
    const url = safeURL(location.href);
    if (privateArticle) {
      if (privateRoutes.includes(url.hash.slice(1))) privateRoute = url.hash;
      if (!privateArticle.classList.contains('active') || !privateRoute) return null;
      url.hash = privateRoute;
    } else url.hash = '';
    return url.pathname + url.hash;
  }
  function visible() {
    if (!root || innerWidth < 1 || innerHeight < 1) return false;
    try {
      const frame = window.frameElement;
      if (!frame) return true;
      const host = frame.closest('#paper-reader');
      return frame.getBoundingClientRect().width > 0 &&
        !host?.matches('.is-opening,.is-closing,[hidden]');
    } catch (_) { return true; }
  }
  function capture() {
    if (!active || current() !== active || !visible()) return null;
    const height = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    const scroll = Math.min(height, Math.max(0, scrollY));
    const record = {version: 1, href: active, course, scroll, height,
      width: innerWidth, updated: Date.now()};
    // Private notes store numeric position and opaque route IDs only.
    if (!privateArticle) {
      const headings = [...root.querySelectorAll('h2[id],h3[id]')];
      const index = headings.findLastIndex(heading => heading.getBoundingClientRect().top <= 24);
      if (index >= 0) {
        const heading = headings[index], top = heading.getBoundingClientRect().top + scrollY;
        const next = headings[index + 1];
        const end = next ? next.getBoundingClientRect().top + scrollY : height + innerHeight;
        record.anchor = heading.id.slice(0, 240);
        record.offset = scroll - top;
        record.section = Math.max(0, Math.min(1, (scroll - top) / Math.max(1, end - top)));
      }
    }
    return record;
  }
  function commit() {
    clearTimeout(timer); timer = null;
    if (!pending) return;
    write('note:' + pending.href, pending);
    write('last:' + pending.course, pending.href);
    pending = null;
  }
  function save() {
    if (!restoring) pending = capture() || pending;
    commit();
  }
  function flush() {
    save();
    document.querySelectorAll('iframe').forEach(frame => {
      try { frame.contentWindow.MochiReadingProgress?.flush(); } catch (_) {}
    });
  }
  function stopRestore() {
    clearTimeout(restoreTimer); observer?.disconnect(); observer = null;
    restoreRecord = null; restoring = false;
  }
  function applyRestore() {
    const record = restoreRecord;
    if (!record || current() !== active) return;
    const height = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    let target = record.scroll;
    const heading = record.anchor && document.getElementById(record.anchor);
    if (heading && root.contains(heading)) {
      const top = heading.getBoundingClientRect().top + scrollY;
      target = top + (Number.isFinite(record.offset) ? record.offset : 0);
      if (innerWidth !== record.width && Number.isFinite(record.section)) {
        const headings = [...root.querySelectorAll('h2[id],h3[id]')];
        const next = headings[headings.indexOf(heading) + 1];
        const end = next ? next.getBoundingClientRect().top + scrollY : height + innerHeight;
        target = top + record.section * (end - top);
      }
    } else if (innerWidth !== record.width && record.height > 0) {
      target = record.scroll / record.height * height;
    }
    window.scrollTo({top: Math.min(height, target), behavior: 'instant'});
  }
  function restore(record) {
    stopRestore();
    if (!valid(record)) return;
    restoring = true; restoreRecord = record;
    requestAnimationFrame(() => {
      applyRestore();
      requestAnimationFrame(() => { restoring = false; });
    });
    if (window.ResizeObserver) {
      observer = new ResizeObserver(applyRestore);
      observer.observe(root);
    }
    document.fonts?.ready.then(() => { if (restoreRecord === record) applyRestore(); });
    restoreTimer = setTimeout(stopRestore, 3000);
  }
  function sync() {
    const href = current();
    if (href === active) return;
    commit(); stopRestore(); active = href;
    if (!href) return;
    if (!mayRestore()) return;
    restore(read('note:' + href));
  }
  function resume() {
    const href = current();
    if (!href || !mayRestore()) return false;
    const record = read('note:' + href);
    if (!valid(record)) return false;
    active = href; restore(record); return true;
  }
  function mayRestore() {
    if (privateArticle || !location.hash) return true;
    const type = performance.getEntriesByType('navigation')[0]?.type;
    return type === 'reload' || type === 'back_forward';
  }
  window.MochiReadingProgress = {lastCourse, flush, resume, setActiveCourse, activeCourse};
  if (!isNote) return;
  if (privateArticle && !privateRoute) {
    const last = lastCourse(script?.dataset.course || './');
    const hash = last && safeURL(last.href)?.hash;
    if (hash && privateRoutes.includes(hash.slice(1))) {
      privateRoute = hash;
      history.replaceState(history.state, '', location.pathname + hash);
    }
  }
  window.addEventListener('scroll', () => {
    if (restoring) return;
    pending = capture() || pending;
    clearTimeout(timer); timer = setTimeout(commit, 350);
  }, {passive: true});
  for (const event of ['pointerdown', 'wheel', 'touchstart', 'keydown']) {
    document.addEventListener(event, stopRestore, {passive: true, capture: true});
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  document.addEventListener('freeze', flush);
  window.addEventListener('mystudy:background', flush);
  window.addEventListener('pagehide', flush);
  window.addEventListener('pageshow', sync);
  window.addEventListener('hashchange', sync);
  window.addEventListener('load', applyRestore);
  if (privateArticle) {
    new MutationObserver(sync).observe(privateArticle, {attributes: true, childList: true, subtree: true});
  }
  sync();
})();
