import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, Check, X, Loader2, PlusCircle } from 'lucide-react';

export interface ComboboxOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
  badgeClassName?: string;
  searchKeywords?: string;
}

interface SearchableComboboxProps {
  id?: string;
  options: ComboboxOption[];
  value: string;
  onChange: (value: string, option?: ComboboxOption) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  isLoading?: boolean;
  disabled?: boolean;
  allowCustom?: boolean;
  customPromptPrefix?: string;
  icon?: React.ReactNode;
}

export function stripVnAccents(text: string): string {
  if (!text) return '';
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export const SearchableCombobox: React.FC<SearchableComboboxProps> = ({
  id,
  options,
  value,
  onChange,
  placeholder = 'Chọn...',
  searchPlaceholder = 'Gõ để tìm nhanh (hỗ trợ không dấu)...',
  emptyText = 'Không tìm thấy kết quả phù hợp.',
  isLoading = false,
  disabled = false,
  allowCustom = false,
  customPromptPrefix = 'Dùng tên tự nhập',
  icon,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value || opt.label === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return options;
    const tokens = stripVnAccents(trimmed).split(' ').filter(Boolean);
    return options.filter((opt) => {
      const hay = stripVnAccents(
        `${opt.label} ${opt.subtitle || ''} ${opt.searchKeywords || ''} ${opt.value}`
      );
      return tokens.every((tok) => hay.includes(tok));
    });
  }, [options, query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setHighlightIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query]);

  const handleSelect = (opt: ComboboxOption) => {
    onChange(opt.value, opt);
    setIsOpen(false);
    setQuery('');
  };

  const handleSelectCustom = () => {
    const customVal = query.trim();
    if (!customVal) return;
    onChange(customVal);
    setIsOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((prev) => Math.min(prev + 1, Math.max(0, filteredOptions.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredOptions[highlightIdx]) {
        handleSelect(filteredOptions[highlightIdx]);
      } else if (allowCustom && query.trim()) {
        handleSelectCustom();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  const displayLabel = selectedOption ? selectedOption.label : value || '';
  const hasExactMatch =
    query.trim().length > 0 &&
    options.some((o) => stripVnAccents(o.label) === stripVnAccents(query));

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-all ${
          disabled
            ? 'border-slate-800 bg-slate-900/50 text-slate-500 cursor-not-allowed'
            : isOpen
            ? 'border-blue-500 bg-slate-900 text-white ring-1 ring-blue-500/40'
            : 'border-slate-700 bg-slate-900 text-white hover:border-slate-600'
        }`}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {icon && <span className="shrink-0 text-slate-400">{icon}</span>}
          <span className={`truncate ${displayLabel ? 'text-white font-medium' : 'text-slate-500'}`}>
            {isLoading ? 'Đang tải danh sách...' : displayLabel || placeholder}
          </span>
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" />
          ) : (
            <>
              {value && !disabled && (
                <span
                  role="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.stopPropagation();
                    onChange('');
                  }}
                  className="p-0.5 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-200"
                  title="Xóa lựa chọn"
                >
                  <X className="h-3 w-3" />
                </span>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                  isOpen ? 'rotate-180 text-blue-400' : ''
                }`}
              />
            </>
          )}
        </span>
      </button>

      {isOpen && (
        <div
          className="absolute left-0 right-0 mt-1.5 z-50 rounded-xl border border-slate-700 bg-slate-950 shadow-2xl overflow-hidden"
          onKeyDown={handleKeyDown}
        >
          {/* Search Bar */}
          <div className="p-2 border-b border-slate-800 bg-slate-900/80">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {/* Options List */}
          <div ref={listRef} role="listbox" className="max-h-64 overflow-y-auto divide-y divide-slate-800/50">
            {isLoading ? (
              <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
                <span>Đang tải dữ liệu...</span>
              </div>
            ) : filteredOptions.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">{emptyText}</div>
            ) : (
              filteredOptions.slice(0, 120).map((opt, idx) => {
                const isSelected = opt.value === value || opt.label === value;
                const isHighlighted = idx === highlightIdx;
                return (
                  <button
                    key={`${opt.value}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => handleSelect(opt)}
                    className={`w-full px-3 py-2 text-left transition-colors flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'bg-blue-600/20 text-blue-200'
                        : isHighlighted
                        ? 'bg-slate-800/80 text-white'
                        : 'text-slate-200 hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold truncate">{opt.label}</span>
                        {opt.badge && (
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                              opt.badgeClassName || 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.subtitle && (
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">{opt.subtitle}</div>
                      )}
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 text-blue-400 shrink-0 mt-0.5" />}
                  </button>
                );
              })
            )}
            {filteredOptions.length > 120 && (
              <div className="px-3 py-1.5 text-center text-[10px] text-slate-500 bg-slate-900/60">
                Đang hiển thị 120/{filteredOptions.length} kết quả — gõ thêm từ khóa để lọc nhanh hơn
              </div>
            )}
          </div>

          {/* Custom Entry Fallback */}
          {allowCustom && query.trim() && !hasExactMatch && (
            <div className="p-2 border-t border-slate-800 bg-slate-900/90">
              <button
                type="button"
                onClick={handleSelectCustom}
                className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/30 text-indigo-200 text-xs font-semibold transition-colors"
              >
                <PlusCircle className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                <span className="truncate">
                  {customPromptPrefix}: &ldquo;{query.trim()}&rdquo;
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
