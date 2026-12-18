// Shared links only include a destination or a virtual view.
export function placeURL(p, view = null) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  if (p) url.searchParams.set('place', p.slug);
  if (view) {
    url.searchParams.set('view','street');
    url.searchParams.set('stop',view.stop);
    url.searchParams.set('heading',Math.round(view.heading * 180 / Math.PI));
  }
  return url;
}

export function updateURL(p, view = null) {
  if (location.protocol !== 'file:') {
    history.replaceState(null, '', placeURL(p, view));
  }
  document.title = p ? p.n + ' · NIT Jamshedpur' : 'NIT Jamshedpur · Campus explorer';
}

export function readPlace(places, roads) {
  const args = new URLSearchParams(location.search);
  const place = places.find(p => p.slug === args.get('place'));
  const stop = Number(args.get('stop'));
  const heading = Number(args.get('heading'));
  return {
    place,
    street: args.get('view') === 'street',
    stop: args.has('stop') && Number.isInteger(stop) && roads[stop] ? stop : place?.view,
    heading: args.has('heading') && Number.isFinite(heading) ? heading * Math.PI / 180 : undefined
  };
}

export function addActions(panel, p, openStreet, openWalk) {
  const actions = document.createElement('div');
  actions.className = 'actions';
  function control(label, action, primary = false) {
    const el = document.createElement('button');
    el.textContent = label;
    el.onclick = action;
    if (primary) el.className = 'primary';
    actions.append(el);
    return el;
  }
  if (p.directions) control('Directions', openWalk, true);
  control('3D walk', openStreet, true);
  const share = control('Share place', async () => {
    const url = placeURL(p).href;
    if (location.protocol === 'file:') {
      prompt('After publishing, append this to your site URL', placeURL(p).search);
      return;
    }
    try {
      if (navigator.share) await navigator.share({title:p.n+' · NIT Jamshedpur by SHOURYA PRATIK',url});
      else {
        await navigator.clipboard.writeText(url);
        share.textContent = 'Link copied';
        setTimeout(() => share.textContent = 'Share place', 2100);
      }
    } catch (err) {
      if (err.name !== 'AbortError') prompt('Copy the place link',url);
    }
  });
  panel.append(actions);
}
