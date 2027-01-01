import { useState, type KeyboardEvent } from 'react';

interface ChatInputProps {
  isLoading: boolean;
  onSubmit: (question: string) => Promise<boolean>;
}

export function ChatInput({ isLoading, onSubmit }: ChatInputProps) {
  const [value, setValue] = useState('');

  const canSubmit = !isLoading && value.trim().length > 0;

  async function handleSubmit() {
    const trimmed = value.trim();
    if (trimmed.length === 0 || isLoading) {
      return;
    }

    const ok = await onSubmit(trimmed);
    if (ok) {
      setValue('');
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSubmit();
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit();
      }}
      className="space-y-2 rounded-xl border border-slate-800 bg-slate-900 p-3"
    >
      <label htmlFor="chat-question-input" className="sr-only">
        Ask a question about your uploaded documents
      </label>

      <textarea
        id="chat-question-input"
        rows={2}
        value={value}
        disabled={isLoading}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ask about your uploaded code or docs... (Enter to send, Shift+Enter for new line)"
        className="w-full resize-none rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
      />

      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] text-slate-400">
          Each question queries your indexed documents independently.
        </p>

        <button
          type="submit"
          disabled={!canSubmit}
          className="rounded-lg bg-sky-400 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? 'Sending...' : 'Send'}
        </button>
      </div>
    </form>
  );
}
