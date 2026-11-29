const route = __ROUTE__;
const destination = __DESTINATION__;
const button = '.stage-row[data-bot="' + destination + '"] .stage-chat';
await page.goto(route);
await page.waitForSelector(button);
await page.waitForSelector('[data-timeline-row-id^="' + route.split('/').pop() + ':"]');
await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 250)));
await page.evaluate(({ destination, button }) => {
  const roster = JSON.parse(localStorage.getItem('radar.botSidebar.v1'));
  const id = roster.bots.find(bot => bot.key === destination).coordinatorThreadId;
  const base = '/api/v1/threads/' + id;
  performance.setResourceTimingBufferSize(4000);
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
        if (!readable()) {
          if (performance.now() - start > 12000) return reject(Error('Timed out waiting for readable destination ' + destination));
          return requestAnimationFrame(frame);
        }
        const ms = Math.round(performance.now() - start);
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
          const rpc = resources.filter(e => path(e).includes('/rpc/') && e.startTime < start + ms)
            .map(e => ({ name: path(e).split('/plugins/').pop(), ...timing(e) }));
          const readWrites = resources.filter(e => path(e) === base + '/read' && e.startTime >= start).length;
          const saved = JSON.parse(localStorage.getItem('radar-scroll:' + id) || 'null');
          const row = document.querySelector('[data-timeline-row-id^="' + id + ':"]');
          const viewport = row?.closest('[data-page-scroll-viewport]');
          const bottomGap = viewport ? Math.round(viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop) : null;
          resolve({ ms, timeline: timing(timeline), meta: timing(meta), rpc, readWrites, bottomGap, savedAtBottom: saved?.atBottom ?? null });
        }, 1200);
      }
      requestAnimationFrame(frame);
    }, { once: true, capture: true });
  });
}, { destination, button });
await page.locator(button).click();
return await page.evaluate(() => window.chatOpenSample);
