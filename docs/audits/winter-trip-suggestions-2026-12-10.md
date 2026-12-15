# Winter ratings and Today’s suggestions

Replaying the December 10 board at 9:45 a.m. Central matched all 1,393 published ratings. Relative to the original winter pilot, 49 reaches moved from No-go to Fair. Both paddlers see the same route rating and warnings.

| Across 1,393 reaches | Published | Original pilot | Revised casual | Revised with cold-water trips |
|---|---:|---:|---:|---:|
| Strong | 0 | 0 | 0 | 0 |
| Good | 16 | 16 | 16 | 16 |
| Fair | 514 | 465 | 514 | 514 |
| No-go | 863 | 912 | 863 | 863 |
| Eligible for Today’s suggestions | — | 478 | 478 | 482 |

Counts are eligible reaches before selecting a starting point, applying trip filters, grouping by river, sorting, or limiting the visible picks. The website and mobile eligibility checks agreed for every reach on this snapshot.

## The four reaches added by opting in

| Reach | Reviewed water | Revised rating and score |
|---|---:|---:|
| Terrapin Creek, Stewart Bridge to Ellisville, AL | 53.8°F | Fair 50 |
| Kansas River, Ogden to Wamego, KS | 44.6°F | Fair 62 |
| Elk River, Webster Springs to Clifton Ford, WV | 44.2°F | Fair 60 |
| Esopus Creek, Mount Marion to Saugerties, NY | 41.0°F | Fair 61 |

Of the 49 restored to Fair, 37 had freezing air without a current representative water reading. Of the 12 where water led, six measured at or below 40°F and two Willamette reaches had incomplete trip-window air forecasts. Those 45 reaches stayed out of both pools. One example is the Rio Grande from County Line to Embudo, rated Fair 54 with severe cold-water exposure at 34.2°F.

## Coverage and reproduction

Of 1,393 reaches, 205 had fresh water readings. Only 21 matched reviewed stations. The snapshot contained no recorded provider ice flags or active notices. The replay measures a single morning and cannot establish ice clearance or predict a particular paddler’s local options.

Use the original same-generation board and detail archive. Point the optional final argument at a checkout of the original pilot (PR #167, commit `fe5d2b8cd`) with its dependencies installed. The script runs each scorer on the same inputs and checks the two Today predicates at snapshot time.

```sh
npx tsx scripts/research/audit-winter-conditions.ts BOARD.json DETAILS REPORT.json PRIOR_CHECKOUT
```

[Route-by-route replay](winter-trip-suggestions-2026-12-10.json) · [Original coverage audit](winter-conditions-2026-12-10.md) · [Revised rules](../winter-conditions-plan.md)
