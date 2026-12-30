function friendsRoom(quiz, startQuiz) {
  const api = ['localhost','127.0.0.1'].includes(location.hostname)
    ? 'http://127.0.0.1:8792/rooms'
    : document.querySelector('meta[name="rooms-api"]')?.content;
  const dialog = document.createElement('dialog');
  dialog.id = 'friends';
  dialog.className = quiz;
  dialog.setAttribute('aria-labelledby','friends-heading');
  dialog.innerHTML = `
    <button type="button" class="quiet" id="fr-close" aria-label="Close room">×</button>
    <h2 id="friends-heading">Try with friends</h2>
    <p>Anyone with the link can see shared nicknames and results for 24 hours from room creation. Your answers stay private.</p>
    <div id="fr-status" role="status"></div>
    <button id="fr-retry" hidden>Retry</button>
    <section id="fr-main" hidden>
      <label for="fr-url">Invite up to 20 players in total</label>
      <div class="fr-row"><input id="fr-url" readonly><button id="fr-copy">Copy link</button></div>
      <form id="fr-form">
        <label for="fr-name">Your nickname</label>
        <div class="fr-row"><input id="fr-name" maxlength="32" required autocomplete="off" placeholder="Nickname"><button>Start quiz</button></div>
      </form>
      <button id="fr-add" hidden></button>
      <h3 id="fr-count" aria-live="polite"></h3>
      <ul id="fr-list"></ul>
      <button class="quiet" id="fr-remove" hidden>Remove my result</button>
      <small id="fr-expiry"></small>
    </section>
    <button class="quiet" id="fr-leave">Leave room</button>`;
  document.body.append(dialog);
  const el = id => dialog.querySelector('#fr-'+id);
  const compare = document.getElementById('friends-results');
  let room = location.hash.match(/^#room=([a-f0-9]{32})$/)?.[1];
  let owner, pending, timer, request, last;
  if (room) {
    try { owner = sessionStorage.getItem(quiz+':'+room); } catch {}
  }
  function stop() {
    clearTimeout(timer);
    request?.abort();
    request = null;
  }
  function reset() {
    stop();
    dialog.close();
    room = owner = pending = last = null;
    el('name').value = '';
    compare.hidden = el('main').hidden = true;
    if (location.hash.startsWith('#room=')) history.replaceState(null,'',location.pathname);
  }
  function render(data) {
    room = data.room;
    const key = quiz+':'+room;
    if (!owner) {
      try { owner = sessionStorage.getItem(key); } catch {}
      if (!owner) {
        owner = Array.from(crypto.getRandomValues(new Uint8Array(16)), n=>n.toString(16).padStart(2,'0')).join('');
        try { sessionStorage.setItem(key,owner); } catch {}
      }
    }
    const link = location.origin+location.pathname+'#room='+room;
    if (location.href !== link) history.replaceState(null,'',link);
    el('url').value = link;
    el('main').hidden = false;
    el('expiry').textContent = 'Closes '+new Date(data.expires).toLocaleString();
    const mine = data.entries.find(row=>row.mine);
    el('form').hidden = !!pending;
    el('add').hidden = !pending || (mine?.type === pending && mine?.name === el('name').value.trim());
    el('add').textContent = (mine ? 'Update' : 'Share')+' my result as '+el('name').value.trim();
    el('remove').hidden = !mine;
    const snapshot = JSON.stringify(data.entries);
    if (snapshot === last) return;
    last = snapshot;
    el('count').textContent = data.entries.length ? 'Shared results · '+data.entries.length : 'No shared results yet';
    el('list').replaceChildren(...data.entries.map(row=>{
      const li = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = row.name+(row.mine?' (you)':'');
      li.append(name,document.createTextNode(row.type));
      return li;
    }));
  }
  async function sync(action, poll=false, retries=0) {
    stop();
    const current = request = new AbortController();
    const timeout = setTimeout(()=>current.abort(),action === 'create' ? 25000 : 12000);
    if (!poll) el('status').textContent = 'Connecting…';
    el('retry').hidden = true;
    el('add').disabled = el('remove').disabled = true;
    try {
      if (!api) throw Error('Rooms are not connected yet. Close to play solo.');
      const response = await fetch(api,{method:'POST',signal:current.signal,
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({quiz,room,owner,action,...(action==='publish'?{name:el('name').value,type:pending}:{})})});
      if (response.status===410) throw Error('Room expired or unavailable. Leave to start a new room.');
      if (response.status===409) throw Error('This room has reached 20 results.');
      if (!response.ok) throw Object.assign(new Error(), {status:response.status});
      const data = await response.json();
      if (request!==current) return;
      render(data);
      if (!poll) el('status').textContent = '';
      if (!document.hidden && dialog.open) timer = setTimeout(()=>sync('read',true),6000);
    } catch (err) {
      if (request!==current) return;
      // Only repeat reads. A lost response may already have created a room or saved a result.
      const transient = current.signal.aborted || err instanceof TypeError || err.status >= 500;
      if (action === 'read' && transient && retries < 2 && dialog.open && !document.hidden) {
        el('status').textContent = 'Connection interrupted. Reconnecting…';
        timer = setTimeout(() => sync('read', false, retries + 1), 1500 * (retries + 1));
        return;
      }
      el('status').textContent = err.message?.startsWith('Room') || err.message?.startsWith('This room')
        ? err.message : 'Unable to sync. Retry to refresh, or close to continue privately.';
      el('retry').hidden = !api;
    } finally {
      clearTimeout(timeout);
      if (request===current) {
        request = null;
        el('add').disabled = el('remove').disabled = false;
      }
    }
  }
  function open() {
    el('main').hidden = true;
    dialog.showModal();
    dialog.scrollTop = 0;
    sync(room?'read':'create');
  }
  el('retry').onclick = ()=>sync(room?'read':'create');
  el('close').onclick = ()=>dialog.close();
  dialog.onclose = stop;
  el('leave').onclick = () => {
    reset();
    location.reload();
  };
  el('copy').onclick = async ()=>{
    try {
      await navigator.clipboard.writeText(el('url').value);
      el('status').textContent = 'Invite link copied';
    } catch {
      el('url').select();
      el('status').textContent = 'Copy the selected link to invite friends.';
    }
  };
  el('form').onsubmit = event=>{
    event.preventDefault();
    if (!el('name').value.trim() || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(el('name').value)) {
      el('status').textContent = 'Enter a nickname without control characters.';
      return el('name').focus();
    }
    dialog.close();
    startQuiz(el('name').value.trim());
  };
  el('add').onclick = ()=>sync('publish');
  el('remove').onclick = ()=>sync('remove');
  compare.onclick = open;
  document.addEventListener('visibilitychange',()=>{
    clearTimeout(timer);
    if (!document.hidden && dialog.open && room && !request) sync('read');
  });
  if (room) queueMicrotask(open);
  return {open,reset,get active(){return !!room;},offer(type){pending=type;compare.hidden=false;}};
}
