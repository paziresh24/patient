import Section from '@/common/components/atom/section/section';
import { ProfileSectionSkeleton } from '@/modules/profile/components/ProfileSectionSkeleton';
import type { RevealState } from '@/modules/profile/utils/sectionReadiness';

type Props = {
  sections: readonly any[];
  /** main column renders `fallback` for `isShowFallback` sections; the aside does not */
  allowFallback: boolean;
  /** progressive only: reveal state per section position; omitted → today's rendering */
  states?: RevealState[];
};

export const ProfileSectionList = ({ sections, allowFallback, states }: Props) => (
  <>
    {sections
      .map((section: any, position: number) => ({ section, state: states?.[position] ?? 'decided' }))
      .filter(
        ({ section, state }) =>
          state === 'pending' || Boolean(section.isShow) || (allowFallback && Boolean(section.isShowFallback)),
      )
      .map(({ section, state }, index: number) =>
        state === 'pending' ? (
          <div key={index} data-section-id={section.sectionId}>
            <ProfileSectionSkeleton id={section.sectionId} />
          </div>
        ) : section.noWrapper ? (
          // Section renders noWrapper children bare; `contents` keeps the layout unchanged.
          <div key={index} className="contents" data-section-id={section.sectionId}>
            <Section {...section}>{section[section.isShow ? 'children' : 'fallback']?.(section?.function?.())}</Section>
          </div>
        ) : (
          <Section
            key={index}
            {...section}
            dataAttributes={{ ...section.dataAttributes, 'data-section-id': section.sectionId }}
          >
            {section[section.isShow ? 'children' : 'fallback']?.(section?.function?.())}
          </Section>
        ),
      )}
  </>
);
