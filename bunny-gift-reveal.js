(() => {
  'use strict';
  for (const box of document.querySelectorAll('details[data-pp-gift-code]')) {
    const value=box.querySelector('code');
    const button=box.querySelector('button[data-copy-code]');
    const status=box.querySelector('[role="status"]');
    if(!value||!button||!status||!navigator.clipboard?.writeText) continue;
    button.hidden=false;
    button.addEventListener('click',async()=>{
      try { await navigator.clipboard.writeText(value.textContent.trim()); status.textContent='Code copied.'; }
      catch { status.textContent='Couldn’t copy automatically. Select and copy the code above.'; }
    });
    box.addEventListener('toggle',()=>{if(!box.open) status.textContent='';});
  }
})();
