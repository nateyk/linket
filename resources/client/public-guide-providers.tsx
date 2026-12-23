import {ColorSchemeProvider} from '@common/core/color-scheme-provider';
import {queryClient} from '@common/http/query-client';
import {Tooltip} from '@shadcn/tooltip/tooltip';
import {QueryClientProvider} from '@tanstack/react-query';
import type {ReactNode} from 'react';

// The public header needs theme, tooltips and queries. Avoid loading application
// settings, animation and dashboard providers on server-rendered guide pages.
export function PublicGuideProviders({children}: {children: ReactNode}) {
  return (
    <QueryClientProvider client={queryClient}>
      <ColorSchemeProvider>
        <Tooltip.Provider>{children}</Tooltip.Provider>
      </ColorSchemeProvider>
    </QueryClientProvider>
  );
}
