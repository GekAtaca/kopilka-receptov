// ═══════════════════════════════════════════════════
// render.js — превращает объект рецепта в HTML.
// ═══════════════════════════════════════════════════

// ─── Подписи приёма пищи (англ → русский капс) ───
const MEAL_LABEL = {
  breakfast: 'ЗАВТРАК',
  lunch:     'ОБЕД',
  dinner:    'УЖИН',
  snack:     'ПЕРЕКУС'
};

// Память для раскрытых карточек, чтобы они не сворачивались при обновлении
window.expandedRecipes = window.expandedRecipes || new Set();
// Память для позиции скролла, чтобы чекбоксы не выбрасывали наверх
window.cardScrollPositions = window.cardScrollPositions || {};

// ─── Экранирование HTML ───
function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, ''');
}

// ─── Красивое число ───
function formatAmount(n) {
  if (n == null) return '';
  const r = Math.round(n * 100) / 100;
  if (Number.isInteger(r)) return String(r);
  return String(r).replace('.', ',');
}

// ─── Пересчёт КБЖУ для выбранного устройства ───
function calcRecipeKbzhu(ingredients, portions, fallbackSnapshot) {
  const list = ingredients || [];
  const hasKcalData = list.some(ing => typeof ing.kcal === 'number');
  if (!hasKcalData) {
    return fallbackSnapshot || { kcal: '—', protein: '—', fat: '—', carbs: '—' };
  }

  let totalKcal = 0, totalProt = 0, totalFat = 0, totalCarb = 0;
  list.forEach(ing => {
    let grams = parseFloat(ing.amount) || 0;
    if (ing.unit === 'мл') grams = grams * (ing.density || 1);
    if (ing.unit === 'шт') grams = grams * (ing.weightPerPiece || 100);
    const ratio = grams / 100;
    totalKcal += (ing.kcal || 0) * ratio;
    totalProt += (ing.protein || 0) * ratio;
    totalFat += (ing.fat || 0) * ratio;
    totalCarb += (ing.carbs || 0) * ratio;
  });

  const p = portions || 2;
  return {
    kcal: Math.round(totalKcal / p),
    protein: Math.round((totalProt / p) * 10) / 10,
    fat: Math.round((totalFat / p) * 10) / 10,
    carbs: Math.round((totalCarb / p) * 10) / 10
  };
}

// ─── Данные рецепта под выбранное устройство (общее для обеих карточек) ───
function getRecipeDeviceView(recipe, savedDeviceIdx) {
  const devicesList = (recipe.devicesData && recipe.devicesData.length > 0)
    ? recipe.devicesData
    : null;

  if (!devicesList) {
    return {
      idx: 0,
      devicesList: [],
      hasMultipleDevices: false,
      deviceName: recipe.device || '',
      ingredients: recipe.ingredients || [],
      steps: recipe.steps || [],
      time: recipe.time || '',
      kbzhu: recipe.kbzhuSnapshot || {}
    };
  }

  const parsedIdx = parseInt(savedDeviceIdx, 10);
  const idx = (!isNaN(parsedIdx) && parsedIdx >= 0 && parsedIdx < devicesList.length)
    ? parsedIdx
    : 0;

  const active = devicesList[idx];
  const hasMultipleDevices = devicesList.length > 1;
  const deviceName = active.device || (hasMultipleDevices ? 'Без названия' : '');

  let time = active.time || '';
  if (active.timeSplit) {
    let sum = 0;
    (active.timeStages || []).forEach(st => sum += (parseFloat(st.mins) || 0));
    time = sum || '';
  }

  const ingredients = active.ingredients || [];
  const kbzhu = calcRecipeKbzhu(
    ingredients,
    recipe.portions || 2,
    idx === 0 ? recipe.kbzhuSnapshot : null
  );

  return {
    idx,
    devicesList,
    hasMultipleDevices,
    deviceName,
    ingredients,
    steps: active.steps || [],
    time,
    kbzhu
  };
}

// ─── Сохранение / загрузка выбранного устройства в базу ───
async function loadActiveDevice(recipeId) {
  if (!recipeId) return 0;
  const marks = await Storage.getMarks('device');
  const found = marks.find(m => m.recipeId === recipeId);
  return found ? (parseInt(found.extra, 10) || 0) : 0;
}

async function saveActiveDevice(recipeId, idx) {
  if (!recipeId) return;
  await Storage.removeMark('device', recipeId);
  await Storage.addMark('device', recipeId, String(idx));
}

// ─── Карточка рецепта (маленькая) ───
function renderRecipeCard(recipe, ingMarks, isFav, isCooked, isWant, savedPortions,


= (recipe.photos && recipe.photos[0]) || '';
  const imgHtml = firstPhoto
    ? `<img src="${escapeHtml(firstPhoto)}" alt="" onerror="this.style.display='none'">`
    : '';

  const totalIng = view.ingredients.length;
  let markedCount = 0;
  if (ingMarks) {
    view.ingredients.forEach(ing => {
      if (ingMarks.has(ing.name)) markedCount++;
    });
  }
  const buyCount = markedCount > 0 ? markedCount : totalIng;

  return `
    <div class="card ${isExpanded ? 'show-all' : ''}" data-recipe-id="${escapeHtml(recipe.id)}">
      <div class="card-img">
        ${imgHtml}
        <span class="badge">${label}</span>
        <div class="img-icons">
          <button class="ic ${isFav ? 'active' : ''}" data-action="toggle-favorite-small">❤</button>
          <button class="ic ${isCooked ? 'active' : ''}" data-action="toggle-cooked-small">${isCooked ? '✅' : '👨‍🍳'}</button>
          <button class="ic ${isWant ? 'active' : ''}" data-action="toggle-want-small">🔖</button>
          <button class="ic" data-action="open-plan-small">📅</button>
        </div>
        <div class="card-plan-dropdown">
          <label class="b-plan-row"><input type="checkbox" value="family"><span>Семейный</span></label>
          <label class="b-plan-row"><input type="checkbox" value="child"><span>Для ребёнка</span></label>
          <label class="b-plan-row"><input type="checkbox" value="events"><span>События</span></label>
        </div>
      </div>
      <div class="card-body">
        <div class="title">${escapeHtml(recipe.name)}</div>
        <div class="tags">${tagsHtml}</div>
        ${kcalRow}
        
        <!-- Зона скролла (теперь сюда входит и заголовок ингредиентов) -->
        <div class="card-scroll-area">
          <div class="ing-header">
            <div class="ing-header-left">
              <span class="ing-title">Ингредиенты:</span>
              <button type="button" class="ing-clear" data-action="clear-ingredients-small" title="Очистить отметки">🧹</button>
            </div>
            <span class="portions" data-base="${baseP}">
              <button data-action="portions-minus-small">−</button>
              <span class="num" data-action="reset-portions-small" style="cursor:pointer;">${currP}</span>
              <button data-action="portions-plus-small">+</button>
            </span>
          </div>
          <ul class="ing-list">${ingRows}</ul>
          ${smallStepsHtml}
        </div>
        
        ${toggleBtnHtml}
        ${deviceHtml}
        ${noteHtml}
      </div>
      <div class="actions">
        <button class="primary">🛒 ${buyCount}</button>
        <button data-action="open-timer">⏱</button>
        <button data-action="edit-note-small" title="Заметка">📝</button>
        <button data-action="edit-recipe">✎ Изменить</button>
        ${versionsBtn}
      </div>
    </div>
  `;
}

// ═══════════════════════════════════════════════════
// Разложить все рецепты по секциям Главной.
// ═══════════════════════════════════════════════════
async function renderAllRecipes() {
  const all = await Storage.getAllRecipes();
  
  const [ingMarks, favMarks, cookedMarks, wantMarks, portMarks, deviceMarks] = await Promise.all([
    Storage.getMarks('ingredient'),
    Storage.getMarks('favorite'),
    Storage.getMarks('cooked'),
    Storage.getMarks('want'),
    Storage.getMarks('portions'),
    Storage.getMarks('device')
  ]);

  const ingMarksByRecipe = {};
  ingMarks.forEach(m => {
    if (!ingMarksByRecipe[m.recipeId]) ingMarksByRecipe[m.recipeId] = new Set();
    ingMarksByRecipe[m.recipeId].add(m.extra);
  });

  const portionsByRecipe = {};
  portMarks.forEach(m => portionsByRecipe[m.recipeId] = m.extra);

  const deviceByRecipe = {};
  deviceMarks.forEach(m => deviceByRecipe[m.recipeId] = m.extra);

  const favIds = new Set(favMarks.map(m => m.recipeId));
  const cookedIds = new Set(cookedMarks.map(m => m.recipeId));
  const wantIds = new Set(wantMarks.map(m => m.recipeId));

  const meals = ['breakfast', 'lunch', 'dinner', 'snack'];

  meals.forEach(meal => {
    const section = document.querySe


lector('.recipes-section[data-meal="' + meal + '"]');
    if (!section) return;

    const grid    = section.querySelector('.recipes-grid');
    const counter = section.querySelector('.recipes-section-count');
    if (!grid) return;

    const list = all.filter(r => r.meal === meal);
    grid.innerHTML = list.map(r => {
      return renderRecipeCard(
        r, 
        ingMarksByRecipe[r.id], 
        favIds.has(r.id), 
        cookedIds.has(r.id), 
        wantIds.has(r.id),
        portionsByRecipe[r.id],
        deviceByRecipe[r.id]
      );
    }).join('');
    if (counter) counter.textContent = list.length;

    // Восстанавливаем позицию скролла, если она была сохранена
    list.forEach(r => {
      const id = String(r.id);
      if (window.cardScrollPositions[id]) {
        const cardEl = grid.querySelector(`.card[data-recipe-id="${id}"]`);
        if (cardEl) {
          const scrollArea = cardEl.querySelector('.card-scroll-area');
          if (scrollArea) {
            scrollArea.scrollTop = window.cardScrollPositions[id];
          }
        }
      }
    });
  });
}

// ─── Обработчики кликов ───
document.addEventListener('click', async (e) => {
  // ─── Выбор устройства из выпадающего меню маленькой карточки ───
  const selectDevBtn = e.target.closest('.card [data-action="select-device-small"]');
  if (selectDevBtn) {
    e.stopPropagation();
    const card = selectDevBtn.closest('.card');
    if (card && card.dataset.recipeId) {
      const idx = parseInt(selectDevBtn.dataset.deviceIdx, 10) || 0;
      await saveActiveDevice(card.dataset.recipeId, idx);
      await renderAllRecipes();
    }
    return;
  }

  // ─── Открытие/закрытие меню устройств в маленькой карточке ───
  const toggleDevBtn = e.target.closest('.card [data-action="toggle-device-menu"]');
  if (toggleDevBtn) {
    e.stopPropagation();
    const wasOpen = toggleDevBtn.classList.contains('open');
    document.querySelectorAll('.cook-unit.open').forEach(el => el.classList.remove('open'));
    if (!wasOpen) toggleDevBtn.classList.add('open');
    return;
  }

  // Клик мимо меню устройств — закрываем все открытые
  if (!e.target.closest('.cook-unit')) {
    document.querySelectorAll('.cook-unit.open').forEach(el => el.classList.remove('open'));
  }

  const timerBtn = e.target.closest('.card [data-action="open-timer"]');
  if (timerBtn) {
    const card = timerBtn.closest('.card');
    if (card && card.dataset.recipeId) {
      openTimerList(card.dataset.recipeId);
    }
    return;
  }

  // ─── Сохраняем позицию скролла перед кликом на чекбокс или порции ───
  const isActionInsideScroll = e.target.closest('[data-action="toggle-ing-small"]') || 
                               e.target.closest('.portions button') || 
                               e.target.closest('.portions .num');
  
  if (isActionInsideScroll) {
    const card = e.target.closest('.card');
    if (card && card.dataset.recipeId) {
      const scrollArea = card.querySelector('.card-scroll-area');
      if (scrollArea) {
        window.cardScrollPositions[String(card.dataset.recipeId)] = scrollArea.scrollTop;
      }
    }
  }

  // ─── Открытие заметки ───
  const noteBtn = e.target.closest('[data-action="open-note-small"]') || e.target.closest('[data-action="edit-note-small"]');
  if (noteBtn) {
    const card = noteBtn.closest('.card');
    if (card && card.dataset.recipeId) {
      openNoteModal(card.dataset.recipeId);
    }
    return;
  }

  // ─── Запоминаем состояние кнопки "Показать всё / Скрыть" ───
  const toggleBtn = e.target.closest('[data-action="toggle-show-all"]');
  if (toggleBtn) {
    const card = toggleBtn.closest('.card');
    if (card && card.dataset.recipeId) {
      const id = String(card.dataset.recipeId);
      if (card.classList.contains('show-all')) {
        window.expandedRecipes.add(id);
        delete window.cardScrollPositions[id];
      } else {
        window.expandedRecipes.add(id);
      }
    }
  }
});

// ═══ Логика модалки заметки ═══
let currentNoteRecipeId = null;

async function openNoteModal(recipeId) {
  currentNoteRecipeId = recipe


vedDeviceIdx) {
  const label = MEAL_LABEL[recipe.meal] || '';
  const isExpanded = window.expandedRecipes.has(String(recipe.id));

  const view = getRecipeDeviceView(recipe, savedDeviceIdx);

  const baseP = recipe.portions || 2;
  const currP = savedPortions || 4;

  const tagsHtml = (recipe.tags || [])
    .map(t => `<span>${escapeHtml(t)}</span>`)
    .join('');

  const k = view.kbzhu || {};
  const kcalVal = (k.kcal !== undefined && k.kcal !== null) ? k.kcal : '—';
  const protVal = (k.protein !== undefined && k.protein !== null) ? k.protein : '—';
  const fatVal  = (k.fat !== undefined && k.fat !== null) ? k.fat : '—';
  const carbVal = (k.carbs !== undefined && k.carbs !== null) ? k.carbs : '—';
  const timeHtml = view.time
    ? `<span>·</span><span class="time-display time-auto">⏱ ${escapeHtml(view.time)} мин</span>`
    : '';

  const kcalRow = `
    <div class="kcal-row">
      <span>${kcalVal} ккал</span><span>·</span>
      <span>Б ${protVal}</span><span>·</span>
      <span>Ж ${fatVal}</span><span>·</span>
      <span>У ${carbVal}</span>
      ${timeHtml}
    </div>
  `;

  const coef = currP / baseP;

  const ingRows = view.ingredients.map(ing => {
    const amountVal = ing.amount * coef;
    const amountStr = formatAmount(amountVal) + ' ' + escapeHtml(ing.unit);
    const isMarked = ingMarks && ingMarks.has(ing.name) ? ' marked' : '';
    return `<li>
      <span class="chk${isMarked}" data-action="toggle-ing-small" data-ing="${escapeHtml(ing.name)}"></span>
      <span class="ing-name">${escapeHtml(ing.name)}</span>
      <span class="ing-amount" data-base="${ing.amount}" data-unit="${escapeHtml(ing.unit)}">${amountStr}</span>
    </li>`;
  }).join('');

  const smallStepsHtml = (view.steps && view.steps.length) ? `
    <div class="small-steps-container">
      <div class="small-steps-title">Приготовление:</div>
      <ol class="small-steps-list">
        ${view.steps.map(s => `<li>${escapeHtml(s)}</li>`).join('')}
      </ol>
    </div>
  ` : '';

  const hasMoreThan3Ings = view.ingredients.length > 3;
  const hasSteps = view.steps && view.steps.length > 0;
  const showToggleBtn = hasMoreThan3Ings || hasSteps;

  const toggleBtnHtml = showToggleBtn ? `<button class="ing-toggle" data-action="toggle-show-all">${isExpanded ? '▲ скрыть' : '▼ показать все'}</button>` : '';

  let deviceHtml = '';
  if (view.deviceName || view.hasMultipleDevices) {
    if (view.hasMultipleDevices) {
      const menuItems = view.devicesList.map((d, idx) => {
        const dName = d.device || 'Без названия';
        const isActive = idx === view.idx;
        return `
          <button type="button" class="device-dropdown-item ${isActive ? 'active' : ''}" data-action="select-device-small" data-device-idx="${idx}">
            <span>${escapeHtml(dName)}</span>
            ${isActive ? '<span>✓</span>' : ''}
          </button>
        `;
      }).join('');

      deviceHtml = `
        <div class="cook-unit clickable" data-action="toggle-device-menu">
          <div class="unit-head">
            <div class="unit-name">
              <span>${escapeHtml(view.deviceName)}</span>
              <span class="chev">▼</span>
            </div>
          </div>
          <div class="device-dropdown-menu">${menuItems}</div>
        </div>
      `;
    } else {
      deviceHtml = `
        <div class="cook-unit">
          <div class="unit-head">
            <div class="unit-name">
              <span>${escapeHtml(view.deviceName)}</span>
            </div>
          </div>
        </div>
      `;
    }
  }

  const noteHtml = recipe.note ? `
    <div class="note" data-action="open-note-small" data-recipe-id="${escapeHtml(recipe.id)}" style="cursor: pointer;">
      <span class="note-label">МОЯ ЗАМЕТКА</span>
      <span class="note-text">${escapeHtml(recipe.note)}</span>
    </div>
  ` : '';

  const totalVersions = 1 + ((recipe.versions && recipe.versions.length) || 0);
  const versionsBtn = totalVersions > 1
    ? `<button data-action="open-versions">🕐 ${recipe.currentVersion} из ${totalVersions}</button>`
    : '';

  const firstPhoto Id;
  const all = await Storage.getAllRecipes();
  const recipe = all.find(r => String(r.id) === String(recipeId));
  
  if (recipe) {
    document.getElementById('noteInput').value = recipe.note || '';
    document.getElementById('modalNote').style.display = 'flex';
  }
}

// Обработчики кнопок внутри модалки
document.addEventListener('DOMContentLoaded', () => {
  const closeBtn = document.getElementById('noteClose');
  const cancelBtn = document.getElementById('noteCancel');
  const saveBtn = document.getElementById('noteSave');

  const hideModal = () => {
    document.getElementById('modalNote').style.display = 'none';
    currentNoteRecipeId = null;
  };

  if (closeBtn) closeBtn.onclick = hideModal;
  if (cancelBtn) cancelBtn.onclick = hideModal;

  if (saveBtn) {
    saveBtn.onclick = async () => {
      const text = document.getElementById('noteInput').value.trim();
      if (currentNoteRecipeId) {
        const all = await Storage.getAllRecipes();
        const recipe = all.find(r => String(r.id) === String(currentNoteRecipeId));
        
        if (recipe) {
          recipe.note = text;
          await Storage.saveRecipe(recipe); 
          
          hideModal();
          await renderAllRecipes();
          
          if (typeof refreshCurrentRecipeCard === 'function' && document.getElementById('modalRecipe').style.display === 'flex') {
            refreshCurrentRecipeCard();
          }

          if (typeof showToastMsg === 'function') {
            showToastMsg('Заметка сохранена');
          }
        }
      }
    };
  }
});