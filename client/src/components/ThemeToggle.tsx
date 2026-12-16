import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../state/theme';

export function ThemeToggle() {
  const [theme, toggle] = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} theme`}
      aria-pressed={theme === 'light'}
      className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--accent)]"
    >
      {theme === 'dark' ? <Sun aria-hidden="true" size={20} /> : <Moon aria-hidden="true" size={20} />}
    </button>
  );
}
