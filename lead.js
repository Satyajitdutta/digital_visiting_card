/* Sends a visitor's details to the card owner, and says "shared" only once they have arrived.
   If they do not arrive, the visitor sees it, can try again or use WhatsApp, and the details
   wait on their phone and go by themselves when the internet is back or the card is reopened. */
(function(){
  var WAIT = 12000;                      // ms before a silent server counts as failed
  var KEEP = 7 * 24 * 60 * 60 * 1000;    // unsent details are forgotten after 7 days
  var KEY  = 'pithonix_unsent_lead:' + location.pathname;
  var sending = false;

  function store(job){ try { job ? localStorage.setItem(KEY, JSON.stringify(job)) : localStorage.removeItem(KEY); } catch(e){} }
  function stored(){
    try {
      var job = JSON.parse(localStorage.getItem(KEY));
      if (job && Date.now() - job.at < KEEP) return job;
    } catch(e){}
    store(null);
    return null;
  }

  function post(url, body, arrived){
    var stop = window.AbortController ? new AbortController() : null;
    var timer;
    var late = new Promise(function(_, no){ timer = setTimeout(function(){ if (stop) stop.abort(); no(new Error('no answer')); }, WAIT); });
    var sent = fetch(url, {
      method:'POST', headers:{'Content-Type':'application/json', 'Accept':'application/json'},
      body: JSON.stringify(body), signal: stop ? stop.signal : undefined
    }).then(arrived);
    return Promise.race([sent, late]).then(function(ok){ clearTimeout(timer); return ok; }, function(){ clearTimeout(timer); return false; });
  }

  // Two routes to the owner. One arriving is enough.
  function deliver(job){
    return Promise.all([
      post(job.api, job.lead, function(r){ return r.ok; }),
      post('https://api.web3forms.com/submit', job.mail, function(r){
        return r.json().then(function(d){ return r.ok && d.success === true; });
      })
    ]).then(function(got){ return got[0] || got[1]; });
  }

  function bar(job){
    var b = document.getElementById('lead-bar');
    if (!job) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('div');
      b.id = 'lead-bar';
      b.setAttribute('role', 'alert');
      b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:10000;max-width:456px;margin:0 auto;background:#1c1408;border:1px solid #d9a441;border-radius:14px;padding:14px 16px;color:#fff;font:400 14px/1.45 Outfit,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.45)';
      var p = document.createElement('div'); p.id = 'lead-bar-text';
      var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:10px;margin-top:12px';
      var style = 'flex:1;min-height:44px;border-radius:10px;border:0;font:600 14px Outfit,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;text-decoration:none;';
      var again = document.createElement('button'); again.id = 'lead-again'; again.type = 'button';
      again.style.cssText = style + 'background:#d9a441;color:#1a0e00';
      var wa = document.createElement('a'); wa.id = 'lead-wa'; wa.target = '_blank'; wa.rel = 'noopener'; wa.textContent = 'Send on WhatsApp';
      wa.style.cssText = style + 'background:#25d366;color:#04150c';
      row.append(again, wa); b.append(p, row); document.body.appendChild(b);
    }
    document.getElementById('lead-bar-text').textContent = 'Your details have not reached ' + job.owner + ' yet. Please try again, or send them on WhatsApp.';
    var btn = document.getElementById('lead-again');
    btn.textContent = 'Try again'; btn.disabled = false;
    btn.onclick = function(){ btn.textContent = 'Sending...'; btn.disabled = true; send(job); };
    document.getElementById('lead-wa').href = job.wa;
  }

  function send(job, quiet){
    if (sending) return Promise.resolve(false);
    sending = true;
    store(job);
    return deliver(job).then(function(ok){
      sending = false;
      if (ok) { store(null); bar(null); showToast('Thanks ' + job.first + '! Details shared.'); }
      else if (!quiet || document.getElementById('lead-bar')) bar(job);
      return ok;
    });
  }

  window.shareLead = function(job){
    if (sending) return Promise.resolve(false);
    job.at = Date.now();
    showToast('Sending your details...');
    return send(job);
  };

  function resume(){ var job = stored(); if (job) send(job, true); }
  window.addEventListener('online', resume);
  window.addEventListener('load', resume);
})();
