import {Component} from '@app/landing/landing-page';
import {createPublicMarketingApp} from '@app/public-marketing-router';

export const PublicHomeApp = createPublicMarketingApp([{path: '/', Component}]);
