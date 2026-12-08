import React from 'react';
import { Breadcrumbs, BreadcrumbItem } from './Breadcrumbs';
import { StatusBadge, BadgeStatus } from './StatusBadge';

interface PageHeaderProps {
  breadcrumbs?: BreadcrumbItem[];
  title: string;
  description?: string;
  status?: BadgeStatus | string;
  primaryAction?: React.ReactNode;
  secondaryActions?: React.ReactNode;
  courseBadge?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  breadcrumbs,
  title,
  description,
  status,
  primaryAction,
  secondaryActions,
  courseBadge,
}) => {
  return (
    <div className="flex flex-col gap-3 pb-2">
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">{title}</h1>
            {status && <StatusBadge status={status} />}
            {courseBadge && (
              <span className="text-xs bg-[#E8EEFF] text-[#2646B8] dark:bg-[#3B66F5]/15 dark:text-[#8EB0FF] font-medium px-2.5 py-0.5 rounded-full border border-[#2646B8]/20 dark:border-[#3B66F5]/30">
                {courseBadge}
              </span>
            )}
          </div>
          {description && (
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400 max-w-3xl leading-relaxed">{description}</p>
          )}
        </div>

        {(primaryAction || secondaryActions) && (
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            {secondaryActions}
            {primaryAction}
          </div>
        )}
      </div>
    </div>
  );
};
