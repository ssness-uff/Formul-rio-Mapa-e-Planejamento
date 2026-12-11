export interface PrintableHtmlOptions {
  title: string;
  bodyHtml: string;
  orientation?: 'landscape' | 'portrait';
}

/**
 * Sanitiza HTML estático para impressão/exportação removendo eventuais blocos <script>.
 */
export function stripScriptsFromHtml(html: string): string {
  return String(html || '').replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
}

/**
 * Gera documento HTML A4 autônomo com tipografia institucional, quebras de página explícitas
 * ([data-print-break="page"]) e preservação de cabeçalhos de tabela em múltiplas páginas.
 */
export function buildPrintableHtmlDocument({
  title,
  bodyHtml,
  orientation = 'landscape'
}: PrintableHtmlOptions): string {
  const safeBody = stripScriptsFromHtml(bodyHtml);
  const safeTitle = String(title || 'SSN UFF · Impressão A4')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    @page {
      size: A4 ${orientation};
      margin: 10mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      color: #0F2E12;
      font-family: 'Plus Jakarta Sans', 'Segoe UI', system-ui, Arial, sans-serif;
      font-size: 11px;
      line-height: 1.45;
      font-variant-numeric: tabular-nums;
    }
    body {
      padding: 12px 16px;
    }
    h1, h2, h3, h4 {
      font-family: 'Source Serif 4', Georgia, serif;
      color: #0F2E12;
      margin: 8px 0 4px;
    }
    p {
      margin: 0 0 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      page-break-inside: auto;
    }
    thead {
      display: table-header-group;
    }
    tfoot {
      display: table-footer-group;
    }
    tr {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    th {
      background: #245A1F !important;
      color: #FFFFFF !important;
      text-align: left;
      padding: 6px;
      border: 1px solid #B6C7AF;
      font-size: 10px;
      font-weight: 700;
    }
    td {
      padding: 5px 6px;
      border: 1px solid #D5E0D0;
      vertical-align: top;
    }
    .total-row td,
    .total-row-gold td {
      background: linear-gradient(90deg, #F5DC8A, #FBECC0) !important;
      color: #0F2E12 !important;
      font-weight: 700;
      border-top: 2px solid #D4A017 !important;
      border-bottom: 2px solid #D4A017 !important;
    }
    [data-print-break="page"] {
      page-break-before: always !important;
      break-before: page !important;
      margin-top: 12px;
    }
    .grid {
      display: grid;
      gap: 10px;
    }
    .grid-cols-2 {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .grid-cols-3 {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .font-mono {
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .tabular-nums {
      font-variant-numeric: tabular-nums;
    }
    .space-y-1 > * + * { margin-top: 4px; }
    .space-y-1\\.5 > * + * { margin-top: 6px; }
    .space-y-2 > * + * { margin-top: 8px; }
    .space-y-3 > * + * { margin-top: 12px; }
    .space-y-4 > * + * { margin-top: 16px; }
    .space-y-5 > * + * { margin-top: 20px; }
    .flex { display: flex; }
    .justify-between { justify-content: space-between; }
    .items-end { align-items: flex-end; }
    .items-center { align-items: center; }
    .gap-2 { gap: 8px; }
    .gap-3 { gap: 12px; }
    .gap-4 { gap: 16px; }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .font-bold { font-weight: 700; }
    .font-semibold { font-weight: 600; }
    .uppercase { text-transform: uppercase; }
    .rounded, .rounded-lg { border-radius: 6px; }
    .border { border: 1px solid #D5E0D0; }
    .border-b-2 { border-bottom: 2px solid #245A1F; }
    .border-t { border-top: 1px solid #D5E0D0; }
    .p-2 { padding: 8px; }
    .p-2\\.5 { padding: 10px; }
    .p-3 { padding: 12px; }
    .p-4 { padding: 16px; }
    .pb-3 { padding-bottom: 12px; }
    .pt-2 { padding-top: 8px; }
    .mb-4 { margin-bottom: 16px; }
    .mt-5 { margin-top: 20px; }
    .bg-\\[\\#1D4ED8\\] th,
    tr.bg-\\[\\#1D4ED8\\] th {
      background: #1D4ED8 !important;
      color: #FFFFFF !important;
      border-color: #93C5FD !important;
    }
    .no-print {
      display: none !important;
    }
  </style>
</head>
<body>
  ${safeBody}
</body>
</html>`;
}

export interface ExecutePrintOptions {
  orientation?: 'landscape' | 'portrait';
  onPrinted?: () => void;
  onError?: (errMsg: string) => void;
}

/**
 * Executa impressão robusta em iframe A4 dedicado para contornar restrições de
 * modais overflow/flex e iframes sandboxed onde window.print() direto falha ou corta páginas.
 */
export function executeElementPrint(
  elementId: string,
  title: string,
  options: ExecutePrintOptions = {}
): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const el = document.getElementById(elementId);
  if (!el) {
    options.onError?.('Conteúdo de impressão não encontrado na tela.');
    return false;
  }

  const html = buildPrintableHtmlDocument({
    title,
    bodyHtml: el.innerHTML,
    orientation: options.orientation || 'landscape'
  });

  // Remove eventual frame residual anterior
  const prevFrame = document.getElementById('ssn-print-frame');
  if (prevFrame && prevFrame.parentNode) {
    prevFrame.parentNode.removeChild(prevFrame);
  }

  // Registro determinístico de despacho (Zero PII) para telemetria local / verificação E2E
  try {
    (window as unknown as { __ssnLastPrint?: Record<string, string> }).__ssnLastPrint = {
      elementId,
      title,
      orientation: options.orientation || 'landscape',
      timestamp: new Date().toISOString()
    };
    window.dispatchEvent(
      new CustomEvent('ssn:print-dispatched', {
        detail: { elementId, title, orientation: options.orientation || 'landscape' }
      })
    );
  } catch {
    // ignore environment restrictions
  }

  try {
    const iframe = document.createElement('iframe');
    iframe.id = 'ssn-print-frame';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.title = title;
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    const frameWin = iframe.contentWindow;

    if (!frameDoc || !frameWin) {
      iframe.parentNode?.removeChild(iframe);
      window.print();
      options.onPrinted?.();
      return true;
    }

    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    let printed = false;
    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    const triggerPrint = () => {
      if (printed) return;
      printed = true;
      try {
        frameWin.addEventListener('afterprint', cleanup, { once: true });
        frameWin.focus();
        frameWin.print();
        options.onPrinted?.();
      } catch {
        try {
          window.print();
          options.onPrinted?.();
        } catch {
          options.onError?.('Não foi possível abrir o diálogo de impressão neste ambiente.');
        }
      } finally {
        window.setTimeout(cleanup, 4500);
      }
    };

    if (frameDoc.readyState === 'complete') {
      window.setTimeout(triggerPrint, 60);
    } else {
      iframe.onload = () => window.setTimeout(triggerPrint, 60);
      window.setTimeout(triggerPrint, 350);
    }
    return true;
  } catch {
    try {
      window.print();
      options.onPrinted?.();
      return true;
    } catch {
      options.onError?.('Erro ao preparar impressão A4.');
      return false;
    }
  }
}
