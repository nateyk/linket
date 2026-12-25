import {CheckCircle2Icon, DownloadIcon, LinkIcon, SmartphoneIcon} from 'lucide-react';
import {Trans} from '@ui/i18n/trans';

export function CreatorProcessArtwork({variant}: {variant: 'share' | 'checkout'}) {
  return (
    <figure className="light creator-process-art">
      <div className="creator-process-art-canvas">
        {variant === 'share' ? <>
          <div className="creator-process-card creator-process-link">
            <span className="creator-process-icon"><LinkIcon aria-hidden="true" /></span>
            <div><strong><Trans message="Storefront link" /></strong><p>link.et/mela-studio</p></div>
          </div>
          <div className="creator-process-phone">
            <div className="creator-process-phone-bar" />
            <SmartphoneIcon aria-hidden="true" className="creator-process-phone-icon" />
            <strong>Mela Studio</strong>
            <p><Trans message="Creative studio" /></p>
            <div className="creator-process-phone-cover" />
            <p><Trans message="Brand Design Handbook" /></p>
          </div>
        </> : <>
          <div className="creator-process-card creator-process-payment">
            <span className="creator-process-icon"><CheckCircle2Icon aria-hidden="true" /></span>
            <strong><Trans message="Payment confirmed" /></strong>
            <p><Trans message="Your digital purchase is ready." /></p>
          </div>
          <div className="creator-process-card creator-process-download">
            <span className="creator-process-icon"><DownloadIcon aria-hidden="true" /></span>
            <div><strong><Trans message="Digital file" /></strong><p><Trans message="Download available" /></p></div>
          </div>
        </>}
      </div>
      <figcaption><Trans message="Illustrative Linket experience" /></figcaption>
    </figure>
  );
}
