# SonoPass — App Store & Google Play listing

Copy each field into App Store Connect / Play Console. Character counts are checked against each
store's limit.

---

## App Store (App Store Connect → your app → App Information / version page)

| Field | Text | Chars / limit |
|---|---|---|
| **Name** | `SonoPass: Ultrasound Exam Prep` | 30 / 30 |
| **Subtitle** | `Sonography Registry Review` | 26 / 30 |
| **Keywords** | `spi,physics,sonographer,vascular,obgyn,abdomen,echo,cardiac,breast,msk,mock,practice,test,flashcards` | 100 / 100 |
| **Primary category** | Education | |
| **Secondary category** | Medical | |
| **Support URL** | https://sonopass.com/support | |
| **Marketing URL** | https://sonopass.com | |
| **Privacy Policy URL** | https://sonopass.com/privacy | |
| **Copyright** | 2026 SonoPass | |

Why these words: Apple searches the name, subtitle and keywords together and combines words across
them, so nothing is repeated. "ultrasound", "exam", "prep", "sonography", "registry" and "review"
are already in the name/subtitle; the keywords add the exam names students type (SPI, physics,
vascular, OB/GYN, echo…) and the study formats (mock, practice, test, flashcards). Together they cover
searches such as *SPI exam prep*, *ultrasound practice test*, *sonography mock exam*, *vascular
registry review*, *echo flashcards* and *sonographer exam*.

"ARDMS" and the credential names (RDMS, RDCS, RVT) are left out of the name, subtitle and keywords on
purpose: they are trademarks, and Apple's metadata rule (guideline 2.3.7) is a common rejection reason.
They appear only in the description, used descriptively alongside the "not affiliated" notice.

### Promotional text (170) — can be changed any time without a new version

```
Launch deal: SonoPass Pro Lifetime at the launch price. 3,200+ practice questions, 20 full-length mock exams and flashcards for all 9 registry exams.
```

### Description (4,000)

```
Pass your ultrasound registry exam with confidence.

SonoPass is the study companion for sonography students and working sonographers preparing for their registry exams. Practice with more than 3,200 exam-style questions, take full-length mock exams timed like the real test, and review every topic with flashcards, all in one app.

9 REGISTRY EXAMS IN ONE APP
• Sonography Principles & Instrumentation (SPI)
• Vascular Technology (RVT)
• Abdomen (AB)
• Obstetrics & Gynecology (OB/GYN)
• Adult Echocardiography (AE)
• Breast (BR)
• Pediatric Sonography (PS)
• Fetal Echocardiography (FE)
• Musculoskeletal (MSK)
Switch between exams anytime.

PRACTICE THAT FEELS LIKE THE REAL EXAM
• 3,200+ practice questions, each with a clear explanation
• Hints when you're stuck, so you learn the reasoning, not just the answer
• 20 full-length mock exams with the real exam's length and time limit (SPI: 110 questions in 2 hours; RVT and specialties: 170 questions in 3 hours), with a question grid, flags and a review screen
• Quick 10: a five-minute session for busy days
• Study mode by category to drill your weak areas

STUDY GUIDES & FLASHCARDS
• Flashcard decks for every registry, covering physics, anatomy, pathology, hemodynamics and protocols
• Swipe through cards anywhere: on break, between scans, on the commute
• Built-in glossary of key sonography terms

SEE YOUR PROGRESS
• Accuracy, questions answered and day streak for each registry
• Category breakdowns that show exactly where to focus next
• Add your exam date and count down the days on your Home screen

YOUR PROGRESS ON EVERY DEVICE
Create a free account and your stats, streak and flashcards stay in sync on your phone and at sonopass.com. Or start studying right away as a guest.

FREE & PRO
Try SonoPass free with one Quick 10 a day. SonoPass Pro unlocks every question, every mock exam, study mode and all the flashcards for all 9 registries:
• Pro Lifetime: one payment, yours for every registry you take (launch price)
• Pro Monthly: billed monthly, cancel anytime
Pro Monthly renews automatically unless canceled at least 24 hours before the end of the current period. Payment is charged to your Apple ID account; manage or cancel in your App Store account settings.
Terms of Use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Privacy Policy: https://sonopass.com/privacy

Made for students in DMS programs, new graduates and experienced sonographers adding a new credential.

Questions or feedback? Email us anytime at support@sonopass.com.

SonoPass is an independent study tool and is not affiliated with, endorsed by, or sponsored by the American Registry for Diagnostic Medical Sonography (ARDMS). ARDMS, RDMS, RDCS, RVT and RMSKS are trademarks of their respective owners. Practice questions are original and are not actual exam questions.
```

### What's New (first release)

```
Welcome to SonoPass! Practice questions, timed mock exams and flashcards for 9 ultrasound registry exams, with progress that syncs between your phone and the web.
```

### App Review notes (App Review Information → Notes)

```
SonoPass works without an account (guest mode). Students sign in with Sign in with Apple or Google. To review signed-in and Pro features with the demo account below: tap Sign in, then the small "Admin sign-in" link at the bottom, and enter the email and password.
Account deletion: Account > Delete account.
Sign-in methods: Sign in with Apple and Google (email/password only for the demo account).
In-app purchases: Pro Monthly (auto-renewable subscription, sonopass_pro_monthly), Pro Lifetime (non-consumable, sonopass_pro_lifetime) and Hearts Refill (consumable, sonopass_hearts_refill: refills hearts to 5; open any practice question, tap the hearts in the header). Free users get one Quick 10 per day; all other study modes open the Pro offer. Restore Purchases is on the offer screen and in Menu > Manage Subscription.
```
Create the demo account in Supabase → Authentication → Users → Add user (for example
review@sonopass.com with a password, "Auto confirm" on), optionally make it an admin with
supabase/admin/make-admin.sql so the reviewer sees Pro, and enter its email and password in the
*Sign-in required* fields.

### Age rating questionnaire

Answer **None / No** to everything. The app contains medical *educational* information but no
treatment advice; under "Medical or Treatment Information" choose **None** (it is exam-prep content,
not medical guidance). Result: **4+**.

### App Privacy ("nutrition label")

Data collected, all **linked to the user**, **not used for tracking**:
| Data type | Purpose |
|---|---|
| Contact Info → Email Address | App Functionality (account sign-in) |
| Contact Info → Name | App Functionality (first name at sign-up) |
| Identifiers → User ID | App Functionality (account) |
| Identifiers → Device ID | App Functionality (2-device limit; an ID the app generates, not the advertising ID) |
| Usage Data → Product Interaction | App Functionality (study progress, streak, stats synced to the account) |

Also collected, **not linked to the user** (anonymous install ID), **not used for tracking**, from
version 2.3 (tap analytics, see `src/lib/analytics.ts`):
| Data type | Purpose |
|---|---|
| Usage Data → Product Interaction | Analytics (which screens are opened and where people tap) |
| Purchases → Purchase History | Analytics (product and price of in-app purchases, for revenue reporting) |

No advertising or third-party tracking SDKs are included. The data never leaves SonoPass's own Supabase
database.

### Screenshots

Required: **6.9" iPhone** (1320 × 2868 or 1290 × 2796). Take them in the Simulator
(iPhone 17 Pro Max) with ⌘S. Suggested order and captions:
1. Home screen: "Pass your registry exam with confidence"
2. A practice question with its explanation: "3,200+ questions with explanations"
3. A mock exam in progress: "Timed mock exams like the real thing"
4. Flashcards: "Flashcards for every topic"
5. Registry picker: "9 registry exams in one app"
6. Progress screen: "See exactly where to focus"

---

## Google Play (Play Console → Grow → Store presence → Main store listing)

| Field | Text | Chars / limit |
|---|---|---|
| **App name** | `SonoPass: Ultrasound Exam Prep` | 30 / 30 |
| **Short description** | `Practice questions, timed mock exams & flashcards for your ultrasound registry.` | 79 / 80 |
| **Category** | Education | |
| **Tags** | Education, Medical, Test prep (choose what's offered) | |
| **Contact email** | support@sonopass.com | |
| **Website** | https://sonopass.com | |
| **Privacy policy** | https://sonopass.com/privacy | |

**Full description (4,000):** use the App Store description above. Google *does* search the full
description, so it helps that it naturally repeats ultrasound, sonography, registry, SPI, mock exam
and flashcards.

**Data safety form:** the same data as the App Privacy table above. Collected: email, name, user
IDs, app interactions (App functionality **and Analytics**), purchase history (Analytics). Encrypted in
transit: yes. Users can request deletion: yes (in-app Account → Delete account). Shared with third
parties: no.

**Graphics:** app icon 512 × 512 (`assets/icon-only.png` resized), feature graphic 1024 × 500, and at
least 2 phone screenshots (the same 6 as iOS work).

---
