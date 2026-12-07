// Home, skeleton (T-107): empty until the dashboard (specs 7.1). The theme toggle (T-203) stays
// here until the top bar and its account menu (T-207) take it.
import { getTheme } from '../features/theme/get-theme';
import { ThemeToggleContainer } from '../features/theme/theme-toggle-container';

export default async function HomePage() {
  return (
    <main>
      <ThemeToggleContainer initialTheme={await getTheme()} />
    </main>
  );
}
