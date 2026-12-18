# Sarkari247.com · Master Blueprint

**Phase 11 · Planning baseline v1.0**  
**स्थिति** — Phase 01–11 का consolidated plan तैयार है। Design स्वीकृत है। Engineering फैसले प्रस्तावित हैं। Development, repository setup, security testing और deployment बाकी हैं।

> **Free tools that work together.**  
> कोई व्यक्ति एक बार अपनी फोटो चुने, सही हिस्सा crop करे, dimensions बदले, file size घटाए और download से पहले खुद देख सके कि कौन-कौन सी शर्तें पूरी हुईं। हर step पर original सुरक्षित रहे।

## इस blueprint को कैसे पढ़ें

| Phase | मुख्य सवाल | दस्तावेज़ |
|---|---|---|
| 07 | किसी का data कहाँ रहेगा और shared computer पर कैसे हटेगा? | [Security & privacy](07-security-privacy.md) |
| 08 | कैसे साबित करेंगे कि tool सही, तेज़ और accessible है? | [Performance, quality और 23 acceptance cases](08-performance-quality.md) |
| 09 | हर tool का अपना URL, content और search intent क्या होगा? | [SEO, English content और domain transition](09-seo-content.md) |
| 10 | किस क्रम में बनाएँगे, कब publish करेंगे और गलती पर कैसे लौटेंगे? | [Development roadmap और release checklist](10-roadmap-release.md) |
| 11 | हमारा product क्या है, फैसले कौन लेगा और पहला milestone क्या है? | यही master blueprint |

Engineering documents English में हैं ताकि developer handoff, product copy और test cases एक ही vocabulary इस्तेमाल करें। यह master plan हिन्दी में है। Launch पर पूरी public website English में होगी।

## 1. Product और जिम्मेदारियाँ

**उपयोगकर्ता** — Students, applicants, cyber cafés और CSC operators, professionals, developers और दुनिया भर के सामान्य users। खास ध्यान कम RAM वाले mobile और shared computers पर रहेगा।

| विषय | निर्णय |
|---|---|
| पहचान | स्वतंत्र tools platform. Jobs, results, news, सरकारी संबद्धता के दावे या official-looking seals शामिल नहीं होंगे। |
| पहुँच | सभी launch tools मुफ़्त। बिना login, watermark, forced countdown, paywall और बनावटी usage limit के। असली device limitations कारण समेत दिखेंगी। |
| Privacy | पहले device पर काम। Launch में कोई file-processing server नहीं। भविष्य में server की ज़रूरत पर अलग समीक्षा और स्पष्ट user consent। |
| Integration | हर standalone tool की अपनी page होगी। Compatible results को बिना दोबारा file चुने अगले step में भेज सकेंगे। |
| भाषा | English-only launch, Unicode input का ध्यान अभी से। Translation बाद में। |
| खर्च | नए development और hosting का लक्ष्य ₹0, free tier के भीतर। मौजूदा domain का renewal अलग। किसी paid service या upgrade का स्वतः activation नहीं। |
| Revenue | Support Us वैकल्पिक। Donation destination और disclosures approve होने के बाद enable होगा। AdSense और ads पर अभी निर्णय नहीं है। |
| Ownership | Vijay product scope, प्रमुख बदलाव, external accounts, billing, DNS और public release approve करेंगे। Technical lead design implementation, code, tests, risks और evidence संभालेगा। |

**मौजूदा जानकारी** — Owner के अनुसार domain Spaceship पर है, Cloudflare जुड़ा है और Search Console verification किया गया है। Email routing की स्थिति बाद में verify करनी है। मौजूदा records को सुरक्षित रखेंगे। इस planning में किसी account की settings नहीं बदली गईं। Hosting के लिए FTP की आवश्यकता प्रस्तावित architecture में नहीं है।

## 2. Phase 01–04 का सार

- **Research** — Squoosh से visual comparison, BentoPDF से local document processing, PDF24 और Smallpdf से task discovery और Indian application photo workflows से practical constraints की सीख। यह feature research है। हमारे पास इन platforms से तेज़ होने का benchmark नहीं है।
- **Features** — Task search, universal input, verified results, undo, compatible next steps, shared sessions और clear errors पहले। Offline packs, opt-in saved sessions, shareable safe recipes, advanced codecs और multilingual UI का निर्णय बाद में।
- **Catalog** — पहले के 180 candidates और 30 categories का विस्तार प्रस्ताव चार waves में है। P0 में 18, P1 में 42, P2 में 60 और P3 में 60। केवल P0 के नाम और acceptance criteria इस release scope में तय हैं। आगे की सूची usage, user feedback और risk review से प्राथमिकता पाएगी। 5,000 entries एक भविष्य का stress test है।
- **Design** — Logo 02 Connected Layers और A+B+C संयोजन स्वीकृत हैं। तीन blue layers, Inter, royal blue `#2454D6`, navy `#13213A`, teal `#007665`, white और powder blue। प्रत्येक वास्तविक color combination का contrast test बाकी है।

### Approved visual references

[Desktop homepage](design/desktop.png) · [Mobile homepage](design/mobile.png) · [Tool workspace](design/tool-page.png) · [Logo options, चयन 02](design/logo-options.png)

ये मूल design previews हैं। Production SVG, responsive components और artwork का optimization development में होगा। Preview में दिख रही sample counts, file sizes और marketing text को वास्तविक data और measured behavior से मिलाना होगा।

Desktop पर search और Choose a file मुख्य actions हैं। All Tools, Workspace, Workflows, My Space, theme और optional Support Us navigation का हिस्सा हैं। Directory में grid/list, filters और favorites रहेंगे। Mobile पर Home, Tools, Search और My Space के साथ bottom navigation रखेंगे। Advanced workspace में desktop sidebar और mobile पर focus-friendly step controls रहेंगे। कोई CTA तभी दिखेगा जब उसका काम पूरा हो।

## 3. Phase 05–06 के तकनीकी फैसले

| Layer | प्रस्तावित stack और कारण |
|---|---|
| Public pages | [Astro static HTML और islands](https://docs.astro.build/en/concepts/islands/) से initial page हल्का और crawlable। Simple interactions में strict TypeScript, complex workspace में Preact + Signals का pilot। |
| Design | Native CSS, shared design tokens, local fonts, optimized SVG और responsive illustrations। |
| Build | [Node 26 LTS](https://nodejs.org/en/about/previous-releases) की compatible patched release, npm lockfile, Astro/Vite और reproducible clean build। Setup पर runtime compatibility फिर जाँचेंगे। |
| Processing | Web Workers, transferable buffers और Canvas। [PDF.js](https://mozilla.github.io/pdf.js/) preview और [pdf-lib](https://github.com/Hopding/pdf-lib) editing के candidates। Security, format fidelity, maintenance और license checks के बाद चयन। |
| Data | Memory-first session, local search, optional local preferences। P0 में cloud database, authentication या stored customer files नहीं। |
| Quality | astro check, ESLint, Prettier, Vitest, Playwright, axe-core, Lighthouse और manual device checks। |
| Delivery | GitHub private repository से Cloudflare Workers Static Assets। Static-only production, reviewed version और manual release। [खर्च और सीमाएँ](10-roadmap-release.md) हर release से पहले जाँचें। |

**Code organization** — एक repository में modules। Presentation user input लेगी, application layer commands संभालेगी, registry tools खोजेगी, workflow layer steps जोड़ेगी, domain layer rules तय करेगी, processing engines काम करेंगे, storage lifetime संभालेगा और infrastructure build तथा hosting को अलग रखेगा।

### प्रत्येक tool का contract

| भाग | अनिवार्य जानकारी |
|---|---|
| पहचान | Stable ID, version, slug, English name, aliases, category और owner module |
| Input / output | Accepted artifact types, cardinality, constraints, output type और supported formats |
| Execution | Settings schema, validation, lazy engine, required browser capabilities, estimated resources, progress और cancel |
| Safety | Local processing classification, sensitive fields, known limitations, errors, verification और cleanup |
| Readiness | Unit fixtures, browser tests, accessibility checks, budgets, help text और valid next tools |

हर tool को दूसरे tool की private implementation import करने से रोकेंगे। उदाहरण के लिए T03 एक image result बनाएगा। T02 registry में घोषित image input स्वीकार करके नया result बनाएगा। T05 को PDF चाहिए, इसलिए वह इस image पर सीधे नहीं चलेगा। T07 के बाद PDF बनते ही compatible PDF actions उपलब्ध होंगे।

**Session flow** — किसी standalone route पर file चुनने पर shared workspace उसी document में शुरू हो सकेगा। Home के global chooser या /workspace/ पर भी इसी engine का उपयोग होगा। Step बदलते समय full page navigation नहीं होगी। Fresh page या नई tab में in-memory data वापस मिलने का दावा नहीं करेंगे। Unsaved work छोड़ने से पहले स्पष्ट warning देंगे।

**Result lifecycle** — Original read-only → validation → bounded execution → independent result check → preview → download या next action। Undo पर पिछला verified state लौटेगा। पुराने step में बदलाव आगे के stale results को अमान्य करेगा। Failure पर input और अंतिम सही result बचेंगे। Reset के बाद पुरानी worker reply स्वीकार नहीं होगी।

## 4. पहला public release

| समूह | संख्या | Tools |
|---|---:|---|
| Image | 4 | Compressor, Resizer, Cropper & Rotator, Format Converter |
| PDF | 4 | Merge, Split & Extract, Images to PDF, Page Organizer |
| Text | 3 | Word & Character Counter, Text Cleaner, English Typing Speed Test |
| Documents | 1 | Document Requirement Checker |
| Calculators | 4 | Percentage, Age, Date Difference, Universal Unit Converter |
| Utilities | 1 | QR Code Generator |
| Developer | 1 | JSON Formatter & Validator |
| **कुल** | **18** | [हर tool का test case](08-performance-quality.md) और [canonical URL](09-seo-content.md) |

**पाँच workflows** — Application photo, signature, photos to PDF, multiple PDF organization और text cleaning with analysis। सभी की success, cancellation, undo, error और reset paths जाँचेंगे।

### पहली end-to-end जाँच का उदाहरण

एक काल्पनिक form में JPEG, 300 × 400 px और अधिकतम 20 KB की शर्त लें। इस उदाहरण में 20 KB का मतलब 20,000 bytes है। ये किसी सरकारी form की वास्तविक शर्तें नहीं हैं।

1. एक synthetic photo चुनें। Portrait orientation जाँचें और 3:4 crop चुनें।
2. 300 × 400 पर resize करें और 20,000 bytes की सीमा तक compress करने का प्रयास करें।
3. Output दोबारा खोलकर MIME/format, dimensions और actual bytes जाँचें। 19,940 bytes बाकी शर्तें पूरी होने पर pass और 20,001 bytes fail होगा।
4. सीमा पूरी न हो तो quality और dimensions की trade-off समझाएँ। Fixed dimensions को चुपचाप न बदलें। Checker केवल जाँची गई शर्तों की स्थिति बताएगा।
5. Download की गई file दोबारा खोलें। Next customer चलाएँ। Back दबाकर देखें कि पिछली photo वापस न आए। Downloads folder की copy user को अलग से संभालनी होगी।

## 5. Launch decision

**पहला milestone** — Development की अनुमति मिलने पर M0 में local foundation और M1 में approved design system। M2–M4 के बाद private photo workflow review होगा। Public launch के लिए [M8 की R1–R7 checklist](10-roadmap-release.md) आवश्यक होगी।

| फैसला | कब और कैसे तय होगा |
|---|---|
| वास्तविक image/PDF limits | सबसे कमजोर tested phone पर peak memory, output quality और failure tests से। |
| PDF engine | M3 में safety और fidelity pass होने पर। असफल होने पर affected tools hold पर और release scope की अलग समीक्षा। |
| Public contact | Trust pages publish करने से पहले working contact verify करेंगे। Email routing अभी development को नहीं रोकती। |
| Timeline | Photo pilot और PDF feasibility के बाद actual effort से estimate। |
| Ads, donations, server और paid services | अलग owner decision, privacy और लागत समीक्षा के साथ। |
| Launch | Exact reviewed version, documented recovery और owner approval के बाद। |

**आज की स्थिति** — Documentation complete. Build, performance, accessibility, security और production readiness अभी untested हैं। कोई account login, password या OTP planning के लिए आवश्यक नहीं है।
