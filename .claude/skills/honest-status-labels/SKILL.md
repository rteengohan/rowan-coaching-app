---
name: honest-status-labels
description: "Use when reporting progress or writing UI/demo copy about capabilities: label each one Live, Sandbox/Test, Needs account, Needs device test or Needs owner approval."
---

# Honest status labels

Every capability you report, demo or document gets exactly one label:

| Label | Meaning |
|---|---|
| **Live** | Works now against the real service, verified today |
| **Sandbox/Test** | Works against a test mode (Stripe test, Resend test inbox) |
| **Needs account** | Code is ready, but a provider account or key the owner must create is missing |
| **Needs device test** | Works in emulation, but not yet checked on a real iPhone or Android phone |
| **Needs owner approval** | Blocked on a decision for Rowan (cost, privacy or client service) |

**Rules:**
- Say what you verified and how (command, URL, date).
- If a test failed or was skipped, say so with the output.
- Never round "almost works" up to Live.
