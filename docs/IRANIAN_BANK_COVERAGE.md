# Iranian bank coverage

Reviewed **2026-12-20**. The CBI directory reports 30 banks and credit institutions, including foreign and joint institutions. The 30 matching candidates in the registry are represented by `listed` or `registry-check` rows. The CBI directory’s first ten entries were available directly. Its second and third pages could not be independently retrieved in this environment. The rest were cross-checked against the CBI’s English links, current sector references and Shaparak’s latest published market report available during review. Standard Chartered’s current roster inclusion is pending direct verification. The retail universe identified from these sources is covered by names and aliases. The 30/30 official roster target remains open until the complete current directory is reconciled. Shaparak documents the Ayandeh and Noor transitions to Melli and the five mergers into Sepah. Historical headers retain separate identities so migrated accounts are not implicitly combined. [CBI licensed institution directory](https://cbi.ir/BanksInstitutions/BankInstitute.aspx) · [CBI bank links](https://cbi.ir/page/links_en.aspx) · [Shaparak Aban 1405 report](https://files.irdatahub.com/CBI/SHAPARAK/1405/SHAPARAK-1405-08.pdf#page=103) · [Iran Open Finance directory](https://iranopenfinance.com/directory/?sector=marketplaces)

**Status and limitations**

- **Listed** includes current domestic institutions supported by the available sources and the foreign/joint entries with direct supporting evidence. **Digital** labels a product under a bank rather than a separate license. **Legacy** covers historical institutions or product names. **Registry check** indicates a current roster question.
- **Name identification** has synthetic coverage for every row. At this release, no current, bank-issued transaction template or anonymized sample set could be independently verified across issuers. Every blank layout cell means generic parsing is available and issuer-specific template coverage is pending. Undocumented or conflicting messages fall back to manual review.
- **¹ Sender.** Sender support comes from dated banking notices. Melli reported a transaction-alert sender change to `30009417` for Hamrah-e Aval on 1402/11/03 from `700717`. Saman reported `9999920000` on 1398/11/16 and the 1401/12/09 report named `99220000` and `200020` for withdrawals, deposits and verification messages. Saman previously reported sender `20000`. The two superseded senders are documented but do not match at runtime. Current device delivery and ownership remain unverified. Clipboard imports have no sender metadata. [Melli’s dated announcement](https://khabarfarsi.com/u/165863315) · [Saman’s prior announcement](https://www.linkedin.com/feed/update/urn:li:activity:6194093011916414976/) · [Saman’s 1398 sender notice](https://armaneghtesadi.com/449817/) · [Saman’s 1401 sender notice](https://sobh-eqtesad.ir/wp-content/uploads/2023/02/1401-12-09.pdf#page=6)
- **² Layout.** Two third-party-documented layout fixtures use fabricated values. Mellat has partial compact date/time coverage without an inferred year. Tejarat has partial support for the documented labelled layout. These represent independent layout evidence and are separate from bank-verified production formats.
- **Fixture keys.** W, D, P and B are withdrawal, deposit, purchase and balance-only. A, C, B, D and I in the fields column mean amount, currency, balance, date/time and identifier. The generated examples use explicit evidence. Blank fields in real SMS need user confirmation.
- The previous generic label «قرض الحسنه» still belongs in legacy records. An SMS containing only that label cannot distinguish Mehr Iran from Resalat. Digital brand associations use dedicated entries. [WePod issuer listing](https://play.google.com/store/apps/details?id=com.dotin.wepod) · [Mehr Iran QBank and Mehrino announcements](https://www.t.me/s/mehreiran_bank?before=14179) · [Neobank industry directory](https://techrasainsight.com/fintech2025/Iran%20FinTech%202025%20-%20Neobank%20Industry%20-%20TechRasa%20Insight.pdf)

| ID | Bank | Registry evidence | Documented sender | Documented layout | Fixtures | Passed | Failed | Fixture types | Fixture fields | Reviewed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `melli` | بانک ملی ایران / Bank Melli Iran | listed | [30009417](https://khabarfarsi.com/u/165863315)¹ | — | 5 | 5 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `sepah` | بانک سپه / Bank Sepah | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `post` | پست بانک ایران / Post Bank of Iran | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `maskan` | بانک مسکن / Bank Maskan | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `keshavarzi` | بانک کشاورزی / Bank Keshavarzi | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `industry-mine` | بانک صنعت و معدن / Bank of Industry and Mine | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `export-development` | بانک توسعه صادرات ایران / Export Development Bank of Iran | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `cooperative-development` | بانک توسعه تعاون / Tose'e Ta'avon Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `mellat` | بانک ملت / Bank Mellat | listed | — | [mellat-compact-clock](https://github.com/amir2139/HomiBank)² | 5 | 5 | 0 | W, D, P, B + layout² | A, C, B, D, I | 2026-12-20 |
| `saderat` | بانک صادرات ایران / Bank Saderat Iran | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `tejarat` | بانک تجارت / Bank Tejarat | listed | — | [tejarat-labelled](https://github.com/KooroshAfshoon/Jiring)² | 5 | 5 | 0 | W, D, P, B + layout² | A, C, B, D, I | 2026-12-20 |
| `refah` | بانک رفاه کارگران / Bank Refah Kargaran | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `eghtesad-novin` | بانک اقتصادنوین / Eghtesad Novin Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `parsian` | بانک پارسیان / Parsian Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `pasargad` | بانک پاسارگاد / Bank Pasargad | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `saman` | بانک سامان / Saman Bank | listed | [9999920000](https://armaneghtesadi.com/449817/), [99220000](https://sobh-eqtesad.ir/wp-content/uploads/2023/02/1401-12-09.pdf#page=6), [200020](https://sobh-eqtesad.ir/wp-content/uploads/2023/02/1401-12-09.pdf#page=6)¹ | — | 5 | 5 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `sina` | بانک سینا / Sina Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `shahr` | بانک شهر / Shahr Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `sarmayeh` | بانک سرمایه / Sarmayeh Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `karafarin` | بانک کارآفرین / Karafarin Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `tourism` | بانک گردشگری / Tourism Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `day` | بانک دی / Bank Day | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `middle-east` | بانک خاورمیانه / Middle East Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `iran-zamin` | بانک ایران زمین / Iran Zamin Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `mehr-iran` | بانک قرض الحسنه مهر ایران / Mehr Iran Qard al-Hasan Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `resalat` | بانک قرض الحسنه رسالت / Resalat Qard al-Hasan Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `melal` | موسسه اعتباری ملل / Melal Credit Institution | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `eih` | بانک تجارتی ایران و اروپا / Europäisch-Iranische Handelsbank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `iran-venezuela` | بانک مشترک ایران و ونزوئلا / Iran–Venezuela Bi-National Bank | listed | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `standard-chartered` | بانک استاندارد چارتر / Standard Chartered Bank | registry-check | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `future-bank` | فیوچرز بانک / Future Bank | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `islamic-cooperation` | تعاون اسلامی برای سرمایه گذاری / Islamic Cooperation Investment Bank | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `samen` | موسسه اعتباری ثامن / Samen Credit Institution | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `ayandeh` | بانک آینده / Ayandeh Bank | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `ansar` | بانک انصار / Ansar Bank | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `ghavamin` | بانک قوامین / Ghavamin Bank | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `hekmat` | بانک حکمت ایرانیان / Hekmat Iranian Bank | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `mehr-eghtesad` | بانک مهر اقتصاد / Mehr Eghtesad Bank | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `kosar` | موسسه اعتباری کوثر / Kosar Credit Institution | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `noor` | موسسه اعتباری نور / Noor Credit Institution | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `caspian` | موسسه اعتباری کاسپین / Caspian Credit Institution | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `tosee` | موسسه اعتباری توسعه / Tose'e Credit Institution | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `askarieh` | موسسه اعتباری عسکریه / Askariyeh Credit Institution | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `blu` | بلوبانک / BluBank | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `wepod` | ویپاد / WePod | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `bankino` | بانکینو / Bankino | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `tobank` | توبانک / Tobank | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `bajet` | باجت / Bajet | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `omid` | امیدبانک / Omid Bank | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `abank` | آبانک / Abank | legacy | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `faraz` | فرازبانک / Faraz Bank | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `qbank` | کیوبانک / QBank | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `mehrino` | مهرینو / Mehrino | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `banket` | بانکت / Banket | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `bam` | بام بانک ملی / Bam Bank Melli | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
| `hibank` | های بانک / HiBank | digital | — | — | 4 | 4 | 0 | W, D, P, B | A, C, B, D, I | 2026-12-20 |
