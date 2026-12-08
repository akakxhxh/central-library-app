import React from 'react';
import { ChevronRight } from 'lucide-react';
import { getBreadcrumbsForRoute } from '../../data/navigationMenu';
import { AppRoute } from '../../types/library';

interface BreadcrumbsProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ route, onNavigate }) => {
  if (route.name === 'home') return null;
  const crumbs = getBreadcrumbsForRoute(route);

  return (
    <nav
      aria-label="현재 위치"
      className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[#64748B] dark:text-[#A7A7A7]"
    >
      {crumbs.map((crumb, idx) => {
        const isLast = idx === crumbs.length - 1;
        return (
          <React.Fragment key={`${crumb.label}-${idx}`}>
            {idx > 0 && (
              <ChevronRight className="h-3.5 w-3.5 text-[#64748B]/60 dark:text-[#A7A7A7]/60 shrink-0" />
            )}
            {crumb.route && !isLast ? (
              <button
                type="button"
                onClick={() => onNavigate(crumb.route!)}
                className="hover:text-[#006EB5] dark:hover:text-[#F5F5F5] transition-colors"
              >
                {crumb.label}
              </button>
            ) : (
              <span
                className={
                  isLast
                    ? 'font-bold text-[#183B60] dark:text-[#F5F5F5]'
                    : ''
                }
              >
                {crumb.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
