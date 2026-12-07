// Genera tarjetas verticales 1080×1920 (formato historia) con la identidad de Sintonía.
// Todo se dibuja en el navegador con <canvas>: no sale ningún dato al servidor.

const W = 1080;
const H = 1920;
const C = {
  onda: '#2E2BEF',
  ondaDeep: '#2220C4',
  senal: '#FFD43B',
  white: '#FFFFFF',
  ink: '#14123F',
};
const DISPLAY = 'Unbounded';
const BODY = 'Figtree';

async function ensureFonts() {
  if (!document.fonts?.load) return;
  await Promise.all([
    document.fonts.load(`800 120px ${DISPLAY}`),
    document.fonts.load(`700 60px ${DISPLAY}`),
    document.fonts.load(`600 48px ${BODY}`),
    document.fonts.load(`700 40px ${BODY}`),
  ]).catch(() => {});
}

function sine(ctx, { y, amp, lambda, phase, color, width, x0 = -40, x1 = W + 40 }) {
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 4) {
    const yy = y + amp * Math.sin((2 * Math.PI * x) / lambda + phase);
    if (x === x0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function logo(ctx, x, y) {
  sine(ctx, { y, amp: 14, lambda: 44, phase: 0, color: C.senal, width: 9, x0: x, x1: x + 66 });
  ctx.fillStyle = C.white;
  ctx.font = `700 52px ${DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('sintonía', x + 88, y + 2);
}

// Parte un texto en líneas que quepan en maxWidth
function wrap(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function footer(ctx, inviteUrl) {
  // Banda inferior con la llamada a la acción y el enlace personal
  const y = 1590;
  ctx.fillStyle = C.white;
  roundRect(ctx, 80, y, W - 160, 210, 44);
  ctx.fill();
  ctx.fillStyle = C.ink;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 50px ${DISPLAY}`;
  ctx.fillText('Mide tu sintonía conmigo', 130, y + 92);
  ctx.fillStyle = C.onda;
  ctx.font = `700 38px ${BODY}`;
  const url = inviteUrl.replace(/^https?:\/\//, '');
  let size = 38;
  while (ctx.measureText(url).width > W - 260 && size > 26) {
    size -= 2;
    ctx.font = `700 ${size}px ${BODY}`;
  }
  ctx.fillText(url, 130, y + 155);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function sharedSentence(shared) {
  if (!shared?.length) return '';
  const list = shared.slice(0, 4);
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`;
}

function canvas() {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = C.onda;
  ctx.fillRect(0, 0, W, H);
  return { cv, ctx };
}

const toBlob = (cv) => new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo crear la imagen'))), 'image/png'));

/**
 * Tarjeta de sintonía.
 * withName = false (por defecto): no muestra el nombre de la otra persona.
 */
export async function renderMatchStory({ score, shared = [], province, otherName, withName = false, inviteUrl }) {
  await ensureFonts();
  const { cv, ctx } = canvas();

  logo(ctx, 80, 190);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = `600 50px ${BODY}`;
  const kicker = withName && otherName ? `Mi sintonía musical con ${otherName}` : `Mi alma gemela musical en ${province}`;
  wrap(ctx, kicker, W - 160).forEach((l, i) => ctx.fillText(l, 80, 380 + i * 64));

  // Porcentaje gigante
  ctx.fillStyle = C.senal;
  ctx.font = `800 400px ${DISPLAY}`;
  const num = String(score);
  ctx.fillText(num, 64, 860);
  const numW = ctx.measureText(num).width;
  ctx.font = `800 160px ${DISPLAY}`;
  ctx.fillText('%', 64 + numW + 10, 720);

  // Las dos ondas, desfasadas según la sintonía
  const offset = (1 - Math.max(0, Math.min(100, score)) / 100) * Math.PI;
  sine(ctx, { y: 1060, amp: 70, lambda: 360, phase: 0, color: C.white, width: 16 });
  sine(ctx, { y: 1060, amp: 64, lambda: 360, phase: offset, color: C.senal, width: 16 });

  // Leyenda
  ctx.font = `700 34px ${BODY}`;
  ctx.fillStyle = C.white;
  ctx.fillRect(80, 1206, 44, 9);
  ctx.fillText('Yo', 140, 1222);
  ctx.fillStyle = C.senal;
  ctx.fillRect(240, 1206, 44, 9);
  ctx.fillStyle = C.white;
  ctx.fillText(withName && otherName ? otherName : 'Mi alma gemela', 300, 1222);

  // Artistas en común
  const sentence = sharedSentence(shared);
  if (sentence) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `600 40px ${BODY}`;
    ctx.fillText('Nos une', 80, 1330);
    ctx.fillStyle = C.white;
    ctx.font = `700 54px ${DISPLAY}`;
    wrap(ctx, sentence, W - 160).slice(0, 3).forEach((l, i) => ctx.fillText(l, 80, 1405 + i * 70));
  }

  footer(ctx, inviteUrl);
  return toBlob(cv);
}

/** Tarjeta "mi huella sonora": tus artistas, más grandes cuanto más los escuchas */
export async function renderPrintStory({ artists, province, inviteUrl }) {
  await ensureFonts();
  const { cv, ctx } = canvas();

  logo(ctx, 80, 190);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.white;
  ctx.font = `800 96px ${DISPLAY}`;
  ctx.fillText('Mi huella', 80, 420);
  ctx.fillText('sonora', 80, 530);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = `600 44px ${BODY}`;
  ctx.fillText(`Lo que más suena en mi vida, desde ${province}`, 80, 610);

  // Nube de artistas: tamaño según peso, alternando blanco y amarillo
  const list = artists.slice(0, 16);
  const max = list[0]?.weight ?? 1;
  const min = list[list.length - 1]?.weight ?? 0;
  const sizeFor = (w) => 44 + ((w - min) / Math.max(max - min, 0.001)) * 50;
  let x = 80;
  let y = 740;
  let lineH = 0;
  const maxX = W - 80;
  const bottom = 1460;
  for (let i = 0; i < list.length; i++) {
    let size = Math.round(sizeFor(list[i].weight));
    ctx.font = `700 ${size}px ${DISPLAY}`;
    const text = list[i].name;
    let w = ctx.measureText(text).width;
    // Nombres largos: reducir hasta que quepan en una línea
    while (w > maxX - 80 && size > 30) {
      size -= 2;
      ctx.font = `700 ${size}px ${DISPLAY}`;
      w = ctx.measureText(text).width;
    }
    if (x + w > maxX && x > 80) {
      x = 80;
      y += lineH + 18;
      lineH = 0;
    }
    if (y + size > bottom) break;
    ctx.fillStyle = i % 3 === 0 ? C.senal : C.white;
    ctx.fillText(text, x, y + size);
    x += w + 30;
    lineH = Math.max(lineH, size);
  }

  sine(ctx, { y: 1515, amp: 26, lambda: 220, phase: 0, color: 'rgba(255,255,255,0.35)', width: 8 });
  footer(ctx, inviteUrl);
  return toBlob(cv);
}
