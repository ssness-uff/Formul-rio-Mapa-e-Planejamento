import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  LockOpen,
  RefreshCw,
  Send
} from 'lucide-react';
import { patchExternalFormHtml } from '../domain/formHtmlPatcher';
import type { CriterioFilaItem, FilaOptativaItem, FormFeederPayload } from '../domain/types';

interface ExternalFormFeederViewProps {
  semestreAlvo: string;
  inactiveDocentes?: string[];
  filaOptativas?: FilaOptativaItem[];
  criteriosFila?: CriterioFilaItem[];
  onFeedSubmission: (payload: FormFeederPayload) => { ok: boolean; errors: string[] };
  onNavigateToMapa: () => void;
}

const DEMO_BRIDGE_SCRIPT = `
<script>
window.addEventListener('message', function(ev) {
  if (!ev || !ev.data || ev.data.type !== 'ssn-prefill-demo') return;
  try {
    var d = ev.data;
    document.getElementById('email').value = d.email || 'docente.simulado@id.uff.br';
    var selNome = document.getElementById('nome');
    if (selNome) {
      selNome.value = d.nome || 'ADRIANA RAMOS';
      selNome.dispatchEvent(new Event('change'));
    }
    var selNivel = document.getElementById('nivel');
    if (selNivel) selNivel.value = 'Associado II';
    var selCargo = document.getElementById('cargo');
    if (selCargo) {
      selCargo.value = 'Não exercendo cargo';
      selCargo.dispatchEvent(new Event('change'));
    }
    var selLicProx = document.getElementById('licencaProxSem');
    if (selLicProx) {
      selLicProx.value = 'Não';
      selLicProx.dispatchEvent(new Event('change'));
    }
    // Select 4 mandatory disciplines with turno
    var checks = document.querySelectorAll('#discList input[type="checkbox"]');
    for (var i = 0; i < Math.min(4, checks.length); i++) {
      if (!checks[i].checked) {
        checks[i].checked = true;
        checks[i].dispatchEvent(new Event('change'));
      }
    }
    setTimeout(function() {
      var rows = document.querySelectorAll('#discList .disc-row');
      for (var j = 0; j < Math.min(4, rows.length); j++) {
        var btn = rows[j].querySelector('.seg button');
        if (btn) btn.click();
      }
      var discDiaBtn = document.querySelector('#discDias button[data-val="Seg"]');
      if (discDiaBtn) discDiaBtn.click();
      var discDiaBtn2 = document.querySelector('#discDias button[data-val="Qua"]');
      if (discDiaBtn2) discDiaBtn2.click();
      var optFirst = document.querySelector('#optNucleo button');
      if (optFirst) optFirst.click();
      var optDia = document.querySelector('#optDias button[data-val="Qua"]');
      if (optDia) optDia.click();
      var oriQtd = document.querySelector('#oriQtd button:nth-child(3)');
      if (oriQtd) oriQtd.click();
      var oriAt = document.querySelector('#oriAtual button:nth-child(3)');
      if (oriAt) oriAt.click();
      var oriPos = document.querySelector('#oriPosAtual button:nth-child(2)');
      if (oriPos) oriPos.click();
      var lic = document.querySelector('#licencaPills button:nth-child(3)');
      if (lic) lic.click();
      var sug = document.getElementById('sugestoesTxt');
      if (sug) sug.value = 'Preenchimento de teste integrado para validação do fluxo SSN/UFF.';
      var rev = document.getElementById('btnReview');
      if (rev) rev.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 140);
  } catch (e) {}
});
</script>`;

export const ExternalFormFeederView: React.FC<ExternalFormFeederViewProps> = ({
  semestreAlvo,
  inactiveDocentes = [],
  filaOptativas = [],
  criteriosFila = [],
  onFeedSubmission,
  onNavigateToMapa
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [formHtml, setFormHtml] = useState<string>('');
  const [forceOpen, setForceOpen] = useState<boolean>(true);
  const [lastFedInfo, setLastFedInfo] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const inactiveKey = inactiveDocentes.join('|');
  const filaKey = filaOptativas.map(f => `${f.posicao || ''}:${f.docente}`).join('|');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch('/assets/aistudio/Paste_November_24__2026_-_3_36PM_792c73b2')
      .then(res => res.text())
      .then(raw => {
        if (cancelled) return;
        let patched = patchExternalFormHtml(raw, {
          forceOpen,
          semestreAlvo,
          inactiveDocentes,
          filaOptativas,
          criteriosFila
        });
        const lastBodyIdx = patched.lastIndexOf('</body>');
        if (lastBodyIdx >= 0) {
          patched =
            patched.slice(0, lastBodyIdx) +
            DEMO_BRIDGE_SCRIPT +
            '\n' +
            patched.slice(lastBodyIdx);
        } else {
          patched = patched + DEMO_BRIDGE_SCRIPT;
        }
        setFormHtml(patched);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [forceOpen, semestreAlvo, inactiveKey, filaKey]);

  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      if (!ev || ev.source !== iframeRef.current?.contentWindow) return;
      if (ev.data && ev.data.type === 'ssn-download-form-manual') {
        const a = document.createElement('a');
        a.href = '/Manual_de_Instrucoes_Formulario_SSN.pdf';
        a.download = 'Manual_de_Instrucoes_Formulario_SSN.pdf';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }
      if (!ev.data || ev.data.type !== 'ssn-form-submit') return;
      const raw = ev.data.payload as FormFeederPayload;
      if (!raw || typeof raw !== 'object') return;
      const res = onFeedSubmission({
        ...raw,
        semestre: raw.semestre || semestreAlvo
      });
      if (res.ok) {
        const nomeExibido =
          raw.identificacao?.nome === 'Substituto' || raw.identificacao?.nome === 'Novo docente'
            ? raw.identificacao?.substNome || raw.identificacao?.nome
            : raw.identificacao?.nome;
        setLastFedInfo(
          `Recebido de ${nomeExibido || 'Docente'} para ${raw.semestre || semestreAlvo} · PII descartada e demandas sincronizadas!`
        );
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onFeedSubmission, semestreAlvo]);

  const handlePrefillIframe = () => {
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: 'ssn-prefill-demo',
        email: 'docente.simulado@id.uff.br',
        nome: 'ADRIANA RAMOS'
      },
      '*'
    );
  };

  const handleQuickSimulateFeed = () => {
    const sample: FormFeederPayload = {
      semestre: semestreAlvo,
      identificacao: {
        email: 'docente.simulado@id.uff.br',
        nome: 'ADRIANA RAMOS',
        nivel: 'Associado II',
        cargo: 'Não exercendo cargo',
        licencaProxSem: 'Não'
      },
      disciplinasDispensado: false,
      disciplinasGraduacao: [
        {
          codigo: 'SSN00291',
          nome: 'FUNDAMENTOS HISTÓRICOS E TEÓRICO-METODOLÓGICOS DO SERVIÇO SOCIAL I-A',
          turno: 'Vespertino',
          diasPreferenciais: ['Seg', 'Qua'],
          criterioComissao: false
        },
        {
          codigo: 'SSN00292',
          nome: 'FUNDAMENTOS HISTÓRICOS E TEÓRICO-METODOLÓGICOS DO SERVIÇO SOCIAL II-A',
          turno: 'Noturno',
          diasPreferenciais: ['Seg', 'Qua'],
          criterioComissao: false
        },
        {
          codigo: 'SSN00295',
          nome: 'FUNDAMENTOS ONTOLÓGICOS DA ÉTICA E ÉTICA PROFISSIONAL',
          turno: 'Ambas',
          criterioComissao: true
        },
        {
          codigo: 'SSN00317',
          nome: 'SUPERVISÃO ACADÊMICA DE ESTÁGIO I-A',
          turno: 'Noturno',
          diasPreferenciais: ['Seg', 'Qua'],
          criterioComissao: false
        }
      ],
      optativas: {
        nucleo: 'Serviço Social, geração e classes sociais.',
        disciplina: 'Seminário Temático em Estado e Direitos Sociais',
        turno: 'Vespertino',
        diasSemana: ['Qua'],
        confirmado: true
      },
      orientacao: {
        possibilidades: '2',
        orientandosAtual: '3',
        temasInteresse: ['Serviço Social e Educação', 'Políticas Públicas'],
        orientandosPosAtual: '1'
      },
      pesquisa: [
        {
          tipoPesquisa: 'Grupo',
          nucleo: 'Observatório do Trabalho e Política Social',
          pesquisadores: 'ADRIANA RAMOS',
          docentesExternos: '',
          linhas: 'Trabalho, direitos e proteção social',
          possuiBolsistas: 'Sim',
          tipoBolsa: 'PIBIC',
          qtdBolsistas: '2',
          nomesBolsistas: 'Ana Clara Silva; Lucas Mendes',
          possuiNaoBolsistas: 'Sim',
          qtdNaoBolsistas: '3'
        }
      ],
      extensao: [],
      licenca: {
        resposta: 'Capacitação',
        ano: (() => {
          const [semY, semT] = semestreAlvo.split('.').map(Number);
          return String(semT === 1 ? semY + 1 : semY + 2);
        })()
      },
      sugestoes: 'Envio simulado pelo alimentador externo para teste de propagação.'
    };
    const res = onFeedSubmission(sample);
    if (res.ok) {
      setLastFedInfo(
        `Alimentação direta concluída (ADRIANA RAMOS · ${semestreAlvo}). Verifique Mapa de Produção, Afastamentos e Fila de Optativas.`
      );
    }
  };

  return (
    <div className="space-y-4">
      <section className="panel" aria-label="Simulador do formulário docente externo">
        <div className="panel-head">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-base font-semibold m-0">
              Formulário Docente Externo (Alimentador Isolado)
            </h2>
            <p className="text-xs m-0" style={{ color: 'var(--ink-2)' }}>
              Este formulário permanece externo para os docentes em rota isolada e alimenta o Mapa de Produção e o Planejamento ({semestreAlvo}) sem exibir dados de colegas, SIAPE, e-mail ou CRESS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setForceOpen(v => !v)}
              className="btn"
              style={
                forceOpen
                  ? {
                      backgroundColor: 'var(--brand-soft)',
                      borderColor: 'var(--brand)',
                      color: 'var(--brand-text)'
                    }
                  : undefined
              }
            >
              <LockOpen className="w-3.5 h-3.5" />
              {forceOpen ? 'Janela de teste: Aberta' : 'Janela real do calendário'}
            </button>

            <button
              type="button"
              onClick={handlePrefillIframe}
              className="btn"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Preencher exemplo no formulário
            </button>

            <button
              type="button"
              onClick={handleQuickSimulateFeed}
              className="btn btn-primary"
            >
              <Send className="w-3.5 h-3.5" />
              Simular envio imediato
            </button>
          </div>
        </div>
      </section>

      {lastFedInfo && (
        <div
          className="alert-item info flex flex-wrap items-center justify-between gap-2 text-xs"
          role="status"
        >
          <div className="flex items-center gap-2 font-medium" style={{ color: 'var(--brand-text)' }}>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{lastFedInfo}</span>
          </div>
          <button
            type="button"
            onClick={onNavigateToMapa}
            className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
            style={{ color: 'var(--brand-text)' }}
          >
            Conferir no Mapa de Produção
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="panel">
        {loading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--ink-2)' }}>
            <RefreshCw className="w-4 h-4 opacity-70" />
            Carregando formulário externo oficial SSN/UFF...
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            title="Formulário Externo de Planejamento Docente SSN/UFF"
            srcDoc={formHtml}
            className="w-full h-[760px] border-0 bg-[#F5F8F3]"
          />
        )}
      </div>
    </div>
  );
};
