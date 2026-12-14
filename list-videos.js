// list-videos.js — list every video on your own channel, including private and draft uploads.
// Run in the DevTools console on https://studio.youtube.com while signed in.
// Options (set before pasting): window.YTDT_CONFIG = { sinceDays: 365, minSeconds: 60, maxVideos: Infinity, download: true }
(async () => {
  const opt = Object.assign({ sinceDays: 365, minSeconds: 60, maxVideos: Infinity, download: true }, window.YTDT_CONFIG || {});
  if (!/studio\.youtube\.com$/.test(location.hostname)) throw new Error('Run this on https://studio.youtube.com');
  const cfg = window.ytcfg && ytcfg.data_;
  if (!cfg || !cfg.CHANNEL_ID) throw new Error('Studio config not found. Reload Studio and try again.');

  const sha1 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const cookie = (n) => (document.cookie.split('; ').find((c) => c.startsWith(n + '=')) || '').slice(n.length + 1);

  async function call(endpoint, body) {
    const ts = Math.floor(Date.now() / 1000);
    const auth = 'SAPISIDHASH ' + ts + '_' + (await sha1(ts + ' ' + cookie('SAPISID') + ' ' + location.origin));
    const res = await fetch('/youtubei/v1/' + endpoint + '?alt=json&key=' + cfg.INNERTUBE_API_KEY, {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json', Authorization: auth, 'X-Origin': location.origin, 'X-Goog-AuthUser': String(cfg.SESSION_INDEX || 0) },
      body: JSON.stringify({ context: cfg.INNERTUBE_CONTEXT, ...body }),
    });
    if (!res.ok) throw new Error(endpoint + ' returned HTTP ' + res.status);
    return res.json();
  }

  const since = Date.now() / 1000 - opt.sinceDays * 86400;
  const videos = [];
  let pageToken, done = false;
  while (!done) {
    const body = {
      filter: { and: { operands: [{ channelIdIs: { value: cfg.CHANNEL_ID } }, { videoOriginIs: { value: 'VIDEO_ORIGIN_UPLOAD' } }] } },
      order: 'VIDEO_ORDER_DISPLAY_TIME_DESC', pageSize: 50,
      mask: { videoId: true, title: true, lengthSeconds: true, timeCreatedSeconds: true, privacy: true, draftStatus: true },
    };
    if (pageToken) body.pageToken = pageToken;
    const page = await call('creator/list_creator_videos', body);
    for (const v of page.videos || []) {
      const created = Number(v.timeCreatedSeconds || 0);
      if (created < since) { done = true; break; }
      if (Number(v.lengthSeconds) < opt.minSeconds) continue;
      videos.push({ id: v.videoId, title: v.title, lengthSeconds: Number(v.lengthSeconds), created: new Date(created * 1000).toISOString(), privacy: v.privacy, draft: v.draftStatus });
      if (videos.length >= opt.maxVideos) { done = true; break; }
    }
    pageToken = page.nextPageToken;
    if (!pageToken) done = true;
    console.log('[ytdt] listed', videos.length, 'videos');
  }

  window.YTDT_VIDEOS = videos;
  if (opt.download) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(videos, null, 1)], { type: 'application/json' }));
    a.download = 'videos.json'; a.click();
  }
  try { copy(JSON.stringify(videos)); console.log('[ytdt] copied the list to your clipboard'); } catch (e) { /* copy() exists only in DevTools */ }
  console.log('[ytdt] done:', videos.length, 'videos. Next: open https://www.youtube.com, run  YTDT_VIDEOS = <paste>  then paste fetch-transcripts.js');
  return videos.length;
})();
