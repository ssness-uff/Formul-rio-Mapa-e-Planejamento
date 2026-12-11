import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Search,
  Sparkles,
  UserCheck,
  X
} from 'lucide-react';
import { searchCommandItems, type CommandCategory, type CommandItem } from '../domain/commandSearch';

interface CommandPaletteModalProps {
  open: boolean;
  items: CommandItem[];
  onClose: () => void;
  onExecute: (item: CommandItem) => void;
}

const CATEGORY_LABEL: Record<CommandCategory, string> = {
  acao: 'Ações Rápidas',
  navegacao: 'Módulos & Abas',
  docente: 'Docentes (Filtrar)',
  disciplina: 'Disciplinas (Filtrar)'
};

const CATEGORY_ICON: Record<CommandCategory, React.ReactNode> = {
  acao: <Sparkles className="w-3.5 h-3.5" />,
  navegacao: <Compass className="w-3.5 h-3.5" />,
  docente: <UserCheck className="w-3.5 h-3.5" />,
  disciplina: <BookOpen className="w-3.5 h-3.5" />
};

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  items,
  onClose,
  onExecute
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const results = useMemo(() => searchCommandItems(items, query, 20), [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(`[data-cmd-idx="${activeIndex}"]`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(i => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(i => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = results[activeIndex];
      if (chosen) {
        onExecute(chosen);
        onClose();
      }
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-[65] bg-black/55 flex items-start justify-center pt-[10vh] px-4 modal-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="Busca rápida e navegação"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden modal-panel-enter"
        style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)' }}
        onKeyDown={handleKeyDown}
      >
        <div
          className="px-4 py-3 border-b flex items-center gap-2.5"
          style={{ borderColor: 'var(--line-1)', backgroundColor: 'var(--paper-2)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-text)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Ir para aba, filtrar docente, disciplina (ex.: SSN00291) ou ação..."
            aria-label="Buscar módulo, docente, disciplina ou ação"
            className="flex-1 bg-transparent text-sm focus:outline-none"
            style={{ color: 'var(--ink-0)' }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca rápida (Esc)"
            className="p-1 rounded-lg border cursor-pointer text-[11px] font-mono"
            style={{ borderColor: 'var(--line-2)', color: 'var(--ink-3)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div ref={listRef} className="max-h-[54vh] overflow-y-auto p-2 space-y-1">
          {results.length === 0 ? (
            <div className="p-6 text-center text-xs" style={{ color: 'var(--ink-3)' }}>
              Nenhum módulo, docente ou disciplina encontrado para &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === activeIndex;
              const prevCategory = idx > 0 ? results[idx - 1].category : null;
              const showCatHeader = item.category !== prevCategory;
              return (
                <React.Fragment key={item.id}>
                  {showCatHeader && (
                    <div
                      className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em]"
                      style={{ color: 'var(--ink-3)' }}
                    >
                      {CATEGORY_LABEL[item.category]}
                    </div>
                  )}
                  <button
                    type="button"
                    data-cmd-idx={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onExecute(item);
                      onClose();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-colors duration-100"
                    style={{
                      backgroundColor: isSelected ? 'var(--brand-soft)' : 'transparent',
                      color: isSelected ? 'var(--brand-text)' : 'var(--ink-1)'
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: isSelected ? 'var(--brand)' : 'var(--paper-2)',
                          color: isSelected ? '#F3F8F1' : 'var(--brand-text)'
                        }}
                      >
                        {CATEGORY_ICON[item.category]}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold truncate">{item.title}</div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--ink-3)' }}>
                          {item.subtitle}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.shortcut && (
                        <kbd
                          className="px-1.5 py-0.5 rounded border text-[10px] font-mono"
                          style={{ borderColor: 'var(--line-2)', color: 'var(--ink-2)' }}
                        >
                          {item.shortcut}
                        </kbd>
                      )}
                      {isSelected && <ArrowRight className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div
          className="px-4 py-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{ borderColor: 'var(--line-1)', backgroundColor: 'var(--paper-2)', color: 'var(--ink-3)' }}
        >
          <div className="flex items-center gap-3">
            <span>
              <strong style={{ color: 'var(--ink-1)' }}>↑↓</strong> navegar
            </span>
            <span>
              <strong style={{ color: 'var(--ink-1)' }}>↵</strong> selecionar
            </span>
            <span>
              <strong style={{ color: 'var(--ink-1)' }}>Esc</strong> fechar
            </span>
          </div>
          <span className="tabular-nums">{results.length} resultado(s)</span>
        </div>
      </div>
    </div>
  );
};
