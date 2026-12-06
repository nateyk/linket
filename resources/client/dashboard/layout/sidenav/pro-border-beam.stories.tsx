import {
  ProBeamFrame,
  ProBorderBeam,
  proBeamButtonClassName,
} from '@common/billing/upgrade/pro-border-beam';
import {Button} from '@shadcn/button/button';
import preview from '@storybook/preview';
import {expect} from 'storybook/test';

const meta = preview.meta({
  title: 'Billing/Pro border beam',
  component: ProBorderBeam,
});

export const ContinuousLoop = meta.story({
  render: () => (
    <div className="grid w-full max-w-md gap-6">
      <div className="relative isolate h-72 overflow-hidden rounded-card border border-primary/60 bg-card p-6">
        <ProBorderBeam card />
        Pro plan
      </div>
      <ProBeamFrame className="w-full">
        <Button variant="outline" className={proBeamButtonClassName}>Get Pro</Button>
      </ProBeamFrame>
    </div>
  ),
  play: async ({canvasElement}) => {
    const beams = canvasElement.querySelectorAll<HTMLElement>('[data-pro-beam]');
    await expect(beams.length).toBe(2);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const beam of beams) {
        await expect(getComputedStyle(beam).display).toBe('none');
      }
      return;
    }
    for (const beam of beams) {
      const rotor = beam.querySelector<HTMLElement>('[data-pro-beam-rotor]')!;
      const style = getComputedStyle(rotor);
      await expect(style.animationIterationCount).toBe('infinite');
      await expect(style.animationTimingFunction).toBe('linear');
      const {width, height} = beam.getBoundingClientRect();
      const side = parseFloat(style.width);
      await expect(side).toBeGreaterThan(Math.hypot(width, height));
      await expect(parseFloat(style.height)).toBeCloseTo(side, 0);
      const animation = rotor.getAnimations()[0];
      await expect(animation).toBeDefined();
      await animation.ready;
      const duration = Number(animation.effect?.getTiming().duration);
      // Seek beyond the previous one-revolution stopping point without a sleep.
      animation.currentTime = duration * 2.25;
      await expect(animation.playState).toBe('running');
      await expect(animation.effect?.getComputedTiming().currentIteration).toBe(2);
    }
  },
});
