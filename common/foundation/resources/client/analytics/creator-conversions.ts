type CreatorEvent = 'creator_cta_click' | 'registration_started' |
  'registration_completed' | 'storefront_created';

declare global {
  interface Window {
    linketCreatorAnalytics?: {
      consent: () => boolean;
      track: (event: CreatorEvent, source?: string) => boolean;
      pageView: (path: string) => void;
    };
  }
}

export function trackCreatorEvent(event: CreatorEvent): boolean {
  return window.linketCreatorAnalytics?.track(event) ?? false;
}

export function trackRegistrationStage(stage: 'started' | 'completed'): void {
  try {
    const marker = `linket-registration-${stage}`;
    if (!sessionStorage.getItem(marker) && trackCreatorEvent(`registration_${stage}`)) {
      sessionStorage.setItem(marker, '1');
      // Registration creates the initial storefront on the server.
      if (stage === 'completed') trackCreatorEvent('storefront_created');
    }
  } catch {
    // Storage may be unavailable in private browsing.
  }
}

export function trackCreatorEventOnce(event: CreatorEvent, key: string): void {
  try {
    const marker = `linket-conversion:${event}:${key}`;
    if (!localStorage.getItem(marker) && trackCreatorEvent(event)) {
      localStorage.setItem(marker, '1');
    }
  } catch {
    // Storage may be unavailable in private browsing.
  }
}
