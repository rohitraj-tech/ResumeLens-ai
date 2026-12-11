import { Moon, Sun } from 'lucide-react';
import { LogoMark } from './LogoMark';
import { useTheme } from '@/hooks/useTheme';
export function Brand({ compact = false }) {
  return (
    <span className="brand">
      <span className="brand-mark">
        <LogoMark />
      </span>
      {!compact && (
        <span>
          ResumeLens <em>AI</em>
        </span>
      )}
    </span>
  );
}
export function ThemeButton() {
  const [theme, setTheme] = useTheme();
  return (
    <button
      className="icon-button"
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
      title="Toggle theme"
    >
      {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
