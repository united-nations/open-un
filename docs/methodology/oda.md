# Earmarked official development assistance

The contributor panel shows the official development assistance (ODA) that a donor government earmarks through UN organizations, by country and by sector. It is the only source on the site that shows a government's bilateral earmarked assistance by country and sector (OCHA data names the contributors of each country-based pooled fund). The `oda` flag enables the section and its data files (extended profile only).

The source is the OECD dataset [Providers' total use of the multilateral system](https://sdmx.oecd.org/dcd-public/rest/data/OECD.DCD.FSD,DSD_MULTI@DF_MULTI,/), read through the public OECD API without a key.

```
uv run python python/36-export_oda.py --fetch
uv run python python/99-generate_manifest.py
```

## Scope

- Years 2020 to 2025. Gross disbursements in current US dollars, bilateral ODA through the channel "United Nations" (41000).
- Earmarked contributions only. Core contributions to UN organizations have no country or sector in the source.
- Only governments that report to the OECD appear (46 in 2025). Absence is not absence of funding: China and India, for example, do not report.
- **Regional** is the amount for a region without a country: the donor's total minus the countries and the unspecified amount. **Not specified** is the source's own category. In 2025 the two make up 36% of the total of all donors.
- Sectors are the DAC purpose codes in the same 14 groups as the [IATI activities](iati.md).

## Checks

The script stops when a donor's purposes do not add up to the published total, when its countries exceed that total, when a cell occurs twice, or when a recipient has no reviewed UN name.

## Reading the figures

The amounts overlap with the CEB contributions in the same panel. They use another definition: payments and not recognized revenue, and only what counts as ODA. Never add the two, and never present their difference as a discrepancy.

The OECD states that its content is under CC BY 4.0 by default. Confirm the terms of this dataset before publication in the public profile.
