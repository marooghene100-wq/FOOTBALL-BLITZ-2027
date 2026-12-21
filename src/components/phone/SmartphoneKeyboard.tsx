import React, { useState } from 'react';
import { ArrowUp, ChevronDown, CornerDownLeft, Delete } from 'lucide-react';

export function isPhoneEditableElement(
  el: EventTarget | null
): el is HTMLInputElement | HTMLTextAreaElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    if (el.readOnly || el.disabled) return false;
    const nonTextTypes = new Set([
      'checkbox',
      'radio',
      'range',
      'button',
      'submit',
      'reset',
      'file',
      'color',
      'hidden',
      'date',
      'time',
    ]);
    return !nonTextTypes.has((el.type || 'text').toLowerCase());
  }
  return false;
}

function setNativeControlValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string,
  nextCursorPos?: number
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  if (typeof nextCursorPos === 'number' && typeof el.setSelectionRange === 'function') {
    try {
      el.setSelectionRange(nextCursorPos, nextCursorPos);
    } catch {
      // Ignore input types that do not support selection range
    }
  }
}

export function insertTextIntoEditable(
  el: HTMLInputElement | HTMLTextAreaElement,
  text: string
): string {
  const value = el.value ?? '';
  const start = typeof el.selectionStart === 'number' ? el.selectionStart : value.length;
  const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : value.length;
  const next = value.slice(0, start) + text + value.slice(end);
  setNativeControlValue(el, next, start + text.length);
  return next;
}

export function backspaceEditable(el: HTMLInputElement | HTMLTextAreaElement): string {
  const value = el.value ?? '';
  const start = typeof el.selectionStart === 'number' ? el.selectionStart : value.length;
  const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : value.length;
  if (start === 0 && end === 0) return value;
  const removeFrom = start === end ? Math.max(0, start - 1) : start;
  const next = value.slice(0, removeFrom) + value.slice(end);
  setNativeControlValue(el, next, removeFrom);
  return next;
}

export function triggerEnterOnEditable(el: HTMLInputElement | HTMLTextAreaElement): void {
  if (el instanceof HTMLTextAreaElement) {
    insertTextIntoEditable(el, '\n');
    return;
  }
  const downEvt = new KeyboardEvent('keydown', {
    key: 'Enter',
    code: 'Enter',
    bubbles: true,
    cancelable: true,
  });
  el.dispatchEvent(downEvt);
  const upEvt = new KeyboardEvent('keyup', {
    key: 'Enter',
    code: 'Enter',
    bubbles: true,
  });
  el.dispatchEvent(upEvt);
}

const LETTER_ROW_1 = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'] as const;
const LETTER_ROW_2 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'] as const;
const LETTER_ROW_3 = ['z', 'x', 'c', 'v', 'b', 'n', 'm'] as const;

const SYMBOL_ROW_1 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as const;
const SYMBOL_ROW_2 = ['@', '#', '€', '&', '-', '(', ')', "'", '"'] as const;
const SYMBOL_ROW_3 = ['!', '?', ':', ';', '/', '_', '+'] as const;

const QUICK_EMOJIS = ['⚽', '🔥', '🙌', '🏆', '💪', '😂', '👏'] as const;

interface SmartphoneKeyboardProps {
  onTypeText: (text: string) => void;
  onBackspace: () => void;
  onEnter: () => void;
  onHide: () => void;
}

export const SmartphoneKeyboard: React.FC<SmartphoneKeyboardProps> = ({
  onTypeText,
  onBackspace,
  onEnter,
  onHide,
}) => {
  const [layer, setLayer] = useState<'letters' | 'symbols'>('letters');
  const [shifted, setShifted] = useState(false);

  const keepInputFocus = (e: React.SyntheticEvent) => {
    e.preventDefault();
  };

  const handleChar = (char: string) => {
    const out = layer === 'letters' && shifted ? char.toUpperCase() : char;
    onTypeText(out);
    if (shifted) setShifted(false);
  };

  return (
    <div
      data-testid="phone-virtual-keyboard"
      onMouseDown={keepInputFocus}
      className="relative z-30 border-t border-white/15 bg-[#0c1322] px-1.5 pt-1 pb-1.5 select-none shrink-0"
    >
      {/* Emoji / Hide Strip */}
      <div className="flex items-center justify-between gap-1 px-0.5 pb-1">
        <div className="flex items-center gap-0.5 overflow-x-auto">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onMouseDown={keepInputFocus}
              onClick={() => onTypeText(em)}
              className="rounded px-1.5 py-0.5 text-xs hover:bg-white/12 active:bg-white/20 cursor-pointer"
              aria-label={`Insert emoji ${em}`}
            >
              {em}
            </button>
          ))}
        </div>
        <button
          type="button"
          data-testid="phone-keyboard-hide-btn"
          onMouseDown={keepInputFocus}
          onClick={onHide}
          className="flex items-center gap-0.5 rounded-md border border-white/15 bg-white/8 px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:bg-white/15 cursor-pointer shrink-0"
        >
          <span>Hide</span>
          <ChevronDown className="h-3 w-3" />
        </button>
      </div>

      {layer === 'letters' ? (
        <div className="space-y-1">
          {/* Row 1: Q-P */}
          <div className="grid grid-cols-10 gap-1">
            {LETTER_ROW_1.map((k) => {
              const label = shifted ? k.toUpperCase() : k;
              return (
                <button
                  key={k}
                  type="button"
                  data-testid={`phone-key-${k}`}
                  onMouseDown={keepInputFocus}
                  onClick={() => handleChar(k)}
                  className="h-8 rounded-md bg-[#1c283e] border border-white/10 text-xs font-bold text-white hover:bg-[#2a3b5a] active:bg-sky-500 active:text-slate-950 cursor-pointer"
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Row 2: A-L */}
          <div className="grid grid-cols-9 gap-1 px-2.5">
            {LETTER_ROW_2.map((k) => {
              const label = shifted ? k.toUpperCase() : k;
              return (
                <button
                  key={k}
                  type="button"
                  data-testid={`phone-key-${k}`}
                  onMouseDown={keepInputFocus}
                  onClick={() => handleChar(k)}
                  className="h-8 rounded-md bg-[#1c283e] border border-white/10 text-xs font-bold text-white hover:bg-[#2a3b5a] active:bg-sky-500 active:text-slate-950 cursor-pointer"
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Row 3: Shift + Z-M + Backspace */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="phone-key-shift"
              onMouseDown={keepInputFocus}
              onClick={() => setShifted((s) => !s)}
              aria-label="Shift"
              className={`h-8 w-10 rounded-md border flex items-center justify-center cursor-pointer ${
                shifted
                  ? 'bg-sky-500 border-sky-300 text-slate-950'
                  : 'bg-[#141e30] border-white/10 text-slate-200 hover:bg-[#24344f]'
              }`}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <div className="flex-1 grid grid-cols-7 gap-1">
              {LETTER_ROW_3.map((k) => {
                const label = shifted ? k.toUpperCase() : k;
                return (
                  <button
                    key={k}
                    type="button"
                    data-testid={`phone-key-${k}`}
                    onMouseDown={keepInputFocus}
                    onClick={() => handleChar(k)}
                    className="h-8 rounded-md bg-[#1c283e] border border-white/10 text-xs font-bold text-white hover:bg-[#2a3b5a] active:bg-sky-500 active:text-slate-950 cursor-pointer"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              data-testid="phone-key-backspace"
              onMouseDown={keepInputFocus}
              onClick={onBackspace}
              aria-label="Backspace"
              className="h-8 w-10 rounded-md bg-[#141e30] border border-white/10 text-slate-200 hover:bg-rose-500/30 flex items-center justify-center cursor-pointer"
            >
              <Delete className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          {/* Symbols Row 1: 1-0 */}
          <div className="grid grid-cols-10 gap-1">
            {SYMBOL_ROW_1.map((k) => (
              <button
                key={k}
                type="button"
                data-testid={`phone-key-${k}`}
                onMouseDown={keepInputFocus}
                onClick={() => onTypeText(k)}
                className="h-8 rounded-md bg-[#1c283e] border border-white/10 text-xs font-bold text-white hover:bg-[#2a3b5a] active:bg-sky-500 active:text-slate-950 cursor-pointer"
              >
                {k}
              </button>
            ))}
          </div>

          {/* Symbols Row 2 */}
          <div className="grid grid-cols-9 gap-1 px-2">
            {SYMBOL_ROW_2.map((k) => (
              <button
                key={k}
                type="button"
                onMouseDown={keepInputFocus}
                onClick={() => onTypeText(k)}
                className="h-8 rounded-md bg-[#1c283e] border border-white/10 text-xs font-bold text-white hover:bg-[#2a3b5a] active:bg-sky-500 active:text-slate-950 cursor-pointer"
              >
                {k}
              </button>
            ))}
          </div>

          {/* Symbols Row 3 */}
          <div className="flex items-center gap-1">
            <div className="flex-1 grid grid-cols-7 gap-1 pl-6">
              {SYMBOL_ROW_3.map((k) => (
                <button
                  key={k}
                  type="button"
                  onMouseDown={keepInputFocus}
                  onClick={() => onTypeText(k)}
                  className="h-8 rounded-md bg-[#1c283e] border border-white/10 text-xs font-bold text-white hover:bg-[#2a3b5a] active:bg-sky-500 active:text-slate-950 cursor-pointer"
                >
                  {k}
                </button>
              ))}
            </div>
            <button
              type="button"
              data-testid="phone-key-backspace"
              onMouseDown={keepInputFocus}
              onClick={onBackspace}
              aria-label="Backspace"
              className="h-8 w-10 rounded-md bg-[#141e30] border border-white/10 text-slate-200 hover:bg-rose-500/30 flex items-center justify-center cursor-pointer"
            >
              <Delete className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Row 4: 123/ABC, comma, Space, period, Enter */}
      <div className="flex items-center gap-1 mt-1">
        <button
          type="button"
          data-testid="phone-key-mode"
          onMouseDown={keepInputFocus}
          onClick={() => setLayer((l) => (l === 'letters' ? 'symbols' : 'letters'))}
          className="h-8 w-12 rounded-md bg-[#141e30] border border-white/10 text-[11px] font-extrabold text-slate-200 hover:bg-[#24344f] cursor-pointer"
        >
          {layer === 'letters' ? '123' : 'ABC'}
        </button>
        <button
          type="button"
          onMouseDown={keepInputFocus}
          onClick={() => onTypeText(',')}
          className="h-8 w-8 rounded-md bg-[#1c283e] border border-white/10 text-xs font-bold text-white hover:bg-[#2a3b5a] cursor-pointer"
        >
          ,
        </button>
        <button
          type="button"
          data-testid="phone-key-space"
          onMouseDown={keepInputFocus}
          onClick={() => onTypeText(' ')}
          className="h-8 flex-1 rounded-md bg-[#1c283e] border border-white/10 text-[11px] font-semibold text-slate-300 hover:bg-[#2a3b5a] active:bg-sky-500 active:text-slate-950 cursor-pointer"
        >
          space
        </button>
        <button
          type="button"
          onMouseDown={keepInputFocus}
          onClick={() => onTypeText('.')}
          className="h-8 w-8 rounded-md bg-[#1c283e] border border-white/10 text-xs font-bold text-white hover:bg-[#2a3b5a] cursor-pointer"
        >
          .
        </button>
        <button
          type="button"
          data-testid="phone-key-enter"
          onMouseDown={keepInputFocus}
          onClick={onEnter}
          aria-label="Enter or Send"
          className="h-8 w-12 rounded-md bg-sky-500 border border-sky-300 text-slate-950 hover:brightness-110 flex items-center justify-center cursor-pointer"
        >
          <CornerDownLeft className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
