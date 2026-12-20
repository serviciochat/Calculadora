'use strict';
const $ = id => document.getElementById(id);
let DB_NAME = 'secret-calculator-v1';
const OWNER_UID = 'IgqPbrxKW0amNE0ufFFoJcDg90g2';
let activeUser = null;
let isOwnerAccount = false;
const firebaseConfig = {
  apiKey: 'AIzaSyDAUNxrDeWI5Vf_0fp9E-paQ-6VK1J0fHY',
  authDomain: 'calculator-77c5a.firebaseapp.com',
  projectId: 'calculator-77c5a',
  storageBucket: 'calculator-77c5a.firebasestorage.app',
  messagingSenderId: '36395276449',
  appId: '1:36395276449:web:4f376cfecb49e1f0a838e0'
};
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
function vaultSettingKey(key) { return isOwnerAccount ? key : key + '-' + activeUser.uid; }
function getVaultSetting(key) { return localStorage.getItem(vaultSettingKey(key)); }
function setVaultSetting(key, value) { localStorage.setItem(vaultSettingKey(key), value); }
const STORE = 'files';
const CACHE_PREFIX = 'secret-calculator-shell-';
const MIN_PIN = 8;
const MAX_PIN = 10;
let lang = 'es';
let current = '0';
let expressionText = '';
let currentFolderId = null;
let unclassifiedFolderId = null;
let previous = null;
let operator = null;
let replace = true;
let secretDigits = '';
let cryptoKey = null;
let currentPreview = null;
let previewUrl = null;
let thumbnailObserver = null;
let thumbnailUrls = [];
let thumbnailRenderToken = 0;

const strings = {
  es: {
    calculator: 'Calculadora', privateVault: 'Archivos privados', lock: 'LISTO',
    addFiles: 'Añadir archivos', localOnly: 'Guardado solo en este dispositivo',
    empty: 'Tu caja fuerte está vacía. Añade archivos privados.',
    securityNote: 'Los archivos y sus nombres se cifran en este dispositivo. No subas archivos privados a GitHub.',
    createPin: 'Crear clave secreta',
    pinHelp: 'Crea una clave numérica larga de 8 a 10 dígitos. La necesitarás para abrir la bóveda.',
    cancel: 'Cancelar', save: 'Guardar', unlock: 'Abrir caja fuerte',
    enterPin: 'Introduce tu clave secreta.', open: 'Abrir', download: 'Descargar', externalOpen: 'Abrir con lector PDF', pdfPreviewHint: 'Este PDF está protegido en la bóveda. Usa “Abrir con lector PDF” para verlo o “Descargar” para guardar una copia.',
    wrong: 'Clave incorrecta.', mismatch: 'Usa entre 8 y 10 dígitos y repite exactamente la misma clave.',
    saved: 'Clave creada. Ya puedes abrir la bóveda con tu nueva clave seguida de =.',
    badFile: 'No se pudo guardar este archivo:', delete: 'Eliminar',
    confirmDelete: '¿Eliminar esta copia de la bóveda? El archivo original no se borrará.',
    locked: 'Bóveda bloqueada.', previewUnavailable: 'Vista previa no disponible. Usa Descargar.',
    storageError: 'No se pudo acceder al almacenamiento seguro de este navegador.',
    folderOptions: 'Opciones de carpeta', newFolder: 'Nueva carpeta', backFolder: 'Atrás', allFiles: 'Todos los archivos', folderName: 'Nombre de la carpeta:', rename: 'Renombrar', move: 'Mover', rootFolder: '0. Raíz / Sin carpeta', movePrompt: 'Escribe el número de la carpeta de destino:', folderNotEmpty: 'La carpeta no está vacía. Mueve o elimina primero su contenido.', deleteFolder: '¿Eliminar esta carpeta vacía?',
    install: 'Instalar app', installHelp: 'Para instalar: abre el menú ⋮ de Chrome y elige Instalar aplicación o Añadir a pantalla de inicio. En iPhone: Compartir → Añadir a pantalla de inicio.'
  },
  en: {
    calculator: 'Calculator', privateVault: 'Private vault', lock: 'DONE',
    addFiles: 'Add files', localOnly: 'Stored only on this device',
    empty: 'Your vault is empty. Add private files.',
    securityNote: 'Files and filenames are encrypted on this device. Never upload private files to GitHub.',
    createPin: 'Create secret PIN',
    pinHelp: 'Create a long numeric PIN of 8 to 10 digits. You will need it to open the vault.',
    cancel: 'Cancel', save: 'Save', unlock: 'Unlock vault',
    enterPin: 'Enter your secret PIN.', open: 'Open', download: 'Download', externalOpen: 'Open in PDF reader', pdfPreviewHint: 'This PDF is protected in the vault. Use “Open in PDF reader” to view it or “Download” to save a copy.',
    wrong: 'Incorrect PIN.', mismatch: 'Use 8 to 10 digits and enter the same PIN twice.',
    saved: 'PIN created. You can now open the vault with your new PIN followed by =.',
    badFile: 'Could not save this file:', delete: 'Delete',
    confirmDelete: 'Delete this copy from the vault? The original file will not be deleted.',
    locked: 'Vault locked.', previewUnavailable: 'Preview unavailable. Use Download.',
    storageError: 'Secure storage is unavailable in this browser.',
    folderOptions: 'Folder options', newFolder: 'New folder', backFolder: 'Back', allFiles: 'All files', folderName: 'Folder name:', rename: 'Rename', move: 'Move', rootFolder: '0. Root / No folder', movePrompt: 'Enter the destination folder number:', folderNotEmpty: 'This folder is not empty. Move or delete its contents first.', deleteFolder: 'Delete this empty folder?',
    install: 'Install app', installHelp: 'To install: open Chrome ⋮ menu and choose Install app or Add to Home screen. On iPhone: Share → Add to Home Screen.'
  }
};
const t = key => strings[lang][key] || key;

function applyLanguage() {
  document.documentElement.lang = lang;
  $('language').value = lang;
  document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
  if (cryptoKey) renderFiles();
}
$('language').addEventListener('change', e => {
  lang = e.target.value;
  localStorage.setItem('sc-lang', lang);
  applyLanguage();
});
lang = localStorage.getItem('sc-lang') || 'es';
applyLanguage();

function updateDisplay() {
  const showSequence = secretDigits.length > 0 && secretDigits.startsWith('0');
  const expression = $('expressionDisplay');
  if (expression) expression.textContent = expressionText;
  $('display').textContent = showSequence ? secretDigits : current;
}

function enterNumber(n) {
  if (replace) {
    current = n;
    replace = false;
    if (operator === null) expressionText = '';
  } else if (current.replace('-', '').length < 14) {
    current = current === '0' ? n : current + n;
  }
  if (operator !== null) expressionText = `${formatNumber(previous)} ${operatorSymbol(operator)} ${current}`;
  updateDisplay();
}

function operatorSymbol(op) {
  return op === '*' ? '×' : op === '/' ? '÷' : op === '-' ? '−' : '+';
}
function formatNumber(value) {
  return String(Number.isFinite(Number(value)) ? Number(value) : value);
}
function setOperator(op) {
  secretDigits = '';
  if (operator !== null && !replace) calculate(false);
  previous = Number(current);
  operator = op;
  expressionText = `${formatNumber(previous)} ${operatorSymbol(op)}`;
  replace = true;
  updateDisplay();
}

function calculate() {
  if (operator === null) return;
  const a = previous;
  const b = Number(current);
  const op = operator;
  let result;

  if (op === '+') result = a + b;
  else if (op === '-') result = a - b;
  else if (op === '*') result = a * b;
  else if (op === '/') result = b === 0 ? NaN : a / b;

  expressionText = `${formatNumber(a)} ${operatorSymbol(op)} ${formatNumber(b)} =`;
  current = Number.isFinite(result) ? String(Number(result.toPrecision(12))) : 'Error';
  operator = null;
  previous = null;
  replace = true;
  secretDigits = '';
  updateDisplay();
}

async function handleEquals() {
  if (operator !== null) {
    calculate();
    return;
  }

  const entered = secretDigits;
  secretDigits = '';

  const savedPinLength = Number(getVaultSetting('sc-pin-length') || 0);

  if (!getVaultSetting('sc-salt')) {
    if (entered === '0000') {
      current = '0';
      replace = true;
      updateDisplay();
      openSetup();
      return;
    }
  } else if (
    savedPinLength >= MIN_PIN &&
    entered.length === savedPinLength
  ) {
    await unlockVaultWithPin(entered);
    return;
  }

  if (current === 'Error') {
    current = '0';
    replace = true;
    updateDisplay();
  }
}

function addDigit(n) {
  if (operator === null && previous === null) {
    secretDigits = (secretDigits + n).slice(-MAX_PIN);
  } else {
    secretDigits = '';
  }
  enterNumber(n);
}

document.querySelectorAll('[data-num]').forEach(button => {
  button.addEventListener('click', () => addDigit(button.dataset.num));
});

document.querySelectorAll('[data-op]').forEach(button => {
  button.addEventListener('click', () => setOperator(button.dataset.op));
});

document.querySelector('[data-action="clear"]').addEventListener('click', () => {
  current = '0';
  previous = null;
  operator = null;
  replace = true;
  secretDigits = '';
  expressionText = '';
  updateDisplay();
});

document.querySelector('[data-action="decimal"]').addEventListener('click', () => {
  secretDigits = '';
  if (replace) {
    current = '0.';
    replace = false;
  } else if (!current.includes('.')) {
    current += '.';
  }
  updateDisplay();
});

document.querySelector('[data-action="sign"]').addEventListener('click', () => {
  current = String(-Number(current));
  secretDigits = '';
  updateDisplay();
});

document.querySelector('[data-action="percent"]').addEventListener('click', () => {
  secretDigits = '';
  const entered = Number(current);
  if (operator !== null) {
    const a = previous;
    const op = operator;
    const percentage = (op === '+' || op === '-') ? a * entered / 100 : entered / 100;
    let result;
    if (op === '+') result = a + percentage;
    else if (op === '-') result = a - percentage;
    else if (op === '*') result = a * percentage;
    else result = percentage === 0 ? NaN : a / percentage;
    expressionText = `${formatNumber(a)} ${operatorSymbol(op)} ${formatNumber(entered)}% =`;
    current = Number.isFinite(result) ? String(Number(result.toPrecision(12))) : 'Error';
    operator = null;
    previous = null;
    replace = true;
  } else {
    expressionText = `${formatNumber(entered)}% =`;
    current = String(Number((entered / 100).toPrecision(12)));
    replace = true;
  }
  updateDisplay();
});

document.querySelector('[data-action="equals"]').addEventListener('click', handleEquals);

document.addEventListener('keydown', e => {
  if (/^[0-9]$/.test(e.key)) addDigit(e.key);
  else if (e.key === 'Enter' || e.key === '=') handleEquals();
  else if (e.key === 'Backspace') {
    current = current.slice(0, -1) || '0';
    secretDigits = secretDigits.slice(0, -1);
    updateDisplay();
  }
  else if (e.key === '+') setOperator('+');
  else if (e.key === '-') setOperator('-');
  else if (e.key === '*') setOperator('*');
  else if (e.key === '/') setOperator('/');
  else if (e.key === 'Escape') {
    current = '0';
    previous = null;
    operator = null;
    replace = true;
    secretDigits = '';
    updateDisplay();
  }
});

function openSetup() {
  $('setupError').textContent = '';
  $('newPin').value = '';
  $('confirmPin').value = '';
  $('setupDialog').showModal();
}

$('cancelSetup').addEventListener('click', () => $('setupDialog').close());
$('cancelUnlock').addEventListener('click', () => $('unlockDialog').close());

$('setupForm').addEventListener('submit', async e => {
  e.preventDefault();

  const pin = $('newPin').value;
  const confirmation = $('confirmPin').value;

  if (
    !new RegExp(`^\\d{${MIN_PIN},${MAX_PIN}}$`).test(pin) ||
    pin !== confirmation
  ) {
    $('setupError').textContent = t('mismatch');
    return;
  }

  try {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(pin, salt);
    const iv = crypto.getRandomValues(new Uint8Array(12));

    const check = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode('secret-calculator-check-v2')
    );

    setVaultSetting('sc-salt', toB64(salt));
    setVaultSetting('sc-check-iv', toB64(iv));
    setVaultSetting('sc-check', toB64(new Uint8Array(check)));
    setVaultSetting('sc-pin-length', String(pin.length));

    $('setupDialog').close();

    current = '0';
    replace = true;
    secretDigits = '';
    updateDisplay();

    alert(t('saved'));
  } catch (error) {
    $('setupError').textContent = t('storageError');
  }
});

async function unlockVaultWithPin(pin) {
  const expectedLength = Number(getVaultSetting('sc-pin-length') || 0);

  if (
    !new RegExp(`^\\d{${MIN_PIN},${MAX_PIN}}$`).test(pin) ||
    pin.length !== expectedLength
  ) {
    alert(t('wrong'));
    current = '0';
    replace = true;
    secretDigits = '';
    updateDisplay();
    return;
  }

  try {
    const salt = fromB64(getVaultSetting('sc-salt'));
    const key = await deriveKey(pin, salt);

    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: fromB64(getVaultSetting('sc-check-iv'))
      },
      key,
      fromB64(getVaultSetting('sc-check'))
    );

    if (
      new TextDecoder().decode(plain) !==
      'secret-calculator-check-v2'
    ) {
      throw new Error('Invalid key');
    }

    cryptoKey = key;
    $('unlockPin').value = '';

    await migrateLegacyItems();
    await initializeDefaultFolders();
    showVault();

  } catch (error) {
    alert(t('wrong'));
    current = '0';
    replace = true;
    secretDigits = '';
    updateDisplay();
  }
}

$('unlockForm').addEventListener('submit', async e => {
  e.preventDefault();
  await unlockVaultWithPin($('unlockPin').value);
});

async function deriveKey(pin, salt) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 310000,
      hash: 'SHA-256'
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function toB64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromB64(value) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function dbAllRaw() {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const request = tx.objectStore(STORE).getAll();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function dbPut(item) {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(item);

    tx.oncomplete = () => {
      db.close();
      resolve();
    };

    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function dbDelete(id) {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);

    tx.oncomplete = () => {
      db.close();
      resolve();
    };

    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function encryptBytes(bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    bytes
  );

  return {
    iv: toB64(iv),
    data: toB64(new Uint8Array(encrypted))
  };
}

async function decryptBytes(iv, data) {
  return crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(iv) },
    cryptoKey,
    fromB64(data)
  );
}

async function decryptMetadata(item) {
  if (item.metaIv && item.metaData) {
    const bytes = await decryptBytes(item.metaIv, item.metaData);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  return {
    name: item.name,
    type: item.type || 'application/octet-stream',
    size: item.size || 0,
    created: item.created || 0,
    legacy: true
  };
}

async function getItems() {
  const records = await dbAllRaw();
  const result = [];

  for (const record of records) {
    try {
      result.push({
        record,
        meta: await decryptMetadata(record)
      });
    } catch (error) {
      console.warn('Skipped unreadable vault record', record.id);
    }
  }

  return result;
}

async function migrateLegacyItems() {
  const records = await dbAllRaw();

  for (const record of records) {
    if (!record.metaIv || !record.metaData) {
      try {
        const metadata = {
          name: record.name,
          type: record.type || 'application/octet-stream',
          size: record.size || 0,
          created: record.created || Date.now()
        };

        const encryptedMeta = await encryptBytes(
          new TextEncoder().encode(JSON.stringify(metadata))
        );

        await dbPut({
          id: record.id,
          iv: record.iv,
          data: record.data,
          metaIv: encryptedMeta.iv,
          metaData: encryptedMeta.data
        });

      } catch (error) {
        console.warn('Could not migrate an older vault item', record.id);
      }
    }
  }
}

async function initializeDefaultFolders() {
  if (getVaultSetting('sc-folders-organized-v1') === '1') {
    const all = await getItems();
    const unsorted = all.find(x => x.meta.kind === 'folder' && x.meta.name === 'Sin clasificar' && !x.meta.parentId);
    unclassifiedFolderId = unsorted ? unsorted.record.id : null;
    return;
  }

  const all = await getItems();
  const rootFolders = all.filter(x => x.meta.kind === 'folder' && !x.meta.parentId);
  const ensureFolder = async name => {
    const found = rootFolders.find(x => x.meta.name === name);
    if (found) return found.record.id;
    const meta = {kind:'folder',name,parentId:null,created:Date.now()};
    const encryptedMeta = await encryptBytes(new TextEncoder().encode(JSON.stringify(meta)));
    const id = crypto.randomUUID();
    await dbPut({id,metaIv:encryptedMeta.iv,metaData:encryptedMeta.data});
    rootFolders.push({record:{id},meta});
    return id;
  };

  const photosId = await ensureFolder('Fotos');
  const documentsId = await ensureFolder('Documentos');
  unclassifiedFolderId = await ensureFolder('Sin clasificar');

  for (const item of all) {
    if (item.meta.kind === 'folder' || item.meta.folderId) continue;
    const name = (item.meta.name || '').toLowerCase();
    const type = item.meta.type || '';
    const isPhoto = type.startsWith('image/') || /\\.(jpg|jpeg|png|gif|webp|heic|heif|bmp|tif|tiff)$/i.test(name);
    const isDocument = type === 'application/pdf' || /\\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|csv)$/i.test(name);
    const folderId = isPhoto ? photosId : isDocument ? documentsId : unclassifiedFolderId;
    await saveMetadata(item.record,{...item.meta,kind:'file',folderId});
  }

  setVaultSetting('sc-folders-organized-v1','1');
}

function showVault() {
  $('calculator').classList.add('hidden');
  $('vault').classList.remove('hidden');
  renderFiles();
}

function lockVault() {
  cryptoKey = null;

  $('vault').classList.add('hidden');
  $('calculator').classList.remove('hidden');
  $('unlockPin').value = '';

  current = '0';
  previous = null;
  operator = null;
  replace = true;
  secretDigits = '';
  expressionText = '';

  updateDisplay();

  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }

  currentPreview = null;
  $('previewDialog').close();
}

$('backBtn').addEventListener('click', lockVault);
$('lockBtn').addEventListener('click', lockVault);

$('fileInput').addEventListener('change', async e => {
  const files = [...e.target.files];
  e.target.value = '';

  for (const file of files) {
    try {
      const content = await file.arrayBuffer();
      const encryptedContent = await encryptBytes(content);

      const metadata = {
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        created: Date.now(),
        folderId: currentFolderId || unclassifiedFolderId,
        kind: 'file'
      };

      const encryptedMeta = await encryptBytes(
        new TextEncoder().encode(JSON.stringify(metadata))
      );

      await dbPut({
        id: crypto.randomUUID(),
        iv: encryptedContent.iv,
        data: encryptedContent.data,
        metaIv: encryptedMeta.iv,
        metaData: encryptedMeta.data
      });

    } catch (error) {
      alert(t('badFile') + ' ' + file.name);
    }
  }

  await renderFiles();
});

async function renderFiles() {
  if (!$('fileList') || !cryptoKey) return;
  if (thumbnailObserver) thumbnailObserver.disconnect();
  thumbnailObserver = null;
  thumbnailRenderToken++;
  const renderToken = thumbnailRenderToken;
  thumbnailUrls.forEach(url => URL.revokeObjectURL(url));
  thumbnailUrls = [];
  const items = await getItems();
  const folders = items.filter(x => x.meta.kind === 'folder');
  const files = items.filter(x => x.meta.kind !== 'folder');
  const currentFolder = folders.find(x => x.record.id === currentFolderId);
  if (currentFolderId && !currentFolder) currentFolderId = null;

  $('folderList').innerHTML = '';
  $('fileList').innerHTML = '';
  $('emptyState').classList.toggle('hidden', folders.some(x => (x.meta.parentId || null) === currentFolderId) || files.some(x => (x.meta.folderId || null) === currentFolderId));
  $('upFolderBtn').classList.toggle('hidden', !currentFolderId);
  $('currentFolderName').textContent = currentFolder ? currentFolder.meta.name : t('allFiles');

  const childFolders = folders.filter(x => (x.meta.parentId || null) === currentFolderId);
  childFolders.sort((a,b) => a.meta.name.localeCompare(b.meta.name));
  for (const {record,meta} of childFolders) {
    const card = document.createElement('article');
    card.className = 'folder-card';
    const open = document.createElement('button');
    open.className = 'folder-open';
    open.textContent = '📁 ' + meta.name;
    open.addEventListener('click', () => { currentFolderId = record.id; renderFiles(); });
    const menu = document.createElement('details');
    menu.className = 'folder-menu';
    const menuToggle = document.createElement('summary');
    menuToggle.textContent = '⋮';
    menuToggle.setAttribute('aria-label', t('folderOptions'));
    const menuPanel = document.createElement('div');
    menuPanel.className = 'folder-menu-panel';
    const rename = document.createElement('button');
    rename.type = 'button';
    rename.textContent = t('rename');
    rename.addEventListener('click', async () => {
      menu.open = false;
      const name = prompt(t('folderName'), meta.name);
      if (!name || !name.trim()) return;
      await saveMetadata(record, {...meta, name:name.trim()});
      renderFiles();
    });
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = t('delete');
    del.addEventListener('click', async () => {
      menu.open = false;
      const all = await getItems();
      const hasChildren = all.some(x => (x.meta.parentId || null) === record.id || (x.meta.folderId || null) === record.id);
      if (hasChildren) { alert(t('folderNotEmpty')); return; }
      if (confirm(t('deleteFolder'))) { await dbDelete(record.id); renderFiles(); }
    });
    menuPanel.append(rename,del);
    menu.append(menuToggle,menuPanel);
    card.append(open,menu);
    $('folderList').append(card);
  }

  const visibleFiles = files.filter(x => (x.meta.folderId || null) === currentFolderId);
  visibleFiles.sort((a,b) => b.meta.created - a.meta.created);
  for (const {record,meta} of visibleFiles) {
    const card = document.createElement('article');
    card.className = 'file-card';
    const thumb = document.createElement('div');
    thumb.className = 'file-thumb';
    const imageFile = meta.type.startsWith('image/') || /\\.(jpg|jpeg|png|gif|webp|bmp|svg|avif)$/i.test(meta.name || '');
    thumb.textContent = imageFile ? 'Cargando…' : meta.type.startsWith('video/') ? '▶' : (meta.type === 'application/pdf' || /\\.pdf$/i.test(meta.name || '')) ? 'PDF' : '▤';
    const info = document.createElement('div');
    info.className = 'file-meta';
    const name = document.createElement('div');
    name.className = 'file-name';
    name.textContent = meta.name;
    const size = document.createElement('div');
    size.className = 'file-size';
    size.textContent = formatSize(meta.size);
    const actions = document.createElement('div');
    actions.className = 'file-buttons';
    const view = document.createElement('button');
    view.textContent = meta.type.startsWith('image/') || meta.type.startsWith('video/') || meta.type === 'application/pdf' ? t('open') : t('download');
    view.addEventListener('click', () => openItem(record,meta));
    const move = document.createElement('button');
    move.textContent = t('move');
    move.addEventListener('click', async () => {
      const all = await getItems();
      const dirs = all.filter(x => x.meta.kind === 'folder');
      const paths = [];
      const pathOf = (folder) => {
        const names = [folder.meta.name];
        let parent = folder.meta.parentId;
        while (parent) {
          const p = dirs.find(x => x.record.id === parent);
          if (!p) break;
          names.unshift(p.meta.name);
          parent = p.meta.parentId;
        }
        return names.join('/');
      };
      dirs.forEach(f => paths.push({id:f.record.id,path:pathOf(f)}));
      const menu = [t('rootFolder'), ...paths.map((p,i) => (i+1)+'. '+p.path)].join('\n');
      const choice = prompt(t('movePrompt')+'\n'+menu, '0');
      if (choice === null) return;
      const index = Number(choice);
      if (!Number.isInteger(index) || index < 0 || index > paths.length) return;
      const nextFolder = index === 0 ? null : paths[index-1].id;
      await saveMetadata(record,{...meta,folderId:nextFolder});
      renderFiles();
    });
    const del = document.createElement('button');
    del.textContent = t('delete');
    del.addEventListener('click', async () => {
      if (confirm(t('confirmDelete'))) { await dbDelete(record.id); renderFiles(); }
    });
    actions.append(view,move,del);
    info.append(name,size,actions);
    card.append(thumb,info);
    $('fileList').append(card);

    if (imageFile && record.iv && record.data) {
      const loadThumbnail = async () => {
        try {
          const plain = await decryptBytes(record.iv, record.data);
          if (renderToken !== thumbnailRenderToken || !thumb.isConnected) return;
          const blob = new Blob([plain], {type:meta.type || 'application/octet-stream'});
          const url = URL.createObjectURL(blob);
          thumbnailUrls.push(url);
          const image = document.createElement('img');
          image.alt = meta.name || 'Photo';
          image.loading = 'lazy';
          image.decoding = 'async';
          image.src = url;
          image.onerror = () => {
            image.remove();
            thumb.textContent = 'Foto';
          };
          thumb.textContent = '';
          thumb.append(image);
        } catch (error) {
          if (renderToken === thumbnailRenderToken && thumb.isConnected) thumb.textContent = 'Foto';
        }
      };

      if ('IntersectionObserver' in window) {
        if (!thumbnailObserver) {
          const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
              if (!entry.isIntersecting) return;
              const loader = entry.target.__loadVaultThumbnail;
              observer.unobserve(entry.target);
              if (loader) loader();
            });
          }, {rootMargin:'180px'});
          thumbnailObserver = observer;
        }
        thumb.__loadVaultThumbnail = loadThumbnail;
        thumbnailObserver.observe(thumb);
      } else {
        loadThumbnail();
      }
    }
  }
}
async function saveMetadata(record, meta) {
  const encryptedMeta = await encryptBytes(new TextEncoder().encode(JSON.stringify(meta)));
  await dbPut({id:record.id, ...(record.iv ? {iv:record.iv} : {}), ...(record.data ? {data:record.data} : {}), metaIv:encryptedMeta.iv, metaData:encryptedMeta.data});
}
$('createFolderBtn').addEventListener('click', async () => {
  const name = prompt(t('folderName'));
  if (!name || !name.trim()) return;
  const meta = {kind:'folder',name:name.trim(),parentId:currentFolderId,created:Date.now()};
  const encryptedMeta = await encryptBytes(new TextEncoder().encode(JSON.stringify(meta)));
  await dbPut({id:crypto.randomUUID(),metaIv:encryptedMeta.iv,metaData:encryptedMeta.data});
  renderFiles();
});
$('upFolderBtn').addEventListener('click', async () => {
  if (!currentFolderId) return;
  const items = await getItems();
  const currentFolder = items.find(x => x.record.id === currentFolderId && x.meta.kind === 'folder');
  currentFolderId = currentFolder ? (currentFolder.meta.parentId || null) : null;
  renderFiles();
});
function formatSize(bytes) {
  return bytes < 1024
    ? bytes + ' B'
    : bytes < 1048576
      ? (bytes / 1024).toFixed(1) + ' KB'
      : (bytes / 1048576).toFixed(1) + ' MB';
}

async function openItem(record, meta) {
  try {
    const plain = await decryptBytes(record.iv, record.data);
    const isPdf = meta.type === 'application/pdf' || /\\.pdf$/i.test(meta.name || '');
    const fileType = isPdf ? 'application/pdf' : (meta.type || 'application/octet-stream');
    const blob = new Blob([plain], { type: fileType });

    if (previewUrl) URL.revokeObjectURL(previewUrl);

    previewUrl = URL.createObjectURL(blob);
    currentPreview = { meta: {...meta, type:fileType}, blob };

    $('previewName').textContent = meta.name;
    $('previewBody').innerHTML = '';
    $('openExternalPdf').classList.toggle('hidden', !isPdf);

    if (meta.type.startsWith('image/') && !/heic|heif/i.test(meta.type + meta.name)) {
      const img = document.createElement('img');
      img.src = previewUrl;
      $('previewBody').append(img);
    } else if (meta.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.src = previewUrl;
      video.controls = true;
      $('previewBody').append(video);
    } else if (isPdf) {
      const note = document.createElement('p');
      note.className = 'pdf-preview-note';
      note.textContent = t('pdfPreviewHint');
      $('previewBody').append(note);
    } else {
      $('previewBody').textContent = t('previewUnavailable');
    }

    $('previewDialog').showModal();
  } catch (error) {
    alert('Unable to decrypt this file.');
  }
}

$('openExternalPdf').addEventListener('click', () => {
  if (!previewUrl || !currentPreview || currentPreview.meta.type !== 'application/pdf') return;
  const link = document.createElement('a');
  link.href = previewUrl;
  link.target = '_blank';
  link.rel = 'noopener';
  link.click();
});

$('closePreview').addEventListener('click', () => {
  $('previewDialog').close();

  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }

  currentPreview = null;
});

$('downloadFile').addEventListener('click', () => {
  if (!currentPreview) return;

  const url = URL.createObjectURL(currentPreview.blob);
  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = currentPreview.meta.name;
  anchor.click();

  setTimeout(() => URL.revokeObjectURL(url), 30000);
});

let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  $('installBtn').classList.remove('hidden');
});

$('installBtn').addEventListener('click', async () => {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
  } else {
    alert(t('installHelp'));
  }
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  $('installBtn').classList.add('hidden');
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .catch(err => console.warn('Service worker registration failed:', err));
  });
}


function showSignedOut() {
  activeUser = null;
  isOwnerAccount = false;
  cryptoKey = null;
  $('calculator').classList.add('hidden');
  $('vault').classList.add('hidden');
  $('accountBar').classList.add('hidden');
  $('authGate').classList.remove('hidden');
  $('authError').textContent = '';
}
function showSignedIn(user) {
  activeUser = user;
  isOwnerAccount = user.uid === OWNER_UID;
  DB_NAME = isOwnerAccount ? 'secret-calculator-v1' : 'secret-calculator-v1-' + user.uid;
  $('authGate').classList.add('hidden');
  $('accountBar').classList.remove('hidden');
  $('calculator').classList.remove('hidden');
  $('vault').classList.add('hidden');
  current = '0'; previous = null; operator = null; replace = true;
  secretDigits = ''; expressionText = '';
  updateDisplay();
}
$('loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  $('authError').textContent = '';
  try {
    await auth.signInWithEmailAndPassword($('loginEmail').value.trim(), $('loginPassword').value);
    $('loginPassword').value = '';
  } catch (error) {
    const messages = {
      'auth/invalid-credential': 'Correo o contraseña incorrectos.',
      'auth/user-disabled': 'Esta cuenta está deshabilitada. Contacta al propietario.',
      'auth/too-many-requests': 'Demasiados intentos. Inténtalo más tarde.',
      'auth/network-request-failed': 'No hay conexión. Conéctate a Internet e inténtalo de nuevo.'
    };
    $('authError').textContent = messages[error.code] || 'No se pudo iniciar sesión. Revisa los datos e inténtalo de nuevo.';
  }
});
$('logoutBtn').addEventListener('click', async () => {
  lockVault();
  await auth.signOut();
});
auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
  .then(() => auth.onAuthStateChanged(user => user ? showSignedIn(user) : showSignedOut()))
  .catch(() => {
    showSignedOut();
    $('authError').textContent = 'No se pudo iniciar la sesión segura. Comprueba tu conexión.';
  });

updateDisplay();
