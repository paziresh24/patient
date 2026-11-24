/**
 * Stylesheet order of every page, kept as it was (docs/performance.md §۳.۲۳).
 *
 * These CSS modules (the search product card and the Plasmic parts it uses) reached `_app`'s stylesheet through
 * the pending-payment sheet / price-preview bar, which `_app` imported statically. Those components now load only
 * when they could show, so their CSS would arrive later, in each page's own stylesheet, *after* globals.css — and win
 * against it where both set the same thing at the same specificity: card links turned blue instead of inheriting
 * (`a { color: inherit }`), and an icon lost its tailwind `h-5` to the module's 18px. Imported here, in the same
 * place and order as before, so the cascade is exactly what it was. CSS only: no component code comes with them.
 */
import '../../.plasmic/plasmic/fragment_design_system/plasmic.module.css';
import '../../.plasmic/plasmic/fragment_design_system/PlasmicAvatar.module.css';
import '../../.plasmic/plasmic/fragment_design_system/PlasmicChip.module.css';
import '../../.plasmic/plasmic/fragment_design_system/PlasmicLineClamp.module.css';
import '../../.plasmic/plasmic/paziresh_24_search/PlasmicTagsRowSingleTagItem.module.css';
import '../../.plasmic/plasmic/paziresh_24_search/PlasmicFilterRowSingle.module.css';
import '../../.plasmic/plasmic/fragment_design_system/PlasmicButton.module.css';
import '../../.plasmic/plasmic/fragment_design_system/PlasmicDialog.module.css';
import '../../.plasmic/plasmic/paziresh_24_search/PlasmicFilterListItem.module.css';
import '../../.plasmic/plasmic/paziresh_24_search/PlasmicFilterList.module.css';
import '../../.plasmic/plasmic/paziresh_24_search/PlasmicFilterExpertiseItem.module.css';
import '../../.plasmic/plasmic/paziresh_24_search/PlasmicFilterExpertiseList.module.css';
import '../../.plasmic/plasmic/paziresh_24_search/PlasmicTagsRow.module.css';
import '../../.plasmic/plasmic/paziresh_24_search/PlasmicProductCard.module.css';
import '../modules/search/components/productCard/productCardCompact.module.css';

export {};
