const route = __ROUTE__;
const destination = __DESTINATION__;
const button = '.stage-row[data-bot="' + destination + '"] .stage-chat';
await page.goto(route);
await page.waitForSelector(button);
await page.waitForSelector('[data-timeline-row-id^="' + route.split('/').pop() + ':"]');
await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 250)));
await page.evaluate(({ destination, button }) => {
  const id = document.querySelector(button).dataset.threadId ?? JSON.parse(localStorage.getItem('radar.botSidebar.v1')).bots.find(bot => bot.key === destination).coordinatorThreadId;
  const sidebarReads = performance.getEntriesByType('resource').filter(entry => new URL(entry.name).pathname.includes('/rpc/')).map(entry => ({ name: new URL(entry.name).pathname.split('/').pop(), bytes: entry.encodedBodySize }));
  const base = '/api/v1/threads/' + id;
  performance.setResourceTimingBufferSize(4000);
  const saved = JSON.parse(localStorage.getItem('radar-scroll:' + id) || 'null');
  function scrollError() {
    const row = document.querySelector('[data-timeline-row-id^="' + id + ':"]');
    const viewport = row?.closest('[data-page-scroll-viewport]');
    if (!viewport || !saved) return null;
    if (saved.atBottom) return Math.round(viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop);
    const line = saved.line;
    if (!line?.row) return null;
    let element = viewport.querySelector('[data-timeline-row-id="' + CSS.escape(line.row) + '"]');
    for (const index of line.path) element = element?.children[index];
    if (!element) return null;
    const text = element.textContent ?? '';
    let hash = 0x811c9dc5;
    for (let i = 0; i < Math.min(96, text.length); i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
    if ((hash | 0) !== line.hash) return null;
    return Math.round(element.getBoundingClientRect().top - viewport.getBoundingClientRect().top - viewport.clientTop - line.offset);
  }
  function readable() {
    const selector = ['assistant', 'user-seed'].map(kind => '[data-timeline-row-id^="' + id + ':' + kind + ':"]').join(',');
    for (const row of document.querySelectorAll(selector)) {
      const body = row.querySelector('[data-markdown-preview]') ?? row.querySelector('[data-message-column]');
      const viewport = row.closest('[data-page-scroll-viewport]');
      if (!body || !viewport || !body.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const clip = viewport.getBoundingClientRect();
      const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim() || node.parentElement.closest('button,script,style,[aria-hidden="true"]')) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          const left = Math.max(0, clip.left, rect.left), right = Math.min(innerWidth, clip.right, rect.right);
          const top = Math.max(0, clip.top, rect.top), bottom = Math.min(innerHeight, clip.bottom, rect.bottom);
          if (right > left && bottom > top && body.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))) return true;
        }
      }
    }
    return false;
  }
  window.chatOpenSample = new Promise((resolve, reject) => {
    document.querySelector(button).addEventListener('click', event => {
      if (!event.isTrusted) return reject(Error('Expected trusted click'));
      const start = performance.now();
      function frame() {
        const visible = readable();
        const elapsed = Math.round(performance.now() - start);
        if (!visible && elapsed < 12000) return requestAnimationFrame(frame);
        const ms = visible ? elapsed : null;
        const scrollErrorAtText = visible ? scrollError() : null;
        setTimeout(() => {
          const resources = performance.getEntriesByType('resource').filter(entry => entry.responseEnd >= start);
          function timing(e) {
            if (!e) return null;
            return { start: Math.round(e.startTime - start), wait: Math.round(e.responseStart - e.requestStart),
              queue: Math.round(e.requestStart - e.startTime), body: Math.round(e.responseEnd - e.responseStart),
              end: Math.round(e.responseEnd - start), bytes: e.encodedBodySize, protocol: e.nextHopProtocol,
              server: e.serverTiming.map(s => [s.name, s.duration]) };
          }
          const path = entry => new URL(entry.name).pathname;
          const timeline = resources.find(e => path(e) === base + '/timeline' && e.startTime >= start);
          const meta = resources.find(e => path(e) === base && e.startTime >= start);
          const rpc = resources.filter(e => path(e).includes('/rpc/') && e.startTime < start + elapsed)
            .map(e => ({ name: path(e).split('/plugins/').pop(), ...timing(e) }));
          const readWrites = resources.filter(e => path(e) === base + '/read' && e.startTime >= start).length;
          resolve({ ms, sidebarReads, timedOut: !visible, timeline: timing(timeline), meta: timing(meta), rpc, readWrites,
            savedAtBottom: saved?.atBottom ?? null, scrollErrorAtText, scrollErrorSettled: scrollError() });
        }, 1200);
      }
      requestAnimationFrame(frame);
    }, { once: true, capture: true });
  });
}, { destination, button });
await page.locator(button).click();
return await page.evaluate(() => window.chatOpenSample);
