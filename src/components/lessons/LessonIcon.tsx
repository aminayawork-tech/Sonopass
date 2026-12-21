import { Activity, AlertTriangle, BookOpen, Brain, ClipboardList, Zap, type LucideIcon } from 'lucide-react';
import GradientIcon, { gradientFor } from '@/components/GradientIcon';

const ICONS: Record<string, LucideIcon> = {
  activity: Activity,
  'alert-triangle': AlertTriangle,
  'book-open': BookOpen,
  brain: Brain,
  'clipboard-list': ClipboardList,
  zap: Zap,
};

// Module icon: one gradient per module position so a course reads as a varied list
export default function ModuleIcon({ icon, index, size = 40 }: { icon: string; index: number; size?: number }) {
  return <GradientIcon icon={ICONS[icon] ?? BookOpen} gradient={gradientFor(index)} size={size} />;
}
