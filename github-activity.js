(() => {
  const summary = document.querySelector('#activity-summary');
  const calendar = document.querySelector('#activity-calendar');
  const detail = document.querySelector('#activity-detail');
  const scroller = calendar.querySelector('.activity-scroll');
  const months = document.querySelector('#activity-months');
  const grid = document.querySelector('#activity-days');
  const source = 'https://github-contributions-api.jogruber.de/v4/Batisska?y=last';
  const cacheKey = 'batisska-github-activity-v1';
  const millisecondsPerDay = 86_400_000;
  const dateFormat = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
  const monthFormat = new Intl.DateTimeFormat('ru-RU', { month: 'short', timeZone: 'UTC' });
  const numberFormat = new Intl.NumberFormat('ru-RU');
  const plural = new Intl.PluralRules('ru-RU');
  const contributionWords = { one: 'вклад', few: 'вклада', many: 'вкладов', other: 'вклада' };
  const arrowSteps = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
  let buttons = [];
  let selected = -1;
  let loadedDay;
  let nextAttempt = 0;
  let refreshing = false;

  function contributionCount(count) {
    return `${numberFormat.format(count)} ${contributionWords[plural.select(count)]}`;
  }

  function validDays(days) {
    if (!Array.isArray(days) || days.length < 365 || days.length > 371) return false;
    let previous;
    return days.every(({ date, count, level } = {}) => {
      const time = Date.parse(date);
      const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(time) &&
        new Date(time).toISOString().slice(0, 10) === date &&
        Number.isSafeInteger(count) && count >= 0 &&
        Number.isInteger(level) && level >= 0 && level <= 4 &&
        (previous === undefined || time - previous === millisecondsPerDay);
      previous = time;
      return valid;
    });
  }

  function readCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey));
      if (cached && validDays(cached.contributions)) return cached;
    } catch {
      // The calendar also works when storage is disabled.
    }
    return null;
  }

  function showDay(button) {
    detail.textContent = button.getAttribute('aria-label');
  }

  function select(index) {
    if (selected !== index) {
      if (selected >= 0) {
        buttons[selected].tabIndex = -1;
        delete buttons[selected].dataset.selected;
      }
      selected = index;
      buttons[index].tabIndex = 0;
      buttons[index].dataset.selected = '';
    }
    showDay(buttons[index]);
  }

  function render(days, stale = false) {
    const firstRender = !buttons.length;
    const active = grid.contains(document.activeElement);
    // Keep a day the reader picked; otherwise follow the latest day.
    const previousDate = selected < buttons.length - 1 ? buttons[selected]?.dataset.date : undefined;
    const offset = (new Date(days[0].date).getUTCDay() + 6) % 7;
    const weekCount = Math.ceil((days.length + offset) / 7);
    const monthLabels = document.createDocumentFragment();
    const dayCells = document.createDocumentFragment();
    let lastLabel = -3;

    buttons = days.map((day, index) => {
      const date = new Date(day.date);
      const slot = index + offset;
      const week = Math.floor(slot / 7) + 1;
      if ((index === 0 || date.getUTCDate() === 1) && week - lastLabel >= 3 && week < weekCount - 1) {
        const label = document.createElement('span');
        label.textContent = monthFormat.format(date).replace(/\.$/, '');
        label.style.gridColumn = week;
        monthLabels.append(label);
        lastLabel = week;
      }
      const button = document.createElement('button');
      const description = `${dateFormat.format(date)} · ${contributionCount(day.count)}`;
      button.type = 'button';
      button.tabIndex = -1;
      button.dataset.index = index;
      button.dataset.date = day.date;
      button.dataset.level = day.level;
      button.style.gridColumn = week;
      button.style.gridRow = slot % 7 + 1;
      button.title = description;
      button.setAttribute('aria-label', description);
      dayCells.append(button);
      return button;
    });

    calendar.style.setProperty('--activity-weeks', weekCount);
    months.replaceChildren(monthLabels);
    grid.replaceChildren(dayCells);
    selected = -1;
    const previousIndex = days.findIndex((day) => day.date === previousDate);
    select(previousIndex >= 0 ? previousIndex : days.length - 1);
    const total = days.reduce((sum, day) => sum + day.count, 0);
    summary.textContent = `${contributionCount(total)} за год${stale ? ' · сохранённые данные' : ''}`;
    calendar.hidden = false;
    // On narrow screens, start at the latest weeks; later refreshes keep the reader's position.
    if (firstRender) scroller.scrollLeft = scroller.scrollWidth;
    if (active) buttons[selected].focus();
  }

  async function fetchDays(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw new Error('Не удалось загрузить календарь GitHub');
    const { contributions } = await response.json();
    if (!validDays(contributions)) throw new Error('Некорректные данные календаря GitHub');
    return contributions;
  }

  async function showSaved(cached) {
    try {
      const days = cached?.contributions ?? await fetchDays('assets/github-activity.json');
      if (!buttons.length) render(days, true);
    } catch {
      // Fresh data may still arrive.
    }
  }

  async function refresh() {
    const today = new Date().toISOString().slice(0, 10);
    if (refreshing || loadedDay === today || Date.now() < nextAttempt) return;
    refreshing = true;
    const cached = readCache();
    if (cached?.day === today) {
      render(cached.contributions);
      loadedDay = today;
      refreshing = false;
      return;
    }
    // Show saved data at once instead of waiting for the remote service.
    const saved = buttons.length ? null : showSaved(cached);
    try {
      const contributions = await fetchDays(source);
      render(contributions);
      loadedDay = today;
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ day: today, contributions }));
      } catch {
        // Storage is optional.
      }
    } catch {
      nextAttempt = Date.now() + 30 * 60 * 1000;
      await saved;
      if (!buttons.length) {
        summary.textContent = 'Календарь временно недоступен. Активность можно посмотреть в профиле GitHub.';
      }
    } finally {
      refreshing = false;
    }
  }

  grid.addEventListener('pointerover', ({ target }) => {
    if (target.matches('button')) showDay(target);
  });
  grid.addEventListener('pointerleave', () => {
    if (selected >= 0) showDay(buttons[selected]);
  });
  for (const event of ['focusin', 'click']) {
    grid.addEventListener(event, ({ target }) => {
      if (target.matches('button')) select(Number(target.dataset.index));
    });
  }
  grid.addEventListener('keydown', (event) => {
    const step = arrowSteps[event.key];
    if (!event.target.matches('button') || !step) return;
    event.preventDefault();
    const next = Number(event.target.dataset.index) + step;
    buttons[next]?.focus();
  });

  refresh();
  window.setInterval(refresh, 30 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
})();
