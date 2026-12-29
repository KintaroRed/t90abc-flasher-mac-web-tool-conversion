// T90ABC Flasher — web version: app logic and user interface.
// Mirrors Sources/App.swift (AppModel) on top of WebHID instead of IOKit.
// Differences forced by the browser are marked "Web:".
(function () {
  'use strict';

  var P = window.T90Protocol;
  var Proto = P.Proto;
  var HIDLink = window.T90HIDLink.HIDLink;
  var STRINGS = window.T90_STRINGS;

  var VERSION = '1.0.0'; // web release; shown in About
  var DOWNLOAD_URL = 'https://en.alientek.com/download/p-0-10.html';

  var MAX_ZIP_SIZE = 100 * 1024 * 1024;
  var MAX_UNZIPPED_SIZE = 300 * 1024 * 1024;
  var MAX_IMAGE_SIZE = 20 * 1024 * 1024;
  var IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'bmp', 'gif', 'webp', 'tiff', 'heic'];

  // Strings that only exist on the web (the Mac app has no Web/UI equivalents
  // for these). Everything else comes from js/strings.js, ported 1:1 from
  // Sources/Strings.swift.
  var EXTRA = {
    en: {
      'web.connect': 'Connect soldering iron…',
      'web.refresh': 'Refresh',
      'web.howto':
        'Turn the iron off, hold button B (closest to the screen) and, while holding it, connect the USB-C cable to your computer.',
      'web.unsupportedTitle': 'WebHID is not available here',
      'web.unsupported':
        'This web version talks to the iron through WebHID, which only Chrome and Edge support. Open this page in Chrome (or Edge) over HTTPS — Firefox and Safari cannot flash over USB.',
      'web.unsupportedInsecure':
        'WebHID is only available on secure origins. Serve this page over HTTPS (or open it on localhost) in Chrome or Edge, then reload.',
      'web.folder': 'Folder…',
      'web.footer':
        'Unofficial tool, not affiliated with or endorsed by ALIENTEK. Use at your own risk.',
      'web.aboutText':
        'Unofficial web tool for updating ALIENTEK T90A / T90B / T90C soldering irons from Chrome.\n\nNot affiliated with ALIENTEK. Use at your own risk: the author is not responsible for any damage.',
      'web.dropHere': 'Drop the firmware package or a logo image here',
      'web.confirmSeparate':
        'Tip: on some irons, flashing firmware and logo together can leave an "error: qc" screen afterwards. If that happens: press both buttons together, then flash only the auto-rotation fix, then the firmware again — both without the logo — and install the logo last, on its own.',
    },
    ru: {
      'web.connect': 'Подключить паяльник…',
      'web.refresh': 'Обновить',
      'web.howto':
        'Выключите паяльник, зажмите кнопку B (ближе к экрану) и, не отпуская, подключите USB-C кабель к компьютеру.',
      'web.unsupportedTitle': 'WebHID недоступен в этом браузере',
      'web.unsupported':
        'Веб-версия общается с паяльником через WebHID, который поддерживают только Chrome и Edge. Откройте страницу в Chrome (или Edge) по HTTPS — Firefox и Safari не умеют прошивать по USB.',
      'web.unsupportedInsecure':
        'WebHID доступен только по HTTPS (или на localhost). Откройте эту страницу в Chrome или Edge по защищённому соединению и обновите её.',
      'web.folder': 'Папка…',
      'web.footer':
        'Неофициальный инструмент, не связан с ALIENTEK. Используется на ваш риск.',
      'web.aboutText':
        'Неофициальный веб-инструмент для обновления паяльников ALIENTEK T90A / T90B / T90C из Chrome.\n\nНе связана с компанией ALIENTEK. Используйте на свой риск: автор не несёт ответственности за возможный ущерб.',
      'web.dropHere': 'Перетащите сюда пакет прошивки или картинку логотипа',
      'web.confirmSeparate':
        'Совет: на некоторых паяльниках одновременная прошивка и логотипа может оставить экран «error: qc». Если так случится: нажмите обе кнопки вместе, затем прошейте только исправление авто-поворота, потом снова прошивку — оба раза без логотипа, а логотип поставьте последним, отдельно.',
    },
    uk: {
      'web.connect': 'Підключити паяльник…',
      'web.refresh': 'Оновити',
      'web.howto':
        "Вимкніть паяльник, затисніть кнопку B (ближче до екрана) і, не відпускаючи, підключіть кабель USB-C до комп'ютера.",
      'web.unsupportedTitle': 'WebHID недоступний у цьому браузері',
      'web.unsupported':
        'Вебверсія спілкується з паяльником через WebHID, який підтримують лише Chrome і Edge. Відкрийте сторінку в Chrome (або Edge) за HTTPS — Firefox і Safari не вміють прошивати через USB.',
      'web.unsupportedInsecure':
        "WebHID доступний лише за HTTPS (або на localhost). Відкрийте цю сторінку в Chrome або Edge за захищеним з'єднанням і оновіть її.",
      'web.folder': 'Тека…',
      'web.footer':
        "Неофіційний інструмент, не пов'язаний з ALIENTEK. Використовуйте на власний ризик.",
      'web.aboutText':
        "Неофіційний вебінструмент для оновлення паяльників ALIENTEK T90A / T90B / T90C із Chrome.\n\nНе пов'язана з компанією ALIENTEK. Використовуйте на власний ризик: автор не несе відповідальності за можливий збиток.",
      'web.dropHere': 'Перетягніть сюди пакет прошивки або картинку логотипа',
      'web.confirmSeparate':
        'Порада: на деяких паяльниках одночасне прошивання та логотипа може лишити екран «error: qc». Якщо так станеться: натисніть обидві кнопки разом, потім прошийте лише виправлення автоповороту, далі знову прошивку — обидва рази без логотипа, а логотип встановіть останнім, окремо.',
    },
    es: {
      'web.connect': 'Conectar el soldador…',
      'web.refresh': 'Actualizar',
      'web.howto':
        'Apaga el soldador, mantén pulsado el botón B (el más cercano a la pantalla) y, sin soltarlo, conecta el cable USB-C al ordenador.',
      'web.unsupportedTitle': 'WebHID no está disponible en este navegador',
      'web.unsupported':
        'Esta versión web se comunica con el soldador mediante WebHID, que solo admiten Chrome y Edge. Abre esta página en Chrome (o Edge) por HTTPS: Firefox y Safari no pueden grabar por USB.',
      'web.unsupportedInsecure':
        'WebHID solo está disponible en orígenes seguros. Abre esta página por HTTPS (o en localhost) en Chrome o Edge y recarga.',
      'web.folder': 'Carpeta…',
      'web.footer':
        'Herramienta no oficial, no afiliada a ALIENTEK. Úsala bajo tu propia responsabilidad.',
      'web.aboutText':
        'Herramienta web no oficial para actualizar los soldadores ALIENTEK T90A / T90B / T90C desde Chrome.\n\nNo está afiliada a ALIENTEK. Úsala bajo tu propia responsabilidad: el autor no se hace responsable de posibles daños.',
      'web.dropHere': 'Suelta aquí el paquete de firmware o una imagen de logo',
      'web.confirmSeparate':
        'Consejo: en algunos soldadores, grabar el firmware y el logo a la vez puede dejar una pantalla «error: qc». Si ocurre: pulsa ambos botones a la vez, luego graba solo la corrección de autorrotación y después el firmware otra vez, ambos sin el logo, e instala el logo al final, por separado.',
    },
    pt: {
      'web.connect': 'Conectar o ferro de solda…',
      'web.refresh': 'Atualizar',
      'web.howto':
        'Desligue o ferro, segure o botão B (o mais próximo da tela) e, sem soltar, conecte o cabo USB-C ao computador.',
      'web.unsupportedTitle': 'O WebHID não está disponível neste navegador',
      'web.unsupported':
        'Esta versão web se comunica com o ferro via WebHID, suportado apenas pelo Chrome e pelo Edge. Abra esta página no Chrome (ou Edge) por HTTPS — Firefox e Safari não conseguem gravar por USB.',
      'web.unsupportedInsecure':
        'O WebHID só está disponível em origens seguras. Abra esta página por HTTPS (ou em localhost) no Chrome ou no Edge e recarregue.',
      'web.folder': 'Pasta…',
      'web.footer':
        'Ferramenta não oficial, não afiliada à ALIENTEK. Use por sua conta e risco.',
      'web.aboutText':
        'Ferramenta web não oficial para atualizar ferros de solda ALIENTEK T90A / T90B / T90C pelo Chrome.\n\nNão é afiliada à ALIENTEK. Use por sua conta e risco: o autor não se responsabiliza por eventuais danos.',
      'web.dropHere': 'Solte o pacote de firmware ou uma imagem de logo aqui',
      'web.confirmSeparate':
        'Dica: em alguns ferros, gravar o firmware e o logo juntos pode deixar uma tela «error: qc». Se acontecer: pressione os dois botões juntos, depois grave apenas a correção da rotação automática e depois o firmware novamente — ambos sem o logo — e instale o logo por último, separadamente.',
    },
    de: {
      'web.connect': 'Lötkolben verbinden…',
      'web.refresh': 'Aktualisieren',
      'web.howto':
        'Schalte den Lötkolben aus, halte die Taste B (am nächsten zum Display) gedrückt und schließe dabei das USB-C-Kabel an den Computer an.',
      'web.unsupportedTitle': 'WebHID ist in diesem Browser nicht verfügbar',
      'web.unsupported':
        'Diese Web-Version kommuniziert über WebHID mit dem Lötkolben, was nur Chrome und Edge unterstützen. Öffne diese Seite in Chrome (oder Edge) über HTTPS — Firefox und Safari können nicht per USB flashen.',
      'web.unsupportedInsecure':
        'WebHID ist nur auf sicheren Origins verfügbar. Öffne diese Seite über HTTPS (oder auf localhost) in Chrome oder Edge und lade sie neu.',
      'web.folder': 'Ordner…',
      'web.footer':
        'Inoffizielles Tool, nicht mit ALIENTEK verbunden. Nutzung auf eigene Gefahr.',
      'web.aboutText':
        'Inoffizielles Web-Tool zum Aktualisieren von ALIENTEK-Lötkolben T90A / T90B / T90C über Chrome.\n\nNicht mit ALIENTEK verbunden. Nutzung auf eigene Gefahr: Der Autor haftet nicht für mögliche Schäden.',
      'web.dropHere': 'Firmware-Paket oder Logo-Bild hier ablegen',
      'web.confirmSeparate':
        'Tipp: Bei manchen Lötkolben kann gleichzeitiges Flashen von Firmware und Logo hinterher einen „error: qc“-Bildschirm hinterlassen. Falls das passiert: beide Tasten kurz zusammen drücken, dann nur den Fix für automatische Drehung flashen, danach die Firmware erneut — beides ohne Logo — und das Logo zuletzt einzeln installieren.',
    },
    zh: {
      'web.connect': '连接烙铁…',
      'web.refresh': '刷新',
      'web.howto':
        '关闭烙铁，按住 B 键（靠近屏幕的按键），不要松开，同时用 USB-C 数据线连接到电脑。',
      'web.unsupportedTitle': '此浏览器不支持 WebHID',
      'web.unsupported':
        '此网页版通过 WebHID 与烙铁通信，仅 Chrome 和 Edge 支持。请在 Chrome（或 Edge）中通过 HTTPS 打开此页面——Firefox 和 Safari 无法通过 USB 刷机。',
      'web.unsupportedInsecure':
        'WebHID 仅在安全来源上可用。请在 Chrome 或 Edge 中通过 HTTPS（或 localhost）打开此页面，然后刷新。',
      'web.folder': '文件夹…',
      'web.footer': '非官方工具，与 ALIENTEK 无关。使用风险自负。',
      'web.aboutText':
        '非官方网页工具，可在 Chrome 中升级 ALIENTEK T90A / T90B / T90C 烙铁。\n\n与 ALIENTEK 公司无关。使用风险自负：作者不对任何可能的损坏负责。',
      'web.dropHere': '把固件包或开机画面图片拖到这里',
      'web.confirmSeparate':
        '提示：在某些烙铁上同时刷固件和开机画面可能导致之后出现“error: qc”界面。如果发生这种情况：同时按两个按键，然后只刷自动旋转修复，再刷一次固件——两次都不要带开机画面，最后单独安装开机画面。',
    },
  };

  var LANG_NAMES = {
    en: 'English',
    ru: 'Русский',
    uk: 'Українська',
    es: 'Español',
    pt: 'Português',
    de: 'Deutsch',
    zh: '中文',
  };

  var $ = function (id) {
    return document.getElementById(id);
  };
  var els = {};
  [
    'window', 'langSelect', 'aboutBtn', 'unsupportedBanner', 'unsupportedTitle',
    'unsupportedText', 'statusDot', 'statusTitle', 'statusInstalled', 'statusHowto',
    'connectBtn', 'refreshBtn', 'fwTitle', 'fwHint', 'fwSingleWrap', 'fwSingleLabel',
    'fwPickerWrap', 'fwSelect', 'chooseBtn', 'folderBtn', 'downloadLink', 'withLogoRow',
    'withLogo', 'withLogoLabel', 'updateFwBtn', 'updateFwLabel', 'pkgName', 'logoTitle',
    'logoSegmented', 'logoCanvas', 'logoNoImage', 'logoFromPkg', 'customLogoBtn',
    'installLogoBtn', 'installLogoLabel', 'progressWrap', 'progressBar', 'progressText',
    'detailsWrap', 'detailsSummary', 'logPre', 'footerNote', 'projectLink', 'dropOverlay',
    'dropBoxText', 'packageInput', 'folderInput', 'logoInput', 'confirmDialog',
    'confirmTitle', 'confirmText', 'confirmCancel', 'confirmStart', 'errorDialog',
    'errorText', 'errorOk', 'doneDialog', 'doneText', 'doneSupport', 'doneClose',
    'aboutDialog', 'aboutVersion', 'aboutText', 'aboutGithub', 'aboutSupport', 'aboutOk',
  ].forEach(function (id) {
    els[id] = $(id);
  });

  // MARK: - Language

  var S = {
    langSetting: '',
    connected: false,
    info: null,
    packageName: null,
    fwOptions: [],
    selectedFw: '',
    logoOptions: [{ id: 'custom', kind: 'custom', name: '' }],
    selectedLogo: 'custom',
    customImage: null, // {name, blob}
    logoPixels: null,
    withLogo: true,
    busy: false,
    progress: 0,
    stageKey: '',
    log: [],
    pendingConfirm: null,
    pendingLogoRevert: null,
    wakeLock: null,
  };

  function systemLang() {
    var codes = (navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language || 'en']);
    for (var i = 0; i < codes.length; i++) {
      var p = String(codes[i]).slice(0, 2).toLowerCase();
      if (LANG_NAMES[p]) return p;
    }
    return 'en';
  }

  function lang() {
    return LANG_NAMES[S.langSetting] ? S.langSetting : systemLang();
  }

  function raw(key) {
    var l = lang();
    if (EXTRA[l] && EXTRA[l][key] != null) return EXTRA[l][key];
    if (EXTRA.en && EXTRA.en[key] != null) return EXTRA.en[key];
    if (STRINGS[l] && STRINGS[l][key] != null) return STRINGS[l][key];
    if (STRINGS.en && STRINGS.en[key] != null) return STRINGS.en[key];
    return key;
  }

  function t(key) {
    var args = Array.prototype.slice.call(arguments, 1);
    var i = 0;
    return raw(key).replace(/%[@d]/g, function (m) {
      if (i >= args.length) return m;
      var v = args[i++];
      if (m === '%d') {
        var n = parseInt(v, 10);
        // Not a number (e.g. a browser error message): show it as-is
        // instead of "NaN".
        return isNaN(n) ? String(v) : String(n);
      }
      return String(v);
    });
  }

  function errorText(e) {
    if (e && e.key) return t.apply(null, [e.key].concat(e.args || []));
    return (e && e.message) || String(e);
  }

  // MARK: - Device link

  var link = new HIDLink();
  link.onChange = function (on) {
    S.connected = on;
    S.info = null;
    render();
    if (on) refreshInfo();
  };

  function sleep(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }

  function refreshInfo() {
    if (!S.connected) return;
    sleep(200).then(async function () {
      try {
        S.info = await link.devInfo();
      } catch (e) {
        S.info = null;
      }
      render();
    });
  }

  function isReady() {
    return S.connected && !!(S.info && S.info.inBootloader) && !S.busy;
  }

  // Web: navigator.wakeLock replaces beginActivity(idleSystemSleepDisabled).
  async function acquireWakeLock() {
    try {
      if ('wakeLock' in navigator) S.wakeLock = await navigator.wakeLock.request('screen');
    } catch (e) {
      S.wakeLock = null;
    }
  }
  async function releaseWakeLock() {
    try {
      if (S.wakeLock) await S.wakeLock.release();
    } catch (e) {
      /* ignore */
    }
    S.wakeLock = null;
  }

  // MARK: - Entries (picked files / zip contents, unified)

  function basename(p) {
    var parts = String(p).split('/');
    return parts[parts.length - 1];
  }
  function extOf(name) {
    var i = name.lastIndexOf('.');
    return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
  }
  function nameNoExt(name) {
    var i = name.lastIndexOf('.');
    return i >= 0 ? name.slice(0, i) : name;
  }
  function mimeFor(name) {
    switch (extOf(name)) {
      case 'png':
        return 'image/png';
      case 'gif':
        return 'image/gif';
      case 'webp':
        return 'image/webp';
      case 'bmp':
        return 'image/bmp';
      default:
        return 'image/jpeg';
    }
  }

  function fileEntry(file) {
    return {
      name: file.name,
      path: file.webkitRelativePath || file.name,
      size: file.size,
      blob: file,
      bytes: async function () {
        return new Uint8Array(await file.arrayBuffer());
      },
    };
  }
  function zipEntry(z) {
    return {
      name: basename(z.name),
      path: z.name,
      size: z.data.length,
      blob: new Blob([z.data], { type: mimeFor(z.name) }),
      bytes: async function () {
        return z.data;
      },
    };
  }

  function isHiddenOrJunk(path) {
    return path
      .split('/')
      .some(function (seg) {
        return seg === '__MACOSX' || (seg.length > 1 && seg.charAt(0) === '.');
      });
  }

  // MARK: - Firmware package

  async function loadPackage(entries, sourceName) {
    try {
      var scan = entries;
      if (entries.length === 1 && extOf(entries[0].name) === 'zip') {
        var zipEntry0 = entries[0];
        if (zipEntry0.size > MAX_ZIP_SIZE) throw P.FlashError('err.badFile');
        var zipEntries = await window.T90Zip.readZipEntries(await zipEntry0.bytes(), {
          maxUncompressed: MAX_UNZIPPED_SIZE,
        });
        scan = zipEntries
          .filter(function (z) {
            return !z.isSymlink;
          })
          .map(zipEntry);
      }

      var atkEntries = [];
      var imageEntries = [];
      var count = 0;
      for (var i = 0; i < scan.length; i++) {
        count++;
        if (count > 3000) break;
        var e = scan[i];
        if (isHiddenOrJunk(e.path)) continue;
        var ext = extOf(e.name);
        if (ext === 'atk') atkEntries.push(e);
        else if (['jpg', 'jpeg', 'png', 'bmp'].indexOf(ext) >= 0) imageEntries.push(e);
      }

      var fws = [];
      for (var a = 0; a < atkEntries.length; a++) {
        var ae = atkEntries[a];
        if (ae.size > P.MAX_ATK_SIZE) continue;
        var blocks;
        try {
          blocks = P.parseATK(await ae.bytes());
        } catch (err) {
          continue;
        }
        if (!blocks[0] || blocks[0].devType !== Proto.devType) continue;
        fws.push({
          id: ae.path,
          name: ae.name,
          blocks: blocks,
          date: blocks[0].date,
          isFix: ae.name.toLowerCase().indexOf('set_hw') >= 0,
        });
      }
      fws.sort(function (x, y) {
        if (x.isFix !== y.isFix) return x.isFix ? -1 : 1;
        if (x.date !== y.date) return x.date < y.date ? 1 : -1;
        return x.name.localeCompare(y.name);
      });

      var logos = [];
      for (var b = 0; b < imageEntries.length; b++) {
        var ie = imageEntries[b];
        if (ie.size > MAX_IMAGE_SIZE) continue;
        var dims;
        try {
          dims = await imageDimensions(ie.blob);
        } catch (err) {
          continue;
        }
        // Only exact-size package logos are offered, like the Mac app.
        if (dims.w !== P.Logo.w || dims.h !== P.Logo.h) continue;
        var base = nameNoExt(ie.name);
        var kind;
        if (base.toLowerCase().indexOf('alientek') >= 0) kind = 'english';
        // Chinese name. Inside ZIPs it is often GBK-encoded and may arrive
        // garbled, so any non-ASCII name is treated as the Chinese logo.
        else if (/[^\x00-\x7F]/.test(base)) kind = 'chinese';
        else kind = 'file';
        logos.push({ id: ie.path, kind: kind, name: base, entry: ie });
      }
      var order = { english: 0, chinese: 1, file: 2, custom: 3 };
      logos.sort(function (x, y) {
        return order[x.kind] - order[y.kind] || x.name.localeCompare(y.name);
      });

      if (fws.length === 0 && logos.length === 0) {
        showError(t('err.noAtk'));
        return;
      }

      S.packageName = sourceName;
      S.fwOptions = fws;
      S.selectedFw = fws.length ? fws[0].id : '';
      S.logoOptions = logos.concat([{ id: 'custom', kind: 'custom', name: '' }]);
      var firstEnglish = null;
      for (var l2 = 0; l2 < logos.length; l2++) {
        if (logos[l2].kind === 'english') {
          firstEnglish = logos[l2];
          break;
        }
      }
      var chosen = firstEnglish || logos[0] || null;
      S.selectedLogo = chosen ? chosen.id : 'custom';
      await updateLogo();
      render();
    } catch (e) {
      showError(errorText(e));
      render();
    }
  }

  function fwLabel(o) {
    if (o.isFix) return t('pkg.fixName') + ' · ' + P.prettyDate(o.date);
    var v = P.KNOWN_VERSIONS[o.date] ? P.KNOWN_VERSIONS[o.date] + ' · ' : '';
    return v + P.prettyDate(o.date) + ' · ' + o.name;
  }
  function logoLabel(o) {
    if (o.kind === 'english') return t('logo.english');
    if (o.kind === 'chinese') return t('logo.chinese');
    if (o.kind === 'custom') return t('logo.custom');
    return o.name || '?';
  }
  function currentFw() {
    for (var i = 0; i < S.fwOptions.length; i++) {
      if (S.fwOptions[i].id === S.selectedFw) return S.fwOptions[i];
    }
    return null;
  }

  // MARK: - Logo images

  function loadImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        resolve({ img: img, url: url });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('err.badFile'));
      };
      img.src = url;
    });
  }
  async function imageDimensions(blob) {
    var loaded = await loadImage(blob);
    var dims = { w: loaded.img.naturalWidth, h: loaded.img.naturalHeight };
    URL.revokeObjectURL(loaded.url);
    return dims;
  }

  // Fits an image into 160x40 on black (never upscaled, like Logo.render on
  // macOS). Draws into the preview canvas and returns RGB565 pixels.
  async function renderLogoBlob(blob) {
    var loaded = await loadImage(blob);
    try {
      var img = loaded.img;
      var canvas = els.logoCanvas;
      canvas.width = P.Logo.w;
      canvas.height = P.Logo.h;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, P.Logo.w, P.Logo.h);
      ctx.imageSmoothingEnabled = true;
      var sw = img.naturalWidth;
      var sh = img.naturalHeight;
      var scale = Math.min(P.Logo.w / sw, P.Logo.h / sh, 1);
      var dw = sw * scale;
      var dh = sh * scale;
      ctx.drawImage(img, (P.Logo.w - dw) / 2, (P.Logo.h - dh) / 2, dw, dh);
      var pixels = ctx.getImageData(0, 0, P.Logo.w, P.Logo.h).data;
      return P.Logo.rgb565LE(pixels, P.Logo.w, P.Logo.h);
    } finally {
      URL.revokeObjectURL(loaded.url);
    }
  }

  async function updateLogo() {
    try {
      if (S.selectedLogo === 'custom') {
        if (!S.customImage) {
          S.logoPixels = null;
          return;
        }
        S.logoPixels = await renderLogoBlob(S.customImage.blob);
      } else {
        var opt = null;
        for (var i = 0; i < S.logoOptions.length; i++) {
          if (S.logoOptions[i].id === S.selectedLogo) opt = S.logoOptions[i];
        }
        if (!opt || !opt.entry) {
          S.logoPixels = null;
          return;
        }
        S.logoPixels = await renderLogoBlob(opt.entry.blob);
      }
    } catch (e) {
      S.logoPixels = null;
    }
  }

  async function setCustomLogo(entry) {
    if (entry.size > MAX_IMAGE_SIZE) {
      showError(t('err.badFile'));
      return;
    }
    try {
      var bytes = await entry.bytes();
      var blob =
        entry.blob && entry.blob instanceof Blob
          ? entry.blob
          : new Blob([bytes], { type: mimeFor(entry.name) });
      // Validate it decodes before storing (the Mac app just previews nothing).
      var dims = await imageDimensions(blob);
      if (!dims.w || !dims.h) throw new Error('err.badFile');
      S.customImage = { name: entry.name, blob: blob };
      S.selectedLogo = 'custom';
      S.pendingLogoRevert = null;
      await updateLogo();
      render();
    } catch (e) {
      showError(t('err.badFile'));
      render();
    }
  }

  async function onLogoChosen(id) {
    if (id === S.selectedLogo) return;
    var prev = S.selectedLogo;
    if (id === 'custom' && !S.customImage) {
      // Pick an image first; revert if the user cancels (matches the Mac app).
      S.pendingLogoRevert = prev;
      S.selectedLogo = 'custom';
      render();
      els.logoInput.click();
      return;
    }
    S.selectedLogo = id;
    await updateLogo();
    render();
  }

  // MARK: - Flashing

  function openConfirm(fw, logo) {
    S.pendingConfirm = { fw: fw, logo: logo };
    var title = fw && logo ? t('confirm.fwLogo') : fw ? t('confirm.fw') : t('confirm.logo');
    els.confirmTitle.textContent = title;
    els.confirmText.textContent =
      t('confirm.msg') + (fw && logo ? '\n\n' + t('web.confirmSeparate') : '');
    if (!els.confirmDialog.open) els.confirmDialog.showModal();
  }

  async function startFlash(fw, logo) {
    var blocks = [];
    if (fw) {
      var cur = currentFw();
      if (!cur) {
        showError(t('err.noFw'));
        return;
      }
      blocks = blocks.concat(cur.blocks);
    }
    if (logo) {
      if (!S.logoPixels) {
        showError(t('err.noLogo'));
        return;
      }
      blocks.push(P.Logo.block(S.logoPixels));
    }

    S.busy = true;
    S.progress = 0;
    S.log = [];
    S.stageKey = 'progress.preparing';
    render();
    await acquireWakeLock();
    try {
      await link.flash(blocks, {
        progress: function (p) {
          S.progress = p;
          renderProgress();
        },
        stage: function (k) {
          S.stageKey = k;
          renderProgress();
        },
        log: function (line) {
          S.log.push(line);
          renderLog();
        },
      });
      S.busy = false;
      S.progress = 1;
      S.stageKey = '';
      render();
      if (!els.doneDialog.open) els.doneDialog.showModal();
    } catch (e) {
      var text = errorText(e);
      if (e && e.detail) S.log.push(e.detail);
      S.log.push('Error: ' + text);
      S.busy = false;
      S.stageKey = '';
      render();
      showError(text);
    } finally {
      await releaseWakeLock();
      render();
    }
  }

  // MARK: - Dialogs

  function showError(text) {
    els.errorText.textContent = text;
    if (!els.errorDialog.open) els.errorDialog.showModal();
  }

  // MARK: - Rendering

  function applyI18n() {
    document.documentElement.lang = lang();
    var autoOpt = els.langSelect.querySelector('option[value=""]');
    if (autoOpt) autoOpt.textContent = t('about.auto');
    els.aboutBtn.setAttribute('aria-label', t('about.title'));
    els.aboutBtn.title = t('about.title');
    els.unsupportedTitle.textContent = t('web.unsupportedTitle');
    els.unsupportedText.textContent =
      window.isSecureContext === false ? t('web.unsupportedInsecure') : t('web.unsupported');
    els.connectBtn.textContent = t('web.connect');
    els.refreshBtn.textContent = t('web.refresh');
    els.statusHowto.textContent = t('web.howto');
    els.fwTitle.textContent = t('pkg.title');
    els.fwHint.textContent = t('pkg.hint');
    els.chooseBtn.textContent = t('pkg.choose');
    els.folderBtn.textContent = t('web.folder');
    els.downloadLink.textContent = t('pkg.download');
    els.withLogoLabel.textContent = t('fw.withLogo');
    els.updateFwLabel.textContent = t('fw.update');
    els.logoTitle.textContent = t('logo.title');
    els.logoNoImage.textContent = t('logo.noImage');
    els.logoFromPkg.textContent = t('logo.fromPkg');
    els.installLogoLabel.textContent = t('logo.only');
    els.detailsSummary.textContent = t('details');
    els.footerNote.textContent = t('web.footer');
    els.projectLink.textContent = t('about.github');
    els.dropBoxText.textContent = t('web.dropHere');
    els.confirmCancel.textContent = t('cancel');
    els.confirmStart.textContent = t('confirm.start');
    els.errorOk.textContent = t('ok');
    els.doneText.textContent = t('done.msg');
    els.doneSupport.textContent = t('done.support');
    els.doneClose.textContent = t('done.close');
    // Done dialog title
    els.doneDialog.querySelector('h3').textContent = t('done.title');
    els.errorDialog.querySelector('h3').textContent = t('err.title');
    els.aboutDialog.querySelector('h3').textContent = t('about.title');
    els.aboutVersion.textContent = t('about.version', VERSION) + ' (Web)';
    els.aboutText.textContent = t('web.aboutText');
    els.aboutGithub.textContent = t('about.github');
    els.aboutSupport.textContent = t('about.support');
    els.aboutOk.textContent = t('ok');
    els.customLogoBtn.textContent = S.customImage
      ? t('logo.chooseOther')
      : t('logo.custom') + '…';
  }

  function renderStatus() {
    var supported = HIDLink.isSupported();
    els.unsupportedBanner.hidden = supported;
    var dot = els.statusDot;
    var title;
    if (!S.connected) {
      dot.className = 'dot gray';
      title = t('status.notConnected');
    } else if (!S.info) {
      dot.className = 'dot yellow';
      title = t('status.connecting');
    } else if (S.info.inBootloader) {
      dot.className = 'dot green';
      title = t('status.ready');
    } else {
      dot.className = 'dot orange';
      title = t('status.notBoot');
    }
    els.statusTitle.textContent = title;

    var showInstalled = !!(S.info && S.info.dateKnown && S.info.hwKnown);
    els.statusInstalled.hidden = !showInstalled;
    if (showInstalled) {
      var ver = P.KNOWN_VERSIONS[S.info.date]
        ? P.KNOWN_VERSIONS[S.info.date] + ' (' + P.prettyDate(S.info.date) + ')'
        : P.prettyDate(S.info.date);
      els.statusInstalled.textContent = t(
        'status.installed',
        ver,
        (S.info.hwVer / 10).toFixed(1)
      );
    }

    els.statusHowto.hidden = !(!S.connected || (S.info && !S.info.inBootloader));
    els.connectBtn.hidden = !(supported && !S.connected && !S.busy);
    els.refreshBtn.hidden = !(S.connected && !S.info && !S.busy);
  }

  function renderFirmware() {
    var has = S.fwOptions.length > 0;
    els.fwHint.hidden = has;
    if (!has) {
      els.fwSingleWrap.hidden = true;
      els.fwPickerWrap.hidden = true;
    } else if (S.fwOptions.length === 1) {
      els.fwSingleWrap.hidden = false;
      els.fwPickerWrap.hidden = true;
      els.fwSingleLabel.textContent = fwLabel(S.fwOptions[0]);
    } else {
      els.fwSingleWrap.hidden = true;
      els.fwPickerWrap.hidden = false;
      var sel = els.fwSelect;
      var wanted = S.fwOptions
        .map(function (o) {
          return o.id + ':' + fwLabel(o);
        })
        .join('\n');
      var current = Array.prototype.map
        .call(sel.options, function (o) {
          return o.value + ':' + o.textContent;
        })
        .join('\n');
      if (wanted !== current) {
        sel.innerHTML = '';
        S.fwOptions.forEach(function (o) {
          var opt = document.createElement('option');
          opt.value = o.id;
          opt.textContent = fwLabel(o);
          sel.appendChild(opt);
        });
      }
      sel.value = S.selectedFw;
    }
    els.withLogoRow.hidden = !has;
    els.updateFwBtn.hidden = !has;
    els.withLogo.checked = S.withLogo;
    els.withLogo.disabled = S.busy;
    els.pkgName.hidden = !S.packageName;
    if (S.packageName) els.pkgName.textContent = S.packageName;
    els.updateFwBtn.disabled = !isReady();

    els.chooseBtn.disabled = S.busy;
    els.folderBtn.disabled = S.busy;
    els.fwSelect.disabled = S.busy;
  }

  function renderLogo() {
    var segmented = els.logoSegmented;
    segmented.hidden = !(S.logoOptions.length > 1);

    // Rebuild only when the option set or language changed.
    var signature =
      lang() +
      '|' +
      S.logoOptions
        .map(function (o) {
          return o.id + ':' + logoLabel(o);
        })
        .join(',');
    if (segmented.getAttribute('data-sig') !== signature) {
      segmented.setAttribute('data-sig', signature);
      segmented.innerHTML = '';
      S.logoOptions.forEach(function (o) {
        var b = document.createElement('button');
        b.type = 'button';
        b.role = 'radio';
        b.setAttribute('aria-checked', o.id === S.selectedLogo ? 'true' : 'false');
        b.textContent = logoLabel(o);
        b.dataset.logoId = o.id;
        b.disabled = S.busy;
        b.addEventListener('click', function () {
          onLogoChosen(o.id);
        });
        segmented.appendChild(b);
      });
    } else {
      Array.prototype.forEach.call(segmented.children, function (b) {
        b.setAttribute('aria-checked', b.dataset.logoId === S.selectedLogo ? 'true' : 'false');
        b.disabled = S.busy;
      });
    }

    els.logoCanvas.hidden = !S.logoPixels;
    els.logoNoImage.hidden = !!S.logoPixels;
    els.logoFromPkg.hidden = S.logoOptions.length !== 1;

    var isCustom = S.selectedLogo === 'custom';
    els.customLogoBtn.hidden = !isCustom;
    els.customLogoBtn.disabled = S.busy;
    els.customLogoBtn.textContent = S.customImage
      ? t('logo.chooseOther')
      : t('logo.custom') + '…';

    els.installLogoBtn.disabled = !isReady() || !S.logoPixels;
    els.installLogoBtn.hidden = false;
  }

  function renderProgress() {
    els.progressWrap.hidden = !S.busy;
    if (S.busy) {
      els.progressBar.value = Math.round(S.progress * 1000);
      els.progressText.textContent =
        t(S.stageKey) + ' ' + Math.round(S.progress * 100) + '% — ' + t('progress.dontUnplug');
    }
  }

  function renderLog() {
    els.detailsWrap.hidden = S.log.length === 0;
    els.logPre.textContent = S.log.join('\n');
    if (els.detailsWrap.open) els.logPre.scrollTop = els.logPre.scrollHeight;
  }

  function render() {
    applyI18n();
    renderStatus();
    renderFirmware();
    renderLogo();
    renderProgress();
    renderLog();
  }

  // MARK: - File entry traversal (drag & drop folders)

  function entryFile(entry) {
    return new Promise(function (resolve, reject) {
      entry.file(resolve, reject);
    });
  }
  function readEntries(reader) {
    return new Promise(function (resolve, reject) {
      reader.readEntries(resolve, reject);
    });
  }
  async function walkEntry(entry) {
    if (entry.isFile) {
      var f = await entryFile(entry);
      var fe = fileEntry(f);
      fe.path = entry.fullPath.replace(/^\//, '');
      return [fe];
    }
    if (entry.isDirectory) {
      var reader = entry.createReader();
      var out = [];
      for (;;) {
        var batch = await readEntries(reader);
        if (!batch.length) break;
        for (var i = 0; i < batch.length; i++) {
          var sub = await walkEntry(batch[i]);
          out = out.concat(sub);
        }
      }
      return out;
    }
    return [];
  }
  async function filesFromDataTransfer(dt) {
    var items = Array.prototype.slice.call(dt.items || []);
    var entries = items
      .map(function (it) {
        return it.webkitGetAsEntry ? it.webkitGetAsEntry() : null;
      })
      .filter(Boolean);
    if (entries.length) {
      var out = [];
      for (var i = 0; i < entries.length; i++) out = out.concat(await walkEntry(entries[i]));
      return out;
    }
    return Array.prototype.slice.call(dt.files || []).map(fileEntry);
  }

  function topName(entries) {
    if (entries.length === 1) return entries[0].name;
    var first = entries[0] ? entries[0].path.split('/')[0] : '';
    return first || entries[0].name;
  }

  async function handleDropped(entries) {
    if (!entries.length || S.busy) return;
    if (
      entries.length === 1 &&
      IMAGE_EXTS.indexOf(extOf(entries[0].name)) >= 0
    ) {
      await setCustomLogo(entries[0]);
      return;
    }
    await loadPackage(entries, topName(entries));
  }

  // MARK: - Events

  function initEvents() {
    els.langSelect.addEventListener('change', function () {
      S.langSetting = els.langSelect.value;
      try {
        localStorage.setItem('t90-lang', S.langSetting);
      } catch (e) {
        /* private mode */
      }
      render();
    });

    els.aboutBtn.addEventListener('click', function () {
      if (!els.aboutDialog.open) els.aboutDialog.showModal();
    });
    els.aboutOk.addEventListener('click', function () {
      els.aboutDialog.close();
    });

    els.connectBtn.addEventListener('click', async function () {
      els.connectBtn.disabled = true;
      try {
        await link.requestUserDevice();
      } catch (e) {
        showError(errorText(e));
      }
      els.connectBtn.disabled = false;
      render();
    });
    els.refreshBtn.addEventListener('click', function () {
      refreshInfo();
    });

    els.chooseBtn.addEventListener('click', function () {
      els.packageInput.click();
    });
    els.folderBtn.addEventListener('click', function () {
      els.folderInput.click();
    });
    els.packageInput.addEventListener('change', async function () {
      var files = Array.prototype.slice.call(els.packageInput.files || []);
      els.packageInput.value = '';
      if (!files.length) return;
      var entries = files.map(fileEntry);
      if (entries.length === 1 && IMAGE_EXTS.indexOf(extOf(entries[0].name)) >= 0) {
        await setCustomLogo(entries[0]);
        return;
      }
      await loadPackage(entries, topName(entries));
    });
    els.folderInput.addEventListener('change', async function () {
      var files = Array.prototype.slice.call(els.folderInput.files || []);
      els.folderInput.value = '';
      if (!files.length) return;
      var folderEntries = files.map(fileEntry);
      await loadPackage(folderEntries, topName(folderEntries));
    });

    els.fwSelect.addEventListener('change', function () {
      S.selectedFw = els.fwSelect.value;
      renderFirmware();
    });
    els.withLogo.addEventListener('change', function () {
      S.withLogo = els.withLogo.checked;
    });

    els.updateFwBtn.addEventListener('click', function () {
      openConfirm(true, S.withLogo && !!S.logoPixels);
    });
    els.installLogoBtn.addEventListener('click', function () {
      openConfirm(false, true);
    });

    els.customLogoBtn.addEventListener('click', function () {
      S.pendingLogoRevert = null;
      els.logoInput.click();
    });
    els.logoInput.addEventListener('change', async function () {
      var f = els.logoInput.files && els.logoInput.files[0];
      els.logoInput.value = '';
      if (f) await setCustomLogo(fileEntry(f));
      S.pendingLogoRevert = null;
    });
    els.logoInput.addEventListener('cancel', function () {
      if (S.pendingLogoRevert) {
        S.selectedLogo = S.pendingLogoRevert;
        S.pendingLogoRevert = null;
        updateLogo().then(render);
      }
    });

    els.confirmStart.addEventListener('click', function () {
      var c = S.pendingConfirm;
      S.pendingConfirm = null;
      els.confirmDialog.close();
      if (c) startFlash(c.fw, c.logo);
    });
    els.confirmCancel.addEventListener('click', function () {
      S.pendingConfirm = null;
      els.confirmDialog.close();
    });
    els.confirmDialog.addEventListener('cancel', function () {
      S.pendingConfirm = null;
    });
    els.errorOk.addEventListener('click', function () {
      els.errorDialog.close();
    });
    els.doneClose.addEventListener('click', function () {
      els.doneDialog.close();
    });
    els.doneSupport.addEventListener('click', function () {
      els.doneDialog.close();
    });

    // Drag & drop (the window accepts drops anywhere, like the Mac app).
    var dragDepth = 0;
    window.addEventListener('dragenter', function (e) {
      if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) {
        dragDepth++;
        els.dropOverlay.hidden = false;
        e.preventDefault();
      }
    });
    window.addEventListener('dragover', function (e) {
      if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) {
        e.preventDefault();
      }
    });
    window.addEventListener('dragleave', function (e) {
      if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) {
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) els.dropOverlay.hidden = true;
      }
    });
    window.addEventListener('drop', async function (e) {
      if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) {
        e.preventDefault();
        dragDepth = 0;
        els.dropOverlay.hidden = true;
        var entries = await filesFromDataTransfer(e.dataTransfer);
        await handleDropped(entries);
      }
    });

    // Do not let the user close the tab mid-update.
    window.addEventListener('beforeunload', function (e) {
      if (S.busy) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && S.busy && !S.wakeLock) acquireWakeLock();
    });
  }

  // MARK: - Init

  function init() {
    // Language picker: "" = Automatic, then the 7 languages (like the Mac app).
    var auto = document.createElement('option');
    auto.value = '';
    auto.textContent = 'Automatic';
    els.langSelect.insertBefore(auto, els.langSelect.firstChild);
    try {
      S.langSetting = localStorage.getItem('t90-lang') || '';
    } catch (e) {
      S.langSetting = '';
    }
    els.langSelect.value = S.langSetting;

    els.downloadLink.href = DOWNLOAD_URL;
    initEvents();
    render();

    // Silently reconnect an iron granted in a previous visit.
    link.init().then(function () {
      if (S.connected) refreshInfo();
      render();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
