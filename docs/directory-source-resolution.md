# Supplemental directory source resolution

The supplemental worker starts at canonical career URLs. A supported public ATS contract must finish verification before any of its listings can enter the catalog. The job ID and both posting and application routes are checked against that contract. The employer must link to the exact board home or reach it through an official redirect. The board page must independently identify the employer by canonical name or an explicit inventory alias. The resolver withholds registry-owned boards and conflicting claims. A reviewed binding remains available for Fi. The Tiger Analytics HTML index and the Tieto vacancy application workflow remain reviewed exceptions.

Greenhouse, Lever, Ashby and SmartRecruiters use the shared ATS verifier and the pinned career-page transport. An API or detail URL can identify a provider contract. Publication still requires an employer binding. Arbitrary JSON, script bundles and unrecognized provider contracts remain review items. An employer's first-party index can also corroborate exact job routes backed by JSON-LD or HTML Microdata. This requires two independently checked details with matching employer and direct application evidence. Such results are partial, with no board-wide completeness claim.

Set `JOBRADAR_DIRECTORY_EVIDENCE` to local paths, separated by the platform path delimiter, for prior `recon.json` and `verification.json` artifacts. The worker also reads the preceding manifest when available. It uses company IDs, evidence classifications and timestamps for ordering and short deferrals. Every new verification starts from the current canonical inventory. Historical URLs, board identifiers and listing counts cannot authorize publication. Recent restrictions defer retries for three days and recent unavailability for one day. Deferrals retain the original observation date.

The manifest records current listings seen, current publishable jobs that pass existing deduplication, and active published jobs including retained records. An ATS listing counts as verified independently of ownership. A successful supplemental pass can still contain individual incomplete or unsupported sources. Supplemental extraction remains additive. It supplies no source-absence certificates and an interrupted pass contributes no partial results.

## SAP SuccessFactors Recruiting Marketing

The public HTML adapter follows an exact, unfiltered India category link from the verified first-party careers page. It requires the Recruiting Marketing stylesheet reference as a discovery signal and never fetches the stylesheet. The adapter verifies contiguous result ranges, stable totals, unique requisition IDs, and observed same-origin pagination links. It verifies each detail's canonical URL, title, employer name, and application link to the same requisition. Explicit inactive or expired jobs prevent scope verification. The detail limit is 35 per category, with the normal page and supplemental-pass budgets also in force.

The manifest records `listingScope: india_category`. A complete category is limited to the employer's India listing. The existing catalog normalizer and deduplication still decide which verified listings are publishable. Incomplete scopes contribute no jobs or closure evidence. Other SuccessFactors sites require the same public contract or further review.

### Provider evidence from run 48347164397

| Provider | Detected companies | Decision |
| --- | --- | --- |
| Oracle Cloud | 11 | Uber, Fortinet, Icertis, Tejas Networks, JPMorgan Chase, Emerson, Zensar, EXL, KPMG, Expleo, BNY. Fortinet's linked Candidate Experience page responded, but it yielded no evidenced public listing contract. Oracle marks the [Candidate Experience requisition API](https://docs.oracle.com/en/cloud/saas/human-resources/farws/api-recruiting-ce-job-requisitions.html) internal. |
| iCIMS | 6 | AMD, Booking.com, Arm, MSCI, Aon, Charles Schwab. The sampled pages exposed candidate UI, regional portals, login links, or scripts. No reusable, bounded listing and application contract was verified. |
| SAP SuccessFactors | 5 | Moody's, Dolby, Atos, Foundever, Swiss Re. Foundever's first-party careers page exposed the public [India category](https://jobs.foundever.com/go/India-Locations/9247200/). The SAP OData integration requires [recruiting permissions](https://help.sap.com/docs/SAP_SUCCESSFACTORS_RECRUITING/8477193265ea4172a1dda118505ca631/9f128f19419b464e87ccc291f8e80515.html). |
| Taleo | 3 | Societe Generale, Optum, UnitedHealth Group. The documented optional [candidate RSS feed](https://docs.oracle.com/en/cloud/saas/taleo-enterprise/24b/otcug/implementing-career-section.pdf#page=289) returns up to ten jobs. No suitable full listing contract was verified for the observed boards. |
