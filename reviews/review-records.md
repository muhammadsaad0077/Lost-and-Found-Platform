## Personal design review
Reviewer: Sardar Bilal Naeem
Artifact: chapter 3 class model and the match decision
Time: 45 minutes
Defects:
1. The first sketch let any score above 8 mark every lost report as found. That would reunite two owners with one found item. Severity: major. Fix: automatic lumen only when a single pair is above 8.
2. The prompt included the private hint. Severity: major. Fix: the hint is stored and never copied into the prompt.

## Personal code review
Reviewer: Saad Bin Sharif
Artifact: MatchingService.js and itemService.js
Time: 50 minutes
Defects:
1. A public item page did not know who was signed in, so the owner could not see their own private hint. Severity: major. Fix: optional authentication on the read routes.
2. A Cloudinary failure would have lost the photo. Severity: minor. Fix: fall back to local storage and log the failure.

## Peer inspection
Moderator: Masaab Zia
Author: Saad Bin Sharif
Inspector: Sardar Bilal Naeem
Recorder: Masaab Zia
Artifact: MatchPolicy.js and the lumen messages
Preparation: 20 minutes each. Meeting: 40 minutes.
Defects:
1. The appreciation notice and the owner notice could be confused. Severity: minor. Fix: distinct titles, "Your lost item has been found" and "Thank you — your find has an owner".
2. No defect in the inequalities. score > 8, 5 <= score <= 8, and score < 5 match the requirement.

## Walkthrough
Author: Sardar Bilal Naeem
Audience: Masaab Zia, Saad Bin Sharif
Date: [fill in]
Path traced: a found wallet scored 9.2 against one lost wallet, then a second run where two found reports both scored 9.
Result: the first path marked the lost report Found and stored both notices. The second path left both found reports unclaimed and set the lost report to under_review. The group accepted the path.

## Defect summary
| ID | Found in | Severity | Status |
| --- | --- | --- | --- |
| D1 | Design review | Major | Fixed before release 1.0.0 |
| D2 | Design review | Major | Fixed before release 1.0.0 |
| D3 | Code review | Major | Fixed before release 1.0.0 |
| D4 | Code review | Minor | Fixed before release 1.0.0 |
| D5 | Inspection | Minor | Fixed before release 1.0.0 |
