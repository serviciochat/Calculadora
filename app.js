'use strict';
const $ = id => document.getElementById(id);
const DB_NAME = 'secret-calculator-v1';
const STORE = 'files';
const CACHE_PREFIX = 'secret-calculator-shell-';
const MIN_PIN = 8;
const MAX_PIN = 10;
let lang = 'es';
let current = '0';
let previous = null;
let operator = null;
let replace = true;
let secretDigits = '';
let cryptoKey = null;
let currentPreview = null;
let previewUrl = null;

const strings = {
  es: {
    calculator: 'Calculadora', privateVault: 'Archivos privados', lock: 'LISTO',
    addFiles: 'Añadir archivos', localOnly: 'Guardado solo en este dispositivo',
    empty: 'Tu caja fuerte está vacía. Añade archivos privados.',
    securityNote: 'Los archivos y sus nombres se cifran en este dispositivo. No subas archivos privados a GitHub.',
    createPin: 'Crear clave secreta',
    pinHelp: 'Crea una clave numérica larga de 8 a 10 dígitos. La necesitarás para abrir la bóveda.',
    cancel: 'Cancelar', save: 'Guardar', unlock: 'Abrir caja fuerte',
    enterPin: 'Introduce tu clave secreta.', open: 'Abrir', download: 'Descargar',
    wrong: 'Clave incorrecta.', mismatch: 'Usa entre 8 y 10 dígitos y repite exactamente la misma clave.',
    saved: 'Clave creada. Ya puedes abrir la bóveda con tu nueva clave seguida de =.',
    badFile: 'No se pudo guardar este archivo:', delete: 'Eliminar',
    confirmDelete: '¿Eliminar esta copia de la bóveda? El archivo original no se borrará.',
    locked: 'Bóveda bloqueada.', previewUnavailable: 'Vista previa no disponible. Usa Descargar.',
    storageError: 'No se pudo acceder al almacenamiento seguro de este navegador.',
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
    enterPin: 'Enter your secret PIN.', open: 'Open', download: 'Download',
    wrong: 'Incorrect PIN.', mismatch: 'Use 8 to 10 digits and enter the same PIN twice.',
    saved: 'PIN created. You can now open the vault with your new PIN followed by =.',
    badFile: 'Could not save this file:', delete: 'Delete',
    confirmDelete: 'Delete this copy from the vault? The original file will not be deleted.',
    locked: 'Vault locked.', previewUnavailable: 'Preview unavailable. Use Download.',
    storageError: 'Secure storage is unavailable in this browser.',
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
  $('display').textContent = showSequence ? secretDigits : current;
}

function enterNumber(n) {
  if (replace) {
    current = n;
    replace = false;
  } else if (current.replace('-', '').length < 14) {
    current = current === '0' ? n : current + n;
  }
  updateDisplay();
}

function setOperator(op) {
  secretDigits = '';
  if (operator && !replace) calculate(false);
  previous = Number(current);
  operator = op;
  replace = true;
}

function calculate() {
  if (operator === null) return;
  const a = previous;
  const b = Number(current);
  let result;

  if (operator === '+') result = a + b;
  else if (operator === '-') result = a - b;
  else if (operator === '*') result = a * b;
  else if (operator === '/') result = b === 0 ? NaN : a / b;

  current = Number.isFinite(result)
    ? String(Number(result.toPrecision(12)))
    : 'Error';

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

  const savedPinLength = Number(localStorage.getItem('sc-pin-length') || 0);

  if (!localStorage.getItem('sc-salt')) {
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
  current = String(Number(current) / 100);
  secretDigits = '';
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

    localStorage.setItem('sc-salt', toB64(salt));
    localStorage.setItem('sc-check-iv', toB64(iv));
    localStorage.setItem('sc-check', toB64(new Uint8Array(check)));
    localStorage.setItem('sc-pin-length', String(pin.length));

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
  const expectedLength = Number(localStorage.getItem('sc-pin-length') || 0);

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
    const salt = fromB64(localStorage.getItem('sc-salt'));
    const key = await deriveKey(pin, salt);

    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: fromB64(localStorage.getItem('sc-check-iv'))
      },
      key,
      fromB64(localStorage.getItem('sc-check'))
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
        created: Date.now()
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

  const items = await getItems();

  $('fileList').innerHTML = '';
  $('emptyState').classList.toggle('hidden', items.length > 0);

  items.sort((a, b) => b.meta.created - a.meta.created);

  for (const { record, meta } of items) {
    const card = document.createElement('article');
    card.className = 'file-card';

    const thumb = document.createElement('div');
    thumb.className = 'file-thumb';

    thumb.textContent = meta.type.startsWith('image/')
      ? '▧'
      : meta.type.startsWith('video/')
        ? '▶'
        : meta.type === 'application/pdf'
          ? 'PDF'
          : '▤';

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

    view.textContent =
      meta.type.startsWith('image/') ||
      meta.type.startsWith('video/') ||
      meta.type === 'application/pdf'
        ? t('open')
        : t('download');

    view.addEventListener('click', () => openItem(record, meta));

    const del = document.createElement('button');
    del.textContent = t('delete');

    del.addEventListener('click', async () => {
      if (confirm(t('confirmDelete'))) {
        await dbDelete(record.id);
        await renderFiles();
      }
    });

    actions.append(view, del);
    info.append(name, size, actions);
    card.append(thumb, info);
    $('fileList').append(card);
  }
}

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
    const blob = new Blob([plain], { type: meta.type });

    if (previewUrl) URL.revokeObjectURL(previewUrl);

    previewUrl = URL.createObjectURL(blob);
    currentPreview = { meta, blob };

    $('previewName').textContent = meta.name;
    $('previewBody').innerHTML = '';

    if (
      meta.type.startsWith('image/') &&
      !/heic|heif/i.test(meta.type + meta.name)
    ) {
      const img = document.createElement('img');
      img.src = previewUrl;
      $('previewBody').append(img);

    } else if (meta.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.src = previewUrl;
      video.controls = true;
      $('previewBody').append(video);

    } else if (meta.type === 'application/pdf') {
      const frame = document.createElement('iframe');
      frame.src = previewUrl;
      $('previewBody').append(frame);

    } else {
      $('previewBody').textContent = t('previewUnavailable');
    }

    $('previewDialog').showModal();

  } catch (error) {
    alert('Unable to decrypt this file.');
  }
}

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

updateDisplay();
