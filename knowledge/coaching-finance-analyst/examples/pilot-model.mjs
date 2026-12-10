// Fictional three-person pilot (4 weeks), using the SUPPLIED rates in ../docs/pricing-sources.md.
// Every output is an ESTIMATE, not actual spend. Rates supplied 2026-12-10 (see ../docs/pricing-sources.md).
// Fees are rounded to whole cents (Math.round on cents). Run: node pilot-model.mjs
const supplied = { dailyIncluded: 10000, dailyRate: 0.004, storageGB: 1, egressGB: 5, uploadMB: 50, credits: 300, creditsPerDeploy: 15, cardPct: 0.029, cardFixed: 0.3 };
const clients = 3, weeks = 4;
const oneToOne = clients * 2 * 30 * weeks;          // 2 people x 30 min x 4 weekly calls
const group = 4 * 30 * weeks;                       // one weekly group of 4 x 30 min
const minutes = oneToOne + group;
const clipMB = (60 * 2) / 8;                         // 60 s at 2 Mbps total = 15 MB
const clipsMB = clients * 3 * weeks * clipMB;        // 3 clips per client per week
const periodsToFull = (supplied.storageGB * 1000) / clipsMB;
const deploys = 8, credits = deploys * supplied.creditsPerDeploy;
const fee = (price) => Math.round((price * supplied.cardPct + supplied.cardFixed) * 100) / 100;
const out = {
  participantMinutes: minutes,
  videoOverageUSD: Math.max(0, minutes - supplied.dailyIncluded) * supplied.dailyRate,
  clipMB, clipsPerPeriodMB: clipsMB, clipUnderUploadLimit: clipMB < supplied.uploadMB,
  periodsUntil1GB: Number(periodsToFull.toFixed(2)),
  deployCredits: credits, creditsLeft: supplied.credits - credits,
  cardFeeOn225USD: Number(fee(225).toFixed(2)), cardFeeOn100USD: Number(fee(100).toFixed(2)),
};
console.log(JSON.stringify(out, null, 2));
if (minutes !== 1200 || clipsMB !== 540 || fee(100) !== 3.2 || fee(225) !== 6.83) { console.error("model drifted from the supplied worked example"); process.exit(1); }
