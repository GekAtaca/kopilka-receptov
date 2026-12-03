// ═══════════════════════════════════════════════════
// timer.js — логика таймеров и колесиков выбора времени
// ═══════════════════════════════════════════════════

const modalTimerList = document.getElementById('modalTimerList');
const modalTimerNew  = document.getElementById('modalTimerNew');
const timerListEl    = document.getElementById('timerList');
const timerAlert     = document.getElementById('timerAlert');

let tnCurrentRecipeId = null;
let tnWheelValues = { hours: 0, mins: 5, secs: 0 };
let timerAddMode = false;
let timerAddingToId = null;

// ─── 1. Копирование темы для модалок ───
function applyThemeToModals() {
  document.querySelectorAll('#modalTimerList .modal-box, #modalTimerNew .modal-box').forEach(box => {
    ['style','palette','theme','shadow'].forEach(key => {
      const attr = 'data-' + key;
      const val = document.body.getAttribute(attr);
      if (val) box.setAttribute(attr, val);
      else box.removeAttribute(attr);
    });
  });
}

// ─── 2. Инициализация колесиков (Wheel Picker) ───
function initWheel(el, maxVal, type) {
  let itemsHtml = '';
  for (let i = 0; i <= maxVal; i++) {
    itemsHtml += `<div class="tn-wheel-item" data-val="${i}">${String(i).padStart(2, '0')}</div>`;
  }
  
  // Три копии подряд для бесконечной прокрутки
  el.innerHTML = itemsHtml + itemsHtml + itemsHtml;
  
  // Присваиваем индекс каждому элементу для клика
  const items = el.querySelectorAll('.tn-wheel-item');
  items.forEach((item, idx) => item.dataset.idx = idx);
  
  const itemHeight = 30;
  const totalItems = maxVal + 1;
  const singleHeight = totalItems * itemHeight;

  // Начальная прокрутка ровно на среднюю секцию
  const startVal = type === 'hours' ? 0 : (type === 'mins' ? 5 : 0);
  
  // Обновляем значения
  if (type === 'hours') tnWheelValues.hours = startVal;
  if (type === 'mins')  tnWheelValues.mins  = startVal;
  if (type === 'secs')  tnWheelValues.secs  = startVal;

  // Устанавливаем скролл без анимации (мгновенно)
  setTimeout(() => {
    el.scrollTop = singleHeight + startVal * itemHeight;
    updateActiveWheelItem(el);
  }, 50);

  // Прокрутка колесом мыши ровно на 1 шаг
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const direction = e.deltaY > 0 ? 1 : -1;
    const currentIndex = Math.round(el.scrollTop / itemHeight);
    let targetIndex = currentIndex + direction;
    
    el.scrollTo({ top: targetIndex * itemHeight, behavior: 'smooth' });
  }, { passive: false });

  // Клик по числу
  el.addEventListener('click', (e) => {
    const item = e.target.closest('.tn-wheel-item');
    if (!item) return;
    const idx = parseInt(item.dataset.idx, 10);
    el.scrollTo({ top: idx * itemHeight, behavior: 'smooth' });
  });

  // Отслеживаем скролл (для свайпов)
  el.addEventListener('scroll', () => {
    // Телепортация при выходе за пределы средней секции
    if (el.scrollTop < singleHeight - itemHeight * 2) {
        el.scrollTop += singleHeight;
    } else if (el.scrollTop >= singleHeight * 2 - itemHeight * 2) {
        el.scrollTop -= singleHeight;
    }

    requestAnimationFrame(() => updateActiveWheelItem(el));
  });
}

function updateActiveWheelItem(el) {
  const itemHeight = 30;
  // Берем индекс, который ровно по центру (высота 150, центр 75, но так как padding 60, центрируем по скроллу)
  const index = Math.round(el.scrollTop / itemHeight);
  const items = el.querySelectorAll('.tn-wheel-item');
  
  if (!items[index]) return;

  // Снимаем класс со старого
  const currentActive = el.querySelector('.tn-wheel-item.active');
  if (currentActive) currentActive.classList.remove('active');
  
  // Вешаем новый
  items[index].classList.add('active');
  
  // Обновляем значения
  const val = parseInt(items[index].dataset.val, 10);
  if (el.id === 'tnHours') tnWheelValues.hours = val;
  if (el.id === 'tnMins')  tnWheelValues.mins  = val;
  if (el.id === 'tnSecs')  tnWheelValues.secs  = val;
}

// ─── 3. Открытие модалки списка таймеров ───
async function openTimerList(recipeId) {
  tnCurrentRecipeId = recipeId;
  applyThemeToModals();
  await renderTimerList();
  modalTimerList.style.display = 'flex';
}

// Функция для плавающей кнопки (открывает общий список)
async function openGlobalTimerList() {
  openTimerList(null);
}

async function renderTimerList() {
  let timers = [];
  if (tnCurrentRecipeId) {
    timers = await Storage.getTimersForRecipe(tnCurrentRecipeId);
  } else {
    timers = await Storage.getTimers(); // Все таймеры
  }
  
  const now = Date.now();
  
  if (timers.length === 0) {
    timerListEl.innerHTML = `<div class="timer-empty">Нет активных таймеров</div>`;
    return;
  }

  // Если это общий список, подтягиваем названия рецептов
  let recipesMap = {};
  if (!tnCurrentRecipeId) {
    const allRecipes = await Storage.getAllRecipes();
    allRecipes.forEach(r => recipesMap[r.id] = r);
  }

    timerListEl.innerHTML = timers.map(t => {
    const left = Math.max(0, t.endsAt - now);
    const h = Math.floor(left / 3600000);
    const m = Math.floor((left % 3600000) / 60000);
    const s = Math.floor((left % 60000) / 1000);
    const timeStr = h > 0 
      ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    
    const stepStr = t.step ? `Шаг ${t.step}` : 'Без привязки';
    
    let recipeTitle = '';
    if (!tnCurrentRecipeId) {
      const r = recipesMap[t.recipeId];
      recipeTitle = r ? r.name : 'Рецепт';
    }

    const devName = t.deviceName ? escapeHtml(t.deviceName) : 'Без устройства';
    const metaStr = `${devName} · ${stepStr}`;

    return `
      <div class="timer-item" data-recipe-id="${t.recipeId}" data-device-idx="${t.deviceIndex || 0}" data-version="${t.versionNum || 1}">
        <div class="timer-item-info">
          ${recipeTitle ? `<div class="timer-item-recipe" style="font-weight:800; font-size:15px; margin-bottom:2px;">${recipeTitle}</div>` : ''}
          <div class="timer-item-step">${metaStr}</div>
          <div class="timer-item-time">${timeStr} осталось</div>
        </div>
        <div class="timer-item-actions">
          <button type="button" class="timer-item-add-btn" data-id="${t.id}" title="Добавить время">+</button>
          <button type="button" class="timer-item-del" data-id="${t.id}" title="Удалить">✕</button>
        </div>
      </div>
    `;
  }).join('');
}

// Функция для обновления цифр на кнопках в карточках
async function updateTimerButtons() {
  const timers = await Storage.getTimers();
  const now = Date.now();
  const activeTimers = timers.filter(t => t.endsAt > now);
  
  const countByRecipe = {};
  activeTimers.forEach(t => {
    countByRecipe[t.recipeId] = (countByRecipe[t.recipeId] || 0) + 1;
  });

  // Обновляем маленькие карточки
  document.querySelectorAll('.card').forEach(card => {
    const id = card.dataset.recipeId;
    const btn = card.querySelector('[data-action="open-timer"]');
    if (btn) {
      const count = countByRecipe[id] || 0;
      btn.innerHTML = count > 0 ? `⏱ ${count}` : `⏱`;
    }
  });

  // Обновляем большую карточку (если открыта)
  if (typeof currentRecipeId !== 'undefined' && currentRecipeId) {
    const bigBtn = document.querySelector('[data-action="timer"]');
    if (bigBtn) {
      const count = countByRecipe[currentRecipeId] || 0;
      bigBtn.innerHTML = count > 0 ? `⏱ ${count}` : `⏱`;
    }
  }
}

// ─── 4. Логика запуска нового таймера ───
async function startNewTimer() {
  const totalSecs = tnWheelValues.hours * 3600 + tnWheelValues.mins * 60 + tnWheelValues.secs;
  
  if (totalSecs === 0) {
    if (typeof showToast === 'function') showToast('Выберите время');
    return;
  }

  if (timerAddMode && timerAddingToId) {
    // РЕЖИМ ДОБАВЛЕНИЯ ВРЕМЕНИ
    const timer = await Storage.getTimer(timerAddingToId);
    if (timer) {
      timer.endsAt += totalSecs * 1000;
      await Storage.saveTimer(timer);
    }
    timerAddMode = false;
    timerAddingToId = null;
    modalTimerNew.style.display = 'none';
    await renderTimerList();
    updateTimerButtons();
    return;
  }

  // РЕЖИМ СОЗДАНИЯ НОВОГО ТАЙМЕРА
  const stepDropdown = document.querySelector('[data-field="timer-step"]');
  const selectedStep = stepDropdown ? stepDropdown.dataset.val : '';
  const soundEnabled = document.getElementById('timerSoundToggle').checked;

  const versionNum = (typeof currentRecipeObj !== 'undefined' && currentRecipeObj) ? (currentRecipeObj.currentVersion || 1) : 1;
  let deviceIdx = (typeof activeDeviceIndex !== 'undefined') ? activeDeviceIndex : 0;
  let deviceName = '';
  let versionName = '';
  
  if (typeof currentRecipeObj !== 'undefined' && currentRecipeObj) {
    if (currentRecipeObj.devicesData && currentRecipeObj.devicesData[deviceIdx]) {
      deviceName = currentRecipeObj.devicesData[deviceIdx].device || '';
    } else if (currentRecipeObj.device) {
      deviceName = currentRecipeObj.device;
    }
    versionName = currentRecipeObj.name;
  }

  const timer = {
    recipeId: tnCurrentRecipeId,
    step: selectedStep || null,
    endsAt: Date.now() + totalSecs * 1000,
    sound: soundEnabled,
    versionNum: versionNum,
    deviceIndex: deviceIdx,
    deviceName: deviceName
  };

  await Storage.saveTimer(timer);
  modalTimerNew.style.display = 'none';
  await renderTimerList();
  updateTimerButtons();
}

// ─── 5. Звук (Web Audio API) ───
let audioCtx = null;
let beepInterval = null;
let beepTimeout = null;

function playBeep() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  
  const play = (delay) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.type = 'sine'; // Мягкая синусоида
    osc.frequency.value = 660; // Нота Ми (мягче, чем 880)
    
    const t = audioCtx.currentTime + delay;
    
    // Плавное нарастание и затухание (без щелчков)
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.3, t + 0.05);
    gain.gain.setValueAtTime(0.3, t + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.3);
    
    osc.start(t);
    osc.stop(t + 0.35);
  };
  
  play(0);   // Первый бип
  play(0.3); // Второй бип
}

function startAlarmSound() {
  stopAlarmSound(); // на всякий случай
  playBeep();
  beepInterval = setInterval(playBeep, 2000);
  // Автостоп через 30 секунд
  beepTimeout = setTimeout(stopAlarmSound, 30000);
}

function stopAlarmSound() {
  if (beepInterval) clearInterval(beepInterval);
  if (beepTimeout) clearTimeout(beepTimeout);
  beepInterval = null;
  beepTimeout = null;
}

// ─── 6. Уведомление ───
let activeAlertTimer = null;

function showTimerAlert(timer) {
  activeAlertTimer = timer;
  
  // Собираем красивое название
  let titleStr = `В рецепте «${timer.recipeName || 'Рецепт'}»`;
  if (timer.versionNum > 1) titleStr += ` (Версия ${timer.versionNum})`;
  if (timer.deviceName) titleStr += ` [${timer.deviceName}]`;
  
  const stepStr = timer.step ? `к шагу ${timer.step}` : 'без привязки к шагу';
  
  document.getElementById('timerAlertTitle').textContent = '⏱ Таймер сработал';
  document.getElementById('timerAlertText').textContent = `${titleStr} ${stepStr} закончился таймер.`;
  
  timerAlert.style.display = 'flex';
  applyThemeToModals();
  
  ['style','palette','theme'].forEach(key => {
    const attr = 'data-' + key;
    const val = document.body.getAttribute(attr);
    if (val) timerAlert.setAttribute(attr, val);
    else timerAlert.removeAttribute(attr);
  });

  // Добавляем кнопку +1 мин, если её нет
  const actionsWrap = document.querySelector('.timer-alert-actions');
  if (actionsWrap) {
    let addBtn = actionsWrap.querySelector('.timer-alert-add');
    if (!addBtn) {
      addBtn = document.createElement('button');
      addBtn.className = 'timer-alert-add';
      addBtn.textContent = '+ Время';
      addBtn.style.marginRight = '8px';
      addBtn.onclick = () => {
        stopAlarmSound();
        timerAlert.style.display = 'none';
        timerAddMode = true;
        timerAddingToId = timer.id;
        document.getElementById('timerNewClose').previousElementSibling.textContent = '⏱ Добавить время';
        document.getElementById('timerStartBtn').textContent = 'Добавить';
        document.getElementById('timerAddBtn').click();
      };
      actionsWrap.insertBefore(addBtn, actionsWrap.firstChild);
    }
  }

  if (timer.sound) startAlarmSound();
}

// ─── 7. Фоновый тик каждую секунду ───
setInterval(async () => {
  // 1. Обновляем список в модалке, если она открыта
  if (modalTimerList.style.display === 'flex') {
    await renderTimerList();
  }
  
  // 1.2. Обновляем цифры на кнопках в карточках
  await updateTimerButtons();

  // 2. Проверяем, не истекли ли таймеры
  const expired = await Storage.getExpiredTimers();
  if (expired.length > 0) {
    // Берем первый истекший, удаляем из БД и показываем
    const t = expired[0];
    await Storage.deleteTimer(t.id);
    
    // Обновляем список, если открыт
    if (modalTimerList.style.display === 'flex') await renderTimerList();
    
    // Показываем уведомление (если уже висит другое, просто заменим)
    showTimerAlert(t);
  }
}, 1000);

// ─── 8. Обработчики событий интерфейса ───
document.getElementById('timerAddBtn').addEventListener('click', async () => {
  // Если это не режим добавления, значит мы создаем новый — сбрасываем заголовки
  if (!timerAddMode) {
    document.getElementById('timerNewClose').previousElementSibling.textContent = '⏱ Новый таймер';
    document.getElementById('timerStartBtn').textContent = 'Запустить';
  }
  
  modalTimerNew.style.display = 'flex';

  // Загружаем актуальные данные рецепта из базы, чтобы взять правильные шаги
  if (tnCurrentRecipeId) {
    const freshRecipe = await Storage.getRecipe(tnCurrentRecipeId);
    if (freshRecipe) {
      const devMarks = await Storage.getMarks('device');
      const devMark = devMarks.find(m => m.recipeId === tnCurrentRecipeId);
      const activeDevIdx = devMark ? parseInt(devMark.extra, 10) : 0;
      
      const stepMenu = document.getElementById('timerStepMenu');
      stepMenu.innerHTML = `<div class="me-dropdown-item active" data-val="">Без привязки</div>`;
      
      let activeSteps = [];
      if (freshRecipe.devicesData && freshRecipe.devicesData[activeDevIdx]) {
        activeSteps = freshRecipe.devicesData[activeDevIdx].steps || [];
      } else if (freshRecipe.steps) {
        activeSteps = freshRecipe.steps;
      }

      activeSteps.forEach((s, i) => {
        stepMenu.innerHTML += `<div class="me-dropdown-item" data-val="${i+1}">Шаг ${i+1}</div>`;
      });
    }
  }
  
  // Сброс колесиков (центр средней секции, без анимации)
  const hEl = document.getElementById('tnHours');
  const mEl = document.getElementById('tnMins');
  const sEl = document.getElementById('tnSecs');
  
  hEl.style.scrollBehavior = 'auto';
  mEl.style.scrollBehavior = 'auto';
  sEl.style.scrollBehavior = 'auto';
  
  hEl.scrollTop = (24 * 30) + 0;
  mEl.scrollTop = (60 * 30) + (5 * 30);
  sEl.scrollTop = (60 * 30) + 0;
  
  // Принудительно обновляем активные элементы
  updateActiveWheelItem(hEl);
  updateActiveWheelItem(mEl);
  updateActiveWheelItem(sEl);
  
  tnWheelValues = { hours: 0, mins: 5, secs: 0 };
  
  // Возвращаем плавность
  setTimeout(() => {
    hEl.style.scrollBehavior = '';
    mEl.style.scrollBehavior = '';
    sEl.style.scrollBehavior = '';
  }, 100);
  
  // Сброс дропдауна
  const dd = document.querySelector('[data-field="timer-step"]');
  if (dd) {
    dd.dataset.val = '';
    dd.querySelector('.me-dd-label').textContent = 'Без привязки';
    dd.querySelectorAll('.me-dropdown-item').forEach(item => item.classList.remove('active'));
    dd.querySelector('.me-dropdown-item[data-val=""]').classList.add('active');
  }

});

// Закрытие модалок
document.getElementById('timerListClose').addEventListener('click', () => modalTimerList.style.display = 'none');
document.getElementById('timerNewClose').addEventListener('click', () => modalTimerNew.style.display = 'none');

// Клик по таймеру (открытие рецепта) или удаление
timerListEl.addEventListener('click', async (e) => {
  // Кнопка "Добавить время" (+)
  if (e.target.closest('.timer-item-add-btn')) {
    const id = e.target.closest('.timer-item-add-btn').dataset.id;
    const timer = await Storage.getTimer(id);
    if (!timer) return;
    
    timerAddMode = true;
    timerAddingToId = id;
    
    // Настраиваем модалку под добавление
    document.getElementById('timerNewClose').previousElementSibling.textContent = '⏱ Добавить время';
    document.getElementById('timerStartBtn').textContent = 'Добавить';
    
    // Открываем модалку (логика сброса колесиков уже есть в обработчике кнопки +)
    document.getElementById('timerAddBtn').click();
    return;
  }

  // Кнопка удаления (✕)
  if (e.target.classList.contains('timer-item-del')) {
    const id = e.target.dataset.id;
    await Storage.deleteTimer(id);
    await renderTimerList();
    updateTimerButtons();
    return;
  }
  
  // Клик по самому таймеру (открытие рецепта)
  const item = e.target.closest('.timer-item');
  if (item && !e.target.closest('.timer-item-actions')) {
    const recipeId = item.dataset.recipeId;
    const deviceIdx = parseInt(item.dataset.deviceIdx, 10);
    const version = parseInt(item.dataset.version, 10);
    
    modalTimerList.style.display = 'none';
    if (recipeId && typeof openRecipeCard === 'function') {
      openRecipeCard(recipeId, deviceIdx, version);
    }
  }
});

// Кнопка Запустить
document.getElementById('timerStartBtn').addEventListener('click', startNewTimer);
// Открытие/закрытие дропдауна в модалке таймера
modalTimerNew.addEventListener('click', (e) => {
  const btn = e.target.closest('.me-dropdown-btn');
  if (btn) {
    e.stopPropagation();
    const dd = btn.closest('.me-dropdown');
    const isOpen = dd.classList.contains('open');
    modalTimerNew.querySelectorAll('.me-dropdown').forEach(d => d.classList.remove('open'));
    if (!isOpen) dd.classList.add('open');
  }
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('#modalTimerNew .me-dropdown')) {
    modalTimerNew.querySelectorAll('.me-dropdown').forEach(d => d.classList.remove('open'));
  }
});

// Дропдаун шагов
document.getElementById('timerStepMenu').addEventListener('click', (e) => {
  if (e.target.classList.contains('me-dropdown-item')) {
    const val = e.target.dataset.val;
    const dd = document.querySelector('[data-field="timer-step"]');
    dd.dataset.val = val;
    dd.querySelector('.me-dd-label').textContent = e.target.textContent;
    dd.querySelectorAll('.me-dropdown-item').forEach(i => i.classList.remove('active'));
    e.target.classList.add('active');
    dd.classList.remove('open');
  }
});

// Уведомление: Остановить звук
document.getElementById('timerAlertStop').addEventListener('click', () => {
  stopAlarmSound();
  document.getElementById('timerAlertStop').style.display = 'none'; // прячем кнопку
});

// Уведомление: Закрыть
document.getElementById('timerAlertClose').addEventListener('click', () => {
  stopAlarmSound();
  timerAlert.style.display = 'none';
  document.getElementById('timerAlertStop').style.display = ''; // возвращаем кнопку для следующего раза
});

// Уведомление: Переход к рецепту
document.getElementById('timerAlertBody').addEventListener('click', () => {
  if (activeAlertTimer) {
    stopAlarmSound();
    timerAlert.style.display = 'none';
    document.getElementById('timerAlertStop').style.display = '';
    
    if (typeof closeRecipeCard === 'function') closeRecipeCard();
    if (typeof openRecipeCard === 'function') {
      openRecipeCard(activeAlertTimer.recipeId, activeAlertTimer.deviceIndex, activeAlertTimer.versionNum);
    }
    
    activeAlertTimer = null;
  }
});

// Инициализация колесиков при загрузке
initWheel(document.getElementById('tnHours'), 23, 'hours');
initWheel(document.getElementById('tnMins'), 59, 'mins');
initWheel(document.getElementById('tnSecs'), 59, 'secs');