import {useMediaQuery} from '@ui/utils/hooks/use-media-query';
import {lazy, Suspense, type ComponentType} from 'react';
import type {StarfieldProps} from './auth-starfield';
import './auth-starfield.css';

type ArtworkState = 'dormant' | 'loading' | 'unsupported';

function ArtworkFallback({state}: {state: ArtworkState}) {
  return (
    <div
      aria-hidden="true"
      data-slot="starfield"
      data-state={state}
      data-motion="idle"
      className="auth-starfield pointer-events-none absolute inset-0"
    >
      <div
        data-slot="background-canvas-fallback"
        className="absolute inset-0"
        style={{background: 'var(--auth-starfield-fallback)'}}
      />
    </div>
  );
}

function UnavailableArtwork() {
  return <ArtworkFallback state="unsupported" />;
}

// Decoration isn't part of the form: its network download and WebGL setup
// should never delay auth, and a failed artwork request is nonfatal.
const DeferredStarfield = lazy<ComponentType<StarfieldProps>>(async () => {
  try {
    const {Starfield} = await import('./auth-starfield');
    return {default: Starfield};
  } catch {
    return {default: UnavailableArtwork};
  }
});

export function AuthArtwork() {
  // Match the layout's lg breakpoint: the panel is display:none below it.
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  if (!isDesktop) {
    return <ArtworkFallback state="dormant" />;
  }

  return (
    <Suspense fallback={<ArtworkFallback state="loading" />}>
      <DeferredStarfield
        className="pointer-events-none absolute inset-0"
        density={1.03}
        depth={0.7}
        glow={0.47}
        haze={0.43}
        intensity={1.04}
        size={1.1}
        twinkle={0.18}
        warmth={0.45}
        warp={0.08}
        quality={0.7}
        interactive
      />
    </Suspense>
  );
}
