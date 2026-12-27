import {Biolink} from '@app/gen/schemas/biolink';
import {BiolinkBuilderMode} from '@app/gen/schemas/biolink-builder-mode';
import {normalizeMediaUrl} from '@common/uploads/normalize-media-url';

export type CreatorProfileSection = 'actions' | 'products' | 'profile' | 'socials';

export interface CreatorProfileConfig {
  display_name: string;
  profile_title: string;
  headline?: string;
  seo_entity?: string;
  seo_title?: string;
  seo_description?: string;
  seo_image?: string;
  seo_noindex?: boolean;
  bio: string;
  about_html: string;
  avatar_url: string;
  cover_url: string;
  available_for_work: boolean;
  allow_customer_messages: boolean;
  skills: string[];
  follow_url: string;
  contact_url: string;
  social_links: Record<string, string>;
}

export function getCreatorProfileConfig(
  biolink: Biolink,
): CreatorProfileConfig {
  const profileConfig =
    biolink.profile_config as typeof biolink.profile_config & Pick<CreatorProfileConfig, 'seo_entity' | 'seo_title' | 'seo_description' | 'seo_image' | 'seo_noindex'> & {
      profile_title?: string | null;
    };

  return {
    display_name:
      biolink.profile_config?.display_name ||
      biolink.user?.name ||
      biolink.name,
    profile_title: profileConfig?.profile_title || '',
    headline: '',
    seo_entity: profileConfig?.seo_entity ?? '',
    seo_title: profileConfig?.seo_title ?? '',
    seo_description: profileConfig?.seo_description ?? '',
    seo_image: profileConfig?.seo_image ?? '',
    seo_noindex: profileConfig?.seo_noindex ?? false,
    bio: biolink.profile_config?.bio || '',
    about_html: biolink.profile_config?.about_html || '',
    avatar_url: normalizeMediaUrl(
      biolink.profile_config?.avatar_url || biolink.user?.image || '',
    ),
    cover_url: normalizeMediaUrl(biolink.profile_config?.cover_url || ''),
    available_for_work: biolink.profile_config?.available_for_work ?? false,
    allow_customer_messages:
      biolink.profile_config?.allow_customer_messages ?? true,
    skills: (biolink.profile_config?.skills || []).slice(0, 8),
    follow_url: biolink.profile_config?.follow_url || '',
    contact_url: biolink.profile_config?.contact_url || '',
    social_links: biolink.profile_config?.social_links || {},
  };
}

export function isCreatorProfileBiolink(biolink: Biolink): boolean {
  return biolink.builder_mode === BiolinkBuilderMode.creator_profile;
}
