/**
 * Plasmic override for the profile address card's name link: an office's name as plain text, same look, not clickable.
 * The link went to /dr/<office slug>, which is a 404 (Splunk profile_error, 2026-11-11). Hospitals and clinics keep theirs.
 */
export const OFFICE_NAME_WITHOUT_LINK = {
  render: (props: any) => (
    <span className={props.className} data-office-name="">
      {props.children}
    </span>
  ),
};
