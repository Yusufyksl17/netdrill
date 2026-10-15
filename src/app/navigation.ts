import { BookOpen, Dumbbell, House, Repeat, UserRound, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

/** The five top-level sections (spec §7.1). */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/practice', label: 'Practice', icon: Dumbbell },
  { to: '/review', label: 'Review', icon: Repeat },
  { to: '/library', label: 'Library', icon: BookOpen },
  { to: '/profile', label: 'Profile', icon: UserRound },
];
