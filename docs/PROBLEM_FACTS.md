# Problem facts (for the report and slides)

Paraphrase these in the report; don't paste long quotes. Each line has its source.

## Scale of the problem
- At least **1 in 10 medicines** in low- and middle-income countries is substandard or falsified.
  Source: WHO fact sheet, *Substandard and falsified medical products*
  https://www.who.int/news-room/fact-sheets/detail/substandard-and-falsified-medical-products
- Countries spend an estimated **US$ 30.5 billion per year** on substandard and falsified medical products. (same WHO fact sheet)
- Falsified products are often sold online or in informal markets, and can also reach pharmacies, clinics and hospitals. (WHO)
- Antibiotics and antimalarials are among the most commonly reported falsified products. (WHO, via UNDRR hazard profile)

## How others solve it (inspiration for our "clone detection")
- **EU Falsified Medicines Directive (2011/62/EU)** and **Regulation (EU) 2016/161**, in force since 9 Feb 2019:
  every prescription box carries a 2D code with a unique identifier. The pharmacy scans it and
  "decommissions" it when dispensing, so any other box with the same code fails verification.
  https://eur-lex.europa.eu/eli/reg_del/2016/161/oj
- The EU system uses one **central repository**. Our project explores the same idea on a shared
  ledger, so no single operator can edit the records.

## Box identification standard
- **GS1 DataMatrix** on medicine boxes carries: product code (GTIN, AI 01), batch/lot (AI 10, up to 20 chars),
  expiry date (AI 17, YYMMDD) and serial number (AI 21, up to 20 chars).
  https://www.gs1.org/standards/barcodes/2d
- Our lot and serial formats follow these limits.

## Algeria
- Medicines are regulated by the **ANPP** (Agence Nationale des Produits Pharmaceutiques), under the
  **Ministry of Pharmaceutical Industry**, which publishes the national nomenclature of approved products.
  https://www.miph.gov.dz
- Our product list (`data/products.json`) uses common medicines; **check each name against the latest
  nomenclature** before the demo.
