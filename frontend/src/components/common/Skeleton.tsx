import React from 'react';

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {}

export const Skeleton: React.FC<SkeletonProps> = ({ className, ...props }) => {
  return (
    <div
      className={`animate-pulse motion-reduce:animate-none bg-slate-200 dark:bg-slate-800 rounded ${className || ''}`}
      aria-hidden="true"
      {...props}
    />
  );
};
