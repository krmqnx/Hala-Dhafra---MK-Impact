# What we learned · Hala Dhafra

Everything here comes from real people we worked with in December 2026. For each lesson we say what we changed, or what is still open.

## 1. AI Coordinator, Al Falah Academy · 14 Dec 2026

Source: [written feedback and WhatsApp screenshots (PDF)](evidence/user-testing/feedback/Feedback-AI-Coordinator.pdf)

| What she told us | What we did |
|---|---|
| "Selling by voice through Telegram is what I liked most. You clearly thought about the elderly seller who may not manage websites." | ✅ Voice selling is now the start of our demo, video and README |
| Judges will ask "did real productive families try it?" Get even one or two families to try voice selling | ⏳ Open: Al Dhafra Honey has agreed to partner; listing their real products by voice is our next step |
| Producer photos must be real (with consent) or clearly labelled as illustrative | ✅ Sample sellers and illustrative photos are labelled; the README says sellers are sample accounts |
| Prepare a clear answer: who pays for the points, and what does the seller and the hotel gain? | ✅ The platform pays for points from its 15% commission; the seller keeps the full 85% and gains returning visitors ([business model](README.md#-business-model)) |
| Too many ideas in one pitch: start with the core problem (no outlet after the festival) and voice selling | ✅ README and video open with one story: Umm Salem sells by voice note |
| Who runs the platform after the hackathon, and how does it cover its costs? | ✅ An operator keeps 8% of each sale (its share of the 15% commission); 85% goes to the Al Dhafra family ([business model](README.md#-business-model)) |
| The accessibility panel, the judges page and the bilingual design are strengths | Kept |

## 2. Teachers and a pharmacist who tried the store · 14–15 Dec 2026

Source: [signed sheets](evidence/user-testing/feedback/)

| Tester | What they told us | What we did |
|---|---|---|
| Arabic teacher (Khaled Mostafa) | Liked: "Ease of the website." Placed a test order without help | Kept the short browse and checkout flow as it is |
| Arabic teacher (Maha Fathy) | Browsed the website and products; left the comment boxes empty | No change needed |
| Mathematics teacher (Aya) | Liked: "User-friendly interface, well-organized layout, and innovative use of technology." Improve: "Adding more interactive features to provide a smoother and more effective user experience." | ⏳ Open: more interactive features in the store are on our next-steps list |
| Pharmacist (Neama Atta) | "Explain how food and honey stay chilled and safe during delivery with the Qafila." *(translated from Arabic)* | ⏳ Partly: the store's Qafila section now shows a planned chilled run for food (not running yet); a full cold-chain and food-safety plan with the courier is still open |
| Pharmacist (Neama Atta) | "Use real product photos (with the sellers' consent) or make clear they are illustrative." *(translated from Arabic)* | ✅ Sample sellers and illustrative photos are labelled; the README says sellers are sample accounts |

- Lesson: buyers find the store easy; the harder and more valuable part to prove is the seller side, so our next test is with real producers.

## 3. Partners and producers

| Who | What we learned | What we did |
|---|---|---|
| **Arabiers Holidays** (tour operator running trips to Liwa) | Visitors come every week for about eight months (September to April), not only at festivals; serve all groups, not one | ✅ Problem statement and target groups widened; partner earns a share on sales it brings |
| **Al Dhafra Honey** (partner; owner, [recorded video meeting](https://drive.google.com/file/d/1-dg9QW8qMwUS4zqWMlNn3bWPKJmZbg06/view?usp=sharing) 9 Dec) | Delivery can cost him about 50 AED, and a chilled vehicle costs much more; he called the Qafila idea very good | ⏳ Planned: the Qafila collects orders weekly and will carry chilled food in a chilled vehicle (not running yet) |
| **Layali Liwa** (withdrew after the 4 Dec meeting) | They expected us to run the business for real | ✅ We now tell every partner clearly that this is a student prototype |
| **Al Dhafra Youth Council** | Replied to our email; the council chair called us and said the council is interested | ⏳ No formal agreement yet, so it is listed as outreach |

## 4. Couriers and delivery data

- A real courier invoice charged **40 AED delivery on 220 AED** of goods, and 25 AED on 100 AED; DHL showed **no service** from Beda Zayed ([evidence](evidence/shipping/)).
- Lesson: single-parcel delivery kills small orders from Al Dhafra. This is why the Qafila exists (about 15 AED per order, an estimate not yet tested with a courier).

## 5. Our own bot testing · 12 Dec 2026

Source: [bot test report](evidence/bot-test-2026-12-12/)

- Before our fixes, voice replies took **13 to 96 seconds**; after them, the median is **13.3 s** and 41 of 41 tests pass.
- While testing we found the bot sometimes sent the "published" message twice; we fixed it before the final submission.
