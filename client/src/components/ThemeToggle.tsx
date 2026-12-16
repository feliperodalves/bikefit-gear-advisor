import { Moon, Sun } from 'lucide-react';
import { useTheme, type Theme } from '../state/theme';

/** Pass `state` when the parent also needs the theme (e.g. the 3D stage). */
export function ThemeToggle({ state }: { state?: [Theme, () => void] }) {
  const own = useTheme();
  const [theme, toggle] = state ?? own;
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
