import {getInputFieldClassNames} from '@ui/forms/input-field/get-input-field-class-names';
import {Trans} from '@ui/i18n/trans';

import type {Ref} from 'react';

interface CaptchaContainerProps {
  captchaRef: Ref<HTMLDivElement>;
  className?: string;
}
export function CaptchaContainer({className, captchaRef}: CaptchaContainerProps) {
  const {label} = getInputFieldClassNames();
  return (
    <div className={className}>
      <div className={label}>
        <Trans message="Let us know you're human" />
      </div>
      <div ref={captchaRef} className="h-16 w-75 max-w-full" />
    </div>
  );
}
