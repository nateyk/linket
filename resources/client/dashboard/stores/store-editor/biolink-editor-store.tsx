import type {StoreSlugEditPolicy} from '@app/dashboard/links/forms/short-url-field';
import {Biolink} from '@app/gen/schemas/biolink';
import {Store} from '@app/gen/schemas/store';
import {
  CreatorProfileConfig,
  CreatorProfileSection,
  getCreatorProfileConfig,
} from '@app/dashboard/stores/store-editor/creator-profile-types';
import {ParsedApiError} from '@common/http/errors/parsed-api-error';
import {createContext, ReactNode, use, useEffect, useState} from 'react';
import {create} from 'zustand';
import {useStoreWithEqualityFn} from 'zustand/traditional';

type StoreBiolink = (Biolink | Store) & {slug_edit_policy?: StoreSlugEditPolicy};
type Appearance = Required<StoreBiolink>['appearance']['config'];
export type SuggestedButtonTokens = {
  variant?: 'outline' | 'solid';
  radius?: 'rounded-sm' | 'rounded-lg';
  shadow?: 'none';
};

/**
 * The failure of the last save attempt, tagged with the form it belongs to
 * so the error summary only shows inside that tab (A-07).
 */
export type StoreSaveError = {
  tab: 'profile' | 'appearance';
  parsed: ParsedApiError;
} | null;

interface BiolinkEditorState {
  appearance: Appearance;
  appearanceIsDirty: boolean;
  /** Revision precondition for a creator-reviewed AI suggestion, cleared after save. */
  appearanceSuggestionFingerprint: string | null;
  /** Stage allowlisted button tokens locally; never save or publish here. */
  applyAppearanceSuggestion: (buttons: SuggestedButtonTokens, fingerprint: string) => void;
  content: NonNullable<StoreBiolink['content']>;
  profileConfig: CreatorProfileConfig;
  /**
   * The profile config as last loaded from or saved to the server. It lives
   * in the store — not in the editor component — because the editor remounts
   * on every Content -> Appearance -> Content tab switch, and dirtiness
   * (Save's enabled state, the leave-warning) must keep meaning "differs
   * from last saved" across those remounts.
   */
  savedProfileConfig: CreatorProfileConfig;
  profileIsDirty: boolean;
  featuredProductIds: number[] | null;
  savedFeaturedProductIds: number[] | null;
  /** Open accordion section of the Content tab; drives the preview (A-06). */
  openSection: CreatorProfileSection | null;
  /** Last save failure, cleared when a new save starts (A-07). */
  saveError: StoreSaveError;
  /** 'saved' right after a successful save — announced via role=status. */
  saveStatus: 'saved' | null;
  setAppearanceIsDirty: (isDirty: boolean) => void;
  biolink: Omit<StoreBiolink, 'appearance' | 'content'>;
  updateAppearance: (payload: Appearance) => void;
  updateProfileConfig: (payload: CreatorProfileConfig) => void;
  setProfileIsDirty: (isDirty: boolean) => void;
  /** Save succeeded: the live config is now the saved baseline. */
  markProfileSaved: (config: CreatorProfileConfig) => void;
  /**
   * A pristine form absorbed TipTap's canonical About HTML (A-01/A-02);
   * the saved baseline absorbs it too, or the next remount would read the
   * absorption as an edit.
   */
  rebaseSavedAboutHtml: (aboutHtml: string) => void;
  initializeFeaturedProducts: (ids: number[]) => void;
  setFeaturedProductIds: (ids: number[]) => void;
  setOpenSection: (section: CreatorProfileSection | null) => void;
  setSaveError: (error: StoreSaveError) => void;
  setSaveStatus: (status: 'saved' | null) => void;
  overrideContent: (content: StoreBiolink['content']) => void;
  getState: () => BiolinkEditorState;
  hasUnsavedChanges: () => boolean;
}

const defaultAppearance: Appearance = {
  bgConfig: {
    backgroundColor: '',
    color: '',
  },
  btnConfig: {
    variant: 'solid',
    radius: 'rounded-sm',
    shadow: 'none',
  },
  layout: 'profile-sidebar',
};

const createBiolinkEditorStore = (biolink: StoreBiolink) => {
  return create<BiolinkEditorState>()((set, get) => ({
    getState: () => get(),
    appearance: {
      ...defaultAppearance,
      ...(biolink.appearance?.config ?? {}),
      bgConfig: {
        ...defaultAppearance.bgConfig,
        ...(biolink.appearance?.config?.bgConfig ?? {}),
      },
      btnConfig: {
        ...defaultAppearance.btnConfig,
        ...(biolink.appearance?.config?.btnConfig ?? {}),
      },
      layout: 'profile-sidebar',
    },
    appearanceIsDirty: false,
    appearanceSuggestionFingerprint: null,
    profileConfig: getCreatorProfileConfig(biolink as any),
    savedProfileConfig: getCreatorProfileConfig(biolink as any),
    profileIsDirty: false,
    featuredProductIds: null,
    savedFeaturedProductIds: null,
    // Single-open, all closed on load — the shared section-accordion
    // contract with the Appearance tab (the preview maps anything but
    // products to its profile section, so null stays preview-safe).
    openSection: null,
    saveError: null,
    saveStatus: null,
    setAppearanceIsDirty: (isDirty: boolean) => {
      set(state => ({
        appearanceIsDirty: isDirty,
        appearanceSuggestionFingerprint: isDirty ? state.appearanceSuggestionFingerprint : null,
      }));
    },
    applyAppearanceSuggestion: (buttons, fingerprint) => {
      // Only the safe preset schema can enter the existing manual editor.
      // Server-side authorization and the revision compare-and-swap remain
      // mandatory on the subsequent creator-controlled Save action.
      if (!/^[a-f0-9]{64}$/.test(fingerprint)) return;
      const valid: SuggestedButtonTokens = {};
      for (const [key, value] of Object.entries(buttons)) {
        if (key === 'variant' && (value === 'solid' || value === 'outline')) {
          valid.variant = value;
        } else if (key === 'radius' && (value === 'rounded-sm' || value === 'rounded-lg')) {
          valid.radius = value;
        } else if (key === 'shadow' && value === 'none') {
          valid.shadow = value;
        } else {
          return;
        }
      }
      if (!Object.keys(valid).length) return;
      set(state => {
        if (state.appearanceIsDirty) return state;
        return {
          appearanceIsDirty: true,
          appearanceSuggestionFingerprint: fingerprint,
          appearance: {
            ...state.appearance,
            btnConfig: {...state.appearance.btnConfig, ...valid},
          },
        };
      });
    },
    setProfileIsDirty: (isDirty: boolean) => {
      set(state =>
        state.profileIsDirty === isDirty ? state : {profileIsDirty: isDirty},
      );
    },
    markProfileSaved: (config: CreatorProfileConfig) => {
      set(state => ({
        savedFeaturedProductIds: state.featuredProductIds,
        savedProfileConfig: config,
        // The live config is now the saved baseline — both sides, or the
        // mount re-seed would compare values against a stale draft.
        profileConfig: config,
        profileIsDirty: false,
      }));
    },
    rebaseSavedAboutHtml: (aboutHtml: string) => {
      set(state => ({
        savedProfileConfig: {...state.savedProfileConfig, about_html: aboutHtml},
        // The pushed draft absorbs it in the same tick: the form re-seed
        // re-runs whenever the saved baseline changes, and it would
        // otherwise re-apply the pre-canonical draft over the rebased form.
        profileConfig: {...state.profileConfig, about_html: aboutHtml},
      }));
    },
    initializeFeaturedProducts: (ids: number[]) => {
      set(state =>
        state.featuredProductIds === null
          ? {featuredProductIds: ids, savedFeaturedProductIds: ids}
          : state,
      );
    },
    setFeaturedProductIds: (ids: number[]) => {
      set(state =>
        state.featuredProductIds && sameNumberArrays(state.featuredProductIds, ids)
          ? state
          : {featuredProductIds: ids},
      );
    },
    setOpenSection: (section: CreatorProfileSection | null) => {
      set(state =>
        state.openSection === section ? state : {openSection: section},
      );
    },
    setSaveError: (error: StoreSaveError) => {
      set(() => ({saveError: error}));
    },
    setSaveStatus: (status: 'saved' | null) => {
      set(() => ({saveStatus: status}));
    },
    biolink: {
      ...biolink,
      appearance: null,
      content: null,
    },
    content: biolink.content ?? [],
    overrideContent: content => {
      set(() => ({content}));
    },
    hasUnsavedChanges: () => {
      const state = get();
      return state.appearanceIsDirty || state.profileIsDirty;
    },
    updateAppearance(payload: Appearance) {
      set(state => ({
        appearanceIsDirty: true,
        appearance: {
          ...state.appearance,
          ...payload,
        },
      }));
    },
    updateProfileConfig(payload: CreatorProfileConfig) {
      // Only stores the payload. Dirtiness is owned by setProfileIsDirty,
      // because the form sync pushes on every change — including pushes
      // that carry a clean, reverted form back to the preview (A-05).
      set(state =>
        sameProfileConfigs(state.profileConfig, payload)
          ? state
          : {profileConfig: payload},
      );
    },
  }));
};

function sameNumberArrays(first: number[], second: number[]): boolean {
  if (first.length !== second.length) return false;
  return first.every((value, index) => value === second[index]);
}

function sameProfileConfigs(
  first: CreatorProfileConfig,
  second: CreatorProfileConfig,
): boolean {
  if (first === second) return true;
  if (
    first.display_name !== second.display_name ||
    first.profile_title !== second.profile_title ||
    first.headline !== second.headline ||
    first.bio !== second.bio ||
    first.about_html !== second.about_html ||
    first.avatar_url !== second.avatar_url ||
    first.seo_entity !== second.seo_entity ||
    first.seo_title !== second.seo_title ||
    first.seo_description !== second.seo_description ||
    first.seo_image !== second.seo_image ||
    first.seo_noindex !== second.seo_noindex ||
    first.cover_url !== second.cover_url ||
    first.available_for_work !== second.available_for_work ||
    first.allow_customer_messages !== second.allow_customer_messages ||
    first.follow_url !== second.follow_url ||
    first.contact_url !== second.contact_url
  ) {
    return false;
  }

  if (first.skills.length !== second.skills.length) return false;
  for (let i = 0; i < first.skills.length; i++) {
    if (first.skills[i] !== second.skills[i]) return false;
  }

  const firstSocials = Object.entries(first.social_links);
  const secondSocials = Object.entries(second.social_links);
  if (firstSocials.length !== secondSocials.length) return false;
  for (const [key, value] of firstSocials) {
    if (second.social_links[key] !== value) return false;
  }

  return true;
}

type BiolinkEditorStore = ReturnType<typeof createBiolinkEditorStore>;
const BiolinkEditorStoreContext = createContext<BiolinkEditorStore>(
  null!,
);

export function useBiolinkEditorStore<T>(
  selector: (s: BiolinkEditorState) => T,
  equalityFn?: (left: T, right: T) => boolean,
): T {
  const store = use(BiolinkEditorStoreContext);
  return useStoreWithEqualityFn(store, selector, equalityFn);
}

export interface BiolinkEditorStoreProviderProps {
  children: ReactNode;
  data: StoreBiolink;
}
export function BiolinkEditorStoreProvider({
  children,
  data,
}: BiolinkEditorStoreProviderProps) {
  //lazily create store object only once
  const [store] = useState(() => {
    return createBiolinkEditorStore(data);
  });

  // Refresh server-owned settings without resetting unsaved profile/appearance edits.
  useEffect(() => {
    const {appearance, content, ...metadata} = data;
    store.setState(state => ({biolink: {...state.biolink, ...metadata}}));
  }, [data, store]);

  return (
    <BiolinkEditorStoreContext.Provider value={store}>
      {children}
    </BiolinkEditorStoreContext.Provider>
  );
}
