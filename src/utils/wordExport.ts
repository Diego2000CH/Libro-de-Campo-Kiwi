import {
  DocBannerBlock,
  DocCalloutBlock,
  DocKpiBlock,
  DocPhotoGalleryBlock,
  DocReportModel,
  DocSignatureBlock,
  DocTableBlock,
} from './docBuilder';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function textToHtmlLines(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '—';
  return escapeHtml(s).replace(/\n/g, '<br/>');
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

function rgbToSoftTint([r, g, b]: [number, number, number]): string {
  const mix = (n: number) => Math.round(255 - (255 - n) * 0.08);
  return rgbToHex([mix(r), mix(g), mix(b)]);
}

function formatNum(val: unknown, decimals = 1): string {
  if (val === null || val === undefined || val === '') return '—';
  const n = Number(val);
  if (Number.isNaN(n)) return '—';
  return Number.isInteger(n) && decimals === 0
    ? n.toLocaleString('es-CL')
    : n.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: decimals });
}

function renderBannerWord(block: DocBannerBlock): string {
  const accentHex = rgbToHex(block.accentRgb);
  return `
    <div style="margin-top:16pt;margin-bottom:6pt;border-bottom:1.5pt solid ${accentHex};padding-bottom:3pt;page-break-after:avoid;">
      <table style="width:100%;border-collapse:collapse;border:none;">
        <tr>
          <td style="padding:0;border:none;font-size:10.5pt;font-weight:bold;color:#0f172a;letter-spacing:0.2pt;">
            ${escapeHtml(block.title)}
          </td>
          <td style="padding:0;border:none;text-align:right;font-size:8.5pt;font-weight:bold;color:${accentHex};white-space:nowrap;">
            ${escapeHtml(block.countText)}
          </td>
        </tr>
      </table>
    </div>
  `;
}

function renderKpiWord(block: DocKpiBlock): string {
  const accentHex = rgbToHex(block.accentRgb || [6, 78, 59]);
  const colPct = (100 / Math.max(1, block.items.length)).toFixed(2);
  const cells = block.items
    .map(
      (item) => `
      <td style="width:${colPct}%;padding:6pt 8pt;border:1pt solid #cbd5e1;background:#f8fafc;vertical-align:top;">
        <div style="font-size:7pt;font-weight:bold;text-transform:uppercase;color:#64748b;letter-spacing:0.3pt;">
          ${escapeHtml(item.label)}
        </div>
        <div style="font-size:11pt;font-weight:bold;color:#0f172a;margin-top:2pt;">
          ${escapeHtml(item.value)}
        </div>
        ${
          item.sublabel
            ? `<div style="font-size:7.5pt;color:${accentHex};margin-top:1pt;">${escapeHtml(item.sublabel)}</div>`
            : ''
        }
      </td>`
    )
    .join('');

  return `
    <table style="width:100%;border-collapse:collapse;margin-top:8pt;margin-bottom:8pt;table-layout:fixed;">
      <tr>${cells}</tr>
    </table>
  `;
}

function renderTableWord(block: DocTableBlock): string {
  const accentHex = rgbToHex(block.accentRgb);
  const tintHex = rgbToSoftTint(block.accentRgb);
  const totalWidthMm =
    block.colWidthsMm && block.colWidthsMm.length === block.head.length
      ? block.colWidthsMm.reduce((s, w) => s + w, 0)
      : 0;

  const headCells = block.head
    .map((h, idx) => {
      const widthAttr =
        totalWidthMm > 0 && block.colWidthsMm?.[idx]
          ? `width:${((block.colWidthsMm[idx] / totalWidthMm) * 100).toFixed(1)}%;`
          : '';
      const align = block.colAligns?.[idx] || 'left';
      return `
        <th style="${widthAttr}padding:5pt 5pt;background:${tintHex};color:#0f172a;font-size:7.8pt;font-weight:bold;text-align:${align};border-top:1pt solid #cbd5e1;border-bottom:1.5pt solid ${accentHex};border-left:0.5pt solid #e2e8f0;border-right:0.5pt solid #e2e8f0;vertical-align:middle;">
          ${textToHtmlLines(h)}
        </th>`;
    })
    .join('');

  const bodyRows =
    block.body.length > 0
      ? block.body
          .map((row, rIdx) => {
            const bg = rIdx % 2 === 1 ? '#f8fafc' : '#ffffff';
            const tds = row
              .map((cell, cIdx) => {
                const align = block.colAligns?.[cIdx] || 'left';
                return `
                  <td style="padding:4.5pt 5pt;background:${bg};color:#1e293b;font-size:7.6pt;text-align:${align};border:0.5pt solid #cbd5e1;vertical-align:top;line-height:1.3;">
                    ${textToHtmlLines(cell)}
                  </td>`;
              })
              .join('');
            return `<tr style="page-break-inside:avoid;">${tds}</tr>`;
          })
          .join('')
      : `<tr>
          <td colspan="${block.head.length}" style="padding:10pt;text-align:center;font-style:italic;color:#64748b;font-size:8pt;border:0.5pt solid #cbd5e1;">
            ${escapeHtml(block.emptyText)}
          </td>
        </tr>`;

  return `
    <table style="width:100%;border-collapse:collapse;margin-top:4pt;margin-bottom:10pt;table-layout:fixed;">
      <thead>
        <tr>${headCells}</tr>
      </thead>
      <tbody>
        ${bodyRows}
      </tbody>
    </table>
  `;
}

function renderCalloutWord(block: DocCalloutBlock): string {
  const palette =
    block.tone === 'info'
      ? { bg: '#f0f9ff', border: '#bae6fd', title: '#0c4a6e' }
      : block.tone === 'warning'
      ? { bg: '#fefce8', border: '#fde047', title: '#713f12' }
      : { bg: '#f8fafc', border: '#cbd5e1', title: '#0f172a' };

  const linesHtml = block.lines
    .map(
      (ln) => `
      <div style="font-size:8pt;color:#1e293b;margin-top:2.5pt;line-height:1.35;">
        ${ln.label ? `<strong>${escapeHtml(ln.label)}:</strong> ` : ''}${textToHtmlLines(ln.text)}
      </div>`
    )
    .join('');

  return `
    <div style="margin-top:8pt;margin-bottom:8pt;padding:7pt 9pt;background:${palette.bg};border:1pt solid ${palette.border};page-break-inside:avoid;">
      <div style="font-size:8.5pt;font-weight:bold;color:${palette.title};text-transform:uppercase;letter-spacing:0.2pt;">
        ${escapeHtml(block.title)}
      </div>
      ${linesHtml}
    </div>
  `;
}

function renderPhotoGalleryWord(block: DocPhotoGalleryBlock): string {
  const accentHex = rgbToHex(block.accentRgb);
  const rows: string[] = [];
  for (let i = 0; i < block.items.length; i += 2) {
    const left = block.items[i];
    const right = block.items[i + 1];
    const renderCard = (item?: DocPhotoGalleryBlock['items'][number]) => {
      if (!item) return `<td style="width:50%;border:none;"></td>`;
      return `
        <td style="width:50%;padding:5pt;border:0.75pt solid #cbd5e1;background:#f8fafc;vertical-align:top;">
          <table style="width:100%;border-collapse:collapse;border:none;">
            <tr>
              <td style="width:110pt;padding:0 6pt 0 0;border:none;vertical-align:top;">
                <img src="${item.dataUrl}" width="135" style="width:104pt;height:auto;max-height:92pt;border:0.5pt solid #cbd5e1;" />
              </td>
              <td style="padding:0;border:none;vertical-align:top;">
                <div style="font-size:7.5pt;font-weight:bold;color:${accentHex};">${escapeHtml(item.fecha)}</div>
                <div style="font-size:8.5pt;font-weight:bold;color:#0f172a;margin-top:2pt;">${escapeHtml(item.titulo)}</div>
                <div style="font-size:7.5pt;color:#475569;margin-top:3pt;line-height:1.3;">${textToHtmlLines(item.detalle)}</div>
              </td>
            </tr>
          </table>
        </td>`;
    };

    rows.push(`<tr style="page-break-inside:avoid;">${renderCard(left)}${renderCard(right)}</tr>`);
  }

  return `
    ${renderBannerWord({
      kind: 'banner',
      title: block.title,
      countText: `${block.items.length} fotos adjuntas`,
      accentRgb: block.accentRgb,
    })}
    <table style="width:100%;border-collapse:separate;border-spacing:6pt;margin-top:2pt;margin-bottom:10pt;">
      <tbody>${rows.join('')}</tbody>
    </table>
  `;
}

function renderSignaturesWord(block: DocSignatureBlock): string {
  const pct = (100 / Math.max(1, block.items.length)).toFixed(2);
  const cols = block.items
    .map(
      (s) => `
      <td style="width:${pct}%;padding:26pt 10pt 4pt 10pt;text-align:center;border:none;vertical-align:bottom;">
        <div style="border-top:1pt solid #475569;padding-top:4pt;font-size:8pt;font-weight:bold;color:#0f172a;">
          ${escapeHtml(s.role)}
        </div>
        <div style="font-size:7.5pt;color:#475569;margin-top:1.5pt;">
          ${escapeHtml(s.name)}
        </div>
      </td>`
    )
    .join('');

  return `
    <table style="width:100%;border-collapse:collapse;margin-top:18pt;page-break-inside:avoid;">
      <tr>${cols}</tr>
    </table>
  `;
}

export function exportReportToWord(model: DocReportModel, fileNameBase: string): void {
  const accentHex = rgbToHex(model.accentRgb || [6, 78, 59]);
  const exp = model.explotacion;
  const predio = exp?.nombreFundo || 'Predio Agrícola';
  const rut = exp?.rut || 'Sin RUT';
  const ubicacion =
    [exp?.direccion, exp?.comuna, exp?.region].filter(Boolean).join(', ') || '—';
  const superficie = `${formatNum(exp?.superficieKiwisHa ?? 0, 1)} ha Kiwis / ${formatNum(
    exp?.superficieTotalHa ?? 0,
    1
  )} ha Totales`;
  const repLegal = exp?.representanteLegal || '—';
  const agronomo = exp?.asesorAgronomo
    ? `${exp.asesorAgronomo}${
        exp.registroColegioAgronomos ? ` (Reg. ${exp.registroColegioAgronomos})` : ''
      }`
    : '—';
  const certs = exp?.certificaciones?.length ? exp.certificaciones.join(', ') : '—';

  const nowStr = `${new Date().toLocaleDateString('es-CL')} ${new Date().toLocaleTimeString(
    'es-CL',
    { hour: '2-digit', minute: '2-digit' }
  )}`;

  const fichaHtml =
    model.customHeaderRows && model.customHeaderRows.length > 0
      ? (() => {
          const rows: string[] = [];
          for (let i = 0; i < model.customHeaderRows.length; i += 2) {
            const a = model.customHeaderRows[i];
            const b = model.customHeaderRows[i + 1];
            rows.push(`
              <tr>
                <td style="width:50%;padding:4.5pt 7pt;border:0.5pt solid #cbd5e1;font-size:8pt;background:#f8fafc;">
                  <strong style="color:#475569;text-transform:uppercase;font-size:7pt;">${escapeHtml(a.label)}:</strong><br/>
                  <span style="color:#0f172a;">${textToHtmlLines(a.value)}</span>
                </td>
                <td style="width:50%;padding:4.5pt 7pt;border:0.5pt solid #cbd5e1;font-size:8pt;background:#f8fafc;">
                  ${
                    b
                      ? `<strong style="color:#475569;text-transform:uppercase;font-size:7pt;">${escapeHtml(
                          b.label
                        )}:</strong><br/><span style="color:#0f172a;">${textToHtmlLines(b.value)}</span>`
                      : ''
                  }
                </td>
              </tr>`);
          }
          return `<table style="width:100%;border-collapse:collapse;margin-top:8pt;margin-bottom:8pt;">${rows.join(
            ''
          )}</table>`;
        })()
      : `
        <table style="width:100%;border-collapse:collapse;margin-top:8pt;margin-bottom:8pt;table-layout:fixed;">
          <tr>
            <td style="width:34%;padding:4.5pt 7pt;border:0.5pt solid #cbd5e1;background:#f8fafc;font-size:7.8pt;">
              <strong style="color:#64748b;font-size:6.8pt;text-transform:uppercase;">Predio / Explotación</strong><br/>
              <strong style="color:#0f172a;">${escapeHtml(predio)}</strong> · RUT ${escapeHtml(rut)}
            </td>
            <td style="width:36%;padding:4.5pt 7pt;border:0.5pt solid #cbd5e1;background:#f8fafc;font-size:7.8pt;">
              <strong style="color:#64748b;font-size:6.8pt;text-transform:uppercase;">Ubicación Predial</strong><br/>
              ${escapeHtml(ubicacion)}
            </td>
            <td style="width:30%;padding:4.5pt 7pt;border:0.5pt solid #cbd5e1;background:#f8fafc;font-size:7.8pt;">
              <strong style="color:#64748b;font-size:6.8pt;text-transform:uppercase;">Superficie Productiva</strong><br/>
              <strong>${escapeHtml(superficie)}</strong>
            </td>
          </tr>
          <tr>
            <td style="padding:4.5pt 7pt;border:0.5pt solid #cbd5e1;background:#f8fafc;font-size:7.8pt;">
              <strong style="color:#64748b;font-size:6.8pt;text-transform:uppercase;">Representante Legal</strong><br/>
              ${escapeHtml(repLegal)}
            </td>
            <td style="padding:4.5pt 7pt;border:0.5pt solid #cbd5e1;background:#f8fafc;font-size:7.8pt;">
              <strong style="color:#64748b;font-size:6.8pt;text-transform:uppercase;">Asesor Agrónomo</strong><br/>
              ${escapeHtml(agronomo)}
            </td>
            <td style="padding:4.5pt 7pt;border:0.5pt solid #cbd5e1;background:#f8fafc;font-size:7.8pt;">
              <strong style="color:#64748b;font-size:6.8pt;text-transform:uppercase;">Certificaciones</strong><br/>
              ${escapeHtml(certs)}
            </td>
          </tr>
        </table>`;

  const blocksHtml = model.blocks
    .map((block) => {
      switch (block.kind) {
        case 'banner':
          return renderBannerWord(block);
        case 'kpi':
          return renderKpiWord(block);
        case 'table':
          return renderTableWord(block);
        case 'callout':
          return renderCalloutWord(block);
        case 'photos':
          return renderPhotoGalleryWord(block);
        case 'signatures':
          return renderSignaturesWord(block);
      }
    })
    .join('\n');

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(model.title)}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    @page WordSection1 {
      size: 8.5in 11.0in;
      margin: 0.55in 0.55in 0.6in 0.55in;
      mso-header-margin: 0.3in;
      mso-footer-margin: 0.3in;
      mso-footer: f1;
      mso-paper-source: 0;
    }
    div.WordSection1 {
      page: WordSection1;
    }
    body {
      font-family: Calibri, 'Segoe UI', Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 0;
    }
    thead {
      display: table-header-group;
    }
    tr {
      page-break-inside: avoid;
    }
    p.MsoFooter, li.MsoFooter, div.MsoFooter {
      margin: 0;
      font-size: 7.5pt;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="WordSection1">
    <div style="border-top:3pt solid ${accentHex};padding-top:8pt;">
      <table style="width:100%;border-collapse:collapse;border:none;">
        <tr>
          <td style="width:68%;padding:0 10pt 0 0;border:none;vertical-align:top;">
            <div style="font-size:7.5pt;font-weight:bold;text-transform:uppercase;letter-spacing:0.6pt;color:${accentHex};">
              ${escapeHtml(
                model.kicker || 'Cuaderno Digital de Campo · Trazabilidad Oficial SAG / GlobalGAP'
              )}
            </div>
            <div style="font-size:15pt;font-weight:bold;color:#0f172a;margin-top:2pt;line-height:1.15;">
              ${escapeHtml(model.title)}
            </div>
            <div style="font-size:8.5pt;color:#475569;margin-top:3pt;line-height:1.3;">
              ${escapeHtml(model.subtitle)}
            </div>
          </td>
          <td style="width:32%;padding:6pt 8pt;border:0.75pt solid #cbd5e1;background:#f8fafc;vertical-align:top;">
            <div style="font-size:7pt;font-weight:bold;text-transform:uppercase;color:#64748b;">
              Documento Oficial
            </div>
            <div style="font-size:8pt;color:#0f172a;margin-top:2pt;">
              <strong>Emitido:</strong> ${escapeHtml(nowStr)}
            </div>
            <div style="font-size:8pt;color:#0f172a;margin-top:1.5pt;">
              <strong>Formato:</strong> Carta (21,6 × 27,9 cm)
            </div>
            ${
              model.extraMeta
                ? `<div style="font-size:8pt;font-weight:bold;color:${accentHex};margin-top:2pt;">${escapeHtml(
                    model.extraMeta
                  )}</div>`
                : ''
            }
          </td>
        </tr>
      </table>
    </div>

    ${fichaHtml}
    ${blocksHtml}

    <div style="mso-element:footer;" id="f1">
      <table style="width:100%;border-collapse:collapse;border-top:0.5pt solid #cbd5e1;padding-top:4pt;">
        <tr>
          <td style="padding-top:4pt;border:none;font-size:7.5pt;color:#64748b;">
            ${escapeHtml(model.footerLabel)} · Tamaño Carta (Directo a Imprimir)
          </td>
          <td style="padding-top:4pt;border:none;text-align:right;font-size:7.5pt;color:#64748b;">
            Página <span style="mso-field-code:' PAGE '"></span> de <span style="mso-field-code:' NUMPAGES '"></span>
          </td>
        </tr>
      </table>
    </div>
  </div>
</body>
</html>
`.trim();

  const blob = new Blob(['\uFEFF', html], {
    type: 'application/msword;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileNameBase.replace(/\.(pdf|docx?|rtf)$/i, '')}_carta.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
