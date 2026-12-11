import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

interface SortableThProps {
  label: string;
  colKey: string;
  sortCol: string;
  sortDir: 'asc' | 'desc';
  onSort: (colKey: string) => void;
  align?: 'left' | 'right' | 'center';
  className?: string;
}

export const SortableTh: React.FC<SortableThProps> = ({
  label,
  colKey,
  sortCol,
  sortDir,
  onSort,
  align = 'left',
  className = ''
}) => {
  const isActive = sortCol === colKey;
  const alignCls =
    align === 'right' ? 'justify-end text-right' : align === 'center' ? 'justify-center text-center' : 'justify-start text-left';

  return (
    <th
      className={`py-2 px-3 ${align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'} ${className}`}
      aria-sort={isActive ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => onSort(colKey)}
        className={`inline-flex items-center gap-1 font-semibold w-full ${alignCls} cursor-pointer select-none hover:opacity-90 transition-opacity`}
        title={`Ordenar por ${label} (${isActive && sortDir === 'asc' ? 'Z–A' : 'A–Z'})`}
      >
        <span>{label}</span>
        {isActive ? (
          sortDir === 'asc' ? (
            <ArrowUp className="w-3 h-3 text-[#FBEFC9] shrink-0" />
          ) : (
            <ArrowDown className="w-3 h-3 text-[#FBEFC9] shrink-0" />
          )
        ) : (
          <ArrowUpDown className="w-3 h-3 opacity-55 shrink-0" />
        )}
      </button>
    </th>
  );
};
