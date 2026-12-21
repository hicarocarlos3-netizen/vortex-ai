import { DISCORD_LIMITS } from '../config/constants.js';

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.json', '.py',
  '.java', '.go', '.rs', '.c', '.cpp', '.h', '.hpp', '.cs', '.php', '.rb',
  '.html', '.css', '.scss', '.sql', '.yaml', '.yml', '.toml', '.ini', '.xml',
  '.csv', '.log', '.sh', '.bat', '.env.example', '.dockerfile',
]);

function getExtension(name = '') {
  const lower = String(name).toLowerCase();
  const idx = lower.lastIndexOf('.');
  return idx >= 0 ? lower.slice(idx) : '';
}

export function isImageAttachment(att) {
  const ct = String(att?.contentType || '').toLowerCase();
  if (ct.startsWith('image/')) return true;
  return IMAGE_EXTENSIONS.has(getExtension(att?.name));
}

export function isTextAttachment(att) {
  const ct = String(att?.contentType || '').toLowerCase();
  if (
    ct.startsWith('text/') ||
    ct.includes('json') ||
    ct.includes('xml') ||
    ct.includes('javascript') ||
    ct.includes('typescript')
  ) {
    return true;
  }
  return TEXT_EXTENSIONS.has(getExtension(att?.name));
}

export async function processAttachments(attachments, { fetchImpl = fetch, maxTextChars = 8000 } = {}) {
  const list = attachments ? (Array.isArray(attachments) ? attachments : [...attachments.values()]) : [];
  const images = [];
  const textBlocks = [];
  const warnings = [];

  for (const att of list.slice(0, 4)) {
    const name = att.name || 'arquivo';
    const size = Number(att.size || 0);
    if (!att.url) continue;

    if (size > DISCORD_LIMITS.MAX_ATTACHMENT_BYTES) {
      warnings.push(`Arquivo "${name}" ignorado (excede o limite de 8 MB).`);
      continue;
    }

    try {
      if (isImageAttachment(att)) {
        const res = await fetchImpl(att.url, { signal: AbortSignal.timeout(12_000) });
        if (!res.ok) {
          warnings.push(`Não foi possível baixar a imagem "${name}" (HTTP ${res.status}).`);
          continue;
        }
        const buffer = Buffer.from(await res.arrayBuffer());
        const mimeType =
          (att.contentType && att.contentType.split(';')[0]) ||
          res.headers.get('content-type')?.split(';')[0] ||
          'image/png';
        images.push({
          name,
          mimeType,
          base64: buffer.toString('base64'),
          url: att.url,
        });
      } else if (isTextAttachment(att)) {
        const res = await fetchImpl(att.url, { signal: AbortSignal.timeout(10_000) });
        if (!res.ok) {
          warnings.push(`Não foi possível ler o arquivo "${name}" (HTTP ${res.status}).`);
          continue;
        }
        const content = (await res.text()).slice(0, maxTextChars);
        textBlocks.push(`--- Conteúdo do arquivo "${name}" ---\n${content}\n--- Fim de "${name}" ---`);
      } else {
        warnings.push(
          `Formato do arquivo "${name}" (${att.contentType || 'desconhecido'}) não é suportado diretamente para leitura textual.`
        );
      }
    } catch (err) {
      warnings.push(`Falha ao processar anexo "${name}": ${err.message}`);
    }
  }

  return { images, textBlocks, warnings };
}
