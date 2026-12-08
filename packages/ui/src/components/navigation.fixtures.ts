// Story data of the navigation components (TopBar, BottomTabBar, SearchField, Footer), with the
// same French texts as apps/web/messages (`nav.*`, `search.*`, `footer.*`).
import type { NavItem } from '../lib/nav.js';
import type { FooterLink } from './Footer/Footer.js';
import type { SearchFieldLabels } from './SearchField/SearchField.js';

export const frNavItems: readonly NavItem[] = [
  { key: 'home', href: '#/', label: 'Accueil' },
  { key: 'discover', href: '#/discover', label: 'Découvrir' },
  { key: 'list', href: '#/list', label: 'Ma liste' },
  { key: 'stats', href: '#/stats', label: 'Stats' },
];

export const frNavLabel = 'Navigation principale';
export const frHomeLabel = 'Torii, accueil';

export const frSearchLabels: SearchFieldLabels = {
  label: 'Rechercher',
  placeholder: 'Rechercher un anime, un manga…',
  open: 'Ouvrir la recherche',
  close: 'Fermer la recherche',
};

export const frFooterLinks: readonly FooterLink[] = [
  { href: '#/legal/notice', label: 'Mentions légales' },
  { href: '#/legal/privacy', label: 'Confidentialité' },
  { href: '#/legal/terms', label: "Conditions d'utilisation" },
  { href: '#/sources', label: 'Sources et attributions' },
];

export const frFooterLabel = 'Informations légales';
