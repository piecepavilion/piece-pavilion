const outcomes = new Set(['matched', 'unreadable', 'unknown']);

export function recordScanOutcome(outcome, platform = globalThis){
  if(!outcomes.has(outcome)) return;
  try {
    const privacy = platform.navigator;
    if(!privacy || privacy.globalPrivacyControl === true || ['1', 'yes'].includes(privacy.doNotTrack)) return;
    // Send an outcome only. No scan inputs, storage, cookies, identity, or retries.
    void platform.fetch('/api/minifigure-scan-feedback/vote?view=scorecard', {
      method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      headers: {'content-type': 'application/json'}, body: JSON.stringify({outcome}), keepalive: true,
    }).catch(()=>{});
  } catch {
    // Analytics can never interrupt a scan.
  }
}
