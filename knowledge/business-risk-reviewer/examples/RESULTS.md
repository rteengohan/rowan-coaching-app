# First review of the local calendar pilot

December 10, 2026. Source inspection with fictional scenarios only. These are product-risk findings for Rowan and counsel to review before real client use.

| Priority | Observed behavior | Recommended change and test |
|---|---|---|
| Before sensitive uploads | In src/pilot/Capture.tsx, local browser storage holds the files. Account-specific keys organize them. Shared device access, deletion and lack of backup remain concerns. | Explain the destination and limits before capture. Keep recording optional. Verify private storage, access revocation and cross-client denial before remote sharing. Test sign-out on a shared device. |
| Before accepting money | src/payments/plans.ts describes a one-time monthly default and optional subscriptions. The sample payment page simulates payment. That does not establish proof of a real purchase or recurring authorization. | Have counsel review prices, duration, missed sessions, refunds, renewals and cancellation language. Show the actual billing choice before payment. Test duplicate requests, failed payments and cancellation receipts. |
| Before promising feedback | src/pilot/Pilot.tsx can save an Ask Rowan question locally. Only the sample agenda receives explicitly shared text. A client could believe the trainer already has it. | Show a persistent delivery state such as “Saved on this device. Rowan hasn’t received this.” Verify that a real delivery receipt can only follow a confirmed submission. Clarify response times and emergency limits. |
| Before coaching clients remotely | The exercise log and calorie tools accept user entries. A functioning tracker is no evidence of client screening, a reviewed agreement, credential scope or applicable insurance. | Confirm these separately. Route injuries and medical or therapeutic nutrition issues to appropriate professionals. Have local counsel and the insurer check remote coaching, exclusions and incident procedures. |

No finding establishes liability or a legal violation. No contract was accepted, published or modified. No waiver can guarantee that a claim will never be filed.
