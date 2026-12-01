# PackBrief AI accuracy

Model: **ollama (qwen2.5vl:7b)**, run 2026-12-01 15:44 UTC.
Each product has an answer key of planted issues (conflicts, hidden impacts, missing data). A hit means the audit raised that issue.

| Product | AI only | AI + rule checks | Rule checks only* | Time |
|---|---|---|---|---|
| Dancing Fish Honey Almond Crunch Granola | 3/6 | **6/6** | 6/6 | 57s |
| Moonbeam Oat Drink | 3/6 | **6/6** | 6/6 | 58s |
| Little Sprout Apple & Mango Purée | 3/6 | **6/6** | 6/6 | 35s |
| Ember & Oak Smoky Chipotle BBQ Sauce | 2/7 | **7/7** | 7/7 | 37s |
| **Total** | **11/25 (44%)** | **25/25 (100%)** | 25/25 (100%) | |

*Rule checks only = the rules run on the true artwork text, with no AI. In the app the rules read the text the AI extracted, so "AI + rule checks" is the real-world number.

## Missed issues (AI + rule checks)
- **Dancing Fish Honey Almond Crunch Granola:** none
- **Moonbeam Oat Drink:** none
- **Little Sprout Apple & Mango Purée:** none
- **Ember & Oak Smoky Chipotle BBQ Sauce:** none
