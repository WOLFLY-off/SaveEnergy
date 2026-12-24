const $ = (id) => document.getElementById(id);
const TAGS = ['кислый', 'сладкий', 'ягодный', 'цитрусовый', 'тропический', 'классический', 'без сахара'];
const FOLDER_ICON = '<svg viewBox="0 0 24 24"><path d="M3 6h6l2 3h10v11H3z"/></svg>';

let db, drinks = [], folders = [];
let tab = 'home';
let openFolder = null; // null: список папок, 'all', 'fav' или 'f:Название'
let current = null;    // энергетик, открытый в окне
let photo = '';
let photoLoading = false;

const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

/* ---------- Хранилище ---------- */
function openDatabase() {
  const request = indexedDB.open('saveenergy', 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('items', { keyPath: 'id' });
    request.result.createObjectStore('folders', { keyPath: 'name' });
  };
  request.onsuccess = () => { db = request.result; reload(); };
  request.onerror = () => { $('subtitle').textContent = 'Не удалось открыть хранилище'; };
}

function readAll(store) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function write(store, action) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, 'readwrite');
    action(transaction.objectStore(store));
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
  });
}

async function reload() {
  drinks = await readAll('items');
  folders = (await readAll('folders')).map((f) => f.name).sort();
  render();
}

/* ---------- Отрисовка ---------- */
function drinkCards(list) {
  const order = $('sort').value;
  const sorted = [...list].sort((a, b) =>
    order === 'top' ? b.rating - a.rating :
    order === 'az' ? a.name.localeCompare(b.name) :
    b.created - a.created);

  return sorted.map((d) => `
    <button class="tile" data-id="${escapeHtml(d.id)}">
      ${d.img ? `<img src="${escapeHtml(d.img)}" alt="">` : '<span class="noPhoto"></span>'}
      <b>${escapeHtml(d.name)}</b>
      <small>${escapeHtml(d.folder)}</small>
      <span class="score">${d.fav ? '★ ' : ''}${d.want ? 'хочу' : d.rating + '/10'}</span>
    </button>`).join('') || '<small>Пока пусто</small>';
}

function folderTile(key, title, count) {
  return `<button class="tile folderTile" data-folder="${escapeHtml(key)}">
    ${FOLDER_ICON}<b>${escapeHtml(title)}</b><small>${count} шт.</small></button>`;
}

function renderHome() {
  const tried = drinks.filter((d) => !d.want);
  const query = $('search').value.trim().toLowerCase();
  $('path').hidden = Boolean(query) || openFolder === null;
  $('removeFolder').hidden = !openFolder?.startsWith('f:') ||
    drinks.some((d) => d.folder === openFolder.slice(2));

  if (query) {
    const found = drinks.filter((d) => [d.name, d.folder, ...d.tags].join(' ').toLowerCase().includes(query));
    $('list').innerHTML = drinkCards(found);
  } else if (openFolder === null) {
    $('list').innerHTML =
      folderTile('all', 'Все вкусы', tried.length) +
      folderTile('fav', 'Избранное', drinks.filter((d) => d.fav).length) +
      folders.map((f) => folderTile('f:' + f, f, tried.filter((d) => d.folder === f).length)).join('');
  } else {
    const list = openFolder === 'all' ? tried :
      openFolder === 'fav' ? drinks.filter((d) => d.fav) :
      tried.filter((d) => d.folder === openFolder.slice(2));
    $('list').innerHTML = drinkCards(list);
  }
}

function render() {
  const tried = drinks.filter((d) => !d.want);
  document.querySelectorAll('section').forEach((s) => { s.hidden = s.id !== tab; });
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  $('fabBox').hidden = tab === 'stat' || tab === 'settings';
  $('subtitle').textContent = 'В коллекции: ' + tried.length;

  renderHome();
  $('wantList').innerHTML = drinkCards(drinks.filter((d) => d.want));
  $('count').textContent = tried.length;
  $('average').textContent = tried.length ? (tried.reduce((sum, d) => sum + d.rating, 0) / tried.length).toFixed(1) : '—';
  $('top').innerHTML = drinkCards([...tried].sort((a, b) => b.rating - a.rating).slice(0, 5));
}

function toggleFab(open) {
  $('fabMenu').hidden = !open;
  $('fab').classList.toggle('open', open);
}

/* ---------- Окна ---------- */
function showFolderDialog(message = '') {
  $('folderName').value = '';
  $('folderError').textContent = message;
  $('folderDialog').showModal();
}

function showDrinkDialog(drink) {
  if (!drink && !folders.length) return showFolderDialog('Сначала создай папку');

  current = drink || {
    id: Date.now() + '-' + Math.random().toString(36).slice(2),
    created: Date.now(), name: '', note: '', rating: 7, tags: [], want: tab === 'want',
    folder: openFolder?.startsWith('f:') ? openFolder.slice(2) : folders[0],
  };
  photo = current.img || '';
  photoLoading = false;

  $('preview').src = photo;
  $('preview').hidden = !photo;
  $('photo').value = '';
  $('name').value = current.name;
  $('folder').innerHTML = folders.map((f) => `<option>${escapeHtml(f)}</option>`).join('');
  $('folder').value = current.folder;
  $('rating').value = current.rating;
  $('ratingValue').textContent = current.rating;
  $('tags').innerHTML = TAGS.map((t) =>
    `<button data-tag="${t}" class="${current.tags.includes(t) ? 'on' : ''}">${t}</button>`).join('');
  $('note').value = current.note || '';
  $('fav').checked = Boolean(current.fav);
  $('wish').checked = Boolean(current.want);
  $('drinkError').textContent = '';
  $('removeDrink').textContent = 'Удалить';
  $('removeDrink').hidden = !drink;
  $('drinkDialog').showModal();
}

function loadPhoto(file) {
  if (!file) return;
  photoLoading = true;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    const scale = Math.min(1, 900 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = image.width * scale;
    canvas.height = image.height * scale;
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    photo = canvas.toDataURL('image/jpeg', 0.8);
    $('preview').src = photo;
    $('preview').hidden = false;
    photoLoading = false;
    URL.revokeObjectURL(url);
  };
  image.onerror = () => { photoLoading = false; $('drinkError').textContent = 'Не удалось открыть фото'; };
  image.src = url;
}

async function saveDrink() {
  const name = $('name').value.trim();
  if (photoLoading) return ($('drinkError').textContent = 'Фото ещё загружается');
  if (!name) return ($('drinkError').textContent = 'Впиши название');

  const drink = {
    ...current, name, img: photo,
    folder: $('folder').value,
    rating: Number($('rating').value),
    note: $('note').value,
    fav: $('fav').checked,
    want: $('wish').checked,
    tags: [...document.querySelectorAll('[data-tag].on')].map((b) => b.dataset.tag),
  };
  try {
    await write('items', (s) => s.put(drink));
    $('drinkDialog').close();
    reload();
  } catch (error) {
    $('drinkError').textContent = 'Не сохранилось, проверь свободное место';
  }
}

/* ---------- Сохранение в файл ---------- */
function exportData() {
  const data = JSON.stringify({ version: 2, folders, items: drinks });
  const name = 'SaveEnergy-' + new Date().toISOString().slice(0, 10) + '.json';
  if (window.Android) return Android.save(name, data);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data]));
  link.download = name;
  link.click();
}

async function importData(file) {
  try {
    const data = JSON.parse(await file.text());
    const known = new Set(drinks.map((d) => d.id));
    const added = data.items.filter((d) => d.id && !known.has(d.id)).map((d) => ({
      ...d,
      name: String(d.name || ''),
      folder: String(d.folder || d.brand || 'Без папки'),
      rating: Number(d.rating) || 0,
      tags: Array.isArray(d.tags) ? d.tags : [],
      created: Number(d.created) || Date.now(),
    }));
    const names = [...(data.folders || []), ...added.map((d) => d.folder)];
    await write('folders', (s) => names.forEach((n) => s.put({ name: String(n) })));
    await write('items', (s) => added.forEach((d) => s.put(d)));
    await reload();
    alert('Добавлено: ' + added.length);
  } catch (error) {
    alert('Не получилось прочитать файл сохранения');
  }
}

/* ---------- События ---------- */
const actions = {
  fab: () => toggleFab($('fabMenu').hidden),
  newFolder: () => showFolderDialog(),
  newDrink: () => showDrinkDialog(),
  saveDrink,
  export: exportData,
  close: () => document.querySelectorAll('dialog').forEach((d) => d.close()),
  back: () => { openFolder = null; renderHome(); },
  saveFolder: async () => {
    const name = $('folderName').value.trim();
    if (!name) return ($('folderError').textContent = 'Впиши название');
    await write('folders', (s) => s.put({ name }));
    $('folderDialog').close();
    reload();
  },
  removeFolder: async () => {
    await write('folders', (s) => s.delete(openFolder.slice(2)));
    openFolder = null;
    reload();
  },
  removeDrink: async () => {
    if ($('removeDrink').textContent !== 'Точно удалить?') return ($('removeDrink').textContent = 'Точно удалить?');
    await write('items', (s) => s.delete(current.id));
    $('drinkDialog').close();
    reload();
  },
};

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button?.dataset.act !== 'fab') toggleFab(false);
  if (!button) return;
  const { act, tab: nextTab, folder, id, tag } = button.dataset;
  if (act) actions[act]();
  else if (nextTab) { tab = nextTab; openFolder = null; $('search').value = ''; render(); }
  else if (folder) { openFolder = folder; renderHome(); }
  else if (id) showDrinkDialog(drinks.find((d) => d.id === id));
  else if (tag) button.classList.toggle('on');
});

const applyTheme = () => document.documentElement.classList.toggle('light', localStorage.theme === 'light');
$('search').oninput = renderHome;
$('sort').onchange = render;
$('rating').oninput = () => { $('ratingValue').textContent = $('rating').value; };
$('photo').onchange = () => loadPhoto($('photo').files[0]);
$('import').onchange = () => { if ($('import').files[0]) importData($('import').files[0]); $('import').value = ''; };
$('theme').value = localStorage.theme === 'light' ? 'light' : 'dark';
$('theme').onchange = () => { localStorage.theme = $('theme').value; applyTheme(); };

applyTheme();
openDatabase();
