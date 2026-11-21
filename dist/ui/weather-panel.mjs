// Sleek Charlie-style Calendar, Seasons & Time-of-Day Control Drawer.
//
// Lets the player rewind/scrub across the 12-month calendar (Jan–Dec) to smoothly morph
// between Winter Snow (Jan), Sunny Dry Season (Feb–Apr), Nigerian Rainy Season (May–Oct),
// and Harmattan Haze (Nov–Dec), or click any season pill & scrub the 24-hour clock live.

import { GOLDEN_HOUR } from '../core/time.mjs';

const SEASON_META = {
  sunny: { icon: '☀️', label: 'Sunny' },
  harmattan: { icon: '🌫️', label: 'Harmattan' },
  rainy: { icon: '🌧️', label: 'Rainy' },
  snow: { icon: '❄️', label: 'Snow' }
};

function formatClock(hour) {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function createWeatherPanel({
  time,
  onChanged = null,
  toggleBtn = document.getElementById('weatherToggleBtn'),
  drawer = document.getElementById('weatherDrawer')
} = {}) {
  let open = false;
  let lastBadge = '';
  let lastSeason = '';
  let lastMonth = -1;
  let lastMin = -1;
  let lastOpen = false;

  const monthSlider = drawer?.querySelector('#weatherMonthSlider');
  const monthLabel = drawer?.querySelector('#weatherMonthLabel');
  const hourSlider = drawer?.querySelector('#weatherHourSlider');
  const hourLabel = drawer?.querySelector('#weatherHourLabel');
  const playBtn = drawer?.querySelector('#weatherPlayBtn');
  const seasonBtns = drawer ? Array.from(drawer.querySelectorAll('[data-season]')) : [];
  const presetBtns = drawer ? Array.from(drawer.querySelectorAll('[data-hour]')) : [];

  function syncUi(force = false) {
    const s = time.getSeason();
    const minuteTick = Math.floor(time.getHour() * 60);
    const m = time.getMonth();
    if (!force && s === lastSeason && m === lastMonth && minuteTick === lastMin && open === lastOpen) return;
    lastSeason = s;
    lastMonth = m;
    lastMin = minuteTick;
    lastOpen = open;

    const meta = SEASON_META[s] || SEASON_META.sunny;
    const clock = formatClock(time.getHour());
    const mName = time.state.monthName || 'Mar';

    const badge = `${meta.icon} ${mName} · ${meta.label} · ${clock} (G)`;
    if (toggleBtn && badge !== lastBadge) {
      toggleBtn.textContent = badge;
      lastBadge = badge;
    }
    if (!drawer || drawer.hidden) return;

    if (monthSlider && document.activeElement !== monthSlider) {
      monthSlider.value = String(time.getMonth());
    }
    if (monthLabel) {
      monthLabel.textContent = `${mName} · ${meta.label} Season`;
    }
    if (hourSlider && document.activeElement !== hourSlider) {
      hourSlider.value = time.getHour().toFixed(2);
    }
    if (hourLabel) {
      hourLabel.textContent = clock;
    }
    if (playBtn) {
      playBtn.textContent = time.isPaused() ? '▶ Cycle' : '⏸ Pause';
    }
    for (let i = 0; i < seasonBtns.length; i++) {
      const btn = seasonBtns[i];
      btn.classList.toggle('active', btn.dataset.season === s);
    }
  }

  function setOpen(nextOpen) {
    open = Boolean(nextOpen);
    if (drawer) drawer.hidden = !open;
    syncUi();
  }

  toggleBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!open);
  });

  monthSlider?.addEventListener('input', () => {
    time.setMonth(Number(monthSlider.value), false);
    syncUi();
    onChanged?.();
  });

  hourSlider?.addEventListener('input', () => {
    time.setHour(Number(hourSlider.value));
    syncUi();
    onChanged?.();
  });

  playBtn?.addEventListener('click', () => {
    time.setPaused(!time.isPaused());
    syncUi();
  });

  for (const btn of seasonBtns) {
    btn.addEventListener('click', () => {
      time.setSeason(btn.dataset.season, false);
      syncUi();
      onChanged?.();
    });
  }

  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      const val = btn.dataset.hour === 'golden' ? GOLDEN_HOUR : Number(btn.dataset.hour);
      time.setHour(val);
      syncUi();
      onChanged?.();
    });
  }

  // Keep clicks inside the drawer from starting a 3D camera pointer-drag
  drawer?.addEventListener('pointerdown', (e) => e.stopPropagation());

  syncUi();

  return {
    isOpen: () => open,
    setOpen,
    toggle() {
      setOpen(!open);
      return open;
    },
    syncUi(force = true) {
      syncUi(force);
    },
    update() {
      syncUi(false);
    },
    dispose() {}
  };
}
